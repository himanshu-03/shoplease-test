import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Circle,
  Cuboid,
  IndianRupee,
  SlidersHorizontal,
  Sparkles,
  Store,
} from 'lucide-react';
import {
  DeedLedgerArt,
  KeysEmptyArt,
  PremiseCharacterArt,
  TemplateBoardArt,
  TenantHandshakeArt,
} from '../components/Illustrations';
import { ModalShell } from '../components/ModalShell';
import { NumericInput } from '../components/NumericInput';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useI18n } from '../contexts/I18nContext';
import type { BuildingDefaults, NavTab } from '../types';
import {
  computeShopStatus,
  currentMonthISO,
  formatINR,
} from '../utils/indianFormat';
import {
  getBuildingDefaultsErrors,
  getMissingBuildingFields,
} from '../utils/validation';

interface HomeScreenProps {
  onNewAgreement: (preselectedShopId?: string) => void;
  onOpenShop: (shopId: string) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenLedger?: () => void;
  onOpenTemplates?: () => void;
  onOpenSettingsSection: (section: 'owner' | 'buildings' | 'defaults' | 'templates') => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onNewAgreement,
  onOpenShop,
  onNavigate,
  onOpenLedger,
  onOpenTemplates,
  onOpenSettingsSection,
}) => {
  const { isAdmin } = useAuth();
  const { loading, building, shops, tenants, agreements, payments, saveBuilding } = useData();
  const { t } = useI18n();

  const [showDefaultsSheet, setShowDefaultsSheet] = useState(false);
  const [defaultsDraft, setDefaultsDraft] = useState<BuildingDefaults>(
    building?.defaults ?? {
      dueDay: 0,
      noticeDays: 0,
      escalationPct: 0,
      escalationYears: 0,
      gst: false,
      executionPlace: '',
    }
  );
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [defaultsMsg, setDefaultsMsg] = useState('');
  const [defaultsError, setDefaultsError] = useState('');
  const [defaultsTouched, setDefaultsTouched] = useState(false);

  const defaultsFieldErrs = getBuildingDefaultsErrors(
    building
      ? {
          name: building.name,
          address: building.address,
          floors: building.floors,
          ownerProfile: building.ownerProfile,
          defaults: defaultsDraft,
        }
      : null
  );

  useEffect(() => {
    if (building?.defaults) {
      setDefaultsDraft({ ...building.defaults });
    }
  }, [building]);

  const thisMonth = currentMonthISO();

  let occupiedCount = 0;
  let vacantCount = 0;
  let expiringCount = 0;

  const shopSummaries = shops.map((shop) => {
    const { status, currentAgreement } = computeShopStatus(shop.id, agreements);
    if (status === 'occupied') occupiedCount++;
    else if (status === 'expiring') {
      occupiedCount++;
      expiringCount++;
    } else {
      vacantCount++;
    }
    const tenant = currentAgreement
      ? tenants.find((t) => t.id === currentAgreement.tenantId)
      : null;
    return { shop, status, currentAgreement, tenant };
  });

  const activeAgreements = agreements.filter((a) => a.status === 'active');
  let expectedThisMonth = 0;
  let receivedThisMonth = 0;

  for (const agr of activeAgreements) {
    expectedThisMonth += agr.rent + (agr.addons.furniture ? agr.hireRent : 0);
    receivedThisMonth += payments
      .filter((p) => p.agreementId === agr.id && p.month === thisMonth)
      .reduce((sum, p) => sum + p.received, 0);
  }

  const outstandingThisMonth = Math.max(0, expectedThisMonth - receivedThisMonth);
  const collectionPct =
    expectedThisMonth > 0
      ? Math.min(100, Math.round((receivedThisMonth / expectedThisMonth) * 100))
      : 100;

  const handleSaveDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!building || !isAdmin) return;
    setDefaultsTouched(true);
    const firstErr = Object.values(defaultsFieldErrs)[0];
    if (firstErr) {
      setDefaultsError(firstErr);
      return;
    }
    setSavingDefaults(true);
    setDefaultsError('');
    try {
      await saveBuilding({
        name: building.name,
        address: building.address,
        floors: building.floors,
        ownerProfile: building.ownerProfile,
        defaults: defaultsDraft,
      });
      setDefaultsMsg('Agreement defaults updated.');
      setShowDefaultsSheet(false);
      setTimeout(() => setDefaultsMsg(''), 3500);
    } catch (err) {
      setDefaultsError((err as Error).message || 'Could not save defaults.');
    } finally {
      setSavingDefaults(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-44 rounded-3xl bg-indigo-100/70 dark:bg-slate-800" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-white/80 dark:bg-slate-800" />
          ))}
        </div>
      </div>
    );
  }

  const defs = building?.defaults ?? defaultsDraft;

  const ownerAndBuildingReady = getMissingBuildingFields(building).length === 0;
  const setupSteps = [
    {
      id: 'owner',
      label: t('setupStepOwner'),
      done: ownerAndBuildingReady,
      action: () => onOpenSettingsSection('owner'),
    },
    {
      id: 'shop',
      label: t('setupStepShop'),
      done: shops.length > 0,
      action: () => onNavigate('premise'),
    },
    {
      id: 'tenant',
      label: t('setupStepTenant'),
      done: tenants.length > 0,
      action: () => onNavigate('tenants'),
    },
    {
      id: 'agreement',
      label: t('setupStepAgreement'),
      done: agreements.length > 0,
      action: () => onNewAgreement(),
    },
  ];
  const setupDoneCount = setupSteps.filter((s) => s.done).length;
  const showSetupChecklist = setupDoneCount < setupSteps.length;

  return (
    <div className="space-y-6">
      {/* Architectural Royal Indigo & Coral Hero Card */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-indigo-700 to-rose-600 text-white p-5 sm:p-7 shadow-lg">
        <div
          aria-hidden="true"
          className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-rose-400/20 blur-2xl pointer-events-none animate-float-slow"
        />
        <div
          aria-hidden="true"
          className="absolute -left-10 -bottom-14 w-52 h-52 rounded-full bg-indigo-400/20 blur-2xl pointer-events-none animate-float-slow"
          style={{ animationDelay: '2.5s' }}
        />

        <div className="relative space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 text-xs font-medium text-indigo-200">
                <Building2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {building?.floors || 1} Floor{(building?.floors || 1) === 1 ? '' : 's'} ·{' '}
                  {shops.length} Shop{shops.length === 1 ? '' : 's'}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight truncate">
                {building?.name || 'Commercial Complex'}
              </h1>
              <p className="text-xs sm:text-sm text-indigo-100/90 line-clamp-1">
                {building?.address || 'Set building address'}
                {building?.ownerProfile.name ? ` · Owner: ${building.ownerProfile.name}` : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('premise')}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white transition-colors whitespace-nowrap btn-press"
              >
                <Cuboid className="w-4 h-4" />
                {t('view3dPremise')}
              </button>
              <button
                type="button"
                onClick={() => onNewAgreement()}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-white text-indigo-900 hover:bg-indigo-50 px-3.5 py-2 text-xs sm:text-sm font-bold shadow-sm transition-colors whitespace-nowrap btn-press"
              >
                <Sparkles className="w-4 h-4 text-rose-500" />
                {t('newDeed')}
              </button>
            </div>
          </div>

          {/* Rent Collection Progress Bar */}
          <div className="rounded-2xl bg-black/20 border border-white/15 p-3.5 sm:p-4 space-y-2">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-indigo-100 font-medium">
                {thisMonth} {t('rentCollection')} ({collectionPct}%)
              </span>
              <span className="font-mono-num font-semibold text-white">
                {formatINR(receivedThisMonth)} / {formatINR(expectedThisMonth)}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-300 via-teal-200 to-white transition-all duration-500"
                style={{ width: `${collectionPct}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {defaultsMsg && (
        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/50 px-4 py-3 text-xs font-medium text-indigo-800 dark:text-indigo-200 animate-banner-in">
          {defaultsMsg}
        </div>
      )}

      {/* 2x2 Key Metrics */}
      <section aria-label="Key metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => onNavigate('premise')}
          style={{ '--stagger': 0 } as React.CSSProperties}
          className="text-left rounded-2xl border border-emerald-100 dark:border-slate-800 bg-gradient-to-br from-emerald-50/85 via-white to-indigo-50/40 dark:from-emerald-950/30 dark:via-slate-900 dark:to-slate-900 p-4 hover:border-emerald-400 dark:hover:border-emerald-700 shadow-sm animate-card-in card-interactive"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
            <span>{t('occupied')}</span>
            <span className="w-7 h-7 rounded-lg bg-emerald-100/80 dark:bg-emerald-950/60 flex items-center justify-center">
              <Store className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </span>
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono-num text-slate-900 dark:text-slate-100">
            {occupiedCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {t('ofShops', { count: shops.length })}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('premise')}
          style={{ '--stagger': 1 } as React.CSSProperties}
          className="text-left rounded-2xl border border-rose-100 dark:border-slate-800 bg-gradient-to-br from-rose-50/90 via-white to-rose-50/40 dark:from-rose-950/30 dark:via-slate-900 dark:to-slate-900 p-4 hover:border-rose-400 dark:hover:border-rose-700 shadow-sm animate-card-in card-interactive"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
            <span>{t('vacant')}</span>
            <span className="w-7 h-7 rounded-lg bg-rose-100/80 dark:bg-rose-950/60 flex items-center justify-center">
              <Store className="w-4 h-4 text-rose-500" />
            </span>
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono-num text-slate-900 dark:text-slate-100">
            {vacantCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t('readyForLease')}</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('agreements')}
          style={{ '--stagger': 2 } as React.CSSProperties}
          className="text-left rounded-2xl border border-amber-100 dark:border-slate-800 bg-gradient-to-br from-amber-50/80 via-white to-rose-50/40 dark:from-amber-950/30 dark:via-slate-900 dark:to-slate-900 p-4 hover:border-amber-400 dark:hover:border-amber-700 shadow-sm animate-card-in card-interactive"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
            <span>{t('expiringSoon')}</span>
            <span className="w-7 h-7 rounded-lg bg-amber-100/80 dark:bg-amber-950/60 flex items-center justify-center">
              <CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </span>
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono-num text-amber-700 dark:text-amber-300">
            {expiringCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t('tabAgreements')}</p>
        </button>

        <button
          type="button"
          onClick={() => (onOpenLedger ? onOpenLedger() : onNavigate('agreements'))}
          style={{ '--stagger': 3 } as React.CSSProperties}
          className="text-left rounded-2xl border border-indigo-100 dark:border-slate-800 bg-gradient-to-br from-indigo-50/90 via-white to-indigo-50/40 dark:from-indigo-950/40 dark:via-slate-900 dark:to-slate-900 p-4 hover:border-indigo-400 dark:hover:border-indigo-700 shadow-sm animate-card-in card-interactive"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
            <span>{t('pendingThisMonth')}</span>
            <span className="w-7 h-7 rounded-lg bg-indigo-100/80 dark:bg-indigo-950/60 flex items-center justify-center">
              <IndianRupee className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            </span>
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-bold font-mono-num text-slate-900 dark:text-slate-100 truncate">
            {formatINR(outstandingThisMonth)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            {activeAgreements.length} active
          </p>
        </button>
      </section>

      {/* 4 Illustrated Quick-Jump Hub Cards (Human Character Editorial Illustrations) */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
            {t('quickJumpTitle')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t('quickJumpSub')}
          </p>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() => onNavigate('premise')}
            className="group relative overflow-hidden text-left rounded-2xl border border-indigo-100 dark:border-slate-800 bg-gradient-to-br from-indigo-50/90 via-white to-indigo-50/40 dark:from-indigo-950/40 dark:via-slate-900 dark:to-slate-900 p-4 hover:border-indigo-400 shadow-sm card-interactive flex flex-col justify-between min-h-[136px]"
          >
            <div className="flex justify-end -mt-1 -mr-1">
              <PremiseCharacterArt className="w-16 h-14 transition-transform duration-300 group-hover:scale-105" />
            </div>
            <div className="space-y-0.5 pt-1">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-1">
                <span className="truncate">{t('hubPremiseTitle')}</span>
                <ArrowRight className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                {t('hubPremiseSub')}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('tenants')}
            className="group relative overflow-hidden text-left rounded-2xl border border-rose-100 dark:border-slate-800 bg-gradient-to-br from-rose-50/90 via-white to-rose-50/40 dark:from-rose-950/30 dark:via-slate-900 dark:to-slate-900 p-4 hover:border-rose-400 shadow-sm card-interactive flex flex-col justify-between min-h-[136px]"
          >
            <div className="flex justify-end -mt-1 -mr-1">
              <TenantHandshakeArt className="w-16 h-14 transition-transform duration-300 group-hover:scale-105" />
            </div>
            <div className="space-y-0.5 pt-1">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-1">
                <span className="truncate">{t('hubTenantsTitle')}</span>
                <ArrowRight className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                {t('hubTenantsSub')}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => (onOpenLedger ? onOpenLedger() : onNavigate('agreements'))}
            className="group relative overflow-hidden text-left rounded-2xl border border-emerald-100 dark:border-slate-800 bg-gradient-to-br from-emerald-50/80 via-white to-indigo-50/40 dark:from-emerald-950/30 dark:via-slate-900 dark:to-slate-900 p-4 hover:border-emerald-400 shadow-sm card-interactive flex flex-col justify-between min-h-[136px]"
          >
            <div className="flex justify-end -mt-1 -mr-1">
              <DeedLedgerArt className="w-16 h-14 transition-transform duration-300 group-hover:scale-105" />
            </div>
            <div className="space-y-0.5 pt-1">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-1">
                <span className="truncate">{t('hubAgreementsTitle')}</span>
                <ArrowRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                {t('hubAgreementsSub')}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => (onOpenTemplates ? onOpenTemplates() : onOpenSettingsSection('templates'))}
            className="group relative overflow-hidden text-left rounded-2xl border border-indigo-100 dark:border-slate-800 bg-gradient-to-br from-amber-50/70 via-white to-rose-50/40 dark:from-slate-800/70 dark:via-slate-900 dark:to-slate-900 p-4 hover:border-indigo-400 shadow-sm card-interactive flex flex-col justify-between min-h-[136px]"
          >
            <div className="flex justify-end -mt-1 -mr-1">
              <TemplateBoardArt className="w-16 h-14 transition-transform duration-300 group-hover:scale-105" />
            </div>
            <div className="space-y-0.5 pt-1">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-1">
                <span className="truncate">{t('hubTemplatesTitle')}</span>
                <ArrowRight className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                {t('hubTemplatesSub')}
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Guided Complex Setup Checklist (Shown when onboarding steps remain) */}
      {showSetupChecklist && (
        <section className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-4 sm:p-5 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="shrink-0 hidden sm:block">
              <KeysEmptyArt className="w-36 h-24" />
            </div>
            <div className="flex-1 space-y-3 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                    {t('setupChecklistTitle')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('setupChecklistSub', { done: setupDoneCount })}
                  </p>
                </div>
                <span className="font-mono-num text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  {setupDoneCount}/4
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {setupSteps.map((step) => (
                  <button
                    key={step.id}
                    type="button"
                    onClick={step.action}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 text-xs font-medium transition-colors ${
                      step.done
                        ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      {step.done ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span className="truncate">{step.label}</span>
                    </span>
                    {!step.done && <ArrowRight className="w-3.5 h-3.5 text-indigo-500 shrink-0" />}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Flexible Agreement Defaults Card (Directly Adjustable on Home) */}
      <section className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {t('agreementDefaults')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Auto-fills new deeds; customize anytime per agreement
              </p>
            </div>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setDefaultsTouched(false);
                setDefaultsError('');
                setShowDefaultsSheet(true);
              }}
              className="min-h-[40px] rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/80 whitespace-nowrap btn-press"
            >
              {t('adjust')}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800">
            <p className="text-slate-500">{t('dueDay')}</p>
            <p className="font-mono-num font-bold mt-0.5 text-slate-900 dark:text-slate-100">
              {defs.dueDay}th / mo
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800">
            <p className="text-slate-500">{t('notice')}</p>
            <p className="font-mono-num font-bold mt-0.5 text-slate-900 dark:text-slate-100">
              {defs.noticeDays} d
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800">
            <p className="text-slate-500">{t('escalation')}</p>
            <p className="font-mono-num font-bold mt-0.5 text-slate-900 dark:text-slate-100">
              {defs.escalationPct}% / {defs.escalationYears} yr
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800">
            <p className="text-slate-500">{t('execution')}</p>
            <p className="font-semibold mt-0.5 truncate text-slate-900 dark:text-slate-100">
              {defs.executionPlace || '—'}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800">
            <p className="text-slate-500">{t('gstLabel')}</p>
            <p className="font-semibold mt-0.5 text-slate-900 dark:text-slate-100">
              {defs.gst ? t('yes') : t('no')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenSettingsSection('owner')}
            className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800 text-left hover:border-indigo-300 transition-colors"
          >
            <p className="text-slate-500">{t('roleOwner')}</p>
            <p className="font-semibold mt-0.5 truncate text-indigo-600 dark:text-indigo-400">
              {building?.ownerProfile.name ? 'View / Edit →' : 'Complete →'}
            </p>
          </button>
        </div>
      </section>

      {/* Shop Snapshot Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
            {t('premiseSnapshot')}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('premise')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline py-1"
          >
            {t('view3dPremise')}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {shops.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-indigo-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900 p-8 text-center space-y-3">
            <KeysEmptyArt className="w-44 h-32 mx-auto" />
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {t('noShopsTitle')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {t('noShopsDesc')}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('premise')}
                className="min-h-[44px] rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                {t('addShop')}
              </button>
              <button
                type="button"
                onClick={() => onOpenSettingsSection('buildings')}
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {t('switchBuilding')}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {shopSummaries.slice(0, 8).map(({ shop, status, currentAgreement, tenant }, idx) => {
              const dotColor =
                status === 'occupied'
                  ? 'bg-emerald-500'
                  : status === 'expiring'
                  ? 'bg-amber-500'
                  : 'bg-rose-500';
              const statusText =
                status === 'occupied' ? t('occupied') : status === 'expiring' ? 'Expiring' : t('vacant');

              return (
                <button
                  key={shop.id}
                  type="button"
                  onClick={() => onOpenShop(shop.id)}
                  style={{ '--stagger': idx } as React.CSSProperties}
                  className="text-left rounded-2xl border border-indigo-100/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-3.5 sm:p-4 space-y-2.5 hover:border-indigo-400 dark:hover:border-indigo-600 shadow-sm min-h-[108px] flex flex-col justify-between animate-card-in card-interactive"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm sm:text-base font-bold font-mono-num text-slate-900 dark:text-slate-100 truncate">
                        Shop {shop.number}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{shop.floor}</p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                      <span className={`w-2 h-2 rounded-full ${dotColor}`} />
                      {statusText}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    {currentAgreement && tenant ? (
                      <>
                        <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                          {tenant.name}
                        </p>
                        <p className="text-xs font-mono-num text-indigo-600 dark:text-indigo-400 font-semibold">
                          {formatINR(
                            currentAgreement.rent +
                              (currentAgreement.addons.furniture ? currentAgreement.hireRent : 0)
                          )}
                          /mo
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-rose-600 dark:text-rose-400 font-mono-num font-medium">
                        Ask {formatINR(shop.defaultRent)}/mo
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Inline Adjust Agreement Defaults Sheet */}
      {showDefaultsSheet && (
        <ModalShell
          onClose={() => {
            setSavingDefaults(false);
            setDefaultsError('');
            setShowDefaultsSheet(false);
          }}
          title="Adjust Agreement Defaults"
          subtitle={`Applies to new agreements in ${building?.name} (existing leases stay unchanged)`}
          closeAriaLabel="Close defaults editor"
          maxWidthClass="sm:max-w-lg"
          footer={
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSavingDefaults(false);
                  setDefaultsError('');
                  setShowDefaultsSheet(false);
                }}
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium btn-press"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="home-defaults-form"
                disabled={savingDefaults}
                className="min-h-[44px] rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 btn-press"
              >
                {savingDefaults ? 'Saving…' : 'Save Defaults'}
              </button>
            </div>
          }
        >
          <form id="home-defaults-form" onSubmit={handleSaveDefaults} noValidate className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Rent Due Day (1–28) *
                  </label>
                  <NumericInput
                    required
                    maxValue={28}
                    value={defaultsDraft.dueDay}
                    onValueChange={(val) =>
                      setDefaultsDraft((d) => ({ ...d, dueDay: val }))
                    }
                    placeholder="e.g. 5"
                    className={`w-full min-h-[44px] rounded-xl border bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num ${
                      defaultsTouched && defaultsFieldErrs.dueDay
                        ? 'border-rose-400 dark:border-rose-700'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  />
                  {defaultsTouched && defaultsFieldErrs.dueDay && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">
                      {defaultsFieldErrs.dueDay}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Notice Period (Days) *
                  </label>
                  <NumericInput
                    required
                    maxValue={365}
                    emptyWhenZero={false}
                    value={defaultsDraft.noticeDays}
                    onValueChange={(val) =>
                      setDefaultsDraft((d) => ({ ...d, noticeDays: val }))
                    }
                    placeholder="e.g. 60"
                    className={`w-full min-h-[44px] rounded-xl border bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num ${
                      defaultsTouched && defaultsFieldErrs.noticeDays
                        ? 'border-rose-400 dark:border-rose-700'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  />
                  {defaultsTouched && defaultsFieldErrs.noticeDays && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">
                      {defaultsFieldErrs.noticeDays}
                    </p>
                  )}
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
                    value={defaultsDraft.escalationPct}
                    onValueChange={(val) =>
                      setDefaultsDraft((d) => ({ ...d, escalationPct: val }))
                    }
                    placeholder="e.g. 15"
                    className={`w-full min-h-[44px] rounded-xl border bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num ${
                      defaultsTouched && defaultsFieldErrs.escalationPct
                        ? 'border-rose-400 dark:border-rose-700'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  />
                  {defaultsTouched && defaultsFieldErrs.escalationPct && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">
                      {defaultsFieldErrs.escalationPct}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Escalation Cycle (Yrs) *
                  </label>
                  <NumericInput
                    required
                    maxValue={10}
                    value={defaultsDraft.escalationYears}
                    onValueChange={(val) =>
                      setDefaultsDraft((d) => ({ ...d, escalationYears: val }))
                    }
                    placeholder="e.g. 2"
                    className={`w-full min-h-[44px] rounded-xl border bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num ${
                      defaultsTouched && defaultsFieldErrs.escalationYears
                        ? 'border-rose-400 dark:border-rose-700'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  />
                  {defaultsTouched && defaultsFieldErrs.escalationYears && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">
                      {defaultsFieldErrs.escalationYears}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Execution City *
                </label>
                <input
                  type="text"
                  required
                  value={defaultsDraft.executionPlace}
                  onChange={(e) =>
                    setDefaultsDraft((d) => ({ ...d, executionPlace: e.target.value }))
                  }
                  placeholder="e.g. Secunderabad"
                  className={`w-full min-h-[44px] rounded-xl border bg-white dark:bg-slate-950 px-3 py-2 text-sm ${
                    defaultsTouched && defaultsFieldErrs.executionPlace
                      ? 'border-rose-400 dark:border-rose-700'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                />
                {defaultsTouched && defaultsFieldErrs.executionPlace && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">
                    {defaultsFieldErrs.executionPlace}
                  </p>
                )}
              </div>

              <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold">Include GST Clause by Default</p>
                  <p className="text-xs text-slate-500">Can still be toggled off per deed</p>
                </div>
                <input
                  type="checkbox"
                  checked={defaultsDraft.gst}
                  onChange={(e) =>
                    setDefaultsDraft((d) => ({ ...d, gst: e.target.checked }))
                  }
                  className="h-5 w-5 rounded accent-indigo-600"
                />
              </label>

              {defaultsError && (
                <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl p-2.5 animate-shake">
                  {defaultsError}
                </p>
              )}
          </form>
        </ModalShell>
      )}
    </div>
  );
};
