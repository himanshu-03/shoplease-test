import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FileText,
  Lock,
  Plus,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { LegalDocumentPreview } from '../components/LegalDocumentPreview';
import { ModalShell } from '../components/ModalShell';
import { NumericInput } from '../components/NumericInput';
import type { Agreement, Tenant } from '../types';
import {
  calculateLeaseEndDate,
  computeEscalationSchedule,
  computeShopStatus,
  formatDateCompactDMY,
  formatDateDisplay,
  formatINR,
  maskIdNumber,
  numberToIndianWords,
  todayISO,
} from '../utils/indianFormat';
import {
  createAgreementPdfDocs,
  createSingleAgreementPdfDoc,
  downloadMultiplePdfs,
  downloadPdf,
  shareOrDownloadMultiplePdfs,
} from '../utils/pdfGenerator';
import {
  buildMergedTemplates,
  getSelectedTemplateIds,
  renderAgreementTemplate,
} from '../utils/templates';
import { TenantFormModal } from './TenantsScreen';
import {
  getMissingAgreementAddonsFields,
  getMissingAgreementTermsFields,
  getMissingBuildingFields,
  getMissingCustomTemplateFields,
  getMissingShopFields,
  getMissingTenantFields,
  getMissingWitnessFields,
  validateAddress,
  validateLegalName,
  validatePersonName,
  validateSafeCode,
} from '../utils/validation';

interface AgreementWizardModalProps {
  initialAgreement?: Partial<Agreement> | null;
  editingId?: string;
  preselectedShopId?: string;
  renewingOldId?: string;
  onClose: () => void;
  onSaved: (agreementId: string) => void;
  onGoToSettings?: () => void;
  onModifyExisting?: (agr: Agreement) => void;
  onRenewExisting?: (agr: Agreement) => void;
}

const STEPS = [
  'Shop',
  'Tenant',
  'Agreements',
  'Hire & Extra',
  'Review',
  'Witness & PDF',
] as const;

export const AgreementWizardModal: React.FC<AgreementWizardModalProps> = ({
  initialAgreement,
  editingId,
  preselectedShopId,
  renewingOldId,
  onClose,
  onSaved,
  onGoToSettings,
  onModifyExisting,
  onRenewExisting,
}) => {
  const { building, shops, tenants, templates, saveTenant, saveAgreement, agreements } = useData();

  const defaults = building?.defaults ?? {
    dueDay: 0,
    noticeDays: 0,
    escalationPct: 0,
    escalationYears: 0,
    gst: false,
    executionPlace: '',
  };

  const mergedTemplates = useMemo(() => buildMergedTemplates(templates), [templates]);
  const isNewCreation = !editingId && !renewingOldId;

  const shopOccupancyMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeShopStatus>>();
    for (const s of shops) {
      map.set(s.id, computeShopStatus(s.id, agreements));
    }
    return map;
  }, [shops, agreements]);

  const initialShopId = useMemo(() => {
    const requested = initialAgreement?.shopId || preselectedShopId;
    if (requested) {
      if (!isNewCreation) return requested;
      const occ = shopOccupancyMap.get(requested);
      if (!occ?.currentAgreement) return requested;
    }
    if (isNewCreation) {
      const firstVacant = shops.find((s) => !shopOccupancyMap.get(s.id)?.currentAgreement);
      return firstVacant?.id || '';
    }
    return shops[0]?.id || '';
  }, [initialAgreement?.shopId, preselectedShopId, isNewCreation, shops, shopOccupancyMap]);

  const firstShop = shops.find((s) => s.id === initialShopId);

  const initialSelectedIds = useMemo(() => {
    if (initialAgreement) {
      if (renewingOldId && !initialAgreement.customFieldValues?.selected_template_ids) {
        const list = mergedTemplates.some((t) => t.id === 'addendum') ? ['addendum'] : ['lease'];
        if (initialAgreement.addons?.furniture) list.push('hire');
        return list;
      }
      return getSelectedTemplateIds(
        {
          leaseTemplateId: initialAgreement.leaseTemplateId,
          addons: initialAgreement.addons || {
            furniture: false,
            taxMonth: '',
            gst: false,
            customClause: '',
          },
          customFieldValues: initialAgreement.customFieldValues,
        },
        mergedTemplates
      );
    }
    return ['lease', 'hire'];
  }, [initialAgreement, renewingOldId, mergedTemplates]);

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [previewDocId, setPreviewDocId] = useState<string>(initialSelectedIds[0] || 'lease');

  // Inline Add Tenant Modal inside Step 2
  const [showNewTenant, setShowNewTenant] = useState(false);
  const [newTenantSaving, setNewTenantSaving] = useState(false);
  const [newTenantError, setNewTenantError] = useState('');
  const [newTenantForm, setNewTenantForm] = useState<
    Omit<Tenant, 'id' | 'buildingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>
  >({
    type: 'proprietorship',
    name: '',
    rep: {
      name: '',
      fatherName: '',
      age: 0,
      idType: 'Aadhaar',
      idMasked: '',
      idFull: '',
      panNo: '',
      occupation: '',
    },
    address: '',
    phone: '',
    email: '',
  });

  const initialStart = initialAgreement?.startDate || todayISO();
  const initialYears = initialAgreement?.termYears ?? 0;
  const initialRent = initialAgreement?.rent ?? firstShop?.defaultRent ?? 0;
  const initialDeposit = initialAgreement?.deposit ?? firstShop?.defaultDeposit ?? 0;
  const initialHireRent = initialAgreement?.hireRent ?? 0;

  const primaryInitialId =
    initialSelectedIds.find((id) => id !== 'hire') || initialSelectedIds[0] || 'lease';
  const initialTpl = mergedTemplates.find((t) => t.id === primaryInitialId) || mergedTemplates[0];

  const [form, setForm] = useState<
    Omit<Agreement, 'id' | 'buildingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>
  >({
    shopId: initialShopId,
    tenantId: initialAgreement?.tenantId || tenants[0]?.id || '',
    status: initialAgreement?.status || 'draft',
    leaseTemplateId: primaryInitialId,
    templateVersion: initialAgreement?.templateVersion || initialTpl?.version || 1,
    executionDate: initialAgreement?.executionDate || todayISO(),
    executionPlace: initialAgreement?.executionPlace ?? defaults.executionPlace ?? '',
    startDate: initialStart,
    termYears: initialYears,
    endDate:
      initialAgreement?.endDate ||
      (initialYears > 0 ? calculateLeaseEndDate(initialStart, initialYears) : ''),
    rent: initialRent,
    rentInWords:
      initialAgreement?.rentInWords || (initialRent > 0 ? numberToIndianWords(initialRent) : ''),
    deposit: initialDeposit,
    depositInWords:
      initialAgreement?.depositInWords ||
      (initialDeposit > 0 ? numberToIndianWords(initialDeposit) : ''),
    depositMode: initialAgreement?.depositMode || '',
    dueDay: initialAgreement?.dueDay ?? defaults.dueDay,
    noticeDays: initialAgreement?.noticeDays ?? defaults.noticeDays,
    escalationPct: initialAgreement?.escalationPct ?? defaults.escalationPct,
    escalationYears: initialAgreement?.escalationYears ?? defaults.escalationYears,
    hireRent: initialHireRent,
    hireEscalationPct: initialAgreement?.hireEscalationPct ?? defaults.escalationPct,
    permittedUse: initialAgreement?.permittedUse || '',
    addons: {
      furniture: initialSelectedIds.includes('hire'),
      taxMonth: initialAgreement?.addons?.taxMonth || '',
      gst: initialAgreement?.addons?.gst ?? false,
      customClause: initialAgreement?.addons?.customClause || '',
    },
    furnitureItems: initialAgreement?.furnitureItems || [],
    witnesses: initialAgreement?.witnesses?.length
      ? initialAgreement.witnesses
      : [
          { name: '', address: '' },
          { name: '', address: '' },
        ],
    customFieldValues: {
      ...(initialHireRent > 0 ? { hire_rent_in_words: numberToIndianWords(initialHireRent) } : {}),
      ...(initialAgreement?.customFieldValues || {}),
      selected_template_ids: initialSelectedIds.join(','),
    },
    terminationDate: initialAgreement?.terminationDate || '',
    terminationReason: initialAgreement?.terminationReason || '',
    version: initialAgreement?.version || 1,
    renewedFrom: initialAgreement?.renewedFrom || renewingOldId || '',
  });

  const selectedTemplateIds = useMemo(
    () => getSelectedTemplateIds(form, mergedTemplates),
    [form, mergedTemplates]
  );

  const selectedTemplates = useMemo(
    () =>
      selectedTemplateIds
        .map((id) => mergedTemplates.find((t) => t.id === id))
        .filter((t): t is (typeof mergedTemplates)[number] => Boolean(t)),
    [selectedTemplateIds, mergedTemplates]
  );

  const hasHireSelected = selectedTemplateIds.includes('hire');
  const hasLeaseLikeSelected = selectedTemplateIds.some((id) => id !== 'hire');

  const toggleTemplateSelection = (templateId: string) => {
    const exists = selectedTemplateIds.includes(templateId);
    let nextIds: string[];
    if (exists) {
      if (selectedTemplateIds.length <= 1) return; // At least 1 agreement must stay selected
      nextIds = selectedTemplateIds.filter((id) => id !== templateId);
    } else {
      nextIds = [...selectedTemplateIds, templateId];
    }

    const nextPrimary = nextIds.find((id) => id !== 'hire') || nextIds[0] || 'lease';
    const nextPrimaryTpl = mergedTemplates.find((t) => t.id === nextPrimary);

    setForm((f) => ({
      ...f,
      leaseTemplateId: nextPrimary,
      templateVersion: nextPrimaryTpl?.version || f.templateVersion,
      addons: {
        ...f.addons,
        furniture: nextIds.includes('hire'),
      },
      customFieldValues: {
        ...(f.customFieldValues || {}),
        selected_template_ids: nextIds.join(','),
      },
    }));

    if (!nextIds.includes(previewDocId)) {
      setPreviewDocId(nextIds[0]);
    }
  };

  const selectedShop = shops.find((s) => s.id === form.shopId) || null;
  const selectedTenant = tenants.find((t) => t.id === form.tenantId) || null;

  const updateStartAndYears = (nextStart: string, nextYears: number) => {
    if (!Number.isFinite(nextYears) || nextYears <= 0) {
      setForm((f) => ({
        ...f,
        startDate: nextStart,
        termYears: 0,
        endDate: '',
      }));
      return;
    }
    const safeYears = Math.max(1, Math.min(99, Math.round(nextYears)));
    setForm((f) => ({
      ...f,
      startDate: nextStart,
      termYears: safeYears,
      endDate: calculateLeaseEndDate(nextStart, safeYears),
    }));
  };

  const updateRent = (nextRent: number) => {
    const val = Math.max(0, Math.round(nextRent || 0));
    setForm((f) => ({
      ...f,
      rent: val,
      rentInWords: val > 0 ? numberToIndianWords(val) : '',
    }));
  };

  const updateDeposit = (nextDep: number) => {
    const val = Math.max(0, Math.round(nextDep || 0));
    setForm((f) => ({
      ...f,
      deposit: val,
      depositInWords: val > 0 ? numberToIndianWords(val) : '',
    }));
  };

  const updateHireRent = (nextHire: number) => {
    const val = Math.max(0, Math.round(nextHire || 0));
    setForm((f) => ({
      ...f,
      hireRent: val,
      customFieldValues: {
        ...(f.customFieldValues || {}),
        hire_rent_in_words: val > 0 ? numberToIndianWords(val) : '',
      },
    }));
  };

  const handleSelectShop = (shopId: string) => {
    if (isNewCreation && shopOccupancyMap.get(shopId)?.currentAgreement) return;
    const s = shops.find((x) => x.id === shopId);
    setForm((f) => ({
      ...f,
      shopId,
      ...(s && !editingId && !renewingOldId
        ? {
            rent: s.defaultRent,
            rentInWords: s.defaultRent > 0 ? numberToIndianWords(s.defaultRent) : '',
            deposit: s.defaultDeposit,
            depositInWords: s.defaultDeposit > 0 ? numberToIndianWords(s.defaultDeposit) : '',
          }
        : {}),
    }));
  };

  const escalationRows = useMemo(
    () =>
      computeEscalationSchedule({
        startDate: form.startDate,
        termYears: form.termYears,
        baseRent: hasLeaseLikeSelected ? form.rent : 0,
        escalationPct: form.escalationPct,
        escalationYears: form.escalationYears,
        hasFurniture: hasHireSelected,
        baseHireRent: form.hireRent,
        hireEscalationPct: form.hireEscalationPct,
      }),
    [form, hasHireSelected, hasLeaseLikeSelected]
  );

  const previewAgreementObject: Agreement | null = useMemo(() => {
    if (!building) return null;
    return {
      ...form,
      id: editingId || 'preview',
      buildingId: building.id,
      createdBy: '',
      updatedBy: '',
    };
  }, [building, form, editingId]);

  const renderedDocuments = useMemo(() => {
    if (!building || !previewAgreementObject) return [];
    return selectedTemplates.map((tpl) => ({
      template: tpl,
      rendered: renderAgreementTemplate(tpl.text, {
        building,
        shop: selectedShop,
        tenant: selectedTenant,
        agreement: previewAgreementObject,
        customFields: tpl.customFields || [],
      }),
    }));
  }, [building, previewAgreementObject, selectedTemplates, selectedShop, selectedTenant]);

  const activePreviewEntry =
    renderedDocuments.find((d) => d.template.id === previewDocId) || renderedDocuments[0] || null;

  const missingBuilding = useMemo(() => getMissingBuildingFields(building), [building]);
  const missingSelectedShop = useMemo(
    () => (selectedShop ? getMissingShopFields(selectedShop) : []),
    [selectedShop]
  );
  const missingSelectedTenant = useMemo(
    () => (selectedTenant ? getMissingTenantFields(selectedTenant) : []),
    [selectedTenant]
  );

  const combinedCustomFields = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ key: string; label: string; inputType: 'text' | 'number' | 'date'; required: boolean; templateName: string }> = [];
    for (const tpl of selectedTemplates) {
      for (const cf of tpl.customFields || []) {
        if (!seen.has(cf.key)) {
          seen.add(cf.key);
          list.push({ ...cf, templateName: tpl.name });
        }
      }
    }
    return list;
  }, [selectedTemplates]);

  const validateStep = (targetStep: number): string => {
    if (targetStep >= 1) {
      if (missingBuilding.length > 0) {
        return `Complete Owner & Building profile in Settings first: ${missingBuilding.join(', ')}.`;
      }
      if (!form.shopId) {
        return 'Please select a vacant shop.';
      }
      if (isNewCreation && shopOccupancyMap.get(form.shopId)?.currentAgreement) {
        return 'This shop already has an active lease. Use Modify or Renew / Extend on the existing agreement instead.';
      }
      if (missingSelectedShop.length > 0) {
        return `Selected shop is missing compulsory fields: ${missingSelectedShop.join(', ')}. Edit this shop in the Premise tab first.`;
      }
    }
    if (targetStep >= 2) {
      if (!form.tenantId) return 'Please select or add a tenant.';
      if (missingSelectedTenant.length > 0) {
        return `Selected tenant is missing compulsory fields: ${missingSelectedTenant.join(', ')}. Update this tenant in the Tenants tab first.`;
      }
    }
    if (targetStep >= 3) {
      if (selectedTemplateIds.length === 0) {
        return 'Select at least one agreement template to generate.';
      }
      const missingTerms = getMissingAgreementTermsFields(form, selectedTemplateIds);
      if (missingTerms.length > 0) {
        return `Please fill all compulsory agreement terms: ${missingTerms.join(', ')}.`;
      }
      if (hasLeaseLikeSelected) {
        const elecErr = validateSafeCode(form.customFieldValues?.electricity_board, 'Electricity Board', 2);
        if (elecErr) return elecErr;
        const muniErr = validateSafeCode(form.customFieldValues?.municipal_body, 'Municipal Authority', 2);
        if (muniErr) return muniErr;
      }
    }
    if (targetStep >= 4) {
      const missingAddons = getMissingAgreementAddonsFields(form);
      if (missingAddons.length > 0) {
        return `Please complete compulsory hire details: ${missingAddons.join(', ')}.`;
      }
      if (hasHireSelected && !(form.customFieldValues?.hire_rent_in_words || '').trim()) {
        return 'Please enter Monthly Hire Charges in words.';
      }
      const missingCustom = getMissingCustomTemplateFields(combinedCustomFields, form.customFieldValues);
      if (missingCustom.length > 0) {
        return `Please fill all compulsory template dynamic fields: ${missingCustom.join(', ')}.`;
      }
    }
    if (targetStep >= 5) {
      const missingVars = Array.from(
        new Set(renderedDocuments.flatMap((d) => d.rendered.missingPlaceholders))
      );
      const unknownVars = Array.from(
        new Set(renderedDocuments.flatMap((d) => d.rendered.unknownPlaceholders))
      );
      if (unknownVars.length > 0) {
        return `Template contains unknown placeholders (${unknownVars.join(', ')}). Fix the template in Settings → Templates Studio first.`;
      }
      if (missingVars.length > 0) {
        return `Cannot proceed while an agreement still has missing blanks: ${missingVars.join(', ')}.`;
      }
    }
    if (targetStep >= 6) {
      const witnessErrs = getMissingWitnessFields(form);
      if (witnessErrs.length > 0) {
        return `Please fix witness details: ${witnessErrs.join(', ')}.`;
      }
    }
    return '';
  };

  const goNext = () => {
    const err = validateStep(step + 1);
    if (err) {
      setError(err);
      return;
    }
    setError('');
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const handleSave = async (nextStatus: 'draft' | 'active', downloadAllPdfs = false) => {
    if (nextStatus === 'active') {
      const err = validateStep(6);
      if (err) {
        setError(err);
        return;
      }
    } else if (downloadAllPdfs) {
      const err = validateStep(5);
      if (err) {
        setError(err);
        return;
      }
    } else if (!form.shopId || !form.tenantId) {
      setError('Select both a Shop and a Tenant before saving a draft.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const payload = { ...form, status: nextStatus };
      const savedId = await saveAgreement(payload, editingId);

      // If renewing and activating, mark the prior agreement as ended
      if (nextStatus === 'active' && renewingOldId) {
        const oldAgr = agreements.find((a) => a.id === renewingOldId);
        if (oldAgr && oldAgr.status === 'active') {
          await saveAgreement({ ...oldAgr, status: 'ended' }, oldAgr.id);
        }
      }

      setSaving(false);

      if (downloadAllPdfs && building && selectedShop && selectedTenant) {
        try {
          const pdfItems = createAgreementPdfDocs({
            building,
            shop: selectedShop,
            tenant: selectedTenant,
            agreement: {
              ...payload,
              id: savedId,
              buildingId: building.id,
              createdBy: '',
              updatedBy: '',
            },
            templates: mergedTemplates,
          });
          if (nextStatus === 'draft') {
            await downloadMultiplePdfs(pdfItems);
          } else {
            await shareOrDownloadMultiplePdfs(pdfItems);
          }
        } catch (pdfErr) {
          console.error('PDF share/download skipped after save:', pdfErr);
        }
      }

      onSaved(savedId);
    } catch (e) {
      setError((e as Error).message || 'Failed to save agreement.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadSinglePreview = async (templateId: string) => {
    const err = validateStep(5);
    if (err) {
      setError(err);
      return;
    }
    if (!building || !selectedShop || !selectedTenant || !previewAgreementObject) return;
    const tpl = selectedTemplates.find((t) => t.id === templateId);
    if (!tpl) return;
    const { doc, filename } = createSingleAgreementPdfDoc({
      building,
      shop: selectedShop,
      tenant: selectedTenant,
      agreement: previewAgreementObject,
      template: tpl,
    });
    await downloadPdf(doc, filename);
  };

  const handleCreateInlineTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawId = newTenantForm.rep.idFull.trim() || newTenantForm.rep.idMasked.trim();
    const repName =
      newTenantForm.type === 'individual' ? newTenantForm.name.trim() : newTenantForm.rep.name.trim();
    const tenantPayload = {
      ...newTenantForm,
      rep: {
        ...newTenantForm.rep,
        name: repName,
        idFull: rawId,
        idMasked: maskIdNumber(rawId),
        panNo: (newTenantForm.rep.panNo || '').trim().toUpperCase(),
        occupation: (newTenantForm.rep.occupation || '').trim(),
      },
    };
    const missing = getMissingTenantFields(tenantPayload);
    if (missing.length > 0) {
      setNewTenantError(`Please fill all compulsory tenant fields: ${missing.join(', ')}.`);
      return;
    }
    setNewTenantSaving(true);
    setNewTenantError('');
    try {
      const id = await saveTenant(tenantPayload);
      setForm((f) => ({ ...f, tenantId: id }));
      setShowNewTenant(false);
    } catch (err) {
      setNewTenantError((err as Error).message || 'Could not add tenant.');
    } finally {
      setNewTenantSaving(false);
    }
  };

  const vacantShopCount = useMemo(
    () => shops.filter((s) => !shopOccupancyMap.get(s.id)?.currentAgreement).length,
    [shops, shopOccupancyMap]
  );

  return (
    <>
      <ModalShell
        onClose={onClose}
        closeAriaLabel="Close wizard"
        maxWidthClass="sm:max-w-3xl"
        title={
          renewingOldId
            ? 'Renew / Extend Agreement'
            : editingId
            ? 'Modify Agreement'
            : 'New Agreement'
        }
        subtitle={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}
        headerRight={
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('draft', false)}
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Save Draft
          </button>
        }
        subHeader={
          <div className="px-5 sm:px-6 py-2.5 bg-indigo-50/60 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {STEPS.map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  if (idx <= step) {
                    setError('');
                    setStep(idx);
                  }
                }}
                className={`min-h-[32px] px-2 py-1 rounded-lg text-[11px] font-medium truncate transition-colors ${
                  idx === step
                    ? 'bg-indigo-600 text-white'
                    : idx < step
                    ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300'
                    : 'text-slate-400'
                }`}
              >
                {idx + 1}. {label}
              </button>
            ))}
          </div>
        }
        footer={
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium disabled:opacity-40 btn-press"
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </button>

            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={goNext}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95 btn-press"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave('active', false)}
                className="min-h-[44px] rounded-xl border border-indigo-600 text-indigo-700 dark:text-indigo-300 px-4 py-2 text-sm font-medium hover:bg-indigo-50 dark:hover:bg-indigo-950/40 btn-press"
              >
                Activate Only
              </button>
            )}
          </div>
        }
      >
        <div className="space-y-5">
          <div key={step} className="space-y-5 animate-page-enter">
          {/* Step 1: Pick Shop (with already-rented guard on new lease creation) */}
          {step === 0 && (
            <div className="space-y-4">
              {missingBuilding.length > 0 && (
                <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <strong>Owner &amp; Building profile incomplete:</strong> {missingBuilding.join(', ')}.
                    </div>
                  </div>
                  {onGoToSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onGoToSettings();
                      }}
                      className="min-h-[36px] rounded-lg bg-amber-800 text-white px-3 py-1.5 text-xs font-medium hover:bg-amber-900"
                    >
                      Open Settings → Owner &amp; Building
                    </button>
                  )}
                </div>
              )}

              {isNewCreation && shops.length > 0 && vacantShopCount === 0 && (
                <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/30 p-3.5 text-xs text-indigo-900 dark:text-indigo-200 flex items-start gap-2">
                  <Lock className="w-4 h-4 shrink-0 mt-0.5 text-indigo-600" />
                  <div>
                    All shops in this building are currently rented under active leases. To update or extend a rented shop, use{' '}
                    <strong>Modify Current</strong> or <strong>Renew / Extend</strong> below.
                  </div>
                </div>
              )}

              <p className="text-sm text-slate-600 dark:text-slate-300">
                {isNewCreation
                  ? 'Select a vacant shop unit *. Occupied shops cannot start a new overlapping lease.'
                  : 'Shop unit *.'}
              </p>

              {shops.length === 0 ? (
                <p className="text-sm text-amber-700 dark:text-amber-300">
                  No shops available. Add a shop in the Premise tab first.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {shops.map((s) => {
                    const selected = form.shopId === s.id;
                    const shopMissing = getMissingShopFields(s);
                    const occ = shopOccupancyMap.get(s.id);
                    const activeAgr = occ?.currentAgreement || null;
                    const activeTenant = activeAgr
                      ? tenants.find((t) => t.id === activeAgr.tenantId)
                      : null;
                    const isBlockedOccupied = isNewCreation && Boolean(activeAgr);

                    if (isBlockedOccupied && activeAgr) {
                      return (
                        <div
                          key={s.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 p-4 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold font-mono-num text-slate-700 dark:text-slate-200">
                              Shop {s.number}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                              <Lock className="w-3 h-3" />
                              Already Rented
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                            {activeTenant?.name || 'Active tenant'} · Ends {formatDateDisplay(activeAgr.endDate)}
                          </p>
                          <div className="flex flex-wrap gap-2 pt-0.5">
                            {onModifyExisting && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onModifyExisting(activeAgr);
                                }}
                                className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50"
                              >
                                <Edit3 className="w-3 h-3" />
                                Modify Current
                              </button>
                            )}
                            {onRenewExisting && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onRenewExisting(activeAgr);
                                }}
                                className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50"
                              >
                                <RefreshCw className="w-3 h-3" />
                                Renew / Extend
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleSelectShop(s.id)}
                        className={`text-left rounded-xl border p-4 transition-colors ${
                          selected
                            ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                            : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold font-mono-num">Shop {s.number}</span>
                          {selected && <Check className="w-4 h-4 text-indigo-600" />}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {s.floor} · {s.areaSqft} sq.ft. · Default {formatINR(s.defaultRent)}/mo
                        </p>
                        {shopMissing.length > 0 && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1">
                            Missing compulsory fields: {shopMissing.join(', ')}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Step 2: Pick or Add Tenant */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Choose an existing tenant or add a new one *.
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewTenant(true)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Tenant
                </button>
              </div>

              <div className="space-y-2">
                {tenants.map((t) => {
                  const selected = form.tenantId === t.id;
                  const tMissing = getMissingTenantFields(t);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, tenantId: t.id }))}
                      className={`w-full text-left rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                        selected
                          ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                          : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{t.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {t.type} · {t.rep.name ? `Rep: ${t.rep.name} · ` : ''}
                          {t.phone}
                        </p>
                        {tMissing.length > 0 && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5 truncate">
                            Missing compulsory fields: {tMissing.join(', ')}
                          </p>
                        )}
                      </div>
                      {selected && <Check className="w-4 h-4 text-indigo-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 3: Select Agreements (1, 2, or Many) & Distinct Commercial Terms */}
          {step === 2 && (
            <div className="space-y-4">
              {/* Multi-Agreement Selector */}
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/30 p-3.5 space-y-2.5">
                <div>
                  <label className="block text-xs font-semibold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    Which agreements do you want to create for this tenant? *
                  </label>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                    Pick one, two, or as many agreements as needed. Each selected agreement generates its own separate PDF.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {mergedTemplates.map((tpl) => {
                    const checked = selectedTemplateIds.includes(tpl.id);
                    return (
                      <label
                        key={tpl.id}
                        className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'border-indigo-600 bg-white dark:bg-slate-900 font-semibold text-indigo-800 dark:text-indigo-200 shadow-sm'
                            : 'border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTemplateSelection(tpl.id)}
                          className="mt-0.5 h-4 w-4 rounded accent-indigo-600 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate">{tpl.name}</span>
                            <span className="font-mono-num text-[11px] opacity-70 shrink-0">v{tpl.version}</span>
                          </div>
                          {tpl.description && (
                            <p className="text-[11px] font-normal text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {tpl.description}
                            </p>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Execution Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.executionDate}
                    onChange={(e) => setForm((f) => ({ ...f, executionDate: e.target.value }))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                  />
                </div>
                <div className="col-span-1 sm:col-span-2 space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Execution City *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Secunderabad"
                    value={form.executionPlace}
                    onChange={(e) => setForm((f) => ({ ...f, executionPlace: e.target.value }))}
                    className={`w-full min-h-[44px] rounded-xl border bg-white dark:bg-slate-950 px-3 py-2 text-sm ${
                      form.executionPlace && validatePersonName(form.executionPlace, 'Execution City')
                        ? 'border-rose-400 dark:border-rose-700'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  />
                  {form.executionPlace && validatePersonName(form.executionPlace, 'Execution City') && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">
                      {validatePersonName(form.executionPlace, 'Execution City')}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.startDate}
                    onChange={(e) => updateStartAndYears(e.target.value, form.termYears)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Term (Years) *
                  </label>
                  <NumericInput
                    required
                    maxValue={99}
                    value={form.termYears}
                    onValueChange={(val) => updateStartAndYears(form.startDate, val)}
                    placeholder="e.g. 6"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    End Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.endDate}
                    onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                  />
                </div>
              </div>

              {hasLeaseLikeSelected && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Monthly Rent (₹) *
                      </label>
                      <NumericInput
                        required
                        value={form.rent}
                        onValueChange={updateRent}
                        placeholder="e.g. 3000"
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                        Rent in Words (Reference)
                      </label>
                      <input
                        type="text"
                        readOnly
                        tabIndex={-1}
                        aria-readonly="true"
                        value={form.rentInWords}
                        placeholder="e.g. Rupees Three Thousand only"
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400 px-3 py-2 text-xs cursor-default select-none focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Security Deposit (₹) *
                      </label>
                      <NumericInput
                        required
                        value={form.deposit}
                        onValueChange={updateDeposit}
                        placeholder="e.g. 50000"
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                        Deposit in Words (Reference)
                      </label>
                      <input
                        type="text"
                        readOnly
                        tabIndex={-1}
                        aria-readonly="true"
                        value={form.depositInWords}
                        placeholder="e.g. Rupees Fifty Thousand only"
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400 px-3 py-2 text-xs cursor-default select-none focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Deposit Mode *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. RTGS"
                        value={form.depositMode}
                        onChange={(e) => setForm((f) => ({ ...f, depositMode: e.target.value }))}
                        className={`w-full min-h-[44px] rounded-xl border bg-white dark:bg-slate-950 px-3 py-2 text-sm ${
                          form.depositMode && validateLegalName(form.depositMode, 'Deposit Mode')
                            ? 'border-rose-400 dark:border-rose-700'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      />
                      {form.depositMode && validateLegalName(form.depositMode, 'Deposit Mode') && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">
                          {validateLegalName(form.depositMode, 'Deposit Mode')}
                        </p>
                      )}
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Electricity Board *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. TSSPDCL"
                        value={form.customFieldValues?.electricity_board ?? ''}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            customFieldValues: {
                              ...(f.customFieldValues || {}),
                              electricity_board: e.target.value,
                            },
                          }))
                        }
                        className={`w-full min-h-[44px] rounded-xl border bg-white dark:bg-slate-950 px-3 py-2 text-sm ${
                          form.customFieldValues?.electricity_board &&
                          validateSafeCode(form.customFieldValues?.electricity_board, 'Electricity Board', 2)
                            ? 'border-rose-400 dark:border-rose-700'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      />
                      {form.customFieldValues?.electricity_board &&
                        validateSafeCode(form.customFieldValues?.electricity_board, 'Electricity Board', 2) && (
                          <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">
                            {validateSafeCode(form.customFieldValues?.electricity_board, 'Electricity Board', 2)}
                          </p>
                        )}
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Municipal Authority *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. GHMC"
                        value={form.customFieldValues?.municipal_body ?? ''}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            customFieldValues: {
                              ...(f.customFieldValues || {}),
                              municipal_body: e.target.value,
                            },
                          }))
                        }
                        className={`w-full min-h-[44px] rounded-xl border bg-white dark:bg-slate-950 px-3 py-2 text-sm ${
                          form.customFieldValues?.municipal_body &&
                          validateSafeCode(form.customFieldValues?.municipal_body, 'Municipal Authority', 2)
                            ? 'border-rose-400 dark:border-rose-700'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      />
                      {form.customFieldValues?.municipal_body &&
                        validateSafeCode(form.customFieldValues?.municipal_body, 'Municipal Authority', 2) && (
                          <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">
                            {validateSafeCode(form.customFieldValues?.municipal_body, 'Municipal Authority', 2)}
                          </p>
                        )}
                    </div>
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Due Day (1–28) *
                  </label>
                  <NumericInput
                    required
                    maxValue={28}
                    value={form.dueDay}
                    onValueChange={(val) => setForm((f) => ({ ...f, dueDay: val }))}
                    placeholder="e.g. 5"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Notice (Days) *
                  </label>
                  <NumericInput
                    required
                    maxValue={365}
                    emptyWhenZero={false}
                    value={form.noticeDays}
                    onValueChange={(val) => setForm((f) => ({ ...f, noticeDays: val }))}
                    placeholder="e.g. 60"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Escalation % *
                  </label>
                  <NumericInput
                    required
                    allowDecimal
                    maxValue={100}
                    emptyWhenZero={false}
                    value={form.escalationPct}
                    onValueChange={(val) => setForm((f) => ({ ...f, escalationPct: val }))}
                    placeholder="e.g. 15"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Every (Years) *
                  </label>
                  <NumericInput
                    required
                    maxValue={10}
                    value={form.escalationYears}
                    onValueChange={(val) => setForm((f) => ({ ...f, escalationYears: val }))}
                    placeholder="e.g. 2"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Permitted Business Use *
                  </label>
                  <span className="text-[10px] text-slate-400">Allowed: , . - / # ( ) &amp; &apos; : ;</span>
                </div>
                <input
                  type="text"
                  required
                  value={form.permittedUse}
                  onChange={(e) => setForm((f) => ({ ...f, permittedUse: e.target.value }))}
                  placeholder="e.g. dealership of water treatment plants"
                  className={`w-full min-h-[44px] rounded-xl border bg-white dark:bg-slate-950 px-3 py-2 text-sm ${
                    form.permittedUse && validateAddress(form.permittedUse, 'Permitted Business Use', 3)
                      ? 'border-rose-400 dark:border-rose-700'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                />
                {form.permittedUse && validateAddress(form.permittedUse, 'Permitted Business Use', 3) && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">
                    {validateAddress(form.permittedUse, 'Permitted Business Use', 3)}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Step 4: Hire Agreement Values & Template Dynamic Custom Fields */}
          {step === 3 && (
            <div className="space-y-5">
              {!hasHireSelected && combinedCustomFields.length === 0 && (
                <div className="rounded-xl border border-indigo-100 dark:border-slate-800 bg-indigo-50/40 dark:bg-slate-950 p-5 text-center space-y-1">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    All required agreement values are filled
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Furniture Hire Agreement is not selected and your selected template(s) have no extra custom fields. Tap Next to review.
                  </p>
                </div>
              )}

              {hasHireSelected && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
                  <div>
                    <p className="text-sm font-semibold">
                      Agreement for Hire of Furniture, Fixtures &amp; Fittings
                    </p>
                    <p className="text-xs text-slate-500">
                      Distinct values filled into the linked Hire Agreement PDF
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Monthly Hire Charge (₹) *
                      </label>
                      <NumericInput
                        required
                        value={form.hireRent}
                        onValueChange={updateHireRent}
                        placeholder="e.g. 12000"
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                        Hire Charge in Words (Reference)
                      </label>
                      <input
                        type="text"
                        readOnly
                        tabIndex={-1}
                        aria-readonly="true"
                        value={form.customFieldValues?.hire_rent_in_words ?? ''}
                        placeholder="e.g. Rupees Twelve Thousand only"
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400 px-3 py-2 text-xs cursor-default select-none focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Hire Escalation (%) every {form.escalationYears || '—'} yr(s) *
                      </label>
                      <NumericInput
                        required
                        allowDecimal
                        maxValue={100}
                        emptyWhenZero={false}
                        value={form.hireEscalationPct}
                        onValueChange={(val) => setForm((f) => ({ ...f, hireEscalationPct: val }))}
                        placeholder="e.g. 15"
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                      />
                    </div>
                  </div>
                </div>
              )}

              {combinedCustomFields.length > 0 && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 p-4 space-y-3">
                  <div>
                    <p className="text-sm font-semibold text-rose-900 dark:text-rose-200">
                      Custom Template Dynamic Fields
                    </p>
                    <p className="text-xs text-slate-500">
                      Values injected directly into your custom agreement templates
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {combinedCustomFields.map((cf) => (
                      <div key={cf.key} className="space-y-1">
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                          {cf.label} {cf.required ? '*' : ''}
                        </label>
                        {cf.inputType === 'number' ? (
                          <NumericInput
                            allowDecimal
                            required={cf.required}
                            value={Number(form.customFieldValues?.[cf.key] || 0)}
                            onValueChange={(val) =>
                              setForm((f) => ({
                                ...f,
                                customFieldValues: {
                                  ...(f.customFieldValues || {}),
                                  [cf.key]: val > 0 ? String(val) : '',
                                },
                              }))
                            }
                            placeholder={`e.g. Enter ${cf.label.toLowerCase()}`}
                            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                          />
                        ) : (
                          <input
                            type={cf.inputType}
                            required={cf.required}
                            value={form.customFieldValues?.[cf.key] ?? ''}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                customFieldValues: {
                                  ...(f.customFieldValues || {}),
                                  [cf.key]: e.target.value,
                                },
                              }))
                            }
                            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 5: Escalation Summary & Separate Document Previews */}
          {step === 4 && (
            <div className="space-y-5">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Year-by-Year Rent &amp; Hire Schedule (In-App Summary)</h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-[11px] sm:text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="px-2 sm:px-3 py-2 text-left whitespace-nowrap">Year</th>
                        <th className="px-2 sm:px-3 py-2 text-left whitespace-nowrap">Period</th>
                        <th className="px-2 sm:px-3 py-2 text-right whitespace-nowrap">Rent</th>
                        <th className="px-2 sm:px-3 py-2 text-right whitespace-nowrap">Hire</th>
                        <th className="px-2 sm:px-3 py-2 text-right whitespace-nowrap">Total / mo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-num">
                      {escalationRows.map((row) => (
                        <tr key={row.year}>
                          <td className="px-2 sm:px-3 py-2 whitespace-nowrap font-semibold">
                            Yr {row.year}
                          </td>
                          <td className="px-2 sm:px-3 py-2 whitespace-nowrap">
                            <span className="sm:hidden">
                              {formatDateCompactDMY(row.periodStart)}–{formatDateCompactDMY(row.periodEnd)}
                            </span>
                            <span className="hidden sm:inline">
                              {formatDateDisplay(row.periodStart)} – {formatDateDisplay(row.periodEnd)}
                            </span>
                          </td>
                          <td className="px-2 sm:px-3 py-2 text-right whitespace-nowrap">
                            {formatINR(row.monthlyRent)}
                          </td>
                          <td className="px-2 sm:px-3 py-2 text-right whitespace-nowrap">
                            {row.monthlyHire > 0 ? formatINR(row.monthlyHire) : '—'}
                          </td>
                          <td className="px-2 sm:px-3 py-2 text-right whitespace-nowrap font-semibold">
                            {formatINR(row.totalMonthly)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {renderedDocuments.some((d) => d.rendered.missingPlaceholders.length > 0) && (
                <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <strong>Unfilled blanks highlighted below:</strong>{' '}
                    {Array.from(
                      new Set(renderedDocuments.flatMap((d) => d.rendered.missingPlaceholders))
                    ).join(', ')}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-indigo-50/80 dark:bg-slate-800 w-fit">
                  {renderedDocuments.map(({ template }) => (
                    <button
                      key={template.id}
                      type="button"
                      onClick={() => setPreviewDocId(template.id)}
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium ${
                        (activePreviewEntry?.template.id || '') === template.id
                          ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {template.name}
                    </button>
                  ))}
                </div>

                {activePreviewEntry && (
                  <LegalDocumentPreview
                    template={activePreviewEntry.template}
                    bodyText={activePreviewEntry.rendered.text}
                    building={
                      building || {
                        ownerProfile: {
                          name: 'LESSOR',
                          fatherName: '',
                          age: 0,
                          occupation: '',
                          address: '',
                          aadhaarMasked: '',
                          panMasked: '',
                          phone: '',
                        },
                      }
                    }
                    tenant={
                      selectedTenant || {
                        name: 'Tenant',
                        type: 'individual',
                        rep: { name: '', fatherName: '', age: 18, idType: 'Aadhaar', idMasked: '', idFull: '' },
                      }
                    }
                    agreement={form}
                    maxHeightClass="max-h-80"
                    allDocs={renderedDocuments.map((d) => ({
                      id: d.template.id,
                      name: d.template.name,
                    }))}
                    onSelectDocId={setPreviewDocId}
                  />
                )}
              </div>
            </div>
          )}

          {/* Step 6: Optional Witnesses & Separate Individual PDFs */}
          {step === 5 && (
            <div className="space-y-5">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Witnesses are optional — leave blank to print clean <span className="font-mono">1)</span> / <span className="font-mono">2)</span> signature lines on the agreements.
              </p>

              {[0, 1].map((idx) => {
                const wName = form.witnesses[idx]?.name || '';
                const wAddr = form.witnesses[idx]?.address || '';
                const wNameErr = wName.trim() ? validatePersonName(wName, `Witness ${idx + 1} Name`) : '';
                const wAddrErr = wAddr.trim() ? validateAddress(wAddr, `Witness ${idx + 1} Address`, 4) : '';
                return (
                  <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Witness {idx + 1} (Optional)
                      </p>
                      <span className="text-[10px] text-slate-400">Address allows: , . - / # ( ) &amp; &apos; : ;</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <input
                          type="text"
                          placeholder={`Witness ${idx + 1} Full Name`}
                          value={wName}
                          onChange={(e) => {
                            const next = [...form.witnesses];
                            next[idx] = { name: e.target.value, address: next[idx]?.address || '' };
                            setForm((f) => ({ ...f, witnesses: next }));
                          }}
                          className={`w-full min-h-[42px] rounded-xl border bg-white dark:bg-slate-950 px-3 py-2 text-sm ${
                            wNameErr ? 'border-rose-400 dark:border-rose-700' : 'border-slate-200 dark:border-slate-700'
                          }`}
                        />
                        {wNameErr && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{wNameErr}</p>}
                      </div>
                      <div className="space-y-1">
                        <input
                          type="text"
                          placeholder={`Witness ${idx + 1} Address`}
                          value={wAddr}
                          onChange={(e) => {
                            const next = [...form.witnesses];
                            next[idx] = { name: next[idx]?.name || '', address: e.target.value };
                            setForm((f) => ({ ...f, witnesses: next }));
                          }}
                          className={`w-full min-h-[42px] rounded-xl border bg-white dark:bg-slate-950 px-3 py-2 text-sm ${
                            wAddrErr ? 'border-rose-400 dark:border-rose-700' : 'border-slate-200 dark:border-slate-700'
                          }`}
                        />
                        {wAddrErr && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{wAddrErr}</p>}
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Individual Download Buttons per Agreement */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-4 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Individual Agreement PDFs ({selectedTemplates.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {selectedTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleDownloadSinglePreview(tpl.id)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {tpl.name} PDF
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30 p-4 space-y-3">
                <p className="text-sm font-semibold">
                  Save &amp; Share All ({selectedTemplates.length} Separate PDF{selectedTemplates.length === 1 ? '' : 's'})
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Every agreement is generated as its own separate PDF file (never combined). Marking <strong>Active</strong> updates the shop status to Occupied.
                </p>
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave('draft', true)}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-medium hover:bg-slate-50"
                  >
                    <Download className="w-4 h-4" />
                    Save Draft &amp; Download All
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave('active', true)}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95"
                  >
                    <Share2 className="w-4 h-4" />
                    {saving
                      ? 'Saving…'
                      : `Activate & Share All (${selectedTemplates.length} PDF${selectedTemplates.length === 1 ? '' : 's'})`}
                  </button>
                </div>
              </div>
            </div>
          )}

          </div>

          {error && (
            <p className="text-sm text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl p-3 animate-shake">
              {error}
            </p>
          )}
        </div>
      </ModalShell>

      {showNewTenant && (
        <TenantFormModal
          form={newTenantForm}
          setForm={setNewTenantForm}
          editing={false}
          error={newTenantError}
          saving={newTenantSaving}
          zIndexClass="z-[60]"
          onClose={() => setShowNewTenant(false)}
          onSubmit={handleCreateInlineTenant}
        />
      )}
    </>
  );
};
