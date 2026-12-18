import type { Building, LegalTemplate, Tenant } from '../types';

export interface TextRun {
  text: string;
  bold?: boolean;
  missing?: boolean;
}

export type DocumentBlock =
  | { type: 'spacer' }
  | { type: 'title'; lines: string[]; underline: boolean }
  | { type: 'conjunction'; text: string; underline: boolean }
  | { type: 'heading'; text: string; align: 'left' | 'center'; underline: boolean }
  | { type: 'identityBlock'; runs: TextRun[] }
  | { type: 'indentedParagraph'; runs: TextRun[] }
  | { type: 'clause'; num: string; runs: TextRun[] }
  | { type: 'boundary'; dir: string; value: string }
  | { type: 'paragraph'; runs: TextRun[] };

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Splits a single line of legal text into styled runs (bold phrases matching the PDF deeds
 * plus optional [[MISSING: ...]] badges for preview).
 */
export function tokenizeLegalRuns(
  text: string,
  ctx: {
    ownerName?: string;
    tenantName?: string;
    clauseNumber?: string;
    templateType?: LegalTemplate['type'];
  }
): TextRun[] {
  const { ownerName = '', tenantName = '', clauseNumber = '', templateType = 'lease' } = ctx;
  const patterns: string[] = [];

  // Unfilled placeholder tokens for interactive preview
  patterns.push('\\[\\[(?:MISSING|UNKNOWN):\\s*[a-zA-Z0-9_]+\\]\\]');

  // Exact deed opening titles
  patterns.push('^LEASE DEED\\b');
  patterns.push('^AGREEMENT FOR HIRE OF FURNITURE, FIXTURES AND FITTINGS\\b');

  // Recital prefixes
  patterns.push('^(?:AND\\s+)?WHEREAS\\b');
  patterns.push('^IN WITNESS WHEREOF\\b');

  // Currency Rs.X/- (Words)
  patterns.push('Rs\\.[0-9,]+/-\\s*\\([^)]+\\)');

  // "Shop" immediately before "bearing Municipal No."
  patterns.push('\\bShop(?=\\s+bearing\\s+Municipal\\s+No\\.)');

  // Quoted/unquoted LESSOR / LESSEE in "Hereinafter referred to as..."
  if (text.startsWith('Hereinafter referred to as')) {
    patterns.push('"LESSOR"|\\bLESSOR\\b|"LESSEE"|\\bLESSEE\\b');
  }

  // Exact owner & tenant entity/person names inside identity block or quoted trade style
  if (ownerName.trim()) {
    patterns.push(escapeRegExp(ownerName.trim()));
  }
  if (tenantName.trim()) {
    const escTenant = escapeRegExp(tenantName.trim());
    patterns.push(`"${escTenant}"`);
    if (text.startsWith(tenantName.trim())) {
      patterns.push(`^${escTenant}`);
    }
  }

  // Specific bolds seen in Lease Deed Clause 2 (duration & dates) & Clause 15 (escalation %)
  if (templateType === 'lease' && clauseNumber === '2.') {
    patterns.push('\\b\\d+\\s+years\\b');
    patterns.push('\\b\\d{2}/\\d{2}/\\d{4}\\b');
  }
  if (clauseNumber === '15.' || text.includes('%')) {
    patterns.push('\\b\\d+%');
  }

  const combined = new RegExp(`(${patterns.join('|')})`, 'g');
  const runs: TextRun[] = [];
  let cursor = 0;

  for (const match of text.matchAll(combined)) {
    const idx = match.index ?? 0;
    const token = match[0];
    if (idx > cursor) {
      runs.push({ text: text.slice(cursor, idx), bold: false });
    }
    const isMissing = token.startsWith('[[MISSING:') || token.startsWith('[[UNKNOWN:');
    runs.push({
      text: token,
      bold: !isMissing,
      missing: isMissing,
    });
    cursor = idx + token.length;
  }

  if (cursor < text.length) {
    runs.push({ text: text.slice(cursor), bold: false });
  }

  return runs.length > 0 ? runs : [{ text, bold: false }];
}

export function parseLegalDocumentBlocks(params: {
  template: Pick<LegalTemplate, 'id' | 'name' | 'type'>;
  bodyText: string;
  building: Pick<Building, 'ownerProfile'>;
  tenant: Pick<Tenant, 'name' | 'type' | 'rep'>;
}): DocumentBlock[] {
  const { template, bodyText, building, tenant } = params;
  const isHire = template.id === 'hire' || template.type === 'hire';
  const isLease = template.id === 'lease' || template.type === 'lease';
  const ownerName = building.ownerProfile.name?.trim() || '';
  const tenantName = tenant.name?.trim() || '';

  const lines = bodyText.split('\n');
  const blocks: DocumentBlock[] = [];
  let startIdx = 0;

  // 1. Header title block
  if (isHire) {
    const firstNonEmpty = lines.findIndex((l) => l.trim().length > 0);
    const firstLine = firstNonEmpty >= 0 ? lines[firstNonEmpty].trim().toUpperCase() : '';
    if (firstLine.startsWith('AGREEMENT FOR HIRE')) {
      blocks.push({
        type: 'title',
        lines: ['AGREEMENT FOR HIRE', 'OF FURNITURE, FIXTURES', 'AND FITTINGS'],
        underline: false,
      });
      startIdx = firstNonEmpty + 1;
    } else {
      blocks.push({
        type: 'title',
        lines: [template.name.toUpperCase()],
        underline: false,
      });
    }
  } else {
    const firstNonEmpty = lines.findIndex((l) => l.trim().length > 0);
    const firstLine = firstNonEmpty >= 0 ? lines[firstNonEmpty].trim() : template.name.toUpperCase();
    const isUpperTitle =
      firstLine.length > 0 &&
      firstLine.length <= 90 &&
      firstLine === firstLine.toUpperCase() &&
      !firstLine.startsWith('WHEREAS');
    blocks.push({
      type: 'title',
      lines: [isUpperTitle ? firstLine : template.name.toUpperCase()],
      underline: true,
    });
    if (isUpperTitle && firstNonEmpty >= 0) {
      startIdx = firstNonEmpty + 1;
    }
  }

  for (let i = startIdx; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      blocks.push({ type: 'spacer' });
      continue;
    }

    if (trimmed === 'AND' || trimmed === 'BETWEEN') {
      blocks.push({
        type: 'conjunction',
        text: trimmed,
        underline: isHire && trimmed === 'AND',
      });
      continue;
    }

    if (
      trimmed.startsWith('WITNESSETH AS FOLLOWS') ||
      trimmed.startsWith('NOW IN TERMS THEREOF') ||
      trimmed.startsWith('SCHEDULE OF THE')
    ) {
      const isSchedule = trimmed.startsWith('SCHEDULE OF THE');
      const isUnderlined = trimmed.startsWith('NOW IN TERMS THEREOF') || isSchedule;
      blocks.push({
        type: 'heading',
        text: trimmed,
        align: isSchedule && isLease ? 'center' : 'left',
        underline: isUnderlined,
      });
      continue;
    }

    const boundaryMatch = trimmed.match(/^(NORTH|WEST|SOUTH|EAST)\s*:\s*(.*)$/i);
    if (boundaryMatch) {
      blocks.push({
        type: 'boundary',
        dir: boundaryMatch[1].toUpperCase(),
        value: boundaryMatch[2].trim() || '—',
      });
      continue;
    }

    const clauseMatch = trimmed.match(/^(\d+\.)\s+([\s\S]+)$/);
    if (clauseMatch) {
      const num = clauseMatch[1];
      const body = clauseMatch[2];
      blocks.push({
        type: 'clause',
        num,
        runs: tokenizeLegalRuns(body, {
          ownerName,
          tenantName,
          clauseNumber: num,
          templateType: template.type,
        }),
      });
      continue;
    }

    // Whole-block indented party KYC introductions
    const isPartyIntro =
      (ownerName && trimmed.startsWith(ownerName)) ||
      (tenantName && trimmed.startsWith(tenantName) && !trimmed.startsWith('Hereinafter'));

    if (isPartyIntro) {
      blocks.push({
        type: 'identityBlock',
        runs: tokenizeLegalRuns(trimmed, {
          ownerName,
          tenantName,
          templateType: template.type,
        }),
      });
      continue;
    }

    // First-line indented legal opening, recitals, schedule descriptions & witness statement
    const isIndentedPara =
      trimmed.startsWith('LEASE DEED is made') ||
      trimmed.startsWith('AGREEMENT FOR HIRE OF FURNITURE') ||
      trimmed.startsWith('WHEREAS ') ||
      trimmed.startsWith('AND WHEREAS ') ||
      trimmed.startsWith('All that ') ||
      trimmed.startsWith('IN WITNESS WHEREOF');

    if (isIndentedPara) {
      blocks.push({
        type: 'indentedParagraph',
        runs: tokenizeLegalRuns(trimmed, {
          ownerName,
          tenantName,
          templateType: template.type,
        }),
      });
      continue;
    }

    blocks.push({
      type: 'paragraph',
      runs: tokenizeLegalRuns(trimmed, {
        ownerName,
        tenantName,
        templateType: template.type,
      }),
    });
  }

  return blocks;
}
