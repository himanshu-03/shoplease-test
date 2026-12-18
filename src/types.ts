import type { Timestamp } from 'firebase/firestore';

export const DEFAULT_BUILDING_ID = 'shoplease-main';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'pinghimanshu.in@gmail.com';
export const SUPER_ADMIN_EMAIL = BOOTSTRAPPED_ADMIN_EMAIL;

export const LIMITS = {
  NAME_MAX: 120,
  LONG_NAME_MAX: 160,
  ADDRESS_MAX: 400,
  SHORT_MAX: 40,
  PLACE_MAX: 120,
  LOCALITY_MAX: 160,
  MUNICIPAL_MAX: 80,
  CUSTOM_CLAUSE_MAX: 2000,
  REASON_MAX: 300,
  PERMITTED_USE_MAX: 240,
  TEMPLATE_TEXT_MAX: 40000,
  FURNITURE_MAX: 50,
} as const;

export type MemberRole = 'admin' | 'user';
export type TenantType = 'individual' | 'proprietorship' | 'partnership' | 'company';
export type AgreementStatus = 'draft' | 'active' | 'ended' | 'terminated';
export type EffectiveAgreementStatus = AgreementStatus | 'expiring';
export type ShopStatus = 'occupied' | 'expiring' | 'vacant';
export type TemplateType = 'lease' | 'hire' | 'addendum' | 'custom';
export const PRIMARY_ID_TYPES = ['Aadhaar', 'Driving Licence', 'Passport', 'Voter ID'] as const;
export type PrimaryIdType = (typeof PRIMARY_ID_TYPES)[number];

export interface OwnerProfile {
  name: string;
  fatherName: string;
  age: number;
  occupation: string;
  aadhaarMasked: string;
  panMasked: string;
  address: string;
  phone: string;
}

export interface BuildingDefaults {
  dueDay: number;
  noticeDays: number;
  escalationPct: number;
  escalationYears: number;
  gst: boolean;
  executionPlace: string;
}

export interface Building {
  id: string;
  name: string;
  address: string;
  floors: number;
  ownerProfile: OwnerProfile;
  defaults: BuildingDefaults;
  createdBy: string;
  updatedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserBuildingAccess {
  uid: string;
  buildingId: string;
  buildingName: string;
  role: MemberRole;
  grantedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Member {
  uid: string;
  email: string;
  displayName: string;
  role: MemberRole;
  approvedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AccessRequest {
  uid: string;
  email: string;
  displayName: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Boundaries {
  n: string;
  s: string;
  e: string;
  w: string;
}

export interface Shop {
  id: string;
  buildingId: string;
  number: string;
  floor: string;
  municipalNo: string;
  areaSqft: number;
  locality: string;
  boundaries: Boundaries;
  defaultRent: number;
  defaultDeposit: number;
  createdBy: string;
  updatedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TenantRep {
  name: string;
  fatherName: string;
  age: number;
  idType: PrimaryIdType | 'PAN' | 'Other';
  idMasked: string;
  idFull: string;
  panNo?: string;
  occupation?: string;
}

export interface Tenant {
  id: string;
  buildingId: string;
  type: TenantType;
  name: string;
  rep: TenantRep;
  address: string;
  phone: string;
  email: string;
  createdBy: string;
  updatedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FurnitureItem {
  name: string;
  qty: number;
  condition: string;
}

export interface Witness {
  name: string;
  address: string;
}

export interface AgreementAddons {
  furniture: boolean;
  taxMonth: string;
  gst: boolean;
  customClause: string;
}

export interface Agreement {
  id: string;
  buildingId: string;
  shopId: string;
  tenantId: string;
  status: AgreementStatus;
  leaseTemplateId?: string;
  templateVersion: number;
  executionDate: string;
  executionPlace: string;
  startDate: string;
  termYears: number;
  endDate: string;
  rent: number;
  rentInWords: string;
  deposit: number;
  depositInWords: string;
  depositMode: string;
  dueDay: number;
  noticeDays: number;
  escalationPct: number;
  escalationYears: number;
  hireRent: number;
  hireEscalationPct: number;
  permittedUse: string;
  addons: AgreementAddons;
  furnitureItems: FurnitureItem[];
  witnesses: Witness[];
  customFieldValues?: Record<string, string>;
  terminationDate: string;
  terminationReason: string;
  version: number;
  renewedFrom: string;
  createdBy: string;
  updatedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TemplateCustomField {
  key: string;
  label: string;
  inputType: 'text' | 'number' | 'date';
  required: boolean;
}

export interface LegalTemplate {
  id: string;
  buildingId: string;
  name: string;
  type: TemplateType;
  version: number;
  text: string;
  description?: string;
  customFields?: TemplateCustomField[];
  approved: boolean;
  approvedOn: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface TemplateVersion {
  id: string;
  buildingId: string;
  templateId: string;
  version: number;
  name: string;
  type: TemplateType;
  text: string;
  description: string;
  customFields: TemplateCustomField[];
  approved: boolean;
  approvedOn: string;
  note: string;
  savedBy: string;
  savedByEmail: string;
  savedAt?: Timestamp;
}

export interface Payment {
  id: string;
  buildingId: string;
  agreementId: string;
  month: string;
  due: number;
  received: number;
  date: string;
  mode: string;
  ref: string;
  createdBy: string;
  updatedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AuditEvent {
  id: string;
  buildingId: string;
  whoUid: string;
  whoEmail: string;
  whoName?: string;
  action: string;
  target: string;
  targetId: string;
  targetLabel?: string;
  summary?: string;
  at?: Timestamp;
}

export type NavTab = 'home' | 'premise' | 'agreements' | 'tenants' | 'settings';

