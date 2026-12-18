import React, { useEffect, useMemo, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { AppLoadingSplash } from './components/AppLoadingSplash';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  Layout,
  type AttentionItem,
  type QuickActionKind,
  type SettingsSectionTarget,
} from './components/Layout';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { DataProvider, useData } from './contexts/DataContext';
import { I18nProvider } from './contexts/I18nContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { AgreementsScreen, type AgreementsViewMode } from './screens/AgreementsScreen';
import { AgreementWizardModal } from './screens/AgreementWizardModal';
import { AuthScreen, PinLockScreen } from './screens/AuthScreen';
import { HomeScreen } from './screens/HomeScreen';
import { PremiseScreen } from './screens/PremiseScreen';
import { CreateBuildingModal, SettingsScreen } from './screens/SettingsScreen';
import { TenantsScreen } from './screens/TenantsScreen';
import type { Agreement, NavTab } from './types';
import {
  addOneDayISO,
  calculateLeaseEndDate,
  currentMonthISO,
  daysUntil,
  formatINR,
  isEscalationDueSoon,
  numberToIndianWords,
  todayISO,
} from './utils/indianFormat';
import { loadReminderSettings, syncScheduledReminders } from './utils/notifications';
import {
  getMissingBuildingFields,
  getMissingBuildingInfoFields,
  getMissingOwnerProfileFields,
  validateAddress,
  validateLegalName,
  validatePersonName,
} from './utils/validation';

const AppShell: React.FC = () => {
  const { accessState, pinLocked } = useAuth();

  if (accessState !== 'approved') {
    return <AuthScreen />;
  }

  if (pinLocked) {
    return <PinLockScreen />;
  }

  return (
    <DataProvider>
      <AuthenticatedWorkspace />
    </DataProvider>
  );
};

const AuthenticatedWorkspace: React.FC = () => {
  const { loading, loadingProgress, loadingStage } = useData();
  if (loading) {
    return <AppLoadingSplash progress={loadingProgress} stage={loadingStage} />;
  }
  return <AuthenticatedWorkspaceReady />;
};

const AuthenticatedWorkspaceReady: React.FC = () => {
  const { building, shops, tenants, agreements, payments, createBuilding } = useData();
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [settingsSection, setSettingsSection] = useState<SettingsSectionTarget>('menu');
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [selectedAgreementId, setSelectedAgreementId] = useState<string | null>(null);
  const [agreementsViewMode, setAgreementsViewMode] = useState<AgreementsViewMode>('list');

  // Quick Create Signals for screen modals
  const [shopCreateSignal, setShopCreateSignal] = useState(0);
  const [tenantCreateSignal, setTenantCreateSignal] = useState(0);
  const [templateCreateSignal, setTemplateCreateSignal] = useState(0);

  // Global Create Building Modal (from Top Switcher or Quick Create '+')
  const [showNewBuilding, setShowNewBuilding] = useState(false);
  const [newBldName, setNewBldName] = useState('');
  const [newBldAddr, setNewBldAddr] = useState('');
  const [newBldFloors, setNewBldFloors] = useState(0);
  const [newBldCity, setNewBldCity] = useState(building?.defaults.executionPlace || '');
  const [copyOwner, setCopyOwner] = useState(true);
  const [creatingBuilding, setCreatingBuilding] = useState(false);
  const [buildingError, setBuildingError] = useState('');

  const clearCreateSignals = () => {
    setShopCreateSignal(0);
    setTenantCreateSignal(0);
    setTemplateCreateSignal(0);
  };

  // Wizard Modal State
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardInitial, setWizardInitial] = useState<Partial<Agreement> | null>(null);
  const [wizardEditingId, setWizardEditingId] = useState<string | undefined>(undefined);
  const [wizardPreselectedShopId, setWizardPreselectedShopId] = useState<string | undefined>(undefined);
  const [wizardRenewingId, setWizardRenewingId] = useState<string | undefined>(undefined);

  // Keep latest navigation state in ref for Android hardware Back button
  const navStateRef = useRef({
    wizardOpen,
    showNewBuilding,
    selectedShopId,
    selectedAgreementId,
    activeTab,
    agreementsViewMode,
    settingsSection,
  });
  navStateRef.current = {
    wizardOpen,
    showNewBuilding,
    selectedShopId,
    selectedAgreementId,
    activeTab,
    agreementsViewMode,
    settingsSection,
  };

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let handlePromise: Promise<{ remove: () => Promise<void> }> | null = null;
    try {
      handlePromise = CapacitorApp.addListener('backButton', () => {
        const s = navStateRef.current;
        if (s.wizardOpen) {
          setWizardOpen(false);
          return;
        }
        if (s.showNewBuilding) {
          setShowNewBuilding(false);
          return;
        }
        if (s.selectedShopId) {
          setSelectedShopId(null);
          return;
        }
        if (s.selectedAgreementId) {
          setSelectedAgreementId(null);
          return;
        }
        if (s.activeTab === 'agreements' && s.agreementsViewMode !== 'list') {
          setAgreementsViewMode('list');
          return;
        }
        if (s.activeTab === 'settings' && s.settingsSection !== 'menu') {
          setSettingsSection('menu');
          return;
        }
        if (s.activeTab !== 'home') {
          setActiveTab('home');
          return;
        }
        CapacitorApp.exitApp();
      });
    } catch {
      // Ignore outside Capacitor runtime
    }
    return () => {
      if (handlePromise) {
        handlePromise.then((h) => h.remove()).catch(() => {});
      }
    };
  }, []);

  // Offline phone reminder scheduling (native Android local alarms)
  useEffect(() => {
    const runSync = () => {
      const settings = loadReminderSettings();
      void syncScheduledReminders({
        agreements,
        shops,
        tenants,
        payments,
        buildingName: building?.name || 'ShopLease',
        settings,
      });
    };
    runSync();
    window.addEventListener('shoplease-sync-reminders', runSync);
    return () => window.removeEventListener('shoplease-sync-reminders', runSync);
  }, [agreements, shops, tenants, payments, building]);

  const attentionItems = useMemo<AttentionItem[]>(() => {
    const items: AttentionItem[] = [];
    const missingProfile = getMissingBuildingFields(building);
    if (building && missingProfile.length > 0) {
      items.push({
        id: 'profile-incomplete',
        kind: 'profile',
        title: `Owner & building profile incomplete (${missingProfile.length})`,
        subtitle: `Missing: ${missingProfile.slice(0, 3).join(', ')}${missingProfile.length > 3 ? '…' : ''}`,
      });
    }

    const thisMonth = currentMonthISO();
    const todayDay = new Date().getDate();

    for (const agr of agreements) {
      if (agr.status !== 'active') continue;
      const shop = shops.find((s) => s.id === agr.shopId);
      const tenant = tenants.find((t) => t.id === agr.tenantId);
      const label = `Shop ${shop?.number || '—'} (${tenant?.name || 'Tenant'})`;

      const daysLeft = daysUntil(agr.endDate);
      if (daysLeft <= 60) {
        items.push({
          id: `exp-${agr.id}`,
          kind: 'expiring',
          title: `${label} ${daysLeft < 0 ? 'expired' : `expires in ${daysLeft}d`}`,
          subtitle: 'Review or generate a Renewal Addendum',
          agreementId: agr.id,
        });
      }

      if (isEscalationDueSoon(agr)) {
        items.push({
          id: `esc-${agr.id}`,
          kind: 'escalation',
          title: `${label} escalation due soon`,
          subtitle: `+${agr.escalationPct}% every ${agr.escalationYears} yr cycle`,
          agreementId: agr.id,
        });
      }

      const due = agr.rent + (agr.addons.furniture ? agr.hireRent : 0);
      const paid = payments
        .filter((p) => p.agreementId === agr.id && p.month === thisMonth)
        .reduce((s, p) => s + p.received, 0);
      if (todayDay > agr.dueDay && paid < due) {
        items.push({
          id: `due-${agr.id}`,
          kind: 'overdue',
          title: `${label} rent overdue`,
          subtitle: `Pending ${formatINR(Math.max(0, due - paid))} for ${thisMonth}`,
          agreementId: agr.id,
        });
      }
    }

    return items;
  }, [building, shops, tenants, agreements, payments]);

  const openNewWizard = (shopId?: string) => {
    setWizardInitial(null);
    setWizardEditingId(undefined);
    setWizardPreselectedShopId(shopId);
    setWizardRenewingId(undefined);
    setWizardOpen(true);
  };

  const openEditWizard = (agr: Agreement) => {
    setWizardInitial(agr);
    setWizardEditingId(agr.id);
    setWizardPreselectedShopId(undefined);
    setWizardRenewingId(undefined);
    setWizardOpen(true);
  };

  const openRenewWizard = (agr: Agreement) => {
    const isAlreadyPreparedDraft = agr.status === 'draft' && Boolean(agr.renewedFrom);
    let prepared = agr;
    if (!isAlreadyPreparedDraft) {
      const nextStart = addOneDayISO(agr.endDate);
      const nextEnd = calculateLeaseEndDate(nextStart, agr.termYears);
      const nextRent = Math.round(agr.rent * (1 + (agr.escalationPct || 0) / 100));
      const nextHireRent = agr.addons.furniture
        ? Math.round(agr.hireRent * (1 + (agr.hireEscalationPct || 0) / 100))
        : 0;
      const renewalSelectedIds = agr.addons.furniture ? ['addendum', 'hire'] : ['addendum'];
      prepared = {
        ...agr,
        status: 'draft',
        leaseTemplateId: 'addendum',
        executionDate: todayISO(),
        startDate: nextStart,
        endDate: nextEnd,
        rent: nextRent,
        rentInWords: numberToIndianWords(nextRent),
        hireRent: nextHireRent,
        customFieldValues: {
          ...(agr.customFieldValues || {}),
          selected_template_ids: renewalSelectedIds.join(','),
          ...(nextHireRent > 0 ? { hire_rent_in_words: numberToIndianWords(nextHireRent) } : {}),
        },
        version: agr.version + 1,
        renewedFrom: agr.id,
      };
    }
    setWizardInitial(prepared);
    setWizardEditingId(undefined);
    setWizardPreselectedShopId(prepared.shopId);
    setWizardRenewingId(prepared.renewedFrom || agr.id);
    setWizardOpen(true);
  };

  const openDuplicateWizard = (agr: Agreement) => {
    setWizardInitial(agr);
    setWizardEditingId(undefined);
    setWizardPreselectedShopId(agr.shopId);
    setWizardRenewingId(undefined);
    setWizardOpen(true);
  };

  const handleQuickAction = (action: QuickActionKind) => {
    if (action === 'agreement') {
      openNewWizard();
    } else if (action === 'shop') {
      setSelectedShopId(null);
      setActiveTab('premise');
      setShopCreateSignal((n) => n + 1);
    } else if (action === 'tenant') {
      setActiveTab('tenants');
      setTenantCreateSignal((n) => n + 1);
    } else if (action === 'template') {
      setSelectedAgreementId(null);
      setAgreementsViewMode('templates');
      setActiveTab('agreements');
      setTemplateCreateSignal((n) => n + 1);
    } else if (action === 'building') {
      setBuildingError('');
      setNewBldName('');
      setNewBldAddr('');
      setNewBldFloors(0);
      setNewBldCity(building?.defaults.executionPlace || '');
      setShowNewBuilding(true);
    }
  };

  const missingPropertyCount =
    getMissingBuildingInfoFields(building).length + getMissingOwnerProfileFields(building).length;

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
      setBuildingError(firstErr);
      return;
    }
    setCreatingBuilding(true);
    setBuildingError('');
    try {
      await createBuilding({
        name: newBldName.trim(),
        address: newBldAddr.trim(),
        floors: Math.max(1, Math.round(newBldFloors)),
        executionPlace: newBldCity.trim(),
        copyOwnerFromActive: copyOwner,
      });
      setShowNewBuilding(false);
    } catch (err) {
      setBuildingError((err as Error).message || 'Could not create building.');
    } finally {
      setCreatingBuilding(false);
    }
  };

  const openTemplatesInAgreements = () => {
    clearCreateSignals();
    setSelectedAgreementId(null);
    setAgreementsViewMode('templates');
    setActiveTab('agreements');
  };

  return (
    <Layout
      activeTab={activeTab}
      activeAgreementsMode={agreementsViewMode}
      activeSettingsSection={settingsSection}
      missingPropertyCount={missingPropertyCount}
      onSelectTab={(tab) => {
        clearCreateSignals();
        setActiveTab(tab);
        if (tab !== 'premise') setSelectedShopId(null);
        if (tab !== 'agreements') setSelectedAgreementId(null);
        else setAgreementsViewMode('list');
      }}
      onOpenTemplates={openTemplatesInAgreements}
      onOpenSettingsSection={(sec) => {
        clearCreateSignals();
        setSettingsSection(sec);
        setActiveTab('settings');
      }}
      onQuickAction={handleQuickAction}
      attentionItems={attentionItems}
      onResolveAttention={(item) => {
        clearCreateSignals();
        if (item.kind === 'profile') {
          const ownerMissing = getMissingOwnerProfileFields(building);
          const bldMissing = getMissingBuildingInfoFields(building);
          setSettingsSection(ownerMissing.length === 0 && bldMissing.length > 0 ? 'buildings' : 'owner');
          setActiveTab('settings');
        } else if (item.agreementId) {
          setAgreementsViewMode('list');
          setSelectedAgreementId(item.agreementId);
          setActiveTab('agreements');
        }
      }}
    >
      {activeTab === 'home' && (
        <HomeScreen
          onNewAgreement={openNewWizard}
          onOpenShop={(shopId) => {
            clearCreateSignals();
            setSelectedShopId(shopId);
            setActiveTab('premise');
          }}
          onNavigate={(tab) => {
            clearCreateSignals();
            if (tab === 'agreements') setAgreementsViewMode('list');
            setActiveTab(tab);
          }}
          onOpenLedger={() => {
            clearCreateSignals();
            setSelectedAgreementId(null);
            setAgreementsViewMode('ledger');
            setActiveTab('agreements');
          }}
          onOpenTemplates={openTemplatesInAgreements}
          onOpenSettingsSection={(sec) => {
            clearCreateSignals();
            setSettingsSection(sec);
            setActiveTab('settings');
          }}
        />
      )}

      {activeTab === 'premise' && (
        <PremiseScreen
          selectedShopId={selectedShopId}
          onSelectShop={setSelectedShopId}
          onNewAgreementForShop={(shopId) => openNewWizard(shopId)}
          onOpenAgreement={(agrId) => {
            clearCreateSignals();
            setAgreementsViewMode('list');
            setSelectedAgreementId(agrId);
            setActiveTab('agreements');
          }}
          onEditAgreement={openEditWizard}
          onRenewAgreement={openRenewWizard}
          openCreateSignal={shopCreateSignal}
          onConsumeCreateSignal={() => setShopCreateSignal(0)}
        />
      )}

      {activeTab === 'tenants' && (
        <TenantsScreen
          onOpenAgreement={(agrId) => {
            clearCreateSignals();
            setAgreementsViewMode('list');
            setSelectedAgreementId(agrId);
            setActiveTab('agreements');
          }}
          openCreateSignal={tenantCreateSignal}
          onConsumeCreateSignal={() => setTenantCreateSignal(0)}
        />
      )}

      {activeTab === 'agreements' && (
        <AgreementsScreen
          selectedAgreementId={selectedAgreementId}
          onSelectAgreement={setSelectedAgreementId}
          viewMode={agreementsViewMode}
          onChangeViewMode={setAgreementsViewMode}
          openCreateTemplateSignal={templateCreateSignal}
          onConsumeCreateTemplateSignal={() => setTemplateCreateSignal(0)}
          onNewAgreement={() => openNewWizard()}
          onEditAgreement={openEditWizard}
          onRenewAgreement={openRenewWizard}
          onDuplicateAgreement={openDuplicateWizard}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsScreen
          activeSection={settingsSection}
          onChangeSection={setSettingsSection}
          openCreateTemplateSignal={templateCreateSignal}
          onConsumeCreateTemplateSignal={() => setTemplateCreateSignal(0)}
          onOpenTemplatesInAgreements={openTemplatesInAgreements}
        />
      )}

      {wizardOpen && (
        <AgreementWizardModal
          initialAgreement={wizardInitial}
          editingId={wizardEditingId}
          preselectedShopId={wizardPreselectedShopId}
          renewingOldId={wizardRenewingId}
          onClose={() => setWizardOpen(false)}
          onSaved={(savedId) => {
            setWizardOpen(false);
            setAgreementsViewMode('list');
            setSelectedAgreementId(savedId);
            setActiveTab('agreements');
          }}
          onGoToSettings={() => {
            setSettingsSection('owner');
            setActiveTab('settings');
          }}
          onModifyExisting={openEditWizard}
          onRenewExisting={openRenewWizard}
        />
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
          error={buildingError}
          onClose={() => setShowNewBuilding(false)}
          onSubmit={handleCreateBuilding}
        />
      )}
    </Layout>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <I18nProvider>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </I18nProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
