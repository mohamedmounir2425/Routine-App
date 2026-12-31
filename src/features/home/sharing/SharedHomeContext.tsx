import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { App } from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Bell, CheckCircle2 } from 'lucide-react';
import { db } from '../../../db/database';
import { supabase, isSupabaseConfigured } from '../../../lib/supabase';
import { SYNC_ENTITIES } from '../../../db/syncEntities';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import { useAuth } from '../../../context/AuthContext';
import type { HouseholdItem } from '../inventory/householdItemModel';
import type { InventoryItem } from '../inventory/inventoryModel';
import type { ShoppingItem } from '../shopping/shoppingModel';
import type { Recipe } from '../recipes/recipeModel';
import type { LifeTask, HomeProject } from '../../../types';
import { getShareScopeLabel, type ShareGrant, type SharePermission, type ShareSectionScope } from './shareModel';
import { respondToShareInvite } from './shareRepository';
import {
  adjustInventoryDeltaCloud,
  emitHomeCollabEvent,
  fetchCloudCollabNotifications,
  fetchIncomingShareGrants,
  fetchShareParticipantProfiles,
  respondToShareGrantCloud,
  subscribeHomeCollaboration,
  type HomeCollabEvent,
  type OnlineParticipant,
} from './homeRealtimeService';
import {
  mergeCloudNotifications,
  pushCollabNotification,
  shouldShowPopupToast,
} from './notificationCenterStore';

export type SharedSectionKey = keyof SharedHomePermissions;
export type SharedSectionPermission = 'none' | 'view' | 'edit';

export interface SharedHomePermissions {
  kitchen_inventory: SharedSectionPermission;
  shopping: SharedSectionPermission;
  recipes: SharedSectionPermission;
  home_tasks: SharedSectionPermission;
  home_projects: SharedSectionPermission;
}

export interface SharedHomeSnapshot {
  ownerUserId: string;
  ownerDisplayName: string;
  permissions: SharedHomePermissions;
  householdItems: HouseholdItem[];
  inventoryItems: InventoryItem[];
  shoppingItems: ShoppingItem[];
  recipes: Recipe[];
  tasks: LifeTask[];
  projects: HomeProject[];
}

export interface SharedWithMeTask {
  grantId: string;
  ownerUserId: string;
  ownerDisplayName: string;
  permission: SharePermission;
  task: LifeTask;
}

export interface SharedHomeOption {
  ownerUserId: string;
  ownerDisplayName: string;
  permissions: SharedHomePermissions;
}

export interface ActiveParticipant {
  key: string;
  userId?: string;
  name: string;
  scope: string;
}

export interface QuickSharePreset {
  mode?: 'full' | 'kitchen' | 'custom' | 'task';
  preselectedScope?: ShareSectionScope;
  preselectedTaskId?: string;
  preselectedTaskTitle?: string;
  prefillEmail?: string;
  prefillName?: string;
}

interface SharedHomeContextValue {
  /** Currently selected shared space owner ID, or null when viewing own personal space */
  activeSharedOwnerId: string | null;
  setActiveSharedOwnerId: (ownerId: string | null) => void;
  availableSharedHomes: SharedHomeOption[];
  localGrants: ShareGrant[];
  incomingGrants: ShareGrant[];
  pendingIncoming: ShareGrant[];
  activeParticipants: ActiveParticipant[];
  onlineUsers: OnlineParticipant[];
  sharedWithMeTasks: SharedWithMeTask[];
  participantProfiles: Record<string, string>;
  sharedData: SharedHomeSnapshot | null;
  loadingShared: boolean;
  sharedError: string | null;
  isViewingShared: boolean;
  currentActorName: string;
  sectionPermission: (section: SharedSectionKey) => SharedSectionPermission;
  resolveUserName: (userId?: string | null, fallback?: string) => string;
  getFirstAccessibleRouteForHome: (permissions?: SharedHomePermissions) => string;
  quickShareState: { open: boolean; preset?: QuickSharePreset };
  openQuickShare: (preset?: QuickSharePreset) => void;
  closeQuickShare: () => void;
  refreshSharedHome: () => Promise<void>;
  refreshIncomingGrants: () => Promise<void>;
  respondToInvite: (grant: ShareGrant, decision: 'accepted' | 'declined') => Promise<boolean>;
  toggleSharedTask: (ownerUserId: string, taskId: string, nextCompleted: boolean) => Promise<void>;
  mutateSharedRow: (
    table: 'household_items' | 'inventory_items' | 'shopping_items' | 'stock_receipts' | 'recipes' | 'life_tasks' | 'projects',
    id: string,
    action: 'upsert' | 'delete',
    localRow?: Record<string, unknown> | null
  ) => Promise<void>;
  adjustSharedInventoryDelta: (batchId: string, delta: number, note?: string) => Promise<void>;
}

const SharedHomeContext = createContext<SharedHomeContextValue | null>(null);

const ACTIVE_SHARED_OWNER_KEY = 'home_active_shared_owner_v1';

function sectionFromPathname(pathname: string): string {
  if (pathname.startsWith('/home/shopping')) return 'المشتريات';
  if (pathname.startsWith('/home/inventory')) return 'خزين البيت';
  if (pathname.startsWith('/home/recipes')) return 'أكلات البيت';
  if (pathname.startsWith('/home/tasks') || pathname.startsWith('/home/routines') || pathname.startsWith('/home/maintenance')) return 'المهام';
  if (pathname.startsWith('/home/projects')) return 'مشاريع المنزل';
  if (pathname.startsWith('/home/sharing')) return 'المشاركة';
  return 'الرئيسية';
}

function mapCloudRows<T>(tableName: string, rows: unknown): T[] {
  if (!Array.isArray(rows)) return [];
  const entity = SYNC_ENTITIES.find(e => e.cloud === tableName);
  if (!entity) return [];
  return rows.map(r => entity.fromCloud(r as Record<string, unknown>) as unknown as T);
}

function mergePerm(a: SharedSectionPermission, b: SharedSectionPermission): SharedSectionPermission {
  const rank: Record<SharedSectionPermission, number> = { none: 0, view: 1, edit: 2 };
  return rank[b] > rank[a] ? b : a;
}

function derivePermissionsFromGrants(grants: ShareGrant[]): SharedHomePermissions {
  const perms: SharedHomePermissions = {
    kitchen_inventory: 'none',
    shopping: 'none',
    recipes: 'none',
    home_tasks: 'none',
    home_projects: 'none',
  };
  for (const g of grants) {
    if (g.status !== 'accepted' || g.userSpaceId !== 'home') continue;
    const p: SharedSectionPermission = g.permission === 'edit' ? 'edit' : 'view';
    if (g.sectionScope === 'all') {
      perms.kitchen_inventory = mergePerm(perms.kitchen_inventory, p);
      perms.shopping = mergePerm(perms.shopping, p);
      perms.recipes = mergePerm(perms.recipes, p);
      perms.home_tasks = mergePerm(perms.home_tasks, p);
      perms.home_projects = mergePerm(perms.home_projects, p);
    } else if (g.sectionScope in perms) {
      const k = g.sectionScope as SharedSectionKey;
      perms[k] = mergePerm(perms[k], p);
    }
  }
  return perms;
}

export function getFirstAccessibleRoute(permissions?: SharedHomePermissions): string {
  if (!permissions) return '/home';
  if (permissions.shopping !== 'none') return '/home/shopping';
  if (permissions.kitchen_inventory !== 'none') return '/home/inventory';
  if (permissions.recipes !== 'none') return '/home/recipes';
  if (permissions.home_tasks !== 'none') return '/home/tasks';
  if (permissions.home_projects !== 'none') return '/home/projects';
  return '/home';
}

export const SharedHomeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { notification, message } = App.useApp();
  const { pathname: _pathname } = useLocation();
  void _pathname;
  const navigate = useNavigate();
  const { user, triggerSync } = useAuth();
  const currentUserId = CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : null;
  const seenEventIdsRef = useRef<Set<string>>(new Set());

  const [localGrants, setLocalGrants] = useState<ShareGrant[]>([]);
  const [incomingGrants, setIncomingGrants] = useState<ShareGrant[]>([]);
  const [sharedWithMeTasks, setSharedWithMeTasks] = useState<SharedWithMeTask[]>([]);
  const [participantProfiles, setParticipantProfiles] = useState<Record<string, string>>({});
  const [onlineUsers, setOnlineUsers] = useState<OnlineParticipant[]>([]);
  const [quickShareState, setQuickShareState] = useState<{ open: boolean; preset?: QuickSharePreset }>({
    open: false,
  });

  const [activeSharedOwnerId, setActiveSharedOwnerIdState] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(ACTIVE_SHARED_OWNER_KEY) || null;
    } catch {
      return null;
    }
  });
  const [sharedData, setSharedData] = useState<SharedHomeSnapshot | null>(null);
  const [loadingShared, setLoadingShared] = useState(false);
  const [sharedError, setSharedError] = useState<string | null>(null);

  const currentActorName = useMemo(() => {
    if (!user) return 'أنا';
    return (
      (user.user_metadata?.full_name as string | undefined) ||
      user.email?.split('@')[0] ||
      'عضو'
    );
  }, [user]);

  useEffect(() => {
    const sub = liveQuery(() => db.shareGrants.orderBy('invitedAt').reverse().toArray()).subscribe({
      next: setLocalGrants,
      error: () => setLocalGrants([]),
    });
    return () => sub.unsubscribe();
  }, []);

  const setActiveSharedOwnerId = useCallback((ownerId: string | null) => {
    setActiveSharedOwnerIdState(ownerId);
    try {
      if (ownerId) sessionStorage.setItem(ACTIVE_SHARED_OWNER_KEY, ownerId);
      else sessionStorage.removeItem(ACTIVE_SHARED_OWNER_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const openQuickShare = useCallback((preset?: QuickSharePreset) => {
    setQuickShareState({ open: true, preset });
  }, []);

  const closeQuickShare = useCallback(() => {
    setQuickShareState({ open: false });
  }, []);

  const hydrateCloudNotifications = useCallback(async () => {
    if (!currentUserId || !user || !isSupabaseConfigured()) return;
    const rows = await fetchCloudCollabNotifications(60);
    if (rows.length > 0) mergeCloudNotifications(rows);
  }, [currentUserId, user]);

  const refreshIncomingGrants = useCallback(async () => {
    if (!currentUserId || !user || !isSupabaseConfigured()) {
      setIncomingGrants([]);
      setSharedWithMeTasks([]);
      return;
    }
    const [grants, profiles, sharedTasksRes] = await Promise.all([
      fetchIncomingShareGrants(currentUserId),
      fetchShareParticipantProfiles(),
      supabase.rpc('read_shared_with_me_tasks').then(r => r.data, () => []),
      hydrateCloudNotifications(),
    ]);
    setIncomingGrants(grants);
    setParticipantProfiles(profiles);
    if (Array.isArray(sharedTasksRes)) {
      const taskEntity = SYNC_ENTITIES.find(e => e.cloud === 'life_tasks');
      setSharedWithMeTasks(
        sharedTasksRes
          .filter(item => item && item.task)
          .map(item => ({
            grantId: String(item.grantId),
            ownerUserId: String(item.ownerUserId),
            ownerDisplayName: String(item.ownerDisplayName || 'عضو مشارك'),
            permission: (item.permission === 'edit' ? 'edit' : 'view') as SharePermission,
            task: (taskEntity
              ? taskEntity.fromCloud(item.task as Record<string, unknown>)
              : item.task) as unknown as LifeTask,
          }))
      );
    }
  }, [currentUserId, user, hydrateCloudNotifications]);

  useEffect(() => {
    void refreshIncomingGrants();
  }, [refreshIncomingGrants]);

  const allMergedGrants = useMemo(() => {
    const byId = new Map<string, ShareGrant>();
    for (const g of localGrants) byId.set(g.id, g);
    for (const g of incomingGrants) byId.set(g.id, g);
    return [...byId.values()].sort((a, b) => b.invitedAt.localeCompare(a.invitedAt));
  }, [localGrants, incomingGrants]);

  const { pendingIncoming, activeParticipants, roomOwnerId } = useMemo(() => {
    if (!currentUserId) {
      return {
        pendingIncoming: [] as ShareGrant[],
        activeParticipants: [] as ActiveParticipant[],
        roomOwnerId: null as string | null,
      };
    }
    const incoming: ShareGrant[] = [];
    const participantsMap = new Map<string, ActiveParticipant>();
    let sharedOwner: string | null = activeSharedOwnerId;

    for (const g of allMergedGrants) {
      const isInviter = g.invitedByUserId === currentUserId;
      if (!isInviter && g.status === 'pending') {
        incoming.push(g);
      }
      if (g.status === 'accepted') {
        const otherUid = isInviter ? (g.sharedWithUserId ?? undefined) : g.invitedByUserId;
        const otherKey = otherUid ?? g.invitedEmail ?? g.id;
        if (!isInviter && !sharedOwner && g.userSpaceId === 'home') sharedOwner = g.invitedByUserId;
        const resolvedName =
          (otherUid ? participantProfiles[otherUid] : undefined) ||
          g.partnerDisplayName ||
          g.invitedEmail ||
          'عضو مشارك';
        if (!participantsMap.has(otherKey)) {
          participantsMap.set(otherKey, {
            key: otherKey,
            userId: otherUid,
            name: resolvedName,
            scope: g.taskId ? 'مهمة مشتركة' : getShareScopeLabel(g.sectionScope),
          });
        }
      }
    }

    return {
      pendingIncoming: incoming,
      activeParticipants: [...participantsMap.values()],
      roomOwnerId: sharedOwner || (participantsMap.size > 0 ? currentUserId : null),
    };
  }, [allMergedGrants, currentUserId, participantProfiles, activeSharedOwnerId]);

  const availableSharedHomes = useMemo<SharedHomeOption[]>(() => {
    const byOwner = new Map<string, ShareGrant[]>();
    for (const g of incomingGrants) {
      if (g.status === 'accepted' && g.userSpaceId === 'home') {
        const list = byOwner.get(g.invitedByUserId) ?? [];
        list.push(g);
        byOwner.set(g.invitedByUserId, list);
      }
    }
    const options: SharedHomeOption[] = [];
    for (const [ownerUserId, grants] of byOwner.entries()) {
      const sample = grants[0];
      options.push({
        ownerUserId,
        ownerDisplayName:
          participantProfiles[ownerUserId] || sample?.partnerDisplayName || 'منزل مشترك',
        permissions: derivePermissionsFromGrants(grants),
      });
    }
    return options;
  }, [incomingGrants, participantProfiles]);

  // If the stored activeSharedOwnerId is no longer in accepted shares, fall back to personal space
  useEffect(() => {
    if (
      activeSharedOwnerId &&
      incomingGrants.length > 0 &&
      !availableSharedHomes.some(h => h.ownerUserId === activeSharedOwnerId)
    ) {
      setActiveSharedOwnerId(null);
    }
  }, [activeSharedOwnerId, availableSharedHomes, incomingGrants.length, setActiveSharedOwnerId]);

  const refreshSharedHome = useCallback(async () => {
    if (!activeSharedOwnerId || !currentUserId || !user || !isSupabaseConfigured()) {
      setSharedData(null);
      setSharedError(null);
      return;
    }
    setLoadingShared(true);
    setSharedError(null);
    try {
      const { data, error } = await supabase.rpc('read_shared_home_snapshot', {
        p_owner_id: activeSharedOwnerId,
      });
      if (error || !data) {
        throw new Error(error?.message || 'تعذر تحميل بيانات المنزل المشترك.');
      }
      const payload = data as {
        ownerUserId: string;
        ownerDisplayName: string;
        permissions?: Partial<SharedHomePermissions>;
        tables?: Record<string, unknown[]>;
      };
      setSharedData({
        ownerUserId: payload.ownerUserId,
        ownerDisplayName: payload.ownerDisplayName || 'منزل مشترك',
        permissions: {
          kitchen_inventory: payload.permissions?.kitchen_inventory ?? 'none',
          shopping: payload.permissions?.shopping ?? 'none',
          recipes: payload.permissions?.recipes ?? 'none',
          home_tasks: payload.permissions?.home_tasks ?? 'none',
          home_projects: payload.permissions?.home_projects ?? 'none',
        },
        householdItems: mapCloudRows<HouseholdItem>('household_items', payload.tables?.household_items),
        inventoryItems: mapCloudRows<InventoryItem>('inventory_items', payload.tables?.inventory_items),
        shoppingItems: mapCloudRows<ShoppingItem>('shopping_items', payload.tables?.shopping_items),
        recipes: mapCloudRows<Recipe>('recipes', payload.tables?.recipes),
        tasks: mapCloudRows<LifeTask>('life_tasks', payload.tables?.life_tasks),
        projects: mapCloudRows<HomeProject>('projects', payload.tables?.projects),
      });
    } catch (err) {
      setSharedError(err instanceof Error ? err.message : 'تعذر تحميل المنزل المشترك.');
    } finally {
      setLoadingShared(false);
    }
  }, [activeSharedOwnerId, currentUserId, user]);

  useEffect(() => {
    void refreshSharedHome();
  }, [refreshSharedHome]);

  // Focus refresh so offline changes & notifications appear immediately upon switching back
  useEffect(() => {
    const onFocus = () => {
      if (!currentUserId || !user) return;
      void refreshIncomingGrants();
      if (activeSharedOwnerId) void refreshSharedHome();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [currentUserId, user, refreshIncomingGrants, refreshSharedHome, activeSharedOwnerId]);

  // Multiplexed Supabase Realtime subscription (works across all /home routes)
  const connectedRoomIds = useMemo(() => {
    if (!currentUserId) return [] as string[];
    const set = new Set<string>([currentUserId]);
    if (roomOwnerId) set.add(roomOwnerId);
    for (const h of availableSharedHomes) set.add(h.ownerUserId);
    for (const t of sharedWithMeTasks) set.add(t.ownerUserId);
    return [...set];
  }, [currentUserId, roomOwnerId, availableSharedHomes, sharedWithMeTasks]);

  const roomIdsKey = connectedRoomIds.join('|');

  useEffect(() => {
    if (!currentUserId || !user || connectedRoomIds.length === 0) {
      setOnlineUsers([]);
      return;
    }

    const presenceByRoom = new Map<string, OnlineParticipant[]>();
    const syncMergedPresence = () => {
      const merged = new Map<string, OnlineParticipant>();
      for (const list of presenceByRoom.values()) {
        for (const p of list) merged.set(p.userId, p);
      }
      setOnlineUsers([...merged.values()]);
    };

    let syncTimer: ReturnType<typeof setTimeout> | undefined;
    const scheduleRefresh = (refreshGrants = false, refreshNotifs = false) => {
      clearTimeout(syncTimer);
      syncTimer = setTimeout(() => {
        if (refreshGrants) void refreshIncomingGrants();
        if (refreshNotifs) void hydrateCloudNotifications();
        if (activeSharedOwnerId) void refreshSharedHome();
        else void triggerSync();
      }, 250);
    };

    const handleCollabEvent = (ev: HomeCollabEvent) => {
      if (seenEventIdsRef.current.has(ev.id)) return;
      seenEventIdsRef.current.add(ev.id);
      if (seenEventIdsRef.current.size > 120) {
        const first = seenEventIdsRef.current.values().next().value;
        if (first) seenEventIdsRef.current.delete(first);
      }

      const { entry } = pushCollabNotification(ev);

      // Smart 3-tier toast gating: ZERO popup spam for ambient edits;
      // coalesced in-place toast using `key` for milestone bursts!
      if (shouldShowPopupToast(entry)) {
        const toastKey =
          entry.tier === 'milestone'
            ? `${entry.actorUserId}:${entry.kind}:${entry.roomOwnerId ?? ''}`
            : entry.id;
        const isUrgent = entry.tier === 'urgent';
        notification.open({
          key: toastKey,
          message: (
            <span className="font-['Tajawal'] text-xs font-extrabold">
              {entry.actorName} · {entry.title}
            </span>
          ),
          description: (
            <span className="font-['Tajawal'] text-xs text-home-muted">{entry.detail}</span>
          ),
          icon: isUrgent ? (
            <AlertCircle size={16} className="text-amber-500" />
          ) : entry.kind === 'shopping_bought' || entry.kind === 'task_toggled' ? (
            <CheckCircle2 size={16} className="text-emerald-500" />
          ) : (
            <Bell size={16} className="text-home-accent" />
          ),
          placement: 'topLeft',
          duration: isUrgent ? 5.5 : 3.5,
          onClick: () => {
            if (entry.roomOwnerId && entry.roomOwnerId !== currentUserId) {
              setActiveSharedOwnerId(entry.roomOwnerId);
            } else if (entry.roomOwnerId === currentUserId) {
              setActiveSharedOwnerId(null);
            }
            if (entry.targetRoute) navigate(entry.targetRoute);
            notification.destroy(toastKey);
          },
          className: 'cursor-pointer',
        });
      }

      scheduleRefresh(
        ev.kind === 'share_invited' ||
          ev.kind === 'share_responded' ||
          ev.kind === 'share_permission_changed' ||
          ev.kind === 'share_revoked' ||
          ev.kind === 'task_toggled',
        false
      );
    };

    const unsubscribers = connectedRoomIds.map(roomId =>
      subscribeHomeCollaboration(
        roomId,
        { userId: currentUserId, displayName: currentActorName, section: sectionFromPathname(window.location.pathname) },
        {
          onPresenceChange: list => {
            presenceByRoom.set(roomId, list);
            syncMergedPresence();
          },
          onRemoteChange: table => {
            scheduleRefresh(
              table === 'share_grants' || table === 'life_tasks',
              table === 'collab_notifications'
            );
          },
          onCollabEvent: handleCollabEvent,
        }
      )
    );

    return () => {
      clearTimeout(syncTimer);
      unsubscribers.forEach(unsub => unsub());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    roomIdsKey,
    currentUserId,
    user,
    currentActorName,
    activeSharedOwnerId,
    notification,
    navigate,
    triggerSync,
    refreshIncomingGrants,
    refreshSharedHome,
    hydrateCloudNotifications,
    setActiveSharedOwnerId,
  ]);

  const mutateSharedRow = useCallback(
    async (
      table: 'household_items' | 'inventory_items' | 'shopping_items' | 'stock_receipts' | 'recipes' | 'life_tasks' | 'projects',
      id: string,
      action: 'upsert' | 'delete',
      localRow?: Record<string, unknown> | null
    ) => {
      if (!activeSharedOwnerId) throw new Error('لا توجد مساحة مشتركة نشطة.');
      const entity = SYNC_ENTITIES.find(e => e.cloud === table);
      if (!entity) throw new Error('جدول غير مدعوم.');
      const cloudData =
        action === 'upsert' && localRow
          ? entity.toCloud(activeSharedOwnerId, localRow)
          : null;

      // Optimistic local state update for Calendar & Gantt tables (0ms perceived latency)
      const isOptimisticTable = table === 'life_tasks' || table === 'projects';
      if (isOptimisticTable) {
        setSharedData(prev => {
          if (!prev || prev.ownerUserId !== activeSharedOwnerId) return prev;
          if (table === 'life_tasks') {
            if (action === 'delete') {
              return { ...prev, tasks: prev.tasks.filter(t => t.id !== id) };
            }
            if (!localRow) return prev;
            const exists = prev.tasks.some(t => t.id === id);
            const nextTasks = exists
              ? prev.tasks.map(t => (t.id === id ? ({ ...t, ...localRow, id } as LifeTask) : t))
              : [...prev.tasks, { ...localRow, id } as LifeTask];
            return { ...prev, tasks: nextTasks };
          }
          // table === 'projects'
          if (action === 'delete') {
            return {
              ...prev,
              projects: prev.projects.filter(p => p.id !== id),
              tasks: prev.tasks.filter(t => t.projectId !== id),
            };
          }
          if (!localRow) return prev;
          const exists = prev.projects.some(p => p.id === id);
          const nextProjects = exists
            ? prev.projects.map(p => (p.id === id ? ({ ...p, ...localRow, id } as HomeProject) : p))
            : [...prev.projects, { ...localRow, id } as HomeProject];
          return { ...prev, projects: nextProjects };
        });
      }

      const { data, error } = await supabase.rpc('apply_shared_home_mutation', {
        p_owner_id: activeSharedOwnerId,
        p_table: table,
        p_id: id,
        p_action: action,
        p_data: cloudData,
      });
      if (error) {
        if (isOptimisticTable) {
          await refreshSharedHome();
        }
        throw new Error(error.message || 'تعذر حفظ التعديل في المنزل المشترك.');
      }

      if (isOptimisticTable) {
        const resultRow =
          data && typeof data === 'object' && 'row' in data
            ? (data as { row?: Record<string, unknown> | null }).row
            : null;
        if (action === 'upsert' && resultRow) {
          const mapped = entity.fromCloud(resultRow);
          setSharedData(prev => {
            if (!prev || prev.ownerUserId !== activeSharedOwnerId) return prev;
            if (table === 'life_tasks') {
              const row = mapped as unknown as LifeTask;
              const exists = prev.tasks.some(t => t.id === row.id);
              return {
                ...prev,
                tasks: exists
                  ? prev.tasks.map(t => (t.id === row.id ? row : t))
                  : [...prev.tasks, row],
              };
            }
            const row = mapped as unknown as HomeProject;
            const exists = prev.projects.some(p => p.id === row.id);
            return {
              ...prev,
              projects: exists
                ? prev.projects.map(p => (p.id === row.id ? row : p))
                : [...prev.projects, row],
            };
          });
        }
        return;
      }

      await refreshSharedHome();
    },
    [activeSharedOwnerId, refreshSharedHome]
  );

  const adjustSharedInventoryDelta = useCallback(
    async (batchId: string, delta: number, note = '') => {
      if (!activeSharedOwnerId || delta === 0) return;
      const opId =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `delta_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const ok = await adjustInventoryDeltaCloud(batchId, delta, opId, note);
      if (!ok) {
        throw new Error('تعذر تحديث الكمية في المخزون المشترك.');
      }
      await refreshSharedHome();
    },
    [activeSharedOwnerId, refreshSharedHome]
  );

  const toggleSharedTask = useCallback(
    async (ownerUserId: string, taskId: string, nextCompleted: boolean) => {
      if (!isSupabaseConfigured()) return;
      const { error } = await supabase.rpc('toggle_shared_task_completion', {
        p_owner_id: ownerUserId,
        p_task_id: taskId,
        p_is_completed: nextCompleted,
      });
      if (error) {
        throw new Error(error.message || 'تعذر تحديث حالة المهمة المشتركة.');
      }
      await Promise.all([refreshIncomingGrants(), refreshSharedHome()]);
    },
    [refreshIncomingGrants, refreshSharedHome]
  );

  const respondToInvite = useCallback(
    async (grant: ShareGrant, decision: 'accepted' | 'declined'): Promise<boolean> => {
      try {
        const isGuest = CURRENT_WORKSPACE === 'guest';
        const ok = !isGuest ? await respondToShareGrantCloud(grant.id, decision) : false;
        if (!ok) {
          await respondToShareInvite(grant.id, decision, currentUserId ?? undefined);
        }
        await refreshIncomingGrants();
        if (decision === 'accepted') {
          if (currentUserId && user) {
            emitHomeCollabEvent(
              {
                actorUserId: currentUserId,
                actorName: currentActorName,
                kind: 'share_responded',
                title: 'قبول المشاركة',
                detail: grant.taskId
                  ? 'قبل دعوة المهمة المشتركة'
                  : `قبل دعوة مشاركة ${getShareScopeLabel(grant.sectionScope)}`,
                entityType: 'share',
                entityId: grant.id,
                targetRoute: grant.taskId ? '/home/tasks' : '/home/sharing',
                roomOwnerId: grant.invitedByUserId,
              },
              grant.invitedByUserId
            );
          }
          if (grant.userSpaceId === 'home') {
            setActiveSharedOwnerId(grant.invitedByUserId);
            const target =
              grant.sectionScope === 'shopping'
                ? '/home/shopping'
                : grant.sectionScope === 'kitchen_inventory'
                  ? '/home/inventory'
                  : grant.sectionScope === 'recipes'
                    ? '/home/recipes'
                    : grant.sectionScope === 'home_tasks'
                      ? '/home/tasks'
                      : grant.sectionScope === 'home_projects'
                        ? '/home/projects'
                        : '/home';
            navigate(target);
          } else if (grant.taskId) {
            navigate('/home/tasks');
          }
        }
        message.success(decision === 'accepted' ? 'تم قبول الدعوة بنجاح!' : 'تم رفض الدعوة.');
        if (!isGuest) void triggerSync();
        return true;
      } catch (err) {
        message.error(err instanceof Error ? err.message : 'تعذر تحديث الدعوة.');
        return false;
      }
    },
    [currentUserId, user, currentActorName, refreshIncomingGrants, setActiveSharedOwnerId, navigate, message, triggerSync]
  );

  const sectionPermission = useCallback(
    (section: SharedSectionKey): SharedSectionPermission => {
      if (!activeSharedOwnerId) return 'edit';
      if (sharedData?.ownerUserId === activeSharedOwnerId) {
        return sharedData.permissions[section];
      }
      const option = availableSharedHomes.find(h => h.ownerUserId === activeSharedOwnerId);
      return option ? option.permissions[section] : 'none';
    },
    [activeSharedOwnerId, sharedData, availableSharedHomes]
  );

  const resolveUserName = useCallback(
    (userId?: string | null, fallback = 'عضو مشارك') => {
      if (!userId) return fallback;
      if (currentUserId && userId === currentUserId) return 'أنت';
      return participantProfiles[userId] || fallback;
    },
    [currentUserId, participantProfiles]
  );

  const value = useMemo<SharedHomeContextValue>(
    () => ({
      activeSharedOwnerId,
      setActiveSharedOwnerId,
      availableSharedHomes,
      localGrants,
      incomingGrants,
      pendingIncoming,
      activeParticipants,
      onlineUsers,
      sharedWithMeTasks,
      participantProfiles,
      sharedData,
      loadingShared,
      sharedError,
      isViewingShared: Boolean(activeSharedOwnerId),
      currentActorName,
      sectionPermission,
      resolveUserName,
      getFirstAccessibleRouteForHome: getFirstAccessibleRoute,
      quickShareState,
      openQuickShare,
      closeQuickShare,
      refreshSharedHome,
      refreshIncomingGrants,
      respondToInvite,
      toggleSharedTask,
      mutateSharedRow,
      adjustSharedInventoryDelta,
    }),
    [
      activeSharedOwnerId,
      setActiveSharedOwnerId,
      availableSharedHomes,
      localGrants,
      incomingGrants,
      pendingIncoming,
      activeParticipants,
      onlineUsers,
      sharedWithMeTasks,
      participantProfiles,
      sharedData,
      loadingShared,
      sharedError,
      currentActorName,
      sectionPermission,
      resolveUserName,
      quickShareState,
      openQuickShare,
      closeQuickShare,
      refreshSharedHome,
      refreshIncomingGrants,
      respondToInvite,
      toggleSharedTask,
      mutateSharedRow,
      adjustSharedInventoryDelta,
    ]
  );

  return <SharedHomeContext.Provider value={value}>{children}</SharedHomeContext.Provider>;
};

export function useSharedHome(): SharedHomeContextValue {
  const ctx = useContext(SharedHomeContext);
  if (!ctx) {
    return {
      activeSharedOwnerId: null,
      setActiveSharedOwnerId: () => {},
      availableSharedHomes: [],
      localGrants: [],
      incomingGrants: [],
      pendingIncoming: [],
      activeParticipants: [],
      onlineUsers: [],
      sharedWithMeTasks: [],
      participantProfiles: {},
      sharedData: null,
      loadingShared: false,
      sharedError: null,
      isViewingShared: false,
      currentActorName: 'أنا',
      sectionPermission: () => 'edit',
      resolveUserName: (_id, fallback = 'عضو مشارك') => fallback,
      getFirstAccessibleRouteForHome: getFirstAccessibleRoute,
      quickShareState: { open: false },
      openQuickShare: () => {},
      closeQuickShare: () => {},
      refreshSharedHome: async () => {},
      refreshIncomingGrants: async () => {},
      respondToInvite: async () => false,
      toggleSharedTask: async () => {},
      mutateSharedRow: async () => {},
      adjustSharedInventoryDelta: async () => {},
    };
  }
  return ctx;
}
