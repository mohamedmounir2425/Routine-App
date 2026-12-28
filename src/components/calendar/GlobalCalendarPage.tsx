import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { taskFromCloud, type CloudTask } from '../../db/cloudMappers';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { LifeTask } from '../../types/tasks';
import { ClickUpCalendar } from './ClickUpCalendar';

const WorkTaskDetailHost = lazy(() =>
  import('../../features/work/ui').then((m) => ({ default: m.WorkTaskDetailHost }))
);

const HomeTaskDetailHost = lazy(() =>
  import('../../features/home/ui').then((m) => ({ default: m.HomeTaskDetailHost }))
);

interface SharedTaskEntry {
  task: LifeTask;
  badgeLabel: string;
}

export const GlobalCalendarPage: React.FC = () => {
  const { user } = useAuth();
  const [activeWorkTaskId, setActiveWorkTaskId] = useState<string | null>(null);
  const [activeHomeTask, setActiveHomeTask] = useState<LifeTask | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showSharedTasks, setShowSharedTasks] = useState(false);
  const [sharedTasks, setSharedTasks] = useState<SharedTaskEntry[]>([]);
  const [loadingShared, setLoadingShared] = useState(false);

  const canLoadShared = Boolean(user && isSupabaseConfigured());

  useEffect(() => {
    if (!showSharedTasks || !canLoadShared || !user) {
      return;
    }

    let cancelled = false;
    setLoadingShared(true);

    const loadShared = async () => {
      try {
        const [directTasksRes, grantsRes] = await Promise.all([
          supabase.rpc('read_shared_with_me_tasks'),
          supabase
            .from('share_grants')
            .select('invited_by_user_id, partner_display_name')
            .eq('shared_with_user_id', user.id)
            .eq('user_space_id', 'home')
            .eq('status', 'accepted'),
        ]);

        if (directTasksRes.error && grantsRes.error) {
          throw new Error(directTasksRes.error.message || grantsRes.error.message);
        }

        const deduped = new Map<string, SharedTaskEntry>();

        if (Array.isArray(directTasksRes.data)) {
          for (const item of directTasksRes.data as Array<{
            ownerDisplayName?: string;
            task?: CloudTask;
          }>) {
            if (!item?.task?.id) continue;
            const ownerName = item.ownerDisplayName?.trim() || 'مستخدم مشارك';
            deduped.set(item.task.id, {
              task: taskFromCloud(item.task),
              badgeLabel: `مشارك من ${ownerName}`,
            });
          }
        }

        const ownerIds = new Set<string>();
        const ownerFallbackNames = new Map<string, string>();
        if (Array.isArray(grantsRes.data)) {
          for (const row of grantsRes.data as Array<{
            invited_by_user_id?: string | null;
            partner_display_name?: string | null;
          }>) {
            if (!row.invited_by_user_id) continue;
            ownerIds.add(row.invited_by_user_id);
            if (row.partner_display_name && !ownerFallbackNames.has(row.invited_by_user_id)) {
              ownerFallbackNames.set(row.invited_by_user_id, row.partner_display_name);
            }
          }
        }

        if (ownerIds.size > 0) {
          const snapshotResults = await Promise.all(
            [...ownerIds].map(async (ownerId) => {
              const res = await supabase.rpc('read_shared_home_snapshot', {
                p_owner_id: ownerId,
              });
              return { ownerId, res };
            })
          );

          for (const { ownerId, res } of snapshotResults) {
            if (res.error || !res.data) continue;
            const payload = res.data as {
              ownerDisplayName?: string;
              tables?: { life_tasks?: CloudTask[] };
            };
            const ownerName =
              payload.ownerDisplayName?.trim() ||
              ownerFallbackNames.get(ownerId) ||
              'منزل مشترك';
            const rows = payload.tables?.life_tasks;
            if (!Array.isArray(rows)) continue;
            for (const row of rows) {
              if (!row?.id || deduped.has(row.id)) continue;
              deduped.set(row.id, {
                task: taskFromCloud(row),
                badgeLabel: `مشارك من ${ownerName}`,
              });
            }
          }
        }

        if (!cancelled) {
          setSharedTasks([...deduped.values()]);
        }
      } catch (err) {
        console.error('Failed to load shared calendar tasks:', err);
        if (!cancelled) {
          toast.error('تعذر تحميل المهام المشتركة');
          setSharedTasks([]);
        }
      } finally {
        if (!cancelled) setLoadingShared(false);
      }
    };

    void loadShared();
    return () => {
      cancelled = true;
    };
  }, [showSharedTasks, canLoadShared, user]);

  const handleTaskMutated = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const handleOpenTask = useCallback((task: LifeTask): boolean => {
    if (task.spaceId === 'work') {
      setActiveWorkTaskId(task.id);
      return true;
    }
    if (task.spaceId === 'home') {
      setActiveHomeTask(task);
      return true;
    }
    return false;
  }, []);

  const sharedToggleNode = useMemo(() => {
    if (!canLoadShared) return undefined;
    return (
      <button
        type="button"
        onClick={() => setShowSharedTasks((v) => !v)}
        className={`h-7 px-2 rounded-md border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
          showSharedTasks
            ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
            : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
        }`}
      >
        {loadingShared ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        ) : (
          <Users className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>مهام مشتركة</span>
        {showSharedTasks && !loadingShared && (
          <span className="min-w-4 h-4 px-1 rounded-full bg-emerald-500/20 text-[9px] font-mono font-extrabold flex items-center justify-center">
            {sharedTasks.length}
          </span>
        )}
      </button>
    );
  }, [canLoadShared, showSharedTasks, loadingShared, sharedTasks.length]);

  return (
    <div className="w-full">
      <ClickUpCalendar
        mode="global"
        refreshKey={refreshKey}
        extraReadOnlyTasks={showSharedTasks ? sharedTasks : undefined}
        toolbarExtra={sharedToggleNode}
        onOpenTask={handleOpenTask}
        onTasksChanged={handleTaskMutated}
        className="h-[calc(100vh-100px)]"
      />

      <Suspense fallback={null}>
        {activeWorkTaskId && (
          <WorkTaskDetailHost
            taskId={activeWorkTaskId}
            onClose={() => setActiveWorkTaskId(null)}
            onTaskMutated={handleTaskMutated}
          />
        )}
        {activeHomeTask && (
          <HomeTaskDetailHost
            task={activeHomeTask}
            onClose={() => setActiveHomeTask(null)}
            onTaskMutated={handleTaskMutated}
          />
        )}
      </Suspense>
    </div>
  );
};
