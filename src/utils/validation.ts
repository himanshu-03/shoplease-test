import type { Agreement, Building, PrimaryIdType, Shop, TemplateCustomField, Tenant } from '../types';

export type BuildingInput = Pick<
  Building,
  'name' | 'address' | 'floors' | 'ownerProfile' | 'defaults'
>;

export type ShopInput = Omit<
  Shop,
  'id' | 'buildingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'
>;

export type TenantInput = Omit<
  Tenant,
  'id' | 'buildingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'
>;

export type AgreementInput = Omit<
  Agreement,
  'id' | 'buildingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'
>;

const DEFAULT_ADDRESS_PLACEHOLDER = 'Update building address in Settings';

// -----------------------------------------------------------------------------
// Live Formatters / Input Sanitizers
// -----------------------------------------------------------------------------

/** Formats digits into 4-4-4 Aadhaar spacing (`1234 5678 9012`, max 12 digits). */
export function formatAadhaarInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 12);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
}

/** Formats uppercase alphanumeric PAN (`ABCDE1234F`, max 10 chars). */
export function formatPanInput(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10);
}

/** Keeps phone characters clean (`+` optional at start, then digits; max 13 chars). */
export function formatMobileInput(raw: string): string {
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '').slice(0, 12);
  return hasPlus ? `+${digits}` : digits.slice(0, 10);
}

/** Extracts normalized 10-digit Indian mobile number (strips optional +91 / 91 / spaces). */
export function normalizeIndianMobile(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export const PRIMARY_ID_OPTIONS: ReadonlyArray<{
  value: PrimaryIdType;
  label: string;
  placeholder: string;
}> = [
  { value: 'Aadhaar', label: 'Aadhaar', placeholder: 'e.g. 1234 5678 9012' },
  { value: 'Driving Licence', label: 'Driving Licence', placeholder: 'e.g. TS09 20150012345' },
  { value: 'Passport', label: 'Passport', placeholder: 'e.g. A1234567' },
  { value: 'Voter ID', label: 'Voter ID', placeholder: 'e.g. ABC1234567' },
];

export function getIdPlaceholderByType(idType?: Tenant['rep']['idType']): string {
  const match = PRIMARY_ID_OPTIONS.find((opt) => opt.value === idType);
  if (match) return match.placeholder;
  if (idType === 'PAN') return 'e.g. ABCDE1234F';
  return 'e.g. ID Number';
}

export function formatIdByType(raw: string, idType?: Tenant['rep']['idType']): string {
  if (!idType || idType === 'Aadhaar') {
    return formatAadhaarInput(raw);
  }
  if (idType === 'PAN') {
    return formatPanInput(raw);
  }
  if (idType === 'Driving Licence') {
    return raw.toUpperCase().replace(/[^A-Z0-9\s-]/g, '').slice(0, 20);
  }
  if (idType === 'Passport') {
    return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  }
  if (idType === 'Voter ID') {
    return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  }
  return raw.toUpperCase().replace(/[^A-Z0-9\s/-]/g, '').slice(0, 30);
}

// -----------------------------------------------------------------------------
// Field-Level Format Validators (returns error string or '')
// -----------------------------------------------------------------------------

const PERSON_NAME_RE = /^[a-zA-Z\s.'-]+$/;
const LEGAL_NAME_RE = /^[a-zA-Z0-9\s&.,'()/-]+$/;
const ADDRESS_RE = /^[a-zA-Z0-9\s,.\-/#()&':;]+$/;
const SAFE_CODE_RE = /^[a-zA-Z0-9\s/.-]+$/;
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateAadhaar(raw: string | undefined | null): string {
  const value = (raw ?? '').trim();
  if (!value) return 'Aadhaar number is required.';
  if (/[^0-9\s]/.test(value)) {
    return 'Aadhaar must contain only 12 digits (no letters or symbols).';
  }
  const digits = value.replace(/\s+/g, '');
  if (digits.length !== 12) {
    return `Aadhaar must be exactly 12 digits (${digits.length}/12).`;
  }
  return '';
}

export function validatePan(raw: string | undefined | null): string {
  const value = (raw ?? '').trim().toUpperCase();
  if (!value) return 'PAN number is required.';
  if (!PAN_RE.test(value)) {
    return 'PAN must be 10 characters: 5 letters, 4 digits, 1 letter.';
  }
  return '';
}

export function validatePrimaryId(
  raw: string | undefined | null,
  idType?: Tenant['rep']['idType']
): string {
  if (!idType || idType === 'Aadhaar') {
    return validateAadhaar(raw);
  }
  if (idType === 'PAN') {
    return validatePan(raw);
  }
  const value = (raw ?? '').trim().toUpperCase();
  const compact = value.replace(/[\s-]/g, '');
  if (!compact) return `${idType} number is required.`;

  if (idType === 'Driving Licence') {
    if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{5,14}$/.test(compact)) {
      return 'Enter a valid Driving Licence number (e.g. TS09 20150012345).';
    }
    return '';
  }

  if (idType === 'Passport') {
    if (!/^[A-Z][0-9A-Z]{6,11}$/.test(compact)) {
      return 'Enter a valid Passport number (e.g. A1234567).';
    }
    return '';
  }

  if (idType === 'Voter ID') {
    if (!/^[A-Z]{2,4}[0-9]{6,8}$/.test(compact)) {
      return 'Enter a valid Voter ID number (e.g. ABC1234567).';
    }
    return '';
  }

  if (compact.length < 4) {
    return 'ID number must be at least 4 characters.';
  }
  return '';
}

export function validateMobileNumber(raw: string | undefined | null): string {
  const value = (raw ?? '').trim();
  if (!value) return 'Mobile number is required.';
  if (/[^0-9+\s()-]/.test(value)) {
    return 'Mobile number can contain digits only.';
  }
  const digits = normalizeIndianMobile(value);
  if (!/^[6-9]\d{9}$/.test(digits)) {
    return 'Enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.';
  }
  return '';
}

export function validateEmail(raw: string | undefined | null, required = false): string {
  const value = (raw ?? '').trim();
  if (!value) return required ? 'Email address is required.' : '';
  if (!EMAIL_RE.test(value)) {
    return 'Enter a valid email address (e.g. name@domain.com).';
  }
  return '';
}

export function validatePersonName(
  raw: string | undefined | null,
  label = 'Name'
): string {
  const value = (raw ?? '').trim();
  if (!value) return `${label} is required.`;
  if (value.length < 2) return `${label} must be at least 2 characters.`;
  if (!PERSON_NAME_RE.test(value)) {
    return `${label} can only use letters, spaces, dots (.), apostrophes (') and hyphens (-).`;
  }
  return '';
}

export function validateLegalName(
  raw: string | undefined | null,
  label = 'Name'
): string {
  const value = (raw ?? '').trim();
  if (!value) return `${label} is required.`;
  if (value.length < 2) return `${label} must be at least 2 characters.`;
  if (!LEGAL_NAME_RE.test(value)) {
    return `${label} allows only letters, numbers, spaces and & . , - ' ( ) /.`;
  }
  return '';
}

export function validateAddress(
  raw: string | undefined | null,
  label = 'Address',
  minLen = 5
): string {
  const value = (raw ?? '').trim();
  if (!value || value === DEFAULT_ADDRESS_PLACEHOLDER) {
    return `${label} is required.`;
  }
  if (value.length < minLen) {
    return `${label} must be at least ${minLen} characters.`;
  }
  if (!ADDRESS_RE.test(value)) {
    return `${label} allows only letters, numbers, spaces and , . - / # ( ) & ' : ;`;
  }
  return '';
}

export function validateSafeCode(
  raw: string | undefined | null,
  label: string,
  minLen = 1
): string {
  const value = (raw ?? '').trim();
  if (!value) return `${label} is required.`;
  if (value.length < minLen) return `${label} must be at least ${minLen} characters.`;
  if (!SAFE_CODE_RE.test(value)) {
    return `${label} allows only letters, numbers, spaces and / . -`;
  }
  return '';
}

export function validatePin(raw: string | undefined | null): string {
  const value = (raw ?? '').trim();
  if (!/^\d{4,8}$/.test(value)) {
    return 'PIN must be 4 to 8 numeric digits.';
  }
  return '';
}

// -----------------------------------------------------------------------------
// Screen Field Maps (Used for Inline Field Errors & Save Guards)
// -----------------------------------------------------------------------------

export function getBuildingInfoErrors(b: BuildingInput | null | undefined): Record<string, string> {
  const errs: Record<string, string> = {};
  if (!b) return { form: 'Building details missing.' };

  const nameErr = validateLegalName(b.name, 'Building Name');
  if (nameErr) errs.name = nameErr;

  if (!Number.isFinite(b.floors) || b.floors < 1 || b.floors > 100 || !Number.isInteger(b.floors)) {
    errs.floors = 'Floors must be a whole number between 1 and 100.';
  }

  const addrErr = validateAddress(b.address, 'Building Address', 5);
  if (addrErr) errs.address = addrErr;

  return errs;
}

export function getOwnerProfileErrors(b: BuildingInput | null | undefined): Record<string, string> {
  const errs: Record<string, string> = {};
  if (!b?.ownerProfile) return { form: 'Owner profile missing.' };
  const p = b.ownerProfile;

  const nameErr = validatePersonName(p.name, 'Owner Full Name');
  if (nameErr) errs.name = nameErr;

  const fatherErr = validatePersonName(p.fatherName, "Father's Name");
  if (fatherErr) errs.fatherName = fatherErr;

  if (!Number.isFinite(p.age) || p.age < 18 || p.age > 120) {
    errs.age = 'Age must be between 18 and 120.';
  }

  const occErr = validateLegalName(p.occupation, 'Occupation');
  if (occErr) errs.occupation = occErr;

  const aadhaarErr = validateAadhaar(p.aadhaarMasked);
  if (aadhaarErr) errs.aadhaarMasked = aadhaarErr;

  const panErr = validatePan(p.panMasked);
  if (panErr) errs.panMasked = panErr;

  const phoneErr = validateMobileNumber(p.phone);
  if (phoneErr) errs.phone = phoneErr;

  const addrErr = validateAddress(p.address, 'Residential Address', 5);
  if (addrErr) errs.address = addrErr;

  return errs;
}

export function getBuildingDefaultsErrors(b: BuildingInput | null | undefined): Record<string, string> {
  const errs: Record<string, string> = {};
  if (!b?.defaults) return { form: 'Agreement defaults missing.' };
  const d = b.defaults;

  if (!Number.isFinite(d.dueDay) || d.dueDay < 1 || d.dueDay > 28) {
    errs.dueDay = 'Rent due day must be between 1 and 28.';
  }
  if (!Number.isFinite(d.noticeDays) || d.noticeDays < 0 || d.noticeDays > 365) {
    errs.noticeDays = 'Notice period must be 0 to 365 days.';
  }
  if (!Number.isFinite(d.escalationPct) || d.escalationPct < 0 || d.escalationPct > 100) {
    errs.escalationPct = 'Escalation % must be 0 to 100.';
  }
  if (!Number.isFinite(d.escalationYears) || d.escalationYears < 1 || d.escalationYears > 10) {
    errs.escalationYears = 'Escalation cycle must be 1 to 10 years.';
  }
  const cityErr = validatePersonName(d.executionPlace, 'Execution City');
  if (cityErr) errs.executionPlace = cityErr;

  return errs;
}

export function getShopFieldErrors(s: ShopInput | null | undefined): Record<string, string> {
  const errs: Record<string, string> = {};
  if (!s) return { form: 'Selected Shop missing.' };

  const numErr = validateSafeCode(s.number, 'Shop Number', 1);
  if (numErr) errs.number = numErr;

  const floorErr = validateSafeCode(s.floor, 'Floor', 2);
  if (floorErr) errs.floor = floorErr;

  const muniErr = validateSafeCode(s.municipalNo, 'Municipal Number', 2);
  if (muniErr) errs.municipalNo = muniErr;

  if (!Number.isFinite(s.areaSqft) || s.areaSqft <= 0 || s.areaSqft > 1000000) {
    errs.areaSqft = 'Area must be between 1 and 10,00,000 sq.ft.';
  }

  const locErr = validateAddress(s.locality, 'Locality', 2);
  if (locErr) errs.locality = locErr;

  if (!Number.isFinite(s.defaultRent) || s.defaultRent <= 0) {
    errs.defaultRent = 'Default monthly rent must be greater than ₹0.';
  }
  if (!Number.isFinite(s.defaultDeposit) || s.defaultDeposit <= 0) {
    errs.defaultDeposit = 'Default security deposit must be greater than ₹0.';
  }

  const nErr = validateAddress(s.boundaries?.n, 'North Boundary', 2);
  if (nErr) errs.n = nErr;
  const sErr = validateAddress(s.boundaries?.s, 'South Boundary', 2);
  if (sErr) errs.s = sErr;
  const eErr = validateAddress(s.boundaries?.e, 'East Boundary', 2);
  if (eErr) errs.e = eErr;
  const wErr = validateAddress(s.boundaries?.w, 'West Boundary', 2);
  if (wErr) errs.w = wErr;

  return errs;
}

export function getTenantFieldErrors(t: TenantInput | null | undefined): Record<string, string> {
  const errs: Record<string, string> = {};
  if (!t) return { form: 'Selected Tenant missing.' };

  if (t.type === 'individual') {
    const nameErr = validatePersonName(t.name, 'Tenant Full Name');
    if (nameErr) errs.name = nameErr;
  } else {
    const firmErr = validateLegalName(t.name, 'Firm / Company Legal Name');
    if (firmErr) errs.name = firmErr;

    const repErr = validatePersonName(t.rep?.name, 'Authorized Representative Name');
    if (repErr) errs.repName = repErr;
  }

  const fatherErr = validatePersonName(t.rep?.fatherName, "Father's / Care-of Name");
  if (fatherErr) errs.fatherName = fatherErr;

  if (!Number.isFinite(t.rep?.age) || t.rep.age < 18 || t.rep.age > 120) {
    errs.age = 'Age must be between 18 and 120.';
  }

  const rawId = t.rep?.idFull?.trim() || t.rep?.idMasked?.trim() || '';
  const idErr = validatePrimaryId(rawId, t.rep?.idType);
  if (idErr) errs.idFull = idErr;

  const panErr = validatePan(t.rep?.panNo);
  if (panErr) errs.panNo = panErr;

  const occErr = validateLegalName(t.rep?.occupation, 'Occupation');
  if (occErr) errs.occupation = occErr;

  const phoneErr = validateMobileNumber(t.phone);
  if (phoneErr) errs.phone = phoneErr;

  const emailErr = validateEmail(t.email, false);
  if (emailErr) errs.email = emailErr;

  const addrErr = validateAddress(t.address, 'Full Address', 5);
  if (addrErr) errs.address = addrErr;

  return errs;
}

// -----------------------------------------------------------------------------
// Backward-Compatible Missing/Invalid Summaries
// -----------------------------------------------------------------------------

export function getMissingBuildingInfoFields(b: BuildingInput | null | undefined): string[] {
  if (!b) return ['Building details'];
  const errs = getBuildingInfoErrors(b);
  const labels: Record<string, string> = {
    name: 'Building Name',
    floors: 'Floors (1–100)',
    address: 'Building Address',
  };
  return Object.keys(errs).map((k) => labels[k] || errs[k]);
}

export function getMissingOwnerProfileFields(b: BuildingInput | null | undefined): string[] {
  if (!b) return ['Owner profile'];
  const errs = getOwnerProfileErrors(b);
  const labels: Record<string, string> = {
    name: 'Owner Full Name',
    fatherName: "Owner Father's Name",
    age: 'Owner Age (18–120)',
    occupation: 'Owner Occupation',
    aadhaarMasked: 'Owner Aadhaar (12 digits)',
    panMasked: 'Owner PAN (10 characters)',
    phone: 'Owner Mobile (10 digits)',
    address: 'Owner Residential Address',
  };
  return Object.keys(errs).map((k) => labels[k] || errs[k]);
}

export function getMissingBuildingDefaultsFields(b: BuildingInput | null | undefined): string[] {
  if (!b) return ['Agreement defaults'];
  const errs = getBuildingDefaultsErrors(b);
  const labels: Record<string, string> = {
    dueDay: 'Rent Due Day (1–28)',
    noticeDays: 'Notice Period (0–365 days)',
    escalationPct: 'Escalation % (0–100)',
    escalationYears: 'Escalation Every (1–10 yrs)',
    executionPlace: 'Execution City',
  };
  return Object.keys(errs).map((k) => labels[k] || errs[k]);
}

export function getMissingBuildingFields(b: BuildingInput | null | undefined): string[] {
  if (!b) return ['Building & Owner profile'];
  return [
    ...getMissingBuildingInfoFields(b),
    ...getMissingOwnerProfileFields(b),
    ...getMissingBuildingDefaultsFields(b),
  ];
}

export function getMissingShopFields(s: ShopInput | null | undefined): string[] {
  if (!s) return ['Selected Shop'];
  const errs = getShopFieldErrors(s);
  const labels: Record<string, string> = {
    number: 'Shop Number',
    floor: 'Floor',
    municipalNo: 'Municipal Number',
    areaSqft: 'Built-up Area (sq.ft.)',
    locality: 'Locality',
    defaultRent: 'Default Monthly Rent',
    defaultDeposit: 'Default Security Deposit',
    n: 'North Boundary',
    s: 'South Boundary',
    e: 'East Boundary',
    w: 'West Boundary',
  };
  return Object.keys(errs).map((k) => labels[k] || errs[k]);
}

export function getMissingTenantFields(t: TenantInput | null | undefined): string[] {
  if (!t) return ['Selected Tenant'];
  const errs = getTenantFieldErrors(t);
  const labels: Record<string, string> = {
    name: t.type === 'individual' ? 'Tenant Full Name' : 'Firm / Company Legal Name',
    repName: 'Authorized Representative Name',
    fatherName: "Father's / Care-of Name",
    age: 'Age (18–120)',
    idFull: !t.rep?.idType || t.rep.idType === 'Aadhaar' ? 'Aadhaar (12 digits)' : `${t.rep.idType} Number`,
    panNo: 'PAN Number (10 characters)',
    occupation: 'Occupation',
    phone: 'Mobile Number (10 digits)',
    email: 'Valid Email Address',
    address: 'Full Address',
  };
  return Object.keys(errs).map((k) => labels[k] || errs[k]);
}

export function getMissingAgreementTermsFields(
  a: AgreementInput,
  selectedIds?: string[]
): string[] {
  const needsLeaseFinancials =
    !selectedIds || selectedIds.length === 0 || selectedIds.some((id) => id !== 'hire');
  const missing: string[] = [];
  if (!a.executionDate?.trim()) missing.push('Execution Date');
  if (validatePersonName(a.executionPlace, 'Execution City')) missing.push('Execution City');
  if (!a.startDate?.trim()) missing.push('Lease Start Date');
  if (!Number.isFinite(a.termYears) || a.termYears < 1 || a.termYears > 99) {
    missing.push('Term (Years)');
  }
  if (!a.endDate?.trim() || (a.startDate && a.endDate <= a.startDate)) {
    missing.push('Calculated End Date (after Start Date)');
  }
  if (needsLeaseFinancials) {
    if (!Number.isFinite(a.rent) || a.rent <= 0) missing.push('Monthly Rent');
    if (!a.rentInWords?.trim()) missing.push('Monthly Rent in Words');
    if (!Number.isFinite(a.deposit) || a.deposit <= 0) missing.push('Security Deposit');
    if (!a.depositInWords?.trim()) missing.push('Security Deposit in Words');
    if (validateLegalName(a.depositMode, 'Deposit Payment Mode')) missing.push('Deposit Payment Mode');
  }
  if (!Number.isFinite(a.dueDay) || a.dueDay < 1 || a.dueDay > 28) {
    missing.push('Rent Due Day (1–28)');
  }
  if (!Number.isFinite(a.noticeDays) || a.noticeDays < 0 || a.noticeDays > 365) {
    missing.push('Notice Period');
  }
  if (!Number.isFinite(a.escalationPct) || a.escalationPct < 0 || a.escalationPct > 100) {
    missing.push('Escalation %');
  }
  if (!Number.isFinite(a.escalationYears) || a.escalationYears < 1 || a.escalationYears > 10) {
    missing.push('Escalation Every (Years)');
  }
  if (validateAddress(a.permittedUse, 'Permitted Business Use', 3)) {
    missing.push('Permitted Business Use');
  }
  return missing;
}

export function getMissingAgreementAddonsFields(a: AgreementInput): string[] {
  const missing: string[] = [];
  if (a.addons.furniture) {
    if (!Number.isFinite(a.hireRent) || a.hireRent <= 0) {
      missing.push('Monthly Hire Charge');
    }
    if (
      !Number.isFinite(a.hireEscalationPct) ||
      a.hireEscalationPct < 0 ||
      a.hireEscalationPct > 100
    ) {
      missing.push('Hire Escalation %');
    }
  }
  return missing;
}

export function getMissingCustomTemplateFields(
  customFields: TemplateCustomField[] | undefined,
  values: Record<string, string> | undefined
): string[] {
  if (!customFields || customFields.length === 0) return [];
  const missing: string[] = [];
  for (const field of customFields) {
    if (field.required && !(values?.[field.key] ?? '').trim()) {
      missing.push(field.label || field.key);
    }
  }
  return missing;
}

export function getMissingWitnessFields(a: AgreementInput): string[] {
  const issues: string[] = [];
  a.witnesses.forEach((w, idx) => {
    const n = w.name?.trim() || '';
    const addr = w.address?.trim() || '';
    if (n && validatePersonName(n, `Witness ${idx + 1} Name`)) {
      issues.push(`Witness ${idx + 1} Name (invalid characters)`);
    }
    if (addr && validateAddress(addr, `Witness ${idx + 1} Address`, 4)) {
      issues.push(`Witness ${idx + 1} Address (invalid characters)`);
    }
  });
  return issues;
}
