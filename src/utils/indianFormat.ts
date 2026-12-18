import type { Agreement, EffectiveAgreementStatus, ShopStatus } from '../types';

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigitsToWords(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(`${ONES[h]} Hundred`);
  if (rem > 0) parts.push(twoDigitsToWords(rem));
  return parts.join(' ');
}

/**
 * Converts a non-negative integer to Indian English words (Lakh, Crore).
 * Example: 125000 -> "Rupees One Lakh Twenty Five Thousand Only"
 */
export function numberToIndianWords(amount: number): string {
  const num = Math.floor(Math.max(0, Number.isFinite(amount) ? amount : 0));
  if (num === 0) return 'Rupees Zero only';

  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const rest = num % 1000;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${numberToIndianWordsRaw(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (rest > 0) parts.push(threeDigitsToWords(rest));

  return `Rupees ${parts.join(' ').trim()} only`;
}

function numberToIndianWordsRaw(n: number): string {
  if (n < 100) return twoDigitsToWords(n);
  return threeDigitsToWords(n);
}

export function formatINR(amount: number): string {
  const safe = Math.round(Number.isFinite(amount) ? amount : 0);
  return `₹${safe.toLocaleString('en-IN')}`;
}

export function formatRupeesRs(amount: number): string {
  const safe = Math.round(Number.isFinite(amount) ? amount : 0);
  return `Rs.${safe.toLocaleString('en-IN')}/-`;
}

export function formatOrdinalNumber(n: number): string {
  const v = Math.floor(Math.abs(Number.isFinite(n) ? n : 0));
  const mod100 = v % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${v}th`;
  switch (v % 10) {
    case 1:
      return `${v}st`;
    case 2:
      return `${v}nd`;
    case 3:
      return `${v}rd`;
    default:
      return `${v}th`;
  }
}

export function formatDateDMY(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function formatDateCompactDMY(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y.slice(-2)}`;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatExecutionDateOrdinal(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [y, m, d] = iso.split('-').map(Number);
  const monthName = MONTH_NAMES[(m - 1) % 12] || '';
  return `${formatOrdinalNumber(d)} day of ${monthName} ${y}`;
}

const SMALL_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];

export function formatYearsPhrase(years: number): string {
  const n = Math.max(1, Math.round(Number.isFinite(years) ? years : 1));
  const word = n < SMALL_WORDS.length ? SMALL_WORDS[n] : String(n);
  return `${word} ${n === 1 ? 'year' : 'years'}`;
}

export function formatNoticeMonthsPhrase(noticeDays: number): string {
  const d = Math.max(0, Math.round(Number.isFinite(noticeDays) ? noticeDays : 0));
  if (d === 0) return 'zero (0) days';
  if (d % 30 === 0) {
    const months = d / 30;
    const word = months < SMALL_WORDS.length ? SMALL_WORDS[months] : String(months);
    const padded = String(months).padStart(2, '0');
    return `${word} (${padded}) ${months === 1 ? 'month' : 'months'}`;
  }
  return `${d} days`;
}

/**
 * Calculates lease end date: startDate + termYears - 1 day (standard Indian commercial lease convention).
 * Handles leap years and month ends safely in UTC to avoid timezone drift.
 */
export function calculateLeaseEndDate(startDateISO: string, termYears: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDateISO) || !Number.isFinite(termYears) || termYears < 1) {
    return '';
  }
  const [y, m, d] = startDateISO.split('-').map(Number);
  const targetYear = y + termYears;
  // Clamp Feb 29 on non-leap target year
  const isTargetLeap = (targetYear % 4 === 0 && targetYear % 100 !== 0) || targetYear % 400 === 0;
  const clampedDay = m === 2 && d === 29 && !isTargetLeap ? 28 : d;
  const end = new Date(Date.UTC(targetYear, m - 1, clampedDay));
  end.setUTCDate(end.getUTCDate() - 1);
  return end.toISOString().slice(0, 10);
}

export function addOneDayISO(dateISO: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return todayISO();
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10);
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentMonthISO(): string {
  return todayISO().slice(0, 7);
}

export function formatDateDisplay(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '—';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function daysUntil(dateISO: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return 9999;
  const [y, m, d] = dateISO.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d);
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - todayUtc) / (1000 * 60 * 60 * 24));
}

export interface EscalationRow {
  year: number;
  periodStart: string;
  periodEnd: string;
  monthlyRent: number;
  monthlyHire: number;
  totalMonthly: number;
  annualTotal: number;
}

export function computeEscalationSchedule(params: {
  startDate: string;
  termYears: number;
  baseRent: number;
  escalationPct: number;
  escalationYears: number;
  hasFurniture: boolean;
  baseHireRent: number;
  hireEscalationPct: number;
}): EscalationRow[] {
  const {
    startDate,
    termYears,
    baseRent,
    escalationPct,
    escalationYears,
    hasFurniture,
    baseHireRent,
    hireEscalationPct,
  } = params;

  if (!Number.isFinite(termYears) || termYears < 1) {
    return [];
  }
  const years = Math.max(1, Math.min(30, Math.floor(termYears)));
  const interval = Math.max(1, Math.floor(escalationYears || 1));
  const rows: EscalationRow[] = [];

  for (let yr = 1; yr <= years; yr++) {
    const steps = Math.floor((yr - 1) / interval);
    const rentMultiplier = Math.pow(1 + (escalationPct || 0) / 100, steps);
    const hireMultiplier = Math.pow(1 + (hireEscalationPct || 0) / 100, steps);
    const monthlyRent = Math.round(baseRent * rentMultiplier);
    const monthlyHire = hasFurniture ? Math.round(baseHireRent * hireMultiplier) : 0;
    const totalMonthly = monthlyRent + monthlyHire;

    let periodStart = '';
    let periodEnd = '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      const [sy, sm, sd] = startDate.split('-').map(Number);
      const pStart = new Date(Date.UTC(sy + (yr - 1), sm - 1, sd));
      periodStart = pStart.toISOString().slice(0, 10);
      periodEnd = calculateLeaseEndDate(periodStart, 1);
    }

    rows.push({
      year: yr,
      periodStart,
      periodEnd,
      monthlyRent,
      monthlyHire,
      totalMonthly,
      annualTotal: totalMonthly * 12,
    });
  }

  return rows;
}

export function maskIdNumber(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return 'Not provided';
  if (cleaned.length <= 4) return cleaned;
  const last4 = cleaned.slice(-4);
  return `${'*'.repeat(Math.min(8, cleaned.length - 4))}${last4}`;
}

export function getEffectiveAgreementStatus(agr: Agreement): EffectiveAgreementStatus {
  if (agr.status === 'active') {
    const remaining = daysUntil(agr.endDate);
    if (remaining <= 60) {
      return 'expiring';
    }
  }
  return agr.status;
}

export function computeShopStatus(shopId: string, agreements: Agreement[]): {
  status: ShopStatus;
  currentAgreement: Agreement | null;
} {
  const active = agreements
    .filter((a) => a.shopId === shopId && a.status === 'active')
    .sort((a, b) => b.endDate.localeCompare(a.endDate));

  if (active.length === 0) {
    return { status: 'vacant', currentAgreement: null };
  }

  const current = active[0];
  const remaining = daysUntil(current.endDate);
  return {
    status: remaining <= 60 ? 'expiring' : 'occupied',
    currentAgreement: current,
  };
}

export function isEscalationDueSoon(agr: Agreement): boolean {
  if (agr.status !== 'active' || !/^\d{4}-\d{2}-\d{2}$/.test(agr.startDate)) return false;
  const [sy, sm, sd] = agr.startDate.split('-').map(Number);
  const interval = Math.max(1, agr.escalationYears || 2);
  for (let yr = interval; yr < agr.termYears; yr += interval) {
    const dt = new Date(Date.UTC(sy + yr, sm - 1, sd));
    const iso = dt.toISOString().slice(0, 10);
    const diff = daysUntil(iso);
    if (diff >= -7 && diff <= 45) return true;
  }
  return false;
}
