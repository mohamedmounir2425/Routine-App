import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { CalendarRange, Plus, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import {
  getGanttViewConfig,
  saveGanttViewConfig,
} from '../../db/ganttConfigQueries';
import { deleteTask, saveTask } from '../../db/taskQueries';
import { useIsMobile } from '../../hooks/useIsMobile';
import { diffDaysStr, toLocalDateStr } from '../../shared/calendar/calendarMath';
import {
  GANTT_ZOOM_SPECS,
  areGanttConfigsEqual,
  barRectForDates,
  buildHeaderTiers,
  computeAutoFit,
  computeAutoReschedulePatches,
  computeCriticalPath,
  computeTimelineWindow,
  createDefaultGanttViewConfig,
  dateToColumnX,
  routeOrthogonalDependencyPath,
  wouldCreateCycle,
} from '../../shared/gantt/ganttMath';
import {
  GANTT_ROW_HEIGHTS,
  type GanttDependencyEdge,
  type GanttFilterState,
  type GanttGroupBy,
  type GanttGroupMeta,
  type GanttSortBy,
  type GanttToggles,
  type GanttViewConfig,
  type GanttVisibleColumns,
  type GanttZoomScale,
} from '../../shared/gantt/ganttTypes';
import type { LifeProject, PlanMilestone, Workstream } from '../../types/lifeOs';
import type { LifeTask, TaskPriority, TaskStatus } from '../../types/tasks';
import {
  buildGanttRowsAndGroups,
  createGanttTask,
  duplicateGanttTask,
  exportGanttAsPng,
  exportGanttAsSvg,
  filterAndSortGanttTasks,
  getBarColor,
  loadGanttData,
  type CreateGanttTaskInput,
  type GanttSpaceId,
} from './ganttAdapter';
import { GanttCustomizeDrawer } from './GanttCustomizeDrawer';
import { GanttQuickCreateModal } from './GanttQuickCreateModal';
import {
  GanttTaskContextMenu,
  type GanttContextMenuState,
} from './GanttTaskContextMenu';
import { GanttTimelinePane } from './GanttTimelinePane';
import { GanttToolbar } from './GanttToolbar';
import { GanttTreePane } from './GanttTreePane';

export interface ClickUpGanttProps {
  scopeKey: string;
  spaceId: GanttSpaceId;
  projectId?: string;
  workstreamId?: string;
  planId?: string;
  unassignedOnly?: boolean;
  defaultGroupBy?: GanttGroupBy;
  readOnly?: boolean;
  refreshKey?: number;
  onOpenTask?: (task: LifeTask) => void;
  onTasksChanged?: () => void;
  className?: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const ClickUpGantt: React.FC<ClickUpGanttProps> = ({
  scopeKey,
  spaceId,
  projectId,
  workstreamId,
  planId,
  unassignedOnly,
  defaultGroupBy,
  readOnly = false,
  refreshKey = 0,
  onOpenTask,
  onTasksChanged,
  className = '',
}) => {
  const isMobile = useIsMobile();
  const todayStr = useMemo(() => toLocalDateStr(new Date()), []);
  const resolvedDefaultGroup: GanttGroupBy =
    defaultGroupBy ?? (spaceId === 'plans' ? 'milestone' : 'project');

  const [config, setConfig] = useState<GanttViewConfig>(() =>
    createDefaultGanttViewConfig(scopeKey, resolvedDefaultGroup)
  );
  const [savedConfig, setSavedConfig] = useState<GanttViewConfig>(() =>
    createDefaultGanttViewConfig(scopeKey, resolvedDefaultGroup)
  );
  const [configLoaded, setConfigLoaded] = useState(false);

  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [projects, setProjects] = useState<LifeProject[]>([]);
  const [workstreams, setWorkstreams] = useState<Workstream[]>([]);
  const [milestones, setMilestones] = useState<PlanMilestone[]>([]);
  const [loading, setLoading] = useState(true);

  const [collapsedGroupKeys, setCollapsedGroupKeys] = useState<Set<string>>(() => new Set());
  const [expandedTaskIds, setExpandedTaskIds] = useState<Set<string>>(() => new Set());
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createDefaults, setCreateDefaults] = useState<{
    projectId?: string;
    workstreamId?: string;
    milestoneId?: string;
    status?: TaskStatus;
    priority?: TaskPriority;
  }>({});
  const [contextMenu, setContextMenu] = useState<GanttContextMenuState | null>(null);
  const [renamingTaskId, setRenamingTaskId] = useState<string | null>(null);

  const splitPaneRef = useRef<HTMLDivElement>(null);
  const treeScrollRef = useRef<HTMLDivElement>(null);
  const timelineScrollRef = useRef<HTMLDivElement>(null);
  const scrollSyncLockRef = useRef<'tree' | 'timeline' | null>(null);
  const scrollSyncRafRef = useRef<number | null>(null);
  const didInitialScrollRef = useRef(false);

  // Load persisted view config
  useEffect(() => {
    let active = true;
    didInitialScrollRef.current = false;
    setConfigLoaded(false);
    setContextMenu(null);
    setRenamingTaskId(null);
    void getGanttViewConfig(scopeKey, resolvedDefaultGroup).then((loaded) => {
      if (!active) return;
      const mobileAdjusted = isMobile
        ? { ...loaded, sidebarCollapsed: true }
        : loaded;
      setConfig(mobileAdjusted);
      setSavedConfig(mobileAdjusted);
      setConfigLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [scopeKey, resolvedDefaultGroup, isMobile]);

  // Live Dexie subscription for tasks, projects, workstreams, milestones
  useEffect(() => {
    let mounted = true;
    const subscription = liveQuery(() =>
      loadGanttData({
        spaceId,
        projectId,
        workstreamId,
        planId,
        unassignedOnly,
      })
    ).subscribe({
      next: (data) => {
        if (!mounted) return;
        setTasks(data.tasks);
        setProjects(data.projects);
        setWorkstreams(data.workstreams);
        setMilestones(data.milestones);
        setLoading(false);
      },
      error: (err) => {
        console.error('Gantt liveQuery failed:', err);
        if (mounted) setLoading(false);
      },
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [spaceId, projectId, workstreamId, planId, unassignedOnly, refreshKey]);

  const isDirty = useMemo(
    () => configLoaded && !areGanttConfigsEqual(config, savedConfig),
    [config, savedConfig, configLoaded]
  );

  const updateConfig = useCallback(
    (patch: Partial<GanttViewConfig>, forcePersist = false) => {
      setConfig((prev) => {
        const next: GanttViewConfig = {
          ...prev,
          ...patch,
          updatedAt: new Date().toISOString(),
        };
        if (next.autosave || forcePersist) {
          setSavedConfig(next);
          void saveGanttViewConfig(next);
        }
        return next;
      });
    },
    []
  );

  const updateToggles = useCallback(
    (patch: Partial<GanttToggles>) => {
      setConfig((prev) => {
        const next: GanttViewConfig = {
          ...prev,
          toggles: { ...prev.toggles, ...patch },
          updatedAt: new Date().toISOString(),
        };
        if (next.autosave) {
          setSavedConfig(next);
          void saveGanttViewConfig(next);
        }
        return next;
      });
    },
    []
  );

  const updateColumns = useCallback(
    (patch: Partial<GanttVisibleColumns>) => {
      setConfig((prev) => {
        const next: GanttViewConfig = {
          ...prev,
          visibleColumns: { ...prev.visibleColumns, ...patch },
          updatedAt: new Date().toISOString(),
        };
        if (next.autosave) {
          setSavedConfig(next);
          void saveGanttViewConfig(next);
        }
        return next;
      });
    },
    []
  );

  const handleSaveView = useCallback(() => {
    const next = { ...config, updatedAt: new Date().toISOString() };
    setSavedConfig(next);
    void saveGanttViewConfig(next);
    toast.success('تم حفظ إعدادات العرض');
  }, [config]);

  const handleDiscardView = useCallback(() => {
    setConfig(savedConfig);
    toast.info('تم التراجع عن التغييرات');
  }, [savedConfig]);

  const handleResetDefaults = useCallback(() => {
    const fresh = createDefaultGanttViewConfig(scopeKey, resolvedDefaultGroup);
    setConfig(fresh);
    setSavedConfig(fresh);
    void saveGanttViewConfig(fresh);
    toast.success('تمت استعادة الإعدادات الافتراضية');
  }, [scopeKey, resolvedDefaultGroup]);

  // Derived filtered/sorted tasks, rows, window, dependencies & critical path
  const visibleTasks = useMemo(
    () => filterAndSortGanttTasks(tasks, config),
    [tasks, config]
  );

  const { rows, totalHeight, groupExtraDates } = useMemo(
    () =>
      buildGanttRowsAndGroups({
        tasks: visibleTasks,
        projects,
        workstreams,
        milestones,
        config,
        collapsedGroupKeys,
        expandedTaskIds,
        spaceId,
        planId,
      }),
    [
      visibleTasks,
      projects,
      workstreams,
      milestones,
      config,
      collapsedGroupKeys,
      expandedTaskIds,
      spaceId,
      planId,
    ]
  );

  const timelineWindow = useMemo(
    () => computeTimelineWindow(visibleTasks, todayStr, config.zoomScale, groupExtraDates),
    [visibleTasks, todayStr, config.zoomScale, groupExtraDates]
  );

  const { criticalTaskIds, criticalEdgeKeys } = useMemo(
    () => computeCriticalPath(visibleTasks),
    [visibleTasks]
  );

  const dependencyEdges = useMemo<GanttDependencyEdge[]>(() => {
    const visibleIds = new Set(visibleTasks.map((t) => t.id));
    const edges: GanttDependencyEdge[] = [];
    for (const task of visibleTasks) {
      for (const predId of task.dependsOnTaskIds ?? []) {
        if (!visibleIds.has(predId) || predId === task.id) continue;
        const key = `${predId}->${task.id}`;
        edges.push({
          key,
          predecessorId: predId,
          successorId: task.id,
          isCritical: criticalEdgeKeys.has(key),
        });
      }
    }
    return edges;
  }, [visibleTasks, criticalEdgeKeys]);

  // Scroll helpers (Today + Auto-fit)
  const dayWidth = GANTT_ZOOM_SPECS[config.zoomScale].dayWidth;
  const totalWidth = timelineWindow.totalDays * dayWidth;

  const scrollToDate = useCallback(
    (dateStr: string, behavior: ScrollBehavior = 'smooth') => {
      const el = timelineScrollRef.current;
      if (!el) return;
      const x = dateToColumnX(
        dateStr,
        timelineWindow.startDate,
        timelineWindow.totalDays,
        dayWidth,
        'rtl'
      );
      const targetLeft = x + dayWidth / 2 - el.clientWidth / 2;
      el.scrollTo({
        left: Math.max(0, Math.min(totalWidth - el.clientWidth, targetLeft)),
        behavior,
      });
    },
    [timelineWindow.startDate, timelineWindow.totalDays, dayWidth, totalWidth]
  );

  useEffect(() => {
    if (loading || !configLoaded || didInitialScrollRef.current) return;
    const raf = requestAnimationFrame(() => {
      scrollToDate(todayStr, 'auto');
      didInitialScrollRef.current = true;
    });
    return () => cancelAnimationFrame(raf);
  }, [loading, configLoaded, scrollToDate, todayStr]);

  const handleAutoFit = useCallback(() => {
    const el = timelineScrollRef.current;
    const vw = el?.clientWidth || 720;
    const fit = computeAutoFit(visibleTasks, vw, todayStr, groupExtraDates);
    updateConfig({ zoomScale: fit.zoomScale });
    const nextDayWidth = GANTT_ZOOM_SPECS[fit.zoomScale].dayWidth;
    const nextWin = computeTimelineWindow(visibleTasks, todayStr, fit.zoomScale, groupExtraDates);
    requestAnimationFrame(() => {
      const container = timelineScrollRef.current;
      if (!container) return;
      const x = dateToColumnX(fit.focusDate, nextWin.startDate, nextWin.totalDays, nextDayWidth, 'rtl');
      const nextTotalW = nextWin.totalDays * nextDayWidth;
      container.scrollTo({
        left: Math.max(0, Math.min(nextTotalW - container.clientWidth, x + nextDayWidth / 2 - container.clientWidth / 2)),
        behavior: 'smooth',
      });
    });
  }, [visibleTasks, todayStr, groupExtraDates, updateConfig]);

  // rAF-guarded vertical scroll sync between Tree and Timeline panes
  const handleTreeScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    if (scrollSyncLockRef.current === 'timeline') return;
    scrollSyncLockRef.current = 'tree';
    const top = e.currentTarget.scrollTop;
    if (timelineScrollRef.current && Math.abs(timelineScrollRef.current.scrollTop - top) > 0.5) {
      timelineScrollRef.current.scrollTop = top;
    }
    if (scrollSyncRafRef.current) cancelAnimationFrame(scrollSyncRafRef.current);
    scrollSyncRafRef.current = requestAnimationFrame(() => {
      scrollSyncLockRef.current = null;
    });
  }, []);

  const handleTimelineScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    if (scrollSyncLockRef.current === 'tree') return;
    scrollSyncLockRef.current = 'timeline';
    const top = e.currentTarget.scrollTop;
    if (treeScrollRef.current && Math.abs(treeScrollRef.current.scrollTop - top) > 0.5) {
      treeScrollRef.current.scrollTop = top;
    }
    if (scrollSyncRafRef.current) cancelAnimationFrame(scrollSyncRafRef.current);
    scrollSyncRafRef.current = requestAnimationFrame(() => {
      scrollSyncLockRef.current = null;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (scrollSyncRafRef.current) cancelAnimationFrame(scrollSyncRafRef.current);
    };
  }, []);

  // =========================================================================
  // Task Mutations (optimistic + Dexie + toast feedback)
  // =========================================================================
  const handlePatchTask = useCallback(
    async (task: LifeTask, patch: Partial<LifeTask>) => {
      if (readOnly) return;
      const updated: LifeTask = {
        ...task,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      try {
        await saveTask(updated);
        onTasksChanged?.();
      } catch (err) {
        console.error('Failed to update gantt task:', err);
        toast.error('تعذر تحديث المهمة');
      }
    },
    [readOnly, onTasksChanged]
  );

  const handleRescheduleTask = useCallback(
    async (taskId: string, startDate: string, dueDate: string) => {
      if (readOnly) return;
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;
      const safeStart = startDate <= dueDate ? startDate : dueDate;
      const safeDue = startDate <= dueDate ? dueDate : startDate;
      const wasUnscheduled = !task.startDate && !task.dueDate;

      const patches = config.toggles.autoRescheduleDependents
        ? computeAutoReschedulePatches(tasks, taskId, safeStart, safeDue)
        : [];

      const patchMap = new Map(patches.map((p) => [p.taskId, p]));
      const now = new Date().toISOString();

      setTasks((prev) =>
        prev.map((item) => {
          if (item.id === taskId) {
            return { ...item, startDate: safeStart, dueDate: safeDue, updatedAt: now };
          }
          const depPatch = patchMap.get(item.id);
          if (depPatch) {
            return {
              ...item,
              startDate: depPatch.startDate,
              dueDate: depPatch.dueDate,
              updatedAt: now,
            };
          }
          return item;
        })
      );

      try {
        await saveTask({ ...task, startDate: safeStart, dueDate: safeDue, updatedAt: now });
        for (const depPatch of patches) {
          const depTask = tasks.find((t) => t.id === depPatch.taskId);
          if (depTask) {
            await saveTask({
              ...depTask,
              startDate: depPatch.startDate,
              dueDate: depPatch.dueDate,
              updatedAt: now,
            });
          }
        }
        onTasksChanged?.();

        if (patches.length > 0) {
          toast.success(`تمت جدولة المهمة وتحريك ${patches.length} مهمة معتمدة تلقائياً`);
        } else if (wasUnscheduled) {
          toast.success(`تمت جدولة «${task.title}» (${safeStart})`);
        }
      } catch (err) {
        console.error('Failed to reschedule task:', err);
        toast.error('تعذر حفظ الجدولة');
      }
    },
    [readOnly, tasks, config.toggles.autoRescheduleDependents, onTasksChanged]
  );

  const handleAddDependency = useCallback(
    async (predecessorId: string, successorId: string) => {
      if (readOnly || predecessorId === successorId) return;
      const succTask = tasks.find((t) => t.id === successorId);
      const predTask = tasks.find((t) => t.id === predecessorId);
      if (!succTask || !predTask) return;

      const existing = succTask.dependsOnTaskIds ?? [];
      if (existing.includes(predecessorId)) {
        toast.info('هذه الاعتمادية موجودة بالفعل');
        return;
      }

      if (wouldCreateCycle(tasks, predecessorId, successorId)) {
        toast.error('لا يمكن إنشاء هذه الاعتمادية لأنها تُكوّن حلقة دائرية (Cycle)');
        return;
      }

      const nextDeps = [...existing, predecessorId];
      await handlePatchTask(succTask, { dependsOnTaskIds: nextDeps });
      toast.success(`تم ربط «${predTask.title}» ← «${succTask.title}»`);
    },
    [readOnly, tasks, handlePatchTask]
  );

  const handleRemoveDependency = useCallback(
    async (predecessorId: string, successorId: string) => {
      if (readOnly) return;
      const succTask = tasks.find((t) => t.id === successorId);
      if (!succTask) return;
      const nextDeps = (succTask.dependsOnTaskIds ?? []).filter(
        (id) => id !== predecessorId
      );
      await handlePatchTask(succTask, {
        dependsOnTaskIds: nextDeps.length > 0 ? nextDeps : undefined,
      });
      toast.success('تم حذف الاعتمادية');
    },
    [readOnly, tasks, handlePatchTask]
  );

  const handleCreateTask = useCallback(
    async (input: CreateGanttTaskInput) => {
      if (readOnly) return;
      const created = createGanttTask({
        ...input,
        spaceId,
        projectId: input.projectId ?? projectId,
        workstreamId: input.workstreamId ?? workstreamId,
        planId: input.planId ?? planId,
      });
      setTasks((prev) => [...prev, created]);
      await saveTask(created);
      onTasksChanged?.();
      toast.success(`تمت إضافة «${created.title}»`);
    },
    [readOnly, spaceId, projectId, workstreamId, planId, onTasksChanged]
  );

  const handleInlineCreate = useCallback(
    async (title: string, group: GanttGroupMeta) => {
      const defaults: Partial<CreateGanttTaskInput> = {
        projectId: group.projectId ?? projectId,
        workstreamId: group.workstreamId ?? workstreamId,
        planId,
        milestoneId: group.milestoneId,
      };
      if (config.groupBy === 'status') {
        defaults.status = group.key as TaskStatus;
      } else if (config.groupBy === 'priority') {
        defaults.priority = group.key as TaskPriority;
      }
      await handleCreateTask({
        title,
        spaceId,
        ...defaults,
      });
    },
    [projectId, workstreamId, planId, config.groupBy, handleCreateTask, spaceId]
  );

  const handleOpenGroupCreate = useCallback(
    (group: GanttGroupMeta) => {
      setCreateDefaults({
        projectId: group.projectId ?? projectId,
        workstreamId: group.workstreamId ?? workstreamId,
        milestoneId: group.milestoneId,
        status: config.groupBy === 'status' ? (group.key as TaskStatus) : 'TODO',
        priority: config.groupBy === 'priority' ? (group.key as TaskPriority) : 'medium',
      });
      setCreateOpen(true);
    },
    [projectId, workstreamId, config.groupBy]
  );

  const handleDuplicateTask = useCallback(
    async (task: LifeTask) => {
      if (readOnly) return;
      const copy = duplicateGanttTask(task);
      setTasks((prev) => [...prev, copy]);
      await saveTask(copy);
      onTasksChanged?.();
      toast.success('تم تكرار المهمة');
    },
    [readOnly, onTasksChanged]
  );

  const handleDeleteTask = useCallback(
    async (task: LifeTask) => {
      if (readOnly) return;
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      await deleteTask(task.id);
      // Clean up dangling references in dependent tasks
      const dependents = tasks.filter((t) =>
        (t.dependsOnTaskIds ?? []).includes(task.id)
      );
      for (const dep of dependents) {
        const cleaned = (dep.dependsOnTaskIds ?? []).filter((id) => id !== task.id);
        await saveTask({
          ...dep,
          dependsOnTaskIds: cleaned.length > 0 ? cleaned : undefined,
        });
      }
      onTasksChanged?.();
      toast.success('تم حذف المهمة');
    },
    [readOnly, tasks, onTasksChanged]
  );

  const handleToggleSubtask = useCallback(
    async (taskId: string, subtaskId: string) => {
      if (readOnly) return;
      const task = tasks.find((t) => t.id === taskId);
      if (!task || !task.subtasks) return;
      const nextSubs = task.subtasks.map((s) =>
        s.id === subtaskId
          ? {
              ...s,
              isCompleted: !s.isCompleted,
              completedAt: !s.isCompleted ? new Date().toISOString() : undefined,
            }
          : s
      );
      await handlePatchTask(task, { subtasks: nextSubs });
    },
    [readOnly, tasks, handlePatchTask]
  );

  // =========================================================================
  // Export PNG & Standalone Vector SVG
  // =========================================================================
  const handleExportPng = useCallback(async () => {
    const el = splitPaneRef.current;
    if (!el) return;
    const toastId = toast.loading('جاري تجهيز صورة PNG...');
    try {
      await exportGanttAsPng(el, `gantt-${spaceId}-${todayStr}.png`);
      toast.success('تم تصدير المخطط كصورة PNG', { id: toastId });
    } catch (err) {
      console.error('PNG export failed:', err);
      toast.error('تعذر تصدير PNG', { id: toastId });
    }
  }, [spaceId, todayStr]);

  const handleExportSvg = useCallback(() => {
    try {
      const isDark = document.documentElement.classList.contains('dark');
      const bg = isDark ? '#16181f' : '#ffffff';
      const headerBg = isDark ? '#1e2028' : '#f8f9fc';
      const textMain = isDark ? '#f1f5f9' : '#0f172a';
      const textMuted = isDark ? '#94a3b8' : '#64748b';
      const gridLine = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.09)';
      const rowLine = isDark ? 'rgba(255,255,255,0.065)' : 'rgba(15,23,42,0.075)';
      const depColor = isDark ? '#94a3b8' : '#64748b';
      const critColor = '#e53935';
      const rollupBg = 'rgba(16,185,129,0.22)';
      const rollupFill = '#059669';

      const sidebarW = 240;
      const chartW = Math.min(totalWidth, 2400);
      const scaleX = totalWidth > 0 ? chartW / totalWidth : 1;
      const effDayW = dayWidth * scaleX;
      const svgW = sidebarW + chartW;
      const bodyH = Math.max(totalHeight, 120);
      const svgH = GANTT_ROW_HEIGHTS.HEADER + bodyH;

      const { topTier, bottomTier } = buildHeaderTiers(
        timelineWindow.startDate,
        timelineWindow.totalDays,
        config.zoomScale,
        effDayW,
        config.weekStartsOn,
        config.weekendDays,
        todayStr,
        'rtl'
      );

      const parts: string[] = [];
      parts.push(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" font-family="Tajawal, Arial, sans-serif">`
      );
      parts.push(`<rect x="0" y="0" width="${svgW}" height="${svgH}" fill="${bg}"/>`);
      parts.push(`<rect x="0" y="0" width="${svgW}" height="${GANTT_ROW_HEIGHTS.HEADER}" fill="${headerBg}"/>`);
      parts.push(
        `<line x1="${chartW}" y1="0" x2="${chartW}" y2="${svgH}" stroke="${gridLine}" stroke-width="1"/>`
      );
      parts.push(
        `<text x="${svgW - 14}" y="34" font-size="12" font-weight="bold" fill="${textMain}" text-anchor="end">المهام</text>`
      );

      for (const cell of topTier) {
        parts.push(
          `<line x1="${cell.left}" y1="0" x2="${cell.left}" y2="26" stroke="${gridLine}"/>`
        );
        parts.push(
          `<text x="${cell.left + cell.width / 2}" y="17" font-size="10" font-weight="bold" fill="${textMuted}" text-anchor="middle">${escapeXml(cell.label)}</text>`
        );
      }
      for (const cell of bottomTier) {
        parts.push(
          `<line x1="${cell.left}" y1="26" x2="${cell.left}" y2="${svgH}" stroke="${gridLine}" stroke-width="0.6"/>`
        );
        if (cell.width >= 16) {
          parts.push(
            `<text x="${cell.left + cell.width / 2}" y="45" font-size="9" fill="${textMuted}" text-anchor="middle">${escapeXml(cell.label)}</text>`
          );
        }
      }

      const todayIdx = diffDaysStr(timelineWindow.startDate, todayStr);
      if (config.toggles.showTodayLine && todayIdx >= 0 && todayIdx < timelineWindow.totalDays) {
        const tx =
          dateToColumnX(todayStr, timelineWindow.startDate, timelineWindow.totalDays, effDayW, 'rtl') +
          effDayW / 2;
        parts.push(
          `<line x1="${tx}" y1="${GANTT_ROW_HEIGHTS.HEADER}" x2="${tx}" y2="${svgH}" stroke="${critColor}" stroke-width="2"/>`
        );
      }

      const rectMap = new Map<string, ReturnType<typeof barRectForDates>>();

      for (const row of rows) {
        const y = GANTT_ROW_HEIGHTS.HEADER + row.top;
        parts.push(
          `<line x1="0" y1="${y + row.height}" x2="${svgW}" y2="${y + row.height}" stroke="${rowLine}"/>`
        );

        if (row.kind === 'group') {
          parts.push(
            `<text x="${svgW - 14}" y="${y + row.height / 2 + 4}" font-size="11" font-weight="bold" fill="${textMain}" text-anchor="end">${escapeXml(row.group.label)}</text>`
          );
          if (config.toggles.showRollupBars && row.rollup) {
            const rr = barRectForDates(
              row.rollup.startDate,
              row.rollup.dueDate,
              timelineWindow.startDate,
              timelineWindow.totalDays,
              effDayW,
              y,
              row.height,
              'rtl',
              12
            );
            parts.push(
              `<rect x="${rr.left}" y="${rr.top}" width="${Math.max(rr.width, 8)}" height="12" rx="3" fill="${rollupBg}" stroke="${rollupFill}" stroke-width="1"/>`
            );
            const fw = (Math.max(rr.width, 8) * row.rollup.progressPct) / 100;
            parts.push(
              `<rect x="${rr.left + Math.max(rr.width, 8) - fw}" y="${rr.top}" width="${fw}" height="12" rx="2" fill="${rollupFill}"/>`
            );
          }
        } else if (row.kind === 'task') {
          parts.push(
            `<text x="${svgW - 22}" y="${y + row.height / 2 + 4}" font-size="10.5" fill="${textMain}" text-anchor="end">${escapeXml(row.task.title.slice(0, 32))}</text>`
          );
          if (row.isScheduled && row.startDate && row.dueDate) {
            const rect = barRectForDates(
              row.startDate,
              row.dueDate,
              timelineWindow.startDate,
              timelineWindow.totalDays,
              effDayW,
              y,
              row.height,
              'rtl',
              22
            );
            rectMap.set(row.task.id, rect);
            const fill = getBarColor(row.task, row.groupColor, config.colorBy);
            const isCrit = config.toggles.showCriticalPath && criticalTaskIds.has(row.task.id);
            parts.push(
              `<rect x="${rect.left}" y="${rect.top}" width="${Math.max(rect.width, 10)}" height="22" rx="5" fill="${fill}"${
                isCrit ? ` stroke="${critColor}" stroke-width="2"` : ''
              }/>`
            );
          }
        }
      }

      if (config.toggles.showDependencies) {
        for (const edge of dependencyEdges) {
          const pr = rectMap.get(edge.predecessorId);
          const sr = rectMap.get(edge.successorId);
          if (!pr || !sr) continue;
          const routed = routeOrthogonalDependencyPath(pr, sr, 'rtl', 5);
          const color =
            config.toggles.showCriticalPath && edge.isCritical ? critColor : depColor;
          parts.push(
            `<path d="${routed.pathD}" fill="none" stroke="${color}" stroke-width="1.5"/>`
          );
          parts.push(`<polygon points="${routed.arrowPoints}" fill="${color}"/>`);
        }
      }

      parts.push('</svg>');
      exportGanttAsSvg(parts.join(''), `gantt-${spaceId}-${todayStr}.svg`);
      toast.success('تم تصدير المخطط كملف SVG');
    } catch (err) {
      console.error('SVG export failed:', err);
      toast.error('تعذر تصدير SVG');
    }
  }, [
    spaceId,
    todayStr,
    totalWidth,
    dayWidth,
    totalHeight,
    timelineWindow,
    config,
    rows,
    dependencyEdges,
    criticalTaskIds,
  ]);

  const handleOpenTask = useCallback(
    (task: LifeTask) => {
      onOpenTask?.(task);
    },
    [onOpenTask]
  );

  const activeContextHasDeps = useMemo(() => {
    if (!contextMenu) return false;
    const t = contextMenu.task;
    if ((t.dependsOnTaskIds ?? []).length > 0) return true;
    return tasks.some((other) => (other.dependsOnTaskIds ?? []).includes(t.id));
  }, [contextMenu, tasks]);

  return (
    <div
      dir="rtl"
      className={`flex flex-col min-w-0 min-h-0 h-full w-full rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-primary)] overflow-hidden font-['Tajawal'] ${className}`}
    >
      <GanttToolbar
        spaceId={spaceId}
        config={config}
        isDirty={isDirty}
        readOnly={readOnly}
        onGoToday={() => scrollToDate(todayStr, 'smooth')}
        onChangeZoom={(zoomScale: GanttZoomScale) => updateConfig({ zoomScale })}
        onAutoFit={handleAutoFit}
        onExportPng={() => void handleExportPng()}
        onExportSvg={handleExportSvg}
        onToggleCriticalPath={() =>
          updateToggles({ showCriticalPath: !config.toggles.showCriticalPath })
        }
        onChangeGroupBy={(groupBy: GanttGroupBy) => updateConfig({ groupBy })}
        onChangeSort={(sortBy: GanttSortBy) => updateConfig({ sortBy })}
        onToggleSortDir={() =>
          updateConfig({ sortDir: config.sortDir === 'asc' ? 'desc' : 'asc' })
        }
        onChangeFilters={(filters: GanttFilterState) => updateConfig({ filters })}
        onResetFilters={() =>
          updateConfig({
            filters: {
              ...config.filters,
              priorities: [],
              statuses: [],
            },
          })
        }
        onToggleClosed={() => updateToggles({ showClosed: !config.toggles.showClosed })}
        onSaveView={handleSaveView}
        onDiscardView={handleDiscardView}
        onOpenCustomize={() => setCustomizeOpen(true)}
        onOpenCreate={() => {
          setCreateDefaults({ projectId, workstreamId });
          setCreateOpen(true);
        }}
        onExpandSidebar={() => updateConfig({ sidebarCollapsed: false })}
      />

      {/* Split Pane: Task Tree (Right/Start) + Timeline Canvas (Left/End) */}
      <div
        ref={splitPaneRef}
        dir="rtl"
        className="flex flex-1 min-h-0 min-w-0 relative overflow-hidden bg-[var(--cu-bg-app)]"
      >
        {!config.sidebarCollapsed && (
          <GanttTreePane
            width={isMobile ? Math.min(config.sidebarWidth, 230) : config.sidebarWidth}
            rows={rows}
            totalHeight={totalHeight}
            visibleColumns={config.visibleColumns}
            todayStr={todayStr}
            readOnly={readOnly}
            renamingTaskId={renamingTaskId}
            scrollRef={treeScrollRef}
            onScroll={handleTreeScroll}
            onResizeWidth={(sidebarWidth) => updateConfig({ sidebarWidth })}
            onCollapsePane={() => updateConfig({ sidebarCollapsed: true })}
            onToggleColumns={updateColumns}
            onToggleGroup={(groupKey) =>
              setCollapsedGroupKeys((prev) => {
                const next = new Set(prev);
                if (next.has(groupKey)) next.delete(groupKey);
                else next.add(groupKey);
                return next;
              })
            }
            onToggleExpandTask={(taskId) =>
              setExpandedTaskIds((prev) => {
                const next = new Set(prev);
                if (next.has(taskId)) next.delete(taskId);
                else next.add(taskId);
                return next;
              })
            }
            onOpenTask={handleOpenTask}
            onOpenGroupCreate={handleOpenGroupCreate}
            onInlineCreate={handleInlineCreate}
            onCommitRename={(task, title) => {
              setRenamingTaskId(null);
              if (title !== task.title) void handlePatchTask(task, { title });
            }}
            onCancelRename={() => setRenamingTaskId(null)}
            onPatchTask={(task, patch) => void handlePatchTask(task, patch)}
            onToggleSubtask={(tId, sId) => void handleToggleSubtask(tId, sId)}
            onTaskContextMenu={(e, task) => {
              e.preventDefault();
              setContextMenu({ task, x: e.clientX, y: e.clientY });
            }}
          />
        )}

        <GanttTimelinePane
          rows={rows}
          totalHeight={totalHeight}
          timelineWindow={timelineWindow}
          config={config}
          todayStr={todayStr}
          readOnly={readOnly}
          dependencyEdges={dependencyEdges}
          criticalTaskIds={criticalTaskIds}
          scrollRef={timelineScrollRef}
          onScroll={handleTimelineScroll}
          onOpenTask={handleOpenTask}
          onRescheduleTask={(id, s, d) => void handleRescheduleTask(id, s, d)}
          onAddDependency={(p, s) => void handleAddDependency(p, s)}
          onRemoveDependency={(p, s) => void handleRemoveDependency(p, s)}
          onChangeZoom={(zoomScale) => updateConfig({ zoomScale })}
          onAutoFit={handleAutoFit}
          onTaskContextMenu={(e, task) => {
            e.preventDefault();
            setContextMenu({ task, x: e.clientX, y: e.clientY });
          }}
        />

        {!loading && rows.length === 0 && (
          <div
            data-gantt-export-ignore="true"
            className="pointer-events-none absolute inset-0 z-[35] flex items-center justify-center p-4"
            style={{ top: GANTT_ROW_HEIGHTS.HEADER }}
          >
            <div className="pointer-events-auto max-w-xs w-full rounded-2xl border border-[var(--cu-border)] bg-[var(--cu-bg-elevated)]/95 backdrop-blur-sm shadow-[var(--cu-shadow-popover)] p-5 text-center space-y-2.5">
              <div className="mx-auto w-10 h-10 rounded-xl bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] flex items-center justify-center">
                <CalendarRange className="w-5 h-5" />
              </div>
              <div className="text-xs font-extrabold text-[var(--cu-text-primary)]">
                {tasks.length === 0 ? 'لا توجد مهام بعد' : 'لا توجد مهام مطابقة للتصفية'}
              </div>
              <p className="text-[11px] text-[var(--cu-text-muted)] m-0 leading-relaxed">
                {tasks.length === 0
                  ? 'أضف مهمة جديدة لبدء تخطيط الجدول الزمني'
                  : 'جرّب تعديل أو مسح عوامل التصفية لعرض المهام'}
              </p>
              <div className="pt-1 flex items-center justify-center gap-2">
                {tasks.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      updateConfig({
                        filters: {
                          priorities: [],
                          statuses: [],
                          assigneeMode: 'all',
                          searchQuery: '',
                        },
                        toggles: { ...config.toggles, showClosed: true },
                      })
                    }
                    className="h-8 px-3 rounded-lg border border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>مسح التصفية</span>
                  </button>
                )}
                {!readOnly && tasks.length === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCreateDefaults({ projectId, workstreamId });
                      setCreateOpen(true);
                    }}
                    className="h-8 px-3.5 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة مهمة</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Overlays */}
      <GanttCustomizeDrawer
        open={customizeOpen}
        onOpenChange={setCustomizeOpen}
        config={config}
        onUpdateConfig={(patch) => updateConfig(patch)}
        onUpdateToggles={updateToggles}
        onUpdateColumns={updateColumns}
        onResetDefaults={handleResetDefaults}
      />

      <GanttQuickCreateModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        spaceId={spaceId}
        defaultProjectId={createDefaults.projectId ?? projectId}
        defaultWorkstreamId={createDefaults.workstreamId ?? workstreamId}
        defaultPlanId={planId}
        defaultMilestoneId={createDefaults.milestoneId}
        defaultStatus={createDefaults.status}
        defaultPriority={createDefaults.priority}
        projects={projects}
        workstreams={workstreams}
        milestones={milestones}
        onSubmit={handleCreateTask}
      />

      <GanttTaskContextMenu
        menu={contextMenu}
        readOnly={readOnly}
        hasDependencies={activeContextHasDeps}
        onClose={() => setContextMenu(null)}
        onOpenTask={handleOpenTask}
        onStartRename={(task) => setRenamingTaskId(task.id)}
        onChangeStatus={(task, status) =>
          void handlePatchTask(task, {
            status,
            isCompleted: status === 'DONE',
            completedAt: status === 'DONE' ? new Date().toISOString() : undefined,
          })
        }
        onChangePriority={(task, priority) => void handlePatchTask(task, { priority })}
        onScheduleToday={(task) =>
          void handleRescheduleTask(task.id, todayStr, todayStr)
        }
        onUnschedule={(task) =>
          void handlePatchTask(task, { startDate: undefined, dueDate: undefined })
        }
        onClearDependencies={async (task) => {
          if (readOnly) return;
          if ((task.dependsOnTaskIds ?? []).length > 0) {
            await handlePatchTask(task, { dependsOnTaskIds: undefined });
          }
          const deps = tasks.filter((o) =>
            (o.dependsOnTaskIds ?? []).includes(task.id)
          );
          for (const d of deps) {
            const next = (d.dependsOnTaskIds ?? []).filter((id) => id !== task.id);
            await handlePatchTask(d, {
              dependsOnTaskIds: next.length > 0 ? next : undefined,
            });
          }
          toast.success('تم مسح جميع الاعتماديات للمهمة');
        }}
        onDuplicate={(task) => void handleDuplicateTask(task)}
        onDelete={(task) => void handleDeleteTask(task)}
      />
    </div>
  );
};
