import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  ACTIVE_WORKSPACE_KEY,
  CURRENT_WORKSPACE,
  enterDevDemoWorkspace,
  exitDevDemoWorkspace,
  isDemoWorkspaceScope,
  isDevDemoEnvEnabled,
  isUserWorkspaceScope,
  persistWorkspaceForSession,
  readWorkspaceScope,
  scopeForUser,
  workspaceGuard,
  workspaceStorage,
} from '../db/workspaceScope';
import { prepareLegacyWorkspace, readLegacyBackup } from '../db/workspaceMigration';
import { initializeDatabase } from '../db/database';
import { suspendCurrentWorkspaceFocus, reconcileWorkspaceFocus } from '../db/workspaceFocus';
import { liveQuery } from 'dexie';
import { db } from '../db/database';
import { canOpenCachedWorkspace } from '../db/workspaceOffline';
import { claimPendingShareGrantsOnce, resetClaimedShareGrants } from '../db/shareGrantsClaim';
import { WorkspaceBootSkeleton } from '../components/layout/WorkspaceBootSkeleton';

let syncEnginePromise: Promise<typeof import('../db/syncEngine')> | null = null;
const loadSyncEngine = () => (syncEnginePromise ??= import('../db/syncEngine'));
let versionedSyncPromise: Promise<typeof import('../db/versionedSync')> | null = null;
const loadVersionedSync = () => (versionedSyncPromise ??= import('../db/versionedSync'));
let syncEntitiesPromise: Promise<typeof import('../db/syncEntities')> | null = null;
const loadSyncEntities = () => (syncEntitiesPromise ??= import('../db/syncEntities'));

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';
export type TriggerSyncResult = { status: 'synced' | 'skipped' | 'error'; error?: string };
export type AuthModalMode = 'signin' | 'signup' | 'forgot';

export interface SyncStatusContextType {
  syncStatus: SyncStatus;
  lastSyncedAt: Date | null;
  syncError: string | null;
  pendingCount: number;
  conflictCount: number;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  isConfigured: boolean;
  isOfflineWorkspace: boolean;
  isDemoMode: boolean;
  isDevDemoAvailable: boolean;
  isAuthModalOpen: boolean;
  authModalMode: AuthModalMode;
  openAuthModal: (mode?: AuthModalMode) => void;
  closeAuthModal: () => void;
  setAuthModalMode: (mode: AuthModalMode) => void;
  signInWithEmail: (email: string, password: string) => Promise<{ error: { message: string } | null }>;
  signInWithGoogle: () => Promise<{ error: { message: string } | null }>;
  signUpWithEmail: (email: string, password: string, fullName?: string) => Promise<{ error: { message: string } | null; data: Awaited<ReturnType<typeof supabase.auth.signUp>>['data'] | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: { message: string } | null }>;
  triggerSync: () => Promise<TriggerSyncResult>;
  enterDevDemoMode: () => void;
  exitDevDemoMode: () => void;
  resetDevDemoMode: () => Promise<void>;
}
const AuthContext = createContext<AuthContextType | undefined>(undefined);
const SyncStatusContext = createContext<SyncStatusContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [offlineWorkspace, setOfflineWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const [legacyRecovery, setLegacyRecovery] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [conflictCount, setConflictCount] = useState(0);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('signin');
  const userRef = useRef<User | null>(null);
  const readyScopeRef = useRef<string | null>(null);
  const isSyncingRef = useRef(false);
  const initiallySyncedUser = useRef<string | null>(null);
  const capturedBaselinesUserRef = useRef<string | null>(null);
  const initialSyncTimerRef = useRef<number | null>(null);
  const lastFullSyncAtRef = useRef<number>(0);
  const dirtyLocalTablesRef = useRef<Set<string>>(new Set());
  const followUpPushTimerRef = useRef<number | null>(null);
  const departedAt = useRef<Date | null>(null);
  const offlineRef = useRef(false);
  const isConfigured = isSupabaseConfigured();
  const isDevDemoAvailable = isDevDemoEnvEnabled();
  const isDemoMode = isDevDemoAvailable && isDemoWorkspaceScope(CURRENT_WORKSPACE);

  useEffect(() => {
    if (!workspaceError) return;
    let mounted = true;
    void readLegacyBackup().then(({ backup }) => { if (mounted) setLegacyRecovery(backup); }).catch(() => {});
    return () => { mounted = false; };
  }, [workspaceError]);

  const runSync = useCallback(async (userId: string, mode: 'full' | 'push' = 'full'): Promise<TriggerSyncResult> => {
    if (isDemoMode || isSyncingRef.current || !isConfigured || readyScopeRef.current !== CURRENT_WORKSPACE) {
      return { status: 'skipped' };
    }
    if (mode === 'full' && initialSyncTimerRef.current !== null) {
      window.clearTimeout(initialSyncTimerRef.current);
      initialSyncTimerRef.current = null;
    }
    if (followUpPushTimerRef.current !== null) {
      window.clearTimeout(followUpPushTimerRef.current);
      followUpPushTimerRef.current = null;
    }
    isSyncingRef.current = true;
    setSyncError(null);
    setSyncStatus('syncing');
    const dirtySnapshot = new Set(dirtyLocalTablesRef.current);
    dirtyLocalTablesRef.current.clear();
    let syncSucceeded = false;
    try {
      workspaceGuard.assertAccount(userId);
      const [{ captureUnversionedRows }, syncEngine] = await Promise.all([
        loadVersionedSync(),
        loadSyncEngine(),
      ]);
      if (capturedBaselinesUserRef.current !== userId) {
        await captureUnversionedRows(db, userId);
        capturedBaselinesUserRef.current = userId;
      }
      // Claim pending share invitations once per login / manual full refresh, not on every edit.
      if (mode === 'full') {
        await claimPendingShareGrantsOnce(userId);
      }
      const result =
        mode === 'push'
          ? await syncEngine.pushPendingChangesToCloud(userId, { onlyTables: dirtySnapshot })
          : await syncEngine.syncAllWithCloud(userId);
      workspaceGuard.assertAccount(userId);
      if (userRef.current?.id !== userId) return { status: 'skipped' };
      syncSucceeded = result.success;
      if (result.success) {
        setSyncStatus('synced');
        setLastSyncedAt(new Date());
      } else {
        for (const t of dirtySnapshot) dirtyLocalTablesRef.current.add(t);
        setSyncStatus('error');
        setSyncError(result.error ?? 'تعذرت المزامنة');
      }
      if (mode === 'full') {
        lastFullSyncAtRef.current = Date.now();
        if (!result.success || result.localMutations === undefined || result.localMutations > 0) {
          window.dispatchEvent(
            new CustomEvent('lifeos:sync-pulled', {
              detail: { mode, success: result.success, localMutations: result.localMutations },
            })
          );
        }
      }
      return result.success
        ? { status: 'synced' }
        : { status: 'error', error: result.error ?? 'تعذرت المزامنة' };
    } catch (error) {
      for (const t of dirtySnapshot) dirtyLocalTablesRef.current.add(t);
      const message = error instanceof Error ? error.message : 'تعذرت المزامنة';
      if (userRef.current?.id === userId && readyScopeRef.current === CURRENT_WORKSPACE) {
        setSyncStatus('error');
        setSyncError(message);
      }
      return { status: 'error', error: message };
    } finally {
      isSyncingRef.current = false;
      if (userRef.current?.id === userId && readyScopeRef.current === CURRENT_WORKSPACE) {
        if (mode === 'push') {
          void loadSyncEngine()
            .then(({ getFastPendingSyncCount }) => getFastPendingSyncCount(userId))
            .then((count) => {
              if (userRef.current?.id === userId) {
                setPendingCount(
                  syncSucceeded && dirtyLocalTablesRef.current.size === 0
                    ? count
                    : Math.max(count, dirtyLocalTablesRef.current.size)
                );
              }
            })
            .catch(() => setSyncStatus('error'));
        } else {
          void loadSyncEngine()
            .then(({ getPendingSyncCount }) => getPendingSyncCount(userId))
            .then((count) => {
              if (userRef.current?.id === userId) setPendingCount(count);
            })
            .catch(() => setSyncStatus('error'));
        }
        if (
          syncSucceeded &&
          dirtyLocalTablesRef.current.size > 0 &&
          (typeof navigator === 'undefined' || navigator.onLine) &&
          followUpPushTimerRef.current === null
        ) {
          followUpPushTimerRef.current = window.setTimeout(() => {
            followUpPushTimerRef.current = null;
            if (
              !isSyncingRef.current &&
              userRef.current?.id === userId &&
              readyScopeRef.current === CURRENT_WORKSPACE &&
              dirtyLocalTablesRef.current.size > 0 &&
              (typeof navigator === 'undefined' || navigator.onLine)
            ) {
              void runSync(userId, 'push');
            }
          }, 1500);
        }
      }
    }
  }, [isConfigured, isDemoMode]);

  const triggerSync = useCallback(async (): Promise<TriggerSyncResult> => {
    if (isDemoMode) return { status: 'skipped' };
    const id = userRef.current?.id;
    if (!id || isSyncingRef.current) return { status: 'skipped' };
    if (typeof navigator !== 'undefined' && !navigator.onLine) return { status: 'skipped' };
    try {
      workspaceGuard.assertAccount(id);
      resetClaimedShareGrants();
      const { retryFailedMutations } = await loadSyncEngine();
      await retryFailedMutations(id);
      return await runSync(id, 'full');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'تعذرت المزامنة';
      setSyncStatus('error');
      setSyncError(message);
      return { status: 'error', error: message };
    }
  }, [isDemoMode, runSync]);

  const scheduleDeferredInitialSync = useCallback((userId: string) => {
    if (initialSyncTimerRef.current !== null) {
      window.clearTimeout(initialSyncTimerRef.current);
    }
    initialSyncTimerRef.current = window.setTimeout(() => {
      initialSyncTimerRef.current = null;
      const run = () => {
        if (
          !isSyncingRef.current &&
          userRef.current?.id === userId &&
          readyScopeRef.current === CURRENT_WORKSPACE
        ) {
          void runSync(userId, 'full');
        }
      };
      if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
        (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number })
          .requestIdleCallback(run, { timeout: 2000 });
      } else {
        run();
      }
    }, 4500);
  }, [runSync]);

  useEffect(() => {
    let disposed = false;
    let generation = 0;

    if (isDemoMode && import.meta.env.DEV) {
      void (async () => {
        try {
          await initializeDatabase();
          const { seedDevDemoDatabase } = await import('../db/devDemoSeed');
          await seedDevDemoDatabase(db);
          await reconcileWorkspaceFocus();
          if (disposed) return;
          userRef.current = null;
          workspaceGuard.bindSession(null);
          setUser(null);
          setSession(null);
          offlineRef.current = false;
          setOfflineWorkspace(false);
          setSyncStatus('idle');
          setSyncError(null);
          setPendingCount(0);
          setConflictCount(0);
          setLastSyncedAt(null);
          readyScopeRef.current = 'demo';
          setWorkspaceReady(true);
          setIsLoading(false);
        } catch (error) {
          if (!disposed) {
            setWorkspaceError(error instanceof Error ? error.message : 'تعذر تجهيز بيئة التجربة.');
            setIsLoading(false);
          }
        }
      })();
      return () => {
        disposed = true;
        readyScopeRef.current = null;
      };
    }
    const acceptSession = (nextSession: Session | null) => {
      if (disposed) return;
      const request = ++generation;
      const nextUser = nextSession?.user ?? null;
      const id = nextUser?.id ?? null;
      userRef.current = nextUser;
      workspaceGuard.bindSession(id);
      setUser(nextUser);
      setSession(nextSession);
      offlineRef.current = false;
      setOfflineWorkspace(false);
      if (nextSession && window.location.hash.includes('access_token')) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      try {
        const scope = scopeForUser(id);
        if (readyScopeRef.current === scope && readWorkspaceScope() === scope) {
          if (id && initiallySyncedUser.current !== id) {
            initiallySyncedUser.current = id;
            scheduleDeferredInitialSync(id);
          }
          return;
        }
        resetClaimedShareGrants();
        capturedBaselinesUserRef.current = null;
        if (initialSyncTimerRef.current !== null) {
          window.clearTimeout(initialSyncTimerRef.current);
          initialSyncTimerRef.current = null;
        }
        readyScopeRef.current = null;
        setWorkspaceReady(false);
        setIsLoading(true);
        setWorkspaceError('');
        setSyncStatus('idle');
        setSyncError(null);
        setPendingCount(0);
        setConflictCount(0);
        setLastSyncedAt(null);
        const needsReload = persistWorkspaceForSession(id);
        const changedAt = new Date();
        if (needsReload) departedAt.current ??= changedAt;
        // Never await Supabase APIs inside onAuthStateChange's callback.
        setTimeout(() => {
          void (async () => {
            if (needsReload) await suspendCurrentWorkspaceFocus(departedAt.current ?? changedAt);
            await prepareLegacyWorkspace();
            if (disposed || request !== generation) return;
            if (needsReload) { window.location.reload(); return; }
            await initializeDatabase();
            await reconcileWorkspaceFocus();
            if (disposed || request !== generation) return;
            readyScopeRef.current = CURRENT_WORKSPACE;
            setWorkspaceReady(true);
            setIsLoading(false);
            if (id && initiallySyncedUser.current !== id) {
              initiallySyncedUser.current = id;
              scheduleDeferredInitialSync(id);
            }
          })().catch(error => {
            if (!disposed && request === generation) {
              setWorkspaceError(error instanceof Error ? error.message : 'تعذر تجهيز بيانات الحساب.');
              setIsLoading(false);
            }
          });
        }, 0);
      } catch (error) {
        readyScopeRef.current = null;
        setWorkspaceReady(false);
        setWorkspaceError(error instanceof Error ? error.message : 'تعذر فتح مساحة الحساب.');
        setIsLoading(false);
      }
    };

    const readInitialSession = () => {
      const request = ++generation;
      setTimeout(() => {
        void supabase.auth.getSession().then(async ({ data, error }) => {
          if (disposed || request !== generation) return;
          if (!error) { acceptSession(data.session); return; }
          if (!await canOpenCachedWorkspace(error)) throw error;
          if (disposed || request !== generation) return;
          if (readyScopeRef.current !== CURRENT_WORKSPACE) {
            await prepareLegacyWorkspace();
            await initializeDatabase();
            await reconcileWorkspaceFocus();
          }
          if (disposed || request !== generation || readWorkspaceScope() !== CURRENT_WORKSPACE) return;
          // Keep last-selected local data available during a retryable network outage.
          // Do not invent a Supabase user/session or enable cloud mutations.
          userRef.current = null;
          initiallySyncedUser.current = null;
          workspaceGuard.bindSession(null);
          setUser(null); setSession(null);
          offlineRef.current = true;
          setOfflineWorkspace(true);
          readyScopeRef.current = CURRENT_WORKSPACE;
          setWorkspaceReady(true); setIsLoading(false); setWorkspaceError('');
          setSyncStatus('error'); setSyncError('بيانات الحساب متاحة محليًا؛ تجديد الدخول والمزامنة متوقفان لحين عودة الاتصال.');
          if (isUserWorkspaceScope(CURRENT_WORKSPACE)) {
            const offlineUid = CURRENT_WORKSPACE.slice(5);
            window.setTimeout(() => {
              if (!disposed && readyScopeRef.current === CURRENT_WORKSPACE && capturedBaselinesUserRef.current !== offlineUid) {
                void loadVersionedSync()
                  .then(({ captureUnversionedRows }) => captureUnversionedRows(db, offlineUid))
                  .then(() => { capturedBaselinesUserRef.current = offlineUid; })
                  .catch(() => {});
              }
            }, 2500);
          }
        }).catch(error => {
          if (!disposed && request === generation) {
            readyScopeRef.current = null;
            setWorkspaceReady(false);
            setWorkspaceError(error instanceof Error ? error.message : 'تعذر قراءة جلسة الحساب.');
            setIsLoading(false);
          }
        });
      }, 0);
    };
    let unsubscribe = () => {};
    if (isConfigured) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
        if (event === 'INITIAL_SESSION' && !nextSession && isUserWorkspaceScope(CURRENT_WORKSPACE)) readInitialSession();
        else acceptSession(nextSession);
      });
      unsubscribe = () => subscription.unsubscribe();
      // Generation checks prevent a stale bootstrap read undoing a newer auth event.
      readInitialSession();
    } else acceptSession(null);

    const handleOnline = () => {
      if (userRef.current?.id) void runSync(userRef.current.id, 'full');
      else if (offlineRef.current) readInitialSession();
    };
    const handlePending = () => {
      if (readyScopeRef.current !== CURRENT_WORKSPACE) return;
      setSyncStatus((prev) => (prev === 'idle' ? prev : 'idle'));
      const id = userRef.current?.id;
      if (id) {
        void loadSyncEngine()
          .then(({ getFastPendingSyncCount }) => getFastPendingSyncCount(id))
          .then((count) => {
            if (userRef.current?.id === id) {
              setPendingCount(Math.max(count, dirtyLocalTablesRef.current.size));
            }
          })
          .catch(() => setSyncStatus('error'));
      }
    };
    const handleOffline = () => setSyncStatus('idle');
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== ACTIVE_WORKSPACE_KEY && event.key !== null) return;
      try {
        if (readWorkspaceScope() === CURRENT_WORKSPACE) return;
      } catch { /* Fail closed if the workspace marker is damaged. */ }
      workspaceGuard.bindSession(null);
      readyScopeRef.current = null;
      setWorkspaceReady(false);
      setIsLoading(true);
      departedAt.current ??= new Date();
      void suspendCurrentWorkspaceFocus(departedAt.current).then(() => window.location.reload()).catch(error => {
        setWorkspaceError(error instanceof Error ? error.message : 'تعذر إيقاف جلسة التركيز.');
        setIsLoading(false);
      });
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('lifeos:sync-pending', handlePending);
    window.addEventListener('storage', handleStorage);
    return () => {
      disposed = true;
      ++generation;
      readyScopeRef.current = null;
      if (initialSyncTimerRef.current !== null) {
        window.clearTimeout(initialSyncTimerRef.current);
        initialSyncTimerRef.current = null;
      }
      unsubscribe();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('lifeos:sync-pending', handlePending);
      window.removeEventListener('storage', handleStorage);
    };
  }, [isConfigured, isDemoMode, runSync, scheduleDeferredInitialSync]);

  useEffect(() => {
    if (!workspaceReady || !user?.id || offlineWorkspace || isDemoMode) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let disposed = false;

    const schedulePush = (sourceTable?: string) => {
      if (disposed) return;
      if (sourceTable && sourceTable !== 'pendingSync') {
        dirtyLocalTablesRef.current.add(sourceTable);
      }
      if (isSyncingRef.current) return;
      setSyncStatus((prev) => (prev === 'idle' ? prev : 'idle'));
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!disposed && !isSyncingRef.current) void runSync(user.id, 'push');
      }, 1500);
    };

    // O(1) Dexie table hooks replace the previous 48-table liveQuery + JSON.stringify scan
    const cleanups: Array<() => void> = [];
    void loadSyncEntities()
      .then(({ SYNC_ENTITIES }) => {
        if (disposed) return;
        const watchedTableNames = new Set<string>([
          ...SYNC_ENTITIES.map((e) => e.local),
          'pendingSync',
        ]);

        for (const tableName of watchedTableNames) {
          try {
            const table = db.table(tableName);
            const onCreate = () => schedulePush(tableName);
            const onUpdate = () => schedulePush(tableName);
            const onDelete = () => schedulePush(tableName);
            table.hook('creating', onCreate);
            table.hook('updating', onUpdate);
            table.hook('deleting', onDelete);
            cleanups.push(() => {
              table.hook('creating').unsubscribe(onCreate);
              table.hook('updating').unsubscribe(onUpdate);
              table.hook('deleting').unsubscribe(onDelete);
            });
          } catch {
            // Skip optional tables unavailable in current schema
          }
        }
      })
      .catch(() => {});

    const FULL_SYNC_INTERVAL_MS = 10 * 60 * 1000;
    const periodicFullSync = window.setInterval(() => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (Date.now() - lastFullSyncAtRef.current < FULL_SYNC_INTERVAL_MS) return;
      void runSync(user.id, 'full');
    }, FULL_SYNC_INTERVAL_MS);
    const VISIBILITY_SYNC_COOLDOWN_MS = 45 * 1000;
    const handleVisibilityChange = () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (isSyncingRef.current) return;
      if (Date.now() - lastFullSyncAtRef.current < VISIBILITY_SYNC_COOLDOWN_MS) return;
      void runSync(user.id, 'full');
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      disposed = true;
      clearTimeout(timer);
      if (followUpPushTimerRef.current !== null) {
        window.clearTimeout(followUpPushTimerRef.current);
        followUpPushTimerRef.current = null;
      }
      window.clearInterval(periodicFullSync);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      cleanups.forEach((fn) => fn());
    };
  }, [workspaceReady, user?.id, offlineWorkspace, isDemoMode, runSync]);

  useEffect(() => {
    if (!workspaceReady) return;
    const subscription = liveQuery(() => db.syncConflicts.count()).subscribe({
      next: (count) => setConflictCount(count),
      error: (err) => console.error('Failed to observe sync conflicts count:', err),
    });
    return () => subscription.unsubscribe();
  }, [workspaceReady]);

  const openAuthModal = (mode: AuthModalMode = 'signin') => { setAuthModalMode(mode); setIsAuthModalOpen(true); };
  const closeAuthModal = () => setIsAuthModalOpen(false);
  const signInWithEmail = async (email: string, password: string) => {
    if (!isConfigured) return { error: { message: 'خدمة الحسابات غير مهيأة' } };
    const result = await supabase.auth.signInWithPassword({ email, password });
    if (!result.error) closeAuthModal();
    return { error: result.error };
  };
  const signInWithGoogle = async () => {
    if (!isConfigured) return { error: { message: 'خدمة الحسابات غير مهيأة' } };
    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const result = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });
    return { error: result.error };
  };
  const signUpWithEmail = async (email: string, password: string, fullName?: string) => {
    if (!isConfigured) return { error: { message: 'خدمة الحسابات غير مهيأة' }, data: null };
    const result = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName || email.split('@')[0] } } });
    return { error: result.error, data: result.data };
  };
  const signOut = async () => {
    if (!isConfigured) return;
    readyScopeRef.current = null;
    workspaceGuard.bindSession(null);
    setWorkspaceReady(false);
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'تعذر تسجيل الخروج؛ أعد المحاولة.';
      // Never reopen old data if a concurrent auth event already changed the identity.
      let unchanged = false;
      try { unchanged = scopeForUser(userRef.current?.id ?? null) === CURRENT_WORKSPACE && readWorkspaceScope() === CURRENT_WORKSPACE; } catch { /* Keep the gate closed. */ }
      if (unchanged) {
        workspaceGuard.bindSession(userRef.current?.id ?? null);
        readyScopeRef.current = CURRENT_WORKSPACE;
        setWorkspaceReady(true);
        setSyncStatus('error');
        setSyncError(message);
      } else setWorkspaceError(message);
      setIsLoading(false);
    }
  };
  const resetPassword = async (email: string) => {
    if (!isConfigured) return { error: { message: 'خدمة الحسابات غير مهيأة' } };
    const result = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    return { error: result.error };
  };
  const retryWorkspace = async () => {
    try {
      if (departedAt.current) await suspendCurrentWorkspaceFocus(departedAt.current);
      window.location.reload();
    } catch (error) { setWorkspaceError(error instanceof Error ? error.message : 'تعذرت إعادة المحاولة.'); }
  };

  const enterDevDemoMode = useCallback(() => {
    if (!import.meta.env.DEV || !isDevDemoAvailable) return;
    void suspendCurrentWorkspaceFocus(new Date())
      .catch(() => {})
      .finally(() => {
        if (enterDevDemoWorkspace()) window.location.reload();
      });
  }, [isDevDemoAvailable]);

  const exitDevDemoMode = useCallback(() => {
    if (!isDemoMode) return;
    void suspendCurrentWorkspaceFocus(new Date())
      .catch(() => {})
      .finally(() => {
        if (exitDevDemoWorkspace()) window.location.reload();
      });
  }, [isDemoMode]);

  const resetDevDemoMode = useCallback(async () => {
    if (!import.meta.env.DEV || !isDemoMode) return;
    const { resetDevDemoDatabase } = await import('../db/devDemoSeed');
    await resetDevDemoDatabase(db, workspaceStorage, () => initializeDatabase());
    window.location.reload();
  }, [isDemoMode]);

  const contextValue = useMemo<AuthContextType>(() => ({
    user, session, isLoading, isConfigured, isOfflineWorkspace: offlineWorkspace, isDemoMode, isDevDemoAvailable,
    isAuthModalOpen, authModalMode, openAuthModal, closeAuthModal, setAuthModalMode,
    signInWithEmail, signInWithGoogle, signUpWithEmail, signOut, resetPassword, triggerSync,
    enterDevDemoMode, exitDevDemoMode, resetDevDemoMode,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [
    user, session, isLoading, isConfigured, offlineWorkspace, isDemoMode, isDevDemoAvailable,
    isAuthModalOpen, authModalMode, triggerSync, enterDevDemoMode, exitDevDemoMode, resetDevDemoMode,
  ]);

  const syncStatusValue = useMemo<SyncStatusContextType>(() => ({
    syncStatus, lastSyncedAt, syncError, pendingCount, conflictCount,
  }), [syncStatus, lastSyncedAt, syncError, pendingCount, conflictCount]);

  return <AuthContext.Provider value={contextValue}>
    <SyncStatusContext.Provider value={syncStatusValue}>
      {workspaceReady ? <>
        {offlineWorkspace && <p role="status" dir="rtl" className="fixed bottom-20 inset-x-4 z-[90] rounded-xl bg-amber-950 border border-amber-500/40 p-3 text-xs text-amber-100 shadow-lg">بيانات الحساب المحفوظة متاحة محليًا. المزامنة متوقفة لحين عودة الاتصال أو تسجيل الدخول.</p>}
        {children}
      </> : workspaceError ? <main dir="rtl" className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6">
        <section role="alert" className="max-w-md text-center space-y-4">
          <h1 className="text-xl font-bold">تعذر فتح بيانات الحساب</h1>
          <p className="text-sm leading-relaxed">{workspaceError}</p>
          <button type="button" onClick={() => void retryWorkspace()} className="px-5 py-3 rounded-xl bg-teal-700 font-bold">إعادة المحاولة</button>
          {legacyRecovery && <button type="button" className="block mx-auto text-teal-300 underline py-2" onClick={() => {
            const url = URL.createObjectURL(new Blob([legacyRecovery], { type: 'application/json' }));
            const link = document.createElement('a');
            link.href = url; link.download = 'lifeos-before-account-separation.json'; link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}>تنزيل نسخة البيانات القديمة قبل إعادة المحاولة</button>}
        </section>
      </main> : <WorkspaceBootSkeleton variant="auto" />}
    </SyncStatusContext.Provider>
  </AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

export const useSyncStatus = (): SyncStatusContextType => {
  const context = useContext(SyncStatusContext);
  if (!context) throw new Error('useSyncStatus must be used within an AuthProvider');
  return context;
};
