import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { liveQuery } from 'dexie';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarRange, ListTree, Plus, RotateCcw, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  getGanttViewConfig,
  saveGanttViewConfig,
} from '../../db/ganttConfigQueries';
import { saveMilestone, updatePlan } from '../../db/goalPlanQueries';
import { deleteTask, saveTask } from '../../db/taskQueries';
import { isShoppingTask } from '../../features/home/public';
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
  getTaskGanttDates,
  routeOrthogonalDependencyPath,
  wouldCreateCycle,
} from '../../shared/gantt/ganttMath';
import {
  GANTT_ROW_HEIGHTS,
  type GanttBaselineItem,
  type GanttBaselineSnapshot,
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
import type {
  GoalPlan,
  LifeProject,
  PlanCategory,
  PlanMilestone,
  Workstream,
} from '../../types/lifeOs';
import type {
  LifeTask,
  TaskPriority,
  TaskStatus,
  TaskSubtask,
} from '../../types/tasks';
import {
  buildGanttRowsAndGroups,
  buildGroupDependencyEdges,
  createGanttTask,
  duplicateGanttTask,
  exportGanttAsPng,
  exportGanttAsSvg,
  filterAndSortGanttTasks,
  getBarHexColor,
  hasGanttOpenOverlay,
  isGanttEditableTarget,
  loadGanttData,
  type CreateGanttTaskInput,
  type GanttDataSource,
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
  dataSource?: GanttDataSource;
  planCategoryFilter?: 'all' | PlanCategory;
  projectId?: string;
  workstreamId?: string;
  planId?: string;
  unassignedOnly?: boolean;
  defaultGroupBy?: GanttGroupBy;
  readOnly?: boolean;
  refreshKey?: number;
  externalData?: { tasks: LifeTask[]; projects?: LifeProject[] };
  onExternalSaveTask?: (task: LifeTask) => Promise<void>;
  onExternalDeleteTask?: (taskId: string) => Promise<void>;
  onOpenTask?: (task: LifeTask) => void;
  onOpenGroup?: (group: GanttGroupMeta) => void;
  onOpenMilestone?: (planId: string, milestone: PlanMilestone) => void;
  onTasksChanged?: () => void;
  dir?: 'ltr' | 'rtl';
  onDirectionChange?: (dir: 'ltr' | 'rtl') => void;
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
  dataSource = 'tasks',
  planCategoryFilter = 'all',
  projectId,
  workstreamId,
  planId,
  unassignedOnly,
  defaultGroupBy,
  readOnly = false,
  refreshKey = 0,
  externalData,
  onExternalSaveTask,
  onExternalDeleteTask,
  onOpenTask,
  onOpenGroup,
  onOpenMilestone,
  onTasksChanged,
  dir: dirProp,
  onDirectionChange,
  className = '',
}) => {
  const isMobile = useIsMobile();
  const isPortfolio = dataSource === 'plans-portfolio';
  const hasExternalData = !isPortfolio && externalData !== undefined;
  const todayStr = useMemo(() => toLocalDateStr(new Date()), []);
  const resolvedDefaultGroup: GanttGroupBy =
    defaultGroupBy ?? (spaceId === 'plans' ? 'milestone' : 'project');

  const [config, setConfig] = useState<GanttViewConfig>(() =>
    createDefaultGanttViewConfig(scopeKey, resolvedDefaultGroup)
  );
  const effectiveDirection = dirProp ?? config.timelineDirection;
  const effectiveConfig = useMemo<GanttViewConfig>(
    () => ({ ...config, timelineDirection: effectiveDirection }),
    [config, effectiveDirection]
  );
  const [savedConfig, setSavedConfig] = useState<GanttViewConfig>(() =>
    createDefaultGanttViewConfig(scopeKey, resolvedDefaultGroup)
  );
  const [configLoaded, setConfigLoaded] = useState(false);

  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [projects, setProjects] = useState<LifeProject[]>([]);
  const [workstreams, setWorkstreams] = useState<Workstream[]>([]);
  const [milestones, setMilestones] = useState<PlanMilestone[]>([]);
  const [plans, setPlans] = useState<GoalPlan[]>([]);
  const [planProgressMap, setPlanProgressMap] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const [collapsedGroupKeys, setCollapsedGroupKeys] = useState<Set<string>>(() => new Set());
  const [expandedTaskIds, setExpandedTaskIds] = useState<Set<string>>(() => new Set());
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [mobileTasksOpen, setMobileTasksOpen] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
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
  const mobileTreeScrollRef = useRef<HTMLDivElement>(null);
  const timelineScrollRef = useRef<HTMLDivElement>(null);
  const scrollSyncLockRef = useRef<'tree' | 'timeline' | null>(null);
  const scrollSyncRafRef = useRef<number | null>(null);
  const configRef = useRef<GanttViewConfig>(config);
  configRef.current = config;
  const didInitialScrollRef = useRef(false);
  const prevDirectionRef = useRef(config.timelineDirection);

  // Escape exits full-screen cleanly (unless customize drawer, modal, context menu, or popover is open)
  useEffect(() => {
    if (!isFullScreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (customizeOpen || createOpen || contextMenu || mobileTasksOpen) return;
      if (document.querySelector('[data-radix-popper-content-wrapper]')) return;
      setIsFullScreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullScreen, customizeOpen, createOpen, contextMenu, mobileTasksOpen]);

  // Close mobile task tree drawer on Escape or when switching to desktop
  useEffect(() => {
    if (!isMobile && mobileTasksOpen) {
      setMobileTasksOpen(false);
    }
  }, [isMobile, mobileTasksOpen]);

  useEffect(() => {
    if (!mobileTasksOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[data-radix-popper-content-wrapper]')) return;
      setMobileTasksOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileTasksOpen]);

  // Load persisted view config
  useEffect(() => {
    let active = true;
    didInitialScrollRef.current = false;
    setConfigLoaded(false);
    setContextMenu(null);
    setRenamingTaskId(null);
    setMobileTasksOpen(false);
    void getGanttViewConfig(scopeKey, resolvedDefaultGroup).then((loaded) => {
      if (!active) return;
      const mobileAdjusted = isMobile
        ? { ...loaded, sidebarCollapsed: true }
        : loaded;
      configRef.current = mobileAdjusted;
      setConfig(mobileAdjusted);
      setSavedConfig(mobileAdjusted);
      prevDirectionRef.current = mobileAdjusted.timelineDirection;
      setConfigLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [scopeKey, resolvedDefaultGroup, isMobile]);

  // Sync directly from externalData in 'tasks' mode (skip Dexie liveQuery)
  useEffect(() => {
    if (!hasExternalData || !externalData) return;
    const rawTasks = externalData.tasks;
    const allProjects = externalData.projects ?? [];
    const filteredProjects =
      spaceId === 'work'
        ? allProjects.filter(
            (p) =>
              p.spaceId === 'work' &&
              (!projectId || p.id === projectId) &&
              (!workstreamId || p.workstreamId === workstreamId) &&
              !unassignedOnly
          )
        : spaceId === 'home'
        ? allProjects.filter(
            (p) =>
              (!p.spaceId || p.spaceId === 'home') &&
              (!projectId || p.id === projectId)
          )
        : [];
    const projectMap = new Map(allProjects.map((p) => [p.id, p]));
    const filteredTasks = rawTasks.filter((task) => {
      if (task.isArchived) return false;
      if (task.spaceId === 'home' && isShoppingTask(task)) return false;
      if (task.calendarItemType === 'event' || task.calendarItemType === 'reminder') {
        return false;
      }
      if (planId && task.planId !== planId) return false;
      if (projectId && task.projectId !== projectId) return false;
      if (unassignedOnly) {
        const wsId =
          task.workstreamId ??
          (task.projectId ? projectMap.get(task.projectId)?.workstreamId : undefined);
        if (task.projectId || wsId) return false;
      }
      if (workstreamId) {
        const wsId =
          task.workstreamId ??
          (task.projectId ? projectMap.get(task.projectId)?.workstreamId : undefined);
        if (wsId !== workstreamId) return false;
      }
      return true;
    });

    setTasks(filteredTasks);
    setProjects(filteredProjects);
    setWorkstreams([]);
    setMilestones([]);
    setPlans([]);
    setPlanProgressMap({});
    setLoading(false);
  }, [hasExternalData, externalData, spaceId, projectId, workstreamId, planId, unassignedOnly]);

  // Live Dexie subscription for tasks/projects/workstreams/milestones (or plans+milestones in portfolio mode)
  useEffect(() => {
    if (hasExternalData) return;
    let mounted = true;
    const subscription = liveQuery(() =>
      loadGanttData({
        spaceId,
        dataSource,
        planCategoryFilter,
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
        setPlans(data.plans);
        setPlanProgressMap(data.planProgressMap);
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
  }, [
    hasExternalData,
    spaceId,
    dataSource,
    planCategoryFilter,
    projectId,
    workstreamId,
    planId,
    unassignedOnly,
    refreshKey,
  ]);

  const isDirty = useMemo(
    () => configLoaded && !areGanttConfigsEqual(config, savedConfig),
    [config, savedConfig, configLoaded]
  );

  const updateConfig = useCallback(
    (patch: Partial<GanttViewConfig>, forcePersist = false) => {
      const next: GanttViewConfig = {
        ...configRef.current,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      configRef.current = next;
      setConfig(next);
      if (patch.timelineDirection && onDirectionChange) {
        onDirectionChange(patch.timelineDirection);
      }
      if (next.autosave || forcePersist) {
        setSavedConfig(next);
        void saveGanttViewConfig(next);
      }
    },
    [onDirectionChange]
  );

  const updateToggles = useCallback(
    (patch: Partial<GanttToggles>) => {
      const prev = configRef.current;
      const next: GanttViewConfig = {
        ...prev,
        toggles: { ...prev.toggles, ...patch },
        updatedAt: new Date().toISOString(),
      };
      configRef.current = next;
      setConfig(next);
      if (next.autosave) {
        setSavedConfig(next);
        void saveGanttViewConfig(next);
      }
    },
    []
  );

  const updateColumns = useCallback(
    (patch: Partial<GanttVisibleColumns>) => {
      const prev = configRef.current;
      const next: GanttViewConfig = {
        ...prev,
        visibleColumns: { ...prev.visibleColumns, ...patch },
        updatedAt: new Date().toISOString(),
      };
      configRef.current = next;
      setConfig(next);
      if (next.autosave) {
        setSavedConfig(next);
        void saveGanttViewConfig(next);
      }
    },
    []
  );

  const handleSaveView = useCallback(() => {
    const next = { ...configRef.current, updatedAt: new Date().toISOString() };
    configRef.current = next;
    setConfig(next);
    setSavedConfig(next);
    void saveGanttViewConfig(next);
    toast.success('تم حفظ إعدادات العرض');
  }, []);

  const handleDiscardView = useCallback(() => {
    configRef.current = savedConfig;
    setConfig(savedConfig);
    toast.info('تم التراجع عن التغييرات');
  }, [savedConfig]);

  const handleResetDefaults = useCallback(() => {
    const fresh = createDefaultGanttViewConfig(scopeKey, resolvedDefaultGroup);
    configRef.current = fresh;
    setConfig(fresh);
    setSavedConfig(fresh);
    void saveGanttViewConfig(fresh);
    toast.success('تمت استعادة الإعدادات الافتراضية');
  }, [scopeKey, resolvedDefaultGroup]);

  // Derived filtered/sorted tasks, rows, window, dependencies, critical path, slack, baselines
  const visibleTasks = useMemo(
    () => filterAndSortGanttTasks(tasks, config),
    [tasks, config]
  );

  const { rows, groups: builtGroups, totalHeight, groupExtraDates } = useMemo(
    () =>
      buildGanttRowsAndGroups({
        tasks: visibleTasks,
        projects,
        workstreams,
        milestones,
        plans,
        planProgressMap,
        dataSource,
        planCategoryFilter,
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
      plans,
      planProgressMap,
      dataSource,
      planCategoryFilter,
      config,
      collapsedGroupKeys,
      expandedTaskIds,
      spaceId,
      planId,
    ]
  );

  const activeBaseline = useMemo<GanttBaselineSnapshot | null>(() => {
    if (!config.activeBaselineId) return null;
    return (
      (config.baselines ?? []).find((b) => b.id === config.activeBaselineId) ?? null
    );
  }, [config.baselines, config.activeBaselineId]);

  const baselineExtraDates = useMemo(() => {
    if (!activeBaseline) return [] as string[];
    const dates: string[] = [];
    for (const item of Object.values(activeBaseline.items)) {
      dates.push(item.startDate, item.dueDate);
    }
    return dates;
  }, [activeBaseline]);

  const timelineWindow = useMemo(
    () =>
      computeTimelineWindow(visibleTasks, todayStr, config.zoomScale, [
        ...groupExtraDates,
        ...baselineExtraDates,
      ]),
    [visibleTasks, todayStr, config.zoomScale, groupExtraDates, baselineExtraDates]
  );

  const { criticalTaskIds, criticalEdgeKeys, slackDaysByTaskId } = useMemo(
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

  const groupDependencyEdges = useMemo<GanttDependencyEdge[]>(() => {
    if (!isPortfolio) return [];
    return buildGroupDependencyEdges(builtGroups.map((b) => b.group));
  }, [isPortfolio, builtGroups]);

  const subtaskDependencyEdges = useMemo<GanttDependencyEdge[]>(() => {
    if (isPortfolio) return [];
    const visibleSubIds = new Set<string>();
    for (const task of visibleTasks) {
      for (const sub of task.subtasks ?? []) {
        visibleSubIds.add(sub.id);
      }
    }
    const edges: GanttDependencyEdge[] = [];
    for (const task of visibleTasks) {
      for (const sub of task.subtasks ?? []) {
        for (const predId of sub.dependsOnIds ?? []) {
          if (!visibleSubIds.has(predId) || predId === sub.id) continue;
          edges.push({
            key: `sub:${predId}->${sub.id}`,
            predecessorId: predId,
            successorId: sub.id,
            isCritical: false,
          });
        }
      }
    }
    return edges;
  }, [isPortfolio, visibleTasks]);

  // Baselines handlers (capped at 5 snapshots)
  const handleSaveBaseline = useCallback(
    (rawName: string) => {
      const items: Record<string, GanttBaselineItem> = {};
      if (isPortfolio) {
        for (const bucket of builtGroups) {
          if (bucket.group.startDate && bucket.group.dueDate) {
            items[bucket.group.key] = {
              startDate:
                bucket.group.startDate <= bucket.group.dueDate
                  ? bucket.group.startDate
                  : bucket.group.dueDate,
              dueDate:
                bucket.group.startDate <= bucket.group.dueDate
                  ? bucket.group.dueDate
                  : bucket.group.startDate,
            };
          } else {
            const groupTaskDates = bucket.tasks
              .map((t) => getTaskGanttDates(t))
              .filter((d) => d.isScheduled && d.startDate && d.dueDate);
            if (groupTaskDates.length > 0) {
              const s = groupTaskDates
                .map((d) => d.startDate!)
                .sort()[0];
              const d = groupTaskDates
                .map((d) => d.dueDate!)
                .sort()
                .slice(-1)[0];
              items[bucket.group.key] = { startDate: s, dueDate: d };
            }
          }
        }
      }
      for (const task of tasks) {
        const dates = getTaskGanttDates(task);
        if (dates.isScheduled && dates.startDate && dates.dueDate) {
          items[task.id] = {
            startDate: dates.startDate,
            dueDate: dates.dueDate,
          };
        }
      }

      const count = Object.keys(items).length;
      if (count === 0) {
        toast.info('لا توجد عناصر مجدولة لحفظها في خط الأساس');
        return;
      }

      const snapshot: GanttBaselineSnapshot = {
        id: `base_${Date.now()}`,
        name: rawName.trim() || `لقطة ${(config.baselines?.length ?? 0) + 1}`,
        createdAt: new Date().toISOString(),
        items,
      };
      const existing = config.baselines ?? [];
      const nextBaselines = [snapshot, ...existing].slice(0, 5);
      updateConfig(
        { baselines: nextBaselines, activeBaselineId: snapshot.id },
        true
      );
      toast.success(`تم حفظ خط الأساس «${snapshot.name}» (${count} عنصر)`);
    },
    [isPortfolio, builtGroups, tasks, config.baselines, updateConfig]
  );

  const handleSelectBaseline = useCallback(
    (id: string | null) => {
      updateConfig({ activeBaselineId: id }, true);
    },
    [updateConfig]
  );

  const handleDeleteBaseline = useCallback(
    (id: string) => {
      const nextBaselines = (config.baselines ?? []).filter((b) => b.id !== id);
      const nextActive =
        config.activeBaselineId === id ? null : config.activeBaselineId;
      updateConfig(
        { baselines: nextBaselines, activeBaselineId: nextActive },
        true
      );
      toast.success('تم حذف خط الأساس');
    },
    [config.baselines, config.activeBaselineId, updateConfig]
  );

  // Scroll helpers (Today + Auto-fit) respecting effectiveDirection
  const dir = effectiveDirection;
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
        dir
      );
      const targetLeft = x + dayWidth / 2 - el.clientWidth / 2;
      el.scrollTo({
        left: Math.max(0, Math.min(totalWidth - el.clientWidth, targetLeft)),
        behavior,
      });
    },
    [timelineWindow.startDate, timelineWindow.totalDays, dayWidth, totalWidth, dir]
  );

  useEffect(() => {
    if (loading || !configLoaded) return;
    if (!didInitialScrollRef.current) {
      const raf = requestAnimationFrame(() => {
        scrollToDate(todayStr, 'auto');
        didInitialScrollRef.current = true;
      });
      return () => cancelAnimationFrame(raf);
    }
    if (prevDirectionRef.current !== dir) {
      prevDirectionRef.current = dir;
      const raf = requestAnimationFrame(() => {
        scrollToDate(todayStr, 'smooth');
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [loading, configLoaded, scrollToDate, todayStr, dir]);

  const handleAutoFit = useCallback(() => {
    const el = timelineScrollRef.current;
    const vw = el?.clientWidth || 720;
    const fit = computeAutoFit(visibleTasks, vw, todayStr, groupExtraDates);
    updateConfig({ zoomScale: fit.zoomScale });
    const nextDayWidth = GANTT_ZOOM_SPECS[fit.zoomScale].dayWidth;
    const nextWin = computeTimelineWindow(
      visibleTasks,
      todayStr,
      fit.zoomScale,
      groupExtraDates
    );
    requestAnimationFrame(() => {
      const container = timelineScrollRef.current;
      if (!container) return;
      const x = dateToColumnX(
        fit.focusDate,
        nextWin.startDate,
        nextWin.totalDays,
        nextDayWidth,
        dir
      );
      const nextTotalW = nextWin.totalDays * nextDayWidth;
      container.scrollTo({
        left: Math.max(
          0,
          Math.min(
            nextTotalW - container.clientWidth,
            x + nextDayWidth / 2 - container.clientWidth / 2
          )
        ),
        behavior: 'smooth',
      });
    });
  }, [visibleTasks, todayStr, groupExtraDates, updateConfig, dir]);

  const handleGoToday = useCallback(() => {
    scrollToDate(todayStr, 'smooth');
  }, [scrollToDate, todayStr]);

  // Global Gantt navigation shortcuts (layout-independent via e.code for T/F)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (customizeOpen || createOpen || Boolean(contextMenu) || Boolean(renamingTaskId)) {
        return;
      }
      if (isGanttEditableTarget(e.target) || hasGanttOpenOverlay()) return;

      if (e.code === 'KeyT') {
        e.preventDefault();
        handleGoToday();
        return;
      }
      if (e.code === 'KeyF') {
        e.preventDefault();
        handleAutoFit();
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const el = timelineScrollRef.current;
        if (!el) return;
        e.preventDefault();
        const step = Math.max(140, Math.round(el.clientWidth * 0.25));
        el.scrollBy({
          left: e.key === 'ArrowLeft' ? -step : step,
          behavior: 'smooth',
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    customizeOpen,
    createOpen,
    contextMenu,
    renamingTaskId,
    handleGoToday,
    handleAutoFit,
  ]);

  // rAF-guarded vertical scroll sync between Tree and Timeline panes
  const handleTreeScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    if (scrollSyncLockRef.current === 'timeline') return;
    scrollSyncLockRef.current = 'tree';
    const top = e.currentTarget.scrollTop;
    if (
      timelineScrollRef.current &&
      Math.abs(timelineScrollRef.current.scrollTop - top) > 0.5
    ) {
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
    if (
      treeScrollRef.current &&
      Math.abs(treeScrollRef.current.scrollTop - top) > 0.5
    ) {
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
  // Task & Portfolio Milestone/Plan Mutations (optimistic + persistence + toasts)
  // =========================================================================
  const persistTask = useCallback(
    async (task: LifeTask) => {
      if (onExternalSaveTask) {
        await onExternalSaveTask(task);
      } else if (!hasExternalData) {
        await saveTask(task);
      }
    },
    [onExternalSaveTask, hasExternalData]
  );

  const removeTask = useCallback(
    async (taskId: string) => {
      if (onExternalDeleteTask) {
        await onExternalDeleteTask(taskId);
      } else if (!hasExternalData) {
        await deleteTask(taskId);
      }
    },
    [onExternalDeleteTask, hasExternalData]
  );

  const handlePatchTask = useCallback(
    async (task: LifeTask, patch: Partial<LifeTask>) => {
      if (readOnly) return;
      if (isPortfolio) {
        const ms = milestones.find((m) => m.id === task.id);
        if (!ms) return;
        const nextCompleted =
          patch.isCompleted !== undefined
            ? patch.isCompleted
            : patch.status !== undefined
            ? patch.status === 'DONE'
            : ms.isCompleted;
        const updatedMs: PlanMilestone = {
          ...ms,
          title: patch.title !== undefined ? patch.title : ms.title,
          startDate: 'startDate' in patch ? patch.startDate : ms.startDate,
          targetDate: 'dueDate' in patch ? patch.dueDate : ms.targetDate,
          isCompleted: nextCompleted,
          completedAt: nextCompleted
            ? ms.completedAt || new Date().toISOString()
            : undefined,
          dependsOnMilestoneIds:
            'dependsOnTaskIds' in patch
              ? patch.dependsOnTaskIds
              : ms.dependsOnMilestoneIds,
        };
        setMilestones((prev) =>
          prev.map((m) => (m.id === ms.id ? updatedMs : m))
        );
        setTasks((prev) =>
          prev.map((t) =>
            t.id === task.id
              ? {
                  ...t,
                  ...patch,
                  isCompleted: nextCompleted,
                  status: nextCompleted ? 'DONE' : 'TODO',
                }
              : t
          )
        );
        try {
          await saveMilestone(updatedMs);
          onTasksChanged?.();
        } catch (err) {
          console.error('Failed to update milestone:', err);
          toast.error('تعذر تحديث المحطة');
        }
        return;
      }

      const updated: LifeTask = {
        ...task,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      try {
        await persistTask(updated);
        onTasksChanged?.();
      } catch (err) {
        console.error('Failed to update gantt task:', err);
        toast.error('تعذر تحديث المهمة');
      }
    },
    [readOnly, isPortfolio, milestones, persistTask, onTasksChanged]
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

      if (isPortfolio) {
        const ms = milestones.find((m) => m.id === taskId);
        if (!ms) return;
        setTasks((prev) =>
          prev.map((item) => {
            if (item.id === taskId) {
              return { ...item, startDate: safeStart, dueDate: safeDue };
            }
            const depPatch = patchMap.get(item.id);
            return depPatch
              ? { ...item, startDate: depPatch.startDate, dueDate: depPatch.dueDate }
              : item;
          })
        );
        try {
          await saveMilestone({ ...ms, startDate: safeStart, targetDate: safeDue });
          for (const depPatch of patches) {
            const depMs = milestones.find((m) => m.id === depPatch.taskId);
            if (depMs) {
              await saveMilestone({
                ...depMs,
                startDate: depPatch.startDate,
                targetDate: depPatch.dueDate,
              });
            }
          }
          onTasksChanged?.();
          if (patches.length > 0) {
            toast.success(`تمت جدولة المحطة وتحريك ${patches.length} محطة معتمدة`);
          } else if (wasUnscheduled) {
            toast.success(`تمت جدولة «${ms.title}» (${safeStart})`);
          }
        } catch (err) {
          console.error('Failed to reschedule milestone:', err);
          toast.error('تعذر حفظ جدولة المحطة');
        }
        return;
      }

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
        await persistTask({ ...task, startDate: safeStart, dueDate: safeDue, updatedAt: now });
        for (const depPatch of patches) {
          const depTask = tasks.find((t) => t.id === depPatch.taskId);
          if (depTask) {
            await persistTask({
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
    [readOnly, isPortfolio, tasks, milestones, config.toggles.autoRescheduleDependents, persistTask, onTasksChanged]
  );

  const handleAddSubtask = useCallback(
    async (taskId: string, title: string) => {
      if (readOnly || isPortfolio) return;
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;
      const existing = task.subtasks ?? [];
      const newSub: TaskSubtask = {
        id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim(),
        isCompleted: false,
        order: existing.length,
      };
      setExpandedTaskIds((prev) => {
        const next = new Set(prev);
        next.add(taskId);
        return next;
      });
      await handlePatchTask(task, { subtasks: [...existing, newSub] });
      toast.success(`تمت إضافة المهمة الفرعية «${newSub.title}»`);
    },
    [readOnly, isPortfolio, tasks, handlePatchTask]
  );

  const handlePatchSubtask = useCallback(
    async (
      taskId: string,
      subtaskId: string,
      patch: { startDate?: string; dueDate?: string; isCompleted?: boolean }
    ) => {
      if (readOnly || isPortfolio) return;
      const task = tasks.find((t) => t.id === taskId);
      if (!task || !task.subtasks) return;
      const nextSubs = task.subtasks.map((s) =>
        s.id === subtaskId
          ? {
              ...s,
              ...patch,
              completedAt:
                patch.isCompleted !== undefined
                  ? patch.isCompleted
                    ? s.completedAt || new Date().toISOString()
                    : undefined
                  : s.completedAt,
            }
          : s
      );
      await handlePatchTask(task, { subtasks: nextSubs });
    },
    [readOnly, isPortfolio, tasks, handlePatchTask]
  );

  const handleRescheduleSubtask = useCallback(
    async (
      taskId: string,
      subtaskId: string,
      startDate: string,
      dueDate: string
    ) => {
      if (readOnly || isPortfolio) return;
      const task = tasks.find((t) => t.id === taskId);
      const sub = task?.subtasks?.find((s) => s.id === subtaskId);
      if (!task || !sub) return;
      const safeStart = startDate <= dueDate ? startDate : dueDate;
      const safeDue = startDate <= dueDate ? dueDate : startDate;
      const wasUnscheduled = !sub.startDate && !sub.dueDate;
      await handlePatchSubtask(taskId, subtaskId, {
        startDate: safeStart,
        dueDate: safeDue,
      });
      if (wasUnscheduled) {
        toast.success(`تمت جدولة «${sub.title}» (${safeStart})`);
      }
    },
    [readOnly, isPortfolio, tasks, handlePatchSubtask]
  );

  const handleRescheduleRange = useCallback(
    async (
      task: LifeTask,
      startDate: string | null,
      dueDate: string | null
    ) => {
      if (readOnly) return;
      if (!startDate && !dueDate) {
        await handlePatchTask(task, { startDate: undefined, dueDate: undefined });
        return;
      }
      if (startDate && dueDate) {
        const safeStart = startDate <= dueDate ? startDate : dueDate;
        const safeDue = startDate <= dueDate ? dueDate : startDate;
        const dueIncreased = !task.dueDate || safeDue > task.dueDate;
        if (config.toggles.autoRescheduleDependents && dueIncreased) {
          await handleRescheduleTask(task.id, safeStart, safeDue);
          return;
        }
        await handlePatchTask(task, { startDate: safeStart, dueDate: safeDue });
        return;
      }
      await handlePatchTask(task, {
        startDate: startDate ?? undefined,
        dueDate: dueDate ?? undefined,
      });
    },
    [readOnly, config.toggles.autoRescheduleDependents, handlePatchTask, handleRescheduleTask]
  );

  const handleRescheduleSubtaskRange = useCallback(
    async (
      taskId: string,
      subtaskId: string,
      startDate: string | null,
      dueDate: string | null
    ) => {
      if (readOnly || isPortfolio) return;
      const safeStart =
        startDate && dueDate && startDate > dueDate ? dueDate : startDate;
      const safeDue =
        startDate && dueDate && startDate > dueDate ? startDate : dueDate;
      await handlePatchSubtask(taskId, subtaskId, {
        startDate: safeStart ?? undefined,
        dueDate: safeDue ?? undefined,
      });
    },
    [readOnly, isPortfolio, handlePatchSubtask]
  );

  const handleAddSubtaskDependency = useCallback(
    async (predecessorSubId: string, successorSubId: string) => {
      if (readOnly || isPortfolio || predecessorSubId === successorSubId) return;
      let predSub: TaskSubtask | undefined;
      let succSub: TaskSubtask | undefined;
      let succOwnerTask: LifeTask | undefined;
      const allSubNodes: Array<{ id: string; dependsOnTaskIds?: string[] }> = [];

      for (const t of tasks) {
        for (const s of t.subtasks ?? []) {
          allSubNodes.push({ id: s.id, dependsOnTaskIds: s.dependsOnIds });
          if (s.id === predecessorSubId) predSub = s;
          if (s.id === successorSubId) {
            succSub = s;
            succOwnerTask = t;
          }
        }
      }

      if (!predSub || !succSub || !succOwnerTask || !succOwnerTask.subtasks) return;
      const existing = succSub.dependsOnIds ?? [];
      if (existing.includes(predecessorSubId)) {
        toast.info('هذه الاعتمادية بين المهمتين الفرعيتين موجودة بالفعل');
        return;
      }

      if (wouldCreateCycle(allSubNodes, predecessorSubId, successorSubId)) {
        toast.error(
          'لا يمكن إنشاء هذه الاعتمادية لأنها تُكوّن حلقة دائرية (Cycle)'
        );
        return;
      }

      const nextSubs = succOwnerTask.subtasks.map((s) =>
        s.id === successorSubId
          ? { ...s, dependsOnIds: [...existing, predecessorSubId] }
          : s
      );
      await handlePatchTask(succOwnerTask, { subtasks: nextSubs });
      toast.success(`تم ربط «${predSub.title}» ← «${succSub.title}»`);
    },
    [readOnly, isPortfolio, tasks, handlePatchTask]
  );

  const handleRemoveSubtaskDependency = useCallback(
    async (predecessorSubId: string, successorSubId: string) => {
      if (readOnly || isPortfolio) return;
      const ownerTask = tasks.find((t) =>
        (t.subtasks ?? []).some((s) => s.id === successorSubId)
      );
      if (!ownerTask || !ownerTask.subtasks) return;
      const nextSubs = ownerTask.subtasks.map((s) => {
        if (s.id !== successorSubId) return s;
        const cleaned = (s.dependsOnIds ?? []).filter(
          (id) => id !== predecessorSubId
        );
        return {
          ...s,
          dependsOnIds: cleaned.length > 0 ? cleaned : undefined,
        };
      });
      await handlePatchTask(ownerTask, { subtasks: nextSubs });
      toast.success('تم حذف اعتمادية المهمة الفرعية');
    },
    [readOnly, isPortfolio, tasks, handlePatchTask]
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

  const handleAddGroupDependency = useCallback(
    async (predecessorPlanId: string, successorPlanId: string) => {
      if (readOnly || !isPortfolio || predecessorPlanId === successorPlanId) return;
      const succPlan = plans.find((p) => p.id === successorPlanId);
      const predPlan = plans.find((p) => p.id === predecessorPlanId);
      if (!succPlan || !predPlan) return;

      const existing = succPlan.dependsOnPlanIds ?? [];
      if (existing.includes(predecessorPlanId)) {
        toast.info('هذه الاعتمادية بين الخطتين موجودة بالفعل');
        return;
      }

      const graphNodes = plans.map((p) => ({
        id: p.id,
        dependsOnTaskIds: p.dependsOnPlanIds,
      }));
      if (wouldCreateCycle(graphNodes, predecessorPlanId, successorPlanId)) {
        toast.error('لا يمكن ربط الخطتين لأن ذلك يُكوّن حلقة دائرية (Cycle)');
        return;
      }

      const nextDeps = [...existing, predecessorPlanId];
      setPlans((prev) =>
        prev.map((p) =>
          p.id === successorPlanId ? { ...p, dependsOnPlanIds: nextDeps } : p
        )
      );
      try {
        await updatePlan(successorPlanId, { dependsOnPlanIds: nextDeps });
        onTasksChanged?.();
        toast.success(`تم ربط خطة «${predPlan.title}» ← «${succPlan.title}»`);
      } catch (err) {
        console.error('Failed to add plan dependency:', err);
        toast.error('تعذر حفظ الاعتمادية بين الخطتين');
      }
    },
    [readOnly, isPortfolio, plans, onTasksChanged]
  );

  const handleRemoveGroupDependency = useCallback(
    async (predecessorPlanId: string, successorPlanId: string) => {
      if (readOnly || !isPortfolio) return;
      const succPlan = plans.find((p) => p.id === successorPlanId);
      if (!succPlan) return;
      const nextDeps = (succPlan.dependsOnPlanIds ?? []).filter(
        (id) => id !== predecessorPlanId
      );
      setPlans((prev) =>
        prev.map((p) =>
          p.id === successorPlanId
            ? { ...p, dependsOnPlanIds: nextDeps.length > 0 ? nextDeps : undefined }
            : p
        )
      );
      try {
        await updatePlan(successorPlanId, {
          dependsOnPlanIds: nextDeps.length > 0 ? nextDeps : undefined,
        });
        onTasksChanged?.();
        toast.success('تم حذف الاعتمادية بين الخطتين');
      } catch (err) {
        console.error('Failed to remove plan dependency:', err);
        toast.error('تعذر حذف الاعتمادية');
      }
    },
    [readOnly, isPortfolio, plans, onTasksChanged]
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
      await persistTask(created);
      onTasksChanged?.();
      toast.success(`تمت إضافة «${created.title}»`);
    },
    [readOnly, spaceId, projectId, workstreamId, planId, persistTask, onTasksChanged]
  );

  const handleInlineCreate = useCallback(
    async (title: string, group: GanttGroupMeta) => {
      if (isPortfolio) {
        const targetPlanId = group.planId ?? group.key;
        const planMs = milestones.filter((m) => m.planId === targetPlanId);
        const maxOrder = planMs.reduce((max, m) => Math.max(max, m.order), 0);
        try {
          const saved = await saveMilestone({
            planId: targetPlanId,
            title: title.trim(),
            order: maxOrder + 1,
            isCompleted: false,
          });
          setMilestones((prev) => [...prev, saved]);
          onTasksChanged?.();
          toast.success(`تمت إضافة المحطة «${saved.title}»`);
        } catch (err) {
          console.error('Failed to create milestone:', err);
          toast.error('تعذر إضافة المحطة');
        }
        return;
      }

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
    [
      isPortfolio,
      milestones,
      onTasksChanged,
      projectId,
      workstreamId,
      planId,
      config.groupBy,
      handleCreateTask,
      spaceId,
    ]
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
      if (readOnly || isPortfolio) return;
      const copy = duplicateGanttTask(task);
      setTasks((prev) => [...prev, copy]);
      await persistTask(copy);
      onTasksChanged?.();
      toast.success('تم تكرار المهمة');
    },
    [readOnly, isPortfolio, persistTask, onTasksChanged]
  );

  const handleDeleteTask = useCallback(
    async (task: LifeTask) => {
      if (readOnly || isPortfolio) return;
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      await removeTask(task.id);
      const dependents = tasks.filter((t) =>
        (t.dependsOnTaskIds ?? []).includes(task.id)
      );
      for (const dep of dependents) {
        const cleaned = (dep.dependsOnTaskIds ?? []).filter((id) => id !== task.id);
        await persistTask({
          ...dep,
          dependsOnTaskIds: cleaned.length > 0 ? cleaned : undefined,
        });
      }
      onTasksChanged?.();
      toast.success('تم حذف المهمة');
    },
    [readOnly, isPortfolio, tasks, removeTask, persistTask, onTasksChanged]
  );

  const handleToggleSubtask = useCallback(
    async (taskId: string, subtaskId: string) => {
      if (readOnly || isPortfolio) return;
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
    [readOnly, isPortfolio, tasks, handlePatchTask]
  );

  // =========================================================================
  // Export PNG & Standalone Vector SVG (respects timelineDirection + hex colors)
  // =========================================================================
  const handleExportPng = useCallback(async () => {
    const el = splitPaneRef.current;
    if (!el) return;
    const toastId = toast.loading('جاري تجهيز صورة PNG...');
    try {
      await exportGanttAsPng(el, `gantt-${scopeKey.replace(/:/g, '-')}-${todayStr}.png`);
      toast.success('تم تصدير المخطط كصورة PNG', { id: toastId });
    } catch (err) {
      console.error('PNG export failed:', err);
      toast.error('تعذر تصدير PNG', { id: toastId });
    }
  }, [scopeKey, todayStr]);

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
      const rollupBg = isDark ? 'rgba(42,192,138,0.28)' : 'rgba(34,176,125,0.28)';
      const rollupFill = isDark ? '#10b981' : '#15803d';
      const rollupBorder = isDark ? '#34d399' : '#15803d';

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
        dir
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
        `<text x="${svgW - 14}" y="34" font-size="12" font-weight="bold" fill="${textMain}" text-anchor="end">${isPortfolio ? 'الخطط والمحطات' : 'المهام'}</text>`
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
          dateToColumnX(todayStr, timelineWindow.startDate, timelineWindow.totalDays, effDayW, dir) +
          effDayW / 2;
        parts.push(
          `<line x1="${tx}" y1="${GANTT_ROW_HEIGHTS.HEADER}" x2="${tx}" y2="${svgH}" stroke="${critColor}" stroke-width="2"/>`
        );
      }

      const taskRectMap = new Map<string, ReturnType<typeof barRectForDates>>();
      const groupRectMap = new Map<string, ReturnType<typeof barRectForDates>>();
      const subtaskRectMap = new Map<string, ReturnType<typeof barRectForDates>>();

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
              dir,
              14
            );
            groupRectMap.set(row.group.key, rr);
            const rw = Math.max(rr.width, 10);
            parts.push(
              `<rect x="${rr.left}" y="${rr.top}" width="${rw}" height="14" rx="4" fill="${rollupBg}" stroke="${rollupBorder}" stroke-width="1"/>`
            );
            const fw = (rw * row.rollup.progressPct) / 100;
            const fx = dir === 'ltr' ? rr.left : rr.left + rw - fw;
            parts.push(
              `<rect x="${fx}" y="${rr.top}" width="${fw}" height="14" rx="3" fill="${rollupFill}"/>`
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
              dir,
              22
            );
            taskRectMap.set(row.task.id, rect);
            const fill = getBarHexColor(row.task, row.groupColor, config.colorBy, isDark);
            const isCrit = config.toggles.showCriticalPath && criticalTaskIds.has(row.task.id);
            parts.push(
              `<rect x="${rect.left}" y="${rect.top}" width="${Math.max(rect.width, 10)}" height="22" rx="5" fill="${fill}"${
                isCrit ? ` stroke="${critColor}" stroke-width="2"` : ''
              }/>`
            );
          }
        } else if (row.kind === 'subtask') {
          parts.push(
            `<text x="${svgW - 34}" y="${y + row.height / 2 + 3.5}" font-size="9.5" fill="${textMuted}" text-anchor="end">${escapeXml(row.subtask.title.slice(0, 30))}</text>`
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
              dir,
              18
            );
            subtaskRectMap.set(row.subtask.id, rect);
            parts.push(
              `<rect x="${rect.left}" y="${rect.top}" width="${Math.max(rect.width, 10)}" height="18" rx="4" fill="${row.parentBarColor}" fill-opacity="${row.subtask.isCompleted ? '0.58' : '0.84'}"/>`
            );
          }
        }
      }

      if (config.toggles.showDependencies) {
        for (const edge of dependencyEdges) {
          const pr = taskRectMap.get(edge.predecessorId);
          const sr = taskRectMap.get(edge.successorId);
          if (!pr || !sr) continue;
          const routed = routeOrthogonalDependencyPath(pr, sr, dir, 5);
          const color =
            config.toggles.showCriticalPath && edge.isCritical ? critColor : depColor;
          parts.push(
            `<path d="${routed.pathD}" fill="none" stroke="${color}" stroke-width="1.5"/>`
          );
          parts.push(`<polygon points="${routed.arrowPoints}" fill="${color}"/>`);
        }

        for (const edge of subtaskDependencyEdges) {
          const pr = subtaskRectMap.get(edge.predecessorId);
          const sr = subtaskRectMap.get(edge.successorId);
          if (!pr || !sr) continue;
          const routed = routeOrthogonalDependencyPath(pr, sr, dir, 5);
          parts.push(
            `<path d="${routed.pathD}" fill="none" stroke="${depColor}" stroke-width="1.3"/>`
          );
          parts.push(`<polygon points="${routed.arrowPoints}" fill="${depColor}"/>`);
        }

        if (isPortfolio) {
          for (const edge of groupDependencyEdges) {
            const pr = groupRectMap.get(edge.predecessorId);
            const sr = groupRectMap.get(edge.successorId);
            if (!pr || !sr) continue;
            const routed = routeOrthogonalDependencyPath(pr, sr, dir, 5);
            parts.push(
              `<path d="${routed.pathD}" fill="none" stroke="${rollupBorder}" stroke-width="1.8" stroke-dasharray="4 3"/>`
            );
            parts.push(`<polygon points="${routed.arrowPoints}" fill="${rollupBorder}"/>`);
          }
        }
      }

      parts.push('</svg>');
      exportGanttAsSvg(
        parts.join(''),
        `gantt-${scopeKey.replace(/:/g, '-')}-${todayStr}.svg`
      );
      toast.success('تم تصدير المخطط كملف SVG');
    } catch (err) {
      console.error('SVG export failed:', err);
      toast.error('تعذر تصدير SVG');
    }
  }, [
    scopeKey,
    todayStr,
    totalWidth,
    dayWidth,
    totalHeight,
    timelineWindow,
    config,
    rows,
    dependencyEdges,
    subtaskDependencyEdges,
    groupDependencyEdges,
    isPortfolio,
    criticalTaskIds,
    dir,
  ]);

  const handleOpenTask = useCallback(
    (task: LifeTask) => {
      if (isMobile) setMobileTasksOpen(false);
      if (isPortfolio && onOpenMilestone) {
        const ms = milestones.find((m) => m.id === task.id);
        if (ms) {
          onOpenMilestone(ms.planId, ms);
          return;
        }
      }
      onOpenTask?.(task);
    },
    [isMobile, isPortfolio, onOpenMilestone, milestones, onOpenTask]
  );

  const handleOpenGroup = useCallback(
    (group: GanttGroupMeta) => {
      if (isMobile) setMobileTasksOpen(false);
      onOpenGroup?.(group);
    },
    [isMobile, onOpenGroup]
  );

  const activeContextHasDeps = useMemo(() => {
    if (!contextMenu) return false;
    const t = contextMenu.task;
    if ((t.dependsOnTaskIds ?? []).length > 0) return true;
    return tasks.some((other) => (other.dependsOnTaskIds ?? []).includes(t.id));
  }, [contextMenu, tasks]);

  const ganttNode = (
    <div
      dir={effectiveDirection}
      className={`flex flex-col min-w-0 min-h-0 text-[var(--cu-text-primary)] overflow-hidden font-['Tajawal'] ${
        isFullScreen
          ? 'fixed inset-0 z-[180] w-screen h-screen rounded-none border-0 shadow-none bg-[var(--cu-bg-app)]'
          : `h-full w-full rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] ${className}`
      }`}
    >
      <GanttToolbar
        spaceId={spaceId}
        dataSource={dataSource}
        config={effectiveConfig}
        isDirty={isDirty}
        readOnly={readOnly}
        isFullScreen={isFullScreen}
        timelineDirection={effectiveDirection}
        activeBaseline={activeBaseline}
        taskCount={isPortfolio ? builtGroups.length : visibleTasks.length}
        onOpenMobileTasks={() => setMobileTasksOpen(true)}
        onToggleFullScreen={() => setIsFullScreen((v) => !v)}
        onClearBaseline={() => handleSelectBaseline(null)}
        onGoToday={handleGoToday}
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
        onToggleSidebar={() => updateConfig({ sidebarCollapsed: !config.sidebarCollapsed })}
      />

      {/* Split Pane: follows effectiveDirection ('ltr' = Tree LEFT, 'rtl' = Tree RIGHT) */}
      <div
        ref={splitPaneRef}
        dir={effectiveDirection}
        className="flex flex-1 min-h-0 min-w-0 relative overflow-hidden bg-[var(--cu-bg-app)]"
      >
        {!isMobile && !config.sidebarCollapsed && (
          <GanttTreePane
            width={config.sidebarWidth}
            rows={rows}
            totalHeight={totalHeight}
            visibleColumns={config.visibleColumns}
            todayStr={todayStr}
            timelineDirection={effectiveDirection}
            weekStartsOn={config.weekStartsOn}
            readOnly={readOnly}
            dataSource={dataSource}
            showSubtasks={config.toggles.showSubtasks}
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
            onOpenGroup={handleOpenGroup}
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
            onAddSubtask={(tId, title) => void handleAddSubtask(tId, title)}
            onRescheduleRange={(task, s, d) => void handleRescheduleRange(task, s, d)}
            onRescheduleSubtaskRange={(tId, sId, s, d) =>
              void handleRescheduleSubtaskRange(tId, sId, s, d)
            }
            onCommitRename={(task, title) => {
              setRenamingTaskId(null);
              if (title !== task.title) void handlePatchTask(task, { title });
            }}
            onCancelRename={() => setRenamingTaskId(null)}
            onPatchTask={(task, patch) => void handlePatchTask(task, patch)}
            onToggleSubtask={(tId, sId) => void handleToggleSubtask(tId, sId)}
            onTaskContextMenu={(e, task) => {
              if (isPortfolio) return;
              e.preventDefault();
              setContextMenu({ task, x: e.clientX, y: e.clientY });
            }}
          />
        )}

        <GanttTimelinePane
          rows={rows}
          totalHeight={totalHeight}
          timelineWindow={timelineWindow}
          config={effectiveConfig}
          todayStr={todayStr}
          readOnly={readOnly}
          dataSource={dataSource}
          dependencyEdges={dependencyEdges}
          groupDependencyEdges={groupDependencyEdges}
          subtaskDependencyEdges={subtaskDependencyEdges}
          criticalTaskIds={criticalTaskIds}
          slackDaysByTaskId={slackDaysByTaskId}
          activeBaseline={activeBaseline}
          scrollRef={timelineScrollRef}
          onScroll={handleTimelineScroll}
          onOpenTask={handleOpenTask}
          onRescheduleTask={(id, s, d) => void handleRescheduleTask(id, s, d)}
          onRescheduleSubtask={(tId, sId, s, d) =>
            void handleRescheduleSubtask(tId, sId, s, d)
          }
          onAddDependency={(p, s) => void handleAddDependency(p, s)}
          onRemoveDependency={(p, s) => void handleRemoveDependency(p, s)}
          onAddGroupDependency={(p, s) => void handleAddGroupDependency(p, s)}
          onRemoveGroupDependency={(p, s) => void handleRemoveGroupDependency(p, s)}
          onAddSubtaskDependency={(p, s) => void handleAddSubtaskDependency(p, s)}
          onRemoveSubtaskDependency={(p, s) =>
            void handleRemoveSubtaskDependency(p, s)
          }
          onChangeZoom={(zoomScale) => updateConfig({ zoomScale })}
          onAutoFit={handleAutoFit}
          onTaskContextMenu={(e, task) => {
            if (isPortfolio) return;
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
                {isPortfolio
                  ? plans.length === 0
                    ? 'لا توجد خطط بعد'
                    : 'لا توجد خطط مطابقة للتصفية'
                  : tasks.length === 0
                  ? 'لا توجد مهام بعد'
                  : 'لا توجد مهام مطابقة للتصفية'}
              </div>
              <p className="text-[11px] text-[var(--cu-text-muted)] m-0 leading-relaxed">
                {isPortfolio
                  ? 'أنشئ خطة جديدة لمتابعتها على الخط الزمني'
                  : tasks.length === 0
                  ? 'أضف مهمة جديدة لبدء تخطيط الجدول الزمني'
                  : 'جرّب تعديل أو مسح عوامل التصفية لعرض المهام'}
              </p>
              <div className="pt-1 flex items-center justify-center gap-2">
                {(isPortfolio ? plans.length > 0 : tasks.length > 0) && (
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
                {!readOnly && !isPortfolio && tasks.length === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCreateDefaults({ projectId, workstreamId });
                      setCreateOpen(true);
                    }}
                    className="h-8 px-3.5 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-[var(--space-primary-fg,#ffffff)] text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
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
      {isMobile &&
        typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {mobileTasksOpen && (
              <div
                key="gantt-mobile-tasks-overlay"
                dir={effectiveDirection}
                data-gantt-export-ignore="true"
                className="fixed inset-0 z-[225] flex justify-start font-['Tajawal']"
              >
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  onClick={() => setMobileTasksOpen(false)}
                  className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
                />
                <motion.aside
                  initial={{ x: effectiveDirection === 'rtl' ? '100%' : '-100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: effectiveDirection === 'rtl' ? '100%' : '-100%' }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="relative z-10 w-[88vw] max-w-[340px] h-full bg-[var(--cu-bg-surface)] text-[var(--cu-text-primary)] shadow-2xl border-e border-[var(--cu-border-strong)] flex flex-col overflow-hidden"
                >
                  <div className="shrink-0 h-12 px-3 border-b border-[var(--cu-border)] flex items-center justify-between gap-2 bg-[var(--cu-bg-elevated)]">
                    <div className="flex items-center gap-2 min-w-0">
                      <ListTree className="w-4 h-4 text-[var(--cu-accent)] shrink-0" />
                      <span className="text-sm font-extrabold truncate">
                        {isPortfolio ? 'قائمة الخطط' : 'قائمة المهام'}
                      </span>
                      <span className="min-w-5 h-5 px-1.5 rounded-full bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-mono font-extrabold flex items-center justify-center shrink-0">
                        {isPortfolio ? builtGroups.length : visibleTasks.length}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileTasksOpen(false)}
                      aria-label="إغلاق القائمة"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 flex overflow-hidden">
                    <GanttTreePane
                      width={Math.min(
                        typeof window !== 'undefined' ? window.innerWidth * 0.88 : 320,
                        340
                      )}
                      rows={rows}
                      totalHeight={totalHeight}
                      visibleColumns={config.visibleColumns}
                      todayStr={todayStr}
                      timelineDirection={effectiveDirection}
                      weekStartsOn={config.weekStartsOn}
                      readOnly={readOnly}
                      dataSource={dataSource}
                      showSubtasks={config.toggles.showSubtasks}
                      renamingTaskId={renamingTaskId}
                      scrollRef={mobileTreeScrollRef}
                      onScroll={() => {}}
                      onResizeWidth={() => {}}
                      onCollapsePane={() => setMobileTasksOpen(false)}
                      onToggleColumns={updateColumns}
                      onToggleGroup={(groupKey) =>
                        setCollapsedGroupKeys((prev) => {
                          const next = new Set(prev);
                          if (next.has(groupKey)) next.delete(groupKey);
                          else next.add(groupKey);
                          return next;
                        })
                      }
                      onOpenGroup={handleOpenGroup}
                      onToggleExpandTask={(taskId) =>
                        setExpandedTaskIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(taskId)) next.delete(taskId);
                          else next.add(taskId);
                          return next;
                        })
                      }
                      onOpenTask={handleOpenTask}
                      onOpenGroupCreate={(grp) => {
                        setMobileTasksOpen(false);
                        handleOpenGroupCreate(grp);
                      }}
                      onInlineCreate={handleInlineCreate}
                      onAddSubtask={(tId, title) => void handleAddSubtask(tId, title)}
                      onRescheduleRange={(task, s, d) =>
                        void handleRescheduleRange(task, s, d)
                      }
                      onRescheduleSubtaskRange={(tId, sId, s, d) =>
                        void handleRescheduleSubtaskRange(tId, sId, s, d)
                      }
                      onCommitRename={(task, title) => {
                        setRenamingTaskId(null);
                        if (title !== task.title) void handlePatchTask(task, { title });
                      }}
                      onCancelRename={() => setRenamingTaskId(null)}
                      onPatchTask={(task, patch) => void handlePatchTask(task, patch)}
                      onToggleSubtask={(tId, sId) => void handleToggleSubtask(tId, sId)}
                      onTaskContextMenu={(e, task) => {
                        if (isPortfolio) return;
                        e.preventDefault();
                        setContextMenu({ task, x: e.clientX, y: e.clientY });
                      }}
                    />
                  </div>
                </motion.aside>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}

      <GanttCustomizeDrawer
        open={customizeOpen}
        onOpenChange={setCustomizeOpen}
        config={effectiveConfig}
        isFullScreen={isFullScreen}
        onToggleFullScreen={() => setIsFullScreen((v) => !v)}
        onUpdateConfig={(patch) => updateConfig(patch)}
        onUpdateToggles={updateToggles}
        onUpdateColumns={updateColumns}
        onSaveBaseline={handleSaveBaseline}
        onSelectBaseline={handleSelectBaseline}
        onDeleteBaseline={handleDeleteBaseline}
        onResetDefaults={handleResetDefaults}
      />

      {!isPortfolio && (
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
      )}

      {!isPortfolio && (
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
      )}
    </div>
  );

  return isFullScreen && typeof document !== 'undefined'
    ? createPortal(ganttNode, document.body)
    : ganttNode;
};
