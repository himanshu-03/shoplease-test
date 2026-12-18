import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_BUILDING_ID,
  LIMITS,
  type AccessRequest,
  type Agreement,
  type AuditEvent,
  type Building,
  type LegalTemplate,
  type Member,
  type MemberRole,
  type Payment,
  type Shop,
  type TemplateCustomField,
  type TemplateVersion,
  type Tenant,
} from '../types';
import {
  DEFAULT_ADDENDUM_TEMPLATE,
  DEFAULT_HIRE_TEMPLATE,
  DEFAULT_LEASE_TEMPLATE,
} from '../utils/templates';
import { todayISO } from '../utils/indianFormat';
import { useAuth } from './AuthContext';

export interface CreateBuildingInput {
  name: string;
  address: string;
  floors: number;
  executionPlace?: string;
  copyOwnerFromActive?: boolean;
}

export interface BuildingAssignmentInput {
  buildingId: string;
  role: MemberRole;
}

interface DataContextValue {
  loading: boolean;
  loadingProgress: number;
  loadingStage: string;
  hasPendingWrites: boolean;
  buildings: Building[];
  activeBuildingId: string;
  building: Building | null;
  shops: Shop[];
  tenants: Tenant[];
  agreements: Agreement[];
  templates: LegalTemplate[];
  payments: Payment[];
  members: Member[];
  requests: AccessRequest[];
  buildingMembersMap: Record<string, Member[]>;
  auditEvents: AuditEvent[];
  auditLoading: boolean;

  switchBuilding: (buildingId: string) => void;
  fetchBuildingAuditEvents: (targetBuildingId?: string) => Promise<AuditEvent[]>;
  createBuilding: (input: CreateBuildingInput) => Promise<string>;
  saveBuilding: (patch: Pick<Building, 'name' | 'address' | 'floors' | 'ownerProfile' | 'defaults'>) => Promise<void>;
  deleteBuilding: (buildingId: string) => Promise<void>;
  saveShop: (shop: Omit<Shop, 'id' | 'buildingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  deleteShop: (shopId: string) => Promise<void>;
  saveTenant: (tenant: Omit<Tenant, 'id' | 'buildingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  deleteTenant: (tenantId: string) => Promise<void>;
  saveAgreement: (agreement: Omit<Agreement, 'id' | 'buildingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  deleteAgreement: (agreementId: string) => Promise<void>;
  saveTemplate: (
    tpl: Omit<LegalTemplate, 'buildingId' | 'updatedBy' | 'updatedAt'>,
    note?: string
  ) => Promise<void>;
  deleteTemplate: (templateId: string) => Promise<void>;
  fetchTemplateVersions: (templateId: string) => Promise<TemplateVersion[]>;
  restoreTemplateVersion: (templateId: string, version: TemplateVersion) => Promise<void>;
  savePayment: (payment: Omit<Payment, 'id' | 'buildingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  deletePayment: (paymentId: string) => Promise<void>;

  approveRequest: (req: AccessRequest, role: MemberRole) => Promise<void>;
  rejectRequest: (reqUid: string) => Promise<void>;
  setUserBuildingAssignments: (
    targetUser: { uid: string; email: string; displayName: string },
    assignments: BuildingAssignmentInput[],
    options?: { reject?: boolean }
  ) => Promise<void>;
  updateMemberRole: (memberUid: string, role: MemberRole) => Promise<void>;
  removeMember: (memberUid: string) => Promise<void>;
  deleteUserRecord: (targetUid: string) => Promise<void>;
  refreshDirectory: () => Promise<void>;

  exportBackupJson: () => string;
  restoreBackupJson: (jsonText: string) => Promise<{ shops: number; tenants: number; agreements: number }>;
  resetAllBuildingData: () => Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

const clip = (val: string, max: number) => (val ?? '').trim().slice(0, max);

function cleanCustomFields(fields: TemplateCustomField[] | undefined): TemplateCustomField[] {
  if (!Array.isArray(fields)) return [];
  return fields.slice(0, 25).map((cf) => ({
    key: clip(cf.key, 40).replace(/[^a-zA-Z0-9_]/g, '_'),
    label: clip(cf.label, 80),
    inputType: cf.inputType === 'number' || cf.inputType === 'date' ? cf.inputType : 'text',
    required: Boolean(cf.required),
  }));
}

function cleanCustomFieldValues(values: Record<string, string> | undefined): Record<string, string> {
  if (!values || typeof values !== 'object') return {};
  const out: Record<string, string> = {};
  const entries = Object.entries(values).slice(0, 30);
  for (const [k, v] of entries) {
    const cleanKey = clip(k, 40);
    if (cleanKey) {
      out[cleanKey] = clip(String(v ?? ''), 400);
    }
  }
  return out;
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  const {
    user,
    accessState,
    isAdmin,
    isSuperAdmin,
    userBuildings,
    activeBuildingId,
    switchBuilding,
  } = useAuth();

  const [buildingsLoaded, setBuildingsLoaded] = useState(false);
  const [readyMap, setReadyMap] = useState({
    building: false,
    shops: false,
    tenants: false,
    agreements: false,
    templates: false,
    payments: false,
  });
  const [hasPendingWrites, setHasPendingWrites] = useState(false);

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [building, setBuilding] = useState<Building | null>(null);
  const [shops, setShops] = useState<Shop[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [templates, setTemplates] = useState<LegalTemplate[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [globalRequests, setGlobalRequests] = useState<AccessRequest[]>([]);
  const [legacyRequests, setLegacyRequests] = useState<AccessRequest[]>([]);
  const [buildingMembersMap, setBuildingMembersMap] = useState<Record<string, Member[]>>({});
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const uid = user?.uid || '';
  const isApproved = accessState === 'approved' && Boolean(uid);
  const activeBuildingIdRef = useRef(activeBuildingId);
  activeBuildingIdRef.current = activeBuildingId;

  const userBuildingIdsKey = useMemo(
    () =>
      userBuildings
        .map((b) => b.buildingId)
        .filter(Boolean)
        .sort()
        .join('|'),
    [userBuildings]
  );

  // Discover accessible buildings for switcher
  useEffect(() => {
    if (!isApproved || !uid) {
      setBuildings([]);
      setBuildingsLoaded(false);
      return;
    }

    setBuildingsLoaded(false);

    if (isSuperAdmin) {
      const unsub = onSnapshot(
        query(collection(db, 'buildings'), limit(50)),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Building, 'id'>) }));
          list.sort((a, b) => {
            if (a.id === DEFAULT_BUILDING_ID) return -1;
            if (b.id === DEFAULT_BUILDING_ID) return 1;
            return a.name.localeCompare(b.name);
          });
          setBuildings(list);
          if (list.length > 0 && !list.some((b) => b.id === activeBuildingIdRef.current)) {
            switchBuilding(list[0].id);
          }
          setBuildingsLoaded(true);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'buildings')
      );
      return unsub;
    }

    // Non-SuperAdmin approved owner/member: strictly load ONLY buildings assigned in /users/{uid}/buildings
    let cancelled = false;
    async function loadAssignedBuildings() {
      const ids = userBuildingIdsKey ? userBuildingIdsKey.split('|').filter(Boolean) : [];
      if (ids.length === 0) {
        if (!cancelled) {
          setBuildings([]);
          setBuildingsLoaded(true);
        }
        return;
      }
      const fetched: Building[] = [];
      await Promise.all(
        ids.map(async (id) => {
          try {
            const bSnap = await getDoc(doc(db, 'buildings', id));
            if (bSnap.exists()) {
              fetched.push({ id: bSnap.id, ...(bSnap.data() as Omit<Building, 'id'>) });
            }
          } catch {
            // Skip any building without access
          }
        })
      );
      if (cancelled) return;
      fetched.sort((a, b) => a.name.localeCompare(b.name));
      setBuildings(fetched);
      if (fetched.length > 0 && !fetched.some((b) => b.id === activeBuildingIdRef.current)) {
        switchBuilding(fetched[0].id);
      }
      setBuildingsLoaded(true);
    }

    loadAssignedBuildings();
    return () => {
      cancelled = true;
    };
  }, [isApproved, uid, isSuperAdmin, userBuildingIdsKey, switchBuilding]);

  // Subscribe to active building's collections concurrently and track live readiness
  useEffect(() => {
    setReadyMap({
      building: false,
      shops: false,
      tenants: false,
      agreements: false,
      templates: false,
      payments: false,
    });
    setBuilding(null);
    setShops([]);
    setTenants([]);
    setAgreements([]);
    setTemplates([]);
    setPayments([]);

    if (!isApproved || !uid || !activeBuildingId) {
      return;
    }

    let cancelled = false;
    const bId = activeBuildingId;
    const markReady = (key: keyof typeof readyMap) => {
      if (cancelled) return;
      setReadyMap((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
    };

    const unsubBuilding = onSnapshot(
      doc(db, 'buildings', bId),
      { includeMetadataChanges: true },
      (snap) => {
        if (cancelled) return;
        setHasPendingWrites(snap.metadata.hasPendingWrites);
        if (snap.exists()) {
          setBuilding({ id: snap.id, ...(snap.data() as Omit<Building, 'id'>) });
        } else {
          setBuilding(null);
        }
        markReady('building');
      },
      (err) => handleFirestoreError(err, OperationType.GET, `buildings/${bId}`)
    );

    const unsubShops = onSnapshot(
      query(collection(db, 'buildings', bId, 'shops'), where('buildingId', '==', bId), limit(200)),
      (snap) => {
        if (cancelled) return;
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Shop, 'id'>) }));
        list.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
        setShops(list);
        markReady('shops');
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `buildings/${bId}/shops`)
    );

    const unsubTenants = onSnapshot(
      query(collection(db, 'buildings', bId, 'tenants'), where('buildingId', '==', bId), limit(300)),
      (snap) => {
        if (cancelled) return;
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Tenant, 'id'>) }));
        list.sort((a, b) => a.name.localeCompare(b.name));
        setTenants(list);
        markReady('tenants');
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `buildings/${bId}/tenants`)
    );

    const unsubAgreements = onSnapshot(
      query(collection(db, 'buildings', bId, 'agreements'), where('buildingId', '==', bId), limit(500)),
      (snap) => {
        if (cancelled) return;
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Agreement, 'id'>) }));
        list.sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
        setAgreements(list);
        markReady('agreements');
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `buildings/${bId}/agreements`)
    );

    const unsubTemplates = onSnapshot(
      query(collection(db, 'buildings', bId, 'templates'), where('buildingId', '==', bId), limit(30)),
      (snap) => {
        if (cancelled) return;
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LegalTemplate, 'id'>) }));
        setTemplates(list);
        markReady('templates');
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `buildings/${bId}/templates`)
    );

    const unsubPayments = onSnapshot(
      query(collection(db, 'buildings', bId, 'payments'), where('buildingId', '==', bId), limit(500)),
      (snap) => {
        if (cancelled) return;
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Payment, 'id'>) }));
        list.sort((a, b) => b.month.localeCompare(a.month));
        setPayments(list);
        markReady('payments');
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `buildings/${bId}/payments`)
    );

    return () => {
      cancelled = true;
      unsubBuilding();
      unsubShops();
      unsubTenants();
      unsubAgreements();
      unsubTemplates();
      unsubPayments();
    };
  }, [isApproved, uid, activeBuildingId]);

  const activeIdSettled =
    buildings.length === 0 || buildings.some((b) => b.id === activeBuildingId);
  const collectionDoneCount =
    (readyMap.building ? 1 : 0) +
    (readyMap.shops ? 1 : 0) +
    (readyMap.tenants ? 1 : 0) +
    (readyMap.agreements ? 1 : 0) +
    (readyMap.templates ? 1 : 0) +
    (readyMap.payments ? 1 : 0);

  const loading =
    Boolean(isApproved && uid) &&
    (!buildingsLoaded ||
      (Boolean(activeBuildingId) && (!activeIdSettled || collectionDoneCount < 6)));

  const totalSteps = activeBuildingId ? 7 : 1;
  const doneSteps = (buildingsLoaded ? 1 : 0) + (activeBuildingId ? collectionDoneCount : 0);
  const loadingProgress = loading
    ? Math.min(98, 45 + Math.round((doneSteps / totalSteps) * 53))
    : 100;

  let loadingStage = 'Workspace ready';
  if (!buildingsLoaded || !activeIdSettled) {
    loadingStage = 'Loading properties…';
  } else if (activeBuildingId) {
    if (!readyMap.building) {
      loadingStage = 'Loading complex profile…';
    } else if (!readyMap.shops || !readyMap.tenants) {
      loadingStage = 'Loading shops & tenants…';
    } else if (!readyMap.agreements || !readyMap.templates) {
      loadingStage = 'Loading agreements & templates…';
    } else if (!readyMap.payments) {
      loadingStage = 'Syncing rent ledger…';
    }
  }

  // Members listener on active building (for Property Owners & Super Admin)
  useEffect(() => {
    if (!isApproved || !isAdmin || !uid || !activeBuildingId) {
      setMembers([]);
      return;
    }

    const bId = activeBuildingId;
    const unsubMembers = onSnapshot(
      query(collection(db, 'buildings', bId, 'members'), limit(100)),
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as Member));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `buildings/${bId}/members`)
    );

    return unsubMembers;
  }, [isApproved, isAdmin, uid, activeBuildingId]);

  // Activity log listener on active building (for Property Owners & Super Admin)
  useEffect(() => {
    if (!isApproved || !isAdmin || !uid || !activeBuildingId) {
      setAuditEvents([]);
      setAuditLoading(false);
      return;
    }

    setAuditLoading(true);
    const bId = activeBuildingId;
    const unsubAudit = onSnapshot(
      query(collection(db, 'buildings', bId, 'audit'), where('buildingId', '==', bId), limit(300)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditEvent, 'id'>) }));
        list.sort((a, b) => (b.at?.toMillis?.() ?? 0) - (a.at?.toMillis?.() ?? 0));
        setAuditEvents(list);
        setAuditLoading(false);
      },
      () => {
        setAuditEvents([]);
        setAuditLoading(false);
      }
    );

    return unsubAudit;
  }, [isApproved, isAdmin, uid, activeBuildingId]);

  const fetchBuildingAuditEvents = useCallback(
    async (targetBuildingId?: string): Promise<AuditEvent[]> => {
      const bId = targetBuildingId || activeBuildingId;
      if (!isApproved || !isAdmin || !uid || !bId) return [];
      const snap = await getDocs(
        query(collection(db, 'buildings', bId, 'audit'), where('buildingId', '==', bId), limit(300))
      );
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditEvent, 'id'>) }));
      list.sort((a, b) => (b.at?.toMillis?.() ?? 0) - (a.at?.toMillis?.() ?? 0));
      return list;
    },
    [isApproved, isAdmin, uid, activeBuildingId]
  );

  const recordAuditEvent = useCallback(
    async (params: {
      buildingId?: string;
      action: string;
      target: string;
      targetId: string;
      targetLabel?: string;
      summary?: string;
    }) => {
      const bId = params.buildingId || activeBuildingId;
      if (!user || !bId) return;
      try {
        await addDoc(collection(db, 'buildings', bId, 'audit'), {
          buildingId: bId,
          whoUid: user.uid,
          whoEmail: (user.email ?? '').trim().toLowerCase().slice(0, 254),
          whoName: clip(user.displayName || user.email?.split('@')[0] || 'User', 120),
          action: clip(params.action, 60) || 'updated',
          target: clip(params.target, 60) || 'record',
          targetId: clip(params.targetId || bId, 128) || bId,
          targetLabel: clip(params.targetLabel || '', 160),
          summary: clip(params.summary || '', 400),
          at: Timestamp.now(),
        });
      } catch {
        // Best-effort audit recording should never block primary mutations
      }
    },
    [user, activeBuildingId]
  );

  // Super-Admin-only global access requests + legacy building requests listener
  useEffect(() => {
    if (!isApproved || !isSuperAdmin || !uid) {
      setGlobalRequests([]);
      setLegacyRequests([]);
      return;
    }

    const unsubGlobal = onSnapshot(
      query(collection(db, 'accessRequests'), limit(200)),
      (snap) => {
        setGlobalRequests(snap.docs.map((d) => d.data() as AccessRequest));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'accessRequests')
    );

    let unsubLegacy = () => {};
    if (activeBuildingId) {
      const bId = activeBuildingId;
      unsubLegacy = onSnapshot(
        query(collection(db, 'buildings', bId, 'requests'), limit(100)),
        (snap) => {
          setLegacyRequests(snap.docs.map((d) => d.data() as AccessRequest));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `buildings/${bId}/requests`)
      );
    }

    return () => {
      unsubGlobal();
      unsubLegacy();
    };
  }, [isApproved, isSuperAdmin, uid, activeBuildingId]);

  const requests = useMemo(() => {
    if (!isSuperAdmin) return [];
    const byUid = new Map<string, AccessRequest>();
    for (const r of globalRequests) {
      byUid.set(r.uid, r);
    }
    for (const r of legacyRequests) {
      if (!byUid.has(r.uid)) {
        byUid.set(r.uid, r);
      }
    }
    return Array.from(byUid.values()).sort((a, b) =>
      (a.displayName || a.email).localeCompare(b.displayName || b.email)
    );
  }, [isSuperAdmin, globalRequests, legacyRequests]);

  const buildingIdsKey = useMemo(
    () =>
      buildings
        .map((b) => b.id)
        .sort()
        .join('|'),
    [buildings]
  );

  const refreshDirectory = useCallback(async () => {
    if (!isApproved || !isSuperAdmin || !uid) {
      setBuildingMembersMap({});
      return;
    }
    const bIds = buildingIdsKey ? buildingIdsKey.split('|').filter(Boolean) : [];
    if (bIds.length === 0) {
      setBuildingMembersMap({});
      return;
    }
    const nextMap: Record<string, Member[]> = {};
    await Promise.all(
      bIds.map(async (bId) => {
        try {
          const snap = await getDocs(query(collection(db, 'buildings', bId, 'members'), limit(100)));
          nextMap[bId] = snap.docs.map((d) => d.data() as Member);
        } catch {
          nextMap[bId] = [];
        }
      })
    );
    setBuildingMembersMap(nextMap);
  }, [isApproved, isSuperAdmin, uid, buildingIdsKey]);

  useEffect(() => {
    refreshDirectory();
  }, [refreshDirectory]);

  const createBuilding: DataContextValue['createBuilding'] = async (input) => {
    if (!user || !isSuperAdmin) {
      throw new Error('Only Super Admin can create additional properties.');
    }
    const newId = makeId('bld');
    const now = Timestamp.now();
    const copyOwner = input.copyOwnerFromActive !== false && building?.ownerProfile;
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Admin').slice(0, 120);
    const cleanName = clip(input.name, LIMITS.NAME_MAX) || 'New Complex';
    const cleanAddr = clip(input.address, LIMITS.ADDRESS_MAX) || 'Update address in Settings';
    const cleanFloors = Math.max(1, Math.min(100, Math.round(input.floors || 1)));

    try {
      await setDoc(doc(db, 'buildings', newId), {
        name: cleanName,
        address: cleanAddr,
        floors: cleanFloors,
        ownerProfile: copyOwner
          ? { ...building.ownerProfile }
          : {
              name: displayName,
              fatherName: '',
              age: 0,
              occupation: '',
              aadhaarMasked: '',
              panMasked: '',
              address: '',
              phone: '',
            },
        defaults: {
          dueDay: building?.defaults.dueDay ?? 5,
          noticeDays: building?.defaults.noticeDays ?? 0,
          escalationPct: building?.defaults.escalationPct ?? 0,
          escalationYears: building?.defaults.escalationYears ?? 2,
          gst: building?.defaults.gst ?? false,
          executionPlace: clip(input.executionPlace || building?.defaults.executionPlace || '', LIMITS.PLACE_MAX),
        },
        createdBy: user.uid,
        updatedBy: user.uid,
        createdAt: now,
        updatedAt: now,
      });

      const batch = writeBatch(db);
      batch.set(doc(db, 'buildings', newId, 'members', user.uid), {
        uid: user.uid,
        email: (user.email ?? '').trim().toLowerCase().slice(0, 254),
        displayName,
        role: 'admin',
        approvedBy: user.uid,
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'users', user.uid, 'buildings', newId), {
        uid: user.uid,
        buildingId: newId,
        buildingName: cleanName,
        role: 'admin',
        grantedBy: user.uid,
        createdAt: now,
        updatedAt: now,
      });

      const defaultSeeds: Array<{ id: string; name: string; type: LegalTemplate['type']; text: string; description: string }> = [
        { id: 'lease', name: 'Lease Deed', type: 'lease', text: DEFAULT_LEASE_TEMPLATE, description: 'Standard commercial shop lease deed' },
        { id: 'hire', name: 'Furniture Hire Agreement', type: 'hire', text: DEFAULT_HIRE_TEMPLATE, description: 'Linked fixtures & fittings hire schedule' },
        { id: 'addendum', name: 'Renewal & Rent Escalation Addendum', type: 'addendum', text: DEFAULT_ADDENDUM_TEMPLATE, description: 'Lease extension & revised rent addendum' },
      ];

      for (const seed of defaultSeeds) {
        batch.set(doc(db, 'buildings', newId, 'templates', seed.id), {
          buildingId: newId,
          name: seed.name,
          type: seed.type,
          version: 1,
          text: seed.text,
          description: seed.description,
          customFields: [],
          approved: false,
          approvedOn: '',
          updatedBy: user.uid,
          updatedAt: now,
        });
        batch.set(doc(db, 'buildings', newId, 'templates', seed.id, 'versions', 'v1'), {
          buildingId: newId,
          templateId: seed.id,
          version: 1,
          name: seed.name,
          type: seed.type,
          text: seed.text,
          description: seed.description,
          customFields: [],
          approved: false,
          approvedOn: '',
          note: 'Initial built-in template',
          savedBy: user.uid,
          savedByEmail: (user.email ?? '').slice(0, 254),
          savedAt: now,
        });
      }

      await batch.commit();
      await recordAuditEvent({
        buildingId: newId,
        action: 'created',
        target: 'building',
        targetId: newId,
        targetLabel: cleanName,
        summary: `Created premise "${cleanName}" (${cleanFloors} floor${cleanFloors === 1 ? '' : 's'})`,
      });
      switchBuilding(newId);
      void refreshDirectory();
      return newId;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `buildings/${newId}`);
    }
  };

  const saveBuilding: DataContextValue['saveBuilding'] = async (patch) => {
    if (!user || !activeBuildingId) return;
    const bId = activeBuildingId;
    const bRef = doc(db, 'buildings', bId);
    const prev = building;
    const cleanName = clip(patch.name, LIMITS.NAME_MAX) || 'Commercial Complex';
    const payload = {
      name: cleanName,
      address: clip(patch.address, LIMITS.ADDRESS_MAX) || 'Building Address',
      floors: Math.max(1, Math.min(100, Math.round(patch.floors || 1))),
      ownerProfile: {
        name: clip(patch.ownerProfile.name, LIMITS.NAME_MAX),
        fatherName: clip(patch.ownerProfile.fatherName, LIMITS.NAME_MAX),
        age: Math.max(0, Math.min(120, Math.round(patch.ownerProfile.age || 0))),
        occupation: clip(patch.ownerProfile.occupation, 100),
        aadhaarMasked: clip(patch.ownerProfile.aadhaarMasked, 32),
        panMasked: clip(patch.ownerProfile.panMasked, 20),
        address: clip(patch.ownerProfile.address, LIMITS.ADDRESS_MAX),
        phone: clip(patch.ownerProfile.phone, 24),
      },
      defaults: {
        dueDay: Math.max(1, Math.min(28, Math.round(patch.defaults.dueDay || 1))),
        noticeDays: Math.max(0, Math.min(365, Math.round(patch.defaults.noticeDays ?? 0))),
        escalationPct: Math.max(0, Math.min(100, Number(patch.defaults.escalationPct ?? 0))),
        escalationYears: Math.max(1, Math.min(10, Math.round(patch.defaults.escalationYears || 1))),
        gst: Boolean(patch.defaults.gst),
        executionPlace: clip(patch.defaults.executionPlace, LIMITS.PLACE_MAX),
      },
      updatedBy: user.uid,
      updatedAt: Timestamp.now(),
    };
    try {
      await updateDoc(bRef, payload);
      if (isSuperAdmin) {
        const userBldRef = doc(db, 'users', user.uid, 'buildings', bId);
        const ubSnap = await getDoc(userBldRef);
        if (ubSnap.exists()) {
          await updateDoc(userBldRef, {
            buildingName: cleanName,
            role: ubSnap.data().role || 'admin',
            grantedBy: user.uid,
            updatedAt: Timestamp.now(),
          });
        }
      }

      const bldChanged =
        !prev ||
        prev.name !== payload.name ||
        prev.address !== payload.address ||
        prev.floors !== payload.floors;
      const ownerChanged =
        !prev || JSON.stringify(prev.ownerProfile) !== JSON.stringify(payload.ownerProfile);
      const defaultsChanged =
        !prev || JSON.stringify(prev.defaults) !== JSON.stringify(payload.defaults);

      const parts: string[] = [];
      if (bldChanged) parts.push(`building info (${payload.name}, ${payload.floors} fl)`);
      if (ownerChanged) parts.push(`owner KYC (${payload.ownerProfile.name || 'updated'})`);
      if (defaultsChanged) {
        parts.push(
          `defaults (due day ${payload.defaults.dueDay}, escalation ${payload.defaults.escalationPct}%/${payload.defaults.escalationYears}y)`
        );
      }

      await recordAuditEvent({
        buildingId: bId,
        action: 'updated',
        target:
          ownerChanged && !bldChanged && !defaultsChanged
            ? 'owner'
            : defaultsChanged && !bldChanged && !ownerChanged
            ? 'defaults'
            : 'building',
        targetId: bId,
        targetLabel: cleanName,
        summary: parts.length > 0 ? `Updated ${parts.join(', ')}` : `Saved settings for "${cleanName}"`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `buildings/${bId}`);
    }
  };

  const saveShop: DataContextValue['saveShop'] = async (shop, existingId) => {
    if (!user) throw new Error('Not authenticated');
    const bId = activeBuildingId;
    const id = existingId || makeId('shop');
    const ref = doc(db, 'buildings', bId, 'shops', id);
    const clean = {
      number: clip(shop.number, LIMITS.SHORT_MAX),
      floor: clip(shop.floor, LIMITS.SHORT_MAX),
      municipalNo: clip(shop.municipalNo, LIMITS.MUNICIPAL_MAX),
      areaSqft: Math.max(0, Math.min(1000000, Number(shop.areaSqft || 0))),
      locality: clip(shop.locality, LIMITS.LOCALITY_MAX),
      boundaries: {
        n: clip(shop.boundaries.n, 160),
        s: clip(shop.boundaries.s, 160),
        e: clip(shop.boundaries.e, 160),
        w: clip(shop.boundaries.w, 160),
      },
      defaultRent: Math.max(0, Math.min(100000000, Math.round(shop.defaultRent || 0))),
      defaultDeposit: Math.max(0, Math.min(1000000000, Math.round(shop.defaultDeposit || 0))),
      updatedBy: user.uid,
      updatedAt: Timestamp.now(),
    };

    const prevShop = existingId ? shops.find((x) => x.id === existingId) : undefined;
    const isUpdate = Boolean(prevShop);
    try {
      if (isUpdate) {
        await updateDoc(ref, clean);
      } else {
        await setDoc(ref, {
          ...clean,
          buildingId: bId,
          createdBy: user.uid,
          createdAt: Timestamp.now(),
        });
      }

      let summary = `${isUpdate ? 'Updated' : 'Added'} Shop ${clean.number} (${clean.floor}, ${clean.areaSqft} sq.ft., default rent ₹${clean.defaultRent.toLocaleString('en-IN')})`;
      if (isUpdate && prevShop) {
        const changes: string[] = [];
        if (prevShop.number !== clean.number) changes.push(`no. ${prevShop.number} -> ${clean.number}`);
        if (prevShop.floor !== clean.floor) changes.push(`floor ${prevShop.floor} -> ${clean.floor}`);
        if (prevShop.areaSqft !== clean.areaSqft) changes.push(`area ${prevShop.areaSqft} -> ${clean.areaSqft} sq.ft.`);
        if (prevShop.defaultRent !== clean.defaultRent) {
          changes.push(`default rent ₹${prevShop.defaultRent.toLocaleString('en-IN')} -> ₹${clean.defaultRent.toLocaleString('en-IN')}`);
        }
        if (prevShop.defaultDeposit !== clean.defaultDeposit) {
          changes.push(`default deposit ₹${prevShop.defaultDeposit.toLocaleString('en-IN')} -> ₹${clean.defaultDeposit.toLocaleString('en-IN')}`);
        }
        if (prevShop.municipalNo !== clean.municipalNo || prevShop.locality !== clean.locality) {
          changes.push('municipal/locality details');
        }
        if (JSON.stringify(prevShop.boundaries) !== JSON.stringify(clean.boundaries)) {
          changes.push('boundaries');
        }
        if (changes.length > 0) {
          summary = `Updated Shop ${clean.number}: ${changes.join(', ')}`;
        }
      }

      await recordAuditEvent({
        buildingId: bId,
        action: isUpdate ? 'updated' : 'created',
        target: 'shop',
        targetId: id,
        targetLabel: `Shop ${clean.number}`,
        summary,
      });
      return id;
    } catch (err) {
      handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, `buildings/${bId}/shops/${id}`);
    }
  };

  const deleteShop = async (shopId: string) => {
    const bId = activeBuildingId;
    if (!bId) return;
    const prevShop = shops.find((s) => s.id === shopId);
    try {
      const [agrSnap, paySnap] = await Promise.all([
        getDocs(query(collection(db, 'buildings', bId, 'agreements'), where('buildingId', '==', bId), limit(500))),
        getDocs(query(collection(db, 'buildings', bId, 'payments'), where('buildingId', '==', bId), limit(500))),
      ]);
      const matchingAgrIds = new Set(
        agrSnap.docs.filter((d) => d.data().shopId === shopId).map((d) => d.id)
      );
      const refsToDelete = [
        ...paySnap.docs.filter((d) => matchingAgrIds.has(d.data().agreementId)).map((d) => d.ref),
        ...agrSnap.docs.filter((d) => matchingAgrIds.has(d.id)).map((d) => d.ref),
        doc(db, 'buildings', bId, 'shops', shopId),
      ];
      for (let i = 0; i < refsToDelete.length; i += 400) {
        const batch = writeBatch(db);
        for (const ref of refsToDelete.slice(i, i + 400)) {
          batch.delete(ref);
        }
        await batch.commit();
      }
      await recordAuditEvent({
        buildingId: bId,
        action: 'deleted',
        target: 'shop',
        targetId: shopId,
        targetLabel: prevShop ? `Shop ${prevShop.number}` : shopId,
        summary: `Deleted ${prevShop ? `Shop ${prevShop.number}` : 'shop'}${matchingAgrIds.size > 0 ? ` and ${matchingAgrIds.size} linked agreement(s)` : ''}`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `buildings/${bId}/shops/${shopId}`);
    }
  };

  const saveTenant: DataContextValue['saveTenant'] = async (tenant, existingId) => {
    if (!user) throw new Error('Not authenticated');
    const bId = activeBuildingId;
    const id = existingId || makeId('ten');
    const ref = doc(db, 'buildings', bId, 'tenants', id);
    const clean = {
      type: tenant.type,
      name: clip(tenant.name, LIMITS.LONG_NAME_MAX),
      rep: {
        name: clip(tenant.rep.name, LIMITS.NAME_MAX),
        fatherName: clip(tenant.rep.fatherName, LIMITS.NAME_MAX),
        age: Math.max(0, Math.min(120, Math.round(tenant.rep.age || 0))),
        idType: tenant.rep.idType,
        idMasked: clip(tenant.rep.idMasked, 32),
        idFull: clip(tenant.rep.idFull, 32),
        panNo: clip((tenant.rep.panNo || '').toUpperCase(), 20),
        occupation: clip(tenant.rep.occupation || '', 100),
      },
      address: clip(tenant.address, LIMITS.ADDRESS_MAX),
      phone: clip(tenant.phone, 24),
      email: clip(tenant.email, 254),
      updatedBy: user.uid,
      updatedAt: Timestamp.now(),
    };

    const prevTenant = existingId ? tenants.find((x) => x.id === existingId) : undefined;
    const isUpdate = Boolean(prevTenant);
    try {
      if (isUpdate) {
        await updateDoc(ref, clean);
      } else {
        await setDoc(ref, {
          ...clean,
          buildingId: bId,
          createdBy: user.uid,
          createdAt: Timestamp.now(),
        });
      }

      let summary = `${isUpdate ? 'Updated' : 'Added'} tenant "${clean.name}" (${clean.rep.idType}, ${clean.phone})`;
      if (isUpdate && prevTenant) {
        const changes: string[] = [];
        if (prevTenant.name !== clean.name) changes.push('legal name');
        if (prevTenant.phone !== clean.phone) changes.push(`phone ${prevTenant.phone} -> ${clean.phone}`);
        if (prevTenant.address !== clean.address) changes.push('address');
        if (prevTenant.rep.name !== clean.rep.name || prevTenant.rep.idType !== clean.rep.idType || prevTenant.rep.idFull !== clean.rep.idFull || prevTenant.rep.panNo !== clean.rep.panNo) {
          changes.push(`KYC / ${clean.rep.idType}`);
        }
        if (changes.length > 0) summary = `Updated "${clean.name}": ${changes.join(', ')}`;
      }

      await recordAuditEvent({
        buildingId: bId,
        action: isUpdate ? 'updated' : 'created',
        target: 'tenant',
        targetId: id,
        targetLabel: clean.name,
        summary,
      });
      return id;
    } catch (err) {
      handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, `buildings/${bId}/tenants/${id}`);
    }
  };

  const deleteTenant = async (tenantId: string) => {
    const bId = activeBuildingId;
    if (!bId) return;
    const prevTenant = tenants.find((t) => t.id === tenantId);
    try {
      const [agrSnap, paySnap] = await Promise.all([
        getDocs(query(collection(db, 'buildings', bId, 'agreements'), where('buildingId', '==', bId), limit(500))),
        getDocs(query(collection(db, 'buildings', bId, 'payments'), where('buildingId', '==', bId), limit(500))),
      ]);
      const matchingAgrIds = new Set(
        agrSnap.docs.filter((d) => d.data().tenantId === tenantId).map((d) => d.id)
      );
      const refsToDelete = [
        ...paySnap.docs.filter((d) => matchingAgrIds.has(d.data().agreementId)).map((d) => d.ref),
        ...agrSnap.docs.filter((d) => matchingAgrIds.has(d.id)).map((d) => d.ref),
        doc(db, 'buildings', bId, 'tenants', tenantId),
      ];
      for (let i = 0; i < refsToDelete.length; i += 400) {
        const batch = writeBatch(db);
        for (const ref of refsToDelete.slice(i, i + 400)) {
          batch.delete(ref);
        }
        await batch.commit();
      }
      await recordAuditEvent({
        buildingId: bId,
        action: 'deleted',
        target: 'tenant',
        targetId: tenantId,
        targetLabel: prevTenant?.name || tenantId,
        summary: `Deleted tenant "${prevTenant?.name || tenantId}"${matchingAgrIds.size > 0 ? ` and ${matchingAgrIds.size} linked agreement(s)` : ''}`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `buildings/${bId}/tenants/${tenantId}`);
    }
  };

  const saveAgreement: DataContextValue['saveAgreement'] = async (agr, existingId) => {
    if (!user) throw new Error('Not authenticated');
    const bId = activeBuildingId;
    const id = existingId || makeId('agr');
    const ref = doc(db, 'buildings', bId, 'agreements', id);

    const clean = {
      shopId: agr.shopId,
      tenantId: agr.tenantId,
      status: agr.status,
      leaseTemplateId: clip(agr.leaseTemplateId || 'lease', 128) || 'lease',
      templateVersion: Math.max(1, Math.round(agr.templateVersion || 1)),
      executionDate: clip(agr.executionDate, 20),
      executionPlace: clip(agr.executionPlace, LIMITS.PLACE_MAX),
      startDate: clip(agr.startDate, 20),
      termYears: Math.max(1, Math.min(99, Math.round(agr.termYears || 1))),
      endDate: clip(agr.endDate, 20),
      rent: Math.max(0, Math.min(100000000, Math.round(agr.rent || 0))),
      rentInWords: clip(agr.rentInWords, 240),
      deposit: Math.max(0, Math.min(1000000000, Math.round(agr.deposit || 0))),
      depositInWords: clip(agr.depositInWords, 240),
      depositMode: clip(agr.depositMode, 80),
      dueDay: Math.max(1, Math.min(28, Math.round(agr.dueDay || 1))),
      noticeDays: Math.max(0, Math.min(365, Math.round(agr.noticeDays ?? 0))),
      escalationPct: Math.max(0, Math.min(100, Number(agr.escalationPct ?? 0))),
      escalationYears: Math.max(1, Math.min(10, Math.round(agr.escalationYears || 1))),
      hireRent: Math.max(0, Math.min(100000000, Math.round(agr.hireRent || 0))),
      hireEscalationPct: Math.max(0, Math.min(100, Number(agr.hireEscalationPct ?? 0))),
      permittedUse: clip(agr.permittedUse, LIMITS.PERMITTED_USE_MAX),
      addons: {
        furniture: Boolean(agr.addons.furniture),
        taxMonth: clip(agr.addons.taxMonth, 40),
        gst: Boolean(agr.addons.gst),
        customClause: clip(agr.addons.customClause, LIMITS.CUSTOM_CLAUSE_MAX),
      },
      furnitureItems: agr.furnitureItems.slice(0, LIMITS.FURNITURE_MAX).map((item) => ({
        name: clip(item.name, 80),
        qty: Math.max(1, Math.min(1000, Math.round(item.qty || 1))),
        condition: clip(item.condition || 'Good', 40),
      })),
      witnesses: agr.witnesses.slice(0, 2).map((w) => ({
        name: clip(w.name, 120),
        address: clip(w.address, 240),
      })),
      customFieldValues: cleanCustomFieldValues(agr.customFieldValues),
      terminationDate: clip(agr.terminationDate || '', 20),
      terminationReason: clip(agr.terminationReason || '', LIMITS.REASON_MAX),
      version: Math.max(1, Math.round(agr.version || 1)),
      renewedFrom: clip(agr.renewedFrom || '', 128),
      updatedBy: user.uid,
      updatedAt: Timestamp.now(),
    };

    const prevAgr = existingId ? agreements.find((x) => x.id === existingId) : undefined;
    const isUpdate = Boolean(prevAgr);
    const shopObj = shops.find((s) => s.id === clean.shopId);
    const tenantObj = tenants.find((t) => t.id === clean.tenantId);
    const agrLabel = `${shopObj ? `Shop ${shopObj.number}` : 'Shop'} · ${tenantObj?.name || 'Tenant'}`;

    try {
      if (isUpdate) {
        await updateDoc(ref, clean);
      } else {
        await setDoc(ref, {
          ...clean,
          buildingId: bId,
          createdBy: user.uid,
          createdAt: Timestamp.now(),
        });
      }

      let summary = `Created ${clean.status} deed (${clean.termYears}y, rent ₹${clean.rent.toLocaleString('en-IN')}/mo, deposit ₹${clean.deposit.toLocaleString('en-IN')})`;
      if (isUpdate && prevAgr) {
        const changes: string[] = [];
        if (prevAgr.status !== clean.status) changes.push(`status ${prevAgr.status} -> ${clean.status}`);
        if (prevAgr.rent !== clean.rent) {
          changes.push(`rent ₹${prevAgr.rent.toLocaleString('en-IN')} -> ₹${clean.rent.toLocaleString('en-IN')}`);
        }
        if (prevAgr.deposit !== clean.deposit) {
          changes.push(`deposit ₹${prevAgr.deposit.toLocaleString('en-IN')} -> ₹${clean.deposit.toLocaleString('en-IN')}`);
        }
        if (prevAgr.hireRent !== clean.hireRent) {
          changes.push(`hire ₹${prevAgr.hireRent.toLocaleString('en-IN')} -> ₹${clean.hireRent.toLocaleString('en-IN')}`);
        }
        if (prevAgr.startDate !== clean.startDate || prevAgr.termYears !== clean.termYears) {
          changes.push(`term ${clean.termYears}y (${clean.startDate} to ${clean.endDate})`);
        }
        if (prevAgr.escalationPct !== clean.escalationPct || prevAgr.escalationYears !== clean.escalationYears) {
          changes.push(`escalation ${clean.escalationPct}%/${clean.escalationYears}y`);
        }
        if (clean.terminationReason && prevAgr.terminationReason !== clean.terminationReason) {
          changes.push(`termination reason: ${clean.terminationReason}`);
        }
        if (changes.length > 0) summary = `Updated agreement: ${changes.join(', ')}`;
        else summary = `Updated agreement terms for ${agrLabel}`;
      }

      await recordAuditEvent({
        buildingId: bId,
        action: isUpdate ? 'updated' : 'created',
        target: 'agreement',
        targetId: id,
        targetLabel: agrLabel,
        summary,
      });
      return id;
    } catch (err) {
      handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, `buildings/${bId}/agreements/${id}`);
    }
  };

  const deleteAgreement = async (agreementId: string) => {
    const bId = activeBuildingId;
    if (!bId) return;
    const prevAgr = agreements.find((a) => a.id === agreementId);
    const shopObj = prevAgr ? shops.find((s) => s.id === prevAgr.shopId) : undefined;
    const tenantObj = prevAgr ? tenants.find((t) => t.id === prevAgr.tenantId) : undefined;
    const agrLabel = prevAgr
      ? `${shopObj ? `Shop ${shopObj.number}` : 'Shop'} · ${tenantObj?.name || 'Tenant'}`
      : agreementId;
    try {
      const paySnap = await getDocs(
        query(collection(db, 'buildings', bId, 'payments'), where('buildingId', '==', bId), limit(500))
      );
      const refsToDelete = [
        ...paySnap.docs.filter((d) => d.data().agreementId === agreementId).map((d) => d.ref),
        doc(db, 'buildings', bId, 'agreements', agreementId),
      ];
      for (let i = 0; i < refsToDelete.length; i += 400) {
        const batch = writeBatch(db);
        for (const ref of refsToDelete.slice(i, i + 400)) {
          batch.delete(ref);
        }
        await batch.commit();
      }
      await recordAuditEvent({
        buildingId: bId,
        action: 'deleted',
        target: 'agreement',
        targetId: agreementId,
        targetLabel: agrLabel,
        summary: `Deleted agreement ${agrLabel}`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `buildings/${bId}/agreements/${agreementId}`);
    }
  };

  const saveTemplate: DataContextValue['saveTemplate'] = async (tpl, note = '') => {
    if (!user) return;
    const bId = activeBuildingId;
    const tplId = clip(tpl.id, 128).replace(/[^a-zA-Z0-9_-]/g, '_') || makeId('tpl');
    const tplRef = doc(db, 'buildings', bId, 'templates', tplId);
    const existed = templates.some((t) => t.id === tplId);
    const nextVersion = Math.max(1, Math.round(tpl.version || 1));
    const versionId = `v${nextVersion}_${Date.now().toString(36)}`;
    const versionRef = doc(db, 'buildings', bId, 'templates', tplId, 'versions', versionId);

    const now = Timestamp.now();
    const cleanedFields = cleanCustomFields(tpl.customFields);
    const cleanDesc = clip(tpl.description || '', 240);
    const cleanName = clip(tpl.name, LIMITS.NAME_MAX) || 'Custom Template';
    const cleanText = clip(tpl.text, LIMITS.TEMPLATE_TEXT_MAX);
    const approved = Boolean(tpl.approved);
    const approvedOn = approved ? clip(tpl.approvedOn || todayISO(), 20) : '';

    try {
      const batch = writeBatch(db);
      batch.set(tplRef, {
        buildingId: bId,
        name: cleanName,
        type: tpl.type,
        version: nextVersion,
        text: cleanText,
        description: cleanDesc,
        customFields: cleanedFields,
        approved,
        approvedOn,
        updatedBy: user.uid,
        updatedAt: now,
      });

      batch.set(versionRef, {
        buildingId: bId,
        templateId: tplId,
        version: nextVersion,
        name: cleanName,
        type: tpl.type,
        text: cleanText,
        description: cleanDesc,
        customFields: cleanedFields,
        approved,
        approvedOn,
        note: clip(note || `Saved version ${nextVersion}`, 200),
        savedBy: user.uid,
        savedByEmail: (user.email ?? '').slice(0, 254),
        savedAt: now,
      });

      await batch.commit();
      await recordAuditEvent({
        buildingId: bId,
        action: note.startsWith('Restored from') ? 'restored' : existed ? 'updated' : 'created',
        target: 'template',
        targetId: tplId,
        targetLabel: cleanName,
        summary: note || `Saved ${cleanName} v${nextVersion} (${tpl.type})`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `buildings/${bId}/templates/${tplId}`);
    }
  };

  const deleteTemplate = async (templateId: string) => {
    const bId = activeBuildingId;
    if (templateId === 'lease' || templateId === 'hire' || templateId === 'addendum') {
      throw new Error('Built-in system templates cannot be deleted.');
    }
    const prevTpl = templates.find((t) => t.id === templateId);
    try {
      const vSnap = await getDocs(
        query(collection(db, 'buildings', bId, 'templates', templateId, 'versions'), where('buildingId', '==', bId), limit(100))
      );
      const batch = writeBatch(db);
      for (const d of vSnap.docs) {
        batch.delete(d.ref);
      }
      batch.delete(doc(db, 'buildings', bId, 'templates', templateId));
      await batch.commit();
      await recordAuditEvent({
        buildingId: bId,
        action: 'deleted',
        target: 'template',
        targetId: templateId,
        targetLabel: prevTpl?.name || templateId,
        summary: `Deleted template "${prevTpl?.name || templateId}"`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `buildings/${bId}/templates/${templateId}`);
    }
  };

  const fetchTemplateVersions = useCallback(
    async (templateId: string): Promise<TemplateVersion[]> => {
      if (!activeBuildingId) return [];
      const bId = activeBuildingId;
      try {
        const snap = await getDocs(
          query(
            collection(db, 'buildings', bId, 'templates', templateId, 'versions'),
            where('buildingId', '==', bId),
            limit(50)
          )
        );
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TemplateVersion, 'id'>) }));
        list.sort((a, b) => {
          if (b.version !== a.version) return b.version - a.version;
          return (b.savedAt?.toMillis?.() ?? 0) - (a.savedAt?.toMillis?.() ?? 0);
        });
        return list;
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, `buildings/${bId}/templates/${templateId}/versions`);
      }
    },
    [activeBuildingId]
  );

  const restoreTemplateVersion = async (templateId: string, version: TemplateVersion) => {
    const current = templates.find((t) => t.id === templateId);
    const nextVersion = Math.max((current?.version ?? version.version) + 1, version.version + 1);
    await saveTemplate(
      {
        id: templateId,
        name: version.name,
        type: version.type,
        version: nextVersion,
        text: version.text,
        description: version.description,
        customFields: version.customFields || [],
        approved: version.approved,
        approvedOn: version.approvedOn,
      },
      `Restored from v${version.version}`
    );
  };

  const savePayment: DataContextValue['savePayment'] = async (payment, existingId) => {
    if (!user) throw new Error('Not authenticated');
    const bId = activeBuildingId;
    const id = existingId || makeId('pay');
    const ref = doc(db, 'buildings', bId, 'payments', id);
    const clean = {
      month: clip(payment.month, 10),
      due: Math.max(0, Math.round(payment.due || 0)),
      received: Math.max(0, Math.round(payment.received || 0)),
      date: clip(payment.date, 20),
      mode: clip(payment.mode, 40),
      ref: clip(payment.ref, 120),
      updatedBy: user.uid,
      updatedAt: Timestamp.now(),
    };
    const agrObj = agreements.find((a) => a.id === payment.agreementId);
    const shopObj = agrObj ? shops.find((s) => s.id === agrObj.shopId) : undefined;
    const tenantObj = agrObj ? tenants.find((t) => t.id === agrObj.tenantId) : undefined;
    const payLabel = `${shopObj ? `Shop ${shopObj.number}` : 'Rent'} · ${clean.month}`;
    try {
      if (existingId) {
        await updateDoc(ref, clean);
      } else {
        await setDoc(ref, {
          ...clean,
          buildingId: bId,
          agreementId: payment.agreementId,
          createdBy: user.uid,
          createdAt: Timestamp.now(),
        });
      }
      await recordAuditEvent({
        buildingId: bId,
        action: existingId ? 'updated' : 'created',
        target: 'payment',
        targetId: id,
        targetLabel: payLabel,
        summary: `${existingId ? 'Updated' : 'Recorded'} ₹${clean.received.toLocaleString('en-IN')} / ₹${clean.due.toLocaleString('en-IN')}${tenantObj ? ` (${tenantObj.name})` : ''}${clean.mode ? ` via ${clean.mode}` : ''}`,
      });
      return id;
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `buildings/${bId}/payments/${id}`);
    }
  };

  const deletePayment = async (paymentId: string) => {
    const bId = activeBuildingId;
    const prevPay = payments.find((p) => p.id === paymentId);
    try {
      await deleteDoc(doc(db, 'buildings', bId, 'payments', paymentId));
      await recordAuditEvent({
        buildingId: bId,
        action: 'deleted',
        target: 'payment',
        targetId: paymentId,
        targetLabel: prevPay ? `Payment ${prevPay.month}` : paymentId,
        summary: prevPay
          ? `Deleted payment record for ${prevPay.month} (₹${prevPay.received.toLocaleString('en-IN')})`
          : 'Deleted payment entry',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `buildings/${bId}/payments/${paymentId}`);
    }
  };

  const setUserBuildingAssignments: DataContextValue['setUserBuildingAssignments'] = async (
    targetUser,
    assignments,
    options
  ) => {
    if (!user || !isSuperAdmin) {
      throw new Error('Only Super Admin can assign property owners or team access.');
    }
    if (!targetUser.uid || targetUser.uid === user.uid) return;

    const cleanEmail = (targetUser.email || '').trim().toLowerCase().slice(0, 254);
    const cleanDisplayName = (targetUser.displayName || cleanEmail.split('@')[0] || 'User').slice(0, 120);
    const now = Timestamp.now();
    const isRejected = Boolean(options?.reject);
    const selectedMap = new Map<string, MemberRole>();
    if (!isRejected) {
      for (const a of assignments) {
        if (a.buildingId) selectedMap.set(a.buildingId, a.role);
      }
    }

    try {
      const [ubSnap, globalReqSnap, ...memberSnaps] = await Promise.all([
        getDocs(collection(db, 'users', targetUser.uid, 'buildings')),
        getDoc(doc(db, 'accessRequests', targetUser.uid)),
        ...buildings.map((b) => getDoc(doc(db, 'buildings', b.id, 'members', targetUser.uid))),
      ]);

      const existingUbIds = new Set(ubSnap.docs.map((d) => d.id));
      const existingMemberIds = new Set<string>();
      buildings.forEach((b, idx) => {
        if (memberSnaps[idx]?.exists()) {
          existingMemberIds.add(b.id);
        }
      });

      const batch = writeBatch(db);

      for (const b of buildings) {
        const userBldRef = doc(db, 'users', targetUser.uid, 'buildings', b.id);
        const memberRef = doc(db, 'buildings', b.id, 'members', targetUser.uid);
        const hasUb = existingUbIds.has(b.id);
        const hasMem = existingMemberIds.has(b.id);
        const nextRole = selectedMap.get(b.id);

        if (nextRole) {
          if (hasUb) {
            batch.update(userBldRef, {
              buildingName: clip(b.name, LIMITS.NAME_MAX) || 'Commercial Complex',
              role: nextRole,
              grantedBy: user.uid,
              updatedAt: now,
            });
          } else {
            batch.set(userBldRef, {
              uid: targetUser.uid,
              buildingId: b.id,
              buildingName: clip(b.name, LIMITS.NAME_MAX) || 'Commercial Complex',
              role: nextRole,
              grantedBy: user.uid,
              createdAt: now,
              updatedAt: now,
            });
          }

          if (hasMem) {
            batch.update(memberRef, {
              role: nextRole,
              displayName: cleanDisplayName,
              approvedBy: user.uid,
              updatedAt: now,
            });
          } else {
            batch.set(memberRef, {
              uid: targetUser.uid,
              email: cleanEmail,
              displayName: cleanDisplayName,
              role: nextRole,
              approvedBy: user.uid,
              createdAt: now,
              updatedAt: now,
            });
          }
        } else {
          if (hasUb) batch.delete(userBldRef);
          if (hasMem) batch.delete(memberRef);
        }
      }

      // Clean up any stale building access entries pointing to deleted buildings if rejecting
      if (isRejected) {
        for (const d of ubSnap.docs) {
          if (!buildings.some((b) => b.id === d.id)) {
            batch.delete(d.ref);
          }
        }
      }

      const globalReqRef = doc(db, 'accessRequests', targetUser.uid);
      const nextStatus: AccessRequest['status'] = isRejected
        ? 'rejected'
        : selectedMap.size > 0
        ? 'approved'
        : 'pending';

      if (globalReqSnap.exists()) {
        batch.update(globalReqRef, {
          status: nextStatus,
          displayName: cleanDisplayName,
          updatedAt: now,
        });
      } else {
        batch.set(globalReqRef, {
          uid: targetUser.uid,
          email: cleanEmail,
          displayName: cleanDisplayName,
          status: nextStatus,
          createdAt: now,
          updatedAt: now,
        });
      }

      if (activeBuildingId) {
        const legacyRef = doc(db, 'buildings', activeBuildingId, 'requests', targetUser.uid);
        const legacySnap = await getDoc(legacyRef);
        if (legacySnap.exists()) {
          batch.delete(legacyRef);
        }
      }

      await batch.commit();
      for (const b of buildings) {
        const prevHad = existingMemberIds.has(b.id);
        const nextRole = selectedMap.get(b.id);
        if (nextRole) {
          await recordAuditEvent({
            buildingId: b.id,
            action: prevHad ? 'updated' : 'approved',
            target: 'member',
            targetId: targetUser.uid,
            targetLabel: cleanDisplayName,
            summary: `${prevHad ? 'Updated access' : 'Granted access'} for ${cleanDisplayName} (${cleanEmail}) as ${nextRole === 'admin' ? 'Property Owner' : 'Team Helper'}`,
          });
        } else if (prevHad) {
          await recordAuditEvent({
            buildingId: b.id,
            action: isRejected ? 'rejected' : 'deleted',
            target: 'member',
            targetId: targetUser.uid,
            targetLabel: cleanDisplayName,
            summary: `Removed ${cleanDisplayName} (${cleanEmail}) from ${b.name}`,
          });
        }
      }
      void refreshDirectory();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `accessRequests/${targetUser.uid}`);
    }
  };

  const approveRequest = async (req: AccessRequest, role: MemberRole) => {
    if (!user || !isSuperAdmin || !activeBuildingId) return;
    const existingAssignments: BuildingAssignmentInput[] = [];
    for (const b of buildings) {
      const m = (buildingMembersMap[b.id] || []).find((x) => x.uid === req.uid);
      if (m && b.id !== activeBuildingId) {
        existingAssignments.push({ buildingId: b.id, role: m.role });
      }
    }
    existingAssignments.push({ buildingId: activeBuildingId, role });
    await setUserBuildingAssignments(
      { uid: req.uid, email: req.email, displayName: req.displayName },
      existingAssignments
    );
  };

  const rejectRequest = async (reqUid: string) => {
    if (!user || !isSuperAdmin) return;
    const target = requests.find((r) => r.uid === reqUid);
    if (!target) return;
    await setUserBuildingAssignments(
      { uid: target.uid, email: target.email, displayName: target.displayName },
      [],
      { reject: true }
    );
  };

  const updateMemberRole = async (memberUid: string, role: MemberRole) => {
    if (!user || !isSuperAdmin || memberUid === user.uid || !activeBuildingId) return;
    const bId = activeBuildingId;
    const target = members.find((m) => m.uid === memberUid);
    if (!target) return;
    try {
      const batch = writeBatch(db);
      const now = Timestamp.now();
      batch.update(doc(db, 'buildings', bId, 'members', memberUid), {
        role,
        displayName: target.displayName,
        approvedBy: user.uid,
        updatedAt: now,
      });
      const userBldRef = doc(db, 'users', memberUid, 'buildings', bId);
      const ubSnap = await getDoc(userBldRef);
      if (ubSnap.exists()) {
        batch.update(userBldRef, {
          buildingName: building?.name || 'Commercial Complex',
          role,
          grantedBy: user.uid,
          updatedAt: now,
        });
      }
      await batch.commit();
      await recordAuditEvent({
        buildingId: bId,
        action: 'updated',
        target: 'member',
        targetId: memberUid,
        targetLabel: target.displayName,
        summary: `Changed ${target.displayName} role from ${target.role === 'admin' ? 'Owner' : 'Helper'} to ${role === 'admin' ? 'Property Owner' : 'Team Helper'}`,
      });
      void refreshDirectory();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `buildings/${bId}/members/${memberUid}`);
    }
  };

  const removeMember = async (memberUid: string) => {
    if (!user || !isSuperAdmin || memberUid === user.uid || !activeBuildingId) return;
    const bId = activeBuildingId;
    const target = members.find((m) => m.uid === memberUid);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'buildings', bId, 'members', memberUid));
      batch.delete(doc(db, 'users', memberUid, 'buildings', bId));
      await batch.commit();

      await recordAuditEvent({
        buildingId: bId,
        action: 'deleted',
        target: 'member',
        targetId: memberUid,
        targetLabel: target?.displayName || memberUid,
        summary: `Removed ${target?.displayName || 'member'} (${target?.email || memberUid}) from ${building?.name || 'building'}`,
      });

      const remaining = await getDocs(collection(db, 'users', memberUid, 'buildings'));
      if (remaining.empty) {
        const reqRef = doc(db, 'accessRequests', memberUid);
        const reqSnap = await getDoc(reqRef);
        if (reqSnap.exists()) {
          await deleteDoc(reqRef);
        }
        const legacyRef = doc(db, 'buildings', bId, 'requests', memberUid);
        const legacySnap = await getDoc(legacyRef);
        if (legacySnap.exists()) {
          await deleteDoc(legacyRef);
        }
      }
      void refreshDirectory();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `buildings/${bId}/members/${memberUid}`);
    }
  };

  const deleteUserRecord = async (targetUid: string) => {
    if (!user || !isSuperAdmin || !targetUid || targetUid === user.uid) return;
    try {
      const [ubSnap, globalReqSnap, ...restSnaps] = await Promise.all([
        getDocs(collection(db, 'users', targetUid, 'buildings')),
        getDoc(doc(db, 'accessRequests', targetUid)),
        ...buildings.map((b) => getDoc(doc(db, 'buildings', b.id, 'members', targetUid))),
        ...buildings.map((b) => getDoc(doc(db, 'buildings', b.id, 'requests', targetUid))),
      ]);

      const refsToDelete = [...ubSnap.docs.map((d) => d.ref)];
      if (globalReqSnap.exists()) {
        refsToDelete.push(globalReqSnap.ref);
      }

      const bCount = buildings.length;
      for (let i = 0; i < bCount; i++) {
        const memSnap = restSnaps[i];
        const legacyReqSnap = restSnaps[bCount + i];
        if (memSnap?.exists()) refsToDelete.push(memSnap.ref);
        if (legacyReqSnap?.exists()) refsToDelete.push(legacyReqSnap.ref);
      }

      for (let i = 0; i < refsToDelete.length; i += 400) {
        const batch = writeBatch(db);
        for (const ref of refsToDelete.slice(i, i + 400)) {
          batch.delete(ref);
        }
        await batch.commit();
      }
      void refreshDirectory();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `accessRequests/${targetUid}`);
    }
  };

  const exportBackupJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      schemaVersion: 2,
      building,
      shops,
      tenants,
      agreements,
      templates:
        templates.length > 0
          ? templates
          : [
              { id: 'lease', name: 'Lease Deed', type: 'lease', version: 1, text: DEFAULT_LEASE_TEMPLATE },
              { id: 'hire', name: 'Furniture Hire', type: 'hire', version: 1, text: DEFAULT_HIRE_TEMPLATE },
              { id: 'addendum', name: 'Renewal & Escalation Addendum', type: 'addendum', version: 1, text: DEFAULT_ADDENDUM_TEMPLATE },
            ],
      payments,
    };
    return JSON.stringify(payload, null, 2);
  };

  const restoreBackupJson = async (jsonText: string) => {
    if (!user || !isAdmin) throw new Error('Only Admin can restore backups');
    const parsed = JSON.parse(jsonText) as {
      shops?: Shop[];
      tenants?: Tenant[];
      agreements?: Agreement[];
    };
    let sCount = 0;
    let tCount = 0;
    let aCount = 0;

    if (Array.isArray(parsed.shops)) {
      for (const s of parsed.shops) {
        if (!s?.id || !s?.number) continue;
        await saveShop(s, s.id);
        sCount++;
      }
    }
    if (Array.isArray(parsed.tenants)) {
      for (const t of parsed.tenants) {
        if (!t?.id || !t?.name) continue;
        await saveTenant(t, t.id);
        tCount++;
      }
    }
    if (Array.isArray(parsed.agreements)) {
      for (const a of parsed.agreements) {
        if (!a?.id || !a?.shopId || !a?.tenantId) continue;
        await saveAgreement(a, a.id);
        aCount++;
      }
    }
    await recordAuditEvent({
      buildingId: activeBuildingId,
      action: 'restored',
      target: 'backup',
      targetId: activeBuildingId,
      targetLabel: building?.name || 'JSON Restore',
      summary: `Restored backup (${sCount} shops, ${tCount} tenants, ${aCount} agreements)`,
    });
    return { shops: sCount, tenants: tCount, agreements: aCount };
  };

  const resetAllBuildingData = async () => {
    if (!user || !isAdmin) throw new Error('Only Admin can reset building data');
    const bId = activeBuildingId;
    for (const p of payments) {
      await deleteDoc(doc(db, 'buildings', bId, 'payments', p.id));
    }
    for (const a of agreements) {
      await deleteDoc(doc(db, 'buildings', bId, 'agreements', a.id));
    }
    for (const s of shops) {
      await deleteDoc(doc(db, 'buildings', bId, 'shops', s.id));
    }
    for (const t of tenants) {
      await deleteDoc(doc(db, 'buildings', bId, 'tenants', t.id));
    }
    for (const tpl of templates) {
      const vSnap = await getDocs(
        query(collection(db, 'buildings', bId, 'templates', tpl.id, 'versions'), where('buildingId', '==', bId), limit(100))
      );
      for (const vDoc of vSnap.docs) {
        await deleteDoc(vDoc.ref);
      }
      await deleteDoc(doc(db, 'buildings', bId, 'templates', tpl.id));
    }
    for (const req of legacyRequests) {
      await deleteDoc(doc(db, 'buildings', bId, 'requests', req.uid));
    }
    await recordAuditEvent({
      buildingId: bId,
      action: 'deleted',
      target: 'backup',
      targetId: bId,
      targetLabel: building?.name || bId,
      summary: 'Cleared all shops, tenants, agreements, payments, and custom templates',
    });
  };

  const deleteBuilding = async (buildingId: string) => {
    if (!user || !isSuperAdmin) {
      throw new Error('Only Super Admin can delete a building.');
    }
    if (!buildingId || buildingId === DEFAULT_BUILDING_ID) {
      throw new Error('The primary default building cannot be deleted. You can rename it or use Clear Building Data instead.');
    }

    try {
      if (activeBuildingId === buildingId) {
        const fallback = buildings.find((b) => b.id !== buildingId)?.id || DEFAULT_BUILDING_ID;
        switchBuilding(fallback);
      }

      const [paySnap, agrSnap, shopSnap, tenSnap, tplSnap, reqSnap, memSnap] = await Promise.all([
        getDocs(query(collection(db, 'buildings', buildingId, 'payments'), where('buildingId', '==', buildingId), limit(500))),
        getDocs(query(collection(db, 'buildings', buildingId, 'agreements'), where('buildingId', '==', buildingId), limit(500))),
        getDocs(query(collection(db, 'buildings', buildingId, 'shops'), where('buildingId', '==', buildingId), limit(500))),
        getDocs(query(collection(db, 'buildings', buildingId, 'tenants'), where('buildingId', '==', buildingId), limit(500))),
        getDocs(query(collection(db, 'buildings', buildingId, 'templates'), where('buildingId', '==', buildingId), limit(100))),
        getDocs(query(collection(db, 'buildings', buildingId, 'requests'), limit(200))),
        getDocs(query(collection(db, 'buildings', buildingId, 'members'), limit(200))),
      ]);

      const refsToDelete = [
        ...paySnap.docs.map((d) => d.ref),
        ...agrSnap.docs.map((d) => d.ref),
        ...shopSnap.docs.map((d) => d.ref),
        ...tenSnap.docs.map((d) => d.ref),
        ...reqSnap.docs.map((d) => d.ref),
      ];

      for (const tplDoc of tplSnap.docs) {
        const vSnap = await getDocs(
          query(collection(db, 'buildings', buildingId, 'templates', tplDoc.id, 'versions'), where('buildingId', '==', buildingId), limit(100))
        );
        for (const vDoc of vSnap.docs) {
          refsToDelete.push(vDoc.ref);
        }
        refsToDelete.push(tplDoc.ref);
      }

      const memberUids = memSnap.docs.map((d) => d.id);
      for (const memDoc of memSnap.docs) {
        refsToDelete.push(memDoc.ref);
        refsToDelete.push(doc(db, 'users', memDoc.id, 'buildings', buildingId));
      }

      for (let i = 0; i < refsToDelete.length; i += 400) {
        const batch = writeBatch(db);
        for (const ref of refsToDelete.slice(i, i + 400)) {
          batch.delete(ref);
        }
        await batch.commit();
      }

      await deleteDoc(doc(db, 'buildings', buildingId));

      await Promise.all(
        memberUids
          .filter((mUid) => mUid !== user.uid)
          .map(async (mUid) => {
            const rem = await getDocs(query(collection(db, 'users', mUid, 'buildings'), where('uid', '==', mUid), limit(1)));
            if (rem.empty) {
              const reqRef = doc(db, 'accessRequests', mUid);
              const reqCheck = await getDoc(reqRef);
              if (reqCheck.exists() && reqCheck.data().status === 'approved') {
                await updateDoc(reqRef, { status: 'pending', updatedAt: Timestamp.now() });
              }
            }
          })
      );

      void refreshDirectory();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `buildings/${buildingId}`);
    }
  };

  return (
    <DataContext.Provider
      value={{
        loading,
        loadingProgress,
        loadingStage,
        hasPendingWrites,
        buildings,
        activeBuildingId,
        building,
        shops,
        tenants,
        agreements,
        templates,
        payments,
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
        saveShop,
        deleteShop,
        saveTenant,
        deleteTenant,
        saveAgreement,
        deleteAgreement,
        saveTemplate,
        deleteTemplate,
        fetchTemplateVersions,
        restoreTemplateVersion,
        savePayment,
        deletePayment,
        approveRequest,
        rejectRequest,
        setUserBuildingAssignments,
        updateMemberRole,
        removeMember,
        deleteUserRecord,
        refreshDirectory,
        exportBackupJson,
        restoreBackupJson,
        resetAllBuildingData,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
