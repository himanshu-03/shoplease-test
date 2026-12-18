import type { Agreement, Building, LegalTemplate, Shop, TemplateCustomField, Tenant } from '../types';
import {
  formatDateDisplay,
  formatDateDMY,
  formatExecutionDateOrdinal,
  formatINR,
  formatNoticeMonthsPhrase,
  formatOrdinalNumber,
  formatRupeesRs,
  formatYearsPhrase,
  numberToIndianWords,
} from './indianFormat';

export const ALLOWED_PLACEHOLDERS = [
  'execution_date',
  'execution_date_ordinal',
  'execution_date_dmy',
  'execution_place',
  'building_name',
  'building_address',
  'owner_name',
  'owner_father_name',
  'owner_age',
  'owner_occupation',
  'owner_aadhaar',
  'owner_pan',
  'owner_aadhaar_masked',
  'owner_pan_masked',
  'owner_address',
  'tenant_name',
  'tenant_type_label',
  'tenant_type_desc',
  'tenant_rep_name',
  'tenant_rep_role',
  'tenant_rep_father_name',
  'tenant_rep_age',
  'tenant_id_type',
  'tenant_id_masked',
  'tenant_aadhaar',
  'tenant_pan',
  'tenant_occupation',
  'lessee_intro_line',
  'tenant_address',
  'tenant_phone',
  'shop_number',
  'shop_floor',
  'municipal_no',
  'area_sqft',
  'locality',
  'boundary_north',
  'boundary_south',
  'boundary_east',
  'boundary_west',
  'start_date',
  'start_date_dmy',
  'end_date',
  'end_date_dmy',
  'term_years',
  'term_years_padded',
  'monthly_rent',
  'monthly_rent_rs',
  'rent_in_words',
  'due_day',
  'due_day_ordinal',
  'escalation_pct',
  'escalation_years',
  'escalation_years_words',
  'security_deposit',
  'security_deposit_rs',
  'deposit_in_words',
  'deposit_mode',
  'notice_days',
  'notice_months_phrase',
  'permitted_use',
  'hire_rent',
  'hire_rent_rs',
  'hire_rent_in_words',
  'hire_escalation_pct',
  'electricity_board',
  'municipal_body',
  'furniture_schedule',
  'tax_month',
  'custom_clause',
  'witness_1_name',
  'witness_1_address',
  'witness_2_name',
  'witness_2_address',
] as const;

export const DEFAULT_LEASE_TEMPLATE = `LEASE DEED

LEASE DEED is made and executed on this {{execution_date_ordinal}} at {{execution_place}}, By and Between:

{{owner_name}} S/o. {{owner_father_name}}, aged about {{owner_age}} years, Aadhar No: {{owner_aadhaar}}, PAN No: {{owner_pan}}, Occ: {{owner_occupation}}, R/o. {{owner_address}}.

Hereinafter referred to as LESSOR which expression unless repugnant to the subject matter or context shall mean and include his heirs, legal representatives, assigns, administrators, successors and transferees-in-interest:

AND

{{lessee_intro_line}}

Hereinafter referred to as the LESSEE which expression unless repugnant to the subject matter or context shall mean and include its heirs, legal representatives, assigns, administrators, successors and transferees-in-interest:

WITNESSETH AS FOLLOWS:

WHEREAS the LESSOR herein is the absolute and unencumbered owner in respect of all that Shop bearing No.{{shop_number}}, {{municipal_no}}, {{building_name}}, {{locality}} comprising and consisting of {{shop_floor}} unit with a builtup area admeasuring {{area_sqft}} sq.ft., situated at {{building_address}}.

AND WHEREAS the LESSEE herein was in need of a premises for the purpose of carrying on business in {{permitted_use}} and finding that the LESSOR herein desirous of letting out the said shop had approached the LESSOR herein and requested him to grant them on lease the afore said shop and had offered to pay a sum of {{monthly_rent_rs}} ({{rent_in_words}}) per month towards rent and the LESSOR herein had agreed to do so provided the rent is paid promptly and regularly every month without any default whatsoever and had already put in possession of the LESSEE herein.

AND WHEREAS the parties herein have decided to reduce to writing and incorporate into a written document all the terms and conditions governing the said revised terms and conditions that they have mutually agreed to.

NOW IN TERMS THEREOF THIS LEASE DEED WITNESSETH AS FOLLOWS:-

1. In pursuance of the said agreement and in consideration of payment of monthly rent hereinafter reserved the LESSOR herein had already delivered vacant and peaceful possession to the LESSEE herein relating to all that Shop bearing Municipal No.{{shop_number}}, {{municipal_no}}, {{building_name}}, {{locality}} comprising and consisting of {{shop_floor}} unit with a builtup area admeasuring {{area_sqft}} sq.ft., situated at {{building_address}} which Shop is morefully described and detailed in the schedule hereto and hereinafter referred to as the DEMISED SHOP and the LESSEE herein hereby, admits and acknowledges the receipt, of the vacant and peaceful possession of the DEMISED SHOP

2. The duration of the said lease shall be for a period of {{term_years}} years commencing from {{start_date_dmy}} and expiring with the end of {{end_date_dmy}}. The tenancy shall however be a monthly tenancy commencing from 1st of every month and expiring with the end of the said month according to English Calendar month.

3. The LESSEE herein shall pay to the LESSOR herein the sum of {{monthly_rent_rs}} ({{rent_in_words}}) per month towards rent in respect of DEMISED SHOP on or before {{due_day_ordinal}} of every succeeding month and obtain valid and proper receipt. Any payment pleaded or alleged by the LESSEE herein without the production of such a receipt shall not be binding on the LESSOR herein.

4. The LESSEE herein had obtained the DEMISED SHOP for the purpose of carrying on business in {{permitted_use}} therein under the name and style of "{{tenant_name}}".

5. The LESSEE herein shall not sublet whole or any part of the DEMISED SHOP or transfer his right under the lease without the prior written consent of the LESSOR herein.

6. The LESSEE herein shall keep the DEMISED SHOP clean and tidy and shall not cause any act of waste or damage to the DEMISED SHOP or to any of its fixtures and fittings.

7. The LESSEE herein is not entitled to make any constructions, structural alterations whatsoever in the DEMISED SHOP without the prior written consent of the LESSOR herein. Any such improvements if made by the LESSEES herein the same shall accrue to the benefit of the LESSOR herein and the LESSEE herein shall not claim any reimbursement in this regard.

8. The LESSEE herein shall permit the LESSOR herein, his agents, representatives, family members to enter the DEMISED SHOP at all reasonable time for periodical inspection.

9. The LESSEE herein shall promptly pay and discharge the electricity charges as per the bills received from the {{electricity_board}}.

10. The LESSEE has to pay to the LESSOR every year one month rent to enable the LESSOR to pay the applicable {{municipal_body}} taxes. In addition to the same the LESSEE herein shall pay the GST to the concerned authorities.

11. The LESSEE herein shall not store any hazardous articles in the DEMISED SHOP or utilize the same in contravention of the law, rule or regulation for the time being in force or that may be enacted at a future date and shall not cause any nuisance during the course of his use and occupation of the DEMISED SHOP.

12. The LESSEE herein shall deliver vacant and peaceful possession of the DEMISED SHOP to the LESSOR herein on the expiry of the lease period stipulated here under or sooner on determination of the lease for breach of the terms and conditions contained herein, in as good condition as it was when it was leased out to the LESSEE herein subject to reasonable wear and tear.

13. Notwithstanding the period of {{term_years_padded}} years stipulated under this deed, should the LESSEE herein contravene any of the terms and conditions of this deed the LESSOR herein shall be entitled to terminate the lease of the LESSEE herein by giving {{notice_months_phrase}} notice of termination in respect of the DEMISED SHOP not necessarily expiring with the end of month of the tenancy.

14. The LESSEE herein shall handover and deliver back the physical and vacant possession of the DEMISED SHOP herein on the expiry of the period of lease stipulated under this deed. The LESSEE herein shall handover vacant and peaceful possession of the DEMISED SHOP to the LESSOR herein.

15. In the event if LESSEE herein desirous of continuing to be in occupation of DEMISED SHOP even after expiry of the lease period stipulated in this deed the LESSEE herein have agreed and undertook to enhance the monthly rent by {{escalation_pct}}% for every {{escalation_years_words}} period on the then existing rent and the LESSEE herein has absolutely no objection whatsoever in this regard.

16. The LESSEE shall comply with all {{municipal_body}} or any other statutory bodies requirement/any other law, rules and regulations governing the running of the {{permitted_use}} business that the LESSEE may carry in the DEMISED SHOP. The LESSEE shall be answerable and liable for any of the contraventions / violations that may be found in violation of any law in vogue and the LESSOR shall not be answerable nor liable for any of the unlawful acts of the LESSEE that may be committed in the DEMISED SHOP and that the LESSEE shall indemnify with the LESSOR for any hardship and loss that may be cause to the LESSOR on account of acts of the LESSEE.

17. The LESSEE herein had already deposited with the LESSORS herein the sum of {{security_deposit_rs}} ({{deposit_in_words}}) by way of {{deposit_mode}}. The LESSOR admits and acknowledges the said sum which sum represents advance security deposit paid in respect of lease of the DEMISED SHOP which security deposit is refundable without any interest on the date of handing over vacant and peaceful possession of the said Shop subject to adjustment of arrears of rent, property taxes payable to {{municipal_body}}, GST, electricity consumption charges, and damage if any caused to the DEMISED SHOP or to any of its fixtures and fittings.

SCHEDULE OF THE DEMISED SHOP

All that Shop bearing Municipal No.{{shop_number}}, {{municipal_no}}, {{building_name}}, {{locality}} comprising and consisting of {{shop_floor}} unit with a builtup area admeasuring {{area_sqft}} sq.ft., situated at {{building_address}}, and bounded on:

NORTH : {{boundary_north}}
WEST : {{boundary_west}}
SOUTH : {{boundary_south}}
EAST : {{boundary_east}}

IN WITNESS WHEREOF the parties herein have subscribed their respective signatures to this LEASE DEED out of their own free will and consent on the day, month and year first mentioned above in the presence of the following witnesses.`;

export const DEFAULT_HIRE_TEMPLATE = `AGREEMENT FOR HIRE OF FURNITURE, FIXTURES AND FITTINGS

AGREEMENT FOR HIRE OF FURNITURE, FIXTURES AND FITTINGS made and executed on this {{execution_date_ordinal}}, at {{execution_place}}, by and between:

{{owner_name}} S/o. {{owner_father_name}}, aged about {{owner_age}} years, Aadhar No: {{owner_aadhaar}}, PAN No: {{owner_pan}}, Occ: {{owner_occupation}}, R/o. {{owner_address}}.

Hereinafter referred to as the "LESSOR" which expression unless repugnant to the subject matter or context shall mean and include his heirs legal representatives, assigns, administrators, successors and transferees-in-interest, of the ONE PART.

AND

{{lessee_intro_line}}

Hereinafter referred to as the "LESSEE" which expression unless repugnant to the subject matter or context shall mean and include its legal representatives assigns, administrators, successors and transferees-in-interest, of the OTHER PART;

WHEREAS the LESSOR herein is the absolute and unencumbered owner in respect of all that Shop bearing Municipal No.{{shop_number}}, {{municipal_no}}, {{building_name}}, {{locality}} comprising and consisting of {{shop_floor}} unit with a builtup area admeasuring {{area_sqft}} sq.ft., situated at {{building_address}}.

AND WHEREAS the LESSEE herein had obtained the aforesaid property on lease from the LESSOR herein for the purpose of carrying on business in {{permitted_use}} therein under the name and style of "{{tenant_name}}" therein.

AND WHEREAS all the terms and conditions mutually agreed to by the LESSORS herein and the LESSEE herein governing the said Lease were reduced to writing and incorporated in the separate Lease Deed dt.{{execution_date_dmy}}, duly executed by and between the LESSOR herein on one hand and the LESSEE on the other, for a period of {{term_years}} years, commencing from {{start_date_dmy}} and expiring with the end of {{end_date_dmy}}.

AND WHEREAS the LESSOR herein is also the owner and possessor in respect of all that Furniture, Fixtures & Fittings stocked and stored in the aforementioned property and more fully detailed in the schedule annexed to this deed.

AND WHEREAS the LESSEE herein had approached the LESSORS herein and requested them to permit him to make use of the said Furniture, Fixtures & Fittings stocked and stored in the aforementioned property for the said period of {{term_years}} years commencing from {{start_date_dmy}} and had offered to pay a sum of {{hire_rent_rs}} ({{hire_rent_in_words}}) per month towards hire charges and the LESSOR herein had agreed to do so subject to the reimbursement by the LESSEE to the LESSOR herein the said hire charges more fully detailed in para 2 hereunder and subject to the terms and conditions contained hereunder promptly and regularly every month without any default whatsoever and had already permitted the LESSEE herein for usage of the said furniture, fixtures and fittings.

AND WHEREAS the parties herein are desirous of recording the said terms and conditions of the hire of the said Furniture, Fixtures & Fittings, stocked & stored in schedule mentioned property mutually agreed to more fully described and detailed in the schedule hereto.

NOW IN TERMS THEREOF THIS DEED WITNESSETH AS FOLLOWS:

1. The LESSORS herein already permitted the LESSEE herein to make use all the Furniture, Fixtures & Fittings stocked and stored in the aforementioned shop that Shop bearing Municipal No.{{shop_number}}, {{municipal_no}}, {{building_name}}, {{locality}} comprising and consisting of {{shop_floor}} unit with a builtup area admeasuring {{area_sqft}} sq.ft., situated at {{building_address}}, for a period of {{term_years}} years commencing from {{start_date_dmy}} and expiring with the end of {{end_date_dmy}} all that Furniture, Fixtures & Fittings which are morefully described and detailed in the schedule mentioned hereto.

2. The LESSEE herein shall pay to the LESSOR herein by {{due_day_ordinal}} of every succeeding month in advance the sum mentioned hereunder towards the hire charges for the said Furniture, Fixtures & Fittings stocked and stored in the aforementioned property at the rate of {{hire_rent_rs}} ({{hire_rent_in_words}}) per month. The LESSEE herein shall pay to the LESSOR herein the said hire charges as stipulated above along with the monthly rent agreed to be paid separately for the DEMISED PROPERTY payable to the LESSOR herein promptly and regularly without any default whatsoever. The said hire charges for furniture, fixtures & fittings, shall be increased and enhanced by {{hire_escalation_pct}}% after the expiry of {{escalation_years_words}} period.

3. The LESSEE shall not at any time during the period of this agreement or extended period thereof, sell and/ or transfer their right in the Furniture, Fixtures & Fittings stocked and stored in the aforementioned property as a whole or in any part to any person/s, institution etc.,

4. The LESSEE herein shall be responsible for maintaining the said Furniture, Fixtures & Fittings stocked and stored in the aforementioned property detailed in the schedule annexed hereto, in good condition. The Lessee shall ensure that all the Furniture, Fixtures & Fittings stocked and stored in the aforementioned property are kept in good and working condition to the satisfaction of the LESSOR.

5. The LESSEE herein shall provide adequate assistance to the LESSOR in respect of access to the Furniture, Fixtures & Fittings stocked and stored in the aforementioned property, for periodical inspection.

6. It is expressly agreed between the parties hereto that this agreement for Hire of Furniture, Fixtures and Fittings entered into by and between the LESSOR and the Lessee herein, is co-existent, co-occuring and co-terminus with the separate Lease Deed dt. {{execution_date_dmy}} executed by and between the parties hereto in relation to the lease in respect of all that schedule mentioned property.

7. The LESSOR and LESSEE herein hereby specifically agree that so long as the Lease Deed in respect of the DEMISED SHOP already entered into by a separate deed between the parties herein is in force this Hire Agreement cannot be terminated by either of the parties.

SCHEDULE OF THE FURNITURE, FIXTURES & FITTINGS

All that Fixtures, Fittings stocked and stored in Shop bearing Municipal No.{{shop_number}}, {{municipal_no}}, {{building_name}}, {{locality}} comprising and consisting of {{shop_floor}} unit with a builtup area admeasuring {{area_sqft}} sq.ft., situated at {{building_address}}, and bounded on:

NORTH : {{boundary_north}}
WEST : {{boundary_west}}
SOUTH : {{boundary_south}}
EAST : {{boundary_east}}

IN WITNESS WHEREOF the parties herein have subscribed their respective signatures to this AGREEMENT FOR HIRE OF FURNITURE, FIXTURE AND FITTINGS out of their own free will and consent on the day, month and year first mentioned above in the presence of the following witnesses.`;

export const DEFAULT_ADDENDUM_TEMPLATE = `DEED OF RENEWAL & RENT ESCALATION ADDENDUM

This Deed of Renewal and Rent Escalation Addendum is executed on {{execution_date_ordinal}} at {{execution_place}}.

BETWEEN

{{owner_name}}, S/o. {{owner_father_name}}, aged about {{owner_age}} years, Aadhar No: {{owner_aadhaar}}, PAN No: {{owner_pan}}, Occ: {{owner_occupation}}, R/o. {{owner_address}} (hereinafter called the "LESSOR") of the ONE PART;

AND

{{lessee_intro_line}} (hereinafter called the "LESSEE") of the OTHER PART.

WHEREAS the LESSOR and LESSEE entered into a Commercial Lease for Shop bearing Municipal No.{{shop_number}}, {{municipal_no}}, {{building_name}}, {{locality}} ({{shop_floor}}, {{area_sqft}} sq.ft.) and now mutually agree to renew the lease term and revise the monthly rent upon the terms set out below:

1. The lease of Shop No.{{shop_number}} is hereby extended for a further term of {{term_years}} years commencing from {{start_date_dmy}} and expiring on {{end_date_dmy}}.

2. The revised monthly rent during the renewal period shall be {{monthly_rent_rs}} ({{rent_in_words}}), payable on or before {{due_day_ordinal}} of every succeeding month. Thereafter, rent shall enhance by {{escalation_pct}}% for every {{escalation_years_words}} period.

3. The refundable interest-free security deposit of {{security_deposit_rs}} ({{deposit_in_words}}) already held via {{deposit_mode}} shall continue as security for this renewed term.

All other covenants, boundaries, and conditions of the original Lease Deed not expressly modified herein shall remain binding and in full force.

IN WITNESS WHEREOF the LESSOR and LESSEE have signed this Renewal Addendum on the day, month and year first mentioned above in the presence of the following witnesses.`;

export const CUSTOM_TEMPLATE_STARTER = `CUSTOM COMMERCIAL AGREEMENT

Executed on {{execution_date_ordinal}} at {{execution_place}} between {{owner_name}} (LESSOR) and {{tenant_name}} (LESSEE) for Shop No.{{shop_number}}, {{shop_floor}}, "{{building_name}}".

1. Term: {{term_years}} years from {{start_date_dmy}} to {{end_date_dmy}}. Monthly Rent: {{monthly_rent_rs}} ({{rent_in_words}}).

2. Terms: Write your custom clauses here and insert dynamic fields below.`;

const TENANT_TYPE_LABELS: Record<Tenant['type'], string> = {
  individual: 'Individual',
  proprietorship: 'Proprietorship Concern',
  partnership: 'Partnership Firm',
  company: 'Private/Public Limited Company',
};

const TENANT_TYPE_DESC: Record<Tenant['type'], string> = {
  individual: 'an individual',
  proprietorship: 'a proprietary concern',
  partnership: 'a partnership firm',
  company: 'a company',
};

const TENANT_REP_ROLE: Record<Tenant['type'], string> = {
  individual: '',
  proprietorship: 'Proprietor',
  partnership: 'Partner',
  company: 'Authorized Signatory',
};

export const BUILTIN_TEMPLATES_META: Array<{
  id: string;
  name: string;
  type: 'lease' | 'hire' | 'addendum';
  description: string;
  defaultText: string;
}> = [
  {
    id: 'lease',
    name: 'Lease Deed',
    type: 'lease',
    description: 'Commercial shop lease deed with boundaries & terms',
    defaultText: DEFAULT_LEASE_TEMPLATE,
  },
  {
    id: 'hire',
    name: 'Agreement for Hire of Furniture, Fixtures & Fittings',
    type: 'hire',
    description: 'Linked hire agreement for furniture, fixtures & fittings',
    defaultText: DEFAULT_HIRE_TEMPLATE,
  },
  {
    id: 'addendum',
    name: 'Renewal & Rent Escalation Addendum',
    type: 'addendum',
    description: 'Extends an existing lease term with revised rent & escalation cycle',
    defaultText: DEFAULT_ADDENDUM_TEMPLATE,
  },
];

export function resolveEffectiveTemplateText(
  stored: LegalTemplate | undefined,
  kind: 'lease' | 'hire' | 'addendum' | 'custom'
): string {
  const fallback =
    kind === 'hire'
      ? DEFAULT_HIRE_TEMPLATE
      : kind === 'addendum'
      ? DEFAULT_ADDENDUM_TEMPLATE
      : DEFAULT_LEASE_TEMPLATE;

  if (!stored || !stored.text?.trim()) return fallback;
  const trimmed = stored.text.trim();
  const isUntouchedLegacyDraft =
    stored.version === 1 &&
    (trimmed.startsWith('DEED OF COMMERCIAL LEASE (DRAFT)') ||
      trimmed.startsWith('AGREEMENT FOR HIRE OF FURNITURE & FITTINGS (DRAFT)') ||
      trimmed.startsWith('DEED OF RENEWAL & RENT ESCALATION ADDENDUM (DRAFT)') ||
      (!stored.approved && trimmed.includes('Shop bearing No.{{shop_number}}, Municipal No.{{municipal_no}}')));

  if (isUntouchedLegacyDraft) {
    return fallback;
  }
  return stored.text;
}

export function buildMergedTemplates(
  storedTemplates: LegalTemplate[]
): Array<LegalTemplate & { isBuiltin: boolean; fallbackText?: string }> {
  const map = new Map<string, LegalTemplate>();
  for (const t of storedTemplates) {
    map.set(t.id, t);
  }

  const builtins: Array<LegalTemplate & { isBuiltin: boolean; fallbackText?: string }> =
    BUILTIN_TEMPLATES_META.map((base) => {
      const stored = map.get(base.id);
      if (stored) {
        return {
          ...stored,
          text: resolveEffectiveTemplateText(stored, base.type),
          isBuiltin: true,
          fallbackText: base.defaultText,
        };
      }
      return {
        id: base.id,
        buildingId: '',
        name: base.name,
        type: base.type,
        version: 1,
        text: base.defaultText,
        description: base.description,
        customFields: [],
        approved: false,
        approvedOn: '',
        updatedBy: '',
        isBuiltin: true,
        fallbackText: base.defaultText,
      };
    });

  const customs = storedTemplates
    .filter((t) => !BUILTIN_TEMPLATES_META.some((b) => b.id === t.id))
    .map((t) => ({ ...t, isBuiltin: false }));

  return [...builtins, ...customs];
}

export function getSelectedTemplateIds(
  agreement: Pick<Agreement, 'leaseTemplateId' | 'addons' | 'customFieldValues'>,
  availableTemplates: LegalTemplate[]
): string[] {
  const validIds = new Set(availableTemplates.map((t) => t.id));
  const rawList = agreement.customFieldValues?.selected_template_ids?.trim();
  if (rawList) {
    const parsed = rawList
      .split(',')
      .map((s) => s.trim())
      .filter((id) => Boolean(id) && (validIds.size === 0 || validIds.has(id)));
    if (parsed.length > 0) {
      return Array.from(new Set(parsed));
    }
  }

  const fallback: string[] = [];
  const primaryId = agreement.leaseTemplateId?.trim() || 'lease';
  if (validIds.size === 0 || validIds.has(primaryId)) {
    fallback.push(primaryId);
  } else if (validIds.has('lease')) {
    fallback.push('lease');
  }
  if (agreement.addons?.furniture && !fallback.includes('hire') && (validIds.size === 0 || validIds.has('hire'))) {
    fallback.push('hire');
  }
  return fallback.length > 0 ? fallback : ['lease'];
}

export interface TemplateRenderResult {
  text: string;
  missingPlaceholders: string[];
  unknownPlaceholders: string[];
}

export function sanitizeFieldKey(label: string): string {
  const cleaned = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  if (!cleaned) return `dyn_field_${Date.now().toString(36).slice(-4)}`;
  return cleaned.startsWith('dyn_') ? cleaned : `dyn_${cleaned}`;
}

export function findUnknownPlaceholders(
  templateText: string,
  customFields: TemplateCustomField[] = []
): string[] {
  const allowed = new Set<string>([...ALLOWED_PLACEHOLDERS, ...customFields.map((f) => f.key)]);
  const matches = templateText.matchAll(/\{\{([a-zA-Z0-9_]+)\}\}/g);
  const unknown = new Set<string>();
  for (const m of matches) {
    const key = m[1];
    if (!allowed.has(key)) {
      unknown.add(key);
    }
  }
  return Array.from(unknown);
}

export function renderAgreementTemplate(
  templateText: string,
  ctx: {
    building: Building;
    shop?: Shop | null;
    tenant?: Tenant | null;
    agreement: Agreement;
    customFields?: TemplateCustomField[];
  }
): TemplateRenderResult {
  const { building, shop, tenant, agreement, customFields = [] } = ctx;
  const w1 = agreement.witnesses[0] ?? { name: '', address: '' };
  const w2 = agreement.witnesses[1] ?? { name: '', address: '' };

  const tenantAadhaar = tenant ? (tenant.rep.idFull?.trim() || tenant.rep.idMasked?.trim() || '') : '';
  const tenantPan = tenant
    ? (tenant.rep.panNo?.trim() || (tenant.rep.idType === 'PAN' ? tenantAadhaar : ''))
    : '';
  const tenantOccupation = tenant?.rep.occupation?.trim() || '';
  const tenantRepName = tenant?.rep.name?.trim() || tenant?.name || '';
  const tenantFather = tenant?.rep.fatherName?.trim() || '';
  const tenantAge = tenant?.rep.age ? String(tenant.rep.age) : '';
  const tenantAddress = tenant?.address?.trim() || '';
  const tenantTypeDesc = tenant ? TENANT_TYPE_DESC[tenant.type] : '';
  const tenantIdLabel =
    !tenant?.rep.idType || tenant.rep.idType === 'Aadhaar'
      ? 'Aadhar no'
      : `${tenant.rep.idType} no`;

  const lesseeIntroLine = tenant
    ? tenant.type === 'individual'
      ? `${tenant.name} C/o ${tenantFather}, aged about ${tenantAge} years, ${tenantIdLabel}: ${tenantAadhaar}, PAN No: ${tenantPan} Occ: ${tenantOccupation} R/o. ${tenantAddress}.`
      : `${tenant.name} ${tenantTypeDesc} represented by ${tenantRepName} C/o ${tenantFather}, aged about ${tenantAge} years, ${tenantIdLabel}: ${tenantAadhaar}, PAN No: ${tenantPan} Occ: ${tenantOccupation} R/o. ${tenantAddress}.`
    : '';

  const furnitureSchedule =
    agreement.furnitureItems.length > 0
      ? agreement.furnitureItems
          .map((item, idx) => `${idx + 1}. ${item.name} — Qty: ${item.qty} (${item.condition || 'Good'})`)
          .join('\n')
      : 'All Fixtures, Fittings stocked and stored in the schedule shop.';

  const electricityBoard = agreement.customFieldValues?.electricity_board?.trim() || '';
  const municipalBody = agreement.customFieldValues?.municipal_body?.trim() || '';
  const hireRentWords =
    agreement.customFieldValues?.hire_rent_in_words?.trim() ||
    (agreement.hireRent > 0 ? numberToIndianWords(agreement.hireRent) : '');

  const map: Record<string, string> = {
    execution_date: formatDateDisplay(agreement.executionDate),
    execution_date_ordinal: formatExecutionDateOrdinal(agreement.executionDate),
    execution_date_dmy: formatDateDMY(agreement.executionDate),
    execution_place: agreement.executionPlace,
    building_name: building.name,
    building_address: building.address,
    owner_name: building.ownerProfile.name,
    owner_father_name: building.ownerProfile.fatherName,
    owner_age: building.ownerProfile.age ? String(building.ownerProfile.age) : '',
    owner_occupation: building.ownerProfile.occupation,
    owner_aadhaar: building.ownerProfile.aadhaarMasked,
    owner_pan: building.ownerProfile.panMasked,
    owner_aadhaar_masked: building.ownerProfile.aadhaarMasked,
    owner_pan_masked: building.ownerProfile.panMasked,
    owner_address: building.ownerProfile.address,
    tenant_name: tenant?.name ?? '',
    tenant_type_label: tenant ? TENANT_TYPE_LABELS[tenant.type] : '',
    tenant_type_desc: tenantTypeDesc,
    tenant_rep_name: tenantRepName,
    tenant_rep_role: tenant ? TENANT_REP_ROLE[tenant.type] : '',
    tenant_rep_father_name: tenantFather,
    tenant_rep_age: tenantAge,
    tenant_id_type: tenant ? (tenant.rep.idType || 'Aadhaar') : '',
    tenant_id_masked: tenant?.rep.idMasked ?? '',
    tenant_aadhaar: tenantAadhaar,
    tenant_pan: tenantPan,
    tenant_occupation: tenantOccupation,
    lessee_intro_line: lesseeIntroLine,
    tenant_address: tenantAddress,
    tenant_phone: tenant?.phone ?? '',
    shop_number: shop?.number ?? '',
    shop_floor: shop?.floor ?? '',
    municipal_no: shop?.municipalNo ?? '',
    area_sqft: shop?.areaSqft ? String(shop.areaSqft) : '',
    locality: shop?.locality ?? '',
    boundary_north: shop?.boundaries.n ?? '',
    boundary_south: shop?.boundaries.s ?? '',
    boundary_east: shop?.boundaries.e ?? '',
    boundary_west: shop?.boundaries.w ?? '',
    start_date: formatDateDisplay(agreement.startDate),
    start_date_dmy: formatDateDMY(agreement.startDate),
    end_date: formatDateDisplay(agreement.endDate),
    end_date_dmy: formatDateDMY(agreement.endDate),
    term_years: String(agreement.termYears),
    term_years_padded: String(agreement.termYears).padStart(2, '0'),
    monthly_rent: formatINR(agreement.rent),
    monthly_rent_rs: formatRupeesRs(agreement.rent),
    rent_in_words: agreement.rentInWords,
    due_day: String(agreement.dueDay),
    due_day_ordinal: formatOrdinalNumber(agreement.dueDay),
    escalation_pct: String(agreement.escalationPct),
    escalation_years: String(agreement.escalationYears),
    escalation_years_words: formatYearsPhrase(agreement.escalationYears),
    security_deposit: formatINR(agreement.deposit),
    security_deposit_rs: formatRupeesRs(agreement.deposit),
    deposit_in_words: agreement.depositInWords,
    deposit_mode: agreement.depositMode,
    notice_days: String(agreement.noticeDays),
    notice_months_phrase: formatNoticeMonthsPhrase(agreement.noticeDays),
    permitted_use: agreement.permittedUse,
    hire_rent: formatINR(agreement.hireRent),
    hire_rent_rs: formatRupeesRs(agreement.hireRent),
    hire_rent_in_words: hireRentWords,
    hire_escalation_pct: String(agreement.hireEscalationPct),
    electricity_board: electricityBoard,
    municipal_body: municipalBody,
    furniture_schedule: furnitureSchedule,
    tax_month: agreement.addons.taxMonth,
    custom_clause: agreement.addons.customClause,
    witness_1_name: w1.name,
    witness_1_address: w1.address,
    witness_2_name: w2.name,
    witness_2_address: w2.address,
  };

  const customFieldMap = new Map<string, TemplateCustomField>();
  for (const cf of customFields) {
    customFieldMap.set(cf.key, cf);
    const rawVal = agreement.customFieldValues?.[cf.key] ?? '';
    map[cf.key] = cf.inputType === 'date' && rawVal ? formatDateDisplay(rawVal) : rawVal;
  }

  let processed = templateText;
  const conditionals: Array<[string, boolean]> = [
    ['if_furniture', Boolean(agreement.addons.furniture)],
    ['if_gst', Boolean(agreement.addons.gst)],
    ['if_tax_month', Boolean(agreement.addons.taxMonth.trim())],
    ['if_custom_clause', Boolean(agreement.addons.customClause.trim())],
  ];

  for (const [tag, enabled] of conditionals) {
    const regex = new RegExp(`\\{\\{#${tag}\\}\\}([\\s\\S]*?)\\{\\{\\/${tag}\\}\\}`, 'g');
    processed = processed.replace(regex, (_, inner: string) => (enabled ? inner.trim() : ''));
  }

  const missingPlaceholders: string[] = [];
  const unknownPlaceholders = findUnknownPlaceholders(processed, customFields);

  processed = processed.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_, key: string) => {
    if (!(key in map)) {
      return `[[UNKNOWN: ${key}]]`;
    }
    const val = map[key]?.trim();
    if (!val) {
      const cf = customFieldMap.get(key);
      if (cf && !cf.required) {
        return '—';
      }
      const label = cf ? cf.label : key;
      if (!missingPlaceholders.includes(label)) missingPlaceholders.push(label);
      return `[[MISSING: ${key}]]`;
    }
    return val;
  });

  processed = processed.replace(/\n{3,}/g, '\n\n').trim();

  return {
    text: processed,
    missingPlaceholders,
    unknownPlaceholders,
  };
}
