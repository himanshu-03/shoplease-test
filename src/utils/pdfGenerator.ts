import { jsPDF } from 'jspdf';
import type { Agreement, Building, LegalTemplate, Payment, Shop, Tenant } from '../types';
import { formatDateDisplay, formatINR } from './indianFormat';
import { parseLegalDocumentBlocks, type TextRun } from './legalDocumentLayout';
import {
  arrayBufferToBase64,
  isNativeCapacitorApp,
  printNativePdfFile,
  saveNativeFilesToDownloads,
  shareNativeFiles,
} from './nativeExport';
import {
  buildMergedTemplates,
  getSelectedTemplateIds,
  renderAgreementTemplate,
} from './templates';

export interface AgreementPdfItem {
  templateId: string;
  label: string;
  doc: jsPDF;
  filename: string;
}

const TENANT_SIGNATORY_ROLE: Record<Tenant['type'], string> = {
  individual: '',
  proprietorship: 'Proprietor',
  partnership: 'Partner',
  company: 'Authorized Signatory',
};

function sanitizeFileSegment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32) || 'Unit';
}

export function buildTemplatePdfFilename(
  templateName: string,
  shop: Shop,
  tenant: Tenant,
  agreement: Agreement
): string {
  const prefix = sanitizeFileSegment(templateName);
  const shopSeg = sanitizeFileSegment(`Shop${shop.number}`);
  const tenantSeg = sanitizeFileSegment(tenant.name);
  const dateSeg = agreement.executionDate || new Date().toISOString().slice(0, 10);
  return `${prefix}_${shopSeg}_${tenantSeg}_${dateSeg}.pdf`;
}

interface WordPiece {
  text: string;
  bold: boolean;
  width: number;
}

interface WordCluster {
  pieces: WordPiece[];
  width: number;
}

function buildWordClusters(doc: jsPDF, runs: TextRun[], fontSize = 10.5): WordCluster[] {
  doc.setFontSize(fontSize);
  const clusters: WordCluster[] = [];
  let current: WordPiece[] = [];
  let currentW = 0;

  const flush = () => {
    if (current.length > 0) {
      clusters.push({ pieces: current, width: currentW });
      current = [];
      currentW = 0;
    }
  };

  for (const run of runs) {
    const bold = Boolean(run.bold);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    // Split preserving whitespace separators so punctuation glued across runs stays attached
    const parts = run.text.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        flush();
      } else {
        const w = doc.getTextWidth(part);
        current.push({ text: part, bold, width: w });
        currentW += w;
      }
    }
  }
  flush();
  return clusters;
}

function drawRichWrappedRuns(
  doc: jsPDF,
  runs: TextRun[],
  opts: {
    baseX: number;
    contentWidth: number;
    firstLineOffset?: number;
    hangingOffset?: number;
    justify?: boolean;
    lineHeight?: number;
    fontSize?: number;
    getY: () => number;
    setY: (nextY: number) => void;
    ensureSpace: (needed: number) => void;
  }
) {
  const {
    baseX,
    contentWidth,
    firstLineOffset = 0,
    hangingOffset = 0,
    justify = true,
    lineHeight = 5.05,
    fontSize = 10.5,
    getY,
    setY,
    ensureSpace,
  } = opts;

  const clusters = buildWordClusters(doc, runs, fontSize);
  if (clusters.length === 0) return;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(fontSize);
  const spaceW = doc.getTextWidth(' ');

  const lines: Array<{ items: WordCluster[]; widthSum: number; offsetX: number; maxW: number }> = [];
  let lineIdx = 0;
  let idx = 0;

  while (idx < clusters.length) {
    const offsetX = lineIdx === 0 ? firstLineOffset : hangingOffset;
    const maxW = Math.max(20, contentWidth - offsetX);
    const items: WordCluster[] = [];
    let wordsOnlyW = 0;
    let totalUsedW = 0;

    while (idx < clusters.length) {
      const cl = clusters[idx];
      const nextUsed = items.length === 0 ? cl.width : totalUsedW + spaceW + cl.width;
      if (items.length > 0 && nextUsed > maxW) break;
      items.push(cl);
      wordsOnlyW += cl.width;
      totalUsedW = nextUsed;
      idx++;
    }

    lines.push({ items, widthSum: wordsOnlyW, offsetX, maxW });
    lineIdx++;
  }

  lines.forEach((line, li) => {
    ensureSpace(lineHeight);
    const y = getY();
    const isLast = li === lines.length - 1;
    const slack = line.maxW - line.widthSum - spaceW * Math.max(0, line.items.length - 1);
    const shouldJustify =
      justify && !isLast && line.items.length > 1 && slack > 0 && slack < line.maxW * 0.42;
    const gap = shouldJustify ? (line.maxW - line.widthSum) / (line.items.length - 1) : spaceW;

    let cx = baseX + line.offsetX;
    for (let wi = 0; wi < line.items.length; wi++) {
      const cl = line.items[wi];
      for (const piece of cl.pieces) {
        doc.setFont('helvetica', piece.bold ? 'bold' : 'normal');
        doc.setFontSize(fontSize);
        doc.text(piece.text, cx, y);
        cx += piece.width;
      }
      if (wi < line.items.length - 1) {
        cx += gap;
      }
    }
    setY(y + lineHeight);
  });
}

function renderExactLegalDocument(
  doc: jsPDF,
  params: {
    template: LegalTemplate;
    bodyText: string;
    agreement: Agreement;
    building: Building;
    tenant: Tenant;
  }
) {
  const { template, bodyText, agreement, building, tenant } = params;
  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 24;
  const contentWidth = pageWidth - marginX * 2;
  const topY = 24;
  const bottomLimit = pageHeight - 24;

  let y = topY;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > bottomLimit) {
      doc.addPage();
      y = topY;
    }
  };

  const blocks = parseLegalDocumentBlocks({
    template,
    bodyText,
    building,
    tenant,
  });

  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);

  for (const blk of blocks) {
    if (blk.type === 'spacer') {
      y += 2.6;
      continue;
    }

    if (blk.type === 'title') {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      for (const tl of blk.lines) {
        const wrapped = doc.splitTextToSize(tl, contentWidth) as string[];
        for (const wLine of wrapped) {
          ensureSpace(5.5);
          doc.text(wLine, pageWidth / 2, y, { align: 'center' });
          if (blk.underline) {
            const tw = doc.getTextWidth(wLine);
            doc.setLineWidth(0.35);
            doc.line(pageWidth / 2 - tw / 2, y + 1, pageWidth / 2 + tw / 2, y + 1);
          }
          y += 5;
        }
      }
      y += 4.5;
      continue;
    }

    if (blk.type === 'conjunction') {
      ensureSpace(7);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.text(blk.text, pageWidth / 2, y, { align: 'center' });
      if (blk.underline) {
        const tw = doc.getTextWidth(blk.text);
        doc.setLineWidth(0.25);
        doc.line(pageWidth / 2 - tw / 2, y + 0.8, pageWidth / 2 + tw / 2, y + 0.8);
      }
      y += 5.5;
      continue;
    }

    if (blk.type === 'heading') {
      ensureSpace(9);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      if (blk.align === 'center') {
        doc.text(blk.text, pageWidth / 2, y, { align: 'center' });
        if (blk.underline) {
          const tw = doc.getTextWidth(blk.text);
          doc.setLineWidth(0.35);
          doc.line(pageWidth / 2 - tw / 2, y + 0.9, pageWidth / 2 + tw / 2, y + 0.9);
        }
      } else {
        doc.text(blk.text, marginX, y);
        if (blk.underline) {
          const tw = Math.min(contentWidth, doc.getTextWidth(blk.text));
          doc.setLineWidth(0.35);
          doc.line(marginX, y + 0.9, marginX + tw, y + 0.9);
        }
      }
      y += 6;
      continue;
    }

    if (blk.type === 'boundary') {
      ensureSpace(6.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.text(blk.dir, marginX + 14, y);
      doc.text(':', marginX + 38, y);
      const valLines = doc.splitTextToSize(blk.value || '—', contentWidth - 48) as string[];
      for (const vl of valLines) {
        ensureSpace(5.3);
        doc.text(vl, marginX + 48, y);
        y += 5.3;
      }
      y += 1.4;
      continue;
    }

    if (blk.type === 'clause') {
      ensureSpace(6);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.text(blk.num, marginX + 6, y);
      drawRichWrappedRuns(doc, blk.runs, {
        baseX: marginX,
        contentWidth,
        firstLineOffset: 13,
        hangingOffset: 13,
        justify: true,
        lineHeight: 5.05,
        getY: () => y,
        setY: (ny) => {
          y = ny;
        },
        ensureSpace,
      });
      y += 1.5;
      continue;
    }

    if (blk.type === 'identityBlock') {
      drawRichWrappedRuns(doc, blk.runs, {
        baseX: marginX,
        contentWidth,
        firstLineOffset: 14,
        hangingOffset: 14,
        justify: false,
        lineHeight: 5.05,
        getY: () => y,
        setY: (ny) => {
          y = ny;
        },
        ensureSpace,
      });
      y += 1.4;
      continue;
    }

    if (blk.type === 'indentedParagraph') {
      drawRichWrappedRuns(doc, blk.runs, {
        baseX: marginX,
        contentWidth,
        firstLineOffset: 14,
        hangingOffset: 0,
        justify: true,
        lineHeight: 5.05,
        getY: () => y,
        setY: (ny) => {
          y = ny;
        },
        ensureSpace,
      });
      y += 1.4;
      continue;
    }

    // Standard paragraph
    drawRichWrappedRuns(doc, blk.runs, {
      baseX: marginX,
      contentWidth,
      firstLineOffset: 0,
      hangingOffset: 0,
      justify: true,
      lineHeight: 5.05,
      getY: () => y,
      setY: (ny) => {
        y = ny;
      },
      ensureSpace,
    });
    y += 1.4;
  }

  // Witness & Signatory Block matching the exact reference PDF layout
  ensureSpace(64);
  y += 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text('WITNESSES:', marginX, y);
  const witnessLabelW = doc.getTextWidth('WITNESSES:');
  doc.setLineWidth(0.3);
  doc.line(marginX, y + 0.8, marginX + witnessLabelW, y + 0.8);
  y += 12;

  const w1 = agreement.witnesses[0] ?? { name: '', address: '' };
  const w2 = agreement.witnesses[1] ?? { name: '', address: '' };
  const rightCenterX = 140;

  // Row 1: Witness 1 on left, LESSOR on right
  const row1Y = y;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text('1)', marginX + 6, row1Y);
  if (w1.name?.trim()) {
    doc.setFontSize(9.5);
    doc.text(w1.name.trim(), marginX + 14, row1Y, { maxWidth: 66 });
    if (w1.address?.trim()) {
      doc.setFontSize(8.5);
      doc.text(w1.address.trim(), marginX + 14, row1Y + 4.5, { maxWidth: 66 });
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text((building.ownerProfile.name || 'OWNER').toUpperCase(), rightCenterX, row1Y, {
    align: 'center',
    maxWidth: 74,
  });
  doc.setFont('helvetica', 'normal');
  doc.text('(LESSOR)', rightCenterX, row1Y + 5.3, { align: 'center' });

  y = row1Y + 21;
  ensureSpace(26);

  // Row 2: Witness 2 on left, LESSEE on right
  const row2Y = y;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text('2)', marginX + 6, row2Y);
  if (w2.name?.trim()) {
    doc.setFontSize(9.5);
    doc.text(w2.name.trim(), marginX + 14, row2Y, { maxWidth: 66 });
    if (w2.address?.trim()) {
      doc.setFontSize(8.5);
      doc.text(w2.address.trim(), marginX + 14, row2Y + 4.5, { maxWidth: 66 });
    }
  }

  let lesseeY = row2Y;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(tenant.name || 'LESSEE', rightCenterX, lesseeY, {
    align: 'center',
    maxWidth: 76,
  });
  lesseeY += 5.1;

  if (tenant.type !== 'individual') {
    const role = TENANT_SIGNATORY_ROLE[tenant.type];
    doc.setFont('helvetica', 'bold');
    doc.text('Firm represented by its', rightCenterX, lesseeY, { align: 'center' });
    lesseeY += 5.1;

    const rolePrefix = role ? `${role} ` : '';
    const repName = tenant.rep.name?.trim() || '';
    doc.setFont('helvetica', 'normal');
    const roleW = rolePrefix ? doc.getTextWidth(rolePrefix) : 0;
    doc.setFont('helvetica', 'bold');
    const repW = repName ? doc.getTextWidth(repName) : 0;
    const totalLineW = roleW + repW;

    if (totalLineW > 78) {
      doc.setFont('helvetica', 'normal');
      doc.text(`${rolePrefix}${repName}`.trim(), rightCenterX, lesseeY, {
        align: 'center',
        maxWidth: 76,
      });
    } else {
      const startX = rightCenterX - totalLineW / 2;
      if (rolePrefix) {
        doc.setFont('helvetica', 'normal');
        doc.text(rolePrefix, startX, lesseeY);
      }
      if (repName) {
        doc.setFont('helvetica', 'bold');
        doc.text(repName, startX + roleW, lesseeY);
      }
    }
    lesseeY += 5.1;
  }

  doc.setFont('helvetica', 'normal');
  doc.text('(LESSEE)', rightCenterX, lesseeY, { align: 'center' });
}

export function createSingleAgreementPdfDoc(options: {
  building: Building;
  shop: Shop;
  tenant: Tenant;
  agreement: Agreement;
  template: LegalTemplate;
}): AgreementPdfItem {
  const { building, shop, tenant, agreement, template } = options;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const rendered = renderAgreementTemplate(template.text, {
    building,
    shop,
    tenant,
    agreement,
    customFields: template.customFields || [],
  });

  renderExactLegalDocument(doc, {
    template,
    bodyText: rendered.text,
    agreement,
    building,
    tenant,
  });

  return {
    templateId: template.id,
    label: template.name,
    doc,
    filename: buildTemplatePdfFilename(template.name, shop, tenant, agreement),
  };
}

export function createAgreementPdfDocs(options: {
  building: Building;
  shop: Shop;
  tenant: Tenant;
  agreement: Agreement;
  templates: LegalTemplate[];
}): AgreementPdfItem[] {
  const { building, shop, tenant, agreement, templates } = options;
  const merged = buildMergedTemplates(templates);
  const selectedIds = getSelectedTemplateIds(agreement, merged);

  return selectedIds
    .map((id) => merged.find((t) => t.id === id))
    .filter((tpl): tpl is LegalTemplate & { isBuiltin: boolean; fallbackText?: string } => Boolean(tpl))
    .map((tpl) =>
      createSingleAgreementPdfDoc({
        building,
        shop,
        tenant,
        agreement,
        template: tpl,
      })
    );
}

export function createRentReceiptPdf(params: {
  building: Building;
  shop: Shop;
  tenant: Tenant;
  payment: Payment;
}): { doc: jsPDF; filename: string } {
  const { building, shop, tenant, payment } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('RENT RECEIPT', 74, 18, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`${building.name} · ${building.address}`, 74, 24, { align: 'center', maxWidth: 120 });

  doc.setDrawColor(67, 56, 202);
  doc.line(14, 30, 134, 30);

  let y = 40;
  const rows: Array<[string, string]> = [
    ['Receipt Month', payment.month],
    ['Payment Date', formatDateDisplay(payment.date)],
    ['Shop / Unit', `Shop ${shop.number} (${shop.floor})`],
    ['Received From', tenant.name],
    ['Rent Due', formatINR(payment.due)],
    ['Amount Received', formatINR(payment.received)],
    ['Balance', formatINR(Math.max(0, payment.due - payment.received))],
    ['Payment Mode', payment.mode || 'Cash / Bank'],
    ['Reference / UTR', payment.ref || '—'],
    ['Lessor / Owner', building.ownerProfile.name],
  ];

  for (const [label, val] of rows) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(label, 16, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(val, 62, y, { maxWidth: 72 });
    y += 8.5;
  }

  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.text('Authorized Signature (Lessor)', 90, y);

  const filename = `Receipt_${sanitizeFileSegment(`Shop${shop.number}`)}_${payment.month}.pdf`;
  return { doc, filename };
}

function canUseWebShareFiles(files: File[]): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  // In embedded iframes (e.g. preview frames), navigator.share often hangs or rejects silently
  try {
    if (window.self !== window.top) return false;
  } catch {
    return false;
  }
  return Boolean(navigator.canShare && navigator.canShare({ files }));
}

async function tryShareWithTimeout(data: ShareData, timeoutMs = 2500): Promise<'shared' | 'fallback'> {
  try {
    const sharePromise = navigator.share(data).then(() => 'shared' as const);
    const timeoutPromise = new Promise<'fallback'>((resolve) => {
      setTimeout(() => resolve('fallback'), timeoutMs);
    });
    return await Promise.race([sharePromise, timeoutPromise]);
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      return 'shared';
    }
    return 'fallback';
  }
}

function toNativePdfPayload(doc: jsPDF, filename: string) {
  return {
    filename,
    mimeType: 'application/pdf',
    base64: arrayBufferToBase64(doc.output('arraybuffer')),
  };
}

export async function downloadPdf(doc: jsPDF, filename: string): Promise<'downloaded'> {
  if (isNativeCapacitorApp()) {
    await saveNativeFilesToDownloads([toNativePdfPayload(doc, filename)]);
    return 'downloaded';
  }
  doc.save(filename);
  return 'downloaded';
}

export async function downloadMultiplePdfs(
  items: Array<{ doc: jsPDF; filename: string }>
): Promise<'downloaded'> {
  if (items.length === 0) return 'downloaded';
  if (isNativeCapacitorApp()) {
    await saveNativeFilesToDownloads(items.map((item) => toNativePdfPayload(item.doc, item.filename)));
    return 'downloaded';
  }
  for (let i = 0; i < items.length; i++) {
    items[i].doc.save(items[i].filename);
    if (i < items.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 260));
    }
  }
  return 'downloaded';
}

export async function printPdfDocs(
  items: Array<{ doc: jsPDF; filename: string }>
): Promise<void> {
  if (items.length === 0) return;
  if (isNativeCapacitorApp()) {
    for (const item of items) {
      await printNativePdfFile(item.filename, arrayBufferToBase64(item.doc.output('arraybuffer')));
    }
    return;
  }
  for (let i = 0; i < items.length; i++) {
    items[i].doc.autoPrint();
    items[i].doc.save(items[i].filename);
    if (i < items.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 260));
    }
  }
}

export async function shareOrDownloadPdf(doc: jsPDF, filename: string): Promise<'shared' | 'downloaded'> {
  if (isNativeCapacitorApp()) {
    await shareNativeFiles(filename, [toNativePdfPayload(doc, filename)], true);
    return 'shared';
  }
  const blob = doc.output('blob');
  const file = new File([blob], filename, { type: 'application/pdf' });
  if (canUseWebShareFiles([file])) {
    const result = await tryShareWithTimeout({ title: filename, files: [file] });
    if (result === 'shared') return 'shared';
  }
  doc.save(filename);
  return 'downloaded';
}

export async function shareOrDownloadMultiplePdfs(
  items: Array<{ doc: jsPDF; filename: string }>
): Promise<'shared' | 'downloaded'> {
  if (items.length === 0) return 'downloaded';
  if (items.length === 1) {
    return shareOrDownloadPdf(items[0].doc, items[0].filename);
  }

  if (isNativeCapacitorApp()) {
    await shareNativeFiles(
      `${items.length} Agreements`,
      items.map((item) => toNativePdfPayload(item.doc, item.filename)),
      true
    );
    return 'shared';
  }

  const files = items.map(
    (item) => new File([item.doc.output('blob')], item.filename, { type: 'application/pdf' })
  );

  if (canUseWebShareFiles(files)) {
    const result = await tryShareWithTimeout({
      title: `${files.length} Agreements`,
      files,
    });
    if (result === 'shared') return 'shared';
  }

  // Fallback: trigger separate individual downloads with slight spacing so browsers do not drop files
  for (let i = 0; i < items.length; i++) {
    items[i].doc.save(items[i].filename);
    if (i < items.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 260));
    }
  }
  return 'downloaded';
}
