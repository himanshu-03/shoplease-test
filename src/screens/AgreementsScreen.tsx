import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  Filter,
  IndianRupee,
  MessageCircle,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Share2,
  SlidersHorizontal,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useI18n } from '../contexts/I18nContext';
import { CelebrationPaidArt, DeedLedgerArt } from '../components/Illustrations';
import { LegalDocumentPreview } from '../components/LegalDocumentPreview';
import { ModalShell } from '../components/ModalShell';
import { NumericInput } from '../components/NumericInput';
import { TemplatesStudio } from '../components/TemplatesStudio';
import type { Agreement, BuildingDefaults, EffectiveAgreementStatus } from '../types';
import {
  addOneDayISO,
  calculateLeaseEndDate,
  computeEscalationSchedule,
  currentMonthISO,
  formatDateDisplay,
  formatINR,
  getEffectiveAgreementStatus,
  numberToIndianWords,
  todayISO,
} from '../utils/indianFormat';
import {
  createAgreementPdfDocs,
  createRentReceiptPdf,
  createSingleAgreementPdfDoc,
  downloadPdf,
  printPdfDocs,
  shareOrDownloadMultiplePdfs,
} from '../utils/pdfGenerator';
import {
  buildMergedTemplates,
  getSelectedTemplateIds,
  renderAgreementTemplate,
} from '../utils/templates';
import {
  getBuildingDefaultsErrors,
  validateAddress,
  validateSafeCode,
} from '../utils/validation';
import {
  buildMonthlyLedgerRows,
  buildWhatsappReminderUrl,
  exportMonthlyLedgerCsv,
  loadWhatsappSettings,
} from '../utils/ledgerAndCsv';
import { handleExternalLinkClick } from '../utils/nativeExport';

export type AgreementsViewMode = 'list' | 'ledger' | 'templates';

interface AgreementsScreenProps {
  selectedAgreementId: string | null;
  onSelectAgreement: (id: string | null) => void;
  onNewAgreement: () => void;
  onEditAgreement: (agreement: Agreement) => void;
  onRenewAgreement: (agreement: Agreement) => void;
  onDuplicateAgreement: (agreement: Agreement) => void;
  viewMode?: AgreementsViewMode;
  onChangeViewMode?: (mode: AgreementsViewMode) => void;
  openCreateTemplateSignal?: number;
  onConsumeCreateTemplateSignal?: () => void;
}

interface AgreementFilters {
  status: 'all' | EffectiveAgreementStatus;
  templateId: string;
}

const DEFAULT_FILTERS: AgreementFilters = {
  status: 'all',
  templateId: 'all',
};

export const AgreementsScreen: React.FC<AgreementsScreenProps> = ({
  selectedAgreementId,
  onSelectAgreement,
  onNewAgreement,
  onEditAgreement,
  onRenewAgreement,
  onDuplicateAgreement,
  viewMode,
  onChangeViewMode,
  openCreateTemplateSignal = 0,
  onConsumeCreateTemplateSignal,
}) => {
  const { isAdmin } = useAuth();
  const { t } = useI18n();
  const {
    building,
    shops,
    tenants,
    agreements,
    templates,
    payments,
    saveBuilding,
    saveAgreement,
    deleteAgreement,
    savePayment,
    deletePayment,
  } = useData();

  const [localViewMode, setLocalViewMode] = useState<AgreementsViewMode>(viewMode || 'list');
  const activeViewMode = onChangeViewMode ? viewMode || 'list' : localViewMode;
  const setViewMode = onChangeViewMode || setLocalViewMode;

  const [editingRules, setEditingRules] = useState(false);
  const [rulesDraft, setRulesDraft] = useState<BuildingDefaults>(
    building?.defaults ?? {
      dueDay: 0,
      noticeDays: 0,
      escalationPct: 0,
      escalationYears: 0,
      gst: false,
      executionPlace: '',
    }
  );
  const [savingRules, setSavingRules] = useState(false);
  const [rulesNotice, setRulesNotice] = useState('');
  const [rulesError, setRulesError] = useState('');

  React.useEffect(() => {
    if (building?.defaults) {
      setRulesDraft({ ...building.defaults });
    }
  }, [building]);

  const [ledgerMonth, setLedgerMonth] = useState(currentMonthISO());
  const [ledgerNotice, setLedgerNotice] = useState('');
  const [markingPaidId, setMarkingPaidId] = useState<string | null>(null);

  const [queryText, setQueryText] = useState('');
  const [appliedFilters, setAppliedFilters] = useState<AgreementFilters>(DEFAULT_FILTERS);
  const [draftFilters, setDraftFilters] = useState<AgreementFilters>(DEFAULT_FILTERS);
  const [showFilterSheet, setShowFilterSheet] = useState(false);

  const [detailTab, setDetailTab] = useState<string>('summary');
  const [showTerminateBox, setShowTerminateBox] = useState(false);
  const [termDate, setTermDate] = useState(todayISO());
  const [termReason, setTermReason] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [confirmDeletePayId, setConfirmDeletePayId] = useState<string | null>(null);
  const [deletingPayId, setDeletingPayId] = useState<string | null>(null);

  // Payment Log State
  const [payMonth, setPayMonth] = useState(currentMonthISO());
  const [payAmount, setPayAmount] = useState(0);
  const [payMode, setPayMode] = useState('');
  const [payRef, setPayRef] = useState('');
  const [payError, setPayError] = useState('');
  const [termError, setTermError] = useState('');

  const modeOrder = activeViewMode === 'list' ? 0 : activeViewMode === 'ledger' ? 1 : 2;
  const prevModeRef = useRef({ mode: activeViewMode, order: modeOrder, dir: 'next' as 'next' | 'prev' });
  if (prevModeRef.current.mode !== activeViewMode) {
    prevModeRef.current = {
      mode: activeViewMode,
      order: modeOrder,
      dir: modeOrder >= prevModeRef.current.order ? 'next' : 'prev',
    };
  }
  const modeFlowClass =
    prevModeRef.current.dir === 'prev' ? 'animate-page-flow-prev' : 'animate-page-flow-next';

  const statusTabsRef = useRef<HTMLDivElement>(null);
  const [statusPill, setStatusPill] = useState({ left: 4, width: 0, visible: false });
  const detailTabsRef = useRef<HTMLDivElement>(null);
  const [detailPill, setDetailPill] = useState({ left: 4, top: 4, width: 0, height: 38, visible: false });
  const prevDetailRef = useRef<{ tab: string; idx: number; dir: 'next' | 'prev' }>({
    tab: detailTab,
    idx: 0,
    dir: 'next',
  });

  const selected = selectedAgreementId
    ? agreements.find((a) => a.id === selectedAgreementId) || null
    : null;

  const mergedTemplates = useMemo(() => buildMergedTemplates(templates), [templates]);
  const docTemplates = useMemo(
    () => mergedTemplates.filter((t) => t.id !== 'hire'),
    [mergedTemplates]
  );

  const ledgerRows = useMemo(
    () =>
      buildMonthlyLedgerRows({
        month: ledgerMonth,
        agreements,
        shops,
        tenants,
        payments,
      }),
    [ledgerMonth, agreements, shops, tenants, payments]
  );

  const ledgerExpected = useMemo(
    () => ledgerRows.reduce((sum, r) => sum + r.totalDue, 0),
    [ledgerRows]
  );
  const ledgerCollected = useMemo(
    () => ledgerRows.reduce((sum, r) => sum + r.received, 0),
    [ledgerRows]
  );
  const ledgerOutstanding = useMemo(
    () => ledgerRows.reduce((sum, r) => sum + r.outstanding, 0),
    [ledgerRows]
  );
  const ledgerRate =
    ledgerExpected > 0 ? Math.min(100, Math.round((ledgerCollected / ledgerExpected) * 100)) : 0;

  const activeFilterCount =
    (appliedFilters.status !== 'all' ? 1 : 0) +
    (appliedFilters.templateId !== 'all' ? 1 : 0);

  const measureStatusPill = () => {
    const el = statusTabsRef.current;
    if (!el) return;
    const active = el.querySelector<HTMLElement>('[data-filter-active="true"]');
    if (!active) {
      setStatusPill((p) => (p.visible ? { ...p, visible: false } : p));
      return;
    }
    setStatusPill({ left: active.offsetLeft, width: active.offsetWidth, visible: true });
  };

  useLayoutEffect(() => {
    measureStatusPill();
    const raf = window.requestAnimationFrame(measureStatusPill);
    const el = statusTabsRef.current;
    const observer =
      typeof ResizeObserver !== 'undefined' && el ? new ResizeObserver(() => measureStatusPill()) : null;
    if (observer && el) observer.observe(el);
    return () => {
      window.cancelAnimationFrame(raf);
      observer?.disconnect();
    };
  }, [appliedFilters.status, activeViewMode, selectedAgreementId, agreements.length]);

  const measureDetailPill = () => {
    const el = detailTabsRef.current;
    if (!el) return;
    const active = el.querySelector<HTMLElement>('[data-detail-active="true"]');
    if (!active) {
      setDetailPill((p) => (p.visible ? { ...p, visible: false } : p));
      return;
    }
    setDetailPill({
      left: active.offsetLeft,
      top: active.offsetTop,
      width: active.offsetWidth,
      height: active.offsetHeight,
      visible: true,
    });
  };

  useLayoutEffect(() => {
    measureDetailPill();
    const raf = window.requestAnimationFrame(measureDetailPill);
    const el = detailTabsRef.current;
    const observer =
      typeof ResizeObserver !== 'undefined' && el ? new ResizeObserver(() => measureDetailPill()) : null;
    if (observer && el) observer.observe(el);
    return () => {
      window.cancelAnimationFrame(raf);
      observer?.disconnect();
    };
  }, [detailTab, selectedAgreementId, templates.length, payments.length]);

  if (selected && building) {
    const shop = shops.find((s) => s.id === selected.shopId);
    const tenant = tenants.find((t) => t.id === selected.tenantId);
    const effStatus = getEffectiveAgreementStatus(selected);
    const totalMonthly = selected.rent + (selected.addons.furniture ? selected.hireRent : 0);
    const agrPayments = payments.filter((p) => p.agreementId === selected.id);
    const isLocked = selected.status === 'ended' || selected.status === 'terminated';

    const selectedTplIds = getSelectedTemplateIds(selected, mergedTemplates);
    const selectedDocs = selectedTplIds
      .map((id) => mergedTemplates.find((t) => t.id === id))
      .filter((t): t is (typeof mergedTemplates)[number] => Boolean(t));

    const targetTplId = selected.leaseTemplateId || selectedTplIds[0] || 'lease';
    const leaseTpl = mergedTemplates.find((t) => t.id === targetTplId) || mergedTemplates[0];
    const leaseTitle =
      selectedDocs.length > 1
        ? `${selectedDocs.length} Agreements`
        : leaseTpl?.name || 'Lease Deed';

    const escalationRows = computeEscalationSchedule({
      startDate: selected.startDate,
      termYears: selected.termYears,
      baseRent: selected.rent,
      escalationPct: selected.escalationPct,
      escalationYears: selected.escalationYears,
      hasFurniture: selected.addons.furniture,
      baseHireRent: selected.hireRent,
      hireEscalationPct: selected.hireEscalationPct,
    });

    const renderedDocs = selectedDocs.map((tpl) => ({
      template: tpl,
      rendered: renderAgreementTemplate(tpl.text, {
        building,
        shop,
        tenant,
        agreement: selected,
        customFields: tpl.customFields || [],
      }),
    }));

    const activeRenderedDoc = renderedDocs.find((d) => `doc:${d.template.id}` === detailTab) || null;
    const detailTabItems: Array<[string, string]> = [
      ['summary', 'Schedule'],
      ...renderedDocs.map((d) => [`doc:${d.template.id}`, d.template.name] as [string, string]),
      ['rent', `Rent Ledger (${agrPayments.length})`],
    ];
    const detailTabIdx = Math.max(
      0,
      detailTabItems.findIndex(([id]) => id === detailTab)
    );
    if (prevDetailRef.current.tab !== detailTab) {
      prevDetailRef.current = {
        tab: detailTab,
        idx: detailTabIdx,
        dir: detailTabIdx >= prevDetailRef.current.idx ? 'next' : 'prev',
      };
    }
    const detailFlowClass =
      prevDetailRef.current.dir === 'prev' ? 'animate-page-flow-prev' : 'animate-page-flow-next';

    const handleShareAllPdfs = async (printOnly = false) => {
      if (!shop || !tenant) return;
      const items = createAgreementPdfDocs({
        building,
        shop,
        tenant,
        agreement: selected,
        templates: mergedTemplates,
      });
      if (printOnly) {
        await printPdfDocs(items);
      } else {
        await shareOrDownloadMultiplePdfs(items);
      }
    };

    const handleSingleDocPdf = async (templateId: string, printOnly = false) => {
      if (!shop || !tenant) return;
      const tpl = selectedDocs.find((t) => t.id === templateId);
      if (!tpl) return;
      const { doc, filename } = createSingleAgreementPdfDoc({
        building,
        shop,
        tenant,
        agreement: selected,
        template: tpl,
      });
      if (printOnly) {
        await printPdfDocs([{ doc, filename }]);
      } else {
        await downloadPdf(doc, filename);
      }
    };

    const handleQuickRenew = () => {
      const nextStart = addOneDayISO(selected.endDate);
      const nextEnd = calculateLeaseEndDate(nextStart, selected.termYears);
      const nextRent = Math.round(selected.rent * (1 + (selected.escalationPct || 0) / 100));
      const nextHireRent = selected.addons.furniture
        ? Math.round(selected.hireRent * (1 + (selected.hireEscalationPct || 0) / 100))
        : 0;
      const hasAddendum = mergedTemplates.some((t) => t.id === 'addendum');
      const renewalPrimary = hasAddendum ? 'addendum' : targetTplId;
      const renewalSelectedIds = selected.addons.furniture
        ? [renewalPrimary, 'hire']
        : [renewalPrimary];
      onRenewAgreement({
        ...selected,
        status: 'draft',
        leaseTemplateId: renewalPrimary,
        executionDate: todayISO(),
        startDate: nextStart,
        endDate: nextEnd,
        rent: nextRent,
        rentInWords: numberToIndianWords(nextRent),
        hireRent: nextHireRent,
        customFieldValues: {
          ...(selected.customFieldValues || {}),
          selected_template_ids: renewalSelectedIds.join(','),
          ...(nextHireRent > 0 ? { hire_rent_in_words: numberToIndianWords(nextHireRent) } : {}),
        },
        version: selected.version + 1,
        renewedFrom: selected.id,
      });
    };

    const handleTerminate = async () => {
      if (termReason.trim()) {
        const reasonErr = validateAddress(termReason, 'Termination Reason', 3);
        if (reasonErr) {
          setTermError(reasonErr);
          return;
        }
      }
      setTermError('');
      await saveAgreement(
        {
          ...selected,
          status: 'terminated',
          terminationDate: termDate,
          terminationReason: termReason.trim() || 'Terminated early',
        },
        selected.id
      );
      setShowTerminateBox(false);
    };

    return (
      <div key={selected.id} className="space-y-5 animate-page-enter">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onSelectAgreement(null);
              setDetailTab('summary');
              setConfirmDelete(false);
            }}
            className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300"
          >
            <ArrowLeft className="w-4 h-4" />
            All Agreements
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {shop && tenant && (
              <>
                <button
                  type="button"
                  onClick={() => handleShareAllPdfs(false)}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95"
                >
                  <Share2 className="w-4 h-4" />
                  {selectedDocs.length > 1
                    ? `Share / Download ${selectedDocs.length} PDFs`
                    : 'Share / Download PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => handleShareAllPdfs(true)}
                  aria-label="Print PDFs"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <Printer className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Overview Card */}
        <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                Shop {shop?.number || '—'} · {leaseTitle} · Tpl v{selected.templateVersion} · Doc v{selected.version}
              </p>
              <h1 className="text-2xl font-display font-bold mt-0.5">{tenant?.name || 'Tenant'}</h1>
              <p className="text-sm font-mono-num text-slate-500 dark:text-slate-400 mt-1">
                {formatDateDisplay(selected.startDate)} – {formatDateDisplay(selected.endDate)} ({selected.termYears} yr)
              </p>
            </div>
            <span
              className={`text-sm font-semibold capitalize ${
                effStatus === 'active'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : effStatus === 'expiring'
                  ? 'text-amber-700 dark:text-amber-300'
                  : effStatus === 'terminated'
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-slate-500'
              }`}
            >
              {effStatus}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-sm">
            <div>
              <p className="text-xs text-slate-500">Monthly Rent</p>
              <p className="font-mono-num font-semibold mt-0.5">{formatINR(selected.rent)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Furniture Hire</p>
              <p className="font-mono-num font-semibold mt-0.5">
                {selected.addons.furniture ? formatINR(selected.hireRent) : 'Not included'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Total Monthly</p>
              <p className="font-mono-num font-semibold mt-0.5">{formatINR(totalMonthly)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Security Deposit</p>
              <p className="font-mono-num font-semibold mt-0.5">{formatINR(selected.deposit)}</p>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            {(!isLocked || isAdmin) && (
              <button
                type="button"
                onClick={() => onEditAgreement(selected)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit
              </button>
            )}
            <button
              type="button"
              onClick={handleQuickRenew}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-indigo-600 text-indigo-700 dark:text-indigo-300 px-3 py-1.5 text-xs font-medium hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Renew (+{selected.escalationPct}%)
            </button>
            <button
              type="button"
              onClick={() =>
                onDuplicateAgreement({
                  ...selected,
                  status: 'draft',
                  executionDate: todayISO(),
                  version: 1,
                  renewedFrom: '',
                })
              }
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Copy className="w-3.5 h-3.5" />
              Duplicate
            </button>
            {tenant?.phone && loadWhatsappSettings().enabled && (() => {
              const waUrl = buildWhatsappReminderUrl({
                phone: tenant.phone,
                tenantName: tenant.name,
                shopNumber: shop?.number || '—',
                buildingName: building.name,
                month: currentMonthISO(),
                amountDue: totalMonthly,
                dueDay: selected.dueDay,
                isSettled: false,
                gstEstimate: selected.addons.gst ? Math.round(totalMonthly * 0.18) : 0,
              });
              return (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => handleExternalLinkClick(e, waUrl)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold hover:bg-emerald-100"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  {t('remindWhatsapp')}
                </a>
              );
            })()}
            {selected.status === 'active' && (
              <button
                type="button"
                onClick={() => setShowTerminateBox((v) => !v)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 px-3 py-1.5 text-xs font-medium"
              >
                <XCircle className="w-3.5 h-3.5" />
                Terminate Early
              </button>
            )}
          </div>

          {showTerminateBox && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/30 p-4 space-y-3 animate-banner-in">
              <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">Terminate Agreement Early</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="date"
                  value={termDate}
                  onChange={(e) => setTermDate(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-mono-num"
                />
                <input
                  type="text"
                  placeholder="Reason for termination"
                  value={termReason}
                  onChange={(e) => {
                    setTermReason(e.target.value);
                    setTermError('');
                  }}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                />
              </div>
              {termError && (
                <p className="text-xs text-rose-600 dark:text-rose-400 animate-shake">{termError}</p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTermError('');
                    setShowTerminateBox(false);
                  }}
                  className="min-h-[38px] rounded-xl border border-slate-200 px-3 py-1.5 text-xs btn-press"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleTerminate}
                  className="min-h-[38px] rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-medium text-white btn-press"
                >
                  Confirm Termination
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sub-tabs (one tab per selected agreement + Schedule + Rent Ledger) */}
        <div
          ref={detailTabsRef}
          className="relative flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 shadow-sm w-fit max-w-full"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 z-0 rounded-lg bg-indigo-900 dark:bg-indigo-500 shadow-sm transition-[transform,width,height,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{
              width: `${detailPill.width}px`,
              height: `${detailPill.height}px`,
              transform: `translate3d(${detailPill.left}px, ${detailPill.top}px, 0)`,
              opacity: detailPill.visible ? 1 : 0,
            }}
          />
          {detailTabItems.map(([id, label]) => {
            const isActive = detailTab === id;
            return (
              <button
                key={id}
                type="button"
                data-detail-active={isActive ? 'true' : undefined}
                onClick={() => setDetailTab(id)}
                className={`relative z-10 min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs transition-all duration-150 btn-press ${
                  isActive
                    ? 'text-white font-semibold'
                    : 'font-medium text-slate-600 dark:text-slate-300 hover:font-semibold hover:text-indigo-800 dark:hover:text-indigo-200 hover:bg-indigo-50/70 dark:hover:bg-slate-800/70'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {detailTab === 'summary' && (
          <div key="detail-summary" className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 ${detailFlowClass}`}>
            <h2 className="text-base font-semibold">Escalation Schedule</h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 sm:hidden">
              {escalationRows.map((row) => (
                <div key={row.year} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400">Year {row.year}</p>
                    <p className="text-[11px] font-mono-num text-slate-500">
                      {formatDateDisplay(row.periodStart)} – {formatDateDisplay(row.periodEnd)}
                    </p>
                  </div>
                  <div className="text-right font-mono-num">
                    <p className="text-sm font-bold">{formatINR(row.totalMonthly)}/mo</p>
                    <p className="text-[11px] text-slate-500">
                      Rent {formatINR(row.monthlyRent)}
                      {row.monthlyHire ? ` + Hire ${formatINR(row.monthlyHire)}` : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="py-2 text-left">Year</th>
                    <th className="py-2 text-left">Period</th>
                    <th className="py-2 text-right">Rent</th>
                    <th className="py-2 text-right">Hire</th>
                    <th className="py-2 text-right">Total / mo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-num">
                  {escalationRows.map((row) => (
                    <tr key={row.year}>
                      <td className="py-2.5">Year {row.year}</td>
                      <td className="py-2.5 whitespace-nowrap">
                        {formatDateDisplay(row.periodStart)} – {formatDateDisplay(row.periodEnd)}
                      </td>
                      <td className="py-2.5 text-right">{formatINR(row.monthlyRent)}</td>
                      <td className="py-2.5 text-right">{row.monthlyHire ? formatINR(row.monthlyHire) : '—'}</td>
                      <td className="py-2.5 text-right font-semibold">{formatINR(row.totalMonthly)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeRenderedDoc && (
          <div key={`detail-doc-${activeRenderedDoc.template.id}`} className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 ${detailFlowClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">{activeRenderedDoc.template.name}</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSingleDocPdf(activeRenderedDoc.template.id, false)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download This PDF
                </button>
                <button
                  type="button"
                  onClick={() => handleSingleDocPdf(activeRenderedDoc.template.id, true)}
                  aria-label="Print this agreement"
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                >
                  <Printer className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <LegalDocumentPreview
              template={activeRenderedDoc.template}
              bodyText={activeRenderedDoc.rendered.text}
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
              tenant={tenant || { name: 'Tenant', type: 'individual', rep: { name: '', fatherName: '', age: 18, idType: 'Aadhaar', idMasked: '', idFull: '' } }}
              agreement={selected}
              allDocs={renderedDocs.map((d) => ({
                id: d.template.id,
                name: d.template.name,
              }))}
              onSelectDocId={(id) => setDetailTab(`doc:${id}`)}
            />
          </div>
        )}

        {detailTab === 'rent' && (
          <div key="detail-rent" className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5 ${detailFlowClass}`}>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <IndianRupee className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Record Rent Payment
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const receivedVal = payAmount || totalMonthly;
                if (!Number.isFinite(receivedVal) || receivedVal <= 0) {
                  setPayError('Received amount must be greater than ₹0.');
                  return;
                }
                const modeErr = validateSafeCode(payMode, 'Payment Mode', 2);
                if (modeErr) {
                  setPayError(modeErr);
                  return;
                }
                if (payRef.trim()) {
                  const refErr = validateSafeCode(payRef, 'Ref / UTR', 2);
                  if (refErr) {
                    setPayError(refErr);
                    return;
                  }
                }
                setPayError('');
                await savePayment({
                  agreementId: selected.id,
                  month: payMonth,
                  due: totalMonthly,
                  received: receivedVal,
                  date: todayISO(),
                  mode: payMode.trim(),
                  ref: payRef.trim(),
                });
                setPayRef('');
              }}
              noValidate
              className="space-y-2.5"
            >
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end">
                <div className="space-y-1">
                  <label className="block text-xs text-slate-500">Month</label>
                  <input
                    type="month"
                    value={payMonth}
                    onChange={(e) => setPayMonth(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-mono-num"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs text-slate-500">Received (₹)</label>
                  <NumericInput
                    placeholder={`e.g. ${totalMonthly}`}
                    value={payAmount}
                    onValueChange={(val) => {
                      setPayAmount(val);
                      setPayError('');
                    }}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs font-mono-num"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs text-slate-500">Mode</label>
                  <input
                    type="text"
                    value={payMode}
                    onChange={(e) => {
                      setPayMode(e.target.value);
                      setPayError('');
                    }}
                    placeholder="e.g. UPI / Bank Transfer"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs text-slate-500">Ref / UTR</label>
                  <input
                    type="text"
                    value={payRef}
                    onChange={(e) => {
                      setPayRef(e.target.value);
                      setPayError('');
                    }}
                    placeholder="Optional"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="col-span-2 sm:col-span-1 min-h-[42px] rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-3 py-2 text-xs font-semibold text-white hover:opacity-95 btn-press"
                >
                  Log Payment
                </button>
              </div>
              {payError && (
                <p className="text-xs text-rose-600 dark:text-rose-400 animate-shake">{payError}</p>
              )}
            </form>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {agrPayments.map((p) => (
                <div key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold font-mono-num">
                      {p.month} · {formatINR(p.received)} / {formatINR(p.due)}
                    </p>
                    <p className="text-slate-500">
                      {formatDateDisplay(p.date)} · {p.mode} {p.ref ? `· ${p.ref}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {shop && tenant && (
                      <button
                        type="button"
                        onClick={async () => {
                          const { doc, filename } = createRentReceiptPdf({
                            building,
                            shop,
                            tenant,
                            payment: p,
                          });
                          await downloadPdf(doc, filename);
                        }}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-medium"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Receipt PDF
                      </button>
                    )}
                    {isAdmin && (
                      confirmDeletePayId === p.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingPayId === p.id}
                            onClick={() => setConfirmDeletePayId(null)}
                            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 btn-press"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={deletingPayId === p.id}
                            onClick={async () => {
                              setDeletingPayId(p.id);
                              try {
                                await deletePayment(p.id);
                                setConfirmDeletePayId(null);
                              } finally {
                                setDeletingPayId(null);
                              }
                            }}
                            className="min-h-[38px] inline-flex items-center gap-1 rounded-xl bg-rose-600 hover:bg-rose-700 px-3 py-1 text-xs font-semibold text-white shadow-xs disabled:opacity-60 btn-press"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {deletingPayId === p.id ? 'Deleting…' : 'Confirm'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePayId(p.id)}
                          aria-label={`Delete payment ${p.month}`}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/80 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 shadow-xs hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors btn-press"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {isAdmin && (
          <div className="space-y-2">
            {confirmDelete ? (
              <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-medium text-rose-800 dark:text-rose-200">
                  Delete this agreement and linked payment records? This cannot be undone.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => {
                      setConfirmDelete(false);
                      setDeleteError('');
                    }}
                    className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 btn-press"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={async () => {
                      setDeleting(true);
                      setDeleteError('');
                      try {
                        await deleteAgreement(selected.id);
                        setConfirmDelete(false);
                        onSelectAgreement(null);
                      } catch (err) {
                        setDeleteError((err as Error).message || 'Could not delete agreement.');
                      } finally {
                        setDeleting(false);
                      }
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-1.5 text-xs font-semibold text-white shadow-xs disabled:opacity-60 btn-press"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {deleting ? 'Deleting…' : 'Confirm Delete'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDeleteError('');
                  setConfirmDelete(true);
                }}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900/80 bg-rose-50/70 dark:bg-rose-950/30 px-4 py-2 text-sm font-semibold text-rose-700 dark:text-rose-300 shadow-xs hover:bg-rose-100 dark:hover:bg-rose-950/50 hover:border-rose-300 dark:hover:border-rose-800 transition-colors btn-press"
              >
                <Trash2 className="w-4 h-4" />
                Delete Agreement
              </button>
            )}
            {deleteError && <p className="text-xs text-rose-600 dark:text-rose-400 animate-shake">{deleteError}</p>}
          </div>
        )}
      </div>
    );
  }

  const q = queryText.trim().toLowerCase();
  const filtered = agreements.filter((agr) => {
    const eff = getEffectiveAgreementStatus(agr);
    if (appliedFilters.status !== 'all' && eff !== appliedFilters.status) return false;
    if (
      appliedFilters.templateId !== 'all' &&
      (agr.leaseTemplateId || 'lease') !== appliedFilters.templateId
    ) {
      return false;
    }
    if (!q) return true;
    const shop = shops.find((s) => s.id === agr.shopId);
    const tenant = tenants.find((t) => t.id === agr.tenantId);
    return (
      (shop?.number || '').toLowerCase().includes(q) ||
      (tenant?.name || '').toLowerCase().includes(q) ||
      eff.includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight">{t('navAgreements')}</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {t('agreementsSubtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={onNewAgreement}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95 whitespace-nowrap btn-press"
        >
          <Plus className="w-4 h-4" />
          {t('newAgreement')}
        </button>
      </div>

      {/* Mode Switch: Agreements vs Monthly Ledger vs Templates & Rules */}
      <div className="relative grid grid-cols-3 p-1 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 shadow-sm max-w-xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1 bottom-1 left-1 z-0 rounded-lg bg-indigo-900 dark:bg-indigo-500 shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{
            width: 'calc((100% - 8px) / 3)',
            transform: `translate3d(${modeOrder * 100}%, 0, 0)`,
          }}
        />
        <button
          type="button"
          onClick={() => setViewMode('list')}
          className={`relative z-10 min-h-[40px] px-2 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm transition-all duration-150 whitespace-nowrap truncate btn-press ${
            activeViewMode === 'list'
              ? 'text-white font-semibold'
              : 'font-medium text-slate-600 dark:text-slate-300 hover:font-semibold hover:text-indigo-800 dark:hover:text-indigo-200'
          }`}
        >
          {t('tabAgreements')} ({agreements.length})
        </button>
        <button
          type="button"
          onClick={() => setViewMode('ledger')}
          className={`relative z-10 min-h-[40px] px-2 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm transition-all duration-150 whitespace-nowrap truncate btn-press ${
            activeViewMode === 'ledger'
              ? 'text-white font-semibold'
              : 'font-medium text-slate-600 dark:text-slate-300 hover:font-semibold hover:text-indigo-800 dark:hover:text-indigo-200'
          }`}
        >
          {t('tabMonthlyLedger')}
        </button>
        <button
          type="button"
          onClick={() => setViewMode('templates')}
          className={`relative z-10 min-h-[40px] px-2 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm transition-all duration-150 whitespace-nowrap truncate btn-press ${
            activeViewMode === 'templates'
              ? 'text-white font-semibold'
              : 'font-medium text-slate-600 dark:text-slate-300 hover:font-semibold hover:text-indigo-800 dark:hover:text-indigo-200'
          }`}
        >
          {t('tabTemplatesRules')}
        </button>
      </div>

      {activeViewMode === 'templates' ? (
        <div key="mode-templates" className={`space-y-6 ${modeFlowClass}`}>
          {/* Default Agreement Rules Card */}
          {building && (
            <section className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <SlidersHorizontal className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                      {t('agreementDefaults')}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Pre-filled lease rules for {building.name}
                    </p>
                  </div>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setRulesDraft({ ...building.defaults });
                      setRulesError('');
                      setEditingRules((v) => !v);
                    }}
                    className="min-h-[40px] rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/80 whitespace-nowrap btn-press"
                  >
                    {editingRules ? t('cancel') : t('adjust')}
                  </button>
                )}
              </div>

              {rulesNotice && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 animate-banner-in">
                  {rulesNotice}
                </div>
              )}

              {!editingRules ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800">
                    <p className="text-slate-500">{t('dueDay')}</p>
                    <p className="font-mono-num font-bold mt-0.5 text-slate-900 dark:text-slate-100">
                      {building.defaults.dueDay}th / mo
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800">
                    <p className="text-slate-500">{t('notice')}</p>
                    <p className="font-mono-num font-bold mt-0.5 text-slate-900 dark:text-slate-100">
                      {building.defaults.noticeDays} days
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800">
                    <p className="text-slate-500">{t('escalation')}</p>
                    <p className="font-mono-num font-bold mt-0.5 text-slate-900 dark:text-slate-100">
                      {building.defaults.escalationPct}% / {building.defaults.escalationYears} yr
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800">
                    <p className="text-slate-500">{t('execution')}</p>
                    <p className="font-semibold mt-0.5 truncate text-slate-900 dark:text-slate-100">
                      {building.defaults.executionPlace || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800">
                    <p className="text-slate-500">{t('gstLabel')}</p>
                    <p className="font-semibold mt-0.5 text-slate-900 dark:text-slate-100">
                      {building.defaults.gst ? t('yes') : t('no')}
                    </p>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const errs = getBuildingDefaultsErrors({
                      name: building.name,
                      address: building.address,
                      floors: building.floors,
                      ownerProfile: building.ownerProfile,
                      defaults: rulesDraft,
                    });
                    const firstErr = Object.values(errs)[0];
                    if (firstErr) {
                      setRulesError(firstErr);
                      return;
                    }
                    setSavingRules(true);
                    setRulesError('');
                    try {
                      await saveBuilding({
                        name: building.name,
                        address: building.address,
                        floors: building.floors,
                        ownerProfile: building.ownerProfile,
                        defaults: rulesDraft,
                      });
                      setEditingRules(false);
                      setRulesNotice('Default agreement rules saved.');
                      setTimeout(() => setRulesNotice(''), 3500);
                    } catch (err) {
                      setRulesError((err as Error).message || 'Could not save default rules.');
                    } finally {
                      setSavingRules(false);
                    }
                  }}
                  noValidate
                  className="space-y-3 pt-1"
                >
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Rent Due Day (1–28) *
                      </label>
                      <NumericInput
                        maxValue={28}
                        required
                        value={rulesDraft.dueDay}
                        onValueChange={(val) => setRulesDraft((d) => ({ ...d, dueDay: val }))}
                        placeholder="e.g. 5"
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm font-mono-num"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Notice Period (days) *
                      </label>
                      <NumericInput
                        maxValue={365}
                        emptyWhenZero={false}
                        required
                        value={rulesDraft.noticeDays}
                        onValueChange={(val) => setRulesDraft((d) => ({ ...d, noticeDays: val }))}
                        placeholder="e.g. 60"
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm font-mono-num"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Escalation % *
                      </label>
                      <NumericInput
                        allowDecimal
                        maxValue={100}
                        emptyWhenZero={false}
                        required
                        value={rulesDraft.escalationPct}
                        onValueChange={(val) => setRulesDraft((d) => ({ ...d, escalationPct: val }))}
                        placeholder="e.g. 15"
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm font-mono-num"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Escalation Every (yrs) *
                      </label>
                      <NumericInput
                        maxValue={10}
                        required
                        value={rulesDraft.escalationYears}
                        onValueChange={(val) => setRulesDraft((d) => ({ ...d, escalationYears: val }))}
                        placeholder="e.g. 2"
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm font-mono-num"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Execution City *
                      </label>
                      <input
                        type="text"
                        required
                        value={rulesDraft.executionPlace}
                        onChange={(e) => setRulesDraft((d) => ({ ...d, executionPlace: e.target.value }))}
                        placeholder="e.g. Secunderabad"
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div className="flex items-end pb-1.5">
                      <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rulesDraft.gst}
                          onChange={(e) => setRulesDraft((d) => ({ ...d, gst: e.target.checked }))}
                          className="h-4 w-4 rounded accent-indigo-600"
                        />
                        GST Clause Default
                      </label>
                    </div>
                  </div>
                  {rulesError && (
                    <p className="text-xs text-rose-600 dark:text-rose-400 animate-shake">{rulesError}</p>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="submit"
                      disabled={savingRules}
                      className="min-h-[42px] rounded-xl bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 btn-press"
                    >
                      {savingRules ? 'Saving…' : 'Save Defaults'}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {/* Templates Studio */}
          <TemplatesStudio
            openCreateSignal={openCreateTemplateSignal}
            onConsumeCreateSignal={onConsumeCreateTemplateSignal}
          />
        </div>
      ) : activeViewMode === 'ledger' ? (
        <div key="mode-ledger" className={`space-y-4 ${modeFlowClass}`}>
          {/* Ledger Month Picker + CSV Export */}
          <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-2.5">
              <label htmlFor="ledger-month-input" className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t('ledgerMonth')}
              </label>
              <input
                id="ledger-month-input"
                type="month"
                value={ledgerMonth}
                onChange={(e) => setLedgerMonth(e.target.value || currentMonthISO())}
                className="min-h-[40px] rounded-xl border border-indigo-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs sm:text-sm font-mono-num"
              />
            </div>

            <button
              type="button"
              disabled={ledgerRows.length === 0}
              onClick={async () => {
                const mode = await exportMonthlyLedgerCsv({
                  buildingName: building?.name || 'ShopLease',
                  month: ledgerMonth,
                  rows: ledgerRows,
                });
                setLedgerNotice(
                  mode === 'shared'
                    ? `Shared ${ledgerMonth} ledger CSV.`
                    : `Downloaded ${ledgerMonth} ledger CSV.`
                );
                setTimeout(() => setLedgerNotice(''), 3500);
              }}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-indigo-200 dark:border-slate-700 bg-indigo-50/70 dark:bg-indigo-950/40 px-4 py-2 text-xs sm:text-sm font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 disabled:opacity-50 btn-press"
            >
              <FileSpreadsheet className="w-4 h-4" />
              {t('exportCsv')}
            </button>
          </div>

          {ledgerNotice && (
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/40 px-4 py-2.5 text-xs font-medium text-indigo-800 dark:text-indigo-200 animate-banner-in">
              {ledgerNotice}
            </div>
          )}

          {/* 4-Card Monthly Ledger KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-sm">
              <p className="text-[11px] font-medium text-slate-500">{t('ledgerExpected')}</p>
              <p className="text-lg font-mono-num font-bold mt-0.5 text-slate-900 dark:text-white">
                {formatINR(ledgerExpected)}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-sm">
              <p className="text-[11px] font-medium text-slate-500">{t('ledgerCollected')}</p>
              <p className="text-lg font-mono-num font-bold mt-0.5 text-emerald-600 dark:text-emerald-400">
                {formatINR(ledgerCollected)}
              </p>
            </div>
            <div className="rounded-2xl border border-rose-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-sm">
              <p className="text-[11px] font-medium text-slate-500">{t('ledgerOutstanding')}</p>
              <p className="text-lg font-mono-num font-bold mt-0.5 text-rose-600 dark:text-rose-400">
                {formatINR(ledgerOutstanding)}
              </p>
            </div>
            <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-sm">
              <p className="text-[11px] font-medium text-slate-500">{t('ledgerRate')}</p>
              <p className="text-lg font-mono-num font-bold mt-0.5 text-indigo-600 dark:text-indigo-400">
                {ledgerRate}%
              </p>
            </div>
          </div>

          {ledgerRows.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-7 sm:p-9 text-center space-y-3.5 shadow-sm">
              <DeedLedgerArt className="w-36 h-28 mx-auto" />
              <div className="space-y-1">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  {t('noLedgerRowsTitle')}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {t('noLedgerRowsDesc')}
                </p>
              </div>
              <button
                type="button"
                onClick={onNewAgreement}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm btn-press"
              >
                <Plus className="w-4 h-4" />
                {t('newAgreement')}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {ledgerOutstanding === 0 && (
                <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-gradient-to-r from-emerald-50/90 via-white to-indigo-50/70 dark:from-emerald-950/40 dark:via-slate-900 dark:to-indigo-950/30 p-4 flex items-center gap-4 shadow-sm">
                  <CelebrationPaidArt className="w-24 h-20 shrink-0" />
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-emerald-800 dark:text-emerald-300">
                      {t('allCollectedTitle')}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {t('allCollectedDesc')}
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                {ledgerRows.map((row) => {
                  const waPrefs = loadWhatsappSettings();
                  const whatsappHref = buildWhatsappReminderUrl({
                    phone: row.phone,
                    tenantName: row.tenantName,
                    shopNumber: row.shopNumber,
                    buildingName: building?.name || 'Commercial Complex',
                    month: ledgerMonth,
                    amountDue: row.outstanding || row.totalDue,
                    dueDay: row.agreement.dueDay,
                    isSettled: row.status === 'settled',
                    gstEstimate: row.gstEstimate,
                    settings: waPrefs,
                  });

                  return (
                    <div
                      key={row.agreement.id}
                      className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onSelectAgreement(row.agreement.id)}
                          className="text-left min-w-0 flex-1"
                        >
                          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            <span className="font-mono-num text-indigo-600 dark:text-indigo-400">
                              Shop {row.shopNumber}
                            </span>{' '}
                            · {row.tenantName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {row.floor} · Due {row.agreement.dueDay}th
                            {row.gstEstimate > 0 ? ` · Est. GST ${formatINR(row.gstEstimate)}` : ''}
                          </p>
                        </button>

                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-bold shrink-0 ${
                            row.status === 'settled'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : row.status === 'partial'
                              ? 'text-amber-600 dark:text-amber-300'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              row.status === 'settled'
                                ? 'bg-emerald-500'
                                : row.status === 'partial'
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                          />
                          {row.status === 'settled'
                            ? t('ledgerSettled')
                            : row.status === 'partial'
                            ? t('ledgerPartial')
                            : t('ledgerUnpaid')}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <div>
                          <p className="text-slate-500">{t('ledgerExpected')}</p>
                          <p className="font-mono-num font-semibold mt-0.5">{formatINR(row.totalDue)}</p>
                        </div>
                        <div>
                          <p className="text-slate-500">{t('ledgerCollected')}</p>
                          <p className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                            {formatINR(row.received)}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">{t('ledgerOutstanding')}</p>
                          <p className="font-mono-num font-semibold text-rose-600 dark:text-rose-400 mt-0.5">
                            {formatINR(row.outstanding)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {row.latestPayment && row.shop && row.tenant && building && (
                          <button
                            type="button"
                            onClick={async () => {
                              const { doc, filename } = createRentReceiptPdf({
                                building,
                                shop: row.shop!,
                                tenant: row.tenant!,
                                payment: row.latestPayment!,
                              });
                              await downloadPdf(doc, filename);
                            }}
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-slate-700 bg-indigo-50/70 dark:bg-indigo-950/40 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 btn-press"
                          >
                            <Download className="w-3.5 h-3.5" />
                            {t('receiptPdf')}
                          </button>
                        )}

                        {row.outstanding > 0 && isAdmin && (
                          <button
                            type="button"
                            disabled={markingPaidId === row.agreement.id}
                            onClick={async () => {
                              setMarkingPaidId(row.agreement.id);
                              try {
                                await savePayment({
                                  agreementId: row.agreement.id,
                                  month: ledgerMonth,
                                  due: row.totalDue,
                                  received: row.outstanding,
                                  date: todayISO(),
                                  mode: 'UPI / Bank Transfer',
                                  ref: '',
                                });
                              } finally {
                                setMarkingPaidId(null);
                              }
                            }}
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 btn-press"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {markingPaidId === row.agreement.id ? 'Saving…' : 'Mark Paid'}
                          </button>
                        )}

                        {waPrefs.enabled && row.phone && (
                          <a
                            href={whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => handleExternalLinkClick(e, whatsappHref)}
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 btn-press"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            {t('remindWhatsapp')}
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div key="mode-list" className={`space-y-4 ${modeFlowClass}`}>
          {/* Zero-horizontal-scroll Search + Filter button bar */}
          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label={t('searchAgreements')}
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder={t('searchAgreements')}
                className="w-full min-h-[44px] rounded-xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setDraftFilters(appliedFilters);
                setShowFilterSheet(true);
              }}
              className={`min-h-[44px] px-4 rounded-xl border inline-flex items-center gap-2 text-sm font-medium shrink-0 transition-all duration-150 btn-press ${
                activeFilterCount > 0
                  ? 'border-indigo-900 dark:border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200 font-semibold'
                  : 'border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-300 hover:font-semibold'
              }`}
            >
              <Filter className="w-4 h-4" />
              <span>{t('filter')}</span>
              {activeFilterCount > 0 && (
                <span className="w-5 h-5 rounded-full bg-rose-500 text-white text-[11px] font-bold flex items-center justify-center">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          {/* Smooth Gliding Quick Status Filter Strip */}
          <div
            ref={statusTabsRef}
            role="tablist"
            aria-label="Filter agreements by status"
            className="relative flex items-center p-1 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 shadow-sm overflow-x-auto no-scrollbar w-full sm:w-fit"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-0 z-0 rounded-lg bg-indigo-900 dark:bg-indigo-500 shadow-sm transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{
                width: `${statusPill.width}px`,
                transform: `translate3d(${statusPill.left}px, 0, 0)`,
                opacity: statusPill.visible ? 1 : 0,
              }}
            />
            {(['all', 'active', 'expiring', 'draft', 'ended', 'terminated'] as const).map((st) => {
              const active = appliedFilters.status === st;
              return (
                <button
                  key={st}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-filter-active={active ? 'true' : undefined}
                  onClick={() => {
                    setAppliedFilters((f) => ({ ...f, status: st }));
                    setDraftFilters((f) => ({ ...f, status: st }));
                  }}
                  className={`relative z-10 min-h-[36px] px-3 py-1 rounded-lg text-xs capitalize whitespace-nowrap shrink-0 transition-all duration-150 btn-press ${
                    active
                      ? 'text-white font-semibold'
                      : 'font-medium text-slate-600 dark:text-slate-300 hover:font-semibold hover:text-indigo-800 dark:hover:text-indigo-200 hover:bg-indigo-50/60 dark:hover:bg-slate-800/60'
                  }`}
                >
                  {st}
                </button>
              );
            })}
          </div>

          {activeFilterCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900 rounded-xl px-3.5 py-2 animate-banner-in">
              <span>
                Showing {filtered.length} agreement{filtered.length === 1 ? '' : 's'}
                {appliedFilters.status !== 'all' ? ` · ${appliedFilters.status}` : ''}
                {appliedFilters.templateId !== 'all'
                  ? ` · ${docTemplates.find((tpl) => tpl.id === appliedFilters.templateId)?.name || appliedFilters.templateId}`
                  : ''}
              </span>
              <button
                type="button"
                onClick={() => setAppliedFilters(DEFAULT_FILTERS)}
                className="font-semibold text-rose-600 dark:text-rose-400 hover:underline"
              >
                {t('clearFilters')}
              </button>
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-7 sm:p-9 text-center space-y-3.5 shadow-sm">
              <DeedLedgerArt className="w-36 h-28 mx-auto" />
              <div className="space-y-1">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  {agreements.length === 0 ? t('noAgreementsTitle') : t('noFilterMatchTitle')}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {agreements.length === 0 ? t('noAgreementsDesc') : t('noFilterMatchDesc')}
                </p>
              </div>
              {agreements.length === 0 ? (
                <button
                  type="button"
                  onClick={onNewAgreement}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm btn-press"
                >
                  <Plus className="w-4 h-4" />
                  {t('newAgreement')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setQueryText('');
                    setAppliedFilters(DEFAULT_FILTERS);
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-indigo-700 dark:text-indigo-300"
                >
                  {t('clearFilters')}
                </button>
              )}
            </div>
          ) : (
            <div
              key={`${appliedFilters.status}-${appliedFilters.templateId}`}
              className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 shadow-sm overflow-hidden animate-page-enter"
            >
              {filtered.map((agr, idx) => {
                const shop = shops.find((s) => s.id === agr.shopId);
                const tenant = tenants.find((t) => t.id === agr.tenantId);
                const eff = getEffectiveAgreementStatus(agr);
                const tplName = docTemplates.find((t) => t.id === (agr.leaseTemplateId || 'lease'))?.name;
                return (
                  <button
                    key={agr.id}
                    type="button"
                    onClick={() => onSelectAgreement(agr.id)}
                    style={{ '--stagger': idx } as React.CSSProperties}
                    className="w-full min-h-[68px] px-4 py-3 flex items-center justify-between gap-4 text-left hover:bg-indigo-50/40 dark:hover:bg-slate-800/60 transition-colors animate-card-in"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        <span className="font-mono-num text-indigo-700 dark:text-indigo-300">
                          Shop {shop?.number || '—'}
                        </span>{' '}
                        · {tenant?.name || 'Tenant'}
                      </p>
                      <p className="text-xs text-slate-500 font-mono-num truncate">
                        {formatDateDisplay(agr.startDate)} – {formatDateDisplay(agr.endDate)}
                        {agr.addons.furniture ? ' · + Hire' : ''}
                        {tplName && agr.leaseTemplateId && agr.leaseTemplateId !== 'lease'
                          ? ` · ${tplName}`
                          : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-mono-num font-semibold">
                        {formatINR(agr.rent + (agr.addons.furniture ? agr.hireRent : 0))}/mo
                      </p>
                      <p
                        className={`text-xs font-medium capitalize ${
                          eff === 'active'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : eff === 'expiring'
                            ? 'text-amber-700 dark:text-amber-300'
                            : eff === 'terminated'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {eff}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Filter Bottom Sheet with explicit Apply Filters */}
      {showFilterSheet && (
        <ModalShell
          onClose={() => setShowFilterSheet(false)}
          title="Filter Agreements"
          subtitle="Pick criteria then tap Apply Filters"
          closeAriaLabel="Close filters"
          maxWidthClass="sm:max-w-md"
          footer={
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setDraftFilters(DEFAULT_FILTERS);
                  setAppliedFilters(DEFAULT_FILTERS);
                  setShowFilterSheet(false);
                }}
                className="min-h-[46px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium btn-press"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => {
                  setAppliedFilters(draftFilters);
                  setShowFilterSheet(false);
                }}
                className="min-h-[46px] rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 text-sm font-semibold text-white shadow-sm btn-press"
              >
                Apply Filters
              </button>
            </div>
          }
        >
          <div className="space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Status</p>
              <div className="grid grid-cols-3 gap-2">
                {(['all', 'active', 'expiring', 'draft', 'ended', 'terminated'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setDraftFilters((d) => ({ ...d, status: st }))}
                    className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs capitalize transition-all duration-200 btn-press ${
                      draftFilters.status === st
                        ? 'border-indigo-900 dark:border-indigo-500 bg-indigo-900 dark:bg-indigo-500 text-white font-semibold shadow-sm'
                        : 'border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300 hover:font-semibold hover:bg-indigo-50/70 dark:hover:bg-slate-800/70 hover:border-indigo-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Document Template
              </p>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setDraftFilters((d) => ({ ...d, templateId: 'all' }))}
                  className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs text-left transition-all duration-200 btn-press ${
                    draftFilters.templateId === 'all'
                      ? 'border-indigo-900 dark:border-indigo-500 bg-indigo-900 dark:bg-indigo-500 text-white font-semibold shadow-sm'
                      : 'border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300 hover:font-semibold hover:bg-indigo-50/70 dark:hover:bg-slate-800/70 hover:border-indigo-200'
                  }`}
                >
                  All Templates
                </button>
                {docTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setDraftFilters((d) => ({ ...d, templateId: tpl.id }))}
                    className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs text-left transition-all duration-200 btn-press ${
                      draftFilters.templateId === tpl.id
                        ? 'border-indigo-900 dark:border-indigo-500 bg-indigo-900 dark:bg-indigo-500 text-white font-semibold shadow-sm'
                        : 'border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300 hover:font-semibold hover:bg-indigo-50/70 dark:hover:bg-slate-800/70 hover:border-indigo-200'
                    }`}
                  >
                    {tpl.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
};
