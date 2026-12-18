import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  limit,
  onSnapshot,
  query,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_BUILDING_ID,
  type AccessRequest,
  type Member,
  type MemberRole,
  type UserBuildingAccess,
} from '../types';
import { signOutNativeGoogle } from '../utils/nativeExport';

export type AccessState =
  | 'loading'
  | 'signed_out'
  | 'unverified'
  | 'bootstrap_error'
  | 'pending'
  | 'rejected'
  | 'approved';

export const ACTIVE_BUILDING_STORAGE_KEY = 'shoplease_active_building_id';
const PIN_STORAGE_KEY = 'shoplease_app_pin_hash';
const AUTO_LOCK_STORAGE_KEY = 'shoplease_autolock_mins';
const LAST_ACTIVE_STORAGE_KEY = 'shoplease_last_active_at';
const SA_BOOTSTRAPPED_PREFIX = 'shoplease_sa_bootstrapped_';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  accessState: AccessState;
  authProgress: number;
  authStage: string;
  bootstrapError: string | null;
  retryAdminBootstrap: () => void;
  member: Member | null;
  accessRequest: AccessRequest | null;
  userBuildings: UserBuildingAccess[];
  activeBuildingId: string;
  switchBuilding: (buildingId: string) => void;
  role: MemberRole | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  pinLocked: boolean;
  hasPin: boolean;
  autoLockMinutes: number;
  setAutoLockMinutes: (mins: number) => void;
  lockAppNow: () => void;
  unlockWithPin: (pin: string) => boolean;
  setAppPin: (pin: string | null) => void;
  refreshUserVerification: () => Promise<boolean>;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function simpleHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `pin_${(h >>> 0).toString(16)}`;
}

function readAutoLockMinutes(): number {
  try {
    const raw = localStorage.getItem(AUTO_LOCK_STORAGE_KEY);
    if (raw === null) return 5;
    const n = Number(raw);
    return n === 0 || n === 2 || n === 5 || n === 15 ? n : 5;
  } catch {
    return 5;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userBuildings, setUserBuildings] = useState<UserBuildingAccess[]>([]);
  const [accessRequest, setAccessRequest] = useState<AccessRequest | null>(null);
  const [membershipLoaded, setMembershipLoaded] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [bootstrapAttempt, setBootstrapAttempt] = useState(0);

  const [storedBuildingId, setStoredBuildingId] = useState<string>(
    () => localStorage.getItem(ACTIVE_BUILDING_STORAGE_KEY) || ''
  );

  const [hasPin, setHasPin] = useState<boolean>(() => Boolean(localStorage.getItem(PIN_STORAGE_KEY)));
  const [pinLocked, setPinLocked] = useState<boolean>(() => Boolean(localStorage.getItem(PIN_STORAGE_KEY)));
  const [autoLockMinutes, setAutoLockMinutesState] = useState<number>(readAutoLockMinutes);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setUserBuildings([]);
        setAccessRequest(null);
        setMembershipLoaded(false);
        setBootstrapping(false);
        setBootstrapError(null);
      }
    });
    return unsub;
  }, []);

  // Cross-tab session & PIN synchronization
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === PIN_STORAGE_KEY) {
        const nextHasPin = Boolean(e.newValue);
        setHasPin(nextHasPin);
        if (!nextHasPin) setPinLocked(false);
      } else if (e.key === ACTIVE_BUILDING_STORAGE_KEY) {
        setStoredBuildingId(e.newValue || '');
      } else if (e.key === AUTO_LOCK_STORAGE_KEY) {
        setAutoLockMinutesState(readAutoLockMinutes());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Inactivity & background auto-lock when PIN is enabled
  useEffect(() => {
    if (!user || !user.emailVerified || !hasPin || pinLocked || autoLockMinutes <= 0) {
      return;
    }

    let lastActive = Date.now();
    try {
      localStorage.setItem(LAST_ACTIVE_STORAGE_KEY, String(lastActive));
    } catch {
      // Ignore storage errors
    }

    let lastSaved = lastActive;
    const markActivity = () => {
      const now = Date.now();
      lastActive = now;
      if (now - lastSaved > 10_000) {
        lastSaved = now;
        try {
          localStorage.setItem(LAST_ACTIVE_STORAGE_KEY, String(now));
        } catch {
          // Ignore storage errors
        }
      }
    };

    const checkTimeout = () => {
      if (Date.now() - lastActive >= autoLockMinutes * 60_000) {
        setPinLocked(true);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkTimeout();
      }
    };

    window.addEventListener('pointerdown', markActivity, { passive: true });
    window.addEventListener('keydown', markActivity, { passive: true });
    window.addEventListener('touchstart', markActivity, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    const interval = window.setInterval(checkTimeout, 15_000);

    return () => {
      window.removeEventListener('pointerdown', markActivity);
      window.removeEventListener('keydown', markActivity);
      window.removeEventListener('touchstart', markActivity);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(interval);
    };
  }, [user, hasPin, pinLocked, autoLockMinutes]);

  const retryAdminBootstrap = useCallback(() => {
    setBootstrapAttempt((n) => n + 1);
  }, []);

  const uid = user?.uid || '';
  const emailVerified = Boolean(user?.emailVerified);

  const normalizedEmail = (
    user?.email ||
    user?.providerData?.find((p) => p?.email)?.email ||
    ''
  )
    .trim()
    .toLowerCase()
    .slice(0, 254);

  const isSuperAdmin =
    emailVerified && normalizedEmail === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  useEffect(() => {
    const currentUser = auth.currentUser;
    if (!authReady || !uid || !emailVerified || !currentUser) {
      setUserBuildings([]);
      setAccessRequest(null);
      setMembershipLoaded(false);
      setBootstrapping(false);
      setBootstrapError(null);
      return;
    }

    const verifiedUser: User = currentUser;
    let cancelled = false;
    let unsubBuildings = () => {};
    let unsubRequest = () => {};
    const email = normalizedEmail;
    const displayName = (verifiedUser.displayName || email.split('@')[0] || 'Member').slice(0, 120);

    const buildingRef = doc(db, 'buildings', DEFAULT_BUILDING_ID);
    const memberRef = doc(db, 'buildings', DEFAULT_BUILDING_ID, 'members', uid);
    const legacyRequestRef = doc(db, 'buildings', DEFAULT_BUILDING_ID, 'requests', uid);
    const globalRequestRef = doc(db, 'accessRequests', uid);

    const userBldRef = doc(db, 'users', uid, 'buildings', DEFAULT_BUILDING_ID);
    const bootstrapCacheKey = `${SA_BOOTSTRAPPED_PREFIX}${uid}`;

    async function verifyAndHealAdmin(blocking: boolean): Promise<boolean> {
      if (!isSuperAdmin) return true;
      if (blocking && !cancelled) {
        setBootstrapping(true);
        setBootstrapError(null);
      }
      let step = 'check token';
      let tokenEmailVerified: unknown = verifiedUser.emailVerified;
      let tokenEmail: unknown = email;
      try {
        let tokenRes = await verifiedUser.getIdTokenResult();
        if (tokenRes.claims?.email_verified !== true) {
          step = 'refresh token';
          await verifiedUser.getIdToken(true);
          tokenRes = await verifiedUser.getIdTokenResult();
        }
        tokenEmailVerified = tokenRes.claims?.email_verified;
        tokenEmail = tokenRes.claims?.email;

        step = 'read admin records';
        const [bSnap, mSnap, ubSnap, rSnap] = await Promise.all([
          getDocFromServer(buildingRef),
          getDocFromServer(memberRef),
          getDocFromServer(userBldRef),
          getDocFromServer(legacyRequestRef),
        ]);

        const now = Timestamp.now();
        const writes: Array<Promise<unknown>> = [];
        let buildingName = (bSnap.data()?.name as string) || 'Commercial Complex';

        if (!bSnap.exists()) {
          step = 'create building';
          buildingName = 'Commercial Complex';
          writes.push(
            setDoc(buildingRef, {
              name: buildingName,
              address: 'Update building address in Settings',
              floors: 2,
              ownerProfile: {
                name: displayName || 'Building Owner',
                fatherName: '',
                age: 0,
                occupation: 'Business',
                aadhaarMasked: '',
                panMasked: '',
                address: '',
                phone: '',
              },
              defaults: {
                dueDay: 5,
                noticeDays: 60,
                escalationPct: 15,
                escalationYears: 2,
                gst: false,
                executionPlace: 'Hyderabad',
              },
              createdBy: uid,
              updatedBy: uid,
              createdAt: now,
              updatedAt: now,
            })
          );
        }

        if (!mSnap.exists()) {
          step = 'create admin member';
          writes.push(
            setDoc(memberRef, {
              uid,
              email,
              displayName,
              role: 'admin',
              approvedBy: uid,
              createdAt: now,
              updatedAt: now,
            })
          );
        }

        if (!ubSnap.exists()) {
          step = 'sync building access index';
          writes.push(
            setDoc(userBldRef, {
              uid,
              buildingId: DEFAULT_BUILDING_ID,
              buildingName,
              role: 'admin',
              grantedBy: uid,
              createdAt: now,
              updatedAt: now,
            })
          );
        }

        if (rSnap.exists()) {
          step = 'cleanup legacy request';
          writes.push(deleteDoc(legacyRequestRef));
        }

        if (writes.length > 0) {
          await Promise.all(writes);
        }

        try {
          localStorage.setItem(bootstrapCacheKey, '1');
        } catch {
          // Ignore storage quota errors
        }
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not initialize Super Admin account in Firestore.';
        const isOfflineErr =
          msg.toLowerCase().includes('offline') ||
          msg.toLowerCase().includes('unavailable') ||
          msg.toLowerCase().includes('network');
        if (!blocking && isOfflineErr) {
          return true;
        }
        try {
          localStorage.removeItem(bootstrapCacheKey);
        } catch {
          // Ignore storage errors
        }
        if (!cancelled) {
          setBootstrapError(
            `${msg} [step: ${step}, uid: ${uid}, tokenEmail: ${String(tokenEmail ?? 'none')}, verified: ${String(tokenEmailVerified)}]`
          );
        }
        return false;
      } finally {
        if (blocking && !cancelled) {
          setBootstrapping(false);
        }
      }
    }

    let gotBuildings = false;
    let gotReq = false;
    let createdRequest = false;
    let currentBuildingCount = 0;
    let currentReqExists = false;

    const maybeCreatePendingRequest = async (buildingCount: number, reqExists: boolean) => {
      if (
        !cancelled &&
        gotBuildings &&
        gotReq &&
        buildingCount === 0 &&
        !reqExists &&
        !createdRequest &&
        !isSuperAdmin
      ) {
        createdRequest = true;
        try {
          const now = Timestamp.now();
          await setDoc(globalRequestRef, {
            uid,
            email,
            displayName,
            status: 'pending',
            createdAt: now,
            updatedAt: now,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `accessRequests/${uid}`);
        }
      }
    };

    async function start() {
      let alreadyBootstrapped = false;
      if (isSuperAdmin && bootstrapAttempt === 0) {
        try {
          alreadyBootstrapped = localStorage.getItem(bootstrapCacheKey) === '1';
        } catch {
          alreadyBootstrapped = false;
        }
      }

      if (isSuperAdmin) {
        if (alreadyBootstrapped) {
          // Fast path: attach live listeners immediately and verify/heal in background
          void verifyAndHealAdmin(false);
        } else {
          const ready = await verifyAndHealAdmin(true);
          if (cancelled || !ready) return;
        }
      } else {
        // Ensure token has email_verified claim for freshly verified accounts without extra network hop when already verified
        try {
          const tokenRes = await verifiedUser.getIdTokenResult();
          if (tokenRes.claims?.email_verified !== true) {
            await verifiedUser.getIdToken(true);
          }
        } catch {
          // Ignore refresh fallback; snapshot listener will surface auth error if invalid
        }
        if (cancelled) return;
      }

      unsubBuildings = onSnapshot(
        query(collection(db, 'users', uid, 'buildings'), where('uid', '==', uid), limit(50)),
        (snap) => {
          gotBuildings = true;
          const accessList = snap.docs.map((d) => d.data() as UserBuildingAccess);
          currentBuildingCount = accessList.length;
          setUserBuildings(accessList);
          if (isSuperAdmin || (gotBuildings && gotReq)) {
            setMembershipLoaded(true);
          }
          maybeCreatePendingRequest(currentBuildingCount, currentReqExists);
        },
        (err) => {
          if (isSuperAdmin && !cancelled) {
            setBootstrapError(
              `${err instanceof Error ? err.message : 'Permission error'} [step: watch assigned buildings]`
            );
            return;
          }
          handleFirestoreError(err, OperationType.LIST, `users/${uid}/buildings`);
        }
      );

      if (!isSuperAdmin) {
        unsubRequest = onSnapshot(
          globalRequestRef,
          (snap) => {
            gotReq = true;
            currentReqExists = snap.exists();
            setAccessRequest(snap.exists() ? (snap.data() as AccessRequest) : null);
            if (gotBuildings && gotReq) {
              setMembershipLoaded(true);
            }
            maybeCreatePendingRequest(currentBuildingCount, currentReqExists);
          },
          (err) => {
            handleFirestoreError(err, OperationType.GET, `accessRequests/${uid}`);
          }
        );
      } else {
        gotReq = true;
      }
    }

    start();

    return () => {
      cancelled = true;
      unsubBuildings();
      unsubRequest();
    };
  }, [authReady, uid, emailVerified, normalizedEmail, isSuperAdmin, bootstrapAttempt]);

  const switchBuilding = useCallback((bId: string) => {
    setStoredBuildingId(bId);
    if (bId) {
      localStorage.setItem(ACTIVE_BUILDING_STORAGE_KEY, bId);
    } else {
      localStorage.removeItem(ACTIVE_BUILDING_STORAGE_KEY);
    }
  }, []);

  const activeBuildingId = useMemo(() => {
    if (isSuperAdmin) {
      return storedBuildingId || DEFAULT_BUILDING_ID;
    }
    if (userBuildings.length === 0) return '';
    if (storedBuildingId && userBuildings.some((b) => b.buildingId === storedBuildingId)) {
      return storedBuildingId;
    }
    return userBuildings[0].buildingId;
  }, [isSuperAdmin, userBuildings, storedBuildingId]);

  const refreshUserVerification = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    if (auth.currentUser.emailVerified) {
      await auth.currentUser.getIdToken(true);
    }
    setUser(auth.currentUser);
    setBootstrapAttempt((n) => n + 1);
    return Boolean(auth.currentUser?.emailVerified);
  };

  const refreshSession = useCallback(async (): Promise<void> => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    setUser(auth.currentUser);
  }, []);

  const logout = async () => {
    localStorage.removeItem(ACTIVE_BUILDING_STORAGE_KEY);
    localStorage.removeItem(LAST_ACTIVE_STORAGE_KEY);
    setStoredBuildingId('');
    await signOut(auth);
    await signOutNativeGoogle().catch(() => {});
    setUserBuildings([]);
    setAccessRequest(null);
    setBootstrapError(null);
    setPinLocked(Boolean(localStorage.getItem(PIN_STORAGE_KEY)));
  };

  const setAutoLockMinutes = useCallback((mins: number) => {
    const safe = mins === 0 || mins === 2 || mins === 5 || mins === 15 ? mins : 5;
    setAutoLockMinutesState(safe);
    try {
      localStorage.setItem(AUTO_LOCK_STORAGE_KEY, String(safe));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const lockAppNow = useCallback(() => {
    if (localStorage.getItem(PIN_STORAGE_KEY)) {
      setPinLocked(true);
    }
  }, []);

  const unlockWithPin = (pin: string): boolean => {
    const stored = localStorage.getItem(PIN_STORAGE_KEY);
    if (!stored) {
      setPinLocked(false);
      return true;
    }
    if (simpleHash(pin) === stored) {
      setPinLocked(false);
      try {
        localStorage.setItem(LAST_ACTIVE_STORAGE_KEY, String(Date.now()));
      } catch {
        // Ignore storage errors
      }
      return true;
    }
    return false;
  };

  const setAppPin = (pin: string | null) => {
    if (!pin) {
      localStorage.removeItem(PIN_STORAGE_KEY);
      localStorage.removeItem(LAST_ACTIVE_STORAGE_KEY);
      setHasPin(false);
      setPinLocked(false);
    } else {
      localStorage.setItem(PIN_STORAGE_KEY, simpleHash(pin));
      try {
        localStorage.setItem(LAST_ACTIVE_STORAGE_KEY, String(Date.now()));
      } catch {
        // Ignore storage errors
      }
      setHasPin(true);
      setPinLocked(false);
    }
  };

  let accessState: AccessState = 'loading';
  let authProgress = 18;
  let authStage = 'Checking session…';

  if (!authReady) {
    accessState = 'loading';
    authProgress = 18;
    authStage = 'Checking session…';
  } else if (!user) {
    accessState = 'signed_out';
  } else if (!user.emailVerified) {
    accessState = 'unverified';
  } else if (bootstrapError) {
    accessState = 'bootstrap_error';
  } else if (bootstrapping || !membershipLoaded) {
    accessState = 'loading';
    authProgress = bootstrapping ? 28 : 38;
    authStage = bootstrapping ? 'Preparing workspace access…' : 'Verifying building access…';
  } else if (isSuperAdmin) {
    accessState = 'approved';
    authProgress = 42;
    authStage = 'Syncing data…';
  } else if (userBuildings.length > 0) {
    accessState = 'approved';
    authProgress = 42;
    authStage = 'Syncing data…';
  } else if (accessRequest?.status === 'rejected') {
    accessState = 'rejected';
  } else {
    accessState = 'pending';
  }

  const activeAccess = useMemo(
    () => userBuildings.find((b) => b.buildingId === activeBuildingId) ?? null,
    [userBuildings, activeBuildingId]
  );

  const role: MemberRole | null = isSuperAdmin ? 'admin' : activeAccess?.role ?? null;
  const isAdmin = isSuperAdmin || role === 'admin';

  const member: Member | null = useMemo(() => {
    if (!uid || accessState !== 'approved') return null;
    const displayName = (
      user?.displayName ||
      normalizedEmail.split('@')[0] ||
      'Member'
    ).slice(0, 120);
    return {
      uid,
      email: normalizedEmail,
      displayName,
      role: role ?? 'user',
      approvedBy: activeAccess?.grantedBy || uid,
      createdAt: activeAccess?.createdAt,
      updatedAt: activeAccess?.updatedAt,
    };
  }, [uid, accessState, user?.displayName, normalizedEmail, role, activeAccess]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        accessState,
        authProgress,
        authStage,
        bootstrapError,
        retryAdminBootstrap,
        member,
        accessRequest,
        userBuildings,
        activeBuildingId,
        switchBuilding,
        role,
        isAdmin,
        isSuperAdmin,
        pinLocked,
        hasPin,
        autoLockMinutes,
        setAutoLockMinutes,
        lockAppNow,
        unlockWithPin,
        setAppPin,
        refreshUserVerification,
        refreshSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
