import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import type {
  LifeProject,
  LifeTask,
  TaskPriority,
  TaskStatus,
  TaskSubtask,
  TaskWaitingContext,
  WorkDefaultPermission,
  WorkFolder,
  Workstream,
  WorkstreamEngagementType,
} from '../../../types';
import { deleteTask, getTasksBySpace, saveTask } from '../../../db/taskQueries';
import {
  archiveProject,
  createWorkProject,
  deleteProject,
  duplicateProject,
  getWorkProjects,
  updateProject,
} from '../../../db/projectQueries';
import {
  loadFavoritePinPlacement,
  loadHiddenWorkstreamIds,
  loadShowAllSpaces,
  loadShowArchived,
  loadSidebarOpen,
  saveFavoritePinPlacement,
  saveHiddenWorkstreamIds,
  saveShowAllSpaces,
  saveShowArchived,
  saveSidebarOpen,
  type FavoritePinPlacement,
  type WorkLocalTemplate,
} from './workSidebarPrefs';
import {
  archiveWorkstream,
  createWorkstream,
  deleteWorkstream,
  duplicateWorkstream,
  getWorkstreams,
  saveWorkstream,
} from '../../../db/workstreamQueries';
import {
  archiveWorkFolder,
  createWorkFolder,
  deleteWorkFolder,
  duplicateWorkFolder,
  getWorkFolders,
  saveWorkFolder,
} from '../../../db/workFolderQueries';
import { getLocalDateString } from '../../../utils/dateUtils';
import {
  completeTaskWithFocus,
  getPersistedActiveFocusState,
  pauseActiveFocus,
  setTaskWaitingState,
  startTaskFocus,
  type ActiveFocusState,
} from '../focus/focusEngine';
import { sounds } from '../../../utils/audio';
import { WorkOverview } from '../WorkOverview';
import { ProjectHubModal } from '../projects/ProjectHubModal';
import { WorkProjectModal } from '../projects/WorkProjectModal';
import { WorkTaskModal } from '../tasks/WorkTaskModal';
import { WorkHierarchySidebar } from './WorkHierarchySidebar';
import { WorkWorkspaceHeader } from './WorkWorkspaceHeader';
import { WorkListView } from './WorkListView';
import { WorkKanbanView, type BoardQuickAddPayload } from './WorkKanbanView';
import { ClickUpCalendar } from '../../../components/calendar/ClickUpCalendar';
import { ClickUpGantt } from '../../../components/gantt/ClickUpGantt';
import { ExecutionQueuePanel } from '../../../components/tasks/ExecutionQueuePanel';
import { computeExecutionQueue } from '../../../shared/tasks/executionQueue';
import { TaskDetailDrawer } from './TaskDetailDrawer';
import { WaitingContextPopover } from './WaitingContextPopover';
import { WorkFolderModal } from './WorkFolderModal';
import { WorkstreamModal } from './WorkstreamModal';
import { WorkShareModal } from '../sharing/WorkShareModal';
import {
  deleteSharedWorkTask,
  fetchWorkSharingState,
  respondToWorkShareGrant,
  saveSharedWorkTask,
  subscribeWorkSharingRealtime,
  type WorkSharingState,
  type WorkShareTarget,
} from '../sharing/workSharingService';
import {
  DEFAULT_BOARD_CARD_FIELDS,
  addSubtask,
  buildProjectMap,
  computeKanbanDropPatch,
  deleteSubtask,
  filterWorkTasks,
  groupTasks,
  isSharedScope,
  parseStoredWorkScope,
  resolveValidWorkScope,
  serializeWorkScope,
  toggleSubtask,
  updateSubtask,
  type WorkBoardCardFields,
  type WorkBoardGroupBy,
  type WorkFilterState,
  type WorkListGroupBy,
  type WorkScope,
  type WorkViewMode,
} from './workWorkspaceEngine';

const VIEW_MODE_KEY = 'work_clickup_view_mode';
const EXECUTION_QUEUE_KEY = 'work_show_execution_queue';
const SCOPE_STORAGE_KEY = 'work_clickup_scope_v1';
const BOARD_FIELDS_KEY = 'work_clickup_board_fields_v1';
const WORKSPACE_DIR_KEY = 'work_clickup_dir_v1';

function loadBoardCardFields(): WorkBoardCardFields {
  try {
    const raw = localStorage.getItem(BOARD_FIELDS_KEY);
    if (!raw) return DEFAULT_BOARD_CARD_FIELDS;
    const parsed = JSON.parse(raw) as Partial<WorkBoardCardFields>;
    return {
      ...DEFAULT_BOARD_CARD_FIELDS,
      ...parsed,
    };
  } catch {
    return DEFAULT_BOARD_CARD_FIELDS;
  }
}

interface WorkClickUpWorkspaceProps {
  initialViewMode?: WorkViewMode;
}

export const WorkClickUpWorkspace: React.FC<WorkClickUpWorkspaceProps> = ({ initialViewMode }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [projects, setProjects] = useState<LifeProject[]>([]);
  const [folders, setFolders] = useState<WorkFolder[]>([]);
  const [workstreams, setWorkstreams] = useState<Workstream[]>([]);
  const [sharingState, setSharingState] = useState<WorkSharingState>({
    currentUserId: null,
    outgoingGrants: [],
    incomingPendingGrants: [],
    sharedBundles: [],
    participantNames: {},
  });
  const [hasLoadedData, setHasLoadedData] = useState(false);
  const [activeFocus, setActiveFocus] = useState<ActiveFocusState>(getPersistedActiveFocusState());
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [scope, setScope] = useState<WorkScope>(() => {
    try {
      return parseStoredWorkScope(localStorage.getItem(SCOPE_STORAGE_KEY));
    } catch {
      return { type: 'all' };
    }
  });
  const [viewMode, setViewMode] = useState<WorkViewMode>(() => {
    if (initialViewMode) return initialViewMode;
    try {
      const saved = localStorage.getItem(VIEW_MODE_KEY);
      if (
        saved === 'board' ||
        saved === 'list' ||
        saved === 'calendar' ||
        saved === 'gantt' ||
        saved === 'dashboard'
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'board';
  });
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => loadSidebarOpen());
  const [hiddenWorkstreamIds, setHiddenWorkstreamIds] = useState<Set<string>>(() =>
    loadHiddenWorkstreamIds()
  );
  const [showAllSpaces, setShowAllSpaces] = useState<boolean>(() => loadShowAllSpaces());
  const [showArchived, setShowArchived] = useState<boolean>(() => loadShowArchived());
  const [favoritePinPlacement, setFavoritePinPlacement] = useState<FavoritePinPlacement>(() =>
    loadFavoritePinPlacement()
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showExecutionQueue, setShowExecutionQueue] = useState<boolean>(() => {
    try {
      return localStorage.getItem(EXECUTION_QUEUE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [filters, setFilters] = useState<WorkFilterState>({
    searchQuery: '',
    priority: 'all',
    showCompleted: true,
  });
  const [listGroupBy, setListGroupBy] = useState<WorkListGroupBy>('status');
  const [boardGroupBy, setBoardGroupBy] = useState<WorkBoardGroupBy>('status');
  const [boardCardFields, setBoardCardFields] = useState<WorkBoardCardFields>(() =>
    loadBoardCardFields()
  );
  const [boardExpandSubtasks, setBoardExpandSubtasks] = useState(false);
  const [workspaceDir, setWorkspaceDir] = useState<'ltr' | 'rtl'>(() => {
    try {
      return localStorage.getItem(WORKSPACE_DIR_KEY) === 'rtl' ? 'rtl' : 'ltr';
    } catch {
      return 'ltr';
    }
  });

  const handleToggleWorkspaceDir = useCallback(() => {
    setWorkspaceDir((prev) => {
      const next = prev === 'ltr' ? 'rtl' : 'ltr';
      try {
        localStorage.setItem(WORKSPACE_DIR_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Overlays & Modals
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [waitingPromptTaskId, setWaitingPromptTaskId] = useState<string | null>(null);
  const [newTaskModalOpen, setNewTaskModalOpen] = useState(false);
  const [newTaskOverrideScope, setNewTaskOverrideScope] = useState<{
    workstreamId?: string;
    projectId?: string;
  } | null>(null);
  const [calendarRefreshKey, setCalendarRefreshKey] = useState(0);

  const bumpCalendarRefresh = useCallback(() => {
    setCalendarRefreshKey((k) => k + 1);
  }, []);

  const [workstreamModalOpen, setWorkstreamModalOpen] = useState(false);
  const [editingWorkstream, setEditingWorkstream] = useState<Workstream | null>(null);

  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<WorkFolder | null>(null);
  const [defaultFolderWorkstreamId, setDefaultFolderWorkstreamId] = useState<string | undefined>(
    undefined
  );

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<LifeProject | null>(null);
  const [defaultProjectWorkstreamId, setDefaultProjectWorkstreamId] = useState<string | undefined>(
    undefined
  );
  const [defaultProjectFolderId, setDefaultProjectFolderId] = useState<string | null>(null);
  const [hubProjectId, setHubProjectId] = useState<string | null>(null);
  const [shareTarget, setShareTarget] = useState<WorkShareTarget | null>(null);

  const handleSelectScope = useCallback((nextScope: WorkScope) => {
    setScope(nextScope);
    try {
      localStorage.setItem(SCOPE_STORAGE_KEY, serializeWorkScope(nextScope));
    } catch {
      // ignore
    }
  }, []);

  // Consume deep-link query params (?project=..., ?folder=..., ?workstream=..., ?scope=...)
  useEffect(() => {
    const projectParam = searchParams.get('project');
    const folderParam = searchParams.get('folder');
    const workstreamParam = searchParams.get('workstream');
    const scopeParam = searchParams.get('scope');
    if (!projectParam && !folderParam && !workstreamParam && !scopeParam) return;

    if (projectParam) {
      handleSelectScope({ type: 'project', projectId: projectParam });
    } else if (folderParam) {
      handleSelectScope({ type: 'folder', folderId: folderParam });
    } else if (workstreamParam) {
      handleSelectScope({ type: 'workstream', workstreamId: workstreamParam });
    } else if (
      scopeParam === 'all' ||
      scopeParam === 'today' ||
      scopeParam === 'overdue' ||
      scopeParam === 'waiting' ||
      scopeParam === 'favorites' ||
      scopeParam === 'unassigned'
    ) {
      handleSelectScope({ type: scopeParam });
    }

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('project');
    nextParams.delete('folder');
    nextParams.delete('workstream');
    nextParams.delete('scope');
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams, handleSelectScope]);

  // Validate persisted scope once data has loaded from IndexedDB
  useEffect(() => {
    if (!hasLoadedData || isSharedScope(scope)) return;
    const valid = resolveValidWorkScope(scope, workstreams, projects, folders);
    if (valid.type !== scope.type) {
      handleSelectScope(valid);
    }
  }, [hasLoadedData, scope, workstreams, projects, folders, handleSelectScope]);

  useEffect(() => {
    if (initialViewMode) setViewMode(initialViewMode);
  }, [initialViewMode]);

  const loadData = useCallback(async () => {
    const [taskList, projectList, folderList, wsList] = await Promise.all([
      getTasksBySpace('work'),
      getWorkProjects(showArchived),
      getWorkFolders(showArchived),
      getWorkstreams(showArchived),
    ]);
    setTasks(taskList);
    setProjects(projectList);
    setFolders(folderList);
    setWorkstreams(wsList);
    setActiveFocus(getPersistedActiveFocusState());
    setHasLoadedData(true);
  }, [showArchived]);

  const loadSharing = useCallback(async (force = false) => {
    const state = await fetchWorkSharingState(force ? { force: true } : undefined);
    setSharingState(state);
  }, []);

  useEffect(() => {
    void loadData();
    void loadSharing();
    const handleFocusChanged = (e: Event) => {
      const customEvt = e as CustomEvent<ActiveFocusState>;
      setActiveFocus(customEvt.detail ?? getPersistedActiveFocusState());
    };
    window.addEventListener('work_focus_state_changed', handleFocusChanged);
    return () => {
      window.removeEventListener('work_focus_state_changed', handleFocusChanged);
    };
  }, [loadData, loadSharing]);

  const sharedOwnerIdsKey = useMemo(() => {
    const ids = [...new Set(sharingState.sharedBundles.map((b) => b.grant.invitedByUserId).filter(Boolean))].sort();
    return ids.join(',');
  }, [sharingState.sharedBundles]);

  useEffect(() => {
    if (!sharingState.currentUserId) return;
    const ownerIds = sharedOwnerIdsKey ? sharedOwnerIdsKey.split(',') : [];
    const unsubscribeRealtime = subscribeWorkSharingRealtime({
      currentUserId: sharingState.currentUserId,
      ownerIds,
      onChange: () => {
        void loadSharing();
      },
    });
    return () => {
      unsubscribeRealtime();
    };
  }, [sharingState.currentUserId, sharedOwnerIdsKey, loadSharing]);

  // 1s live timer tick for focused task
  useEffect(() => {
    if (!activeFocus.focusedTaskId || !activeFocus.activeSession?.startedAt) {
      setElapsedSeconds(0);
      return;
    }
    const tick = () => {
      const startMs = new Date(activeFocus.activeSession!.startedAt).getTime();
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeFocus]);

  const handleChangeViewMode = (mode: WorkViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem(VIEW_MODE_KEY, mode);
    } catch {
      // ignore
    }
  };

  const handleToggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => {
      const next = !prev;
      saveSidebarOpen(next);
      return next;
    });
  }, []);

  const handleToggleHideWorkstream = useCallback((wsId: string) => {
    setHiddenWorkstreamIds((prev) => {
      const next = new Set(prev);
      const willHide = !next.has(wsId);
      if (willHide) next.add(wsId);
      else next.delete(wsId);
      saveHiddenWorkstreamIds(next);
      toast.success(willHide ? 'تم إخفاء المساحة من القائمة الجانبية' : 'تم إظهار المساحة');
      return next;
    });
  }, []);

  const handleToggleShowAllSpaces = useCallback(() => {
    setShowAllSpaces((prev) => {
      const next = !prev;
      saveShowAllSpaces(next);
      return next;
    });
  }, []);

  const handleToggleShowArchived = useCallback(() => {
    setShowArchived((prev) => {
      const next = !prev;
      saveShowArchived(next);
      return next;
    });
  }, []);

  const handleChangeFavoritePlacement = useCallback((placement: FavoritePinPlacement) => {
    setFavoritePinPlacement(placement);
    saveFavoritePinPlacement(placement);
    toast.success(placement === 'top' ? 'تم تثبيت المفضلة في الأعلى' : 'تم تثبيت المفضلة في الشريط الجانبي');
  }, []);

  const handleApplyLocalTemplate = useCallback(
    async (template: WorkLocalTemplate) => {
      try {
        if (template.kind === 'space') {
          const created = await createWorkstream({
            name: template.name,
            description: template.description,
            engagementType: template.engagementType ?? 'personal',
            color: template.color,
            icon: template.icon,
          });
          await loadData();
          handleSelectScope({ type: 'workstream', workstreamId: created.id });
          toast.success(`تم إنشاء مساحة "${created.name}"`);
          return;
        }
        const created = await createWorkProject({
          title: template.name,
          description: template.description,
          status: 'in_progress',
          color: template.color,
          icon: template.icon,
          workstreamId: scope.type === 'workstream' ? scope.workstreamId : undefined,
          folderId: scope.type === 'folder' ? scope.folderId : null,
          steps: (template.starterSteps ?? []).map((title, idx) => ({
            id: `step_${Date.now()}_${idx}`,
            title,
            isCompleted: false,
            order: idx + 1,
          })),
        });
        await loadData();
        bumpCalendarRefresh();
        handleSelectScope({ type: 'project', projectId: created.id });
        toast.success(`تم إنشاء قائمة "${created.title}"`);
      } catch (err) {
        console.error('Failed to apply local template:', err);
        toast.error('تعذر إنشاء العنصر من القالب');
      }
    },
    [loadData, handleSelectScope, scope, bumpCalendarRefresh]
  );

  const handleFilterByTag = useCallback(
    (tag: string, wsId?: string) => {
      if (wsId) {
        handleSelectScope({ type: 'workstream', workstreamId: wsId });
      }
      setFilters((prev) => ({ ...prev, searchQuery: tag }));
      toast.success(`تمت التصفية بالوسم #${tag}`);
    },
    [handleSelectScope]
  );

  const handleToggleExecutionQueue = () => {
    setShowExecutionQueue((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(EXECUTION_QUEUE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleChangeBoardCardFields = (patch: Partial<WorkBoardCardFields>) => {
    setBoardCardFields((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(BOARD_FIELDS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const activeSharedBundle = useMemo(() => {
    if (!isSharedScope(scope)) return null;
    if (
      scope.type === 'shared_workstream' ||
      scope.type === 'shared_folder' ||
      scope.type === 'shared_project'
    ) {
      return sharingState.sharedBundles.find((b) => b.grant.id === scope.grantId) ?? null;
    }
    return null;
  }, [scope, sharingState.sharedBundles]);

  const isSharedView = Boolean(activeSharedBundle);
  const isSharedReadOnly = Boolean(
    activeSharedBundle && activeSharedBundle.grant.permission !== 'edit'
  );

  // Active data source: strictly isolated in-memory partner data when inside a shared scope
  const activeWorkstreams = activeSharedBundle ? activeSharedBundle.workstreams : workstreams;
  const activeFolders = activeSharedBundle ? activeSharedBundle.folders : folders;
  const activeProjects = activeSharedBundle ? activeSharedBundle.projects : projects;
  const activeTasks = activeSharedBundle ? activeSharedBundle.tasks : tasks;

  // Desktop keyboard shortcuts: Ctrl+\ (toggle sidebar), Alt+T (quick Create Task)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.code === 'Backslash' || e.key === '\\')) {
        e.preventDefault();
        handleToggleSidebar();
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 't') {
        const target = e.target as HTMLElement | null;
        const isEditable =
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable);
        if (isEditable || isSharedView) return;
        e.preventDefault();
        setNewTaskOverrideScope(null);
        setNewTaskModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleSidebar, isSharedView]);

  const availableWorkspaceTags = useMemo(() => {
    const set = new Set<string>();
    for (const t of activeTasks) {
      for (const tag of t.tags ?? []) {
        const cleaned = tag.trim();
        if (cleaned) set.add(cleaned);
      }
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [activeTasks]);

  const effectiveFilterScope = useMemo<WorkScope>(
    () => (activeSharedBundle ? { type: 'all' } : scope),
    [activeSharedBundle, scope]
  );

  const projectMap = useMemo(() => buildProjectMap(activeProjects), [activeProjects]);

  const filteredTasks = useMemo(
    () => filterWorkTasks(activeTasks, activeProjects, effectiveFilterScope, filters),
    [activeTasks, activeProjects, effectiveFilterScope, filters]
  );

  const boardTasks = useMemo(
    () =>
      filterWorkTasks(activeTasks, activeProjects, effectiveFilterScope, filters, {
        excludeCalendarOnlyTypes: true,
      }),
    [activeTasks, activeProjects, effectiveFilterScope, filters]
  );

  const executionQueueSummary = useMemo(
    () => computeExecutionQueue(boardTasks),
    [boardTasks]
  );

  const listGroups = useMemo(
    () =>
      groupTasks(filteredTasks, activeProjects, activeWorkstreams, listGroupBy, {
        includeEmptyGroups: true,
      }),
    [filteredTasks, activeProjects, activeWorkstreams, listGroupBy]
  );

  const boardGroups = useMemo(() => {
    const raw = groupTasks(boardTasks, activeProjects, activeWorkstreams, boardGroupBy, {
      includeEmptyGroups: true,
    });
    if (boardGroupBy === 'status' && !filters.showCompleted) {
      return raw.filter((g) => g.key !== 'DONE');
    }
    return raw;
  }, [boardTasks, activeProjects, activeWorkstreams, boardGroupBy, filters.showCompleted]);

  const orderedTaskIds = useMemo(() => {
    const groups = viewMode === 'list' ? listGroups : boardGroups;
    return groups.flatMap((g) => g.tasks.map((t) => t.id));
  }, [viewMode, listGroups, boardGroups]);

  const sharedExternalData = useMemo(() => {
    if (!activeSharedBundle) return undefined;
    return {
      tasks: activeSharedBundle.tasks,
      projects: activeSharedBundle.projects,
      workstreams: activeSharedBundle.workstreams,
      ownerName: activeSharedBundle.ownerName,
    };
  }, [activeSharedBundle]);

  const activeGroups = viewMode === 'list' ? listGroups : boardGroups;
  const scopeTrackedMinutes = useMemo(
    () => activeGroups.reduce((sum, g) => sum + g.totalTrackedMinutes, 0),
    [activeGroups]
  );
  const scopeBillableAmount = useMemo(
    () => activeGroups.reduce((sum, g) => sum + g.totalBillableAmount, 0),
    [activeGroups]
  );
  const scopeCurrency = useMemo(
    () => activeGroups.find((g) => g.totalBillableAmount > 0)?.currency || 'EGP',
    [activeGroups]
  );

  const focusedTask = useMemo(
    () =>
      activeFocus.focusedTaskId
        ? activeTasks.find((t) => t.id === activeFocus.focusedTaskId) ?? null
        : null,
    [activeFocus.focusedTaskId, activeTasks]
  );

  const selectedTask = useMemo(
    () => (selectedTaskId ? activeTasks.find((t) => t.id === selectedTaskId) ?? null : null),
    [selectedTaskId, activeTasks]
  );

  const waitingPromptTask = useMemo(
    () =>
      waitingPromptTaskId ? activeTasks.find((t) => t.id === waitingPromptTaskId) ?? null : null,
    [waitingPromptTaskId, activeTasks]
  );

  const hubProject = useMemo(
    () => (hubProjectId ? projects.find((p) => p.id === hubProjectId) ?? null : null),
    [projects, hubProjectId]
  );

  const defaultTaskProjectId =
    newTaskOverrideScope !== null
      ? newTaskOverrideScope.projectId
      : scope.type === 'project'
      ? scope.projectId
      : undefined;
  const defaultTaskWorkstreamId =
    newTaskOverrideScope !== null
      ? newTaskOverrideScope.workstreamId
      : scope.type === 'workstream'
      ? scope.workstreamId
      : scope.type === 'project'
      ? projects.find((p) => p.id === scope.projectId)?.workstreamId
      : undefined;

  // Helper to persist a task either to local Dexie or direct to partner's Supabase row (in-memory isolated)
  const persistWorkTask = async (updated: LifeTask): Promise<boolean> => {
    if (activeSharedBundle) {
      if (isSharedReadOnly) return false;
      const res = await saveSharedWorkTask(activeSharedBundle.grant.invitedByUserId, updated);
      if (!res.success) {
        toast.error(res.error || 'Could not update shared task');
        await loadSharing(true);
        return false;
      }
      await loadSharing(true);
      return true;
    }
    setTasks((prev) => {
      const exists = prev.some((t) => t.id === updated.id);
      return exists ? prev.map((t) => (t.id === updated.id ? updated : t)) : [...prev, updated];
    });
    await saveTask(updated);
    bumpCalendarRefresh();
    return true;
  };

  // ============================================================================
  // TASK MUTATIONS
  // ============================================================================
  const handlePatchTask = async (
    taskId: string,
    patch: Partial<LifeTask>,
    promptWaiting = false
  ) => {
    if (isSharedReadOnly) return;
    const existing = activeTasks.find((t) => t.id === taskId);
    if (!existing) return;

    if (!isSharedView && patch.status === 'DONE' && activeFocus.focusedTaskId === taskId) {
      const done = await completeTaskWithFocus(taskId);
      if (done) {
        setTasks((prev) => prev.map((t) => (t.id === taskId ? done : t)));
      }
      sounds.playGoChime();
      await loadData();
      bumpCalendarRefresh();
      return;
    }

    const updated: LifeTask = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await persistWorkTask(updated);

    if (promptWaiting) {
      setWaitingPromptTaskId(taskId);
    }
  };

  const handleDuplicateTask = async (taskId: string) => {
    if (isSharedReadOnly) return;
    const existing = activeTasks.find((t) => t.id === taskId);
    if (!existing) return;
    const now = new Date().toISOString();
    const cloned: LifeTask = {
      ...existing,
      id: `task_work_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title: `${existing.title} (نسخة)`,
      attachments: [],
      isFavorite: false,
      focusSessions: [],
      actualMinutes: 0,
      boardOrder: (existing.boardOrder ?? 0) + 500,
      createdAt: now,
      updatedAt: now,
    };
    const saved = await persistWorkTask(cloned);
    if (saved) {
      toast.success('تم تكرار المهمة');
    }
  };

  // Flicker-free DnD move: persist ONLY moved task and changed siblings
  const handleMoveTask = async (
    taskId: string,
    targetColumnKey: string,
    targetIndex: number
  ) => {
    if (isSharedReadOnly) return;
    const task = activeTasks.find((t) => t.id === taskId);
    if (!task) return;
    const targetCol = boardGroups.find((g) => g.key === targetColumnKey);
    const colTasks = targetCol?.tasks ?? [];

    const { patch, shouldPromptWaiting, reorderedSiblings } = computeKanbanDropPatch(
      task,
      targetColumnKey,
      targetIndex,
      colTasks,
      boardGroupBy,
      new Date(),
      projectMap
    );

    if (activeSharedBundle) {
      await saveSharedWorkTask(activeSharedBundle.grant.invitedByUserId, { ...task, ...patch });
      await loadSharing();
      return;
    }

    const siblingOrderMap = new Map(reorderedSiblings.map((s) => [s.id, s.boardOrder]));

    // Optimistic update
    setTasks((prev) =>
      prev.map((item) => {
        if (item.id === taskId) {
          return { ...item, ...patch };
        }
        const newOrder = siblingOrderMap.get(item.id);
        if (typeof newOrder === 'number' && newOrder !== item.boardOrder) {
          return { ...item, boardOrder: newOrder };
        }
        return item;
      })
    );

    if (boardGroupBy === 'status' && targetColumnKey === 'DONE' && activeFocus.focusedTaskId === taskId) {
      await completeTaskWithFocus(taskId);
      sounds.playGoChime();
      await loadData();
    } else if (boardGroupBy === 'status' && targetColumnKey === 'DONE') {
      await saveTask({ ...task, ...patch });
      sounds.playGoChime();
    } else {
      await saveTask({ ...task, ...patch });
    }

    // Persist ONLY siblings whose boardOrder actually changed
    const changedSiblings = reorderedSiblings
      .filter((sib) => sib.id !== taskId)
      .map((sib) => ({ sib, existing: tasks.find((t) => t.id === sib.id) }))
      .filter(
        (entry): entry is { sib: { id: string; boardOrder: number }; existing: LifeTask } =>
          Boolean(entry.existing) && entry.existing!.boardOrder !== entry.sib.boardOrder
      );

    await Promise.all(
      changedSiblings.map(({ sib, existing }) =>
        saveTask({ ...existing, boardOrder: sib.boardOrder })
      )
    );

    if (shouldPromptWaiting) {
      setWaitingPromptTaskId(taskId);
    }

    bumpCalendarRefresh();
  };

  const handleQuickAdd = async (
    titleOrPayload: string | BoardQuickAddPayload,
    legacyGroupKey?: string
  ) => {
    if (isSharedReadOnly) return;
    const title = typeof titleOrPayload === 'string' ? titleOrPayload : titleOrPayload.title;
    const groupKey =
      typeof titleOrPayload === 'string' ? legacyGroupKey ?? 'TODO' : titleOrPayload.columnKey;
    const overridePriority =
      typeof titleOrPayload === 'string' ? undefined : titleOrPayload.priority;
    const overrideDueDate =
      typeof titleOrPayload === 'string' ? undefined : titleOrPayload.dueDate;

    const activeGroupBy = viewMode === 'list' ? listGroupBy : boardGroupBy;
    const now = new Date().toISOString();

    let status: TaskStatus = scope.type === 'waiting' ? 'WAITING' : 'TODO';
    let priority: TaskPriority = overridePriority ?? 'medium';
    const dueDate: string | undefined =
      overrideDueDate ?? (scope.type === 'today' ? getLocalDateString() : undefined);
    const isFavorite: boolean | undefined = scope.type === 'favorites' ? true : undefined;
    let projectId: string | undefined =
      activeSharedBundle?.targetKind === 'project'
        ? activeSharedBundle.targetId
        : activeSharedBundle?.targetKind === 'folder'
        ? activeSharedBundle.projects[0]?.id
        : scope.type === 'project'
        ? scope.projectId
        : undefined;
    let workstreamId: string | undefined =
      activeSharedBundle?.targetKind === 'workstream'
        ? activeSharedBundle.targetId
        : activeSharedBundle?.targetKind === 'folder'
        ? activeSharedBundle.folders[0]?.workstreamId
        : scope.type === 'workstream'
        ? scope.workstreamId
        : scope.type === 'project'
        ? activeProjects.find((p) => p.id === scope.projectId)?.workstreamId
        : undefined;

    if (activeGroupBy === 'status') {
      status = groupKey as TaskStatus;
    } else if (activeGroupBy === 'priority') {
      priority = groupKey as TaskPriority;
    } else if (activeGroupBy === 'workstream') {
      workstreamId = groupKey === '__none__' ? undefined : groupKey;
    } else if (activeGroupBy === 'project') {
      projectId = groupKey === '__none__' ? undefined : groupKey;
      if (projectId) {
        workstreamId = activeProjects.find((p) => p.id === projectId)?.workstreamId;
      }
    }

    const groupTasksList = activeGroups.find((g) => g.key === groupKey)?.tasks ?? [];
    const maxOrder = groupTasksList.reduce(
      (max, t) => Math.max(max, typeof t.boardOrder === 'number' ? t.boardOrder : 0),
      0
    );

    const newTask: LifeTask = {
      id: `task_work_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      spaceId: 'work',
      title,
      priority,
      status,
      dueDate,
      isFavorite,
      isCompleted: status === 'DONE',
      completedAt: status === 'DONE' ? now : undefined,
      projectId,
      workstreamId,
      sourceType: projectId ? 'project' : 'manual',
      boardOrder: maxOrder + 1000,
      createdAt: now,
      updatedAt: now,
    };

    await persistWorkTask(newTask);
    if (!isSharedView && status === 'WAITING') {
      setWaitingPromptTaskId(newTask.id);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (isSharedReadOnly) return;
    if (activeSharedBundle) {
      const target = activeTasks.find((t) => t.id === taskId);
      const paths = (target?.attachments ?? []).map((a) => a.storagePath);
      const ok = await deleteSharedWorkTask(
        activeSharedBundle.grant.invitedByUserId,
        taskId,
        paths
      );
      if (ok) await loadSharing();
      if (selectedTaskId === taskId) setSelectedTaskId(null);
      return;
    }
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    await deleteTask(taskId);
    bumpCalendarRefresh();
    if (selectedTaskId === taskId) setSelectedTaskId(null);
  };

  const handleToggleFocus = async (taskId: string) => {
    if (activeFocus.focusedTaskId === taskId) {
      await pauseActiveFocus();
    } else {
      await startTaskFocus(taskId);
    }
    await loadData();
  };

  const handleSaveWaitingContext = async (taskId: string, context: TaskWaitingContext) => {
    await setTaskWaitingState(taskId, context);
    setWaitingPromptTaskId(null);
    await loadData();
    bumpCalendarRefresh();
  };

  // Subtask handlers
  const handleAddSubtask = async (
    taskId: string,
    title: string,
    meta?: { priority?: TaskPriority; dueDate?: string }
  ) => {
    if (isSharedReadOnly) return;
    const task = activeTasks.find((t) => t.id === taskId);
    if (!task) return;
    await persistWorkTask(addSubtask(task, title, new Date(), meta));
  };

  const handleUpdateSubtask = async (
    taskId: string,
    subtaskId: string,
    patch: Partial<TaskSubtask>
  ) => {
    if (isSharedReadOnly) return;
    const task = activeTasks.find((t) => t.id === taskId);
    if (!task) return;
    await persistWorkTask(updateSubtask(task, subtaskId, patch));
  };

  const handleToggleSubtask = async (taskId: string, subtaskId: string) => {
    if (isSharedReadOnly) return;
    const task = activeTasks.find((t) => t.id === taskId);
    if (!task) return;
    await persistWorkTask(toggleSubtask(task, subtaskId));
  };

  const handleDeleteSubtask = async (taskId: string, subtaskId: string) => {
    if (isSharedReadOnly) return;
    const task = activeTasks.find((t) => t.id === taskId);
    if (!task) return;
    await persistWorkTask(deleteSubtask(task, subtaskId));
  };

  // ============================================================================
  // WORKSTREAM (SPACE) MUTATIONS
  // ============================================================================
  const handleCreateWorkstream = async (preset?: {
    name: string;
    engagementType: WorkstreamEngagementType;
    color: string;
    icon: string;
  }) => {
    if (preset) {
      const created = await createWorkstream(preset);
      await loadData();
      bumpCalendarRefresh();
      handleSelectScope({ type: 'workstream', workstreamId: created.id });
      return;
    }
    setEditingWorkstream(null);
    setWorkstreamModalOpen(true);
  };

  const handleSaveWorkstream = async (data: {
    id?: string;
    name: string;
    description?: string;
    engagementType: WorkstreamEngagementType;
    color: string;
    icon?: string;
    defaultPermission?: WorkDefaultPermission;
    isPrivate?: boolean;
    hourlyRate?: number;
    currency?: string;
    weeklyTargetHours?: number;
  }) => {
    if (data.id) {
      const existing = workstreams.find((w) => w.id === data.id);
      if (existing) {
        await saveWorkstream({ ...existing, ...data });
      }
    } else {
      const created = await createWorkstream(data);
      handleSelectScope({ type: 'workstream', workstreamId: created.id });
    }
    await loadData();
    bumpCalendarRefresh();
  };

  const handleToggleFavoriteWorkstream = async (ws: Workstream) => {
    const updated = { ...ws, isFavorite: !ws.isFavorite };
    setWorkstreams((prev) => prev.map((w) => (w.id === ws.id ? updated : w)));
    await saveWorkstream(updated);
    toast.success(updated.isFavorite ? 'تمت إضافة المساحة للمفضلة' : 'تمت إزالة المساحة من المفضلة');
  };

  const handleRenameWorkstream = async (wsId: string, name: string) => {
    const ws = workstreams.find((w) => w.id === wsId);
    if (!ws || ws.name === name) return;
    const updated = { ...ws, name };
    setWorkstreams((prev) => prev.map((w) => (w.id === wsId ? updated : w)));
    await saveWorkstream(updated);
    toast.success('تم إعادة تسمية المساحة');
  };

  const handleQuickAppearanceWorkstream = async (
    wsId: string,
    patch: { color?: string; icon?: string }
  ) => {
    const ws = workstreams.find((w) => w.id === wsId);
    if (!ws) return;
    const updated = { ...ws, ...patch };
    setWorkstreams((prev) => prev.map((w) => (w.id === wsId ? updated : w)));
    await saveWorkstream(updated);
  };

  const handleDuplicateWorkstream = async (wsId: string) => {
    const cloned = await duplicateWorkstream(wsId);
    if (!cloned) {
      toast.error('تعذر تكرار المساحة');
      return;
    }
    await loadData();
    bumpCalendarRefresh();
    toast.success(`تم تكرار المساحة "${cloned.name}"`);
  };

  const handleToggleArchiveWorkstream = async (wsId: string, archived: boolean) => {
    await archiveWorkstream(wsId, archived);
    if (archived && !showArchived && scope.type === 'workstream' && scope.workstreamId === wsId) {
      handleSelectScope({ type: 'all' });
    }
    await loadData();
    bumpCalendarRefresh();
    toast.success(archived ? 'تمت أرشفة المساحة' : 'تمت استعادة المساحة');
  };

  const handleDeleteWorkstream = async (id: string) => {
    await deleteWorkstream(id);
    if (scope.type === 'workstream' && scope.workstreamId === id) {
      handleSelectScope({ type: 'all' });
    }
    await loadData();
    bumpCalendarRefresh();
    toast.success('تم حذف المساحة');
  };

  // ============================================================================
  // FOLDER MUTATIONS
  // ============================================================================
  const handleSaveFolder = async (data: {
    id?: string;
    workstreamId: string;
    name: string;
    description?: string;
    color: string;
    isPrivate?: boolean;
  }) => {
    if (data.id) {
      const existing = folders.find((f) => f.id === data.id);
      if (existing) {
        await saveWorkFolder({ ...existing, ...data });
      }
    } else {
      const created = await createWorkFolder(data);
      handleSelectScope({ type: 'folder', folderId: created.id });
    }
    await loadData();
    bumpCalendarRefresh();
  };

  const handleToggleFavoriteFolder = async (folder: WorkFolder) => {
    const nextFav = !folder.isFavorite;
    setFolders((prev) => prev.map((f) => (f.id === folder.id ? { ...f, isFavorite: nextFav } : f)));
    await saveWorkFolder({ ...folder, isFavorite: nextFav ? true : undefined });
    toast.success(nextFav ? 'Folder added to favorites' : 'Folder removed from favorites');
  };

  const handleRenameFolder = async (folderId: string, name: string) => {
    const folder = folders.find((f) => f.id === folderId);
    if (!folder || folder.name === name) return;
    setFolders((prev) => prev.map((f) => (f.id === folderId ? { ...f, name } : f)));
    await saveWorkFolder({ ...folder, name });
    toast.success('Folder renamed');
  };

  const handleQuickAppearanceFolder = async (
    folderId: string,
    patch: { color?: string; icon?: string }
  ) => {
    const folder = folders.find((f) => f.id === folderId);
    if (!folder) return;
    setFolders((prev) => prev.map((f) => (f.id === folderId ? { ...f, ...patch } : f)));
    await saveWorkFolder({ ...folder, ...patch });
  };

  const handleMoveFolderToWorkstream = async (folderId: string, workstreamId: string) => {
    const folder = folders.find((f) => f.id === folderId);
    if (!folder) return;
    await saveWorkFolder({ ...folder, workstreamId });
    await loadData();
    bumpCalendarRefresh();
    toast.success('Folder moved');
  };

  const handleDuplicateFolder = async (folderId: string) => {
    const cloned = await duplicateWorkFolder(folderId);
    if (!cloned) {
      toast.error('تعذر تكرار المجلد');
      return;
    }
    await loadData();
    toast.success(`Duplicated "${cloned.name}"`);
  };

  const handleToggleArchiveFolder = async (folderId: string, archived: boolean) => {
    await archiveWorkFolder(folderId, archived);
    if (archived && !showArchived && scope.type === 'folder' && scope.folderId === folderId) {
      handleSelectScope({ type: 'all' });
    }
    await loadData();
    toast.success(archived ? 'Folder archived' : 'Folder restored');
  };

  const handleDeleteFolder = async (folderId: string) => {
    await deleteWorkFolder(folderId);
    if (scope.type === 'folder' && scope.folderId === folderId) {
      handleSelectScope({ type: 'all' });
    }
    await loadData();
    toast.success('Folder deleted');
  };

  // ============================================================================
  // SHARING HANDLERS
  // ============================================================================
  const handleRespondShareGrant = async (grantId: string, accept: boolean) => {
    const ok = await respondToWorkShareGrant(grantId, accept);
    if (ok) {
      toast.success(accept ? 'Invitation accepted' : 'Invitation declined');
      await loadSharing();
    } else {
      toast.error('Could not respond to invitation');
    }
  };

  const handleOpenShareForCurrentScope = () => {
    if (scope.type === 'project') {
      const p = projects.find((item) => item.id === scope.projectId);
      if (p) {
        setShareTarget({
          kind: 'project',
          id: p.id,
          name: p.title,
          color: p.color,
          icon: p.icon,
          workstreamId: p.workstreamId,
          folderId: p.folderId,
        });
      }
    } else if (scope.type === 'folder') {
      const f = folders.find((item) => item.id === scope.folderId);
      if (f) {
        setShareTarget({
          kind: 'folder',
          id: f.id,
          name: f.name,
          color: f.color,
          icon: f.icon,
          workstreamId: f.workstreamId,
          isPrivate: f.isPrivate,
        });
      }
    } else if (scope.type === 'workstream') {
      const w = workstreams.find((item) => item.id === scope.workstreamId);
      if (w) {
        setShareTarget({
          kind: 'workstream',
          id: w.id,
          name: w.name,
          color: w.color,
          icon: w.icon,
          isPrivate: w.isPrivate,
        });
      }
    }
  };

  const handleTogglePrivateTarget = async (target: WorkShareTarget, isPrivate: boolean) => {
    if (target.kind === 'workstream') {
      const ws = workstreams.find((w) => w.id === target.id);
      if (ws) await saveWorkstream({ ...ws, isPrivate: isPrivate ? true : undefined });
    } else if (target.kind === 'folder') {
      const fld = folders.find((f) => f.id === target.id);
      if (fld) await saveWorkFolder({ ...fld, isPrivate: isPrivate ? true : undefined });
    }
    await loadData();
  };

  // ============================================================================
  // PROJECT (LIST) MUTATIONS
  // ============================================================================
  const handleToggleFavoriteProject = async (project: LifeProject) => {
    const nextFav = !project.isFavorite;
    setProjects((prev) => prev.map((p) => (p.id === project.id ? { ...p, isFavorite: nextFav } : p)));
    await updateProject(project.id, { isFavorite: nextFav });
    toast.success(nextFav ? 'تمت إضافة المشروع للمفضلة' : 'تمت إزالة المشروع من المفضلة');
  };

  const handleRenameProject = async (projectId: string, title: string) => {
    const project = projects.find((p) => p.id === projectId);
    if (!project || project.title === title) return;
    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, title } : p)));
    await updateProject(projectId, { title });
    toast.success('تم إعادة تسمية المشروع');
  };

  const handleQuickAppearanceProject = async (
    projectId: string,
    patch: { color?: string; icon?: string }
  ) => {
    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, ...patch } : p)));
    await updateProject(projectId, patch);
  };

  const handleMoveProjectToLocation = async (
    projectId: string,
    workstreamId: string | undefined,
    folderId: string | null
  ) => {
    await updateProject(projectId, { workstreamId, folderId });
    await loadData();
    bumpCalendarRefresh();
    toast.success('تم نقل القائمة');
  };

  const handleDuplicateProject = async (projectId: string, includeTasks: boolean) => {
    let truncatedInfo: { total: number; copied: number } | null = null;
    const cloned = await duplicateProject(projectId, {
      includeTasks,
      onTruncated: (total, copied) => {
        truncatedInfo = { total, copied };
      },
    });
    if (!cloned) {
      toast.error('تعذر تكرار المشروع');
      return;
    }
    await loadData();
    bumpCalendarRefresh();
    if (truncatedInfo !== null) {
      const info: { total: number; copied: number } = truncatedInfo;
      toast.info(
        `تم تكرار المشروع ونسخ أول ${info.copied} من أصل ${info.total} مهمة (بدون المرفقات) لحماية سرعة المزامنة.`
      );
    } else {
      toast.success(includeTasks ? 'تم تكرار المشروع مع مهامه (بدون المرفقات)' : 'تم تكرار المشروع فارغاً');
    }
  };

  const handleToggleArchiveProject = async (projectId: string, archived: boolean) => {
    await archiveProject(projectId, archived);
    if (archived && !showArchived && scope.type === 'project' && scope.projectId === projectId) {
      handleSelectScope({ type: 'all' });
    }
    await loadData();
    bumpCalendarRefresh();
    toast.success(archived ? 'تمت أرشفة القائمة' : 'تمت استعادة القائمة');
  };

  const handleDeleteProject = async (projectId: string) => {
    await deleteProject(projectId);
    if (scope.type === 'project' && scope.projectId === projectId) {
      handleSelectScope({ type: 'all' });
    }
    await loadData();
    bumpCalendarRefresh();
    toast.success('تم حذف المشروع');
  };

  return (
    <div
      dir={workspaceDir}
      className="flex h-[calc(100dvh-64px)] max-md:h-[calc(100dvh-120px)] min-h-[520px] w-full rounded-none sm:rounded-xl border-y sm:border border-[var(--cu-border)] bg-[var(--cu-bg-app)] overflow-hidden shadow-sm"
    >
      {/* Hierarchy Sidebar */}
      <WorkHierarchySidebar
        dir={workspaceDir}
        isOpen={sidebarOpen}
        isMobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onCollapseDesktop={handleToggleSidebar}
        workstreams={workstreams}
        folders={folders}
        projects={projects}
        tasks={tasks}
        hiddenWorkstreamIds={hiddenWorkstreamIds}
        showAllSpaces={showAllSpaces}
        showArchived={showArchived}
        favoritePinPlacement={favoritePinPlacement}
        onToggleHideWorkstream={handleToggleHideWorkstream}
        onToggleShowAllSpaces={handleToggleShowAllSpaces}
        onToggleShowArchived={handleToggleShowArchived}
        onChangeFavoritePlacement={handleChangeFavoritePlacement}
        onApplyTemplate={(tpl) => void handleApplyLocalTemplate(tpl)}
        onFilterByTag={handleFilterByTag}
        sharedBundles={sharingState.sharedBundles}
        incomingPendingGrants={sharingState.incomingPendingGrants}
        participantNames={sharingState.participantNames}
        scope={scope}
        onSelectScope={handleSelectScope}
        onCreateWorkstream={handleCreateWorkstream}
        onEditWorkstream={(ws) => {
          setEditingWorkstream(ws);
          setWorkstreamModalOpen(true);
        }}
        onToggleFavoriteWorkstream={(ws) => void handleToggleFavoriteWorkstream(ws)}
        onRenameWorkstream={(id, name) => void handleRenameWorkstream(id, name)}
        onQuickAppearanceWorkstream={(id, patch) => void handleQuickAppearanceWorkstream(id, patch)}
        onDuplicateWorkstream={(id) => void handleDuplicateWorkstream(id)}
        onToggleArchiveWorkstream={(id, archived) => void handleToggleArchiveWorkstream(id, archived)}
        onDeleteWorkstream={(id) => void handleDeleteWorkstream(id)}
        onCreateFolder={(wsId) => {
          setEditingFolder(null);
          setDefaultFolderWorkstreamId(wsId);
          setFolderModalOpen(true);
        }}
        onEditFolder={(folder) => {
          setEditingFolder(folder);
          setDefaultFolderWorkstreamId(folder.workstreamId);
          setFolderModalOpen(true);
        }}
        onToggleFavoriteFolder={(folder) => void handleToggleFavoriteFolder(folder)}
        onRenameFolder={(id, name) => void handleRenameFolder(id, name)}
        onQuickAppearanceFolder={(id, patch) => void handleQuickAppearanceFolder(id, patch)}
        onMoveFolderToWorkstream={(id, wsId) => void handleMoveFolderToWorkstream(id, wsId)}
        onDuplicateFolder={(id) => void handleDuplicateFolder(id)}
        onToggleArchiveFolder={(id, archived) => void handleToggleArchiveFolder(id, archived)}
        onDeleteFolder={(id) => void handleDeleteFolder(id)}
        onCreateProject={(wsId, fldId) => {
          setEditingProject(null);
          setDefaultProjectWorkstreamId(wsId);
          setDefaultProjectFolderId(fldId ?? null);
          setProjectModalOpen(true);
        }}
        onCreateTaskInContext={(ctx) => {
          setNewTaskOverrideScope(ctx);
          setNewTaskModalOpen(true);
        }}
        onEditProject={(project) => {
          setEditingProject(project);
          setDefaultProjectWorkstreamId(project.workstreamId);
          setDefaultProjectFolderId(project.folderId ?? null);
          setProjectModalOpen(true);
        }}
        onOpenProjectHub={(project) => setHubProjectId(project.id)}
        onToggleFavoriteProject={(p) => void handleToggleFavoriteProject(p)}
        onRenameProject={(id, title) => void handleRenameProject(id, title)}
        onQuickAppearanceProject={(id, patch) => void handleQuickAppearanceProject(id, patch)}
        onMoveProjectToLocation={(id, wsId, fldId) => void handleMoveProjectToLocation(id, wsId, fldId)}
        onDuplicateProject={(id, includeTasks) => void handleDuplicateProject(id, includeTasks)}
        onToggleArchiveProject={(id, archived) => void handleToggleArchiveProject(id, archived)}
        onDeleteProject={(id) => void handleDeleteProject(id)}
        onOpenShare={(target) => setShareTarget(target)}
        onRespondShareGrant={(grantId, accept) => void handleRespondShareGrant(grantId, accept)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <WorkWorkspaceHeader
          dir={workspaceDir}
          onToggleDir={handleToggleWorkspaceDir}
          scope={scope}
          workstreams={workstreams}
          folders={folders}
          projects={projects}
          favoritePinPlacement={favoritePinPlacement}
          onMoveFavoritesToSidebar={() => handleChangeFavoritePlacement('sidebar')}
          sharedBanner={
            activeSharedBundle
              ? {
                  title: activeSharedBundle.title,
                  ownerName: activeSharedBundle.ownerName,
                  readOnly: isSharedReadOnly,
                }
              : null
          }
          onOpenShare={isSharedView ? undefined : handleOpenShareForCurrentScope}
          viewMode={viewMode}
          onChangeViewMode={handleChangeViewMode}
          onSelectScope={handleSelectScope}
          onOpenProjectHub={(project) => setHubProjectId(project.id)}
          onToggleFavoriteWorkstream={(ws) => void handleToggleFavoriteWorkstream(ws)}
          onToggleFavoriteProject={(p) => void handleToggleFavoriteProject(p)}
          filters={filters}
          onChangeFilters={(next) => setFilters((prev) => ({ ...prev, ...next }))}
          listGroupBy={listGroupBy}
          onChangeListGroupBy={setListGroupBy}
          boardGroupBy={boardGroupBy}
          onChangeBoardGroupBy={setBoardGroupBy}
          boardCardFields={boardCardFields}
          onChangeBoardCardFields={handleChangeBoardCardFields}
          boardExpandSubtasks={boardExpandSubtasks}
          onToggleBoardExpandSubtasks={() => setBoardExpandSubtasks((prev) => !prev)}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={handleToggleSidebar}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          onOpenNewTask={() => {
            setNewTaskOverrideScope(null);
            setNewTaskModalOpen(true);
          }}
          scopeTrackedMinutes={scopeTrackedMinutes}
          scopeBillableAmount={scopeBillableAmount}
          scopeCurrency={scopeCurrency}
          focusedTask={focusedTask}
          elapsedSeconds={elapsedSeconds}
          onPauseFocus={() => {
            void pauseActiveFocus().then(loadData);
          }}
          onOpenFocusedTask={() => {
            if (focusedTask) setSelectedTaskId(focusedTask.id);
          }}
          showExecutionQueue={showExecutionQueue}
          onToggleExecutionQueue={handleToggleExecutionQueue}
          executionQueueCount={{
            ready: executionQueueSummary.ready.length,
            blocked: executionQueueSummary.blocked.length,
            hasDeps: executionQueueSummary.hasAnyDependencies,
          }}
        />

        {showExecutionQueue && (viewMode === 'list' || viewMode === 'board') && (
          <ExecutionQueuePanel
            tasks={boardTasks}
            projects={projects}
            title="ترتيب التنفيذ"
            collapsible
            defaultCollapsed={false}
            maxItemsPerTab={6}
            showProjectBadge
            onStartTask={(t) => handlePatchTask(t.id, { status: 'IN_PROGRESS', isCompleted: false })}
            onCompleteTask={(t) =>
              handlePatchTask(t.id, {
                status: 'DONE',
                isCompleted: true,
                completedAt: new Date().toISOString(),
              })
            }
            onOpenTask={(t) => setSelectedTaskId(t.id)}
            className="mx-3 mt-2 shrink-0"
          />
        )}

        {viewMode === 'list' ? (
          <WorkListView
            dir={workspaceDir}
            groups={listGroups}
            groupBy={listGroupBy}
            projects={activeProjects}
            workstreams={activeWorkstreams}
            focusedTaskId={activeFocus.focusedTaskId}
            elapsedSeconds={elapsedSeconds}
            onSelectTask={setSelectedTaskId}
            onPatchTask={handlePatchTask}
            onQuickAdd={(title, groupKey) => handleQuickAdd(title, groupKey)}
            onToggleFocus={handleToggleFocus}
            onAddSubtask={handleAddSubtask}
            onToggleSubtask={handleToggleSubtask}
            onDeleteSubtask={handleDeleteSubtask}
            readOnly={isSharedReadOnly}
          />
        ) : viewMode === 'calendar' ? (
          <div className="flex-1 min-h-0 p-2 overflow-hidden flex">
            <ClickUpCalendar
              mode="space"
              spaceId="work"
              projectId={!isSharedView && scope.type === 'project' ? scope.projectId : undefined}
              workstreamId={
                !isSharedView && scope.type === 'workstream' ? scope.workstreamId : undefined
              }
              unassignedOnly={!isSharedView && scope.type === 'unassigned'}
              refreshKey={calendarRefreshKey}
              readOnly={isSharedReadOnly}
              externalData={sharedExternalData}
              onExternalSaveTask={
                activeSharedBundle && !isSharedReadOnly
                  ? async (task) => {
                      await persistWorkTask(task);
                    }
                  : undefined
              }
              onExternalDeleteTask={
                activeSharedBundle && !isSharedReadOnly
                  ? async (taskId) => {
                      await handleDeleteTask(taskId);
                    }
                  : undefined
              }
              onOpenTask={(task) => setSelectedTaskId(task.id)}
              onTasksChanged={isSharedView ? loadSharing : loadData}
              className="h-full min-h-0 flex-1"
            />
          </div>
        ) : viewMode === 'gantt' ? (
          <div className="flex-1 min-h-0 p-2 overflow-hidden flex">
            <ClickUpGantt
              scopeKey={`work:${scope.type}:${scope.type === 'project' ? scope.projectId : scope.type === 'workstream' ? scope.workstreamId : scope.type === 'folder' ? scope.folderId : isSharedView ? activeSharedBundle?.grant.id ?? 'shared' : 'all'}`}
              spaceId="work"
              projectId={!isSharedView && scope.type === 'project' ? scope.projectId : undefined}
              workstreamId={
                !isSharedView && scope.type === 'workstream' ? scope.workstreamId : undefined
              }
              unassignedOnly={!isSharedView && scope.type === 'unassigned'}
              defaultGroupBy={
                scope.type === 'project'
                  ? 'status'
                  : scope.type === 'workstream'
                  ? 'project'
                  : 'workstream'
              }
              refreshKey={calendarRefreshKey}
              readOnly={isSharedReadOnly}
              externalData={sharedExternalData}
              onExternalSaveTask={
                activeSharedBundle && !isSharedReadOnly
                  ? async (task) => {
                      await persistWorkTask(task);
                    }
                  : undefined
              }
              onExternalDeleteTask={
                activeSharedBundle && !isSharedReadOnly
                  ? async (taskId) => {
                      await handleDeleteTask(taskId);
                    }
                  : undefined
              }
              onOpenTask={(task) => setSelectedTaskId(task.id)}
              onTasksChanged={isSharedView ? loadSharing : loadData}
              className="h-full min-h-0 flex-1"
            />
          </div>
        ) : viewMode === 'dashboard' ? (
          <WorkOverview embedded />
        ) : (
          <WorkKanbanView
            dir={workspaceDir}
            groups={boardGroups}
            allTasks={activeTasks}
            groupBy={boardGroupBy}
            projects={activeProjects}
            workstreams={activeWorkstreams}
            cardFields={boardCardFields}
            defaultExpandSubtasks={boardExpandSubtasks}
            focusedTaskId={activeFocus.focusedTaskId}
            elapsedSeconds={elapsedSeconds}
            onSelectTask={setSelectedTaskId}
            onMoveTask={handleMoveTask}
            onQuickAdd={(payload) => handleQuickAdd(payload)}
            onPatchTask={handlePatchTask}
            onDuplicateTask={handleDuplicateTask}
            onDeleteTask={handleDeleteTask}
            onToggleSubtask={handleToggleSubtask}
            onToggleFocus={handleToggleFocus}
            readOnly={isSharedReadOnly}
            onAddGroup={() => {
              if (boardGroupBy === 'project') {
                setEditingProject(null);
                setDefaultProjectWorkstreamId(
                  scope.type === 'workstream' ? scope.workstreamId : undefined
                );
                setDefaultProjectFolderId(scope.type === 'folder' ? scope.folderId : null);
                setProjectModalOpen(true);
              } else if (boardGroupBy === 'workstream') {
                setEditingWorkstream(null);
                setWorkstreamModalOpen(true);
              }
            }}
            onSwitchGroupBy={(next) => {
              setBoardGroupBy(next);
              if (next === 'project') {
                setEditingProject(null);
                setDefaultProjectWorkstreamId(
                  scope.type === 'workstream' ? scope.workstreamId : undefined
                );
                setDefaultProjectFolderId(scope.type === 'folder' ? scope.folderId : null);
                setProjectModalOpen(true);
              } else if (next === 'workstream') {
                setEditingWorkstream(null);
                setWorkstreamModalOpen(true);
              }
            }}
          />
        )}
      </div>

      {/* Task Detail Side Drawer / Modal / Fullscreen */}
      <TaskDetailDrawer
        dir={workspaceDir}
        task={selectedTask}
        allTasks={activeTasks}
        projects={activeProjects}
        folders={activeFolders}
        workstreams={activeWorkstreams}
        focusedTaskId={activeFocus.focusedTaskId}
        elapsedSeconds={elapsedSeconds}
        orderedTaskIds={orderedTaskIds}
        ownerUserId={
          activeSharedBundle
            ? activeSharedBundle.grant.invitedByUserId
            : sharingState.currentUserId
        }
        collaboratorNames={Object.values(sharingState.participantNames)}
        onSelectTask={setSelectedTaskId}
        readOnly={isSharedReadOnly}
        onOpenShare={isSharedView ? undefined : handleOpenShareForCurrentScope}
        onClose={() => setSelectedTaskId(null)}
        onPatchTask={handlePatchTask}
        onDeleteTask={handleDeleteTask}
        onToggleFocus={handleToggleFocus}
        onAddSubtask={handleAddSubtask}
        onToggleSubtask={handleToggleSubtask}
        onUpdateSubtask={handleUpdateSubtask}
        onDeleteSubtask={handleDeleteSubtask}
      />

      {/* Waiting Context Quick Popover */}
      <WaitingContextPopover
        dir={workspaceDir}
        isOpen={Boolean(waitingPromptTask)}
        task={waitingPromptTask}
        onSave={handleSaveWaitingContext}
        onSkip={() => setWaitingPromptTaskId(null)}
      />

      {/* Workstream Modal */}
      <WorkstreamModal
        dir={workspaceDir}
        isOpen={workstreamModalOpen}
        initialWorkstream={editingWorkstream}
        onClose={() => {
          setWorkstreamModalOpen(false);
          setEditingWorkstream(null);
        }}
        onSave={handleSaveWorkstream}
        onDelete={handleDeleteWorkstream}
      />

      {/* Folder Modal */}
      <WorkFolderModal
        dir={workspaceDir}
        isOpen={folderModalOpen}
        workstreams={workstreams}
        defaultWorkstreamId={defaultFolderWorkstreamId}
        initialFolder={editingFolder}
        onClose={() => {
          setFolderModalOpen(false);
          setEditingFolder(null);
          setDefaultFolderWorkstreamId(undefined);
        }}
        onSave={handleSaveFolder}
        onDelete={handleDeleteFolder}
      />

      {/* Project Modal */}
      <WorkProjectModal
        dir={workspaceDir}
        isOpen={projectModalOpen}
        onClose={() => {
          setProjectModalOpen(false);
          setEditingProject(null);
          setDefaultProjectWorkstreamId(undefined);
          setDefaultProjectFolderId(null);
        }}
        onProjectSaved={() => {
          void loadData();
          bumpCalendarRefresh();
        }}
        initialProject={editingProject}
        workstreams={workstreams}
        folders={folders}
        defaultWorkstreamId={defaultProjectWorkstreamId}
        defaultFolderId={defaultProjectFolderId}
      />

      {/* Sharing & Permissions Modal */}
      <WorkShareModal
        dir={workspaceDir}
        isOpen={Boolean(shareTarget)}
        target={shareTarget}
        currentUserId={sharingState.currentUserId}
        outgoingGrants={sharingState.outgoingGrants}
        participantNames={sharingState.participantNames}
        onClose={() => setShareTarget(null)}
        onChanged={() => void loadSharing()}
        onTogglePrivate={handleTogglePrivateTarget}
      />

      {/* Project Hub Modal */}
      <ProjectHubModal
        dir={workspaceDir}
        isOpen={Boolean(hubProject)}
        project={hubProject}
        onClose={() => setHubProjectId(null)}
        onEditProject={(project) => {
          setEditingProject(project);
          setDefaultProjectWorkstreamId(project.workstreamId);
          setDefaultProjectFolderId(project.folderId ?? null);
          setProjectModalOpen(true);
        }}
        onProjectUpdated={() => {
          void loadData();
          bumpCalendarRefresh();
        }}
        onStartFocusTask={(taskId) => {
          void handleToggleFocus(taskId);
        }}
      />

      {/* New Task Modal */}
      <WorkTaskModal
        dir={workspaceDir}
        isOpen={newTaskModalOpen}
        onClose={() => {
          setNewTaskModalOpen(false);
          setNewTaskOverrideScope(null);
        }}
        onTaskSaved={() => {
          void loadData();
          bumpCalendarRefresh();
        }}
        workProjects={projects}
        workstreams={workstreams}
        availableTags={availableWorkspaceTags}
        defaultWorkstreamId={defaultTaskWorkstreamId}
        defaultProjectId={defaultTaskProjectId}
        defaultStatus={scope.type === 'waiting' ? 'WAITING' : 'TODO'}
        defaultDueDate={scope.type === 'today' ? getLocalDateString() : undefined}
        defaultIsFavorite={scope.type === 'favorites' ? true : undefined}
      />
    </div>
  );
};
