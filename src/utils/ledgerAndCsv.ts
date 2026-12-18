import type { Agreement, Payment, Shop, Tenant } from '../types';
import { formatINR } from './indianFormat';
import {
  isNativeCapacitorApp,
  shareNativeFiles,
  textToBase64,
  triggerBrowserBlobDownload,
} from './nativeExport';

export type LedgerRowStatus = 'settled' | 'partial' | 'unpaid';

export interface MonthlyLedgerRow {
  agreement: Agreement;
  shop: Shop | null;
  tenant: Tenant | null;
  shopNumber: string;
  floor: string;
  tenantName: string;
  phone: string;
  baseRent: number;
  hireRent: number;
  gstEstimate: number;
  totalDue: number;
  received: number;
  outstanding: number;
  status: LedgerRowStatus;
  latestPayment: Payment | null;
}

export function buildMonthlyLedgerRows(params: {
  month: string;
  agreements: Agreement[];
  shops: Shop[];
  tenants: Tenant[];
  payments: Payment[];
}): MonthlyLedgerRow[] {
  const { month, agreements, shops, tenants, payments } = params;
  const rows: MonthlyLedgerRow[] = [];

  for (const agr of agreements) {
    const monthPays = payments.filter((p) => p.agreementId === agr.id && p.month === month);
    const startMonth = (agr.startDate || '').slice(0, 7);
    const endMonth = (agr.endDate || '').slice(0, 7);
    const coversMonth =
      agr.status === 'active' &&
      (!startMonth || startMonth <= month) &&
      (!endMonth || endMonth >= month);

    if (!coversMonth && monthPays.length === 0) continue;

    const shop = shops.find((s) => s.id === agr.shopId) || null;
    const tenant = tenants.find((t) => t.id === agr.tenantId) || null;
    const baseRent = agr.rent || 0;
    const hireRent = agr.addons.furniture ? agr.hireRent || 0 : 0;
    const gstEstimate = agr.addons.gst ? Math.round((baseRent + hireRent) * 0.18) : 0;
    const totalDue = baseRent + hireRent;
    const received = monthPays.reduce((sum, p) => sum + (p.received || 0), 0);
    const outstanding = Math.max(0, totalDue - received);
    const status: LedgerRowStatus =
      received >= totalDue && totalDue > 0
        ? 'settled'
        : received > 0
        ? 'partial'
        : 'unpaid';

    const latestPayment =
      monthPays.length > 0
        ? [...monthPays].sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0]
        : null;

    rows.push({
      agreement: agr,
      shop,
      tenant,
      shopNumber: shop?.number || '—',
      floor: shop?.floor || '—',
      tenantName: tenant?.name || 'Tenant',
      phone: tenant?.phone || '',
      baseRent,
      hireRent,
      gstEstimate,
      totalDue,
      received,
      outstanding,
      status,
      latestPayment,
    });
  }

  rows.sort((a, b) => a.shopNumber.localeCompare(b.shopNumber, undefined, { numeric: true }));
  return rows;
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function exportMonthlyLedgerCsv(params: {
  buildingName: string;
  month: string;
  rows: MonthlyLedgerRow[];
}): Promise<'shared' | 'downloaded'> {
  const { buildingName, month, rows } = params;
  const header = [
    'Billing Month',
    'Shop No',
    'Floor',
    'Tenant Name',
    'Phone',
    'Base Rent (INR)',
    'Furniture Hire (INR)',
    'GST Applicability (18% Est)',
    'Total Monthly Due (INR)',
    'Received (INR)',
    'Pending Balance (INR)',
    'Status',
    'Payment Mode',
    'Reference / UTR',
    'Paid Date',
  ];

  const lines = [
    header.map(escapeCsvCell).join(','),
    ...rows.map((r) =>
      [
        month,
        r.shopNumber,
        r.floor,
        r.tenantName,
        r.phone,
        r.baseRent,
        r.hireRent,
        r.gstEstimate > 0 ? r.gstEstimate : 'N/A',
        r.totalDue,
        r.received,
        r.outstanding,
        r.status.toUpperCase(),
        r.latestPayment?.mode || '',
        r.latestPayment?.ref || '',
        r.latestPayment?.date || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];

  // UTF-8 BOM ensures Excel opens Indian Rupee symbols and regional names cleanly
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const safeBuilding = buildingName.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 28) || 'ShopLease';
  const filename = `${safeBuilding}_Ledger_${month}.csv`;

  if (isNativeCapacitorApp()) {
    await shareNativeFiles(
      filename,
      [
        {
          filename,
          mimeType: 'text/csv',
          base64: textToBase64(csvContent),
        },
      ],
      true
    );
    return 'shared';
  }

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });

  try {
    const file = new File([blob], filename, { type: 'text/csv' });
    const inIframe = window.self !== window.top;
    if (!inIframe && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title: filename, files: [file] });
      return 'shared';
    }
  } catch {
    // Fall back to direct file download
  }

  triggerBrowserBlobDownload(blob, filename);
  return 'downloaded';
}

export interface WhatsappReminderSettings {
  enabled: boolean;
  includeDueNotice: boolean;
  includeReceiptThanks: boolean;
  includeGstNote: boolean;
  customFooter: string;
}

const WA_STORAGE_KEY = 'shoplease_whatsapp_prefs';

export const DEFAULT_WHATSAPP_SETTINGS: WhatsappReminderSettings = {
  enabled: true,
  includeDueNotice: true,
  includeReceiptThanks: true,
  includeGstNote: false,
  customFooter: '',
};

export function loadWhatsappSettings(): WhatsappReminderSettings {
  try {
    const raw = localStorage.getItem(WA_STORAGE_KEY);
    if (!raw) return DEFAULT_WHATSAPP_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<WhatsappReminderSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      includeDueNotice:
        typeof parsed.includeDueNotice === 'boolean' ? parsed.includeDueNotice : true,
      includeReceiptThanks:
        typeof parsed.includeReceiptThanks === 'boolean' ? parsed.includeReceiptThanks : true,
      includeGstNote: typeof parsed.includeGstNote === 'boolean' ? parsed.includeGstNote : false,
      customFooter:
        typeof parsed.customFooter === 'string' ? parsed.customFooter.slice(0, 180) : '',
    };
  } catch {
    return DEFAULT_WHATSAPP_SETTINGS;
  }
}

export function saveWhatsappSettings(settings: WhatsappReminderSettings): void {
  try {
    localStorage.setItem(WA_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildWhatsappReminderUrl(params: {
  phone: string;
  tenantName: string;
  shopNumber: string;
  buildingName: string;
  month: string;
  amountDue: number;
  dueDay: number;
  isSettled: boolean;
  gstEstimate?: number;
  settings?: WhatsappReminderSettings;
}): string {
  const prefs = params.settings || loadWhatsappSettings();
  const digits = params.phone.replace(/\D/g, '');
  const intlDigits =
    digits.length === 10
      ? `91${digits}`
      : digits.length === 11 && digits.startsWith('0')
      ? `91${digits.slice(1)}`
      : digits;

  const lines: string[] = [];
  if (params.isSettled) {
    lines.push(
      prefs.includeReceiptThanks
        ? `Hello ${params.tenantName}, thank you for settling the rent for Shop ${params.shopNumber} (${params.buildingName}) for ${params.month}.`
        : `Hello ${params.tenantName}, rent status for Shop ${params.shopNumber} (${params.buildingName}) for ${params.month} is marked settled.`
    );
  } else if (prefs.includeDueNotice) {
    lines.push(
      `Hello ${params.tenantName}, gentle reminder for Shop ${params.shopNumber} (${params.buildingName}) rent of ${formatINR(params.amountDue)} for ${params.month} (due by ${params.dueDay}th).`
    );
  } else {
    lines.push(
      `Hello ${params.tenantName}, regarding Shop ${params.shopNumber} (${params.buildingName}) rent of ${formatINR(params.amountDue)} for ${params.month}.`
    );
  }

  if (!params.isSettled && prefs.includeGstNote && (params.gstEstimate || 0) > 0) {
    lines.push(`Applicable GST estimate: ${formatINR(params.gstEstimate || 0)}.`);
  }

  if (prefs.customFooter.trim()) {
    lines.push(prefs.customFooter.trim());
  }

  const text = lines.join(' ');
  const base = intlDigits.length >= 10 ? `https://wa.me/${intlDigits}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}
