import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Cuboid,
  Edit3,
  FileText,
  Layers,
  List,
  Phone,
  Plus,
  RefreshCw,
  Store,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useI18n } from '../contexts/I18nContext';
import { KeysEmptyArt } from '../components/Illustrations';
import { ModalShell } from '../components/ModalShell';
import { NumericInput } from '../components/NumericInput';
import { LIMITS, type Agreement, type Shop, type ShopStatus } from '../types';
import { computeShopStatus, formatDateDisplay, formatINR } from '../utils/indianFormat';
import { getMissingShopFields, getShopFieldErrors } from '../utils/validation';
import {
  canonicalFloorLabel,
  parseFloorRank,
  Premise3DCanvas,
  type FloorLayerMode,
} from '../components/Premise3DCanvas';

interface PremiseScreenProps {
  selectedShopId: string | null;
  onSelectShop: (shopId: string | null) => void;
  onNewAgreementForShop: (shopId: string) => void;
  onOpenAgreement: (agreementId: string) => void;
  onEditAgreement: (agreement: Agreement) => void;
  onRenewAgreement: (agreement: Agreement) => void;
  openCreateSignal?: number;
  onConsumeCreateSignal?: () => void;
}

const emptyShopForm = (): Omit<
  Shop,
  'id' | 'buildingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'
> => ({
  number: '',
  floor: '',
  municipalNo: '',
  areaSqft: 0,
  locality: '',
  boundaries: { n: '', s: '', e: '', w: '' },
  defaultRent: 0,
  defaultDeposit: 0,
});

export const PremiseScreen: React.FC<PremiseScreenProps> = ({
  selectedShopId,
  onSelectShop,
  onNewAgreementForShop,
  onOpenAgreement,
  onEditAgreement,
  onRenewAgreement,
  openCreateSignal = 0,
  onConsumeCreateSignal,
}) => {
  const { isAdmin } = useAuth();
  const { building, shops, agreements, tenants, saveShop, deleteShop } = useData();
  const { t } = useI18n();

  const [mode, setMode] = useState<'3d' | 'list'>('3d');
  const [floorLayer, setFloorLayer] = useState<FloorLayerMode>('all');
  const [listFilter, setListFilter] = useState<'all' | ShopStatus>('all');
  const [showFullShopDetail, setShowFullShopDetail] = useState(false);

  const [editingShop, setEditingShop] = useState<Shop | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(emptyShopForm());
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const openCreate = () => {
    setEditingShop(null);
    setForm(emptyShopForm());
    setError('');
    setSaving(false);
    setShowModal(true);
  };

  useEffect(() => {
    if (openCreateSignal > 0) {
      openCreate();
      onConsumeCreateSignal?.();
    }
  }, [openCreateSignal, onConsumeCreateSignal]);

  const openEdit = (shop: Shop) => {
    setEditingShop(shop);
    setForm({
      number: shop.number,
      floor: shop.floor,
      municipalNo: shop.municipalNo,
      areaSqft: shop.areaSqft,
      locality: shop.locality,
      boundaries: { ...shop.boundaries },
      defaultRent: shop.defaultRent,
      defaultDeposit: shop.defaultDeposit,
    });
    setError('');
    setSaving(false);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = getShopFieldErrors(form);
    if (Object.keys(errs).length > 0) {
      const missing = getMissingShopFields(form);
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
      const id = await saveShop(form, editingShop?.id);
      setShowModal(false);
      onSelectShop(id);
    } catch (err) {
      setError((err as Error).message || 'Could not save shop.');
    } finally {
      setSaving(false);
    }
  };

  const enriched = useMemo(() => {
    return shops.map((shop) => {
      const { status, currentAgreement } = computeShopStatus(shop.id, agreements);
      const tenant = currentAgreement
        ? tenants.find((t) => t.id === currentAgreement.tenantId) || null
        : null;
      const monthlyTotal = currentAgreement
        ? currentAgreement.rent + (currentAgreement.addons.furniture ? currentAgreement.hireRent : 0)
        : shop.defaultRent;
      return { shop, status, currentAgreement, tenant, monthlyTotal };
    });
  }, [shops, agreements, tenants]);

  const floorOptions = useMemo(() => {
    const map = new Map<number, { label: string; count: number }>();
    for (const s of shops) {
      const rank = parseFloorRank(s.floor || 'Ground Floor');
      const label = canonicalFloorLabel(rank);
      const prev = map.get(rank);
      map.set(rank, { label, count: (prev?.count || 0) + 1 });
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, val]) => val);
  }, [shops]);

  const selectedEntry = selectedShopId
    ? enriched.find((e) => e.shop.id === selectedShopId) || null
    : null;

  // Full Detail View when requested from list or inspector
  if (selectedEntry && showFullShopDetail) {
    const { shop, status, currentAgreement, tenant } = selectedEntry;
    const history = agreements.filter((a) => a.shopId === shop.id);

    return (
      <div className="space-y-6 animate-page-enter">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowFullShopDetail(false)}
            className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-700"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Premise
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openEdit(shop)}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium"
            >
              <Edit3 className="w-4 h-4 text-indigo-600" />
              Edit Shop
            </button>
            {currentAgreement ? (
              <>
                <button
                  type="button"
                  onClick={() => onEditAgreement(currentAgreement)}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-indigo-600 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
                >
                  <Edit3 className="w-4 h-4" />
                  Modify Agreement
                </button>
                <button
                  type="button"
                  onClick={() => onRenewAgreement(currentAgreement)}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-4 py-2 text-sm font-semibold text-white"
                >
                  <RefreshCw className="w-4 h-4" />
                  Renew / Extend
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onNewAgreementForShop(shop.id)}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-4 py-2 text-sm font-semibold text-white"
              >
                <Plus className="w-4 h-4" />
                New Agreement
              </button>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {shop.floor} · Municipal No. {shop.municipalNo || '—'}
              </p>
              <h1 className="text-2xl font-bold mt-0.5">Shop {shop.number}</h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                {shop.areaSqft} sq. ft. · {shop.locality || 'Locality not set'}
              </p>
              {building?.ownerProfile.name && (
                <p className="text-xs text-indigo-600 dark:text-indigo-400 font-medium mt-1">
                  Owner: {building.ownerProfile.name}
                </p>
              )}
            </div>
            <span
              className={`text-sm font-bold ${
                status === 'occupied'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : status === 'expiring'
                  ? 'text-amber-600 dark:text-amber-300'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {status === 'occupied' ? 'Occupied' : status === 'expiring' ? 'Expiring soon' : 'Vacant'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-sm">
            <div>
              <p className="text-xs text-slate-500">Default Rent</p>
              <p className="font-mono-num font-semibold mt-0.5">{formatINR(shop.defaultRent)}/mo</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Default Deposit</p>
              <p className="font-mono-num font-semibold mt-0.5">{formatINR(shop.defaultDeposit)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">North / South</p>
              <p className="mt-0.5 truncate">
                {shop.boundaries.n || '—'} / {shop.boundaries.s || '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">East / West</p>
              <p className="mt-0.5 truncate">
                {shop.boundaries.e || '—'} / {shop.boundaries.w || '—'}
              </p>
            </div>
          </div>

          {currentAgreement && tenant && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500">Current Tenant</p>
                <p className="text-base font-bold">{tenant.name}</p>
                <p className="text-xs text-slate-500 font-mono-num">
                  {formatINR(currentAgreement.rent)}/mo · Ends {formatDateDisplay(currentAgreement.endDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenAgreement(currentAgreement.id)}
                className="min-h-[44px] rounded-xl border border-indigo-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-indigo-700 dark:text-indigo-300"
              >
                Open Agreement
              </button>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h2 className="text-lg font-semibold">Agreement History ({history.length})</h2>
          {history.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-sm text-slate-500">
              No agreements recorded for this shop yet.
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
              {history.map((agr) => {
                const t = tenants.find((item) => item.id === agr.tenantId);
                return (
                  <button
                    key={agr.id}
                    type="button"
                    onClick={() => onOpenAgreement(agr.id)}
                    className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{t?.name || 'Unknown Tenant'}</p>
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
            {confirmDeleteId === shop.id ? (
              <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-medium text-rose-800 dark:text-rose-200">
                  Delete Shop {shop.number} and any linked agreements? This cannot be undone.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => {
                      setConfirmDeleteId(null);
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
                        await deleteShop(shop.id);
                        setConfirmDeleteId(null);
                        setShowFullShopDetail(false);
                        onSelectShop(null);
                      } catch (err) {
                        setDeleteError((err as Error).message || 'Could not delete shop.');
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
                  setConfirmDeleteId(shop.id);
                }}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900/80 bg-rose-50/70 dark:bg-rose-950/30 px-4 py-2 text-sm font-semibold text-rose-700 dark:text-rose-300 shadow-xs hover:bg-rose-100 dark:hover:bg-rose-950/50 hover:border-rose-300 dark:hover:border-rose-800 transition-colors btn-press"
              >
                <Trash2 className="w-4 h-4" />
                Delete Shop
              </button>
            )}
            {deleteError && <p className="text-xs text-rose-600 dark:text-rose-400 animate-shake">{deleteError}</p>}
          </div>
        )}

        {showModal && (
          <ShopFormModal
            form={form}
            setForm={setForm}
            editing={Boolean(editingShop)}
            error={error}
            saving={saving}
            onClose={() => setShowModal(false)}
            onSubmit={handleSave}
          />
        )}
      </div>
    );
  }

  const listFiltered = enriched.filter((item) => listFilter === 'all' || item.status === listFilter);

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('navPremise')}</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {building?.name} · {shops.length} unit{shops.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative grid grid-cols-2 p-1 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 shadow-sm">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 z-0 rounded-lg bg-indigo-900 dark:bg-indigo-500 shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{
                width: 'calc((100% - 8px) / 2)',
                transform: `translate3d(${mode === 'list' ? 100 : 0}%, 0, 0)`,
              }}
            />
            <button
              type="button"
              onClick={() => setMode('3d')}
              className={`relative z-10 min-h-[38px] px-3 py-1.5 rounded-lg text-xs inline-flex items-center justify-center gap-1.5 transition-all duration-150 btn-press ${
                mode === '3d'
                  ? 'text-white font-semibold'
                  : 'font-medium text-slate-600 dark:text-slate-300 hover:font-semibold hover:text-indigo-800 dark:hover:text-indigo-200'
              }`}
            >
              <Cuboid className="w-3.5 h-3.5" />
              3D Map
            </button>
            <button
              type="button"
              onClick={() => setMode('list')}
              className={`relative z-10 min-h-[38px] px-3 py-1.5 rounded-lg text-xs inline-flex items-center justify-center gap-1.5 transition-all duration-150 btn-press ${
                mode === 'list'
                  ? 'text-white font-semibold'
                  : 'font-medium text-slate-600 dark:text-slate-300 hover:font-semibold hover:text-indigo-800 dark:hover:text-indigo-200'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Units
            </button>
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm btn-press"
          >
            <Plus className="w-4 h-4" />
            {t('addShop')}
          </button>
        </div>
      </div>

      {shops.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-indigo-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900 p-7 sm:p-9 text-center space-y-3.5 shadow-sm">
          <KeysEmptyArt className="w-44 h-32 mx-auto" />
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {t('noShopsTitle')}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {t('noShopsDesc')}
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95 btn-press"
          >
            <Plus className="w-4 h-4" />
            {t('addShop')}
          </button>
        </div>
      ) : mode === '3d' ? (
        <div key="premise-3d" className="space-y-3 animate-page-flow-prev">
          {/* Floor Layer Selector */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 pr-1 shrink-0">
              <Layers className="w-3.5 h-3.5" />
              Layers:
            </span>
            <button
              type="button"
              onClick={() => setFloorLayer('all')}
              className={`min-h-[36px] px-3 py-1 rounded-xl text-xs whitespace-nowrap border transition-all duration-200 btn-press ${
                floorLayer === 'all'
                  ? 'border-indigo-900 dark:border-indigo-500 bg-indigo-900 dark:bg-indigo-500 text-white font-semibold shadow-sm'
                  : 'border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 font-medium text-slate-600 dark:text-slate-300 hover:font-semibold hover:bg-indigo-50/70 dark:hover:bg-slate-800/70'
              }`}
            >
              All Floors
            </button>
            <button
              type="button"
              onClick={() => setFloorLayer('exploded')}
              className={`min-h-[36px] px-3 py-1 rounded-xl text-xs whitespace-nowrap border transition-all duration-200 btn-press ${
                floorLayer === 'exploded'
                  ? 'border-indigo-900 dark:border-indigo-500 bg-indigo-900 dark:bg-indigo-500 text-white font-semibold shadow-sm'
                  : 'border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 font-medium text-slate-600 dark:text-slate-300 hover:font-semibold hover:bg-indigo-50/70 dark:hover:bg-slate-800/70'
              }`}
            >
              Exploded Stack
            </button>
            {floorOptions.map((fl) => (
              <button
                key={fl.label}
                type="button"
                onClick={() => setFloorLayer(fl.label)}
                className={`min-h-[36px] px-3 py-1 rounded-xl text-xs whitespace-nowrap border transition-all duration-200 btn-press ${
                  floorLayer === fl.label
                    ? 'border-indigo-900 dark:border-indigo-500 bg-indigo-900 dark:bg-indigo-500 text-white font-semibold shadow-sm'
                    : 'border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 font-medium text-slate-600 dark:text-slate-300 hover:font-semibold hover:bg-indigo-50/70 dark:hover:bg-slate-800/70'
                }`}
              >
                {fl.label} ({fl.count})
              </button>
            ))}
          </div>

          {/* Interactive 3D Building Canvas */}
          <Premise3DCanvas
            buildingName={building?.name || 'Complex'}
            declaredFloors={building?.floors || 2}
            items={enriched.map((e) => ({
              shop: e.shop,
              status: e.status,
              tenantName: e.tenant?.name,
              monthlyTotal: e.monthlyTotal,
            }))}
            selectedShopId={selectedShopId}
            floorLayer={floorLayer}
            onSelectShop={(id) => {
              onSelectShop(id);
              setShowFullShopDetail(false);
            }}
          />
        </div>
      ) : (
        <div key="premise-list" className="space-y-3 animate-page-flow-next">
          <div className="relative grid grid-cols-4 p-1 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 shadow-sm">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 z-0 rounded-lg bg-indigo-900 dark:bg-indigo-500 shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{
                width: 'calc((100% - 8px) / 4)',
                transform: `translate3d(${(['all', 'occupied', 'expiring', 'vacant'] as const).indexOf(listFilter) * 100}%, 0, 0)`,
              }}
            />
            {(['all', 'occupied', 'expiring', 'vacant'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setListFilter(tab)}
                className={`relative z-10 min-h-[38px] px-2 py-1.5 rounded-lg text-xs capitalize transition-all duration-150 btn-press ${
                  listFilter === tab
                    ? 'text-white font-semibold'
                    : 'font-medium text-slate-600 dark:text-slate-300 hover:font-semibold hover:text-indigo-800 dark:hover:text-indigo-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div key={listFilter} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 animate-page-enter">
            {listFiltered.map(({ shop, status, currentAgreement, tenant }, idx) => (
              <button
                key={shop.id}
                type="button"
                onClick={() => {
                  onSelectShop(shop.id);
                  setShowFullShopDetail(true);
                }}
                style={{ '--stagger': idx } as React.CSSProperties}
                className="text-left rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-4 space-y-2.5 hover:border-indigo-400 hover:shadow-md shadow-sm card-interactive animate-card-in"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold font-mono-num">Shop {shop.number}</h3>
                    <p className="text-xs text-slate-500">
                      {shop.floor} · {shop.areaSqft} sq.ft.
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                      status === 'occupied'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : status === 'expiring'
                        ? 'text-amber-600 dark:text-amber-300'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        status === 'occupied'
                          ? 'bg-emerald-500'
                          : status === 'expiring'
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                    />
                    {status === 'occupied' ? 'Occupied' : status === 'expiring' ? 'Expiring' : 'Vacant'}
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  {currentAgreement && tenant ? (
                    <>
                      <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {tenant.name}
                      </p>
                      <p className="font-mono-num text-indigo-600 dark:text-indigo-400">
                        {formatINR(currentAgreement.rent)}/mo · Ends {formatDateDisplay(currentAgreement.endDate)}
                      </p>
                    </>
                  ) : (
                    <p className="font-mono-num text-rose-600 dark:text-rose-400 font-medium">
                      Vacant · Ask {formatINR(shop.defaultRent)}/mo
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Shop Tap Inspector Bottom Sheet (when tapping a 3D shop!) */}
      {selectedEntry && !showFullShopDetail && (
        <ModalShell
          onClose={() => onSelectShop(null)}
          closeAriaLabel="Close inspector"
          maxWidthClass="sm:max-w-lg"
          zIndexClass="z-40"
          title={
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    selectedEntry.status === 'occupied'
                      ? 'bg-emerald-500'
                      : selectedEntry.status === 'expiring'
                      ? 'bg-amber-500'
                      : 'bg-rose-500'
                  }`}
                />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {selectedEntry.shop.floor} ·{' '}
                  {selectedEntry.status === 'occupied'
                    ? 'Occupied'
                    : selectedEntry.status === 'expiring'
                    ? 'Expiring Soon'
                    : 'Vacant'}
                </span>
              </div>
              <h2 className="text-xl font-bold font-mono-num mt-0.5">
                Shop {selectedEntry.shop.number}
              </h2>
            </div>
          }
          subtitle={`${selectedEntry.shop.areaSqft} sq.ft. · Municipal ${selectedEntry.shop.municipalNo}`}
        >
          <div className="space-y-4">

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 border border-slate-100 dark:border-slate-800">
                <p className="text-slate-500 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-indigo-600" />
                  Property Owner
                </p>
                <p className="font-semibold mt-0.5 truncate">
                  {building?.ownerProfile.name || 'Set in Owner Profile'}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 border border-slate-100 dark:border-slate-800">
                <p className="text-slate-500 flex items-center gap-1">
                  <Store className="w-3.5 h-3.5 text-rose-500" />
                  {selectedEntry.tenant ? 'Current Tenant' : 'Occupancy'}
                </p>
                <p className="font-semibold mt-0.5 truncate">
                  {selectedEntry.tenant ? selectedEntry.tenant.name : 'Available for Lease'}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 border border-slate-100 dark:border-slate-800">
                <p className="text-slate-500">Monthly Rent</p>
                <p className="font-mono-num font-bold mt-0.5 text-indigo-600 dark:text-indigo-400">
                  {formatINR(selectedEntry.monthlyTotal)}/mo
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 border border-slate-100 dark:border-slate-800">
                <p className="text-slate-500">
                  {selectedEntry.currentAgreement ? 'Lease Expiry' : 'Tenant Contact'}
                </p>
                <p className="font-mono-num font-semibold mt-0.5 truncate">
                  {selectedEntry.currentAgreement
                    ? formatDateDisplay(selectedEntry.currentAgreement.endDate)
                    : '—'}
                </p>
              </div>
            </div>

            {selectedEntry.tenant?.phone && (
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <Phone className="w-3.5 h-3.5 text-indigo-600" />
                <span className="font-mono-num">{selectedEntry.tenant.phone}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              {selectedEntry.currentAgreement ? (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenAgreement(selectedEntry.currentAgreement!.id)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-3 py-2 text-xs font-semibold text-white"
                  >
                    <FileText className="w-4 h-4" />
                    Open Agreement
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFullShopDetail(true)}
                    className="min-h-[44px] rounded-xl border border-indigo-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
                  >
                    Full Details &amp; Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditAgreement(selectedEntry.currentAgreement!)}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
                    Modify Lease
                  </button>
                  <button
                    type="button"
                    onClick={() => onRenewAgreement(selectedEntry.currentAgreement!)}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
                    Renew / Extend
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onNewAgreementForShop(selectedEntry.shop.id)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-3 py-2 text-xs font-semibold text-white"
                  >
                    <Plus className="w-4 h-4" />
                    Lease This Shop
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFullShopDetail(true)}
                    className="min-h-[44px] rounded-xl border border-indigo-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
                  >
                    Full Details &amp; Edit
                  </button>
                </>
              )}
            </div>

            {isAdmin && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                {confirmDeleteId === selectedEntry.shop.id ? (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/30 p-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
                      Delete Shop {selectedEntry.shop.number} &amp; linked records?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={() => {
                          setConfirmDeleteId(null);
                          setDeleteError('');
                        }}
                        className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 btn-press"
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
                            await deleteShop(selectedEntry.shop.id);
                            setConfirmDeleteId(null);
                            onSelectShop(null);
                          } catch (err) {
                            setDeleteError((err as Error).message || 'Could not delete shop.');
                          } finally {
                            setDeleting(false);
                          }
                        }}
                        className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3 py-1 text-xs font-semibold text-white shadow-xs disabled:opacity-60 btn-press"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {deleting ? 'Deleting…' : 'Confirm'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteError('');
                      setConfirmDeleteId(selectedEntry.shop.id);
                    }}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/80 bg-rose-50/70 dark:bg-rose-950/30 px-3.5 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 shadow-xs hover:bg-rose-100 dark:hover:bg-rose-950/50 hover:border-rose-300 dark:hover:border-rose-800 transition-colors btn-press"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Shop
                  </button>
                )}
                {deleteError && <p className="text-xs text-rose-600 dark:text-rose-400 animate-shake">{deleteError}</p>}
              </div>
            )}
          </div>
        </ModalShell>
      )}

      {showModal && (
        <ShopFormModal
          form={form}
          setForm={setForm}
          editing={Boolean(editingShop)}
          error={error}
          saving={saving}
          onClose={() => setShowModal(false)}
          onSubmit={handleSave}
        />
      )}
    </div>
  );
};

interface ShopFormModalProps {
  form: Omit<Shop, 'id' | 'buildingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>;
  setForm: React.Dispatch<
    React.SetStateAction<
      Omit<Shop, 'id' | 'buildingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>
    >
  >;
  editing: boolean;
  error: string;
  saving: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const ShopFormModal: React.FC<ShopFormModalProps> = ({
  form,
  setForm,
  editing,
  error,
  saving,
  onClose,
  onSubmit,
}) => {
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitCount, setSubmitCount] = useState(0);
  const fieldErrors = getShopFieldErrors(form);

  const showErr = (key: string) =>
    (submitted || touched[key]) && fieldErrors[key] ? fieldErrors[key] : '';
  const markTouched = (key: string) => setTouched((t) => ({ ...t, [key]: true }));
  const inputCls = (key: string, extra = '') =>
    `w-full min-h-[44px] rounded-xl border px-3 py-2 text-sm bg-white dark:bg-slate-950 transition-colors focus:outline-none focus:ring-2 ${
      showErr(key)
        ? 'border-rose-400 dark:border-rose-700 focus:ring-rose-500'
        : 'border-slate-200 dark:border-slate-700 focus:ring-indigo-600'
    } ${extra}`;

  return (
    <ModalShell
      onClose={onClose}
      title={editing ? 'Edit Shop' : 'Add Shop'}
      subtitle="Shop particulars, rent defaults & schedule boundaries"
      maxWidthClass="sm:max-w-lg"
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
            form="shop-form"
            disabled={saving}
            className="min-h-[44px] rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 btn-press"
          >
            {saving ? 'Saving…' : 'Save Shop'}
          </button>
        </div>
      }
    >
      <form
        id="shop-form"
        onSubmit={(e) => {
          setSubmitted(true);
          setSubmitCount((c) => c + 1);
          onSubmit(e);
        }}
        noValidate
        className="space-y-4"
      >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="shop-num" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Shop Number *
              </label>
              <input
                id="shop-num"
                type="text"
                required
                maxLength={LIMITS.SHORT_MAX}
                value={form.number}
                onBlur={() => markTouched('number')}
                onChange={(e) => setForm((f) => ({ ...f, number: e.target.value }))}
                placeholder="e.g. G-12"
                className={inputCls('number')}
              />
              {showErr('number') && <p key={`num-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('number')}</p>}
            </div>
            <div className="space-y-1">
              <label htmlFor="shop-floor" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Floor *
              </label>
              <input
                id="shop-floor"
                list="shop-floor-suggestions"
                type="text"
                required
                maxLength={LIMITS.SHORT_MAX}
                value={form.floor}
                onBlur={() => markTouched('floor')}
                onChange={(e) => setForm((f) => ({ ...f, floor: e.target.value }))}
                placeholder="e.g. Ground Floor"
                className={inputCls('floor')}
              />
              <datalist id="shop-floor-suggestions">
                <option value="Ground Floor" />
                <option value="First Floor" />
                <option value="Second Floor" />
                <option value="Third Floor" />
                <option value="Basement" />
              </datalist>
              {showErr('floor') && <p key={`flr-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('floor')}</p>}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="shop-muni" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Municipal Number *
              </label>
              <input
                id="shop-muni"
                type="text"
                required
                maxLength={LIMITS.MUNICIPAL_MAX}
                value={form.municipalNo}
                onBlur={() => markTouched('municipalNo')}
                onChange={(e) => setForm((f) => ({ ...f, municipalNo: e.target.value }))}
                placeholder="e.g. 5-2-288"
                className={inputCls('municipalNo')}
              />
              {showErr('municipalNo') && <p key={`mun-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('municipalNo')}</p>}
            </div>
            <div className="space-y-1">
              <label htmlFor="shop-area" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Built-up Area (sq.ft.) *
              </label>
              <NumericInput
                id="shop-area"
                required
                maxValue={1000000}
                value={form.areaSqft}
                onBlur={() => markTouched('areaSqft')}
                onValueChange={(val) => setForm((f) => ({ ...f, areaSqft: val }))}
                placeholder="e.g. 150"
                className={inputCls('areaSqft', 'font-mono-num')}
              />
              {showErr('areaSqft') && <p key={`area-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('areaSqft')}</p>}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
              <label htmlFor="shop-locality" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Locality *
              </label>
              <span className="text-[10px] text-slate-400">Allowed: , . - / # ( ) &amp; &apos; : ;</span>
            </div>
            <input
              id="shop-locality"
              type="text"
              required
              maxLength={LIMITS.LOCALITY_MAX}
              value={form.locality}
              onBlur={() => markTouched('locality')}
              onChange={(e) => setForm((f) => ({ ...f, locality: e.target.value }))}
              placeholder="e.g. Hyderbasti"
              className={inputCls('locality')}
            />
            {showErr('locality') && <p key={`loc-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('locality')}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="shop-rent" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Default Monthly Rent (₹) *
              </label>
              <NumericInput
                id="shop-rent"
                required
                value={form.defaultRent}
                onBlur={() => markTouched('defaultRent')}
                onValueChange={(val) => setForm((f) => ({ ...f, defaultRent: val }))}
                placeholder="e.g. 3000"
                className={inputCls('defaultRent', 'font-mono-num')}
              />
              {showErr('defaultRent') && <p key={`rent-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('defaultRent')}</p>}
            </div>
            <div className="space-y-1">
              <label htmlFor="shop-dep" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Default Security Deposit (₹) *
              </label>
              <NumericInput
                id="shop-dep"
                required
                value={form.defaultDeposit}
                onBlur={() => markTouched('defaultDeposit')}
                onValueChange={(val) => setForm((f) => ({ ...f, defaultDeposit: val }))}
                placeholder="e.g. 50000"
                className={inputCls('defaultDeposit', 'font-mono-num')}
              />
              {showErr('defaultDeposit') && <p key={`dep-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr('defaultDeposit')}</p>}
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Boundaries (for Lease Schedule) *
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  ['n', 'North *'],
                  ['s', 'South *'],
                  ['e', 'East *'],
                  ['w', 'West *'],
                ] as const
              ).map(([dir, ph]) => (
                <div key={dir} className="space-y-1">
                  <input
                    type="text"
                    required
                    aria-label={`${ph.replace(' *', '')} boundary`}
                    placeholder={ph}
                    value={form.boundaries[dir]}
                    onBlur={() => markTouched(dir)}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        boundaries: { ...f.boundaries, [dir]: e.target.value },
                      }))
                    }
                    className={inputCls(dir)}
                  />
                  {showErr(dir) && <p key={`${dir}-${submitCount}`} className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showErr(dir)}</p>}
                </div>
              ))}
            </div>
          </div>

          {error && (
            <p key={`shop-err-${submitCount}`} className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl p-2.5 animate-shake">
              {error}
            </p>
          )}
      </form>
    </ModalShell>
  );
};
