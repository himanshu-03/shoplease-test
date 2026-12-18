import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Edit3,
  Eye,
  EyeOff,
  Filter,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useI18n } from '../contexts/I18nContext';
import { TenantHandshakeArt } from '../components/Illustrations';
import { ModalShell } from '../components/ModalShell';
import { NumericInput } from '../components/NumericInput';
import { LIMITS, PRIMARY_ID_TYPES, type Tenant, type TenantType } from '../types';
import {
  currentMonthISO,
  formatDateDisplay,
  formatINR,
  getEffectiveAgreementStatus,
  maskIdNumber,
} from '../utils/indianFormat';
import { buildWhatsappReminderUrl, loadWhatsappSettings } from '../utils/ledgerAndCsv';
import { handleExternalLinkClick } from '../utils/nativeExport';
import {
  PRIMARY_ID_OPTIONS,
  formatIdByType,
  formatMobileInput,
  formatPanInput,
  getIdPlaceholderByType,
  getMissingTenantFields,
  getTenantFieldErrors,
} from '../utils/validation';

interface TenantsScreenProps {
  onOpenAgreement: (agreementId: string) => void;
  openCreateSignal?: number;
  onConsumeCreateSignal?: () => void;
}

const TENANT_TYPE_LABELS: Record<TenantType, string> = {
  individual: 'Individual',
  proprietorship: 'Proprietorship',
  partnership: 'Partnership Firm',
  company: 'Company (Pvt Ltd / LLP)',
};

type OccupancyFilter = 'all' | 'active' | 'expiring' | 'unassigned';

export interface TenantFilters {
  type: 'all' | TenantType;
  occupancy: OccupancyFilter;
  floor: string;
}

const DEFAULT_FILTERS: TenantFilters = {
  type: 'all',
  occupancy: 'all',
  floor: 'all',
};

const emptyTenantForm = (): Omit<
  Tenant,
  'id' | 'buildingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'
> => ({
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

export const TenantsScreen: React.FC<TenantsScreenProps> = ({
  onOpenAgreement,
  openCreateSignal = 0,
  onConsumeCreateSignal,
}) => {
  const { isAdmin } = useAuth();
  const { building, tenants, agreements, shops, saveTenant, deleteTenant } = useData();
  const { t } = useI18n();

  const [queryText, setQueryText] = useState('');
  const [appliedFilters, setAppliedFilters] = useState<TenantFilters>(DEFAULT_FILTERS);
  const [stagedFilters, setStagedFilters] = useState<TenantFilters>(DEFAULT_FILTERS);
  const [showFilterSheet, setShowFilterSheet] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showFullId, setShowFullId] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Tenant | null>(null);
  const [form, setForm] = useState(emptyTenantForm());
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const openCreate = () => {
    setEditing(null);
    setForm(emptyTenantForm());
    setError('');
    setSaving(false);
    setShowModal(true);
  };

  useEffect(() => {
    if (openCreateSignal > 0) {
      setSelectedId(null);
      openCreate();
      onConsumeCreateSignal?.();
    }
  }, [openCreateSignal, onConsumeCreateSignal]);

  const openEdit = (t: Tenant) => {
    setEditing(t);
    setForm({
      type: t.type,
      name: t.name,
      rep: {
        ...t.rep,
        idType: t.rep.idType || 'Aadhaar',
        panNo: t.rep.panNo || (t.rep.idType === 'PAN' ? t.rep.idFull : ''),
        occupation: t.rep.occupation || '',
      },
      address: t.address,
      phone: t.phone,
      email: t.email,
    });
    setError('');
    setSaving(false);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const repName = form.type === 'individual' ? form.name.trim() : form.rep.name.trim();
    const rawId = form.rep.idFull.trim() || form.rep.idMasked.trim();
    const payload = {
      ...form,
      rep: {
        ...form.rep,
        name: repName,
        idFull: rawId,
        idMasked: maskIdNumber(rawId),
        panNo: (form.rep.panNo || '').trim().toUpperCase(),
        occupation: (form.rep.occupation || '').trim(),
      },
    };

    const errs = getTenantFieldErrors(payload);
    if (Object.keys(errs).length > 0) {
      const missing = getMissingTenantFields(payload);
      const firstErr = Object.values(errs)[0];
      setError(
        missing.length > 1
          ? `Please fix ${missing.length} fields (${missing.join(', ')}).`
          : firstErr
      );
      return;
    }

    setSaving(true);
    setError('');
    try {
      const id = await saveTenant(payload, editing?.id);
      setShowModal(false);
      setSelectedId(id);
    } catch (err) {
      setError((err as Error).message || 'Could not save tenant.');
    } finally {
      setSaving(false);
    }
  };

  const availableFloors = useMemo(() => {
    const set = new Set<string>();
    for (const s of shops) {
      if (s.floor) set.add(s.floor);
    }
    return Array.from(set);
  }, [shops]);

  const activeFilterCount =
    (appliedFilters.type !== 'all' ? 1 : 0) +
    (appliedFilters.occupancy !== 'all' ? 1 : 0) +
    (appliedFilters.floor !== 'all' ? 1 : 0);

  const selectedTenant = selectedId ? tenants.find((t) => t.id === selectedId) || null : null;

  if (selectedTenant) {
    const history = agreements.filter((a) => a.tenantId === selectedTenant.id);

    return (
      <div className="space-y-6 animate-page-enter">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedId(null);
              setShowFullId(false);
              setConfirmDelete(false);
            }}
            className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            All Tenants
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {selectedTenant.phone && loadWhatsappSettings().enabled && (() => {
              const activeAgr = history.find((a) => a.status === 'active');
              const activeShop = activeAgr ? shops.find((s) => s.id === activeAgr.shopId) : null;
              const monthlyDue = activeAgr
                ? activeAgr.rent + (activeAgr.addons.furniture ? activeAgr.hireRent : 0)
                : activeShop?.defaultRent || 0;
              const gstEstimate = activeAgr?.addons.gst ? Math.round(monthlyDue * 0.18) : 0;
              const waUrl = buildWhatsappReminderUrl({
                phone: selectedTenant.phone,
                tenantName: selectedTenant.name,
                shopNumber: activeShop?.number || '—',
                buildingName: building?.name || 'Commercial Complex',
                month: currentMonthISO(),
                amountDue: monthlyDue,
                dueDay: activeAgr?.dueDay || building?.defaults.dueDay || 5,
                isSettled: false,
                gstEstimate,
              });
              return (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => handleExternalLinkClick(e, waUrl)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/40 px-3.5 py-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                >
                  <MessageCircle className="w-4 h-4" />
                  WhatsApp
                </a>
              );
            })()}
            <button
              type="button"
              onClick={() => openEdit(selectedTenant)}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-medium hover:bg-indigo-50/50 dark:hover:bg-slate-800"
            >
              <Edit3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Edit Tenant
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5 shadow-sm">
          <div>
            <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              {TENANT_TYPE_LABELS[selectedTenant.type]}
            </p>
            <h1 className="text-2xl font-bold mt-0.5 break-words">{selectedTenant.name}</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 break-all">
              {selectedTenant.phone} {selectedTenant.email ? `· ${selectedTenant.email}` : ''}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-sm">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedTenant.type === 'individual' ? 'Personal Details' : 'Authorized Representative'}
              </p>
              <p className="font-medium mt-0.5">
                {selectedTenant.rep.name || selectedTenant.name}
                {selectedTenant.rep.fatherName ? `, C/o ${selectedTenant.rep.fatherName}` : ''}
                {selectedTenant.rep.age ? `, Age ${selectedTenant.rep.age}` : ''}
                {selectedTenant.rep.occupation ? ` · ${selectedTenant.rep.occupation}` : ''}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedTenant.rep.idType} &amp; PAN
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                <span className="font-mono-num font-medium">
                  {showFullId
                    ? selectedTenant.rep.idFull || selectedTenant.rep.idMasked || '—'
                    : selectedTenant.rep.idMasked || '—'}
                </span>
                {selectedTenant.rep.panNo && (
                  <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                    · PAN: {selectedTenant.rep.panNo}
                  </span>
                )}
                {selectedTenant.rep.idFull && (
                  <button
                    type="button"
                    onClick={() => setShowFullId((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400 hover:underline py-1 px-2"
                  >
                    {showFullId ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {showFullId ? 'Mask' : 'Reveal'}
                  </button>
                )}
              </div>
            </div>

            <div className="sm:col-span-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">Registered / Residential Address</p>
              <p className="mt-0.5 break-words">{selectedTenant.address}</p>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="text-lg font-semibold">Lease History ({history.length})</h2>
          {history.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-sm text-slate-500">
              No agreements recorded for this tenant yet.
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
              {history.map((agr) => {
                const shop = shops.find((s) => s.id === agr.shopId);
                return (
                  <button
                    key={agr.id}
                    type="button"
                    onClick={() => onOpenAgreement(agr.id)}
                    className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-4 text-left hover:bg-indigo-50/40 dark:hover:bg-slate-800/60"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold font-mono-num">Shop {shop?.number || '—'}</p>
                      <p className="text-xs text-slate-500 font-mono-num">
                        {formatDateDisplay(agr.startDate)} – {formatDateDisplay(agr.endDate)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-mono-num font-semibold">{formatINR(agr.rent)}/mo</p>
                      <p className="text-xs capitalize text-slate-500">{agr.status}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {isAdmin && (
          <div className="space-y-2">
            {confirmDelete ? (
              <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-medium text-rose-800 dark:text-rose-200">
                  Delete tenant {selectedTenant.name} and linked agreements? This cannot be undone.
                </p>
                <div className="flex items-center gap-2">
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
                        await deleteTenant(selectedTenant.id);
                        setConfirmDelete(false);
                        setSelectedId(null);
                      } catch (err) {
                        setDeleteError((err as Error).message || 'Could not delete tenant.');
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
                Delete Tenant
              </button>
            )}
            {deleteError && <p className="text-xs text-rose-600 dark:text-rose-400 animate-shake">{deleteError}</p>}
          </div>
        )}

        {showModal && (
          <TenantFormModal
            form={form}
            setForm={setForm}
            editing={Boolean(editing)}
            error={error}
            saving={saving}
            onClose={() => setShowModal(false)}
            onSubmit={handleSave}
          />
        )}
      </div>
    );
  }

  const normalizedQuery = queryText.trim().toLowerCase();
  const filteredTenants = tenants.filter((t) => {
    const activeAgrs = agreements.filter((a) => a.tenantId === t.id && a.status === 'active');
    const primaryAgr = activeAgrs[0];
    const primaryShop = primaryAgr ? shops.find((s) => s.id === primaryAgr.shopId) : null;
    const isExpiring = activeAgrs.some((a) => getEffectiveAgreementStatus(a) === 'expiring');

    if (appliedFilters.type !== 'all' && t.type !== appliedFilters.type) {
      return false;
    }

    if (appliedFilters.occupancy === 'active' && activeAgrs.length === 0) return false;
    if (appliedFilters.occupancy === 'expiring' && !isExpiring) return false;
    if (appliedFilters.occupancy === 'unassigned' && activeAgrs.length > 0) return false;

    if (appliedFilters.floor !== 'all') {
      const hasFloor = activeAgrs.some((a) => {
        const s = shops.find((x) => x.id === a.shopId);
        return s?.floor === appliedFilters.floor;
      });
      if (!hasFloor) return false;
    }

    if (!normalizedQuery) return true;
    const tenantShops = agreements
      .filter((a) => a.tenantId === t.id)
      .map((a) => shops.find((s) => s.id === a.shopId)?.number || '')
      .join(' ');
    return (
      t.name.toLowerCase().includes(normalizedQuery) ||
      t.rep.name.toLowerCase().includes(normalizedQuery) ||
      t.phone.toLowerCase().includes(normalizedQuery) ||
      tenantShops.toLowerCase().includes(normalizedQuery) ||
      (primaryShop?.floor || '').toLowerCase().includes(normalizedQuery)
    );
  });

  return (
    <div className="space-y-5 overflow-x-hidden">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{t('navTenants')}</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {t('tenantsSubtitle', { shown: filteredTenants.length, total: tenants.length })}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-indigo-700 whitespace-nowrap shrink-0 shadow-sm btn-press"
        >
          <Plus className="w-4 h-4" />
          {t('addTenant')}
        </button>
      </div>

      {/* Zero Horizontal Overflow Search + Filter Sheet Trigger */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label={t('searchTenants')}
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={t('searchTenants')}
            className="w-full min-h-[44px] rounded-xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setStagedFilters(appliedFilters);
            setShowFilterSheet(true);
          }}
          className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
            activeFilterCount > 0
              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
              : 'border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
          }`}
        >
          <Filter className="w-4 h-4" />
          {t('filter')}
          {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
        </button>
      </div>

      {activeFilterCount > 0 && (
        <div className="flex items-center justify-between gap-2 text-xs text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900 rounded-xl px-3.5 py-2">
          <span className="truncate">
            {[
              appliedFilters.type !== 'all' ? TENANT_TYPE_LABELS[appliedFilters.type] : '',
              appliedFilters.occupancy !== 'all' ? `Status: ${appliedFilters.occupancy}` : '',
              appliedFilters.floor !== 'all' ? appliedFilters.floor : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          <button
            type="button"
            onClick={() => {
              setAppliedFilters(DEFAULT_FILTERS);
              setStagedFilters(DEFAULT_FILTERS);
            }}
            className="font-semibold underline shrink-0"
          >
            {t('clearFilters')}
          </button>
        </div>
      )}

      {/* Portrait Mobile-First Cards (Zero Horizontal Scroll) */}
      {filteredTenants.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-indigo-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900 p-7 sm:p-9 text-center space-y-3.5 shadow-sm">
          <TenantHandshakeArt className="w-36 h-28 mx-auto" />
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {tenants.length === 0 ? t('noTenantsTitle') : t('noFilterMatchTitle')}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {tenants.length === 0 ? t('noTenantsDesc') : t('noFilterMatchDesc')}
            </p>
          </div>
          {tenants.length === 0 ? (
            <button
              type="button"
              onClick={openCreate}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm btn-press"
            >
              <Plus className="w-4 h-4" />
              {t('addTenant')}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setQueryText('');
                setAppliedFilters(DEFAULT_FILTERS);
                setStagedFilters(DEFAULT_FILTERS);
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-indigo-700 dark:text-indigo-300"
            >
              {t('clearFilters')}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredTenants.map((t, idx) => {
            const activeAgr = agreements.find((a) => a.tenantId === t.id && a.status === 'active');
            const shop = activeAgr ? shops.find((s) => s.id === activeAgr.shopId) : null;
            const totalMo = activeAgr
              ? activeAgr.rent + (activeAgr.addons.furniture ? activeAgr.hireRent : 0)
              : 0;
            const isExp = activeAgr && getEffectiveAgreementStatus(activeAgr) === 'expiring';

            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedId(t.id)}
                style={{ '--stagger': idx } as React.CSSProperties}
                className="w-full text-left rounded-2xl border border-indigo-100/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-4 space-y-3 hover:border-indigo-400 dark:hover:border-indigo-700 hover:shadow-md shadow-sm card-interactive animate-card-in"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 truncate">
                      {TENANT_TYPE_LABELS[t.type]}
                    </p>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                      {t.name}
                    </h3>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono-num font-bold text-slate-900 dark:text-slate-100">
                      {shop ? `Shop ${shop.number}` : 'Unassigned'}
                    </p>
                    {shop && (
                      <p className={`text-[11px] font-medium ${isExp ? 'text-amber-600' : 'text-emerald-600 dark:text-emerald-400'}`}>
                        {isExp ? 'Expiring' : shop.floor}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-400">Phone</p>
                    <p className="font-mono-num text-slate-700 dark:text-slate-200 truncate flex items-center gap-1">
                      <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                      {t.phone}
                    </p>
                  </div>
                  <div className="text-right min-w-0">
                    <p className="text-[11px] text-slate-400">
                      {activeAgr ? 'Monthly Rent' : t.rep.idType}
                    </p>
                    <p className="font-mono-num font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {activeAgr ? `${formatINR(totalMo)}` : t.rep.idMasked || '—'}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Filter Bottom Sheet with Explicit Apply */}
      {showFilterSheet && (
        <ModalShell
          onClose={() => setShowFilterSheet(false)}
          title="Filter Tenants"
          subtitle="Choose criteria and tap Apply Filters"
          closeAriaLabel="Close filters"
          maxWidthClass="sm:max-w-md"
          footer={
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setStagedFilters(DEFAULT_FILTERS);
                  setAppliedFilters(DEFAULT_FILTERS);
                  setShowFilterSheet(false);
                }}
                className="min-h-[44px] flex-1 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium btn-press"
              >
                {t('reset')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAppliedFilters(stagedFilters);
                  setShowFilterSheet(false);
                }}
                className="min-h-[44px] flex-1 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-4 py-2 text-sm font-semibold text-white shadow-sm btn-press"
              >
                {t('applyFilters')}
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Tenant Type</p>
              <div className="grid grid-cols-2 gap-2">
                {(['all', 'individual', 'proprietorship', 'partnership', 'company'] as const).map(
                  (kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setStagedFilters((f) => ({ ...f, type: kind }))}
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs text-left transition-all duration-200 btn-press ${
                        stagedFilters.type === kind
                          ? 'border-indigo-900 dark:border-indigo-500 bg-indigo-900 dark:bg-indigo-500 text-white font-semibold shadow-sm'
                          : 'border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300 hover:font-semibold hover:bg-indigo-50/70 dark:hover:bg-slate-800/70 hover:border-indigo-200'
                      }`}
                    >
                      {kind === 'all' ? 'All Types' : TENANT_TYPE_LABELS[kind]}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Lease Status</p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['all', 'All Tenants'],
                    ['active', 'Active Lease'],
                    ['expiring', 'Expiring <=60d'],
                    ['unassigned', 'No Active Shop'],
                  ] as Array<[OccupancyFilter, string]>
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setStagedFilters((f) => ({ ...f, occupancy: val }))}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs text-left transition-all duration-200 btn-press ${
                      stagedFilters.occupancy === val
                        ? 'border-indigo-900 dark:border-indigo-500 bg-indigo-900 dark:bg-indigo-500 text-white font-semibold shadow-sm'
                        : 'border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300 hover:font-semibold hover:bg-indigo-50/70 dark:hover:bg-slate-800/70 hover:border-indigo-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {availableFloors.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Shop Floor</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setStagedFilters((f) => ({ ...f, floor: 'all' }))}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs text-left transition-all duration-200 btn-press ${
                      stagedFilters.floor === 'all'
                        ? 'border-indigo-900 dark:border-indigo-500 bg-indigo-900 dark:bg-indigo-500 text-white font-semibold shadow-sm'
                        : 'border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300 hover:font-semibold hover:bg-indigo-50/70 dark:hover:bg-slate-800/70 hover:border-indigo-200'
                    }`}
                  >
                    All Floors
                  </button>
                  {availableFloors.map((fl) => (
                    <button
                      key={fl}
                      type="button"
                      onClick={() => setStagedFilters((f) => ({ ...f, floor: fl }))}
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs text-left truncate transition-all duration-200 btn-press ${
                        stagedFilters.floor === fl
                          ? 'border-indigo-900 dark:border-indigo-500 bg-indigo-900 dark:bg-indigo-500 text-white font-semibold shadow-sm'
                          : 'border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300 hover:font-semibold hover:bg-indigo-50/70 dark:hover:bg-slate-800/70 hover:border-indigo-200'
                      }`}
                    >
                      {fl}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </ModalShell>
      )}

      {showModal && (
        <TenantFormModal
          form={form}
          setForm={setForm}
          editing={Boolean(editing)}
          error={error}
          saving={saving}
          onClose={() => setShowModal(false)}
          onSubmit={handleSave}
        />
      )}
    </div>
  );
};

export interface TenantFormModalProps {
  form: Omit<Tenant, 'id' | 'buildingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>;
  setForm: React.Dispatch<
    React.SetStateAction<
      Omit<Tenant, 'id' | 'buildingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>
    >
  >;
  editing: boolean;
  error: string;
  saving: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  zIndexClass?: string;
}

export const TenantFormModal: React.FC<TenantFormModalProps> = ({
  form,
  setForm,
  editing,
  error,
  saving,
  onClose,
  onSubmit,
  zIndexClass = 'z-50',
}) => {
  const isEntity = form.type !== 'individual';
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitCount, setSubmitCount] = useState(0);

  const normalizedForValidation: TenantInputLike = {
    ...form,
    rep: {
      ...form.rep,
      name: isEntity ? form.rep.name : form.name,
      idFull: form.rep.idFull.trim() || form.rep.idMasked.trim(),
      panNo: (form.rep.panNo || '').trim().toUpperCase(),
      occupation: (form.rep.occupation || '').trim(),
    },
  };
  const fieldErrors = getTenantFieldErrors(normalizedForValidation);

  const showErr = (key: string) =>
    (submitted || touched[key]) && fieldErrors[key] ? fieldErrors[key] : '';

  const inputCls = (key: string, extra = '') =>
    `w-full min-h-[44px] rounded-xl border px-3 py-2 text-sm bg-white dark:bg-slate-950 transition-colors focus:outline-none focus:ring-2 ${
      showErr(key)
        ? 'border-rose-400 dark:border-rose-700 focus:ring-rose-500'
        : 'border-slate-200 dark:border-slate-700 focus:ring-indigo-600'
    } ${extra}`;

  const markTouched = (key: string) => setTouched((t) => ({ ...t, [key]: true }));

  const handleFormSubmit = (e: React.FormEvent) => {
    setSubmitted(true);
    setSubmitCount((c) => c + 1);
    onSubmit(e);
  };

  return (
    <ModalShell
      onClose={onClose}
      title={editing ? 'Edit Tenant' : 'Add Tenant'}
      subtitle="KYC details for legal lease and hire deeds"
      maxWidthClass="sm:max-w-lg"
      zIndexClass={zIndexClass}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium btn-press"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="tenant-form"
            disabled={saving}
            className="min-h-[44px] rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 btn-press"
          >
            {saving ? 'Saving…' : 'Save Tenant'}
          </button>
        </div>
      }
    >
      <form id="tenant-form" onSubmit={handleFormSubmit} noValidate className="space-y-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Tenant Type
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(TENANT_TYPE_LABELS) as TenantType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, type: t }))}
                  className={`min-h-[40px] rounded-xl border px-3 py-2 text-xs font-medium text-left transition-all btn-press ${
                    form.type === t
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {TENANT_TYPE_LABELS[t]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="ten-name" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {isEntity ? 'Firm / Company Legal Name *' : 'Tenant Full Name *'}
            </label>
            <input
              id="ten-name"
              type="text"
              required
              maxLength={LIMITS.LONG_NAME_MAX}
              value={form.name}
              onBlur={() => markTouched('name')}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder={isEntity ? 'Enter firm or company legal name' : 'Enter tenant full name'}
              className={inputCls('name')}
            />
            {showErr('name') && <p key={`tname-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('name')}</p>}
          </div>

          {isEntity && (
            <div className="space-y-1">
              <label htmlFor="ten-rep-name" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Authorized Representative Name *
              </label>
              <input
                id="ten-rep-name"
                type="text"
                required
                maxLength={LIMITS.NAME_MAX}
                value={form.rep.name}
                onBlur={() => markTouched('repName')}
                onChange={(e) => setForm((f) => ({ ...f, rep: { ...f.rep, name: e.target.value } }))}
                placeholder="Person signing on behalf of firm"
                className={inputCls('repName')}
              />
              {showErr('repName') && <p key={`trep-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('repName')}</p>}
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1">
              <label htmlFor="ten-father" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Father&apos;s / Care-of Name (C/o) *
              </label>
              <input
                id="ten-father"
                type="text"
                required
                maxLength={LIMITS.NAME_MAX}
                value={form.rep.fatherName}
                onBlur={() => markTouched('fatherName')}
                onChange={(e) =>
                  setForm((f) => ({ ...f, rep: { ...f.rep, fatherName: e.target.value } }))
                }
                placeholder="Enter father's or care-of name"
                className={inputCls('fatherName')}
              />
              {showErr('fatherName') && <p key={`tfath-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('fatherName')}</p>}
            </div>
            <div className="space-y-1">
              <label htmlFor="ten-age" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Age *
              </label>
              <NumericInput
                id="ten-age"
                required
                maxValue={120}
                value={form.rep.age}
                onBlur={() => markTouched('age')}
                onValueChange={(val) => setForm((f) => ({ ...f, rep: { ...f.rep, age: val } }))}
                placeholder="e.g. 42"
                className={inputCls('age', 'font-mono-num')}
              />
              {showErr('age') && <p key={`tage-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('age')}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="ten-idtype" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Primary ID Type *
              </label>
              <select
                id="ten-idtype"
                value={form.rep.idType || 'Aadhaar'}
                onChange={(e) => {
                  const nextType = e.target.value as Tenant['rep']['idType'];
                  setForm((f) => ({
                    ...f,
                    rep: {
                      ...f.rep,
                      idType: nextType,
                      idFull: formatIdByType(f.rep.idFull, nextType),
                    },
                  }));
                }}
                className={inputCls('idType')}
              >
                {PRIMARY_ID_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
                {!PRIMARY_ID_TYPES.includes(form.rep.idType as (typeof PRIMARY_ID_TYPES)[number]) && (
                  <option value={form.rep.idType}>{form.rep.idType}</option>
                )}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="ten-idnum" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                {!form.rep.idType || form.rep.idType === 'Aadhaar'
                  ? 'Aadhaar No. (12 digits) *'
                  : `${form.rep.idType} No. *`}
              </label>
              <input
                id="ten-idnum"
                type="text"
                inputMode={!form.rep.idType || form.rep.idType === 'Aadhaar' ? 'numeric' : 'text'}
                required
                maxLength={!form.rep.idType || form.rep.idType === 'Aadhaar' ? 14 : 24}
                value={form.rep.idFull}
                onBlur={() => markTouched('idFull')}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    rep: {
                      ...f.rep,
                      idFull: formatIdByType(e.target.value, f.rep.idType),
                    },
                  }))
                }
                placeholder={getIdPlaceholderByType(form.rep.idType)}
                className={inputCls('idFull', 'font-mono-num')}
              />
              {showErr('idFull') && <p key={`tid-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('idFull')}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="ten-pan" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                PAN No. (10 characters) *
              </label>
              <input
                id="ten-pan"
                type="text"
                required
                maxLength={10}
                value={form.rep.panNo || ''}
                onBlur={() => markTouched('panNo')}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    rep: { ...f.rep, panNo: formatPanInput(e.target.value) },
                  }))
                }
                placeholder="e.g. AJDPG0204A"
                className={inputCls('panNo', 'font-mono-num uppercase')}
              />
              {showErr('panNo') && <p key={`tpan-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('panNo')}</p>}
            </div>
            <div className="space-y-1">
              <label htmlFor="ten-occ" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Occupation *
              </label>
              <input
                id="ten-occ"
                type="text"
                required
                maxLength={100}
                value={form.rep.occupation || ''}
                onBlur={() => markTouched('occupation')}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    rep: { ...f.rep, occupation: e.target.value },
                  }))
                }
                placeholder="e.g. Business"
                className={inputCls('occupation')}
              />
              {showErr('occupation') && <p key={`tocc-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('occupation')}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="ten-phone" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Mobile No. (10 digits) *
              </label>
              <input
                id="ten-phone"
                type="tel"
                inputMode="tel"
                required
                maxLength={13}
                value={form.phone}
                onBlur={() => markTouched('phone')}
                onChange={(e) => setForm((f) => ({ ...f, phone: formatMobileInput(e.target.value) }))}
                placeholder="e.g. 9876543210"
                className={inputCls('phone', 'font-mono-num')}
              />
              {showErr('phone') && <p key={`tph-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('phone')}</p>}
            </div>
            <div className="space-y-1">
              <label htmlFor="ten-email" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Email (Optional)
              </label>
              <input
                id="ten-email"
                type="email"
                maxLength={254}
                value={form.email}
                onBlur={() => markTouched('email')}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="e.g. name@company.com"
                className={inputCls('email')}
              />
              {showErr('email') && <p key={`temail-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('email')}</p>}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
              <label htmlFor="ten-addr" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Full Address *
              </label>
              <span className="text-[10px] text-slate-400">Allowed: , . - / # ( ) &amp; &apos; : ;</span>
            </div>
            <textarea
              id="ten-addr"
              rows={2}
              required
              maxLength={LIMITS.ADDRESS_MAX}
              value={form.address}
              onBlur={() => markTouched('address')}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              placeholder="House/Plot No, Street, Locality, City"
              className={`w-full rounded-xl border bg-white dark:bg-slate-950 px-3 py-2 text-sm transition-colors focus:outline-none focus:ring-2 ${
                showErr('address')
                  ? 'border-rose-400 dark:border-rose-700 focus:ring-rose-500'
                  : 'border-slate-200 dark:border-slate-700 focus:ring-indigo-600'
              }`}
            />
            {showErr('address') && <p key={`taddr-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('address')}</p>}
          </div>

          {error && (
            <p key={`ten-err-${submitCount}`} className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl p-2.5 animate-shake">
              {error}
            </p>
          )}
      </form>
    </ModalShell>
  );
};

type TenantInputLike = Omit<
  Tenant,
  'id' | 'buildingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'
>;
