import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../../../lib/supabase';
import { SYNC_ENTITIES } from '../../../db/syncEntities';
import { CURRENT_WORKSPACE } from '../../../db/workspaceScope';
import { useAuth } from '../../../context/AuthContext';
import type { HouseholdItem } from '../inventory/householdItemModel';
import type { InventoryItem } from '../inventory/inventoryModel';
import type { ShoppingItem } from '../shopping/shoppingModel';
import type { Recipe } from '../recipes/recipeModel';
import type { LifeTask } from '../../../types';
import type { ShareGrant, SharePermission } from './shareModel';
import {
  adjustInventoryDeltaCloud,
  fetchIncomingShareGrants,
  fetchShareParticipantProfiles,
} from './homeRealtimeService';

export type SharedSectionPermission = 'none' | 'view' | 'edit';

export interface SharedHomePermissions {
  kitchen_inventory: SharedSectionPermission;
  shopping: SharedSectionPermission;
  recipes: SharedSectionPermission;
  home_tasks: SharedSectionPermission;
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
}

interface SharedHomeContextValue {
  /** Currently selected shared space owner ID, or null when viewing own personal space */
  activeSharedOwnerId: string | null;
  setActiveSharedOwnerId: (ownerId: string | null) => void;
  availableSharedHomes: SharedHomeOption[];
  incomingGrants: ShareGrant[];
  sharedWithMeTasks: SharedWithMeTask[];
  participantProfiles: Record<string, string>;
  sharedData: SharedHomeSnapshot | null;
  loadingShared: boolean;
  sharedError: string | null;
  isViewingShared: boolean;
  refreshSharedHome: () => Promise<void>;
  refreshIncomingGrants: () => Promise<void>;
  toggleSharedTask: (ownerUserId: string, taskId: string, nextCompleted: boolean) => Promise<void>;
  mutateSharedRow: (
    table: 'household_items' | 'inventory_items' | 'shopping_items' | 'stock_receipts' | 'recipes' | 'life_tasks',
    id: string,
    action: 'upsert' | 'delete',
    localRow?: Record<string, unknown> | null
  ) => Promise<void>;
  adjustSharedInventoryDelta: (batchId: string, delta: number, note?: string) => Promise<void>;
}

const SharedHomeContext = createContext<SharedHomeContextValue | null>(null);

const ACTIVE_SHARED_OWNER_KEY = 'home_active_shared_owner_v1';

function mapCloudRows<T>(tableName: string, rows: unknown): T[] {
  if (!Array.isArray(rows)) return [];
  const entity = SYNC_ENTITIES.find(e => e.cloud === tableName);
  if (!entity) return [];
  return rows.map(r => entity.fromCloud(r as Record<string, unknown>) as unknown as T);
}

export const SharedHomeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const currentUserId = CURRENT_WORKSPACE.startsWith('user:') ? CURRENT_WORKSPACE.slice(5) : null;

  const [incomingGrants, setIncomingGrants] = useState<ShareGrant[]>([]);
  const [sharedWithMeTasks, setSharedWithMeTasks] = useState<SharedWithMeTask[]>([]);
  const [participantProfiles, setParticipantProfiles] = useState<Record<string, string>>({});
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

  const setActiveSharedOwnerId = useCallback((ownerId: string | null) => {
    setActiveSharedOwnerIdState(ownerId);
    try {
      if (ownerId) sessionStorage.setItem(ACTIVE_SHARED_OWNER_KEY, ownerId);
      else sessionStorage.removeItem(ACTIVE_SHARED_OWNER_KEY);
    } catch {
      /* ignore */
    }
  }, []);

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
  }, [currentUserId, user]);

  useEffect(() => {
    void refreshIncomingGrants();
  }, [refreshIncomingGrants]);

  const availableSharedHomes = useMemo<SharedHomeOption[]>(() => {
    const map = new Map<string, SharedHomeOption>();
    for (const g of incomingGrants) {
      if (g.status === 'accepted' && g.userSpaceId === 'home') {
        if (!map.has(g.invitedByUserId)) {
          map.set(g.invitedByUserId, {
            ownerUserId: g.invitedByUserId,
            ownerDisplayName:
              participantProfiles[g.invitedByUserId] ||
              g.partnerDisplayName ||
              'مساحة مشتركة',
          });
        }
      }
    }
    return [...map.values()];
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
        throw new Error(error?.message || 'تعذر تحميل بيانات المساحة المشتركة.');
      }
      const payload = data as {
        ownerUserId: string;
        ownerDisplayName: string;
        permissions: SharedHomePermissions;
        tables: Record<string, unknown[]>;
      };
      setSharedData({
        ownerUserId: payload.ownerUserId,
        ownerDisplayName: payload.ownerDisplayName || 'مساحة مشتركة',
        permissions: payload.permissions,
        householdItems: mapCloudRows<HouseholdItem>('household_items', payload.tables?.household_items),
        inventoryItems: mapCloudRows<InventoryItem>('inventory_items', payload.tables?.inventory_items),
        shoppingItems: mapCloudRows<ShoppingItem>('shopping_items', payload.tables?.shopping_items),
        recipes: mapCloudRows<Recipe>('recipes', payload.tables?.recipes),
        tasks: mapCloudRows<LifeTask>('life_tasks', payload.tables?.life_tasks),
      });
    } catch (err) {
      setSharedError(err instanceof Error ? err.message : 'تعذر تحميل المساحة المشتركة.');
    } finally {
      setLoadingShared(false);
    }
  }, [activeSharedOwnerId, currentUserId, user]);

  useEffect(() => {
    void refreshSharedHome();
  }, [refreshSharedHome]);

  const mutateSharedRow = useCallback(
    async (
      table: 'household_items' | 'inventory_items' | 'shopping_items' | 'stock_receipts' | 'recipes' | 'life_tasks',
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
      const { error } = await supabase.rpc('apply_shared_home_mutation', {
        p_owner_id: activeSharedOwnerId,
        p_table: table,
        p_id: id,
        p_action: action,
        p_data: cloudData,
      });
      if (error) {
        throw new Error(error.message || 'تعذر حفظ التعديل في المساحة المشتركة.');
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

  const value = useMemo<SharedHomeContextValue>(
    () => ({
      activeSharedOwnerId,
      setActiveSharedOwnerId,
      availableSharedHomes,
      incomingGrants,
      sharedWithMeTasks,
      participantProfiles,
      sharedData,
      loadingShared,
      sharedError,
      isViewingShared: Boolean(activeSharedOwnerId),
      refreshSharedHome,
      refreshIncomingGrants,
      toggleSharedTask,
      mutateSharedRow,
      adjustSharedInventoryDelta,
    }),
    [
      activeSharedOwnerId,
      setActiveSharedOwnerId,
      availableSharedHomes,
      incomingGrants,
      sharedWithMeTasks,
      participantProfiles,
      sharedData,
      loadingShared,
      sharedError,
      refreshSharedHome,
      refreshIncomingGrants,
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
      incomingGrants: [],
      sharedWithMeTasks: [],
      participantProfiles: {},
      sharedData: null,
      loadingShared: false,
      sharedError: null,
      isViewingShared: false,
      refreshSharedHome: async () => {},
      refreshIncomingGrants: async () => {},
      toggleSharedTask: async () => {},
      mutateSharedRow: async () => {},
      adjustSharedInventoryDelta: async () => {},
    };
  }
  return ctx;
}
