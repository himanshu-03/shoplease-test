import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Building2,
  Check,
  ChevronRight,
  Clock,
  Database,
  Download,
  FileText,
  Globe,
  History,
  Lock,
  LogOut,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Shield,
  SlidersHorizontal,
  Trash2,
  Upload,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { LanguageSegmentedSwitch, useI18n } from '../contexts/I18nContext';
import { useTheme, type ThemeMode } from '../contexts/ThemeContext';
import { BellReminderArt } from '../components/Illustrations';
import { ModalShell } from '../components/ModalShell';
import { NumericInput } from '../components/NumericInput';
import { PrivacyPolicyModal } from '../components/PrivacyPolicyModal';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { TemplatesStudio } from '../components/TemplatesStudio';
import type { SettingsSectionTarget } from '../components/Layout';
import {
  loadWhatsappSettings,
  saveWhatsappSettings,
  type WhatsappReminderSettings,
} from '../utils/ledgerAndCsv';
import {
  isNativeNotificationsPlatform,
  loadReminderSettings,
  requestReminderPermission,
  saveReminderSettings,
  type ReminderSettings,
} from '../utils/notifications';
import { DEFAULT_BUILDING_ID, type AuditEvent, type Building, type MemberRole } from '../types';
import { todayISO } from '../utils/indianFormat';
import { APP_BUILD_CODE, APP_VERSION, saveTextFileToDevice } from '../utils/nativeExport';
import {
  formatAadhaarInput,
  formatMobileInput,
  formatPanInput,
  getBuildingDefaultsErrors,
  getBuildingInfoErrors,
  getMissingBuildingDefaultsFields,
  getMissingBuildingInfoFields,
  getMissingOwnerProfileFields,
  getOwnerProfileErrors,
  validateAddress,
  validateLegalName,
  validatePersonName,
  validatePin,
} from '../utils/validation';

interface SettingsScreenProps {
  activeSection?: SettingsSectionTarget;
  onChangeSection?: (section: SettingsSectionTarget) => void;
  openCreateTemplateSignal?: number;
  onConsumeCreateTemplateSignal?: () => void;
  openCreateBuildingSignal?: number;
  onOpenTemplatesInAgreements?: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  activeSection = 'menu',
  onChangeSection,
  openCreateTemplateSignal = 0,
  onConsumeCreateTemplateSignal,
  openCreateBuildingSignal = 0,
}) => {
  const {
    user,
    isAdmin,
    isSuperAdmin,
    hasPin,
    autoLockMinutes,
    setAutoLockMinutes,
    lockAppNow,
    refreshSession,
    setAppPin,
    logout,
    member,
  } = useAuth();
  const {
    buildings,
    activeBuildingId,
    building,
    shops,
    tenants,
    agreements,
    members,
    requests,
    buildingMembersMap,
    auditEvents,
    auditLoading,
    switchBuilding,
    fetchBuildingAuditEvents,
    createBuilding,
    saveBuilding,
    deleteBuilding,
    rejectRequest,
    setUserBuildingAssignments,
    updateMemberRole,
    removeMember,
    deleteUserRecord,
    exportBackupJson,
    restoreBackupJson,
    resetAllBuildingData,
  } = useData();
  const { theme, setTheme, largeText, setLargeText } = useTheme();
  const { t } = useI18n();

  const [localSection, setLocalSection] = useState<SettingsSectionTarget>(activeSection);
  const section = onChangeSection ? activeSection : localSection;
  const setSection = (next: SettingsSectionTarget) => {
    setError('');
    if (onChangeSection) onChangeSection(next);
    else setLocalSection(next);
  };

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});
  const [submittedScope, setSubmittedScope] = useState<'buildings' | 'owner' | 'defaults' | null>(null);

  useEffect(() => {
    setError('');
    setTouchedFields({});
    setSubmittedScope(null);
  }, [section]);

  const markTouched = (key: string) =>
    setTouchedFields((prev) => (prev[key] ? prev : { ...prev, [key]: true }));

  // Activity Log State
  const [logBuildingId, setLogBuildingId] = useState<string>(activeBuildingId || '');
  const [customLogEvents, setCustomLogEvents] = useState<AuditEvent[] | null>(null);
  const [customLogLoading, setCustomLogLoading] = useState(false);
  const [logSearch, setLogSearch] = useState('');
  const [logTargetFilter, setLogTargetFilter] = useState<string>('all');
  const [logActionFilter, setLogActionFilter] = useState<string>('all');
  const [logActorFilter, setLogActorFilter] = useState<string>('all');
  const [logPeriodFilter, setLogPeriodFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');

  useEffect(() => {
    if (activeBuildingId && section !== 'activity') {
      setLogBuildingId(activeBuildingId);
      setCustomLogEvents(null);
    }
  }, [activeBuildingId, section]);

  const loadCustomLog = async (targetBId: string) => {
    if (!targetBId || targetBId === activeBuildingId) {
      setCustomLogEvents(null);
      return;
    }
    setCustomLogLoading(true);
    try {
      const list = await fetchBuildingAuditEvents(targetBId);
      setCustomLogEvents(list);
    } catch (err) {
      setError((err as Error).message || 'Could not load building activity log.');
    } finally {
      setCustomLogLoading(false);
    }
  };

  // Building & Owner Form
  const [bForm, setBForm] = useState<
    Pick<Building, 'name' | 'address' | 'floors' | 'ownerProfile' | 'defaults'>
  >({
    name: building?.name || '',
    address: building?.address || '',
    floors: building?.floors || 0,
    ownerProfile: building?.ownerProfile || {
      name: '',
      fatherName: '',
      age: 0,
      occupation: '',
      aadhaarMasked: '',
      panMasked: '',
      address: '',
      phone: '',
    },
    defaults: building?.defaults || {
      dueDay: 0,
      noticeDays: 0,
      escalationPct: 0,
      escalationYears: 0,
      gst: false,
      executionPlace: '',
    },
  });

  useEffect(() => {
    if (building) {
      setBForm({
        name: building.name,
        address: building.address,
        floors: building.floors,
        ownerProfile: { ...building.ownerProfile },
        defaults: { ...building.defaults },
      });
    }
  }, [building]);

  // Create New Building Modal
  const [showNewBuilding, setShowNewBuilding] = useState(false);
  const [newBldName, setNewBldName] = useState('');
  const [newBldAddr, setNewBldAddr] = useState('');
  const [newBldFloors, setNewBldFloors] = useState(0);
  const [newBldCity, setNewBldCity] = useState(building?.defaults.executionPlace || '');
  const [copyOwner, setCopyOwner] = useState(true);
  const [creatingBuilding, setCreatingBuilding] = useState(false);

  useEffect(() => {
    if (openCreateBuildingSignal > 0 && isSuperAdmin) {
      setShowNewBuilding(true);
    }
  }, [openCreateBuildingSignal, isSuperAdmin]);

  // PIN, Session & Reset State
  const [newPin, setNewPin] = useState('');
  const [refreshingSession, setRefreshingSession] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [buildingToDelete, setBuildingToDelete] = useState<Building | null>(null);
  const [deletingBuilding, setDeletingBuilding] = useState(false);

  // Offline Phone Reminders & WhatsApp Message Preferences
  const [remSettings, setRemSettings] = useState<ReminderSettings>(() => loadReminderSettings());
  const [remFeedback, setRemFeedback] = useState<'denied' | ''>('');
  const [waSettings, setWaSettings] = useState<WhatsappReminderSettings>(() => loadWhatsappSettings());

  const updateReminders = async (patch: Partial<ReminderSettings>) => {
    const next = { ...remSettings, ...patch };
    if (patch.enabled === true) {
      const perm = await requestReminderPermission();
      if (perm === 'denied' && isNativeNotificationsPlatform()) {
        setRemFeedback('denied');
        return;
      }
    }
    setRemFeedback('');
    setRemSettings(next);
    saveReminderSettings(next);
    window.dispatchEvent(new Event('shoplease-sync-reminders'));
  };

  const updateWaSettings = (patch: Partial<WhatsappReminderSettings>) => {
    const next = { ...waSettings, ...patch };
    setWaSettings(next);
    saveWhatsappSettings(next);
  };

  // Super Admin Property Assignment & Delete Modal State
  const [assignModalUser, setAssignModalUser] = useState<{
    uid: string;
    email: string;
    displayName: string;
    wasPending: boolean;
  } | null>(null);
  const [assignDraft, setAssignDraft] = useState<Record<string, MemberRole>>({});
  const [savingAssign, setSavingAssign] = useState(false);
  const [savingSection, setSavingSection] = useState<'buildings' | 'owner' | 'defaults' | null>(null);
  const [confirmDeleteUserUid, setConfirmDeleteUserUid] = useState<string | null>(null);
  const [deletingUserUid, setDeletingUserUid] = useState<string | null>(null);

  const flash = (msg: string) => {
    setError('');
    setNotice(msg);
    setTimeout(() => setNotice(''), 4000);
  };

  const bldErrors = getBuildingInfoErrors(bForm);
  const ownerErrors = getOwnerProfileErrors(bForm);
  const defErrors = getBuildingDefaultsErrors(bForm);

  const showBldErr = (key: string) =>
    submittedScope === 'buildings' || touchedFields[`bld_${key}`] ? bldErrors[key] || '' : '';
  const showOwnerErr = (key: string) =>
    submittedScope === 'owner' || touchedFields[`own_${key}`] ? ownerErrors[key] || '' : '';
  const showDefErr = (key: string) =>
    submittedScope === 'defaults' || touchedFields[`def_${key}`] ? defErrors[key] || '' : '';

  const fieldCls = (err: string, extra = '') =>
    `w-full min-h-[44px] rounded-xl border bg-white dark:bg-slate-950 px-3 py-2 text-sm disabled:opacity-60 transition-colors ${
      err
        ? 'border-rose-400 dark:border-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500'
        : 'border-slate-200 dark:border-slate-700'
    } ${extra}`;

  const handleSaveSection = async (
    e: React.FormEvent,
    scope: 'buildings' | 'owner' | 'defaults'
  ) => {
    e.preventDefault();
    setSubmittedScope(scope);
    const missing =
      scope === 'buildings'
        ? getMissingBuildingInfoFields(bForm)
        : scope === 'owner'
        ? getMissingOwnerProfileFields(bForm)
        : getMissingBuildingDefaultsFields(bForm);

    if (missing.length > 0) {
      setError(`Please fix compulsory fields before saving: ${missing.join(', ')}.`);
      return;
    }

    setSavingSection(scope);
    setError('');
    try {
      await saveBuilding(bForm);
      setSubmittedScope(null);
      setTouchedFields({});
      flash(
        scope === 'buildings'
          ? 'Saved building details.'
          : scope === 'owner'
          ? 'Saved owner (lessor) profile.'
          : 'Saved agreement defaults.'
      );
    } catch (err) {
      setError((err as Error).message || 'Could not save settings.');
    } finally {
      setSavingSection(null);
    }
  };

  const handleCreateBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameErr = validateLegalName(newBldName, 'Building Name');
    const addrErr = validateAddress(newBldAddr, 'Building Address', 5);
    const cityErr = validatePersonName(newBldCity, 'Execution City');
    const floorsErr =
      !Number.isFinite(newBldFloors) || newBldFloors < 1 || newBldFloors > 100
        ? 'Floors must be between 1 and 100.'
        : '';
    const firstErr = nameErr || addrErr || floorsErr || cityErr;
    if (firstErr) {
      setError(firstErr);
      return;
    }
    setCreatingBuilding(true);
    setError('');
    try {
      await createBuilding({
        name: newBldName.trim(),
        address: newBldAddr.trim(),
        floors: Math.max(1, Math.round(newBldFloors)),
        executionPlace: newBldCity.trim(),
        copyOwnerFromActive: copyOwner,
      });
      setShowNewBuilding(false);
      setNewBldName('');
      setNewBldAddr('');
      setNewBldFloors(0);
      flash('New building created and activated.');
    } catch (err) {
      setError((err as Error).message || 'Could not create building.');
    } finally {
      setCreatingBuilding(false);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const json = exportBackupJson();
      const filename = `ShopLease_Backup_${todayISO()}.json`;
      const mode = await saveTextFileToDevice({
        filename,
        content: json,
        mimeType: 'application/json',
      });
      flash(
        mode === 'native'
          ? `Saved ${filename} to Downloads/ShopLease.`
          : 'Backup JSON downloaded.'
      );
    } catch (err) {
      setError((err as Error).message || 'Could not export backup JSON.');
    }
  };

  const handleDownloadCsv = async (kind: 'shops' | 'tenants' | 'agreements') => {
    let csv = '';
    if (kind === 'shops') {
      csv =
        'Number,Floor,MunicipalNo,AreaSqft,Locality,DefaultRent,DefaultDeposit\n' +
        shops
          .map(
            (s) =>
              `"${s.number}","${s.floor}","${s.municipalNo}",${s.areaSqft},"${s.locality}",${s.defaultRent},${s.defaultDeposit}`
          )
          .join('\n');
    } else if (kind === 'tenants') {
      csv =
        'Type,Name,Representative,MaskedID,Phone,Email,Address\n' +
        tenants
          .map(
            (t) =>
              `"${t.type}","${t.name}","${t.rep.name}","${t.rep.idMasked}","${t.phone}","${t.email}","${t.address.replace(/"/g, '""')}"`
          )
          .join('\n');
    } else {
      csv =
        'Status,Shop,Tenant,StartDate,EndDate,Rent,Deposit,HireRent\n' +
        agreements
          .map((a) => {
            const s = shops.find((x) => x.id === a.shopId)?.number || '';
            const t = tenants.find((x) => x.id === a.tenantId)?.name || '';
            return `"${a.status}","${s}","${t}","${a.startDate}","${a.endDate}",${a.rent},${a.deposit},${a.hireRent}`;
          })
          .join('\n');
    }
    try {
      const filename = `ShopLease_${kind}_${todayISO()}.csv`;
      const mode = await saveTextFileToDevice({
        filename,
        content: `\uFEFF${csv}`,
        mimeType: 'text/csv;charset=utf-8;',
      });
      flash(
        mode === 'native'
          ? `Saved ${filename} to Downloads/ShopLease.`
          : `Exported ${kind}.csv.`
      );
    } catch (err) {
      setError((err as Error).message || `Could not export ${kind}.csv.`);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await restoreBackupJson(text);
      flash(`Restored ${res.shops} shops, ${res.tenants} tenants, ${res.agreements} agreements.`);
    } catch (err) {
      setError((err as Error).message || 'Invalid backup file.');
    }
  };

  const savedBuildingInfoMissing = building ? getMissingBuildingInfoFields(building) : [];
  const savedOwnerMissing = building ? getMissingOwnerProfileFields(building) : [];

  const MENU_GROUPS: Array<{
    title: string;
    items: Array<{
      id: SettingsSectionTarget;
      label: string;
      subtitle: string;
      icon: React.FC<{ className?: string }>;
      badge?: string;
    }>;
  }> = [
    {
      title: 'Device, Alerts & Security',
      items: [
        {
          id: 'preferences',
          label: t('menuNotificationsPrefs'),
          subtitle: `${remSettings.enabled ? 'Alerts On' : 'Alerts Off'} · ${waSettings.enabled ? 'WhatsApp On' : 'WhatsApp Off'} · Theme · ${hasPin ? 'PIN Active' : 'No PIN'}`,
          icon: Bell,
        },
      ],
    },
    ...(isAdmin
      ? [
          {
            title: 'Premise History & Audit',
            items: [
              {
                id: 'activity' as SettingsSectionTarget,
                label: t('activityLog'),
                subtitle: `${auditEvents.length} recorded change${auditEvents.length === 1 ? '' : 's'} in ${building?.name || 'premise'}`,
                icon: History,
              },
            ],
          },
        ]
      : []),
    {
      title: 'Data & Backups',
      items: [
        {
          id: 'backup',
          label: 'Backup, Restore & CSV Export',
          subtitle: 'Download JSON backup, spreadsheets or reset building',
          icon: Database,
        },
      ],
    },
  ];

  // Streamlined Settings Hub View (items not already placed directly in navbars/drawers)
  if (section === 'menu') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t('navSettings')}</h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {t('settingsHubSubtitle')} · {building?.name || 'Complex'}
            </p>
          </div>
        </div>

        {notice && (
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/40 px-4 py-3 text-sm text-indigo-800 dark:text-indigo-200 animate-banner-in">
            {notice}
          </div>
        )}

        <div className="space-y-5">
          {MENU_GROUPS.map((group, gIdx) => (
            <section
              key={group.title}
              style={{ '--stagger': gIdx } as React.CSSProperties}
              className="space-y-2 animate-card-in"
            >
              <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
                {group.title}
              </h2>
              <div className="rounded-2xl border border-indigo-100/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 divide-y divide-slate-100 dark:divide-slate-800 shadow-sm overflow-hidden">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSection(item.id)}
                      className="w-full min-h-[64px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-indigo-50/50 dark:hover:bg-slate-800/60 transition-colors btn-press"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {item.label}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {item.badge && (
                          <span className="text-xs font-mono-num font-bold text-rose-600 dark:text-rose-400">
                            {item.badge}
                          </span>
                        )}
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}

          <section className="space-y-2">
            <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
              About &amp; Legal
            </h2>
            <div className="rounded-2xl border border-indigo-100/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => setShowPrivacyModal(true)}
                className="w-full min-h-[64px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-indigo-50/50 dark:hover:bg-slate-800/60 transition-colors btn-press"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      Privacy Policy, Permissions &amp; Version
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono-num">
                      ShopLease v{APP_VERSION} (Build {APP_BUILD_CODE})
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </div>
          </section>
        </div>

        {showPrivacyModal && <PrivacyPolicyModal onClose={() => setShowPrivacyModal(false)} />}

        {showNewBuilding && (
          <CreateBuildingModal
            name={newBldName}
            setName={setNewBldName}
            address={newBldAddr}
            setAddress={setNewBldAddr}
            floors={newBldFloors}
            setFloors={setNewBldFloors}
            city={newBldCity}
            setCity={setNewBldCity}
            copyOwner={copyOwner}
            setCopyOwner={setCopyOwner}
            creating={creatingBuilding}
            error={error}
            onClose={() => setShowNewBuilding(false)}
            onSubmit={handleCreateBuilding}
          />
        )}
      </div>
    );
  }

  return (
    <div key={section === 'owner' || section === 'buildings' ? 'property' : section} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setSection('menu')}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-700 btn-press"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Settings
        </button>

        {(section === 'owner' || section === 'buildings') && (
          <div className="relative grid grid-cols-2 p-1 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 shadow-sm">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 z-0 rounded-lg bg-indigo-900 dark:bg-indigo-500 shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{
                width: 'calc((100% - 8px) / 2)',
                transform: `translate3d(${section === 'buildings' ? 100 : 0}%, 0, 0)`,
              }}
            />
            <button
              type="button"
              onClick={() => setSection('owner')}
              className={`relative z-10 min-h-[36px] px-3 py-1 rounded-lg text-xs transition-all duration-150 whitespace-nowrap btn-press ${
                section === 'owner'
                  ? 'text-white font-semibold'
                  : 'font-medium text-slate-600 dark:text-slate-300 hover:font-semibold hover:text-indigo-800 dark:hover:text-indigo-200'
              }`}
            >
              Owner KYC{savedOwnerMissing.length > 0 ? ` (${savedOwnerMissing.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setSection('buildings')}
              className={`relative z-10 min-h-[36px] px-3 py-1 rounded-lg text-xs transition-all duration-150 whitespace-nowrap btn-press ${
                section === 'buildings'
                  ? 'text-white font-semibold'
                  : 'font-medium text-slate-600 dark:text-slate-300 hover:font-semibold hover:text-indigo-800 dark:hover:text-indigo-200'
              }`}
            >
              Buildings ({buildings.length})
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/40 px-4 py-3 text-sm text-indigo-800 dark:text-indigo-200 animate-banner-in">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300 animate-shake">
          {error}
        </div>
      )}

      {/* User Profile & Active Session Sub-Page */}
      {section === 'profile' && (() => {
        const providerIds = user?.providerData?.map((p) => p.providerId) || [];
        const providerLabel = providerIds.includes('google.com')
          ? 'Google Account'
          : providerIds.includes('password')
          ? 'Email & Password'
          : 'Firebase Auth';
        const lastSignInText = user?.metadata?.lastSignInTime
          ? new Date(user.metadata.lastSignInTime).toLocaleString()
          : 'Current session';
        const createdText = user?.metadata?.creationTime
          ? new Date(user.metadata.creationTime).toLocaleDateString()
          : '—';

        return (
          <div className="space-y-5">
            <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5 shadow-sm">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-600 to-rose-500 text-white font-display font-bold text-xl flex items-center justify-center shrink-0">
                  {(member?.displayName || user?.email || 'U').slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h2 className="text-xl font-bold truncate">
                    {member?.displayName || user?.displayName || 'ShopLease User'}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate">
                    {user?.email}
                  </p>
                  <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 mt-1">
                    {isSuperAdmin ? 'Super Admin (All Properties)' : isAdmin ? 'Property Owner' : 'Team Helper'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800 text-sm">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3.5">
                  <p className="text-xs text-slate-500">Active Property</p>
                  <p className="font-semibold mt-0.5">{building?.name || 'Commercial Complex'}</p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3.5">
                  <p className="text-xs text-slate-500">Properties Accessible</p>
                  <p className="font-mono-num font-semibold mt-0.5">{buildings.length}</p>
                </div>
              </div>
            </div>

            {/* Active Session & Device Lock Card */}
            <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold flex items-center gap-2">
                    <Shield className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    {t('sessionTitle')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Token verification, auto-lock timer &amp; instant device lock
                  </p>
                </div>
                <button
                  type="button"
                  disabled={refreshingSession}
                  onClick={async () => {
                    setRefreshingSession(true);
                    try {
                      await refreshSession();
                      flash('Session verified and auth token refreshed.');
                    } catch (err) {
                      setError((err as Error).message || 'Could not refresh session.');
                    } finally {
                      setRefreshingSession(false);
                    }
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-800 disabled:opacity-60 btn-press"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingSession ? 'animate-spin' : ''}`} />
                  {t('refreshSession')}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                  <p className="text-slate-500">Sign-In Method</p>
                  <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">{providerLabel}</p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                  <p className="text-slate-500">Last Sign-In</p>
                  <p className="font-mono-num font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">{lastSignInText}</p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                  <p className="text-slate-500">Account Created</p>
                  <p className="font-mono-num font-semibold text-slate-900 dark:text-slate-100 mt-0.5">{createdText}</p>
                </div>
              </div>

              {hasPin ? (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-indigo-500" />
                      {t('autoLockLabel')}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {[0, 2, 5, 15].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => {
                            setAutoLockMinutes(mins);
                            flash(mins === 0 ? 'Auto-lock turned off.' : `Auto-lock set to ${mins} minutes.`);
                          }}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border transition-colors ${
                            autoLockMinutes === mins
                              ? 'border-indigo-600 bg-indigo-600 text-white'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {mins === 0 ? 'Off' : `${mins}m`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={lockAppNow}
                    className="w-full min-h-[44px] rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-sm font-semibold hover:bg-indigo-100 flex items-center justify-center gap-2 btn-press"
                  >
                    <Lock className="w-4 h-4" />
                    {t('lockNow')}
                  </button>
                </div>
              ) : (
                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>No PIN lock set yet on this device.</span>
                  <button
                    type="button"
                    onClick={() => setSection('preferences')}
                    className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Set App PIN &amp; Auto-Lock →
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={logout}
                className="w-full min-h-[46px] rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-sm font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center gap-2 btn-press"
              >
                <LogOut className="w-4 h-4" />
                {t('signOut')}
              </button>
            </div>
          </div>
        );
      })()}

      {/* Multi-Building Management Sub-Page */}
      {section === 'buildings' && (
        <div key="sec-buildings" className="space-y-5 animate-page-flow-next">
          <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Your Buildings ({buildings.length})</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Switch active property or add another building
                </p>
              </div>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setShowNewBuilding(true)}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-3.5 py-2 text-xs font-semibold text-white"
                >
                  <Plus className="w-4 h-4" />
                  Add Building
                </button>
              )}
            </div>

            <div className="space-y-2">
              {buildings.map((b) => {
                const isActive = b.id === activeBuildingId;
                const canDelete = isSuperAdmin && b.id !== DEFAULT_BUILDING_ID;
                return (
                  <div
                    key={b.id}
                    className={`w-full min-h-[60px] p-2.5 pl-3.5 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                      isActive
                        ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                        : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        switchBuilding(b.id);
                        flash(`Switched to ${b.name}.`);
                      }}
                      className="min-w-0 flex-1 text-left py-1 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{b.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {b.floors} floor{b.floors === 1 ? '' : 's'} · {b.address}
                        </p>
                      </div>
                      {isActive && <Check className="w-5 h-5 text-indigo-600 shrink-0" />}
                    </button>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setBuildingToDelete(b)}
                        aria-label={`Delete ${b.name}`}
                        title={`Delete ${b.name}`}
                        className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/80 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 shadow-xs hover:bg-rose-100 dark:hover:bg-rose-950/50 hover:border-rose-300 dark:hover:border-rose-800 transition-colors shrink-0 btn-press"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {isSuperAdmin && buildings.some((b) => b.id === DEFAULT_BUILDING_ID) && (
              <p className="text-[11px] text-slate-400">
                The primary complex can be renamed or emptied via Backup &amp; CSV Export → Clear Building Data; additional buildings can be deleted permanently here.
              </p>
            )}
          </div>

          <form
            onSubmit={(e) => handleSaveSection(e, 'buildings')}
            noValidate
            className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm"
          >
            <h3 className="text-base font-bold">Edit Active Building Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2 space-y-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Building Name *
                </label>
                <input
                  type="text"
                  required
                  disabled={!isAdmin}
                  value={bForm.name}
                  onBlur={() => markTouched('bld_name')}
                  onChange={(e) => setBForm((b) => ({ ...b, name: e.target.value }))}
                  className={fieldCls(showBldErr('name'))}
                />
                {showBldErr('name') && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showBldErr('name')}</p>}
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Floors *
                </label>
                <NumericInput
                  required
                  disabled={!isAdmin}
                  maxValue={100}
                  placeholder="e.g. 2"
                  value={bForm.floors}
                  onBlur={() => markTouched('bld_floors')}
                  onValueChange={(val) => setBForm((b) => ({ ...b, floors: val }))}
                  className={fieldCls(showBldErr('floors'), 'font-mono-num')}
                />
                {showBldErr('floors') && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showBldErr('floors')}</p>}
              </div>
              <div className="sm:col-span-3 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Building Address *
                  </label>
                  <span className="text-[10px] text-slate-400">Allowed: , . - / # ( ) &amp; &apos; : ;</span>
                </div>
                <input
                  type="text"
                  required
                  disabled={!isAdmin}
                  placeholder="Enter full building street address, locality & city"
                  value={bForm.address === 'Update building address in Settings' ? '' : bForm.address}
                  onBlur={() => markTouched('bld_address')}
                  onChange={(e) => setBForm((b) => ({ ...b, address: e.target.value }))}
                  className={fieldCls(showBldErr('address'))}
                />
                {showBldErr('address') && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showBldErr('address')}</p>}
              </div>
            </div>
            {isAdmin && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingSection === 'buildings'}
                  className="min-h-[44px] rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 btn-press"
                >
                  {savingSection === 'buildings' ? 'Saving…' : 'Save Building'}
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* Owner Legal Profile Sub-Page */}
      {section === 'owner' && (
        <form
          key="sec-owner"
          onSubmit={(e) => handleSaveSection(e, 'owner')}
          noValidate
          className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5 shadow-sm animate-page-flow-prev"
        >
          <div>
            <h2 className="text-lg font-bold">Owner (Lessor) Details</h2>
            <p className="text-xs text-slate-500">
              Used automatically as the Lessor on Lease Deeds &amp; Addendums
            </p>
          </div>
          {(savedOwnerMissing.length > 0 || savedBuildingInfoMissing.length > 0) && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 space-y-1.5">
              {savedOwnerMissing.length > 0 && (
                <p>
                  <strong>Owner fields needed before creating agreements:</strong> {savedOwnerMissing.join(', ')}.
                </p>
              )}
              {savedBuildingInfoMissing.length > 0 && (
                <p className="flex flex-wrap items-center gap-2">
                  <span>
                    <strong>Building details also needed:</strong> {savedBuildingInfoMissing.join(', ')}.
                  </span>
                  <button
                    type="button"
                    onClick={() => setSection('buildings')}
                    className="font-semibold underline text-indigo-700 dark:text-indigo-300"
                  >
                    Edit Building Address →
                  </button>
                </p>
              )}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Owner Full Name *</label>
              <input
                type="text"
                required
                disabled={!isAdmin}
                value={bForm.ownerProfile.name}
                onBlur={() => markTouched('own_name')}
                onChange={(e) =>
                  setBForm((b) => ({ ...b, ownerProfile: { ...b.ownerProfile, name: e.target.value } }))
                }
                className={fieldCls(showOwnerErr('name'))}
              />
              {showOwnerErr('name') && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showOwnerErr('name')}</p>}
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Father&apos;s Name *</label>
              <input
                type="text"
                required
                disabled={!isAdmin}
                value={bForm.ownerProfile.fatherName}
                onBlur={() => markTouched('own_fatherName')}
                onChange={(e) =>
                  setBForm((b) => ({ ...b, ownerProfile: { ...b.ownerProfile, fatherName: e.target.value } }))
                }
                className={fieldCls(showOwnerErr('fatherName'))}
              />
              {showOwnerErr('fatherName') && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showOwnerErr('fatherName')}</p>}
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Age (18–120) *</label>
              <NumericInput
                required
                disabled={!isAdmin}
                maxValue={120}
                placeholder="e.g. 64"
                value={bForm.ownerProfile.age}
                onBlur={() => markTouched('own_age')}
                onValueChange={(val) =>
                  setBForm((b) => ({ ...b, ownerProfile: { ...b.ownerProfile, age: val } }))
                }
                className={fieldCls(showOwnerErr('age'), 'font-mono-num')}
              />
              {showOwnerErr('age') && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showOwnerErr('age')}</p>}
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Occupation *</label>
              <input
                type="text"
                required
                disabled={!isAdmin}
                placeholder="e.g. Business"
                value={bForm.ownerProfile.occupation}
                onBlur={() => markTouched('own_occupation')}
                onChange={(e) =>
                  setBForm((b) => ({ ...b, ownerProfile: { ...b.ownerProfile, occupation: e.target.value } }))
                }
                className={fieldCls(showOwnerErr('occupation'))}
              />
              {showOwnerErr('occupation') && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showOwnerErr('occupation')}</p>}
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Aadhaar No. (12 digits) *</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={14}
                required
                disabled={!isAdmin}
                placeholder="Enter 12-digit Aadhaar"
                value={bForm.ownerProfile.aadhaarMasked}
                onBlur={() => markTouched('own_aadhaarMasked')}
                onChange={(e) =>
                  setBForm((b) => ({
                    ...b,
                    ownerProfile: { ...b.ownerProfile, aadhaarMasked: formatAadhaarInput(e.target.value) },
                  }))
                }
                className={fieldCls(showOwnerErr('aadhaarMasked'), 'font-mono-num tracking-wide')}
              />
              {showOwnerErr('aadhaarMasked') && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showOwnerErr('aadhaarMasked')}</p>}
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">PAN No. (10 characters) *</label>
              <input
                type="text"
                maxLength={10}
                required
                disabled={!isAdmin}
                placeholder="Enter 10-character PAN"
                value={bForm.ownerProfile.panMasked}
                onBlur={() => markTouched('own_panMasked')}
                onChange={(e) =>
                  setBForm((b) => ({
                    ...b,
                    ownerProfile: { ...b.ownerProfile, panMasked: formatPanInput(e.target.value) },
                  }))
                }
                className={fieldCls(showOwnerErr('panMasked'), 'font-mono-num uppercase')}
              />
              {showOwnerErr('panMasked') && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showOwnerErr('panMasked')}</p>}
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Owner Mobile (10 digits) *</label>
              <input
                type="tel"
                inputMode="tel"
                maxLength={13}
                required
                disabled={!isAdmin}
                placeholder="Enter 10-digit mobile"
                value={bForm.ownerProfile.phone}
                onBlur={() => markTouched('own_phone')}
                onChange={(e) =>
                  setBForm((b) => ({
                    ...b,
                    ownerProfile: { ...b.ownerProfile, phone: formatMobileInput(e.target.value) },
                  }))
                }
                className={fieldCls(showOwnerErr('phone'), 'font-mono-num')}
              />
              {showOwnerErr('phone') && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showOwnerErr('phone')}</p>}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Residential Address *</label>
                <span className="text-[10px] text-slate-400">Allowed: , . - / # ( ) &amp; &apos; : ;</span>
              </div>
              <input
                type="text"
                required
                disabled={!isAdmin}
                value={bForm.ownerProfile.address}
                onBlur={() => markTouched('own_address')}
                onChange={(e) =>
                  setBForm((b) => ({ ...b, ownerProfile: { ...b.ownerProfile, address: e.target.value } }))
                }
                className={fieldCls(showOwnerErr('address'))}
              />
              {showOwnerErr('address') && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showOwnerErr('address')}</p>}
            </div>
          </div>

          {isAdmin && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSection === 'owner'}
                className="min-h-[44px] rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 btn-press"
              >
                {savingSection === 'owner' ? 'Saving…' : 'Save Owner Profile'}
              </button>
            </div>
          )}
        </form>
      )}

      {/* Agreement Defaults Sub-Page */}
      {section === 'defaults' && (
        <form
          onSubmit={(e) => handleSaveSection(e, 'defaults')}
          noValidate
          className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5 shadow-sm"
        >
          <div>
            <h2 className="text-lg font-bold">Agreement Defaults</h2>
            <p className="text-xs text-slate-500">Pre-filled defaults for {building?.name}</p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Rent Due Day *</label>
              <NumericInput
                required
                disabled={!isAdmin}
                maxValue={28}
                placeholder="e.g. 5"
                value={bForm.defaults.dueDay}
                onBlur={() => markTouched('def_dueDay')}
                onValueChange={(val) =>
                  setBForm((b) => ({ ...b, defaults: { ...b.defaults, dueDay: val } }))
                }
                className={fieldCls(showDefErr('dueDay'), 'font-mono-num')}
              />
              {showDefErr('dueDay') && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showDefErr('dueDay')}</p>}
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Notice Period (days) *</label>
              <NumericInput
                required
                disabled={!isAdmin}
                emptyWhenZero={false}
                maxValue={365}
                placeholder="e.g. 60"
                value={bForm.defaults.noticeDays}
                onBlur={() => markTouched('def_noticeDays')}
                onValueChange={(val) =>
                  setBForm((b) => ({ ...b, defaults: { ...b.defaults, noticeDays: val } }))
                }
                className={fieldCls(showDefErr('noticeDays'), 'font-mono-num')}
              />
              {showDefErr('noticeDays') && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showDefErr('noticeDays')}</p>}
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Escalation % *</label>
              <NumericInput
                required
                disabled={!isAdmin}
                allowDecimal
                emptyWhenZero={false}
                maxValue={100}
                placeholder="e.g. 15"
                value={bForm.defaults.escalationPct}
                onBlur={() => markTouched('def_escalationPct')}
                onValueChange={(val) =>
                  setBForm((b) => ({ ...b, defaults: { ...b.defaults, escalationPct: val } }))
                }
                className={fieldCls(showDefErr('escalationPct'), 'font-mono-num')}
              />
              {showDefErr('escalationPct') && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showDefErr('escalationPct')}</p>}
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Escalation Every (yrs) *</label>
              <NumericInput
                required
                disabled={!isAdmin}
                maxValue={10}
                placeholder="e.g. 2"
                value={bForm.defaults.escalationYears}
                onBlur={() => markTouched('def_escalationYears')}
                onValueChange={(val) =>
                  setBForm((b) => ({ ...b, defaults: { ...b.defaults, escalationYears: val } }))
                }
                className={fieldCls(showDefErr('escalationYears'), 'font-mono-num')}
              />
              {showDefErr('escalationYears') && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showDefErr('escalationYears')}</p>}
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Execution City *</label>
              <input
                type="text"
                required
                disabled={!isAdmin}
                placeholder="e.g. Secunderabad"
                value={bForm.defaults.executionPlace}
                onBlur={() => markTouched('def_executionPlace')}
                onChange={(e) =>
                  setBForm((b) => ({ ...b, defaults: { ...b.defaults, executionPlace: e.target.value } }))
                }
                className={fieldCls(showDefErr('executionPlace'))}
              />
              {showDefErr('executionPlace') && <p className="text-[11px] text-rose-600 dark:text-rose-400 animate-shake">{showDefErr('executionPlace')}</p>}
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={bForm.defaults.gst}
                  onChange={(e) =>
                    setBForm((b) => ({ ...b, defaults: { ...b.defaults, gst: e.target.checked } }))
                  }
                  className="h-4 w-4 rounded accent-indigo-600"
                />
                GST Clause Default
              </label>
            </div>
          </div>

          {isAdmin && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSection === 'defaults'}
                className="min-h-[44px] rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 btn-press"
              >
                {savingSection === 'defaults' ? 'Saving…' : 'Save Defaults'}
              </button>
            </div>
          )}
        </form>
      )}

      {/* Templates Studio Sub-Page */}
      {section === 'templates' && (
        <TemplatesStudio
          openCreateSignal={openCreateTemplateSignal}
          onConsumeCreateSignal={onConsumeCreateTemplateSignal}
        />
      )}

      {/* Property Owners & User Access (Super Admin assigns across all buildings; Owners see co-owners on active property) */}
      {section === 'team' && isAdmin && (() => {
        const openAssignModal = (target: {
          uid: string;
          email: string;
          displayName: string;
          wasPending: boolean;
        }) => {
          const initial: Record<string, MemberRole> = {};
          for (const b of buildings) {
            const match = (buildingMembersMap[b.id] || []).find((m) => m.uid === target.uid);
            if (match) {
              initial[b.id] = match.role;
            }
          }
          if (Object.keys(initial).length === 0 && activeBuildingId) {
            initial[activeBuildingId] = 'admin';
          }
          setAssignDraft(initial);
          setSavingAssign(false);
          setError('');
          setAssignModalUser(target);
        };

        if (!isSuperAdmin) {
          return (
            <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
              <div>
                <h2 className="text-lg font-bold">Co-Owners &amp; Team — {building?.name}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  User approvals and multi-property ownership assignments are managed by the Super Admin.
                </p>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {members.map((m) => (
                  <div key={m.uid} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">
                        {m.displayName} {m.uid === user?.uid ? '(You)' : ''}
                      </p>
                      <p className="text-xs text-slate-500">{m.email}</p>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                      {m.role === 'admin' ? 'Property Owner' : 'Team Helper'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        // Build unified user directory from global requests + all building member lists
        const directoryMap = new Map<
          string,
          {
            uid: string;
            email: string;
            displayName: string;
            reqStatus?: 'pending' | 'approved' | 'rejected';
            assignments: Array<{ buildingId: string; buildingName: string; role: MemberRole }>;
          }
        >();

        for (const r of requests) {
          if (r.uid === user?.uid) continue;
          directoryMap.set(r.uid, {
            uid: r.uid,
            email: r.email,
            displayName: r.displayName,
            reqStatus: r.status,
            assignments: [],
          });
        }

        for (const b of buildings) {
          for (const m of buildingMembersMap[b.id] || []) {
            if (m.uid === user?.uid) continue;
            const entry = directoryMap.get(m.uid) || {
              uid: m.uid,
              email: m.email,
              displayName: m.displayName,
              reqStatus: 'approved' as const,
              assignments: [],
            };
            entry.assignments.push({
              buildingId: b.id,
              buildingName: b.name,
              role: m.role,
            });
            directoryMap.set(m.uid, entry);
          }
        }

        const allUsers = Array.from(directoryMap.values()).sort((a, b) =>
          (a.displayName || a.email).localeCompare(b.displayName || b.email)
        );
        const pendingUsers = allUsers.filter((u) => u.assignments.length === 0 && u.reqStatus !== 'rejected');
        const approvedUsers = allUsers.filter((u) => u.assignments.length > 0);
        const declinedUsers = allUsers.filter((u) => u.assignments.length === 0 && u.reqStatus === 'rejected');

        const handleDeleteUser = async (targetUid: string, label: string) => {
          setDeletingUserUid(targetUid);
          setError('');
          try {
            await deleteUserRecord(targetUid);
            setConfirmDeleteUserUid(null);
            flash(`Permanently deleted ${label} from database.`);
          } catch (err) {
            setError((err as Error).message || 'Could not delete user record.');
          } finally {
            setDeletingUserUid(null);
          }
        };

        return (
          <div className="space-y-6">
            {/* Super Admin Banner */}
            <div className="rounded-2xl bg-gradient-to-r from-indigo-900 via-indigo-700 to-rose-600 text-white p-5 space-y-1.5 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-100">
                <Shield className="w-4 h-4" />
                Super Admin Control Center
              </div>
              <h2 className="text-lg font-bold">Approve Users &amp; Assign Property Owners</h2>
              <p className="text-xs text-indigo-100 leading-relaxed">
                Assign one or multiple properties to each person. You see all properties and views.
              </p>
            </div>

            {/* 1. Pending User Approvals */}
            <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
              <h2 className="text-lg font-bold">Pending User Signups ({pendingUsers.length})</h2>
              {pendingUsers.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">No pending user approvals.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pendingUsers.map((u) => (
                    <div key={u.uid} className="py-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{u.displayName}</p>
                          <p className="text-xs text-slate-500 truncate">{u.email}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              openAssignModal({
                                uid: u.uid,
                                email: u.email,
                                displayName: u.displayName,
                                wasPending: true,
                              })
                            }
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:opacity-95"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Assign Properties &amp; Approve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await rejectRequest(u.uid);
                                flash(`Declined ${u.displayName}.`);
                              } catch (err) {
                                setError((err as Error).message || 'Could not reject request.');
                              }
                            }}
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-900/80 bg-amber-50/60 dark:bg-amber-950/30 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/50 transition-colors btn-press"
                          >
                            <UserX className="w-3.5 h-3.5" />
                            Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUserUid(u.uid)}
                            aria-label={`Delete ${u.email}`}
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/80 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 shadow-xs hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors btn-press"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                      {confirmDeleteUserUid === u.uid && (
                        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/30 p-3 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
                            Permanently delete {u.displayName} from database?
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deletingUserUid === u.uid}
                              onClick={() => setConfirmDeleteUserUid(null)}
                              className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 btn-press"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={deletingUserUid === u.uid}
                              onClick={() => handleDeleteUser(u.uid, u.displayName)}
                              className="min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1 text-xs font-semibold text-white disabled:opacity-60 btn-press"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {deletingUserUid === u.uid ? 'Deleting…' : 'Confirm Delete'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 2. Approved Property Owners & Team (Multi-Property Matrix) */}
            <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold">Property Owners &amp; Access ({approvedUsers.length})</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Each user only sees and manages the properties assigned below.
                  </p>
                </div>
              </div>

              {approvedUsers.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No additional property owners or helpers assigned yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {approvedUsers.map((u) => (
                    <div key={u.uid} className="py-4 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{u.displayName}</p>
                          <p className="text-xs text-slate-500 truncate">{u.email}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              openAssignModal({
                                uid: u.uid,
                                email: u.email,
                                displayName: u.displayName,
                                wasPending: false,
                              })
                            }
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100"
                          >
                            <Building2 className="w-3.5 h-3.5" />
                            Assign Properties
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUserUid(u.uid)}
                            aria-label={`Delete ${u.email}`}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/80 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 shadow-xs hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors btn-press"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {u.assignments.map((a) => (
                          <span
                            key={a.buildingId}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border ${
                              a.role === 'admin'
                                ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <Building2 className="w-3 h-3 shrink-0" />
                            <span>{a.buildingName}</span>
                            <span className="opacity-70">· {a.role === 'admin' ? 'Owner' : 'Helper'}</span>
                          </span>
                        ))}
                      </div>

                      {confirmDeleteUserUid === u.uid && (
                        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/30 p-3 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
                            Permanently delete {u.displayName} &amp; remove all building access?
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deletingUserUid === u.uid}
                              onClick={() => setConfirmDeleteUserUid(null)}
                              className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 btn-press"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={deletingUserUid === u.uid}
                              onClick={() => handleDeleteUser(u.uid, u.displayName)}
                              className="min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1 text-xs font-semibold text-white disabled:opacity-60 btn-press"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {deletingUserUid === u.uid ? 'Deleting…' : 'Confirm Delete'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 3. Properties & Co-Owners Overview */}
            <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
              <div>
                <h2 className="text-lg font-bold">Properties &amp; Co-Owners ({buildings.length})</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Overview of which owners share each building
                </p>
              </div>
              <div className="space-y-3">
                {buildings.map((b) => {
                  const list = (buildingMembersMap[b.id] || []).filter((m) => m.uid !== user?.uid);
                  return (
                    <div
                      key={b.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold truncate">{b.name}</p>
                        <span className="text-xs text-slate-500 font-mono-num shrink-0">
                          {list.length + 1} access
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
                          You (Super Admin)
                        </span>
                        {list.map((m) => (
                          <span
                            key={m.uid}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                          >
                            {m.displayName} ({m.role === 'admin' ? 'Owner' : 'Helper'})
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 4. Active Building Quick Role Controls */}
            <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
              <h2 className="text-lg font-bold">Active Building Team — {building?.name} ({members.length})</h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {members.map((m) => {
                  const isSelf = m.uid === user?.uid;
                  return (
                    <div key={m.uid} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold">
                          {m.displayName} {isSelf ? '(Super Admin · You)' : ''}
                        </p>
                        <p className="text-xs text-slate-500">{m.email}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Role for ${m.email}`}
                          disabled={isSelf}
                          value={m.role}
                          onChange={async (e) => {
                            try {
                              await updateMemberRole(m.uid, e.target.value as MemberRole);
                            } catch (err) {
                              setError((err as Error).message || 'Could not update role.');
                            }
                          }}
                          className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-medium disabled:opacity-50"
                        >
                          <option value="admin">Property Owner (Admin)</option>
                          <option value="user">Team Helper (User)</option>
                        </select>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await removeMember(m.uid);
                                flash(`Removed ${m.displayName} from ${building?.name || 'building'}.`);
                              } catch (err) {
                                setError((err as Error).message || 'Could not remove member.');
                              }
                            }}
                            title={`Remove ${m.displayName} from ${building?.name}`}
                            aria-label={`Remove ${m.email} from ${building?.name}`}
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/80 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 shadow-xs hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors btn-press"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 5. Declined Requests */}
            {declinedUsers.length > 0 && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm">
                <h2 className="text-base font-bold text-slate-700 dark:text-slate-300">
                  Declined Users ({declinedUsers.length})
                </h2>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {declinedUsers.map((u) => (
                    <div key={u.uid} className="py-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{u.displayName}</p>
                          <p className="text-xs text-slate-500 truncate">{u.email}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              openAssignModal({
                                uid: u.uid,
                                email: u.email,
                                displayName: u.displayName,
                                wasPending: true,
                              })
                            }
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Re-Approve &amp; Assign
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUserUid(u.uid)}
                            aria-label={`Delete ${u.email}`}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/80 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 shadow-xs hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors btn-press"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                      {confirmDeleteUserUid === u.uid && (
                        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/30 p-3 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
                            Permanently delete {u.displayName} from database?
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deletingUserUid === u.uid}
                              onClick={() => setConfirmDeleteUserUid(null)}
                              className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 btn-press"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={deletingUserUid === u.uid}
                              onClick={() => handleDeleteUser(u.uid, u.displayName)}
                              className="min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1 text-xs font-semibold text-white disabled:opacity-60 btn-press"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {deletingUserUid === u.uid ? 'Deleting…' : 'Confirm Delete'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Premise Activity Log Sub-Page (Building Owners & Super Admin) */}
      {section === 'activity' && isAdmin && (() => {
        const effectiveBId = (isSuperAdmin && logBuildingId) ? logBuildingId : activeBuildingId;
        const viewingActive = effectiveBId === activeBuildingId;
        const sourceEvents = viewingActive ? auditEvents : customLogEvents || [];
        const isLogBusy = viewingActive ? auditLoading : customLogLoading;
        const inspectedBuilding = buildings.find((b) => b.id === effectiveBId) || building;

        const targetCategoryLabel = (target: string) => {
          switch (target) {
            case 'agreement':
              return 'Agreement';
            case 'payment':
              return 'Rent Payment';
            case 'shop':
              return 'Shop Unit';
            case 'tenant':
              return 'Tenant KYC';
            case 'building':
              return 'Building';
            case 'owner':
              return 'Owner Profile';
            case 'defaults':
              return 'Defaults';
            case 'template':
              return 'Template';
            case 'member':
            case 'access_request':
              return 'Team & Access';
            case 'backup':
              return 'Backup / Reset';
            default:
              return target;
          }
        };

        const actionBadgeClass = (action: string) => {
          if (action === 'created') {
            return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900';
          }
          if (action === 'deleted' || action === 'rejected') {
            return 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900';
          }
          if (action === 'approved' || action === 'restored') {
            return 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900';
          }
          return 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-900';
        };

        const distinctActors = Array.from(
          new Map(
            sourceEvents
              .filter((ev) => ev.whoEmail)
              .map((ev) => [
                ev.whoEmail,
                { email: ev.whoEmail, label: ev.whoName ? `${ev.whoName} (${ev.whoEmail})` : ev.whoEmail },
              ])
          ).values()
        ).sort((a, b) => a.label.localeCompare(b.label));

        const nowMs = Date.now();
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        const startTodayMs = startOfToday.getTime();

        const needle = logSearch.trim().toLowerCase();
        const filteredEvents = sourceEvents.filter((ev) => {
          if (logTargetFilter !== 'all') {
            if (logTargetFilter === 'property') {
              if (ev.target !== 'building' && ev.target !== 'owner' && ev.target !== 'defaults') return false;
            } else if (ev.target !== logTargetFilter) {
              return false;
            }
          }
          if (logActionFilter !== 'all' && ev.action !== logActionFilter) return false;
          if (logActorFilter !== 'all' && ev.whoEmail !== logActorFilter) return false;
          if (logPeriodFilter !== 'all') {
            const evMs = ev.at?.toMillis?.() ?? 0;
            if (!evMs) return false;
            if (logPeriodFilter === 'today' && evMs < startTodayMs) return false;
            if (logPeriodFilter === '7d' && evMs < nowMs - 7 * 86400000) return false;
            if (logPeriodFilter === '30d' && evMs < nowMs - 30 * 86400000) return false;
          }
          if (needle) {
            const hay = `${ev.targetLabel || ''} ${ev.summary || ''} ${ev.whoName || ''} ${ev.whoEmail} ${ev.target} ${ev.action}`.toLowerCase();
            if (!hay.includes(needle)) return false;
          }
          return true;
        });

        const hasActiveLogFilter =
          Boolean(needle) ||
          logTargetFilter !== 'all' ||
          logActionFilter !== 'all' ||
          logActorFilter !== 'all' ||
          logPeriodFilter !== 'all';

        return (
          <div className="space-y-4">
            <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold flex items-center gap-2">
                    <History className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                    {t('activityLog')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Every rent, agreement, shop, tenant &amp; building change recorded in {inspectedBuilding?.name || 'this premise'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isSuperAdmin && buildings.length > 1 && (
                    <select
                      aria-label="Inspect building activity log"
                      value={effectiveBId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setLogBuildingId(nextId);
                        void loadCustomLog(nextId);
                      }}
                      className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-semibold"
                    >
                      {buildings.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    type="button"
                    disabled={isLogBusy}
                    onClick={async () => {
                      setCustomLogLoading(true);
                      try {
                        const list = await fetchBuildingAuditEvents(effectiveBId);
                        if (!viewingActive) {
                          setCustomLogEvents(list);
                        }
                        flash('Activity log refreshed.');
                      } catch (err) {
                        setError((err as Error).message || 'Could not refresh activity log.');
                      } finally {
                        setCustomLogLoading(false);
                      }
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-800 disabled:opacity-60 btn-press"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLogBusy ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
              </div>

              {/* Search & Filter Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                <div className="sm:col-span-2 lg:col-span-2 relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    placeholder="Search tenant, shop #, rent, or user…"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-xs sm:text-sm"
                  />
                </div>

                <select
                  aria-label="Filter by what changed"
                  value={logTargetFilter}
                  onChange={(e) => setLogTargetFilter(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-medium"
                >
                  <option value="all">What Changed: All</option>
                  <option value="agreement">Agreements &amp; Rent</option>
                  <option value="payment">Monthly Payments</option>
                  <option value="shop">Shop Units</option>
                  <option value="tenant">Tenants &amp; KYC</option>
                  <option value="property">Building / Owner / Defaults</option>
                  <option value="template">Legal Templates</option>
                  <option value="member">Team &amp; Access</option>
                  <option value="backup">Backup / Reset</option>
                </select>

                <select
                  aria-label="Filter by action"
                  value={logActionFilter}
                  onChange={(e) => setLogActionFilter(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-medium"
                >
                  <option value="all">Action: All</option>
                  <option value="created">Created / Added</option>
                  <option value="updated">Updated / Edited</option>
                  <option value="deleted">Deleted</option>
                  <option value="approved">Approved</option>
                  <option value="restored">Restored</option>
                </select>

                <select
                  aria-label="Filter by time period"
                  value={logPeriodFilter}
                  onChange={(e) => setLogPeriodFilter(e.target.value as 'all' | 'today' | '7d' | '30d')}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-medium"
                >
                  <option value="all">Period: All Time</option>
                  <option value="today">Today</option>
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter by user"
                    value={logActorFilter}
                    onChange={(e) => setLogActorFilter(e.target.value)}
                    className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-medium max-w-xs"
                  >
                    <option value="all">Changed By: Anyone ({distinctActors.length})</option>
                    {distinctActors.map((actor) => (
                      <option key={actor.email} value={actor.email}>
                        {actor.label}
                      </option>
                    ))}
                  </select>
                  {hasActiveLogFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setLogSearch('');
                        setLogTargetFilter('all');
                        setLogActionFilter('all');
                        setLogActorFilter('all');
                        setLogPeriodFilter('all');
                      }}
                      className="min-h-[36px] px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Clear Filters
                    </button>
                  )}
                </div>
                <span className="text-slate-500 dark:text-slate-400 font-mono-num">
                  Showing {filteredEvents.length} of {sourceEvents.length} event{sourceEvents.length === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            {isLogBusy ? (
              <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
                Loading activity history…
              </div>
            ) : filteredEvents.length === 0 ? (
              <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {sourceEvents.length === 0 ? 'No recorded changes yet' : 'No matching activity entries'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {sourceEvents.length === 0
                    ? 'New updates to shops, tenants, rents, agreements, templates, and team access will appear here automatically.'
                    : 'Try clearing or widening your search and filter criteria.'}
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 shadow-sm overflow-hidden">
                {filteredEvents.map((ev) => {
                  const when = ev.at?.toDate ? ev.at.toDate() : null;
                  const whenLabel = when
                    ? when.toLocaleString(undefined, {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'Just now';

                  return (
                    <div key={ev.id} className="p-4 sm:px-5 space-y-1.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold uppercase tracking-wide ${actionBadgeClass(ev.action)}`}
                          >
                            {ev.action}
                          </span>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-medium">
                            {targetCategoryLabel(ev.target)}
                          </span>
                          {ev.targetLabel && (
                            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {ev.targetLabel}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num shrink-0">
                          {whenLabel}
                        </span>
                      </div>

                      {ev.summary && (
                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          {ev.summary}
                        </p>
                      )}

                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        By <strong className="font-medium text-slate-700 dark:text-slate-200">{ev.whoName || ev.whoEmail}</strong>
                        {ev.whoName && ev.whoEmail ? ` (${ev.whoEmail})` : ''}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* Backup & CSV Export */}
      {section === 'backup' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="text-lg font-bold">Data Backup &amp; CSV Export</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Export your complete building data as a JSON file to save in Google Drive or iCloud, or download spreadsheets.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                <Download className="w-4 h-4" />
                One-Tap Backup (JSON)
              </button>

              {isAdmin && (
                <label className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  <Upload className="w-4 h-4" />
                  Restore from JSON
                  <input type="file" accept="application/json" onChange={handleRestoreFile} className="hidden" />
                </label>
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              {(['shops', 'tenants', 'agreements'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => handleDownloadCsv(kind)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium capitalize hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Export {kind} CSV
                </button>
              ))}
            </div>
          </div>

          {isAdmin && (
            <div className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="text-lg font-bold text-red-700 dark:text-red-400">
                Clear Building Data &amp; Start Fresh
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Permanently deletes all shops, tenants, agreements, payments, templates, and pending requests for {building?.name}.
              </p>
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900/80 bg-rose-50/70 dark:bg-rose-950/30 px-4 py-2 text-sm font-semibold text-rose-700 dark:text-rose-300 shadow-xs hover:bg-rose-100 dark:hover:bg-rose-950/50 hover:border-rose-300 dark:hover:border-rose-800 transition-colors btn-press"
                >
                  <Trash2 className="w-4 h-4" />
                  Clear Building Data
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={async () => {
                      setResetting(true);
                      try {
                        await resetAllBuildingData();
                        setConfirmReset(false);
                        flash('All shops, tenants, agreements, and payments cleared.');
                      } catch (err) {
                        setError((err as Error).message || 'Could not clear data.');
                      } finally {
                        setResetting(false);
                      }
                    }}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-semibold text-white shadow-xs disabled:opacity-60 btn-press"
                  >
                    <Trash2 className="w-4 h-4" />
                    {resetting ? 'Clearing…' : 'Yes, Delete Everything'}
                  </button>
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 btn-press"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Notifications, WhatsApp, Appearance & Session Lock Sub-Page */}
      {section === 'preferences' && (
          <div className="rounded-2xl border border-indigo-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-6">
            {/* App Language Selector */}
            <div className="space-y-2.5">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Globe className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                {t('language')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                English · हिन्दी · తెలుగు (Legal A4 PDFs stay standardized in English)
              </p>
              <div>
                <LanguageSegmentedSwitch />
              </div>
            </div>

            {/* Offline Phone Reminders */}
            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
              <div className="flex items-center gap-3.5">
                <BellReminderArt className="w-20 h-20 shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-lg font-bold flex items-center gap-2">
                    <Bell className="w-4 h-4 text-amber-500 shrink-0" />
                    {t('remindersTitle')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('remindersSub')}
                  </p>
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-indigo-100 dark:border-slate-800 bg-indigo-50/40 dark:bg-slate-950 p-3.5 cursor-pointer min-h-[48px]">
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {t('enableReminders')}
                </span>
                <input
                  type="checkbox"
                  checked={remSettings.enabled}
                  onChange={(e) => {
                    void updateReminders({ enabled: e.target.checked });
                  }}
                  className="h-5 w-5 rounded accent-indigo-600 shrink-0"
                />
              </label>

              <div className={`space-y-2 transition-opacity ${remSettings.enabled ? '' : 'opacity-50 pointer-events-none'}`}>
                <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 px-3.5 py-2.5 cursor-pointer min-h-[44px]">
                  <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                    {t('notifyRentDueLabel')}
                  </span>
                  <input
                    type="checkbox"
                    disabled={!remSettings.enabled}
                    checked={remSettings.notifyRentDue}
                    onChange={(e) => {
                      void updateReminders({ notifyRentDue: e.target.checked });
                    }}
                    className="h-4 w-4 rounded accent-indigo-600 shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 px-3.5 py-2.5 cursor-pointer min-h-[44px]">
                  <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                    {t('notifyExpiryLabel')}
                  </span>
                  <input
                    type="checkbox"
                    disabled={!remSettings.enabled}
                    checked={remSettings.notifyLeaseExpiry}
                    onChange={(e) => {
                      void updateReminders({ notifyLeaseExpiry: e.target.checked });
                    }}
                    className="h-4 w-4 rounded accent-indigo-600 shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 px-3.5 py-2.5 cursor-pointer min-h-[44px]">
                  <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                    {t('notifyEscalationLabel')}
                  </span>
                  <input
                    type="checkbox"
                    disabled={!remSettings.enabled}
                    checked={remSettings.notifyEscalation}
                    onChange={(e) => {
                      void updateReminders({ notifyEscalation: e.target.checked });
                    }}
                    className="h-4 w-4 rounded accent-indigo-600 shrink-0"
                  />
                </label>
              </div>

              <div className={`grid grid-cols-1 sm:grid-cols-3 gap-3 transition-opacity ${remSettings.enabled ? '' : 'opacity-50 pointer-events-none'}`}>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t('reminderTime')}
                  </label>
                  <input
                    type="time"
                    disabled={!remSettings.enabled}
                    value={`${String(remSettings.hour).padStart(2, '0')}:${String(remSettings.minute).padStart(2, '0')}`}
                    onChange={(e) => {
                      const [hh, mm] = e.target.value.split(':').map(Number);
                      if (Number.isFinite(hh) && Number.isFinite(mm)) {
                        void updateReminders({ hour: hh, minute: mm });
                      }
                    }}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t('rentLeadDays')}
                  </label>
                  <NumericInput
                    disabled={!remSettings.enabled}
                    emptyWhenZero={false}
                    maxValue={14}
                    placeholder="e.g. 3"
                    value={remSettings.rentLeadDays}
                    onValueChange={(val) => {
                      const clamped = Math.max(0, Math.min(14, Math.round(val)));
                      void updateReminders({ rentLeadDays: clamped });
                    }}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t('expiryLeadDays')}
                  </label>
                  <NumericInput
                    disabled={!remSettings.enabled}
                    maxValue={90}
                    placeholder="e.g. 30"
                    value={remSettings.expiryLeadDays}
                    onValueChange={(val) => {
                      const clamped = Math.max(1, Math.min(90, Math.round(val || 30)));
                      void updateReminders({ expiryLeadDays: clamped });
                    }}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                  />
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isNativeNotificationsPlatform() ? t('nativeReminderHint') : t('webReminderHint')}
              </p>

              {remFeedback === 'denied' && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400 animate-shake">
                  Notification permission is blocked on this device. Allow notifications in Android Settings to enable scheduled alerts.
                </p>
              )}
            </div>

            {/* WhatsApp Rent Reminders Configuration */}
            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
              <div>
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  {t('whatsappTitle')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t('whatsappSub')}
                </p>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 cursor-pointer min-h-[48px]">
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {t('enableWhatsappLabel')}
                </span>
                <input
                  type="checkbox"
                  checked={waSettings.enabled}
                  onChange={(e) => updateWaSettings({ enabled: e.target.checked })}
                  className="h-5 w-5 rounded accent-emerald-600 shrink-0"
                />
              </label>

              <div className={`space-y-2 transition-opacity ${waSettings.enabled ? '' : 'opacity-50 pointer-events-none'}`}>
                <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 px-3.5 py-2.5 cursor-pointer min-h-[44px]">
                  <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                    {t('waIncludeDueLabel')}
                  </span>
                  <input
                    type="checkbox"
                    disabled={!waSettings.enabled}
                    checked={waSettings.includeDueNotice}
                    onChange={(e) => updateWaSettings({ includeDueNotice: e.target.checked })}
                    className="h-4 w-4 rounded accent-emerald-600 shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 px-3.5 py-2.5 cursor-pointer min-h-[44px]">
                  <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                    {t('waIncludeThanksLabel')}
                  </span>
                  <input
                    type="checkbox"
                    disabled={!waSettings.enabled}
                    checked={waSettings.includeReceiptThanks}
                    onChange={(e) => updateWaSettings({ includeReceiptThanks: e.target.checked })}
                    className="h-4 w-4 rounded accent-emerald-600 shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 px-3.5 py-2.5 cursor-pointer min-h-[44px]">
                  <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                    {t('waIncludeGstLabel')}
                  </span>
                  <input
                    type="checkbox"
                    disabled={!waSettings.enabled}
                    checked={waSettings.includeGstNote}
                    onChange={(e) => updateWaSettings({ includeGstNote: e.target.checked })}
                    className="h-4 w-4 rounded accent-emerald-600 shrink-0"
                  />
                </label>

                <div className="pt-1 space-y-1">
                  <label htmlFor="wa-custom-note" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t('waCustomNoteLabel')}
                  </label>
                  <input
                    id="wa-custom-note"
                    type="text"
                    disabled={!waSettings.enabled}
                    maxLength={180}
                    placeholder="Optional UPI ID or payment instruction"
                    value={waSettings.customFooter}
                    onChange={(e) => updateWaSettings({ customFooter: e.target.value })}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <h2 className="text-lg font-bold">Appearance &amp; Readability</h2>
              <div className="flex flex-wrap gap-2">
                {(['light', 'dark', 'system'] as ThemeMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTheme(m)}
                    className={`min-h-[44px] px-4 py-2 rounded-xl border text-sm font-medium capitalize ${
                      theme === m
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2.5 pt-2 text-sm">
                <input
                  type="checkbox"
                  checked={largeText}
                  onChange={(e) => setLargeText(e.target.checked)}
                  className="h-4 w-4 rounded accent-indigo-600"
                />
                Large text mode (improved legibility)
              </label>
            </div>

            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Lock className="w-4 h-4 text-indigo-600" />
                App PIN Lock &amp; Session Timeout
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Protect sensitive Aadhaar/tenant screens when sharing your phone.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  placeholder="Enter 4–8 digit PIN"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  className="min-h-[44px] w-44 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
                />
                <button
                  type="button"
                  onClick={() => {
                    const pinErr = validatePin(newPin);
                    if (pinErr) {
                      setError(pinErr);
                      return;
                    }
                    setAppPin(newPin.trim());
                    setNewPin('');
                    flash('App PIN lock enabled on this device.');
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white btn-press"
                >
                  <Check className="w-4 h-4" />
                  {hasPin ? 'Update PIN' : 'Set PIN'}
                </button>
                {hasPin && (
                  <>
                    <button
                      type="button"
                      onClick={lockAppNow}
                      className="min-h-[44px] rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/40 px-4 py-2 text-sm font-semibold text-indigo-700 dark:text-indigo-300 btn-press"
                    >
                      {t('lockNow')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAppPin(null);
                        flash('App PIN lock removed.');
                      }}
                      className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium btn-press"
                    >
                      Remove PIN
                    </button>
                  </>
                )}
              </div>

              {hasPin && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t('autoLockLabel')}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[0, 2, 5, 15].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setAutoLockMinutes(mins)}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border transition-colors ${
                          autoLockMinutes === mins
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {mins === 0 ? 'Off' : `${mins}m`}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <h2 className="text-lg font-bold">Install Application</h2>
              <PWAInstallButton />
            </div>
          </div>
      )}

      {showNewBuilding && (
        <CreateBuildingModal
          name={newBldName}
          setName={setNewBldName}
          address={newBldAddr}
          setAddress={setNewBldAddr}
          floors={newBldFloors}
          setFloors={setNewBldFloors}
          city={newBldCity}
          setCity={setNewBldCity}
          copyOwner={copyOwner}
          setCopyOwner={setCopyOwner}
          creating={creatingBuilding}
          error={error}
          onClose={() => setShowNewBuilding(false)}
          onSubmit={handleCreateBuilding}
        />
      )}

      {assignModalUser && isSuperAdmin && (
        <ModalShell
          onClose={() => {
            setSavingAssign(false);
            setAssignModalUser(null);
          }}
          title="Assign Properties"
          subtitle={`${assignModalUser.displayName} · ${assignModalUser.email}`}
          maxWidthClass="sm:max-w-lg"
          footer={
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={savingAssign}
                onClick={() => {
                  setSavingAssign(false);
                  setAssignModalUser(null);
                }}
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium btn-press"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingAssign}
                onClick={async () => {
                  if (!assignModalUser) return;
                  setSavingAssign(true);
                  try {
                    const list = Object.entries(assignDraft).map(([buildingId, role]) => ({
                      buildingId,
                      role,
                    }));
                    await setUserBuildingAssignments(
                      {
                        uid: assignModalUser.uid,
                        email: assignModalUser.email,
                        displayName: assignModalUser.displayName,
                      },
                      list
                    );
                    flash(
                      list.length > 0
                        ? `Assigned ${list.length} propert${list.length === 1 ? 'y' : 'ies'} to ${assignModalUser.displayName}.`
                        : `Removed property assignments for ${assignModalUser.displayName}.`
                    );
                    setAssignModalUser(null);
                  } catch (err) {
                    setError((err as Error).message || 'Could not save property assignments.');
                  } finally {
                    setSavingAssign(false);
                  }
                }}
                className="min-h-[44px] rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60 btn-press"
              >
                {savingAssign
                  ? 'Saving…'
                  : assignModalUser.wasPending
                  ? `Approve & Assign (${Object.keys(assignDraft).length})`
                  : `Save Assignments (${Object.keys(assignDraft).length})`}
              </button>
            </div>
          }
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select which properties this user owns or assists on:
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const all: Record<string, MemberRole> = {};
                    for (const b of buildings) all[b.id] = 'admin';
                    setAssignDraft(all);
                  }}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  All Owners
                </button>
                <button
                  type="button"
                  onClick={() => setAssignDraft({})}
                  className="text-xs font-medium text-slate-500 hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>

            {buildings.map((b) => {
              const assignedRole = assignDraft[b.id];
              const isChecked = Boolean(assignedRole);
              const otherOwners = (buildingMembersMap[b.id] || [])
                .filter((m) => m.uid !== user?.uid && m.uid !== assignModalUser.uid && m.role === 'admin')
                .map((m) => m.displayName);

              return (
                <div
                  key={b.id}
                  className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                    isChecked
                      ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/30'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => {
                        setAssignDraft((prev) => {
                          const next = { ...prev };
                          if (e.target.checked) next[b.id] = 'admin';
                          else delete next[b.id];
                          return next;
                        });
                      }}
                      className="mt-0.5 h-4 w-4 rounded accent-indigo-600"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {b.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {b.floors} floor{b.floors === 1 ? '' : 's'}
                        {otherOwners.length > 0 ? ` · Co-owners: ${otherOwners.join(', ')}` : ''}
                      </p>
                    </div>
                  </label>

                  {isChecked && (
                    <div className="pl-7 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setAssignDraft((prev) => ({ ...prev, [b.id]: 'admin' }))
                        }
                        className={`min-h-[36px] flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                          assignedRole === 'admin'
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        Property Owner
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setAssignDraft((prev) => ({ ...prev, [b.id]: 'user' }))
                        }
                        className={`min-h-[36px] flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                          assignedRole === 'user'
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        Team Helper
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </ModalShell>
      )}

      {buildingToDelete && isSuperAdmin && (
        <ModalShell
          onClose={() => setBuildingToDelete(null)}
          closeDisabled={deletingBuilding}
          maxWidthClass="sm:max-w-md"
          title={
            <h2 className="text-lg font-bold text-red-700 dark:text-red-400">
              Delete Building?
            </h2>
          }
          subtitle={buildingToDelete.name}
          footer={
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingBuilding}
                onClick={() => setBuildingToDelete(null)}
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium btn-press"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingBuilding}
                onClick={async () => {
                  if (!buildingToDelete) return;
                  setDeletingBuilding(true);
                  try {
                    const deletedName = buildingToDelete.name;
                    await deleteBuilding(buildingToDelete.id);
                    setBuildingToDelete(null);
                    flash(`Deleted ${deletedName} and all its records.`);
                  } catch (err) {
                    setError((err as Error).message || 'Could not delete building.');
                  } finally {
                    setDeletingBuilding(false);
                  }
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-5 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60 btn-press"
              >
                <Trash2 className="w-4 h-4" />
                {deletingBuilding ? 'Deleting…' : 'Yes, Delete Building'}
              </button>
            </div>
          }
        >
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            This will permanently delete <strong>{buildingToDelete.name}</strong> along with all its shops, tenants, agreements, payment records, templates, and owner assignments. This cannot be undone.
          </p>
        </ModalShell>
      )}
    </div>
  );
};

interface CreateBuildingModalProps {
  name: string;
  setName: (v: string) => void;
  address: string;
  setAddress: (v: string) => void;
  floors: number;
  setFloors: (v: number) => void;
  city: string;
  setCity: (v: string) => void;
  copyOwner: boolean;
  setCopyOwner: (v: boolean) => void;
  creating: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const CreateBuildingModal: React.FC<CreateBuildingModalProps> = ({
  name,
  setName,
  address,
  setAddress,
  floors,
  setFloors,
  city,
  setCity,
  copyOwner,
  setCopyOwner,
  creating,
  error,
  onClose,
  onSubmit,
}) => (
  <ModalShell
    onClose={onClose}
    title="Add New Building"
    subtitle="Create a separate commercial property"
    maxWidthClass="sm:max-w-md"
    footer={
      <div className="flex justify-end gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium btn-press"
        >
          Cancel
        </button>
        <button
          type="submit"
          form="create-building-form"
          disabled={creating}
          className="min-h-[44px] rounded-xl bg-gradient-to-r from-indigo-600 to-rose-500 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60 btn-press"
        >
          {creating ? 'Creating…' : 'Create Building'}
        </button>
      </div>
    }
  >
    <form id="create-building-form" onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="space-y-1">
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Building Name *
        </label>
        <input
          type="text"
          required
          placeholder="Enter building name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
        />
      </div>
      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Address *
          </label>
          <span className="text-[10px] text-slate-400">Allowed: , . - / # ( ) &amp; &apos; : ;</span>
        </div>
        <input
          type="text"
          required
          placeholder="Street, Locality, City"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Floors (1–100) *
          </label>
          <NumericInput
            required
            maxValue={100}
            placeholder="e.g. 2"
            value={floors}
            onValueChange={setFloors}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num"
          />
        </div>
        <div className="space-y-1">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Execution City *
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Secunderabad"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
          />
        </div>
      </div>
      <label className="inline-flex items-center gap-2 text-xs font-medium">
        <input
          type="checkbox"
          checked={copyOwner}
          onChange={(e) => setCopyOwner(e.target.checked)}
          className="h-4 w-4 rounded accent-indigo-600"
        />
        Copy Owner Profile from active building
      </label>

      {error && (
        <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl p-2.5 animate-shake">
          {error}
        </p>
      )}
    </form>
  </ModalShell>
);
