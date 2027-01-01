import React, { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { appFeedback } from '../../../shared/ui/appFeedback';
import {
  Calendar,
  ChevronUp,
  Filter,
  GanttChartSquare,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  Table2,
  X,
} from 'lucide-react';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useBackClose } from '../../../hooks/useBackClose';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { useVisualViewport } from '../../../hooks/useVisualViewport';
import type {
  DayPlan,
  LifeProject,
  LifeTask,
  TaskAttachment,
  TaskPriority,
  TaskStatus,
  TaskSubtask,
  TaskWaitingContext,
  WorkDefaultPermission,
  WorkFolder,
  Workstream,
  WorkstreamEngagementType,
} from '../../../types';
import {
  computeFileContentHash,
  isImageMimeType,
  uploadTaskAttachment,
} from '../../../db/taskAttachmentStorage';
import { useAuth } from '../../../context/AuthContext';
import { deleteTask, deleteTasksBatch, getTasksBySpace, saveTask, saveTasksBatch } from '../../../db/taskQueries';
import {
  addItemToDayPlan,
  addItemsToDayPlan,
  buildRoutineOccurrenceRefKey,
  buildTaskRefKey,
  getDayPlan,
  getPreviousDayPlan,
  removeItemFromDayPlan,
  removeItemsFromDayPlan,
  reorderDayPlanSubset,
  toggleItemEssentialInDayPlan,
} from '../../../db/dayPlanQueries';
import { workspaceStorage } from '../../../db/workspaceScope';
import {
  buildDailyPlanSnapshot,
  computeWorkdayCapacityMinutes,
  type WorkDailySharedBundleInput,
  type WorkdayCapacityResult,
} from './workDailyPlanEngine';
const WorkDailyPlanView = lazy(() =>
  import('./WorkDailyPlanView').then((m) => ({ default: m.WorkDailyPlanView }))
);
import { syncAllWithCloud, syncOwnerRealtimeWorkEvent } from '../../../db/syncEngine';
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
  loadProjectOrderIds,
  loadSharedSpaceContextMap,
  loadShowAllSpaces,
  loadShowArchived,
  loadSidebarOpen,
  saveFavoritePinPlacement,
  saveHiddenWorkstreamIds,
  saveProjectOrderIds,
  saveSharedSpaceContextMap,
  saveShowAllSpaces,
  saveShowArchived,
  saveSidebarOpen,
  type FavoritePinPlacement,
  type SharedSpaceContext,
  type SharedSpaceContextMap,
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
  setTaskWaitingState,
  startTaskFocus,
  type ActiveFocusState,
} from '../focus/focusEngine';
import { useWorkTimerGuard } from './useWorkTimerGuard';
const WorkTimerGuardModal = lazy(() =>
  import('./WorkTimerGuardModal').then((m) => ({ default: m.WorkTimerGuardModal }))
);
import { sounds } from '../../../utils/audio';
const WorkDashboardView = lazy(() => import('./WorkDashboardView').then((m) => ({ default: m.WorkDashboardView })));
const ProjectHubModal = lazy(() =>
  import('../projects/ProjectHubModal').then((m) => ({ default: m.ProjectHubModal }))
);
const WorkProjectModal = lazy(() =>
  import('../projects/WorkProjectModal').then((m) => ({ default: m.WorkProjectModal }))
);
const WorkTaskModal = lazy(() =>
  import('../tasks/WorkTaskModal').then((m) => ({ default: m.WorkTaskModal }))
);
import type { QuickCaptureSubmitPayload } from './WorkQuickCaptureModal';
const WorkQuickCaptureModal = lazy(() =>
  import('./WorkQuickCaptureModal').then((m) => ({ default: m.WorkQuickCaptureModal }))
);
import { WorkHierarchySidebar } from './WorkHierarchySidebar';
import { ClickUpBoardIcon, WorkWorkspaceHeader } from './WorkWorkspaceHeader';
import { WorkAtmosphereLayer } from '../design/WorkAtmosphereLayer';
import {
  loadWorkAtmosphere,
  loadWorkTheme,
  saveWorkAtmosphere,
  saveWorkTheme,
  type WorkAtmosphereId,
  type WorkThemeId,
} from '../design/workThemes';
const WorkListView = lazy(() =>
  import('./WorkListView').then((m) => ({ default: m.WorkListView }))
);
const WorkTableView = lazy(() => import('./WorkTableView').then((m) => ({ default: m.WorkTableView })));
import type { WorkBatchTaskUpdate } from './workTableFillHandle';
import type { BoardQuickAddPayload } from './WorkKanbanView';
const WorkKanbanView = lazy(() => import('./WorkKanbanView').then((m) => ({ default: m.WorkKanbanView })));
const WorkStatusesModal = lazy(() => import('./WorkStatusesEditor').then((m) => ({ default: m.WorkStatusesModal })));
const WorkRichTextView = lazy(() => import('./WorkRichTextView').then((m) => ({ default: m.WorkRichTextView })));
const WorkTaskContextMenu = lazy(() =>
  import('./WorkTaskContextMenu').then((m) => ({ default: m.WorkTaskContextMenu }))
);
import {
  DEFAULT_WORKSPACE_STATUSES,
  WORKSPACE_STATUS_NODE_KEY,
  appendCustomStatusToNode,
  clearTaskCustomStatus,
  cloneStatuses,
  loadStatusConfigStore,
  makeNodeKey,
  resolveStatusesForNode,
  resolveStatusesForScope,
  resolveStatusesForTask,
  saveNodeStatusConfig,
  setTaskCustomStatus,
  type WorkCustomStatus,
  type WorkStatusConfigStore,
} from './workStatusConfig';
import type { WorkAssigneeOption } from './WorkAssigneePopover';
import type { QuickAddSubmitPayload } from './WorkTaskCellControls';
import {
  loadBoardCardFields,
  loadPinnedDescriptionProjectIds,
  loadShowExecutionQueue,
  loadViewMode,
  loadWorkViewConfig,
  loadWorkspaceDir,
  loadWorkspaceScope,
  resetWorkViewConfig,
  saveBoardCardFields,
  savePinnedDescriptionProjectIds,
  saveShowExecutionQueue,
  saveViewMode,
  saveWorkViewConfig,
  saveWorkspaceDir,
  saveWorkspaceScope,
  type WorkViewConfig,
} from './workViewPrefs';
const ClickUpCalendar = lazy(() => import('../../../components/calendar/ClickUpCalendar').then((m) => ({ default: m.ClickUpCalendar })));
const ClickUpGantt = lazy(() => import('../../../components/gantt/ClickUpGantt').then((m) => ({ default: m.ClickUpGantt })));
const ExecutionQueuePanel = lazy(() =>
  import('../../../components/tasks/ExecutionQueuePanel').then((m) => ({
    default: m.ExecutionQueuePanel,
  }))
);
import { computeExecutionQueue } from '../../../shared/tasks/executionQueue';
const TaskDetailDrawer = lazy(() => import('./TaskDetailDrawer').then((m) => ({ default: m.TaskDetailDrawer })));
import { useWorkExitGuard } from './useWorkExitGuard';
const WaitingContextPopover = lazy(() =>
  import('./WaitingContextPopover').then((m) => ({ default: m.WaitingContextPopover }))
);
const WorkFolderModal = lazy(() =>
  import('./WorkFolderModal').then((m) => ({ default: m.WorkFolderModal }))
);
const WorkstreamModal = lazy(() =>
  import('./WorkstreamModal').then((m) => ({ default: m.WorkstreamModal }))
);
const WorkShareModal = lazy(() => import('../sharing/WorkShareModal').then((m) => ({ default: m.WorkShareModal })));
import {
  applyRealtimeEventToSharedBundles,
  batchDeleteSharedWorkTasks,
  batchUpdateSharedWorkTasks,
  batchUpsertSharedWorkTasks,
  deleteSharedWorkTask,
  describeWorkShareScope,
  fetchWorkSharingState,
  findMatchingSharedScope,
  respondToWorkShareGrant,
  saveSharedWorkTask,
  subscribeWorkSharingRealtime,
  WORK_SHARING_LIMITS,
  type SaveSharedWorkTaskOptions,
  type SharedWorkBundle,
  type WorkRealtimeEvent,
  type WorkSharingState,
  type WorkShareTarget,
} from '../sharing/workSharingService';
import {
  buildTransferDestinations,
  executeWorkContainerTransfer,
  type WorkTransferRequest,
} from '../sharing/workTransferService';
const WorkTransferModal = lazy(() =>
  import('./WorkTransferModal').then((m) => ({ default: m.WorkTransferModal }))
);
const WorkBulkActionBar = lazy(() =>
  import('./WorkBulkActionBar').then((m) => ({ default: m.WorkBulkActionBar }))
);
import {
  createWorkPresenceChannel,
  type WorkPresenceHandle,
  type WorkPresenceMember,
  type WorkPresenceScopeKind,
} from '../sharing/workPresenceService';
import { isSupabaseConfigured } from '../../../lib/supabase';
import { getAttachmentSignedUrl } from '../../../db/taskAttachmentStorage';
import { downloadAllTaskAttachments, downloadAttachmentsAsZip } from './workAttachmentDownload';
import { formatTasksBulkForAiPrompt } from './workAiPrompt';
const SyncConflictResolverModal = lazy(() =>
  import('../../../components/sync/SyncConflictResolverModal').then((m) => ({
    default: m.SyncConflictResolverModal,
  }))
);
import {
  addExternalAssignee,
  buildTaskAssigneePatch,
  isSyntheticUserIdLabel,
  loadExternalAssignees,
  makeAssigneeInitials,
  removeExternalAssignee,
  resolveTaskAssignees,
} from './workAssignees';
const WorkFloatingWindow = lazy(() =>
  import('./WorkFloatingWindow').then((m) => ({ default: m.WorkFloatingWindow }))
);
const WorkWindowDock = lazy(() =>
  import('./WorkWindowDock').then((m) => ({ default: m.WorkWindowDock }))
);
const WorkShortcutsModal = lazy(() =>
  import('./WorkShortcutsModal').then((m) => ({ default: m.WorkShortcutsModal }))
);
const WorkCustomFieldModal = lazy(() =>
  import('./WorkCustomFieldModal').then((m) => ({ default: m.WorkCustomFieldModal }))
);
import {
  CUSTOM_FIELD_PRESETS,
  collectScopedCustomFields,
  mergePresetCustomFields,
  removeProjectCustomField,
  upsertProjectCustomField,
  type ScopedCustomFieldDef,
  type WorkCustomFieldPresetId,
} from './workCustomFields';
import { matchWorkShortcut, type WorkShortcutAction } from './workShortcuts';
import type { WorkCustomFieldDef, WorkCustomFieldValue } from '../../../types';
import type { WorkSnapDirection } from './workWindowMath';
import {
  isEditableElement,
  popUndoEntry,
  pushUndoEntry,
  type WorkUndoEntry,
} from './workUndoStack';
import {
  addSubtask,
  buildProjectMap,
  computeKanbanDropPatch,
  deleteSubtask,
  filterWorkTasks,
  getActiveFilterCount,
  getAllowedBoardGroupBy,
  getAllowedListGroupBy,
  groupTasks,
  isSharedScope,
  resolveValidWorkScope,
  toggleSubtask,
  updateSubtask,
  type WorkBoardCardFields,
  type WorkBoardGroupBy,
  type WorkFilterState,
  type WorkScope,
  type WorkTaskGroup,
  type WorkViewMode,
} from './workWorkspaceEngine';

const EMPTY_TASK_GROUPS: WorkTaskGroup[] = [];

const DEFAULT_FILTERS: WorkFilterState = {
  searchQuery: '',
  priority: 'all',
  showCompleted: true,
  statuses: [],
  priorities: [],
  tags: [],
  dueFilter: 'all',
  assigneeIds: [],
  meMode: false,
  showClosedSubtasks: false,
  showArchived: false,
  rules: [],
  rulesMatch: 'and',
};

interface WorkClickUpWorkspaceProps {
  initialViewMode?: WorkViewMode;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
}

export const WorkClickUpWorkspace: React.FC<WorkClickUpWorkspaceProps> = ({
  initialViewMode,
  theme,
  onToggleTheme,
}) => {
  const isMobile = useIsMobile();
  const { user: authUser, triggerSync } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [workTheme, setWorkTheme] = useState<WorkThemeId>(() => loadWorkTheme());
  const [workAtmosphere, setWorkAtmosphere] = useState<WorkAtmosphereId>(() =>
    loadWorkAtmosphere()
  );
  const [mobileMoreViewsOpen, setMobileMoreViewsOpen] = useState(false);
  const [mobileNavHidden, setMobileNavHidden] = useState(false);
  const [floatingSearchOpen, setFloatingSearchOpen] = useState(false);
  const [calendarMeta, setCalendarMeta] = useState({
    filterCount: 0,
    backlogCount: 0,
    searchQuery: '',
  });
  const floatingSearchInputRef = useRef<HTMLInputElement | null>(null);
  const lastScrollTopRef = useRef(0);
  const lastScrollTargetRef = useRef<EventTarget | null>(null);
  const lastNavToggleAtRef = useRef(0);
  const { keyboardInset, isKeyboardOpen } = useVisualViewport(isMobile);
  useBackClose(floatingSearchOpen, () => setFloatingSearchOpen(false), isMobile);

  useEffect(() => {
    const onCalendarState = (evt: Event) => {
      const detail = (evt as CustomEvent<{
        filterCount?: number;
        backlogCount?: number;
        searchQuery?: string;
      }>).detail;
      if (!detail) return;
      setCalendarMeta({
        filterCount: Number(detail.filterCount ?? 0),
        backlogCount: Number(detail.backlogCount ?? 0),
        searchQuery: typeof detail.searchQuery === 'string' ? detail.searchQuery : '',
      });
    };
    window.addEventListener('work:calendar-state', onCalendarState);
    return () => window.removeEventListener('work:calendar-state', onCalendarState);
  }, []);

  useEffect(() => {
    if (!floatingSearchOpen) return;
    const raf = requestAnimationFrame(() =>
      floatingSearchInputRef.current?.focus({ preventScroll: true })
    );
    return () => cancelAnimationFrame(raf);
  }, [floatingSearchOpen]);

  useEffect(() => {
    document.documentElement.dataset.workTheme = workTheme;
    return () => {
      delete document.documentElement.dataset.workTheme;
    };
  }, [workTheme]);

  useEffect(() => {
    document.documentElement.dataset.workAtmosphere = workAtmosphere;
    return () => {
      delete document.documentElement.dataset.workAtmosphere;
    };
  }, [workAtmosphere]);

  const handleChangeWorkTheme = useCallback((next: WorkThemeId) => {
    setWorkTheme(next);
    saveWorkTheme(next);
  }, []);

  const handleChangeWorkAtmosphere = useCallback((next: WorkAtmosphereId) => {
    setWorkAtmosphere(next);
    saveWorkAtmosphere(next);
  }, []);
  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const tasksRef = useRef<LifeTask[]>(tasks);
  tasksRef.current = tasks;
  const [projects, setProjects] = useState<LifeProject[]>([]);
  const [folders, setFolders] = useState<WorkFolder[]>([]);
  const [workstreams, setWorkstreams] = useState<Workstream[]>([]);
  const [sharingState, setSharingState] = useState<WorkSharingState>({
    currentUserId: null,
    outgoingGrants: [],
    incomingPendingGrants: [],
    sharedBundles: [],
    participantNames: {},
    participantAvatars: {},
  });
  const [onlinePeers, setOnlinePeers] = useState<WorkPresenceMember[]>([]);
  const presenceHandleRef = useRef<WorkPresenceHandle | null>(null);
  const [externalAssignees, setExternalAssignees] = useState(() => loadExternalAssignees());
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(() => new Set());
  const [undoStack, setUndoStack] = useState<WorkUndoEntry[]>([]);
  const undoStackRef = useRef<WorkUndoEntry[]>(undoStack);
  useEffect(() => {
    undoStackRef.current = undoStack;
  }, [undoStack]);
  const pushUndo = useCallback((entry: WorkUndoEntry) => {
    setUndoStack((prev) => pushUndoEntry(prev, entry));
  }, []);
  const [hasLoadedData, setHasLoadedData] = useState(false);
  const [hasLoadedSharing, setHasLoadedSharing] = useState(false);
  const [pendingDeepLink, setPendingDeepLink] = useState<{
    kind: 'workspace' | 'workstream' | 'folder' | 'project';
    id: string;
    taskId?: string;
    standalone?: boolean;
  } | null>(null);
  const [activeFocus, setActiveFocus] = useState<ActiveFocusState>(getPersistedActiveFocusState());
  const activeFocusStartedAt = activeFocus.activeSession?.startedAt ?? null;

  // Daily Focus / LineUp state (backed by cloud-synced db.dayPlans)
  const [todayStr, setTodayStr] = useState<string>(() => getLocalDateString());
  const [todayDayPlan, setTodayDayPlan] = useState<DayPlan | undefined>(undefined);
  const [previousDayPlan, setPreviousDayPlan] = useState<DayPlan | undefined>(undefined);
  const [workdayCapacity, setWorkdayCapacity] = useState<WorkdayCapacityResult>({
    availableMinutes: 360,
    endTime: '17:00',
  });
  const [dismissedRolloverIds, setDismissedRolloverIds] = useState<Set<string>>(() => {
    try {
      const raw = workspaceStorage.getItem(`work_daily_rollover_dismissed_${getLocalDateString()}`);
      if (!raw) return new Set();
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed)
        ? new Set(parsed.filter((id): id is string => typeof id === 'string'))
        : new Set();
    } catch {
      return new Set();
    }
  });

  const [scope, setScope] = useState<WorkScope>(() => loadWorkspaceScope());
  const [viewMode, setViewMode] = useState<WorkViewMode>(() => initialViewMode ?? loadViewMode());
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => loadSidebarOpen());
  const [hiddenWorkstreamIds, setHiddenWorkstreamIds] = useState<Set<string>>(() =>
    loadHiddenWorkstreamIds()
  );
  const [showAllSpaces, setShowAllSpaces] = useState<boolean>(() => loadShowAllSpaces());
  const [showArchived, setShowArchived] = useState<boolean>(() => loadShowArchived());
  const [favoritePinPlacement, setFavoritePinPlacement] = useState<FavoritePinPlacement>(() =>
    loadFavoritePinPlacement()
  );
  const [sharedSpaceContextMap, setSharedSpaceContextMap] = useState<SharedSpaceContextMap>(() =>
    loadSharedSpaceContextMap()
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showExecutionQueue, setShowExecutionQueue] = useState<boolean>(() =>
    loadShowExecutionQueue()
  );
  const [listViewConfig, setListViewConfig] = useState<WorkViewConfig>(() =>
    loadWorkViewConfig('list')
  );
  const [tableViewConfig, setTableViewConfig] = useState<WorkViewConfig>(() =>
    loadWorkViewConfig('table')
  );
  const [unsavedViews, setUnsavedViews] = useState<{ list: boolean; table: boolean }>({
    list: false,
    table: false,
  });
  const [pinnedDescProjectIds, setPinnedDescProjectIds] = useState<Set<string>>(() =>
    loadPinnedDescriptionProjectIds()
  );
  const [statusStore, setStatusStore] = useState<WorkStatusConfigStore>(() => loadStatusConfigStore());
  const [statusesTarget, setStatusesTarget] = useState<{
    kind: 'workstream' | 'folder' | 'project';
    id: string;
    name: string;
  } | null>(null);
  const [recentlyUpdatedTaskId, setRecentlyUpdatedTaskId] = useState<string | null>(null);

  const flashTaskUpdated = useCallback((taskId: string) => {
    setRecentlyUpdatedTaskId(taskId);
    window.setTimeout(() => {
      setRecentlyUpdatedTaskId((curr) => (curr === taskId ? null : curr));
    }, 900);
  }, []);

  const refreshStatusStore = useCallback(() => {
    setStatusStore(loadStatusConfigStore());
  }, []);
  const [filters, setFilters] = useState<WorkFilterState>(() => {
    const initialListCfg = loadWorkViewConfig('list');
    const initialTableCfg = loadWorkViewConfig('table');
    const initialView = initialViewMode ?? loadViewMode();
    const shouldMe =
      (initialView === 'table' ? initialTableCfg.defaultToMeMode : initialListCfg.defaultToMeMode);
    return {
      ...DEFAULT_FILTERS,
      meMode: shouldMe,
    };
  });
  const [boardGroupBy, setBoardGroupBy] = useState<WorkBoardGroupBy>('status');
  const [boardCardFields, setBoardCardFields] = useState<WorkBoardCardFields>(() =>
    loadBoardCardFields()
  );
  const [boardExpandSubtasks, setBoardExpandSubtasks] = useState(false);
  const [workspaceDir, setWorkspaceDir] = useState<'ltr' | 'rtl'>(() => loadWorkspaceDir());

  const handleToggleWorkspaceDir = useCallback(() => {
    setWorkspaceDir((prev) => {
      const next = prev === 'ltr' ? 'rtl' : 'ltr';
      saveWorkspaceDir(next);
      return next;
    });
  }, []);

  // Overlays & Modals (Desktop supports lightweight multi-task floating windows; mobile keeps single drawer)
  const [singleTaskId, setSingleTaskId] = useState<string | null>(null);
  const [openTaskWindows, setOpenTaskWindows] = useState<
    Array<{ taskId: string; minimized: boolean; zIndex: number; cascadeIndex: number }>
  >([]);
  const [shortcutsHelpOpen, setShortcutsHelpOpen] = useState(false);
  const [customFieldModalOpen, setCustomFieldModalOpen] = useState(false);
  const [editingCustomField, setEditingCustomField] = useState<ScopedCustomFieldDef | null>(null);
  const [transferRequest, setTransferRequest] = useState<WorkTransferRequest | null>(null);
  const windowSnapHandlersRef = useRef(new Map<string, (dir: WorkSnapDirection) => void>());
  const registerWindowSnapHandler = useCallback(
    (id: string, handler: ((dir: WorkSnapDirection) => void) | null) => {
      if (handler) windowSnapHandlersRef.current.set(id, handler);
      else windowSnapHandlersRef.current.delete(id);
    },
    []
  );
  const [standaloneTaskMode, setStandaloneTaskMode] = useState(false);

  const normalizeWindowStack = useCallback(
    (
      list: Array<{ taskId: string; minimized: boolean; zIndex: number; cascadeIndex: number }>,
      topId?: string
    ) => {
      const sorted = [...list].sort((a, b) => a.zIndex - b.zIndex);
      if (topId) {
        const idx = sorted.findIndex((w) => w.taskId === topId);
        if (idx >= 0) {
          const [item] = sorted.splice(idx, 1);
          sorted.push(item);
        }
      }
      return sorted.map((w, i) => ({
        ...w,
        zIndex: Math.min(98, 60 + i),
      }));
    },
    []
  );

  const desktopActiveWindow = useMemo(() => {
    const visible = openTaskWindows.filter((w) => !w.minimized);
    if (visible.length === 0) return null;
    return visible.reduce((top, cur) => (cur.zIndex >= top.zIndex ? cur : top));
  }, [openTaskWindows]);
  const desktopActiveWindowRef = useRef(desktopActiveWindow);
  desktopActiveWindowRef.current = desktopActiveWindow;

  const selectedTaskId =
    isMobile || standaloneTaskMode ? singleTaskId : desktopActiveWindow?.taskId ?? null;

  const focusTaskWindow = useCallback(
    (taskId: string) => {
      setOpenTaskWindows((prev) => {
        const existing = prev.find((w) => w.taskId === taskId);
        if (!existing) {
          const usedSlots = new Set(prev.filter((w) => !w.minimized).map((w) => w.cascadeIndex % 6));
          let cascadeIndex = 0;
          for (let i = 0; i < 6; i += 1) {
            if (!usedSlots.has(i)) {
              cascadeIndex = i;
              break;
            }
          }
          const capped = prev.length >= 8 ? prev.slice(prev.length - 7) : prev;
          return normalizeWindowStack(
            [...capped, { taskId, minimized: false, zIndex: 99, cascadeIndex }],
            taskId
          );
        }
        if (
          !existing.minimized &&
          existing.zIndex === Math.max(...prev.map((w) => w.zIndex))
        ) {
          return prev;
        }
        return normalizeWindowStack(
          prev.map((w) => (w.taskId === taskId ? { ...w, minimized: false } : w)),
          taskId
        );
      });
    },
    [normalizeWindowStack]
  );

  const closeTaskWindow = useCallback(
    (taskId: string) => {
      setSingleTaskId((prev) => (prev === taskId ? null : prev));
      setOpenTaskWindows((prev) =>
        normalizeWindowStack(prev.filter((w) => w.taskId !== taskId))
      );
    },
    [normalizeWindowStack]
  );

  const minimizeTaskWindow = useCallback((taskId: string) => {
    setOpenTaskWindows((prev) =>
      prev.map((w) => (w.taskId === taskId ? { ...w, minimized: true } : w))
    );
  }, []);

  const closeAllTaskWindows = useCallback(() => {
    setSingleTaskId(null);
    setOpenTaskWindows([]);
  }, []);

  const cycleTaskWindow = useCallback(
    (direction: 1 | -1) => {
      setOpenTaskWindows((prev) => {
        if (prev.length <= 1) return prev;
        const visible = prev.filter((w) => !w.minimized);
        const top =
          visible.length > 0
            ? visible.reduce((a, b) => (b.zIndex >= a.zIndex ? b : a))
            : null;
        const currentIdx = top ? prev.findIndex((w) => w.taskId === top.taskId) : -1;
        const nextIdx =
          currentIdx === -1 ? 0 : (currentIdx + direction + prev.length) % prev.length;
        const target = prev[nextIdx];
        if (!target) return prev;
        return normalizeWindowStack(
          prev.map((w) => (w.taskId === target.taskId ? { ...w, minimized: false } : w)),
          target.taskId
        );
      });
    },
    [normalizeWindowStack]
  );

  const setSelectedTaskId = useCallback(
    (nextId: string | null) => {
      if (isMobile || standaloneTaskMode) {
        setSingleTaskId(nextId);
        return;
      }
      if (!nextId) {
        const activeWin = desktopActiveWindowRef.current;
        if (activeWin) closeTaskWindow(activeWin.taskId);
        return;
      }
      focusTaskWindow(nextId);
    },
    [isMobile, standaloneTaskMode, closeTaskWindow, focusTaskWindow]
  );
  const { allowExit } = useWorkExitGuard(
    !standaloneTaskMode,
    workspaceDir === 'rtl'
      ? 'استخدم زر "كل المساحات" للخروج من مساحة العمل'
      : 'Use the "All Spaces" button to leave Work'
  );
  const handleNavigateAway = useCallback(
    (path: string) => {
      allowExit();
      navigate(path);
    },
    [allowExit, navigate]
  );
  const [taskMenuState, setTaskMenuState] = useState<{
    taskId: string;
    position: { x: number; y: number };
  } | null>(null);
  const [renamingTaskId, setRenamingTaskId] = useState<string | null>(null);
  const [deleteConfirmTask, setDeleteConfirmTask] = useState<LifeTask | null>(null);
  const [waitingPromptTaskId, setWaitingPromptTaskId] = useState<string | null>(null);
  const [newTaskModalOpen, setNewTaskModalOpen] = useState(false);
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [newTaskOverrideScope, setNewTaskOverrideScope] = useState<{
    workstreamId?: string;
    projectId?: string;
  } | null>(null);
  const [calendarRefreshKey, setCalendarRefreshKey] = useState(0);
  const viewModeRef = useRef<WorkViewMode>(viewMode);
  viewModeRef.current = viewMode;

  const bumpCalendarRefresh = useCallback(() => {
    if (viewModeRef.current !== 'calendar' && viewModeRef.current !== 'gantt') return;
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
  const [conflictModalOpen, setConflictModalOpen] = useState(false);

  const handleSelectScope = useCallback((nextScope: WorkScope) => {
    setScope(nextScope);
    saveWorkspaceScope(nextScope);
    setMobileNavHidden(false);
    setFloatingSearchOpen(false);
    lastScrollTopRef.current = 0;
    lastScrollTargetRef.current = null;
  }, []);

  // Consume deep-link query params (?workspace=work, ?project=..., ?folder=..., ?workstream=..., ?scope=..., ?task=..., ?standalone=1)
  useEffect(() => {
    const workspaceParam = searchParams.get('workspace');
    const projectParam = searchParams.get('project');
    const folderParam = searchParams.get('folder');
    const workstreamParam = searchParams.get('workstream');
    const scopeParam = searchParams.get('scope');
    const taskParam = searchParams.get('task');
    const standaloneParam = searchParams.get('standalone');
    if (!workspaceParam && !projectParam && !folderParam && !workstreamParam && !scopeParam && !taskParam) return;

    if (workspaceParam === 'work') {
      setPendingDeepLink({
        kind: 'workspace',
        id: 'work',
        taskId: taskParam ?? undefined,
        standalone: standaloneParam === '1',
      });
    } else if (projectParam) {
      setPendingDeepLink({
        kind: 'project',
        id: projectParam,
        taskId: taskParam ?? undefined,
        standalone: standaloneParam === '1',
      });
      handleSelectScope({ type: 'project', projectId: projectParam });
    } else if (folderParam) {
      setPendingDeepLink({
        kind: 'folder',
        id: folderParam,
        taskId: taskParam ?? undefined,
        standalone: standaloneParam === '1',
      });
      handleSelectScope({ type: 'folder', folderId: folderParam });
    } else if (workstreamParam) {
      setPendingDeepLink({
        kind: 'workstream',
        id: workstreamParam,
        taskId: taskParam ?? undefined,
        standalone: standaloneParam === '1',
      });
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

    if (taskParam) {
      setSelectedTaskId(taskParam);
      if (standaloneParam === '1') {
        setStandaloneTaskMode(true);
        return;
      }
    }

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('workspace');
    nextParams.delete('project');
    nextParams.delete('folder');
    nextParams.delete('workstream');
    nextParams.delete('scope');
    nextParams.delete('task');
    nextParams.delete('standalone');
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams, handleSelectScope, setSelectedTaskId]);

  // Resolve deep-links against local Dexie first, then sharedBundles (never fall back to All Tasks for shared links)
  useEffect(() => {
    if (!pendingDeepLink || !hasLoadedData) return;

    const existsLocally =
      pendingDeepLink.kind === 'workspace'
        ? false
        : pendingDeepLink.kind === 'project'
        ? projects.some((p) => p.id === pendingDeepLink.id)
        : pendingDeepLink.kind === 'folder'
        ? folders.some((f) => f.id === pendingDeepLink.id)
        : workstreams.some((w) => w.id === pendingDeepLink.id);

    if (existsLocally) {
      if (pendingDeepLink.kind === 'project') {
        handleSelectScope({ type: 'project', projectId: pendingDeepLink.id });
      } else if (pendingDeepLink.kind === 'folder') {
        handleSelectScope({ type: 'folder', folderId: pendingDeepLink.id });
      } else if (pendingDeepLink.kind === 'workstream') {
        handleSelectScope({ type: 'workstream', workstreamId: pendingDeepLink.id });
      }
      setPendingDeepLink(null);
      return;
    }

    if (!hasLoadedSharing) return;

    const sharedMatch = findMatchingSharedScope(sharingState.sharedBundles, {
      kind: pendingDeepLink.kind,
      id: pendingDeepLink.id,
    });
    if (sharedMatch) {
      handleSelectScope(sharedMatch);
      if (pendingDeepLink.taskId) {
        setSelectedTaskId(pendingDeepLink.taskId);
        if (pendingDeepLink.standalone) setStandaloneTaskMode(true);
      }
    }
    setPendingDeepLink(null);
  }, [
    pendingDeepLink,
    hasLoadedData,
    hasLoadedSharing,
    workstreams,
    folders,
    projects,
    sharingState.sharedBundles,
    handleSelectScope,
    setSelectedTaskId,
  ]);

  // Validate persisted scope once data has loaded from IndexedDB
  useEffect(() => {
    if (!hasLoadedData || pendingDeepLink !== null || isSharedScope(scope)) return;
    const valid = resolveValidWorkScope(scope, workstreams, projects, folders);
    if (valid.type !== scope.type) {
      handleSelectScope(valid);
    }
  }, [hasLoadedData, pendingDeepLink, scope, workstreams, projects, folders, handleSelectScope]);

  useEffect(() => {
    if (initialViewMode) setViewMode(initialViewMode);
  }, [initialViewMode]);

  const loadData = useCallback(async () => {
    const currentDateStr = getLocalDateString();
    const [taskList, projectList, folderList, wsList, dayPlanToday, dayPlanPrev, settingsRow] =
      await Promise.all([
        getTasksBySpace('work'),
        getWorkProjects(showArchived),
        getWorkFolders(showArchived),
        getWorkstreams(showArchived),
        getDayPlan(currentDateStr),
        getPreviousDayPlan(currentDateStr, 7),
        import('../../../db/database').then(({ db }) => db.settings.get('current_settings')),
      ]);
    const savedOrder = loadProjectOrderIds();
    const orderIdx = new Map(savedOrder.map((id, i) => [id, i]));
    const sortedProjects =
      savedOrder.length > 0
        ? [...projectList].sort((a, b) => {
            const ia = orderIdx.get(a.id) ?? Number.MAX_SAFE_INTEGER;
            const ib = orderIdx.get(b.id) ?? Number.MAX_SAFE_INTEGER;
            return ia - ib;
          })
        : projectList;
    setTodayStr(currentDateStr);
    setTodayDayPlan(dayPlanToday);
    setPreviousDayPlan(dayPlanPrev);
    setWorkdayCapacity(
      computeWorkdayCapacityMinutes(settingsRow?.todayPreferences?.rhythmOptions)
    );
    setTasks(taskList);
    setProjects(sortedProjects);
    setFolders(folderList);
    setWorkstreams(wsList);
    setActiveFocus(getPersistedActiveFocusState());
    setHasLoadedData(true);

    // Pre-warm first 3 visible cover image signed URLs in parallel with lazy Kanban chunk download
    let warmed = 0;
    for (const t of taskList) {
      if (t.isArchived || t.isCompleted) continue;
      const cover = (t.attachments ?? []).find((a) => a.isCover && isImageMimeType(a.mimeType));
      if (!cover) continue;
      void getAttachmentSignedUrl(cover.storagePath);
      warmed += 1;
      if (warmed >= 3) break;
    }
  }, [showArchived]);

  // Refresh date rollover when tab regains focus across midnight
  useEffect(() => {
    const checkDateRollover = () => {
      const nowStr = getLocalDateString();
      if (nowStr !== todayStr) {
        setTodayStr(nowStr);
        try {
          const raw = workspaceStorage.getItem(`work_daily_rollover_dismissed_${nowStr}`);
          const parsed: unknown = raw ? JSON.parse(raw) : [];
          setDismissedRolloverIds(
            Array.isArray(parsed)
              ? new Set(parsed.filter((id): id is string => typeof id === 'string'))
              : new Set()
          );
        } catch {
          setDismissedRolloverIds(new Set());
        }
        void loadData();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkDateRollover();
    };
    window.addEventListener('focus', checkDateRollover);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', checkDateRollover);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [todayStr, loadData]);

  const loadSharing = useCallback(async (force = false, claimPending = false) => {
    try {
      const state = await fetchWorkSharingState({ force, claimPending });
      setSharingState(state);
    } finally {
      setHasLoadedSharing(true);
    }
  }, []);

  // Keep local data reload (depends on showArchived) strictly decoupled from cloud sharing fetches
  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    void loadSharing();
    const handleFocusChanged = (e: Event) => {
      const customEvt = e as CustomEvent<ActiveFocusState>;
      setActiveFocus(customEvt.detail ?? getPersistedActiveFocusState());
    };
    window.addEventListener('work_focus_state_changed', handleFocusChanged);
    return () => {
      window.removeEventListener('work_focus_state_changed', handleFocusChanged);
    };
  }, [loadSharing]);

  useEffect(() => {
    const handleSyncPulled = (e: Event) => {
      void loadData();
      const detail = (e as CustomEvent<{ sharedChanged?: boolean }>)?.detail;
      if (detail?.sharedChanged) {
        void loadSharing(true);
      }
      bumpCalendarRefresh();
    };
    window.addEventListener('lifeos:sync-pulled', handleSyncPulled);
    return () => {
      window.removeEventListener('lifeos:sync-pulled', handleSyncPulled);
    };
  }, [loadData, loadSharing, bumpCalendarRefresh]);

  const sharedOwnerIdsKey = useMemo(() => {
    const ids = [...new Set(sharingState.sharedBundles.map((b) => b.grant.invitedByUserId).filter(Boolean))].sort();
    return ids.join(',');
  }, [sharingState.sharedBundles]);

  const hasActiveOutgoingShares = useMemo(
    () => sharingState.outgoingGrants.some((g) => g.status === 'accepted'),
    [sharingState.outgoingGrants]
  );

  useEffect(() => {
    const currentUserId = sharingState.currentUserId;
    if (!currentUserId) return;
    const ownerIds = sharedOwnerIdsKey ? sharedOwnerIdsKey.split(',') : [];
    let refetchTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleSharingRefetch = (claimPending = false) => {
      if (refetchTimer) clearTimeout(refetchTimer);
      refetchTimer = setTimeout(() => {
        refetchTimer = null;
        void loadSharing(true, claimPending);
      }, WORK_SHARING_LIMITS.defaultDebounceMs);
    };

    const handleRealtimeEvent = (event: WorkRealtimeEvent) => {
      if (event.table === 'share_grants') {
        scheduleSharingRefetch(true);
        return;
      }

      const rowOwnerId = String(event.newRow?.user_id ?? event.oldRow?.user_id ?? '');
      const rowId = String(event.newRow?.id ?? event.oldRow?.id ?? '');

      // Owner receives teammate edits in their own shared spaces & merges safely into Dexie
      if (
        hasActiveOutgoingShares &&
        rowId &&
        (rowOwnerId === currentUserId || (event.eventType === 'DELETE' && !rowOwnerId))
      ) {
        void syncOwnerRealtimeWorkEvent(
          currentUserId,
          event.table,
          rowId,
          event.eventType,
          event.newRow
        ).then((res) => {
          if (res.needsFullSync) {
            void syncAllWithCloud(currentUserId).then(() => loadData());
          } else if (res.merged) {
            void loadData();
          }
        });
      }

      // Partner patches sharedBundles incrementally (no 8+ full-table refetch storm)
      if (rowOwnerId !== currentUserId) {
        let shouldRefetch = false;
        setSharingState((prev) => {
          const patched = applyRealtimeEventToSharedBundles(prev.sharedBundles, event);
          shouldRefetch = patched.needsRefetch;
          return patched.changed ? { ...prev, sharedBundles: patched.bundles } : prev;
        });
        if (shouldRefetch) {
          scheduleSharingRefetch(false);
        }
      }
    };

    const unsubscribeRealtime = subscribeWorkSharingRealtime({
      currentUserId,
      ownerIds,
      hasActiveOutgoingShares,
      onChange: () => scheduleSharingRefetch(false),
      onEvent: handleRealtimeEvent,
    });
    return () => {
      if (refetchTimer) {
        clearTimeout(refetchTimer);
        refetchTimer = null;
      }
      unsubscribeRealtime();
    };
  }, [sharingState.currentUserId, sharedOwnerIdsKey, hasActiveOutgoingShares, loadSharing, loadData]);

  const handleChangeViewMode = (mode: WorkViewMode) => {
    if (scope.type === 'daily_plan') return;
    setViewMode(mode);
    saveViewMode(mode);
    setMobileNavHidden(false);
    setFloatingSearchOpen(false);
    lastScrollTopRef.current = 0;
    lastScrollTargetRef.current = null;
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
      appFeedback.success(willHide ? 'تم إخفاء المساحة من القائمة الجانبية' : 'تم إظهار المساحة');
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
    appFeedback.success(placement === 'top' ? 'تم تثبيت المفضلة في الأعلى' : 'تم تثبيت المفضلة في الشريط الجانبي');
  }, []);

  const handleToggleSharedSpaceContext = useCallback(
    (grantId: string) => {
      const nextCtx: SharedSpaceContext =
        sharedSpaceContextMap[grantId] === 'personal' ? 'work' : 'personal';
      const nextMap: SharedSpaceContextMap = {
        ...sharedSpaceContextMap,
        [grantId]: nextCtx,
      };
      setSharedSpaceContextMap(nextMap);
      saveSharedSpaceContextMap(nextMap);
      appFeedback.success(
        nextCtx === 'personal'
          ? workspaceDir === 'rtl'
            ? 'تم تصنيف المساحة المشتركة كـ «شخصي» في قائمة اليوم (لديك فقط)'
            : "Shared space classified as Personal in Today's List (local only)"
          : workspaceDir === 'rtl'
          ? 'تم تصنيف المساحة المشتركة كـ «عمل» في قائمة اليوم (لديك فقط)'
          : "Shared space classified as Work in Today's List (local only)"
      );
    },
    [sharedSpaceContextMap, workspaceDir]
  );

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
          appFeedback.success(`تم إنشاء مساحة "${created.name}"`);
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
        appFeedback.success(`تم إنشاء قائمة "${created.title}"`);
      } catch (err) {
        console.error('Failed to apply local template:', err);
        appFeedback.error('تعذر إنشاء العنصر من القالب');
      }
    },
    [loadData, handleSelectScope, scope, bumpCalendarRefresh]
  );

  const handleFilterByTag = useCallback(
    (tag: string, wsId?: string) => {
      if (wsId) {
        handleSelectScope({ type: 'workstream', workstreamId: wsId });
      }
      setFilters((prev) => ({
        ...prev,
        rules: [
          {
            id: `fr_tag_${Date.now()}`,
            field: 'tags',
            operator: 'is',
            values: [tag],
          },
        ],
      }));
      appFeedback.success(`تمت التصفية بالوسم #${tag}`);
    },
    [handleSelectScope]
  );

  const handleToggleExecutionQueue = useCallback(() => {
    setShowExecutionQueue((prev) => {
      const next = !prev;
      saveShowExecutionQueue(next);
      return next;
    });
  }, []);

  const handleChangeBoardCardFields = useCallback((patch: Partial<WorkBoardCardFields>) => {
    setBoardCardFields((prev) => {
      const next = { ...prev, ...patch };
      saveBoardCardFields(next);
      return next;
    });
  }, []);

  const handleChangeActiveViewConfig = useCallback(
    (view: 'list' | 'table', patch: Partial<WorkViewConfig>) => {
      const current = view === 'table' ? tableViewConfig : listViewConfig;
      const next: WorkViewConfig = { ...current, ...patch };
      if (view === 'table') setTableViewConfig(next);
      else setListViewConfig(next);
      if (next.autosave) {
        saveWorkViewConfig(view, next);
        setUnsavedViews((u) => ({ ...u, [view]: false }));
      } else if (patch.autosave === false) {
        saveWorkViewConfig(view, next);
      } else {
        setUnsavedViews((u) => ({ ...u, [view]: true }));
      }
    },
    [listViewConfig, tableViewConfig]
  );

  const handleSaveActiveViewConfig = useCallback(
    (view: 'list' | 'table') => {
      const cfg = view === 'table' ? tableViewConfig : listViewConfig;
      saveWorkViewConfig(view, cfg);
      setUnsavedViews((u) => ({ ...u, [view]: false }));
      appFeedback.success(workspaceDir === 'rtl' ? 'تم حفظ إعدادات العرض' : 'View settings saved');
    },
    [listViewConfig, tableViewConfig, workspaceDir]
  );

  const handleResetActiveViewConfig = useCallback(
    (view: 'list' | 'table') => {
      const defaults = resetWorkViewConfig(view);
      if (view === 'table') setTableViewConfig(defaults);
      else setListViewConfig(defaults);
      setUnsavedViews((u) => ({ ...u, [view]: false }));
      appFeedback.success(workspaceDir === 'rtl' ? 'تمت استعادة الإعدادات الافتراضية' : 'View reset to defaults');
    },
    [workspaceDir]
  );

  const handleTogglePinDescription = useCallback((projectId: string) => {
    setPinnedDescProjectIds((prev) => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      savePinnedDescriptionProjectIds(next);
      return next;
    });
  }, []);

  const activeSharedBundle = useMemo(() => {
    if (!isSharedScope(scope)) return null;
    if (
      scope.type === 'shared_workspace' ||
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

  // Cross-bundle task lookup so Daily Focus List can open/edit shared tasks cleanly
  // without ever writing partner tasks into local Dexie.
  const sharedTaskById = useMemo(() => {
    const map = new Map<string, { task: LifeTask; bundle: SharedWorkBundle }>();
    for (const bundle of sharingState.sharedBundles) {
      for (const t of bundle.tasks) {
        if (!map.has(t.id)) {
          map.set(t.id, { task: t, bundle });
        }
      }
    }
    return map;
  }, [sharingState.sharedBundles]);

  const sharedBundlesRef = useRef<SharedWorkBundle[]>(sharingState.sharedBundles);
  sharedBundlesRef.current = sharingState.sharedBundles;

  const resolveTaskContext = useCallback(
    (
      taskId: string
    ): { task: LifeTask; bundle: SharedWorkBundle | null; readOnly: boolean } | null => {
      if (activeSharedBundle) {
        const found = activeSharedBundle.tasks.find((t) => t.id === taskId);
        if (!found) return null;
        return {
          task: found,
          bundle: activeSharedBundle,
          readOnly: activeSharedBundle.grant.permission !== 'edit',
        };
      }
      const local = tasks.find((t) => t.id === taskId);
      if (local) {
        return { task: local, bundle: null, readOnly: false };
      }
      const shared = sharedTaskById.get(taskId);
      if (shared) {
        return {
          task: shared.task,
          bundle: shared.bundle,
          readOnly: shared.bundle.grant.permission !== 'edit',
        };
      }
      return null;
    },
    [activeSharedBundle, tasks, sharedTaskById]
  );

  const getMoveTargetsForBundle = useCallback(
    (bundle: SharedWorkBundle | null) => {
      if (!bundle) {
        return { workstreams, folders, projects };
      }
      if (bundle.grant.permission !== 'edit') {
        return {
          workstreams: bundle.workstreams,
          folders: bundle.folders,
          projects: bundle.projects,
        };
      }
      const ownerId = bundle.grant.invitedByUserId;
      const editableSameOwner = sharingState.sharedBundles.filter(
        (b) => b.grant.invitedByUserId === ownerId && b.grant.permission === 'edit'
      );
      const wsMap = new Map<string, Workstream>();
      const fldMap = new Map<string, WorkFolder>();
      const projMap = new Map<string, LifeProject>();
      for (const b of editableSameOwner) {
        for (const ws of b.workstreams) wsMap.set(ws.id, ws);
        for (const f of b.folders) fldMap.set(f.id, f);
        for (const p of b.projects) projMap.set(p.id, p);
      }
      for (const ws of bundle.workstreams) wsMap.set(ws.id, ws);
      for (const f of bundle.folders) fldMap.set(f.id, f);
      for (const p of bundle.projects) projMap.set(p.id, p);
      return {
        workstreams: [...wsMap.values()],
        folders: [...fldMap.values()],
        projects: [...projMap.values()],
      };
    },
    [workstreams, folders, projects, sharingState.sharedBundles]
  );

  const dailySharedBundleInputs = useMemo<WorkDailySharedBundleInput[]>(
    () =>
      sharingState.sharedBundles.map((b) => ({
        grantId: b.grant.id,
        ownerId: b.grant.invitedByUserId,
        ownerName: b.ownerName,
        permission: b.grant.permission === 'edit' ? 'edit' : 'view',
        workstreams: b.workstreams,
        projects: b.projects,
        tasks: b.tasks,
      })),
    [sharingState.sharedBundles]
  );

  // Move destinations: allow moving tasks between ALL editable shared spaces/folders/lists
  // that belong to the SAME owner (never crossing owners or mixing with local Dexie).
  const moveTargets = useMemo(() => {
    if (!activeSharedBundle || isSharedReadOnly) {
      return {
        workstreams: activeWorkstreams,
        folders: activeFolders,
        projects: activeProjects,
      };
    }
    const ownerId = activeSharedBundle.grant.invitedByUserId;
    const editableSameOwner = sharingState.sharedBundles.filter(
      (b) => b.grant.invitedByUserId === ownerId && b.grant.permission === 'edit'
    );
    const wsMap = new Map<string, Workstream>();
    const fldMap = new Map<string, WorkFolder>();
    const projMap = new Map<string, LifeProject>();
    for (const bundle of editableSameOwner) {
      for (const ws of bundle.workstreams) wsMap.set(ws.id, ws);
      for (const f of bundle.folders) fldMap.set(f.id, f);
      for (const p of bundle.projects) projMap.set(p.id, p);
    }
    for (const ws of activeWorkstreams) wsMap.set(ws.id, ws);
    for (const f of activeFolders) fldMap.set(f.id, f);
    for (const p of activeProjects) projMap.set(p.id, p);
    return {
      workstreams: [...wsMap.values()],
      folders: [...fldMap.values()],
      projects: [...projMap.values()],
    };
  }, [
    activeSharedBundle,
    isSharedReadOnly,
    sharingState.sharedBundles,
    activeWorkstreams,
    activeFolders,
    activeProjects,
  ]);

  const prevScopedCustomFieldsRef = useRef<ScopedCustomFieldDef[]>([]);
  const scopedCustomFields = useMemo<ScopedCustomFieldDef[]>(() => {
    let next: ScopedCustomFieldDef[];
    if (scope.type === 'project' || scope.type === 'shared_project') {
      next = collectScopedCustomFields(activeProjects, new Set([scope.projectId]));
    } else if (scope.type === 'folder' || scope.type === 'shared_folder') {
      const fIds = new Set(
        activeProjects.filter((p) => p.folderId === scope.folderId).map((p) => p.id)
      );
      next = collectScopedCustomFields(activeProjects, fIds);
    } else if (scope.type === 'workstream' || scope.type === 'shared_workstream') {
      const wsIds = new Set(
        activeProjects.filter((p) => p.workstreamId === scope.workstreamId).map((p) => p.id)
      );
      next = collectScopedCustomFields(activeProjects, wsIds);
    } else {
      next = collectScopedCustomFields(activeProjects);
    }
    const prev = prevScopedCustomFieldsRef.current;
    if (
      prev.length === next.length &&
      prev.every((p, i) => {
        const n = next[i];
        return (
          p.id === n.id &&
          p.name === n.name &&
          p.type === n.type &&
          p.projectId === n.projectId &&
          p.currency === n.currency &&
          p.formula === n.formula &&
          (p.options?.length ?? 0) === (n.options?.length ?? 0) &&
          JSON.stringify(p.options ?? null) === JSON.stringify(n.options ?? null)
        );
      })
    ) {
      return prev;
    }
    prevScopedCustomFieldsRef.current = next;
    return next;
  }, [activeProjects, scope]);

  const canManageCustomFields = !isSharedView && activeProjects.some((p) => !p.isArchived);

  const handleSaveCustomField = async (
    projectId: string,
    field: WorkCustomFieldDef
  ): Promise<{ ok: boolean; error?: string }> => {
    const project = projects.find((p) => p.id === projectId);
    if (!project) return { ok: false, error: workspaceDir === 'rtl' ? 'القائمة غير موجودة' : 'List not found' };
    const { fields, error } = upsertProjectCustomField(project.customFields, field);
    if (error) return { ok: false, error };
    await updateProject(projectId, { customFields: fields });
    await loadData();
    appFeedback.success(workspaceDir === 'rtl' ? `تم حفظ الحقل "${field.name}"` : `Saved field "${field.name}"`);
    return { ok: true };
  };

  const handleDeleteCustomField = async (projectId: string, fieldId: string) => {
    const project = projects.find((p) => p.id === projectId);
    if (!project) return;
    const nextFields = removeProjectCustomField(project.customFields, fieldId);
    await updateProject(projectId, { customFields: nextFields.length > 0 ? nextFields : undefined });
    await loadData();
    appFeedback.success(workspaceDir === 'rtl' ? 'تم حذف الحقل المخصص' : 'Custom field deleted');
  };

  const handleApplyCustomFieldPreset = async (
    projectId: string,
    presetId: WorkCustomFieldPresetId,
    currency: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const project = projects.find((p) => p.id === projectId);
    const preset = CUSTOM_FIELD_PRESETS.find((p) => p.id === presetId);
    if (!project || !preset) {
      return {
        ok: false,
        error: workspaceDir === 'rtl' ? 'القائمة أو القالب غير موجود' : 'List or preset not found',
      };
    }
    const built = preset.buildFields(currency, workspaceDir);
    const merged = mergePresetCustomFields(project.customFields, built);
    if (merged.addedCount === 0) {
      return {
        ok: false,
        error: merged.capped
          ? workspaceDir === 'rtl'
            ? 'القائمة وصلت للحد الأقصى (8 حقول)'
            : 'List has reached the 8-field limit'
          : workspaceDir === 'rtl'
          ? 'جميع حقول هذا القالب مضافة بالفعل'
          : 'All preset fields already exist',
      };
    }
    await updateProject(projectId, { customFields: merged.fields });
    await loadData();
    const title = workspaceDir === 'rtl' ? preset.titleAr : preset.titleEn;
    appFeedback.success(
      workspaceDir === 'rtl'
        ? `تم تطبيق قالب "${title}" (${merged.addedCount} حقول جديدة${merged.capped ? ' · وصلت للحد الأقصى 8' : ''})`
        : `Applied "${title}" (${merged.addedCount} added${merged.capped ? ' · capped at 8' : ''})`
    );
    return { ok: true };
  };

  // Desktop keyboard shortcuts handler ref (populated after all handlers are declared)
  const shortcutDispatchRef = useRef<(action: WorkShortcutAction) => void>(() => {});

  useEffect(() => {
    const onToggleShortcuts = () => setShortcutsHelpOpen((prev) => !prev);
    window.addEventListener('work:toggle-shortcuts', onToggleShortcuts);

    const onKeyDown = (e: KeyboardEvent) => {
      const hasOpenOverlay = Boolean(
        document.querySelector(
          '[data-work-popover="true"], [data-radix-popper-content-wrapper], [role="dialog"]'
        )
      );
      const action = matchWorkShortcut(e, {
        isEditable: isEditableElement(e.target) || isEditableElement(document.activeElement),
        hasActiveWindow: !isMobile && !standaloneTaskMode && Boolean(desktopActiveWindow),
        hasOpenOverlay,
        shortcutsHelpOpen,
        openWindowCount: openTaskWindows.length,
      });
      if (!action) return;
      e.preventDefault();
      shortcutDispatchRef.current(action);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('work:toggle-shortcuts', onToggleShortcuts);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isMobile, standaloneTaskMode, shortcutsHelpOpen, desktopActiveWindow, openTaskWindows.length]);

  const prevAvailableTagsRef = useRef<string[]>([]);
  const availableWorkspaceTags = useMemo(() => {
    const set = new Set<string>();
    for (const t of activeTasks) {
      for (const tag of t.tags ?? []) {
        const cleaned = tag.trim();
        if (cleaned) set.add(cleaned);
      }
    }
    const next = [...set].sort((a, b) => a.localeCompare(b));
    const prev = prevAvailableTagsRef.current;
    if (prev.length === next.length && prev.every((v, i) => v === next[i])) {
      return prev;
    }
    prevAvailableTagsRef.current = next;
    return next;
  }, [activeTasks]);

  const effectiveFilterScope = useMemo<WorkScope>(() => {
    if (!activeSharedBundle) return scope;
    if (scope.type === 'shared_workspace') return { type: 'all' };
    if (scope.type === 'shared_workstream') {
      return { type: 'workstream', workstreamId: scope.workstreamId };
    }
    if (scope.type === 'shared_folder') {
      return { type: 'folder', folderId: scope.folderId };
    }
    if (scope.type === 'shared_project') {
      return { type: 'project', projectId: scope.projectId };
    }
    return { type: 'all' };
  }, [activeSharedBundle, scope]);

  const projectMap = useMemo(() => buildProjectMap(activeProjects), [activeProjects]);

  const activeScopeStatuses = useMemo(
    () => resolveStatusesForScope(scope, activeProjects, activeFolders, activeWorkstreams, statusStore),
    [scope, activeProjects, activeFolders, activeWorkstreams, statusStore]
  );

  const deferredSearchQuery = useDeferredValue(filters.searchQuery);
  const deferredFilters = useMemo(
    () =>
      deferredSearchQuery === filters.searchQuery
        ? filters
        : { ...filters, searchQuery: deferredSearchQuery },
    [filters, deferredSearchQuery]
  );

  const filteredTasks = useMemo(
    () =>
      filterWorkTasks(activeTasks, activeProjects, effectiveFilterScope, deferredFilters, {
        currentUserId: sharingState.currentUserId,
        customStatuses: activeScopeStatuses,
        taskStatusOverrides: statusStore.taskOverrides,
        customFields: scopedCustomFields,
      }),
    [activeTasks, activeProjects, effectiveFilterScope, deferredFilters, sharingState.currentUserId, activeScopeStatuses, statusStore.taskOverrides, scopedCustomFields]
  );

  const boardTasks = useMemo(
    () =>
      filterWorkTasks(activeTasks, activeProjects, effectiveFilterScope, deferredFilters, {
        excludeCalendarOnlyTypes: true,
        currentUserId: sharingState.currentUserId,
        customStatuses: activeScopeStatuses,
        taskStatusOverrides: statusStore.taskOverrides,
        customFields: scopedCustomFields,
      }),
    [activeTasks, activeProjects, effectiveFilterScope, deferredFilters, sharingState.currentUserId, activeScopeStatuses, statusStore.taskOverrides, scopedCustomFields]
  );

  const authUserAvatar = useMemo(() => {
    const meta = authUser?.user_metadata as { avatar_url?: string; picture?: string } | undefined;
    return meta?.avatar_url || meta?.picture || undefined;
  }, [authUser]);

  // Free-Tier-safe Live Presence room (only active when sharing or collaborating)
  const presenceRoomOwnerId = useMemo(() => {
    if (!isSupabaseConfigured() || !sharingState.currentUserId) return null;
    if (activeSharedBundle) return activeSharedBundle.grant.invitedByUserId;
    if (hasActiveOutgoingShares) return sharingState.currentUserId;
    return null;
  }, [activeSharedBundle, hasActiveOutgoingShares, sharingState.currentUserId]);

  useEffect(() => {
    const uid = sharingState.currentUserId;
    if (!presenceRoomOwnerId || !uid) {
      presenceHandleRef.current?.dispose();
      presenceHandleRef.current = null;
      setOnlinePeers([]);
      return;
    }
    const handle = createWorkPresenceChannel({
      roomOwnerId: presenceRoomOwnerId,
      currentUserId: uid,
      onSync: (peers) => setOnlinePeers(peers),
    });
    presenceHandleRef.current = handle;
    return () => {
      handle.dispose();
      if (presenceHandleRef.current === handle) presenceHandleRef.current = null;
      setOnlinePeers([]);
    };
  }, [presenceRoomOwnerId, sharingState.currentUserId]);

  const authUserDisplayName = useMemo(() => {
    const meta = authUser?.user_metadata as { full_name?: string; name?: string } | undefined;
    return (
      meta?.full_name?.trim() ||
      meta?.name?.trim() ||
      authUser?.email?.split('@')[0] ||
      (workspaceDir === 'rtl' ? 'عضو' : 'Member')
    );
  }, [authUser, workspaceDir]);

  useEffect(() => {
    const handle = presenceHandleRef.current;
    const uid = sharingState.currentUserId;
    if (!handle || !uid) return;

    let scopeKind: WorkPresenceScopeKind = 'all';
    let scopeId = 'all';
    let scopeLabel = workspaceDir === 'rtl' ? 'كل المهام' : 'All Tasks';

    if (scope.type === 'project' || scope.type === 'shared_project') {
      scopeKind = 'project';
      scopeId = scope.projectId;
      scopeLabel = activeProjects.find((p) => p.id === scope.projectId)?.title || scopeLabel;
    } else if (scope.type === 'folder' || scope.type === 'shared_folder') {
      scopeKind = 'folder';
      scopeId = scope.folderId;
      scopeLabel = activeFolders.find((f) => f.id === scope.folderId)?.name || scopeLabel;
    } else if (scope.type === 'workstream' || scope.type === 'shared_workstream') {
      scopeKind = 'workstream';
      scopeId = scope.workstreamId;
      scopeLabel = activeWorkstreams.find((w) => w.id === scope.workstreamId)?.name || scopeLabel;
    } else if (scope.type === 'shared_workspace') {
      scopeKind = 'workspace';
      scopeId = 'work';
      scopeLabel = activeSharedBundle?.title || (workspaceDir === 'rtl' ? 'كل مساحة العمل' : 'Whole Workspace');
    }

    const openTask = selectedTaskId ? activeTasks.find((t) => t.id === selectedTaskId) : undefined;

    handle.update({
      userId: uid,
      name: authUserDisplayName,
      avatarUrl: authUserAvatar,
      scopeKind,
      scopeId,
      scopeLabel,
      taskId: openTask?.id ?? null,
      taskTitle: openTask?.title ?? null,
    });
  }, [
    presenceRoomOwnerId,
    sharingState.currentUserId,
    authUserDisplayName,
    authUserAvatar,
    scope,
    selectedTaskId,
    activeProjects,
    activeFolders,
    activeWorkstreams,
    activeTasks,
    activeSharedBundle?.title,
    workspaceDir,
  ]);

  const selectedTaskViewers = useMemo(
    () => (selectedTaskId ? onlinePeers.filter((p) => p.taskId === selectedTaskId) : []),
    [onlinePeers, selectedTaskId]
  );

  const handleSelectOnlinePeer = useCallback(
    (peer: WorkPresenceMember) => {
      if (peer.taskId && activeTasks.some((t) => t.id === peer.taskId)) {
        setSelectedTaskId(peer.taskId);
        return;
      }
      if (peer.scopeKind === 'project' && activeProjects.some((p) => p.id === peer.scopeId)) {
        handleSelectScope(
          activeSharedBundle
            ? {
                type: 'shared_project',
                grantId: activeSharedBundle.grant.id,
                ownerId: activeSharedBundle.grant.invitedByUserId,
                projectId: peer.scopeId,
              }
            : { type: 'project', projectId: peer.scopeId }
        );
      } else if (peer.scopeKind === 'folder' && activeFolders.some((f) => f.id === peer.scopeId)) {
        handleSelectScope(
          activeSharedBundle
            ? {
                type: 'shared_folder',
                grantId: activeSharedBundle.grant.id,
                ownerId: activeSharedBundle.grant.invitedByUserId,
                folderId: peer.scopeId,
              }
            : { type: 'folder', folderId: peer.scopeId }
        );
      } else if (
        peer.scopeKind === 'workstream' &&
        activeWorkstreams.some((w) => w.id === peer.scopeId)
      ) {
        handleSelectScope(
          activeSharedBundle
            ? {
                type: 'shared_workstream',
                grantId: activeSharedBundle.grant.id,
                ownerId: activeSharedBundle.grant.invitedByUserId,
                workstreamId: peer.scopeId,
              }
            : { type: 'workstream', workstreamId: peer.scopeId }
        );
      }
    },
    [activeTasks, activeProjects, activeFolders, activeWorkstreams, activeSharedBundle, handleSelectScope, setSelectedTaskId]
  );

  const handleCreateExternalAssignee = useCallback((name: string): WorkAssigneeOption => {
    const created = addExternalAssignee(name);
    setExternalAssignees(loadExternalAssignees());
    return {
      id: created.id,
      label: created.name,
      initials: makeAssigneeInitials(created.name),
      isExternal: true,
    };
  }, []);

  const handleRemoveExternalAssignee = useCallback((id: string) => {
    setExternalAssignees(removeExternalAssignee(id));
  }, []);

  const resolvedParticipantNames = useMemo<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const [id, name] of Object.entries(sharingState.participantNames)) {
      if (!isSyntheticUserIdLabel(name, id)) out[id] = name.trim();
    }
    for (const peer of onlinePeers) {
      if (peer.userId && !isSyntheticUserIdLabel(peer.name, peer.userId)) {
        out[peer.userId] = peer.name.trim();
      }
    }
    const uid = sharingState.currentUserId;
    if (
      uid &&
      authUserDisplayName &&
      authUserDisplayName !== 'عضو' &&
      authUserDisplayName !== 'Member' &&
      !isSyntheticUserIdLabel(authUserDisplayName, uid)
    ) {
      out[uid] = authUserDisplayName;
    }
    return out;
  }, [sharingState.participantNames, sharingState.currentUserId, onlinePeers, authUserDisplayName]);

  const resolvedParticipantAvatars = useMemo<Record<string, string>>(() => {
    const out: Record<string, string> = { ...sharingState.participantAvatars };
    for (const peer of onlinePeers) {
      if (peer.userId && peer.avatarUrl && !out[peer.userId]) {
        out[peer.userId] = peer.avatarUrl;
      }
    }
    if (sharingState.currentUserId && authUserAvatar) {
      out[sharingState.currentUserId] = authUserAvatar;
    }
    return out;
  }, [sharingState.participantAvatars, sharingState.currentUserId, onlinePeers, authUserAvatar]);

  const prevAssigneeOptionsRef = useRef<WorkAssigneeOption[]>([]);
  const assigneeOptions = useMemo<WorkAssigneeOption[]>(() => {
    const fallbackMemberLabel = workspaceDir === 'rtl' ? 'عضو' : 'Member';
    const countsById = new Map<string, number>();
    const inlineNames = new Map<string, { name: string; avatarUrl?: string; isExternal?: boolean }>();
    for (const t of activeTasks) {
      for (const a of resolveTaskAssignees(t, undefined, fallbackMemberLabel)) {
        countsById.set(a.id, (countsById.get(a.id) ?? 0) + 1);
        if (!inlineNames.has(a.id)) {
          inlineNames.set(a.id, { name: a.name, avatarUrl: a.avatarUrl, isExternal: a.isExternal });
        }
      }
    }
    const extById = new Map(externalAssignees.map((e) => [e.id, e]));
    const idSet = new Set<string>([
      ...Object.keys(resolvedParticipantNames),
      ...externalAssignees.map((e) => e.id),
      ...countsById.keys(),
    ]);
    if (sharingState.currentUserId) idSet.add(sharingState.currentUserId);

    const hasRealSelfName =
      Boolean(authUserDisplayName) &&
      authUserDisplayName !== 'عضو' &&
      authUserDisplayName !== 'Member' &&
      (!sharingState.currentUserId ||
        !isSyntheticUserIdLabel(authUserDisplayName, sharingState.currentUserId));

    const next = [...idSet]
      .map((id) => {
        const isMe = id === sharingState.currentUserId;
        const ext = extById.get(id);
        const inline = inlineNames.get(id);
        let label = fallbackMemberLabel;
        if (isMe) {
          label =
            (hasRealSelfName ? authUserDisplayName : undefined) ||
            resolvedParticipantNames[id] ||
            (workspaceDir === 'rtl' ? 'أنا' : 'Me');
        } else {
          const candidates = [resolvedParticipantNames[id], ext?.name, inline?.name];
          const found = candidates.find(
            (c) => c && !isSyntheticUserIdLabel(c, id) && c !== 'عضو' && c !== 'Member'
          );
          label = found?.trim() || fallbackMemberLabel;
        }
        const avatarUrl = resolvedParticipantAvatars[id] || inline?.avatarUrl;
        const isExternal = Boolean(ext || inline?.isExternal || id.startsWith('ext_'));
        return {
          id,
          label,
          initials: makeAssigneeInitials(label),
          count: countsById.get(id) ?? 0,
          isMe,
          avatarUrl,
          isExternal,
        };
      })
      .sort((a, b) => {
        if (a.isMe) return -1;
        if (b.isMe) return 1;
        if (Boolean(a.isExternal) !== Boolean(b.isExternal)) return a.isExternal ? 1 : -1;
        return a.label.localeCompare(b.label);
      });

    const prev = prevAssigneeOptionsRef.current;
    if (
      prev.length === next.length &&
      prev.every((p, i) => {
        const n = next[i];
        return (
          p.id === n.id &&
          p.label === n.label &&
          p.initials === n.initials &&
          p.count === n.count &&
          p.isMe === n.isMe &&
          p.avatarUrl === n.avatarUrl &&
          p.isExternal === n.isExternal
        );
      })
    ) {
      return prev;
    }
    prevAssigneeOptionsRef.current = next;
    return next;
  }, [
    activeTasks,
    resolvedParticipantNames,
    resolvedParticipantAvatars,
    sharingState.currentUserId,
    externalAssignees,
    authUserDisplayName,
    workspaceDir,
  ]);

  const unassignedTaskCount = useMemo(
    () => activeTasks.filter((t) => resolveTaskAssignees(t).length === 0).length,
    [activeTasks]
  );

  // Clear selection whenever scope or view changes
  useEffect(() => {
    setSelectedTaskIds((prev) => (prev.size === 0 ? prev : new Set()));
  }, [scope, viewMode]);

  const handleToggleSelectTask = useCallback((taskId: string) => {
    setSelectedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  }, []);

  const handleToggleSelectAll = useCallback((taskIds: string[]) => {
    setSelectedTaskIds((prev) => {
      const allSelected = taskIds.length > 0 && taskIds.every((id) => prev.has(id));
      const next = new Set(prev);
      if (allSelected) {
        for (const id of taskIds) next.delete(id);
      } else {
        for (const id of taskIds) next.add(id);
      }
      return next;
    });
  }, []);

  const executionQueueSummary = useMemo(
    () => computeExecutionQueue(boardTasks),
    [boardTasks]
  );

  // Daily Focus / LineUp snapshot (local work tasks + accepted shared bundles in personal DayPlan)
  const dailyPlanSnapshot = useMemo(
    () =>
      buildDailyPlanSnapshot({
        todayStr,
        todayPlan: todayDayPlan,
        previousPlan: previousDayPlan,
        tasks,
        projects,
        workstreams,
        sharedBundles: dailySharedBundleInputs,
        dismissedRolloverIds,
      }),
    [todayStr, todayDayPlan, previousDayPlan, tasks, projects, workstreams, dailySharedBundleInputs, dismissedRolloverIds]
  );

  const dailyPlanSummary = useMemo(
    () => ({
      activeCount: dailyPlanSnapshot.activeCount,
      completedCount: dailyPlanSnapshot.completedCount,
      totalCount: dailyPlanSnapshot.totalCount,
      activeEstimatedMinutes: dailyPlanSnapshot.activeEstimatedMinutes,
      isOverCapacity:
        workdayCapacity.availableMinutes > 0 &&
        dailyPlanSnapshot.activeEstimatedMinutes > workdayCapacity.availableMinutes,
    }),
    [dailyPlanSnapshot, workdayCapacity.availableMinutes]
  );

  const taskRefKeyFor = useCallback(
    (task: LifeTask) =>
      task.isRecurring
        ? buildRoutineOccurrenceRefKey(task.id, todayStr)
        : buildTaskRefKey(task.id),
    [todayStr]
  );

  const toDayPlanInputForTask = useCallback(
    (task: LifeTask) =>
      task.isRecurring
        ? {
            refKey: buildRoutineOccurrenceRefKey(task.id, todayStr),
            sourceType: 'routine_occurrence' as const,
            taskId: task.id,
            occurrenceDate: todayStr,
          }
        : {
            refKey: buildTaskRefKey(task.id),
            sourceType: 'task' as const,
            taskId: task.id,
          },
    [todayStr]
  );

  const handleToggleTaskDailyPlan = useCallback(
    async (taskId: string) => {
      const ctx = resolveTaskContext(taskId);
      if (!ctx) return;
      const task = ctx.task;
      const isPlanned = dailyPlanSnapshot.plannedTaskIds.has(taskId);
      try {
        if (isPlanned) {
          const nextPlan = await removeItemFromDayPlan(todayStr, taskRefKeyFor(task));
          setTodayDayPlan(nextPlan);
          appFeedback.success(
            workspaceDir === 'rtl' ? 'أُزيلت من قائمة اليوم' : "Removed from Today's List"
          );
        } else {
          const nextPlan = await addItemToDayPlan(
            todayStr,
            toDayPlanInputForTask(task),
            workdayCapacity
          );
          setTodayDayPlan(nextPlan);
          appFeedback.success(
            workspaceDir === 'rtl' ? 'أُضيفت لقائمة اليوم' : "Added to Today's List"
          );
        }
      } catch {
        appFeedback.error(
          workspaceDir === 'rtl' ? 'تعذر تحديث قائمة اليوم' : "Could not update Today's List"
        );
      }
    },
    [resolveTaskContext, dailyPlanSnapshot.plannedTaskIds, todayStr, taskRefKeyFor, toDayPlanInputForTask, workdayCapacity, workspaceDir]
  );

  const handleToggleEssentialDailyPlan = useCallback(
    async (taskId: string) => {
      const ctx = resolveTaskContext(taskId);
      const refKey = ctx ? taskRefKeyFor(ctx.task) : buildTaskRefKey(taskId);
      try {
        const nextPlan = await toggleItemEssentialInDayPlan(todayStr, refKey);
        setTodayDayPlan(nextPlan);
      } catch {
        appFeedback.error(
          workspaceDir === 'rtl' ? 'تعذر تحديث أولوية المهمة' : 'Could not update key focus flag'
        );
      }
    },
    [resolveTaskContext, taskRefKeyFor, todayStr, workspaceDir]
  );

  const handleAddTasksToDailyPlan = useCallback(
    async (taskIds: string[]) => {
      if (taskIds.length === 0) return;
      const inputs = taskIds
        .map((id) => resolveTaskContext(id)?.task)
        .filter((t): t is LifeTask => Boolean(t))
        .map(toDayPlanInputForTask);
      if (inputs.length === 0) return;
      try {
        const nextPlan = await addItemsToDayPlan(todayStr, inputs, workdayCapacity);
        setTodayDayPlan(nextPlan);
        appFeedback.success(
          workspaceDir === 'rtl'
            ? `تمت إضافة ${inputs.length} ${inputs.length === 1 ? 'مهمة' : 'مهام'} لقائمة اليوم`
            : `Added ${inputs.length} ${inputs.length === 1 ? 'task' : 'tasks'} to Today's List`
        );
      } catch {
        appFeedback.error(
          workspaceDir === 'rtl' ? 'تعذر إضافة المهام لقائمة اليوم' : "Could not add tasks to Today's List"
        );
      }
    },
    [resolveTaskContext, todayStr, toDayPlanInputForTask, workdayCapacity, workspaceDir]
  );

  const handleRemoveTaskFromDailyPlan = useCallback(
    async (taskId: string) => {
      const ctx = resolveTaskContext(taskId);
      const refKey = ctx ? taskRefKeyFor(ctx.task) : buildTaskRefKey(taskId);
      try {
        const nextPlan = await removeItemFromDayPlan(todayStr, refKey);
        setTodayDayPlan(nextPlan);
        appFeedback.success(
          workspaceDir === 'rtl' ? 'أُزيلت من قائمة اليوم' : "Removed from Today's List"
        );
      } catch {
        appFeedback.error(
          workspaceDir === 'rtl' ? 'تعذر إزالة المهمة' : 'Could not remove task'
        );
      }
    },
    [resolveTaskContext, todayStr, taskRefKeyFor, workspaceDir]
  );

  const handleReorderDailyPlan = useCallback(
    async (orderedTaskIds: string[]) => {
      if (orderedTaskIds.length === 0) return;
      const refKeys = orderedTaskIds.map((id) => {
        const found = resolveTaskContext(id)?.task;
        return found ? taskRefKeyFor(found) : buildTaskRefKey(id);
      });
      try {
        const nextPlan = await reorderDayPlanSubset(todayStr, refKeys);
        setTodayDayPlan(nextPlan);
      } catch {
        appFeedback.error(
          workspaceDir === 'rtl' ? 'تعذر حفظ الترتيب الجديد' : 'Could not save new order'
        );
      }
    },
    [resolveTaskContext, todayStr, taskRefKeyFor, workspaceDir]
  );

  const handleQuickCreateDailyTask = useCallback(
    async (title: string, workstreamId?: string) => {
      if (isSharedView) return;
      const trimmed = title.trim();
      if (!trimmed) return;
      const nowIso = new Date().toISOString();
      const newTask: LifeTask = {
        id: `work_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        spaceId: 'work',
        title: trimmed,
        ...(workstreamId ? { workstreamId } : {}),
        priority: 'medium',
        status: 'TODO',
        isCompleted: false,
        sourceType: 'manual',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await saveTask(newTask);
      const nextPlan = await addItemToDayPlan(
        todayStr,
        toDayPlanInputForTask(newTask),
        workdayCapacity
      );
      setTodayDayPlan(nextPlan);
      setTasks((prev) => [...prev, newTask]);
      bumpCalendarRefresh();
      appFeedback.success(
        workspaceDir === 'rtl' ? 'أُضيفت المهمة لقائمة اليوم' : "Task added to Today's List"
      );
    },
    [isSharedView, todayStr, toDayPlanInputForTask, workdayCapacity, workspaceDir, bumpCalendarRefresh]
  );

  const handleDismissRollover = useCallback(
    (taskIds: string[]) => {
      setDismissedRolloverIds((prev) => {
        const next = new Set(prev);
        for (const id of taskIds) next.add(id);
        try {
          workspaceStorage.setItem(
            `work_daily_rollover_dismissed_${todayStr}`,
            JSON.stringify([...next])
          );
        } catch {
          // ignore quota errors
        }
        return next;
      });
    },
    [todayStr]
  );

  const allowedListGroupBy = useMemo(() => getAllowedListGroupBy(scope), [scope]);
  const allowedBoardGroupBy = useMemo(() => getAllowedBoardGroupBy(scope), [scope]);
  const isValidCustomGroupBy = (val: string) =>
    val.startsWith('cf:') && scopedCustomFields.some((f) => f.id === val.slice(3));
  const effectiveListGroupBy =
    allowedListGroupBy.includes(listViewConfig.groupBy) || isValidCustomGroupBy(listViewConfig.groupBy)
      ? listViewConfig.groupBy
      : 'status';
  const effectiveTableGroupBy =
    allowedListGroupBy.includes(tableViewConfig.groupBy) || isValidCustomGroupBy(tableViewConfig.groupBy)
      ? tableViewConfig.groupBy
      : 'status';
  const effectiveBoardGroupBy = allowedBoardGroupBy.includes(boardGroupBy)
    ? boardGroupBy
    : 'status';

  const listGroups = useMemo(
    () =>
      viewMode !== 'list'
        ? EMPTY_TASK_GROUPS
        : groupTasks(filteredTasks, activeProjects, activeWorkstreams, effectiveListGroupBy, {
            includeEmptyGroups: listViewConfig.showEmptyStatuses,
            direction: listViewConfig.groupDirection,
            participantNames: resolvedParticipantNames,
            currentUserId: sharingState.currentUserId,
            dir: workspaceDir,
            customStatuses: activeScopeStatuses,
            taskStatusOverrides: statusStore.taskOverrides,
            customFields: scopedCustomFields,
          }),
    [viewMode, filteredTasks, activeProjects, activeWorkstreams, effectiveListGroupBy, listViewConfig.showEmptyStatuses, listViewConfig.groupDirection, resolvedParticipantNames, sharingState.currentUserId, workspaceDir, activeScopeStatuses, statusStore.taskOverrides, scopedCustomFields]
  );

  const tableGroups = useMemo(
    () =>
      viewMode !== 'table'
        ? EMPTY_TASK_GROUPS
        : groupTasks(filteredTasks, activeProjects, activeWorkstreams, effectiveTableGroupBy, {
            includeEmptyGroups: tableViewConfig.showEmptyStatuses,
            direction: tableViewConfig.groupDirection,
            participantNames: resolvedParticipantNames,
            currentUserId: sharingState.currentUserId,
            dir: workspaceDir,
            customStatuses: activeScopeStatuses,
            taskStatusOverrides: statusStore.taskOverrides,
            customFields: scopedCustomFields,
          }),
    [viewMode, filteredTasks, activeProjects, activeWorkstreams, effectiveTableGroupBy, tableViewConfig.showEmptyStatuses, tableViewConfig.groupDirection, resolvedParticipantNames, sharingState.currentUserId, workspaceDir, activeScopeStatuses, statusStore.taskOverrides, scopedCustomFields]
  );

  const boardGroups = useMemo(() => {
    if (viewMode !== 'board') return EMPTY_TASK_GROUPS;
    const raw = groupTasks(boardTasks, activeProjects, activeWorkstreams, effectiveBoardGroupBy, {
      includeEmptyGroups: true,
      dir: workspaceDir,
      customStatuses: activeScopeStatuses,
      taskStatusOverrides: statusStore.taskOverrides,
    });
    if (effectiveBoardGroupBy === 'status' && !filters.showCompleted) {
      const closedKeys = new Set(activeScopeStatuses.filter((s) => s.category === 'closed').map((s) => s.id));
      return raw.filter((g) => g.key !== 'DONE' && !closedKeys.has(g.key));
    }
    return raw;
  }, [viewMode, boardTasks, activeProjects, activeWorkstreams, effectiveBoardGroupBy, filters.showCompleted, workspaceDir, activeScopeStatuses, statusStore.taskOverrides]);

  const orderedTaskIds = useMemo(() => {
    const groups = viewMode === 'list' ? listGroups : viewMode === 'table' ? tableGroups : boardGroups;
    return groups.flatMap((g) => g.tasks.map((t) => t.id));
  }, [viewMode, listGroups, tableGroups, boardGroups]);

  const sharedExternalData = useMemo(() => {
    if (!activeSharedBundle) return undefined;
    return {
      tasks: activeSharedBundle.tasks,
      projects: activeSharedBundle.projects,
      workstreams: activeSharedBundle.workstreams,
      ownerName: activeSharedBundle.ownerName,
    };
  }, [activeSharedBundle]);

  const activeGroups = viewMode === 'list' ? listGroups : viewMode === 'table' ? tableGroups : boardGroups;
  const activeScopedProject =
    !isSharedView && scope.type === 'project'
      ? activeProjects.find((p) => p.id === scope.projectId)
      : undefined;
  const isActiveDescriptionPinned = Boolean(
    activeScopedProject?.description && pinnedDescProjectIds.has(activeScopedProject.id)
  );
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

  const { requestStopFocus, guardModalProps } = useWorkTimerGuard({
    activeFocus,
    focusedTask,
    onAfterMutate: async () => {
      await loadData();
      bumpCalendarRefresh();
    },
  });

  const selectedTaskCtx = useMemo(
    () => (selectedTaskId ? resolveTaskContext(selectedTaskId) : null),
    [selectedTaskId, resolveTaskContext]
  );
  const selectedTask = selectedTaskCtx?.task ?? null;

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
      : scope.type === 'shared_project'
      ? scope.projectId
      : scope.type === 'shared_folder'
      ? activeProjects.find((p) => p.folderId === scope.folderId)?.id
      : activeSharedBundle?.targetKind === 'project'
      ? activeSharedBundle.targetId
      : activeSharedBundle?.targetKind === 'folder'
      ? activeSharedBundle.projects[0]?.id
      : scope.type === 'project'
      ? scope.projectId
      : undefined;
  const defaultTaskWorkstreamId =
    newTaskOverrideScope !== null
      ? newTaskOverrideScope.workstreamId
      : scope.type === 'shared_workstream'
      ? scope.workstreamId
      : scope.type === 'shared_folder'
      ? activeFolders.find((f) => f.id === scope.folderId)?.workstreamId
      : activeSharedBundle?.targetKind === 'workstream'
      ? activeSharedBundle.targetId
      : activeSharedBundle?.targetKind === 'folder'
      ? activeSharedBundle.folders[0]?.workstreamId
      : scope.type === 'workstream'
      ? scope.workstreamId
      : defaultTaskProjectId
      ? activeProjects.find((p) => p.id === defaultTaskProjectId)?.workstreamId
      : undefined;

  const upsertSharedTaskInState = (grantId: string, savedTask: LifeTask) => {
    setSharingState((prev) => ({
      ...prev,
      sharedBundles: prev.sharedBundles.map((bundle) => {
        if (bundle.grant.id !== grantId) return bundle;
        const idx = bundle.tasks.findIndex((t) => t.id === savedTask.id);
        const nextTasks =
          idx === -1
            ? [...bundle.tasks, savedTask]
            : [...bundle.tasks.slice(0, idx), savedTask, ...bundle.tasks.slice(idx + 1)];
        return { ...bundle, tasks: nextTasks };
      }),
    }));
  };

  // Helper to persist a task either to local Dexie or direct to partner's Supabase row (in-memory isolated)
  const persistWorkTask = async (
    updated: LifeTask,
    options?: SaveSharedWorkTaskOptions,
    targetBundleOverride?: SharedWorkBundle | null
  ): Promise<boolean> => {
    const targetBundle =
      targetBundleOverride !== undefined ? targetBundleOverride : activeSharedBundle;
    if (targetBundle) {
      if (targetBundle.grant.permission !== 'edit') return false;
      const grantId = targetBundle.grant.id;
      const prevBundleTasks = targetBundle.tasks;
      // Optimistic update so shared edits/moves render immediately without bouncing back
      upsertSharedTaskInState(grantId, updated);
      const res = await saveSharedWorkTask(
        targetBundle.grant.invitedByUserId,
        updated,
        options
      );
      if (!res.success) {
        setSharingState((prev) => ({
          ...prev,
          sharedBundles: prev.sharedBundles.map((bundle) =>
            bundle.grant.id === grantId ? { ...bundle, tasks: prevBundleTasks } : bundle
          ),
        }));
        appFeedback.notify({
          type: 'error',
          dir: workspaceDir,
          title: res.error || (workspaceDir === 'rtl' ? 'تعذر حفظ تعديل المهمة المشتركة' : 'Failed to save shared task'),
        });
        await loadSharing(true);
        return false;
      }
      if (res.task) {
        upsertSharedTaskInState(grantId, res.task);
      }
      // Refresh shared bundles when a task moves to another Space/Folder/List of the same owner
      if (options?.patch?.workstreamId !== undefined || options?.patch?.projectId !== undefined) {
        void loadSharing(true);
      }
      return true;
    }
    const prevSnapshot = tasksRef.current;
    setTasks((prev) => {
      const exists = prev.some((t) => t.id === updated.id);
      return exists ? prev.map((t) => (t.id === updated.id ? updated : t)) : [...prev, updated];
    });
    try {
      await saveTask(updated);
      bumpCalendarRefresh();
      return true;
    } catch (err) {
      console.error('Failed to save work task:', err);
      setTasks(prevSnapshot);
      appFeedback.notify({
        type: 'error',
        dir: workspaceDir,
        title: workspaceDir === 'rtl' ? 'تعذر حفظ التعديل' : 'Failed to save change',
      });
      return false;
    }
  };

  // ============================================================================
  // TASK MUTATIONS
  // ============================================================================
  const handlePatchTask = async (
    taskId: string,
    patch: Partial<LifeTask>,
    promptWaiting = false
  ) => {
    const ctx = resolveTaskContext(taskId);
    if (!ctx || ctx.readOnly) return;
    const existing = ctx.task;

    if (!ctx.bundle && patch.status === 'DONE' && activeFocus.focusedTaskId === taskId) {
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
    const ok = await persistWorkTask(
      updated,
      {
        patch,
        expectedUpdatedAt: existing.updatedAt || undefined,
      },
      ctx.bundle
    );
    if (ok) {
      pushUndo({
        kind: 'patch_tasks',
        labelEn: `Update "${existing.title}"`,
        labelAr: `تعديل "${existing.title}"`,
        isSharedScope: Boolean(ctx.bundle),
        ownerUserId: ctx.bundle?.grant.invitedByUserId,
        previousTasks: [existing],
      });
      if (patch.status !== undefined) {
        flashTaskUpdated(taskId);
      }
    }

    if (promptWaiting) {
      setWaitingPromptTaskId(taskId);
    }
  };

  const handleBatchPatchTasks = async (
    updates: WorkBatchTaskUpdate[],
    labelEn: string,
    labelAr: string
  ) => {
    if (isSharedReadOnly || updates.length === 0) return;
    const taskById = new Map(activeTasks.map((t) => [t.id, t]));
    const now = new Date().toISOString();
    const prevSnapshot: LifeTask[] = [];
    const nextTasks: LifeTask[] = [];
    const statusOverrideRollback: Array<{ taskId: string; prevStatusId: string | undefined }> = [];

    for (const upd of updates) {
      const existing = taskById.get(upd.taskId);
      if (!existing) continue;
      prevSnapshot.push(existing);
      if (upd.customStatusId !== undefined) {
        statusOverrideRollback.push({
          taskId: upd.taskId,
          prevStatusId: statusStore.taskOverrides[upd.taskId],
        });
        if (upd.customStatusId) setTaskCustomStatus(upd.taskId, upd.customStatusId);
        else clearTaskCustomStatus(upd.taskId);
      }
      nextTasks.push({
        ...existing,
        ...upd.patch,
        updatedAt: now,
      });
    }

    if (nextTasks.length === 0) return;
    if (statusOverrideRollback.length > 0) {
      refreshStatusStore();
    }

    if (activeSharedBundle) {
      const res = await batchUpsertSharedWorkTasks(
        activeSharedBundle.grant.invitedByUserId,
        nextTasks
      );
      if (!res.success) {
        for (const item of statusOverrideRollback) {
          if (item.prevStatusId) setTaskCustomStatus(item.taskId, item.prevStatusId);
          else clearTaskCustomStatus(item.taskId);
        }
        if (statusOverrideRollback.length > 0) refreshStatusStore();
        appFeedback.notify({
          type: 'error',
          dir: workspaceDir,
          title: res.error || (workspaceDir === 'rtl' ? 'تعذر تحديث المهام المشتركة' : 'Failed to update shared tasks'),
        });
        return;
      }
      const grantId = activeSharedBundle.grant.id;
      const updatedMap = new Map(nextTasks.map((t) => [t.id, t]));
      setSharingState((prev) => ({
        ...prev,
        sharedBundles: prev.sharedBundles.map((b) =>
          b.grant.id === grantId
            ? { ...b, tasks: b.tasks.map((t) => updatedMap.get(t.id) ?? t) }
            : b
        ),
      }));
    } else {
      await saveTasksBatch(nextTasks);
      const updatedMap = new Map(nextTasks.map((t) => [t.id, t]));
      setTasks((prev) => prev.map((t) => updatedMap.get(t.id) ?? t));
      bumpCalendarRefresh();
    }

    pushUndo({
      kind: 'patch_tasks',
      labelEn,
      labelAr,
      isSharedScope: Boolean(activeSharedBundle),
      ownerUserId: activeSharedBundle?.grant.invitedByUserId,
      previousTasks: prevSnapshot,
      statusOverrideRollback:
        statusOverrideRollback.length > 0 ? statusOverrideRollback : undefined,
    });
    appFeedback.notify({
      type: 'success',
      dir: workspaceDir,
      title: workspaceDir === 'rtl' ? labelAr : labelEn,
      actionLabel: workspaceDir === 'rtl' ? 'تراجع (Ctrl+Z)' : 'Undo',
      onAction: () => void handleUndo(),
    });
  };

  const handleChangeTaskStatus = async (taskId: string, customStatus: WorkCustomStatus) => {
    const ctx = resolveTaskContext(taskId);
    if (!ctx || ctx.readOnly) return;
    const existing = ctx.task;
    const prevStatusId = statusStore.taskOverrides[taskId];
    setTaskCustomStatus(taskId, customStatus.id);
    refreshStatusStore();
    const isClosed = customStatus.category === 'closed';
    await handlePatchTask(
      taskId,
      {
        status: customStatus.coreStatus,
        isCompleted: isClosed,
        completedAt: isClosed ? existing.completedAt || new Date().toISOString() : undefined,
      },
      customStatus.coreStatus === 'WAITING' && existing.status !== 'WAITING'
    );
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const top = prev[prev.length - 1];
      if (
        top.kind === 'patch_tasks' &&
        top.previousTasks.length === 1 &&
        top.previousTasks[0].id === taskId &&
        !top.statusOverrideRollback
      ) {
        const next = prev.slice();
        next[next.length - 1] = {
          ...top,
          statusOverrideRollback: [{ taskId, prevStatusId }],
        };
        return next;
      }
      return prev;
    });
  };

  const handleDuplicateTask = async (taskId: string) => {
    const ctx = resolveTaskContext(taskId);
    if (!ctx || ctx.readOnly) return;
    const existing = ctx.task;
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
    const saved = await persistWorkTask(cloned, { isCreate: true }, ctx.bundle);
    if (saved) {
      appFeedback.success(workspaceDir === 'rtl' ? 'تم تكرار المهمة' : 'Task duplicated');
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
      projectMap,
      activeScopeStatuses
    );

    const siblingOrderMap = new Map(reorderedSiblings.map((s) => [s.id, s.boardOrder]));

    if (boardGroupBy === 'status') {
      setTaskCustomStatus(taskId, targetColumnKey);
      refreshStatusStore();
      flashTaskUpdated(taskId);
    }

    if (activeSharedBundle) {
      const grantId = activeSharedBundle.grant.id;
      const prevBundleTasks = activeSharedBundle.tasks;
      const prevStatusKey = statusStore.taskOverrides[taskId] ?? task.status ?? 'TODO';

      // Optimistic update so the card stays in the dropped column at 0ms
      setSharingState((prev) => ({
        ...prev,
        sharedBundles: prev.sharedBundles.map((bundle) => {
          if (bundle.grant.id !== grantId) return bundle;
          return {
            ...bundle,
            tasks: bundle.tasks.map((item) => {
              if (item.id === taskId) {
                return { ...item, ...patch };
              }
              const newOrder = siblingOrderMap.get(item.id);
              if (typeof newOrder === 'number' && newOrder !== item.boardOrder) {
                return { ...item, boardOrder: newOrder };
              }
              return item;
            }),
          };
        }),
      }));

      const res = await saveSharedWorkTask(
        activeSharedBundle.grant.invitedByUserId,
        { ...task, ...patch },
        {
          patch,
          expectedUpdatedAt: task.updatedAt ?? task.createdAt,
        }
      );
      if (!res.success) {
        if (boardGroupBy === 'status') {
          setTaskCustomStatus(taskId, prevStatusKey);
          refreshStatusStore();
        }
        setSharingState((prev) => ({
          ...prev,
          sharedBundles: prev.sharedBundles.map((bundle) =>
            bundle.grant.id === grantId ? { ...bundle, tasks: prevBundleTasks } : bundle
          ),
        }));
        appFeedback.notify({
          type: 'error',
          dir: workspaceDir,
          title: res.error || (workspaceDir === 'rtl' ? 'تعذر نقل المهمة المشتركة' : 'Failed to move shared task'),
        });
        await loadSharing(true);
        return;
      }
      if (res.task) {
        upsertSharedTaskInState(grantId, res.task);
      }
      if (boardGroupBy === 'status' && targetColumnKey === 'DONE') {
        sounds.playGoChime();
      }
      if (shouldPromptWaiting) {
        setWaitingPromptTaskId(taskId);
      }
      return;
    }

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
    titleOrPayload: string | BoardQuickAddPayload | QuickAddSubmitPayload,
    legacyGroupKey?: string
  ) => {
    if (isSharedReadOnly) return;
    const isString = typeof titleOrPayload === 'string';
    const isBoardPayload = !isString && 'columnKey' in titleOrPayload;
    const title = isString ? titleOrPayload : titleOrPayload.title;
    const description = isString ? undefined : titleOrPayload.description;
    const groupKey = isString
      ? legacyGroupKey ?? 'TODO'
      : isBoardPayload
      ? titleOrPayload.columnKey
      : titleOrPayload.groupKey;
    const overridePriority = isString ? undefined : titleOrPayload.priority;
    const overrideStartDate = !isString ? titleOrPayload.startDate : undefined;
    const overrideDueDate = isString ? undefined : titleOrPayload.dueDate;
    const overrideAssignee = !isString ? titleOrPayload.assignedUserId : undefined;
    const overrideTags = !isString ? titleOrPayload.tags : undefined;
    const pendingFiles = !isString ? titleOrPayload.pendingFiles : undefined;
    const openInDetails = !isString ? Boolean(titleOrPayload.openInDetails) : false;

    const shiftIsoDays = (delta: number): string => {
      const d = new Date();
      d.setDate(d.getDate() + delta);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    const activeGroupBy =
      viewMode === 'list'
        ? effectiveListGroupBy
        : viewMode === 'table'
        ? effectiveTableGroupBy
        : effectiveBoardGroupBy;
    const now = new Date().toISOString();

    let status: TaskStatus = scope.type === 'waiting' ? 'WAITING' : 'TODO';
    let priority: TaskPriority = overridePriority ?? 'medium';
    const startDate: string | undefined = overrideStartDate;
    let dueDate: string | undefined =
      overrideDueDate ?? (scope.type === 'today' ? getLocalDateString() : undefined);
    let assignedUserId: string | undefined = overrideAssignee;
    let tags: string[] | undefined = overrideTags;
    const isFavorite: boolean | undefined = scope.type === 'favorites' ? true : undefined;
    let projectId: string | undefined =
      scope.type === 'shared_project'
        ? scope.projectId
        : scope.type === 'shared_folder'
        ? activeProjects.find((p) => p.folderId === scope.folderId)?.id
        : scope.type === 'project'
        ? scope.projectId
        : activeSharedBundle?.targetKind === 'project'
        ? activeSharedBundle.targetId
        : activeSharedBundle?.targetKind === 'folder'
        ? activeSharedBundle.projects[0]?.id
        : undefined;
    const resolvedQuickAddProject = projectId
      ? activeProjects.find((p) => p.id === projectId)
      : undefined;
    let workstreamId: string | undefined =
      scope.type === 'shared_workstream'
        ? scope.workstreamId
        : scope.type === 'shared_folder'
        ? activeFolders.find((f) => f.id === scope.folderId)?.workstreamId
        : scope.type === 'workstream'
        ? scope.workstreamId
        : resolvedQuickAddProject?.workstreamId
        ? resolvedQuickAddProject.workstreamId
        : resolvedQuickAddProject?.folderId
        ? activeFolders.find((f) => f.id === resolvedQuickAddProject.folderId)?.workstreamId
        : activeSharedBundle?.targetKind === 'workstream'
        ? activeSharedBundle.targetId
        : activeSharedBundle?.targetKind === 'folder'
        ? activeSharedBundle.folders[0]?.workstreamId
        : undefined;

    if (activeGroupBy === 'status' && groupKey !== '__all__') {
      const customMatch = activeScopeStatuses.find((s) => s.id === groupKey);
      status = customMatch ? customMatch.coreStatus : (groupKey as TaskStatus);
    } else if (activeGroupBy === 'priority' && !overridePriority) {
      priority = groupKey as TaskPriority;
    } else if (activeGroupBy === 'assignee' && !overrideAssignee) {
      assignedUserId = groupKey === '__unassigned__' ? undefined : groupKey;
    } else if (activeGroupBy === 'tags') {
      tags = groupKey === '__untagged__' ? undefined : [groupKey];
    } else if (activeGroupBy === 'dueDate' && !overrideDueDate) {
      if (groupKey === 'today') dueDate = getLocalDateString();
      else if (groupKey === 'overdue') dueDate = shiftIsoDays(-1);
      else if (groupKey === 'upcoming') dueDate = shiftIsoDays(1);
      else if (groupKey === 'no_date') dueDate = undefined;
    } else if (activeGroupBy === 'workstream') {
      workstreamId = groupKey === '__none__' ? undefined : groupKey;
    } else if (activeGroupBy === 'project') {
      projectId = groupKey === '__none__' ? undefined : groupKey;
      if (projectId) {
        workstreamId = activeProjects.find((p) => p.id === projectId)?.workstreamId;
      }
    }

    let customFieldValues: Record<string, WorkCustomFieldValue> | undefined;
    if (
      typeof activeGroupBy === 'string' &&
      activeGroupBy.startsWith('cf:') &&
      groupKey !== '__unset__'
    ) {
      const cfId = activeGroupBy.slice(3);
      const cf = scopedCustomFields.find((f) => f.id === cfId);
      if (cf) {
        if (cf.type === 'checkbox') {
          customFieldValues = { [cf.id]: groupKey === 'true' };
        } else if (cf.type === 'dropdown' || cf.type === 'text' || cf.type === 'phone_url') {
          customFieldValues = { [cf.id]: groupKey };
        } else if (cf.type === 'money' || cf.type === 'number') {
          const parsed = Number(groupKey);
          if (Number.isFinite(parsed)) customFieldValues = { [cf.id]: parsed };
        }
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
      ...(description ? { description } : {}),
      priority,
      status,
      startDate,
      dueDate,
      assignedUserId,
      tags,
      isFavorite,
      isCompleted: status === 'DONE',
      completedAt: status === 'DONE' ? now : undefined,
      projectId,
      workstreamId,
      sourceType: projectId ? 'project' : 'manual',
      boardOrder: maxOrder + 1000,
      ...(customFieldValues ? { customFieldValues } : {}),
      createdAt: now,
      updatedAt: now,
    };

    try {
      const created = await persistWorkTask(newTask, { isCreate: true });
      if (!created) return;
      if (openInDetails) {
        setSelectedTaskId(newTask.id);
      }
      if (pendingFiles && pendingFiles.length > 0) {
        void uploadStagedFilesForNewTask(newTask, pendingFiles, activeSharedBundle);
      }
      if (!isSharedView && status === 'WAITING' && !openInDetails) {
        setWaitingPromptTaskId(newTask.id);
      }
    } catch (err) {
      console.error('Failed to quick add task:', err);
      appFeedback.notify({
        type: 'error',
        dir: workspaceDir,
        title: workspaceDir === 'rtl' ? 'تعذر إضافة المهمة' : 'Failed to add task',
      });
    }
  };

  const uploadStagedFilesForNewTask = async (
    task: LifeTask,
    files: File[],
    targetBundle: SharedWorkBundle | null = activeSharedBundle
  ) => {
    const ownerId = targetBundle?.grant.invitedByUserId ?? authUser?.id ?? '';
    if (!ownerId) {
      appFeedback.notify({
        type: 'warning',
        dir: workspaceDir,
        title:
          workspaceDir === 'rtl'
            ? 'سجّل الدخول لرفع الصور المرفقة'
            : 'Sign in to upload attached images',
      });
      return;
    }
    const seenHashes = new Set<string>();
    const existingNames: string[] = [];
    const uploaded: TaskAttachment[] = [];
    for (const file of files) {
      const contentHash = await computeFileContentHash(file).catch(() => undefined);
      if (contentHash) {
        if (seenHashes.has(contentHash)) continue;
        seenHashes.add(contentHash);
      }
      const res = await uploadTaskAttachment(ownerId, task.id, file, {
        taskTitle: task.title,
        existingNames,
        contentHash,
      });
      if (res.attachment) {
        existingNames.push(res.attachment.name);
        uploaded.push(res.attachment);
      } else if (res.error) {
        appFeedback.notify({
          type: 'error',
          dir: workspaceDir,
          title: workspaceDir === 'rtl' ? 'تعذر رفع الصورة' : 'Image upload failed',
          description: res.error,
        });
      }
    }
    if (uploaded.length > 0) {
      const latestTask = targetBundle
        ? sharedBundlesRef.current
            .find((b) => b.grant.id === targetBundle.grant.id)
            ?.tasks.find((t) => t.id === task.id) ?? task
        : tasksRef.current.find((t) => t.id === task.id) ?? task;
      const existingAttachments = latestTask.attachments ?? [];
      const hasExistingCover = existingAttachments.some((a) => a.isCover);
      const withCover = uploaded.map((att, idx) =>
        !hasExistingCover && idx === 0 && isImageMimeType(att.mimeType)
          ? { ...att, isCover: true }
          : att
      );
      const mergedAttachments = [...existingAttachments, ...withCover];
      const updatedTask: LifeTask = {
        ...latestTask,
        attachments: mergedAttachments,
        updatedAt: new Date().toISOString(),
      };
      const saved = await persistWorkTask(
        updatedTask,
        { patch: { attachments: mergedAttachments } },
        targetBundle
      );
      if (saved) {
        appFeedback.success(
          workspaceDir === 'rtl'
            ? `تم رفع ${withCover.length} صورة للمهمة`
            : `Uploaded ${withCover.length} image(s) to task`
        );
      }
    }
  };

  const handleQuickCaptureSubmit = async (payload: QuickCaptureSubmitPayload) => {
    if (isSharedReadOnly) return;
    const now = new Date().toISOString();
    const projectId = payload.projectId ?? defaultTaskProjectId;
    const workstreamId =
      payload.workstreamId ??
      (projectId ? activeProjects.find((p) => p.id === projectId)?.workstreamId : undefined) ??
      defaultTaskWorkstreamId;
    const newTask: LifeTask = {
      id: `task_work_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      spaceId: 'work',
      title: payload.title,
      ...(payload.description ? { description: payload.description } : {}),
      priority: payload.priority ?? 'medium',
      status: scope.type === 'waiting' ? 'WAITING' : 'TODO',
      startDate: payload.startDate,
      dueDate: payload.dueDate ?? (scope.type === 'today' ? getLocalDateString() : undefined),
      tags: payload.tags && payload.tags.length > 0 ? payload.tags : undefined,
      isFavorite: scope.type === 'favorites' ? true : undefined,
      isCompleted: false,
      projectId,
      workstreamId,
      sourceType: projectId ? 'project' : 'manual',
      boardOrder: Date.now(),
      createdAt: now,
      updatedAt: now,
    };
    const ok = await persistWorkTask(newTask, { isCreate: true });
    if (ok) {
      if (payload.openInDetails) {
        setSelectedTaskId(newTask.id);
      }
      if (payload.pendingFiles && payload.pendingFiles.length > 0) {
        void uploadStagedFilesForNewTask(newTask, payload.pendingFiles, activeSharedBundle);
      }
      appFeedback.success(workspaceDir === 'rtl' ? 'تم حفظ المهمة' : 'Task captured');
      if (!isSharedView && newTask.status === 'WAITING' && !payload.openInDetails) {
        setWaitingPromptTaskId(newTask.id);
      }
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    const ctx = resolveTaskContext(taskId);
    if (!ctx || ctx.readOnly) return;
    const target = ctx.task;
    const targetBundle = ctx.bundle;
    if (targetBundle) {
      // Defer Storage file deletion so Ctrl+Z Undo can cleanly restore attachment metadata
      const ok = await deleteSharedWorkTask(
        targetBundle.grant.invitedByUserId,
        taskId
      );
      if (!ok) {
        appFeedback.notify({
          type: 'error',
          dir: workspaceDir,
          title: workspaceDir === 'rtl' ? 'تعذر حذف المهمة المشتركة' : 'Failed to delete shared task',
        });
        return;
      }
      pushUndo({
        kind: 'delete_tasks',
        labelEn: `Delete "${target.title}"`,
        labelAr: `حذف "${target.title}"`,
        isSharedScope: true,
        ownerUserId: targetBundle.grant.invitedByUserId,
        deletedTasks: [target],
      });
      const grantId = targetBundle.grant.id;
      setSharingState((prev) => ({
        ...prev,
        sharedBundles: prev.sharedBundles.map((bundle) =>
          bundle.grant.id === grantId
            ? { ...bundle, tasks: bundle.tasks.filter((t) => t.id !== taskId) }
            : bundle
        ),
      }));
      closeTaskWindow(taskId);
      appFeedback.notify({
        type: 'success',
        dir: workspaceDir,
        title: workspaceDir === 'rtl' ? 'تم حذف المهمة' : 'Task deleted',
        actionLabel: workspaceDir === 'rtl' ? 'تراجع (Ctrl+Z)' : 'Undo',
        onAction: () => void handleUndo(),
      });
      return;
    }
    pushUndo({
      kind: 'delete_tasks',
      labelEn: `Delete "${target.title}"`,
      labelAr: `حذف "${target.title}"`,
      isSharedScope: false,
      deletedTasks: [target],
    });
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    await deleteTask(taskId, { skipAttachmentCleanup: true });
    bumpCalendarRefresh();
    if (selectedTaskId === taskId) setSelectedTaskId(null);
    appFeedback.notify({
      type: 'success',
      dir: workspaceDir,
      title: workspaceDir === 'rtl' ? 'تم حذف المهمة' : 'Task deleted',
      actionLabel: workspaceDir === 'rtl' ? 'تراجع (Ctrl+Z)' : 'Undo',
      onAction: () => void handleUndo(),
    });
  };

  // Workspace-level Undo handler (Ctrl+Z / Cmd+Z)
  const handleUndo = useCallback(async () => {
    const { entry, rest } = popUndoEntry(undoStackRef.current);
    if (!entry) return;
    setUndoStack(rest);
    const isRtl = workspaceDir === 'rtl';

    try {
      if (entry.kind === 'patch_tasks') {
        if (entry.statusOverrideRollback && entry.statusOverrideRollback.length > 0) {
          for (const item of entry.statusOverrideRollback) {
            if (item.prevStatusId) setTaskCustomStatus(item.taskId, item.prevStatusId);
            else clearTaskCustomStatus(item.taskId);
          }
          refreshStatusStore();
        }
        if (entry.isSharedScope && entry.ownerUserId) {
          await batchUpsertSharedWorkTasks(entry.ownerUserId, entry.previousTasks);
          await loadSharing(true);
        } else {
          await saveTasksBatch(entry.previousTasks);
          setTasks((prev) => {
            const byId = new Map(entry.previousTasks.map((t) => [t.id, t]));
            return prev.map((t) => byId.get(t.id) ?? t);
          });
          bumpCalendarRefresh();
        }
        appFeedback.success(isRtl ? `تم التراجع عن: ${entry.labelAr}` : `Undid: ${entry.labelEn}`);
      } else if (entry.kind === 'delete_tasks') {
        if (entry.isSharedScope && entry.ownerUserId) {
          await batchUpsertSharedWorkTasks(entry.ownerUserId, entry.deletedTasks);
          await loadSharing(true);
        } else {
          await saveTasksBatch(entry.deletedTasks);
          await loadData();
          bumpCalendarRefresh();
        }
        appFeedback.success(isRtl ? `تم استرجاع: ${entry.labelAr}` : `Restored: ${entry.labelEn}`);
      } else if (entry.kind === 'create_tasks') {
        if (entry.isSharedScope && entry.ownerUserId) {
          await batchDeleteSharedWorkTasks(entry.ownerUserId, entry.createdTaskIds);
          await loadSharing(true);
        } else {
          await deleteTasksBatch(entry.createdTaskIds, { skipAttachmentCleanup: true });
          await loadData();
          bumpCalendarRefresh();
        }
        appFeedback.success(isRtl ? `تم التراجع عن: ${entry.labelAr}` : `Undid: ${entry.labelEn}`);
      }
    } catch {
      appFeedback.notify({
        type: 'error',
        dir: workspaceDir,
        title: isRtl ? 'تعذر التراجع عن العملية' : 'Could not undo action',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceDir]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      if (e.code !== 'KeyZ' && e.key.toLowerCase() !== 'z') return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;
      if (undoStackRef.current.length === 0) return;
      e.preventDefault();
      void handleUndo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo]);

  // Bulk mutation helpers (Table & List views)
  const selectedTasksList = useMemo(
    () => activeTasks.filter((t) => selectedTaskIds.has(t.id)),
    [activeTasks, selectedTaskIds]
  );

  const selectedAttachmentsList = useMemo(
    () => selectedTasksList.flatMap((t) => t.attachments ?? []),
    [selectedTasksList]
  );

  const handleBulkCopyForAi = async () => {
    if (selectedTasksList.length === 0) return;
    const statusLabelMap = new Map(activeScopeStatuses.map((s) => [s.id, s.label]));
    const taskById = new Map(activeTasks.map((t) => [t.id, t]));

    const buildMd = async () => {
      const contexts = await Promise.all(
        selectedTasksList.map(async (task) => {
          const project = task.projectId ? projectMap.get(task.projectId) : undefined;
          const folder = project?.folderId
            ? activeFolders.find((f) => f.id === project.folderId)
            : undefined;
          const wsId = task.workstreamId || project?.workstreamId || folder?.workstreamId;
          const workstream = wsId ? activeWorkstreams.find((w) => w.id === wsId) : undefined;
          const statusKey = statusStore.taskOverrides[task.id] || task.status || 'TODO';
          const statusLabel = statusLabelMap.get(statusKey) || statusKey;
          const blockedByTasks = (task.dependsOnTaskIds ?? [])
            .map((id) => taskById.get(id))
            .filter((x): x is LifeTask => Boolean(x));
          const blockingTasks = activeTasks.filter((t) =>
            (t.dependsOnTaskIds ?? []).includes(task.id)
          );
          const attachmentUrls: Record<string, string | null> = {};
          const atts = task.attachments ?? [];
          if (atts.length > 0) {
            await Promise.all(
              atts.map(async (att) => {
                attachmentUrls[att.id] = await getAttachmentSignedUrl(att.storagePath);
              })
            );
          }
          return {
            task,
            workstream,
            folder,
            project,
            statusLabel,
            blockedByTasks,
            blockingTasks,
            attachmentUrls,
          };
        })
      );
      return formatTasksBulkForAiPrompt(contexts);
    };

    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const blobPromise = buildMd().then((md) => new Blob([md], { type: 'text/plain' }));
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blobPromise })]);
      } else {
        const md = await buildMd();
        await navigator.clipboard.writeText(md);
      }
      appFeedback.success(
        workspaceDir === 'rtl'
          ? `تم نسخ ${selectedTasksList.length} مهام للـ AI`
          : `Copied ${selectedTasksList.length} tasks for AI`
      );
    } catch (err) {
      console.error('Bulk copy for AI failed:', err);
      appFeedback.error(workspaceDir === 'rtl' ? 'تعذر النسخ للحافظة' : 'Could not copy to clipboard');
    }
  };

  const handleBulkDownloadAttachments = async () => {
    if (selectedAttachmentsList.length === 0) return;
    const { succeeded, failed } = await downloadAllTaskAttachments(selectedAttachmentsList);
    if (failed === 0) {
      appFeedback.success(
        workspaceDir === 'rtl'
          ? `تم تحميل ${succeeded} ملفات`
          : `Downloaded ${succeeded} files`
      );
    } else {
      appFeedback.warning(
        workspaceDir === 'rtl'
          ? `تم تحميل ${succeeded} وفشل ${failed}`
          : `Downloaded ${succeeded}, ${failed} failed`
      );
    }
  };

  const handleBulkDownloadAttachmentsZip = async () => {
    if (selectedAttachmentsList.length === 0) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const { succeeded, failed } = await downloadAttachmentsAsZip(
      selectedAttachmentsList,
      `work-attachments-${dateStamp}.zip`
    );
    if (succeeded === 0) {
      appFeedback.notify({
        type: 'error',
        dir: workspaceDir,
        title:
          workspaceDir === 'rtl'
            ? 'تعذر تجهيز ملف ZIP للمرفقات'
            : 'Could not create ZIP archive',
      });
    } else if (failed === 0) {
      appFeedback.success(
        workspaceDir === 'rtl'
          ? `تم تحميل ملف ZIP (${succeeded} ملفات)`
          : `Downloaded ZIP (${succeeded} files)`
      );
    } else {
      appFeedback.warning(
        workspaceDir === 'rtl'
          ? `تم تضمين ${succeeded} ملفات في ZIP وفشل ${failed}`
          : `Packed ${succeeded} files into ZIP, ${failed} failed`
      );
    }
  };

  const runBulkPatch = async (
    patch: Partial<LifeTask>,
    labelEn: string,
    labelAr: string
  ) => {
    if (isSharedReadOnly || selectedTasksList.length === 0) return;
    const prevSnapshot = selectedTasksList;
    const now = new Date().toISOString();
    const updated = selectedTasksList.map((t) => ({ ...t, ...patch, updatedAt: now }));

    if (activeSharedBundle) {
      const ownerId = activeSharedBundle.grant.invitedByUserId;
      const res = await batchUpdateSharedWorkTasks(ownerId, selectedTasksList, patch);
      if (!res.success) {
        appFeedback.notify({
          type: 'error',
          dir: workspaceDir,
          title: res.error || (workspaceDir === 'rtl' ? 'تعذر تحديث المهام المشتركة' : 'Failed to update shared tasks'),
        });
        return;
      }
      const grantId = activeSharedBundle.grant.id;
      const byId = new Map(updated.map((t) => [t.id, t]));
      setSharingState((prev) => ({
        ...prev,
        sharedBundles: prev.sharedBundles.map((b) =>
          b.grant.id === grantId ? { ...b, tasks: b.tasks.map((t) => byId.get(t.id) ?? t) } : b
        ),
      }));
    } else {
      await saveTasksBatch(updated);
      const byId = new Map(updated.map((t) => [t.id, t]));
      setTasks((prev) => prev.map((t) => byId.get(t.id) ?? t));
      bumpCalendarRefresh();
    }

    pushUndo({
      kind: 'patch_tasks',
      labelEn,
      labelAr,
      isSharedScope: Boolean(activeSharedBundle),
      ownerUserId: activeSharedBundle?.grant.invitedByUserId,
      previousTasks: prevSnapshot,
    });
    setSelectedTaskIds(new Set());
    appFeedback.notify({
      type: 'success',
      dir: workspaceDir,
      title: workspaceDir === 'rtl' ? labelAr : labelEn,
      actionLabel: workspaceDir === 'rtl' ? 'تراجع (Ctrl+Z)' : 'Undo',
      onAction: () => void handleUndo(),
    });
  };

  const handleBulkStatus = async (customStatus: WorkCustomStatus) => {
    const statusOverrideRollback = selectedTasksList.map((t) => ({
      taskId: t.id,
      prevStatusId: statusStore.taskOverrides[t.id],
    }));
    const prevSnapshot = selectedTasksList;
    for (const t of selectedTasksList) setTaskCustomStatus(t.id, customStatus.id);
    refreshStatusStore();
    const isClosed = customStatus.category === 'closed';
    const patch: Partial<LifeTask> = {
      status: customStatus.coreStatus,
      isCompleted: isClosed,
      completedAt: isClosed ? new Date().toISOString() : undefined,
    };
    const labelEn = `Set status to ${customStatus.label} (${prevSnapshot.length})`;
    const labelAr = `تغيير الحالة إلى ${customStatus.label} (${prevSnapshot.length})`;
    const now = new Date().toISOString();
    const updated = prevSnapshot.map((t) => ({ ...t, ...patch, updatedAt: now }));
    if (activeSharedBundle) {
      const res = await batchUpdateSharedWorkTasks(activeSharedBundle.grant.invitedByUserId, prevSnapshot, patch);
      if (!res.success) {
        appFeedback.notify({
          type: 'error',
          dir: workspaceDir,
          title: res.error || (workspaceDir === 'rtl' ? 'تعذر تحديث المهام المشتركة' : 'Failed to update shared tasks'),
        });
        return;
      }
      const grantId = activeSharedBundle.grant.id;
      const byId = new Map(updated.map((t) => [t.id, t]));
      setSharingState((prev) => ({
        ...prev,
        sharedBundles: prev.sharedBundles.map((b) =>
          b.grant.id === grantId ? { ...b, tasks: b.tasks.map((t) => byId.get(t.id) ?? t) } : b
        ),
      }));
    } else {
      await saveTasksBatch(updated);
      const byId = new Map(updated.map((t) => [t.id, t]));
      setTasks((prev) => prev.map((t) => byId.get(t.id) ?? t));
      bumpCalendarRefresh();
    }
    pushUndo({
      kind: 'patch_tasks',
      labelEn,
      labelAr,
      isSharedScope: Boolean(activeSharedBundle),
      ownerUserId: activeSharedBundle?.grant.invitedByUserId,
      previousTasks: prevSnapshot,
      statusOverrideRollback,
    });
    setSelectedTaskIds(new Set());
    appFeedback.notify({
      type: 'success',
      dir: workspaceDir,
      title: workspaceDir === 'rtl' ? labelAr : labelEn,
      actionLabel: workspaceDir === 'rtl' ? 'تراجع (Ctrl+Z)' : 'Undo',
      onAction: () => void handleUndo(),
    });
  };

  // Merge per-task values (for Tags / Assignees) so existing items are never silently wiped
  const runBulkPerTaskUpdate = async (
    transform: (task: LifeTask) => LifeTask,
    labelEn: string,
    labelAr: string
  ) => {
    if (isSharedReadOnly || selectedTasksList.length === 0) return;
    const prevSnapshot = selectedTasksList;
    const now = new Date().toISOString();
    const updated = prevSnapshot.map((t) => ({ ...transform(t), updatedAt: now }));

    if (activeSharedBundle) {
      const res = await batchUpsertSharedWorkTasks(activeSharedBundle.grant.invitedByUserId, updated);
      if (!res.success) {
        appFeedback.notify({
          type: 'error',
          dir: workspaceDir,
          title: res.error || (workspaceDir === 'rtl' ? 'تعذر تحديث المهام المشتركة' : 'Failed to update shared tasks'),
        });
        return;
      }
      const grantId = activeSharedBundle.grant.id;
      const byId = new Map(updated.map((t) => [t.id, t]));
      setSharingState((prev) => ({
        ...prev,
        sharedBundles: prev.sharedBundles.map((b) =>
          b.grant.id === grantId ? { ...b, tasks: b.tasks.map((t) => byId.get(t.id) ?? t) } : b
        ),
      }));
    } else {
      await saveTasksBatch(updated);
      const byId = new Map(updated.map((t) => [t.id, t]));
      setTasks((prev) => prev.map((t) => byId.get(t.id) ?? t));
      bumpCalendarRefresh();
    }

    pushUndo({
      kind: 'patch_tasks',
      labelEn,
      labelAr,
      isSharedScope: Boolean(activeSharedBundle),
      ownerUserId: activeSharedBundle?.grant.invitedByUserId,
      previousTasks: prevSnapshot,
    });
    setSelectedTaskIds(new Set());
    appFeedback.notify({
      type: 'success',
      dir: workspaceDir,
      title: workspaceDir === 'rtl' ? labelAr : labelEn,
      actionLabel: workspaceDir === 'rtl' ? 'تراجع (Ctrl+Z)' : 'Undo',
      onAction: () => void handleUndo(),
    });
  };

  const handleBulkAssignees = async (ids: string[]) => {
    const lookup = new Map(assigneeOptions.map((o) => [o.id, o]));
    const addedPeople = ids
      .filter((id) => id !== '__unassigned__')
      .map((id) => {
        const opt = lookup.get(id);
        return opt
          ? { id: opt.id, name: opt.label, avatarUrl: opt.avatarUrl, isExternal: opt.isExternal }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    if (addedPeople.length === 0) return;
    await runBulkPerTaskUpdate(
      (task) => {
        const existing = resolveTaskAssignees(task, lookup);
        return { ...task, ...buildTaskAssigneePatch([...existing, ...addedPeople]) };
      },
      `Added assignees (${selectedTasksList.length})`,
      `إضافة مسؤولين (${selectedTasksList.length})`
    );
  };

  const handleBulkMove = async (locationKey: string) => {
    if (locationKey === 'unassigned') {
      await runBulkPatch(
        { projectId: undefined, workstreamId: undefined, sourceType: 'manual' },
        `Moved ${selectedTasksList.length} tasks to Unassigned`,
        `نقل ${selectedTasksList.length} مهام إلى بدون تصنيف`
      );
      return;
    }
    if (locationKey.startsWith('ws:')) {
      const wsId = locationKey.slice(3);
      await runBulkPatch(
        { workstreamId: wsId, projectId: undefined, sourceType: 'manual' },
        `Moved ${selectedTasksList.length} tasks`,
        `نقل ${selectedTasksList.length} مهام`
      );
      return;
    }
    if (locationKey.startsWith('proj:')) {
      const projId = locationKey.slice(5);
      const proj = activeProjects.find((p) => p.id === projId);
      await runBulkPatch(
        { projectId: projId, workstreamId: proj?.workstreamId, sourceType: 'project' },
        `Moved ${selectedTasksList.length} tasks`,
        `نقل ${selectedTasksList.length} مهام`
      );
    }
  };

  const handleBulkDuplicate = async () => {
    if (isSharedReadOnly || selectedTasksList.length === 0) return;
    const capped = selectedTasksList.slice(0, 50);
    const now = new Date().toISOString();
    const clones: LifeTask[] = capped.map((existing, idx) => ({
      ...existing,
      id: `task_work_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
      title: `${existing.title} (${workspaceDir === 'rtl' ? 'نسخة' : 'copy'})`,
      attachments: [],
      isFavorite: false,
      focusSessions: [],
      actualMinutes: 0,
      boardOrder: (existing.boardOrder ?? 0) + 500 + idx * 10,
      createdAt: now,
      updatedAt: now,
    }));

    if (activeSharedBundle) {
      const ownerId = activeSharedBundle.grant.invitedByUserId;
      const res = await batchUpsertSharedWorkTasks(ownerId, clones);
      if (!res.success) {
        appFeedback.notify({
          type: 'error',
          dir: workspaceDir,
          title: res.error || (workspaceDir === 'rtl' ? 'تعذر نسخ المهام المشتركة' : 'Failed to duplicate shared tasks'),
        });
        return;
      }
      await loadSharing(true);
    } else {
      await saveTasksBatch(clones);
      setTasks((prev) => [...prev, ...clones]);
      bumpCalendarRefresh();
    }

    pushUndo({
      kind: 'create_tasks',
      labelEn: `Duplicate ${clones.length} tasks`,
      labelAr: `نسخ ${clones.length} مهام`,
      isSharedScope: Boolean(activeSharedBundle),
      ownerUserId: activeSharedBundle?.grant.invitedByUserId,
      createdTaskIds: clones.map((c) => c.id),
    });
    setSelectedTaskIds(new Set());
    appFeedback.notify({
      type: 'success',
      dir: workspaceDir,
      title:
        workspaceDir === 'rtl'
          ? `تم نسخ ${clones.length} مهام`
          : `Duplicated ${clones.length} tasks`,
      actionLabel: workspaceDir === 'rtl' ? 'تراجع (Ctrl+Z)' : 'Undo',
      onAction: () => void handleUndo(),
    });
  };

  const handleBulkDelete = async () => {
    if (isSharedReadOnly || selectedTasksList.length === 0) return;
    const ids = selectedTasksList.map((t) => t.id);
    const snapshot = selectedTasksList;

    if (activeSharedBundle) {
      const ownerId = activeSharedBundle.grant.invitedByUserId;
      const res = await batchDeleteSharedWorkTasks(ownerId, ids);
      if (!res.success) {
        appFeedback.notify({
          type: 'error',
          dir: workspaceDir,
          title: res.error || (workspaceDir === 'rtl' ? 'تعذر حذف المهام المشتركة' : 'Failed to delete shared tasks'),
        });
        return;
      }
      const grantId = activeSharedBundle.grant.id;
      const idSet = new Set(ids);
      setSharingState((prev) => ({
        ...prev,
        sharedBundles: prev.sharedBundles.map((b) =>
          b.grant.id === grantId ? { ...b, tasks: b.tasks.filter((t) => !idSet.has(t.id)) } : b
        ),
      }));
    } else {
      await deleteTasksBatch(ids, { skipAttachmentCleanup: true });
      const idSet = new Set(ids);
      setTasks((prev) => prev.filter((t) => !idSet.has(t.id)));
      bumpCalendarRefresh();
    }

    pushUndo({
      kind: 'delete_tasks',
      labelEn: `Delete ${snapshot.length} tasks`,
      labelAr: `حذف ${snapshot.length} مهام`,
      isSharedScope: Boolean(activeSharedBundle),
      ownerUserId: activeSharedBundle?.grant.invitedByUserId,
      deletedTasks: snapshot,
    });
    if (selectedTaskId && ids.includes(selectedTaskId)) setSelectedTaskId(null);
    for (const delId of ids) closeTaskWindow(delId);
    setSelectedTaskIds(new Set());
    appFeedback.notify({
      type: 'success',
      dir: workspaceDir,
      title:
        workspaceDir === 'rtl'
          ? `تم حذف ${snapshot.length} مهام`
          : `Deleted ${snapshot.length} tasks`,
      actionLabel: workspaceDir === 'rtl' ? 'تراجع (Ctrl+Z)' : 'Undo',
      onAction: () => void handleUndo(),
    });
  };

  const handleReorderTableRows = async (_groupKey: string, orderedTaskIds: string[]) => {
    if (isSharedReadOnly || orderedTaskIds.length === 0) return;
    const byId = new Map(activeTasks.map((t) => [t.id, t]));
    const prevTasks = orderedTaskIds.map((id) => byId.get(id)).filter((t): t is LifeTask => Boolean(t));
    if (prevTasks.length === 0) return;
    const now = new Date().toISOString();
    const updated = prevTasks.map((t, idx) => ({
      ...t,
      boardOrder: (idx + 1) * 1000,
      updatedAt: now,
    }));

    if (activeSharedBundle) {
      const ownerId = activeSharedBundle.grant.invitedByUserId;
      const res = await batchUpsertSharedWorkTasks(ownerId, updated);
      if (!res.success) {
        appFeedback.notify({
          type: 'error',
          dir: workspaceDir,
          title: res.error || (workspaceDir === 'rtl' ? 'تعذر حفظ ترتيب الصفوف' : 'Failed to save row order'),
        });
        return;
      }
      const grantId = activeSharedBundle.grant.id;
      const updMap = new Map(updated.map((t) => [t.id, t]));
      setSharingState((prev) => ({
        ...prev,
        sharedBundles: prev.sharedBundles.map((b) =>
          b.grant.id === grantId ? { ...b, tasks: b.tasks.map((t) => updMap.get(t.id) ?? t) } : b
        ),
      }));
    } else {
      await saveTasksBatch(updated);
      const updMap = new Map(updated.map((t) => [t.id, t]));
      setTasks((prev) => prev.map((t) => updMap.get(t.id) ?? t));
    }

    pushUndo({
      kind: 'patch_tasks',
      labelEn: 'Reorder rows',
      labelAr: 'إعادة ترتيب الصفوف',
      isSharedScope: Boolean(activeSharedBundle),
      ownerUserId: activeSharedBundle?.grant.invitedByUserId,
      previousTasks: prevTasks,
    });
  };

  const handleToggleFocus = async (taskId: string) => {
    const ctx = resolveTaskContext(taskId);
    if (ctx?.bundle) {
      appFeedback.info(
        workspaceDir === 'rtl'
          ? 'مؤقت التركيز المحلي متاح للمهام الشخصية فقط'
          : 'Local focus timer is only available for your own tasks'
      );
      return;
    }
    if (activeFocus.focusedTaskId === taskId) {
      await requestStopFocus();
      return;
    }
    await startTaskFocus(taskId);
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
    const ctx = resolveTaskContext(taskId);
    if (!ctx || ctx.readOnly) return;
    const task = ctx.task;
    const next = addSubtask(task, title, new Date(), meta);
    await persistWorkTask(
      next,
      {
        patch: { subtasks: next.subtasks },
        expectedUpdatedAt: task.updatedAt ?? task.createdAt,
      },
      ctx.bundle
    );
  };

  const handleUpdateSubtask = async (
    taskId: string,
    subtaskId: string,
    patch: Partial<TaskSubtask>
  ) => {
    const ctx = resolveTaskContext(taskId);
    if (!ctx || ctx.readOnly) return;
    const task = ctx.task;
    const next = updateSubtask(task, subtaskId, patch);
    await persistWorkTask(
      next,
      {
        patch: { subtasks: next.subtasks },
        expectedUpdatedAt: task.updatedAt ?? task.createdAt,
      },
      ctx.bundle
    );
  };

  const handleToggleSubtask = async (taskId: string, subtaskId: string) => {
    const ctx = resolveTaskContext(taskId);
    if (!ctx || ctx.readOnly) return;
    const task = ctx.task;
    const next = toggleSubtask(task, subtaskId);
    await persistWorkTask(
      next,
      {
        patch: { subtasks: next.subtasks },
        expectedUpdatedAt: task.updatedAt ?? task.createdAt,
      },
      ctx.bundle
    );
  };

  const handleDeleteSubtask = async (taskId: string, subtaskId: string) => {
    const ctx = resolveTaskContext(taskId);
    if (!ctx || ctx.readOnly) return;
    const task = ctx.task;
    const next = deleteSubtask(task, subtaskId);
    await persistWorkTask(
      next,
      {
        patch: { subtasks: next.subtasks },
        expectedUpdatedAt: task.updatedAt ?? task.createdAt,
      },
      ctx.bundle
    );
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
    appFeedback.success(updated.isFavorite ? 'تمت إضافة المساحة للمفضلة' : 'تمت إزالة المساحة من المفضلة');
  };

  const handleRenameWorkstream = async (wsId: string, name: string) => {
    const ws = workstreams.find((w) => w.id === wsId);
    if (!ws || ws.name === name) return;
    const updated = { ...ws, name };
    setWorkstreams((prev) => prev.map((w) => (w.id === wsId ? updated : w)));
    await saveWorkstream(updated);
    appFeedback.success('تم إعادة تسمية المساحة');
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
      appFeedback.error('تعذر تكرار المساحة');
      return;
    }
    await loadData();
    bumpCalendarRefresh();
    appFeedback.success(`تم تكرار المساحة "${cloned.name}"`);
  };

  const handleToggleArchiveWorkstream = async (wsId: string, archived: boolean) => {
    await archiveWorkstream(wsId, archived);
    if (archived && !showArchived && scope.type === 'workstream' && scope.workstreamId === wsId) {
      handleSelectScope({ type: 'all' });
    }
    await loadData();
    bumpCalendarRefresh();
    appFeedback.success(archived ? 'تمت أرشفة المساحة' : 'تمت استعادة المساحة');
  };

  const handleDeleteWorkstream = async (id: string) => {
    await deleteWorkstream(id);
    if (scope.type === 'workstream' && scope.workstreamId === id) {
      handleSelectScope({ type: 'all' });
    }
    await loadData();
    bumpCalendarRefresh();
    appFeedback.success('تم حذف المساحة');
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
    appFeedback.success(nextFav ? 'Folder added to favorites' : 'Folder removed from favorites');
  };

  const handleRenameFolder = async (folderId: string, name: string) => {
    const folder = folders.find((f) => f.id === folderId);
    if (!folder || folder.name === name) return;
    setFolders((prev) => prev.map((f) => (f.id === folderId ? { ...f, name } : f)));
    await saveWorkFolder({ ...folder, name });
    appFeedback.success('Folder renamed');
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
    appFeedback.success('Folder moved');
  };

  const handleReorderWorkstreams = async (orderedIds: string[]) => {
    const orderMap = new Map(orderedIds.map((id, idx) => [id, (idx + 1) * 1000]));
    const updatedList = workstreams
      .map((ws) => ({ ...ws, sortOrder: orderMap.get(ws.id) ?? ws.sortOrder }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    setWorkstreams(updatedList);
    try {
      await Promise.all(
        updatedList
          .filter((ws) => {
            const prev = workstreams.find((p) => p.id === ws.id);
            return prev && prev.sortOrder !== ws.sortOrder;
          })
          .map((ws) => saveWorkstream(ws))
      );
    } catch (err) {
      console.error('Failed to reorder spaces:', err);
      appFeedback.error('تعذر حفظ ترتيب المساحات');
      await loadData();
    }
  };

  const handleReorderOrMoveFolder = async (
    folderId: string,
    targetWorkstreamId: string,
    orderedFolderIdsInTarget: string[]
  ) => {
    const existing = folders.find((f) => f.id === folderId);
    if (!existing) return;
    const orderMap = new Map(orderedFolderIdsInTarget.map((id, idx) => [id, (idx + 1) * 1000]));
    const nextFolders = folders
      .map((f) => {
        if (f.id === folderId) {
          return {
            ...f,
            workstreamId: targetWorkstreamId,
            sortOrder: orderMap.get(f.id) ?? f.sortOrder,
          };
        }
        if (orderMap.has(f.id)) {
          return { ...f, sortOrder: orderMap.get(f.id)! };
        }
        return f;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
    setFolders(nextFolders);
    try {
      await Promise.all(
        nextFolders
          .filter((f) => {
            const prev = folders.find((p) => p.id === f.id);
            return (
              prev &&
              (prev.workstreamId !== f.workstreamId || prev.sortOrder !== f.sortOrder)
            );
          })
          .map((f) => saveWorkFolder(f))
      );
      if (existing.workstreamId !== targetWorkstreamId) {
        bumpCalendarRefresh();
        appFeedback.success('Folder moved');
      }
    } catch (err) {
      console.error('Failed to move/reorder folder:', err);
      appFeedback.error('تعذر نقل أو ترتيب المجلد');
      await loadData();
    }
  };

  const handleReorderOrMoveProject = async (
    projectId: string,
    targetWorkstreamId: string | undefined,
    targetFolderId: string | null,
    orderedProjectIds: string[]
  ) => {
    const existing = projects.find((p) => p.id === projectId);
    if (!existing) return;
    saveProjectOrderIds(orderedProjectIds);
    const orderIdx = new Map(orderedProjectIds.map((id, i) => [id, i]));
    const movedLocation =
      existing.workstreamId !== targetWorkstreamId ||
      (existing.folderId ?? null) !== targetFolderId;
    setProjects((prev) =>
      prev
        .map((p) =>
          p.id === projectId
            ? { ...p, workstreamId: targetWorkstreamId, folderId: targetFolderId }
            : p
        )
        .sort(
          (a, b) =>
            (orderIdx.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
            (orderIdx.get(b.id) ?? Number.MAX_SAFE_INTEGER)
        )
    );
    if (movedLocation) {
      await handleMoveProjectToLocation(projectId, targetWorkstreamId, targetFolderId);
    }
  };

  const handleDuplicateFolder = async (folderId: string) => {
    const cloned = await duplicateWorkFolder(folderId);
    if (!cloned) {
      appFeedback.error('تعذر تكرار المجلد');
      return;
    }
    await loadData();
    appFeedback.success(`Duplicated "${cloned.name}"`);
  };

  const handleToggleArchiveFolder = async (folderId: string, archived: boolean) => {
    await archiveWorkFolder(folderId, archived);
    if (archived && !showArchived && scope.type === 'folder' && scope.folderId === folderId) {
      handleSelectScope({ type: 'all' });
    }
    await loadData();
    appFeedback.success(archived ? 'Folder archived' : 'Folder restored');
  };

  const handleDeleteFolder = async (folderId: string) => {
    await deleteWorkFolder(folderId);
    if (scope.type === 'folder' && scope.folderId === folderId) {
      handleSelectScope({ type: 'all' });
    }
    await loadData();
    appFeedback.success('Folder deleted');
  };

  // ============================================================================
  // SHARING HANDLERS
  // ============================================================================
  const handleRespondShareGrant = async (grantId: string, accept: boolean) => {
    const ok = await respondToWorkShareGrant(grantId, accept);
    if (ok) {
      appFeedback.success(accept ? 'Invitation accepted' : 'Invitation declined');
      await loadSharing();
    } else {
      appFeedback.error('Could not respond to invitation');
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
    } else if (!isSharedView) {
      setShareTarget({
        kind: 'workspace',
        id: 'work',
        name: workspaceDir === 'rtl' ? 'مساحة العمل بالكامل' : 'Whole Workspace',
        color: '#5e6ad2',
        includeChildren: true,
      });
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

  shortcutDispatchRef.current = (action: WorkShortcutAction) => {
    const isRtl = workspaceDir === 'rtl';
    switch (action) {
      case 'toggle_help':
        setShortcutsHelpOpen((prev) => !prev);
        break;
      case 'toggle_sidebar':
        handleToggleSidebar();
        break;
      case 'view_list':
        handleChangeViewMode('list');
        break;
      case 'view_board':
        handleChangeViewMode('board');
        break;
      case 'view_table':
        handleChangeViewMode('table');
        break;
      case 'view_calendar':
        handleChangeViewMode('calendar');
        break;
      case 'view_gantt':
        handleChangeViewMode('gantt');
        break;
      case 'view_dashboard':
        handleChangeViewMode('dashboard');
        break;
      case 'scope_all':
        handleSelectScope({ type: 'all' });
        break;
      case 'scope_daily_plan':
        handleSelectScope({ type: 'daily_plan' });
        break;
      case 'toggle_active_task_daily_plan':
        if (desktopActiveWindow) {
          void handleToggleTaskDailyPlan(desktopActiveWindow.taskId);
        }
        break;
      case 'toggle_queue':
        handleToggleExecutionQueue();
        break;
      case 'new_task':
        if (isSharedReadOnly) break;
        setNewTaskOverrideScope(null);
        setNewTaskModalOpen(true);
        break;
      case 'quick_capture':
        if (isSharedReadOnly) break;
        setQuickCaptureOpen(true);
        break;
      case 'new_list': {
        if (isSharedView) break;
        setEditingProject(null);
        const wsId =
          scope.type === 'workstream'
            ? scope.workstreamId
            : scope.type === 'folder'
            ? folders.find((f) => f.id === scope.folderId)?.workstreamId
            : scope.type === 'project'
            ? projects.find((p) => p.id === scope.projectId)?.workstreamId
            : undefined;
        const fId =
          scope.type === 'folder'
            ? scope.folderId
            : scope.type === 'project'
            ? projects.find((p) => p.id === scope.projectId)?.folderId ?? null
            : null;
        setDefaultProjectWorkstreamId(wsId);
        setDefaultProjectFolderId(fId);
        setProjectModalOpen(true);
        break;
      }
      case 'new_space':
        if (isSharedView) break;
        setEditingWorkstream(null);
        setWorkstreamModalOpen(true);
        break;
      case 'focus_search':
        window.dispatchEvent(new CustomEvent('work:focus-search'));
        break;
      case 'focus_sidebar_search':
        if (!sidebarOpen) handleToggleSidebar();
        requestAnimationFrame(() => {
          window.dispatchEvent(new CustomEvent('work:focus-sidebar-search'));
        });
        break;
      case 'toggle_me_mode':
        setFilters((prev) => {
          const next = !prev.meMode;
          appFeedback.info(
            next
              ? isRtl
                ? 'تم تفعيل وضع «مهامي فقط»'
                : 'Me Mode enabled'
              : isRtl
              ? 'تم إيقاف وضع «مهامي فقط»'
              : 'Me Mode disabled'
          );
          return { ...prev, meMode: next };
        });
        break;
      case 'toggle_completed':
        setFilters((prev) => {
          const next = !prev.showCompleted;
          appFeedback.info(
            next
              ? isRtl
                ? 'إظهار المهام المكتملة'
                : 'Showing completed tasks'
              : isRtl
              ? 'إخفاء المهام المكتملة'
              : 'Hiding completed tasks'
          );
          return { ...prev, showCompleted: next };
        });
        break;
      case 'clear_filters':
        setFilters((prev) => ({
          ...DEFAULT_FILTERS,
          searchQuery: '',
          showCompleted: prev.showCompleted,
        }));
        appFeedback.info(isRtl ? 'تم مسح الفلاتر والبحث' : 'Filters cleared');
        break;
      case 'open_share':
        if (!isSharedView) handleOpenShareForCurrentScope();
        break;
      case 'trigger_sync':
        if (authUser) {
          appFeedback.info(isRtl ? 'جارٍ المزامنة...' : 'Syncing...');
          void triggerSync();
        }
        break;
      case 'toggle_theme':
        onToggleTheme?.();
        break;
      case 'toggle_dir':
        handleToggleWorkspaceDir();
        break;
      case 'toggle_focus_timer':
        if (desktopActiveWindow) {
          void handleToggleFocus(desktopActiveWindow.taskId);
        } else if (focusedTask) {
          void requestStopFocus();
        }
        break;
      case 'toggle_active_task_done':
        if (desktopActiveWindow && !isSharedReadOnly) {
          const activeTask = activeTasks.find((t) => t.id === desktopActiveWindow.taskId);
          if (activeTask) {
            const nextDone = !(activeTask.isCompleted || activeTask.status === 'DONE');
            void handlePatchTask(activeTask.id, {
              status: nextDone ? 'DONE' : 'TODO',
              isCompleted: nextDone,
              completedAt: nextDone ? new Date().toISOString() : undefined,
            });
          }
        }
        break;
      case 'minimize_window':
        if (desktopActiveWindow) minimizeTaskWindow(desktopActiveWindow.taskId);
        break;
      case 'close_top_window':
        if (desktopActiveWindow) {
          closeTaskWindow(desktopActiveWindow.taskId);
        } else if (selectedTaskIds.size > 0) {
          setSelectedTaskIds(new Set());
        }
        break;
      case 'close_all_windows':
        closeAllTaskWindows();
        break;
      case 'cycle_window_prev':
        cycleTaskWindow(-1);
        break;
      case 'cycle_window_next':
        cycleTaskWindow(1);
        break;
      case 'snap_left':
      case 'snap_right':
      case 'snap_up':
      case 'snap_down': {
        if (!desktopActiveWindow) break;
        const handler = windowSnapHandlersRef.current.get(desktopActiveWindow.taskId);
        if (!handler) break;
        const dirMap = {
          snap_left: 'left',
          snap_right: 'right',
          snap_up: 'up',
          snap_down: 'down',
        } as const;
        handler(dirMap[action]);
        break;
      }
    }
  };

  // ============================================================================
  // PROJECT (LIST) MUTATIONS
  // ============================================================================
  const handleToggleFavoriteProject = async (project: LifeProject) => {
    const nextFav = !project.isFavorite;
    setProjects((prev) => prev.map((p) => (p.id === project.id ? { ...p, isFavorite: nextFav } : p)));
    await updateProject(project.id, { isFavorite: nextFav });
    appFeedback.success(nextFav ? 'تمت إضافة المشروع للمفضلة' : 'تمت إزالة المشروع من المفضلة');
  };

  const handleRenameProject = async (projectId: string, title: string) => {
    const project = projects.find((p) => p.id === projectId);
    if (!project || project.title === title) return;
    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, title } : p)));
    await updateProject(projectId, { title });
    appFeedback.success('تم إعادة تسمية المشروع');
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
    appFeedback.success('تم نقل القائمة');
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
      appFeedback.error('تعذر تكرار المشروع');
      return;
    }
    await loadData();
    bumpCalendarRefresh();
    if (truncatedInfo !== null) {
      const info: { total: number; copied: number } = truncatedInfo;
      appFeedback.notify({
        type: 'info',
        dir: workspaceDir,
        title: `تم تكرار المشروع ونسخ أول ${info.copied} من أصل ${info.total} مهمة (بدون المرفقات) لحماية سرعة المزامنة.`,
      });
    } else {
      appFeedback.success(includeTasks ? 'تم تكرار المشروع مع مهامه (بدون المرفقات)' : 'تم تكرار المشروع فارغاً');
    }
  };

  const handleToggleArchiveProject = async (projectId: string, archived: boolean) => {
    await archiveProject(projectId, archived);
    if (archived && !showArchived && scope.type === 'project' && scope.projectId === projectId) {
      handleSelectScope({ type: 'all' });
    }
    await loadData();
    bumpCalendarRefresh();
    appFeedback.success(archived ? 'تمت أرشفة القائمة' : 'تمت استعادة القائمة');
  };

  const handleDeleteProject = async (projectId: string) => {
    await deleteProject(projectId);
    if (scope.type === 'project' && scope.projectId === projectId) {
      handleSelectScope({ type: 'all' });
    }
    await loadData();
    bumpCalendarRefresh();
    appFeedback.success('تم حذف المشروع');
  };

  // ============================================================================
  // TASK CONTEXT MENU & STANDALONE PAGE HANDLERS
  // ============================================================================
  const handleExitStandalone = useCallback(() => {
    setStandaloneTaskMode(false);
    setSelectedTaskId(null);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('task');
    nextParams.delete('standalone');
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams, setSelectedTaskId]);

  const handleOpenTaskMenu = useCallback(
    (task: LifeTask, position: { x: number; y: number }) => {
      setTaskMenuState({ taskId: task.id, position });
    },
    []
  );

  const handleCommitTaskRename = async (taskId: string, nextTitle: string) => {
    setRenamingTaskId(null);
    const trimmed = nextTitle.trim();
    if (!trimmed) return;
    await handlePatchTask(taskId, { title: trimmed });
  };

  const copyTaskText = useCallback(async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      appFeedback.success(workspaceDir === 'rtl' ? `تم نسخ ${label}` : `Copied ${label}`);
    } catch {
      appFeedback.error(workspaceDir === 'rtl' ? 'تعذر النسخ' : 'Copy failed');
    }
  }, [workspaceDir]);

  const handleConvertTaskToList = useCallback(
    async (task: LifeTask) => {
      const parentProject = task.projectId
        ? activeProjects.find((p) => p.id === task.projectId)
        : undefined;
      const wsId = task.workstreamId ?? parentProject?.workstreamId;
      const created = await createWorkProject({
        title: task.title,
        workstreamId: wsId,
        folderId: parentProject?.folderId ?? null,
        color: '#5f55ee',
        steps: [],
        status: 'in_progress',
      });
      const now = new Date().toISOString();
      const subs = task.subtasks ?? [];
      for (let i = 0; i < subs.length; i += 1) {
        const st = subs[i];
        await saveTask({
          id: `task_work_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          spaceId: 'work',
          title: st.title,
          priority: st.priority ?? task.priority ?? 'medium',
          status: st.isCompleted ? 'DONE' : 'TODO',
          isCompleted: st.isCompleted,
          completedAt: st.isCompleted ? now : undefined,
          dueDate: st.dueDate ?? task.dueDate,
          projectId: created.id,
          workstreamId: wsId,
          sourceType: 'project',
          boardOrder: (i + 1) * 1000,
          createdAt: now,
          updatedAt: now,
        });
      }
      await deleteTask(task.id);
      closeTaskWindow(task.id);
      await loadData();
      bumpCalendarRefresh();
      handleSelectScope({ type: 'project', projectId: created.id });
      appFeedback.success(
        workspaceDir === 'rtl' ? `تم تحويل "${task.title}" إلى قائمة` : `Converted "${task.title}" to List`
      );
    },
    [activeProjects, closeTaskWindow, loadData, bumpCalendarRefresh, handleSelectScope, workspaceDir]
  );

  const handleConvertTaskToSubtask = async (task: LifeTask, parentTaskId: string) => {
    const taskCtx = resolveTaskContext(task.id);
    const parentCtx = resolveTaskContext(parentTaskId);
    if (!taskCtx || !parentCtx || taskCtx.readOnly || parentCtx.readOnly) return;
    if (taskCtx.bundle?.grant.invitedByUserId !== parentCtx.bundle?.grant.invitedByUserId) return;
    const parentTask = parentCtx.task;
    if (parentTask.id === task.id) return;
    const updatedParent = addSubtask(parentTask, task.title, new Date(), {
      priority: task.priority,
      dueDate: task.dueDate,
    });
    await persistWorkTask(updatedParent, undefined, parentCtx.bundle);
    if (taskCtx.bundle) {
      await deleteSharedWorkTask(taskCtx.bundle.grant.invitedByUserId, task.id);
      const grantId = taskCtx.bundle.grant.id;
      setSharingState((prev) => ({
        ...prev,
        sharedBundles: prev.sharedBundles.map((bundle) =>
          bundle.grant.id === grantId
            ? { ...bundle, tasks: bundle.tasks.filter((t) => t.id !== task.id) }
            : bundle
        ),
      }));
    } else {
      await deleteTask(task.id);
      await loadData();
    }
    closeTaskWindow(task.id);
    bumpCalendarRefresh();
    appFeedback.success(
      workspaceDir === 'rtl'
        ? `تم إلحاق "${task.title}" كمهمة فرعية`
        : `Converted "${task.title}" to subtask`
    );
  };

  const handleToggleTaskDependency = async (task: LifeTask, dependsOnId: string) => {
    const curr = task.dependsOnTaskIds ?? [];
    const next = curr.includes(dependsOnId)
      ? curr.filter((id) => id !== dependsOnId)
      : [...curr, dependsOnId];
    await handlePatchTask(task.id, { dependsOnTaskIds: next.length > 0 ? next : undefined });
  };

  const handleOpenShareForTask = (task: LifeTask) => {
    if (isSharedView) return;
    if (task.projectId) {
      const p = activeProjects.find((item) => item.id === task.projectId);
      if (p) {
        setShareTarget({ kind: 'project', id: p.id, name: p.title });
        return;
      }
    }
    if (task.workstreamId) {
      const ws = activeWorkstreams.find((item) => item.id === task.workstreamId);
      if (ws) {
        setShareTarget({ kind: 'workstream', id: ws.id, name: ws.name, isPrivate: ws.isPrivate });
        return;
      }
    }
    handleOpenShareForCurrentScope();
  };

  const activeWorkspaceFilterCount = useMemo(() => getActiveFilterCount(filters), [filters]);

  const handleWorkspaceScrollCapture = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      if (
        !isMobile ||
        floatingSearchOpen ||
        selectedTaskId ||
        mobileSidebarOpen ||
        mobileMoreViewsOpen ||
        isKeyboardOpen
      ) {
        return;
      }
      const el = e.target as HTMLElement | null;
      if (!el || el.nodeType !== 1) return;
      // Ignore horizontal-only scrollers (Board/Table horizontal swipe)
      if (el.scrollHeight <= el.clientHeight + 24) return;
      if (lastScrollTargetRef.current !== el) {
        lastScrollTargetRef.current = el;
        lastScrollTopRef.current = el.scrollTop;
        return;
      }
      const top = el.scrollTop;
      if (top < 48) {
        setMobileNavHidden(false);
        lastScrollTopRef.current = top;
        return;
      }
      const delta = top - lastScrollTopRef.current;
      if (Math.abs(delta) < 14) return;
      const now = Date.now();
      if (now - lastNavToggleAtRef.current < 260) {
        lastScrollTopRef.current = top;
        return;
      }
      const nextHidden = delta > 0;
      setMobileNavHidden((prev) => {
        if (prev !== nextHidden) lastNavToggleAtRef.current = now;
        return nextHidden;
      });
      lastScrollTopRef.current = top;
    },
    [
      isMobile,
      floatingSearchOpen,
      selectedTaskId,
      mobileSidebarOpen,
      mobileMoreViewsOpen,
      isKeyboardOpen,
    ]
  );

  const dispatchCalendarAction = useCallback(
    (
      type: 'open-filters' | 'open-customize' | 'open-backlog' | 'go-today' | 'search' | 'add-task',
      query?: string
    ) => {
      window.dispatchEvent(new CustomEvent('work:calendar-action', { detail: { type, query } }));
    },
    []
  );

  const activeMenuTaskCtx = useMemo(
    () => (taskMenuState ? resolveTaskContext(taskMenuState.taskId) : null),
    [taskMenuState, resolveTaskContext]
  );
  const activeTaskForMenu = activeMenuTaskCtx?.task ?? null;

  const collaboratorNames = useMemo(
    () => Object.values(resolvedParticipantNames),
    [resolvedParticipantNames]
  );
  const standaloneCollaboratorNames = useMemo(
    () => Object.values(sharingState.participantNames),
    [sharingState.participantNames]
  );

  // Ref-backed stable callbacks so React.memo views, columns, and cards stay memoized
  const latestCallbacksRef = useRef({
    handlePatchTask,
    handleMoveTask,
    handleQuickAdd,
    handleDeleteTask,
    handleDuplicateTask,
    handleChangeTaskStatus,
    handleToggleFocus,
    handleAddSubtask,
    handleToggleSubtask,
    handleUpdateSubtask,
    handleDeleteSubtask,
    handleCommitTaskRename,
    handleToggleTaskDailyPlan,
  });
  latestCallbacksRef.current = {
    handlePatchTask,
    handleMoveTask,
    handleQuickAdd,
    handleDeleteTask,
    handleDuplicateTask,
    handleChangeTaskStatus,
    handleToggleFocus,
    handleAddSubtask,
    handleToggleSubtask,
    handleUpdateSubtask,
    handleDeleteSubtask,
    handleCommitTaskRename,
    handleToggleTaskDailyPlan,
  };

  const stablePatchTask = useCallback<typeof handlePatchTask>(
    (taskId, patch, promptWaiting) =>
      latestCallbacksRef.current.handlePatchTask(taskId, patch, promptWaiting),
    []
  );
  const stableMoveTask = useCallback<typeof handleMoveTask>(
    (taskId, targetColumnKey, targetIndex) =>
      latestCallbacksRef.current.handleMoveTask(taskId, targetColumnKey, targetIndex),
    []
  );
  const stableQuickAdd = useCallback(
    (payload: QuickAddSubmitPayload | BoardQuickAddPayload) =>
      latestCallbacksRef.current.handleQuickAdd(payload),
    []
  );
  const stableDeleteTask = useCallback<typeof handleDeleteTask>(
    (taskId) => latestCallbacksRef.current.handleDeleteTask(taskId),
    []
  );
  const stableDuplicateTask = useCallback<typeof handleDuplicateTask>(
    (taskId) => latestCallbacksRef.current.handleDuplicateTask(taskId),
    []
  );
  const stableChangeTaskStatus = useCallback<typeof handleChangeTaskStatus>(
    (taskId, customStatus) =>
      latestCallbacksRef.current.handleChangeTaskStatus(taskId, customStatus),
    []
  );
  const stableToggleFocus = useCallback<typeof handleToggleFocus>(
    (taskId) => latestCallbacksRef.current.handleToggleFocus(taskId),
    []
  );
  const stableAddSubtask = useCallback<typeof handleAddSubtask>(
    (taskId, title) => latestCallbacksRef.current.handleAddSubtask(taskId, title),
    []
  );
  const stableToggleSubtask = useCallback<typeof handleToggleSubtask>(
    (taskId, subtaskId) => latestCallbacksRef.current.handleToggleSubtask(taskId, subtaskId),
    []
  );
  const stableUpdateSubtask = useCallback<typeof handleUpdateSubtask>(
    (taskId, subtaskId, patch) =>
      latestCallbacksRef.current.handleUpdateSubtask(taskId, subtaskId, patch),
    []
  );
  const stableDeleteSubtask = useCallback<typeof handleDeleteSubtask>(
    (taskId, subtaskId) => latestCallbacksRef.current.handleDeleteSubtask(taskId, subtaskId),
    []
  );
  const stableCommitRename = useCallback<typeof handleCommitTaskRename>(
    (taskId, nextTitle) => latestCallbacksRef.current.handleCommitTaskRename(taskId, nextTitle),
    []
  );
  const stableCancelRename = useCallback(() => setRenamingTaskId(null), []);
  const stableToggleDailyPlanVoid = useCallback((id: string) => {
    void latestCallbacksRef.current.handleToggleTaskDailyPlan(id);
  }, []);

  // Stable UI callbacks & memoized derived objects so React.memo Sidebar/Header/Table skip wasted re-renders
  const uiHandlersRef = useRef({
    handleApplyLocalTemplate,
    handleCreateWorkstream,
    handleOpenShareForCurrentScope,
    handleChangeViewMode,
    handleToggleFavoriteWorkstream,
    handleRenameWorkstream,
    handleQuickAppearanceWorkstream,
    handleDuplicateWorkstream,
    handleToggleArchiveWorkstream,
    handleDeleteWorkstream,
    handleToggleFavoriteFolder,
    handleRenameFolder,
    handleQuickAppearanceFolder,
    handleMoveFolderToWorkstream,
    handleDuplicateFolder,
    handleToggleArchiveFolder,
    handleDeleteFolder,
    handleToggleFavoriteProject,
    handleRenameProject,
    handleQuickAppearanceProject,
    handleMoveProjectToLocation,
    handleReorderWorkstreams,
    handleReorderOrMoveFolder,
    handleReorderOrMoveProject,
    handleDuplicateProject,
    handleToggleArchiveProject,
    handleDeleteProject,
    handleRespondShareGrant,
    handleChangeFavoritePlacement,
    handleChangeActiveViewConfig,
    handleSaveActiveViewConfig,
    handleResetActiveViewConfig,
    handleTogglePinDescription,
    requestStopFocus,
    handleBatchPatchTasks,
    handleReorderTableRows,
    viewMode,
    workspaceDir,
    focusedTaskId: focusedTask?.id ?? null,
    activeScopedProjectId: activeScopedProject?.id ?? null,
  });
  uiHandlersRef.current = {
    handleApplyLocalTemplate,
    handleCreateWorkstream,
    handleOpenShareForCurrentScope,
    handleChangeViewMode,
    handleToggleFavoriteWorkstream,
    handleRenameWorkstream,
    handleQuickAppearanceWorkstream,
    handleDuplicateWorkstream,
    handleToggleArchiveWorkstream,
    handleDeleteWorkstream,
    handleToggleFavoriteFolder,
    handleRenameFolder,
    handleQuickAppearanceFolder,
    handleMoveFolderToWorkstream,
    handleDuplicateFolder,
    handleToggleArchiveFolder,
    handleDeleteFolder,
    handleToggleFavoriteProject,
    handleRenameProject,
    handleQuickAppearanceProject,
    handleMoveProjectToLocation,
    handleReorderWorkstreams,
    handleReorderOrMoveFolder,
    handleReorderOrMoveProject,
    handleDuplicateProject,
    handleToggleArchiveProject,
    handleDeleteProject,
    handleRespondShareGrant,
    handleChangeFavoritePlacement,
    handleChangeActiveViewConfig,
    handleSaveActiveViewConfig,
    handleResetActiveViewConfig,
    handleTogglePinDescription,
    requestStopFocus,
    handleBatchPatchTasks,
    handleReorderTableRows,
    viewMode,
    workspaceDir,
    focusedTaskId: focusedTask?.id ?? null,
    activeScopedProjectId: activeScopedProject?.id ?? null,
  };

  const stableCreateWorkstream = useCallback(
    (preset?: { name: string; engagementType: WorkstreamEngagementType; color: string; icon: string }) =>
      uiHandlersRef.current.handleCreateWorkstream(preset),
    []
  );
  const stableOpenShareForCurrentScope = useCallback(
    () => uiHandlersRef.current.handleOpenShareForCurrentScope(),
    []
  );
  const stableChangeViewMode = useCallback(
    (mode: WorkViewMode) => uiHandlersRef.current.handleChangeViewMode(mode),
    []
  );
  const stableCloseMobileSidebar = useCallback(() => setMobileSidebarOpen(false), []);
  const stableOpenMobileSidebar = useCallback(() => setMobileSidebarOpen(true), []);
  const stableApplyTemplate = useCallback(
    (tpl: WorkLocalTemplate) => void uiHandlersRef.current.handleApplyLocalTemplate(tpl),
    []
  );
  const stableEditWorkstream = useCallback((ws: Workstream) => {
    setEditingWorkstream(ws);
    setWorkstreamModalOpen(true);
  }, []);
  const stableToggleFavoriteWorkstream = useCallback(
    (ws: Workstream) => void uiHandlersRef.current.handleToggleFavoriteWorkstream(ws),
    []
  );
  const stableRenameWorkstream = useCallback(
    (id: string, name: string) => void uiHandlersRef.current.handleRenameWorkstream(id, name),
    []
  );
  const stableQuickAppearanceWorkstream = useCallback(
    (id: string, patch: { color?: string; icon?: string }) =>
      void uiHandlersRef.current.handleQuickAppearanceWorkstream(id, patch),
    []
  );
  const stableDuplicateWorkstream = useCallback(
    (id: string) => void uiHandlersRef.current.handleDuplicateWorkstream(id),
    []
  );
  const stableToggleArchiveWorkstream = useCallback(
    (id: string, archived: boolean) =>
      void uiHandlersRef.current.handleToggleArchiveWorkstream(id, archived),
    []
  );
  const stableDeleteWorkstream = useCallback(
    (id: string) => void uiHandlersRef.current.handleDeleteWorkstream(id),
    []
  );
  const stableCreateFolder = useCallback((wsId?: string) => {
    setEditingFolder(null);
    setDefaultFolderWorkstreamId(wsId);
    setFolderModalOpen(true);
  }, []);
  const stableEditFolder = useCallback((folder: WorkFolder) => {
    setEditingFolder(folder);
    setDefaultFolderWorkstreamId(folder.workstreamId);
    setFolderModalOpen(true);
  }, []);
  const stableToggleFavoriteFolder = useCallback(
    (folder: WorkFolder) => void uiHandlersRef.current.handleToggleFavoriteFolder(folder),
    []
  );
  const stableRenameFolder = useCallback(
    (id: string, name: string) => void uiHandlersRef.current.handleRenameFolder(id, name),
    []
  );
  const stableQuickAppearanceFolder = useCallback(
    (id: string, patch: { color?: string; icon?: string }) =>
      void uiHandlersRef.current.handleQuickAppearanceFolder(id, patch),
    []
  );
  const stableMoveFolderToWorkstream = useCallback(
    (id: string, wsId: string) =>
      void uiHandlersRef.current.handleMoveFolderToWorkstream(id, wsId),
    []
  );
  const stableDuplicateFolder = useCallback(
    (id: string) => void uiHandlersRef.current.handleDuplicateFolder(id),
    []
  );
  const stableToggleArchiveFolder = useCallback(
    (id: string, archived: boolean) =>
      void uiHandlersRef.current.handleToggleArchiveFolder(id, archived),
    []
  );
  const stableDeleteFolder = useCallback(
    (id: string) => void uiHandlersRef.current.handleDeleteFolder(id),
    []
  );
  const stableCreateProject = useCallback((wsId?: string, fldId?: string | null) => {
    setEditingProject(null);
    setDefaultProjectWorkstreamId(wsId);
    setDefaultProjectFolderId(fldId ?? null);
    setProjectModalOpen(true);
  }, []);
  const stableCreateTaskInContext = useCallback(
    (ctx: { workstreamId?: string; projectId?: string }) => {
      setNewTaskOverrideScope(ctx);
      setNewTaskModalOpen(true);
    },
    []
  );
  const stableEditProject = useCallback((project: LifeProject) => {
    setEditingProject(project);
    setDefaultProjectWorkstreamId(project.workstreamId);
    setDefaultProjectFolderId(project.folderId ?? null);
    setProjectModalOpen(true);
  }, []);
  const stableOpenProjectHub = useCallback((project: LifeProject) => {
    setHubProjectId(project.id);
  }, []);
  const stableToggleFavoriteProject = useCallback(
    (p: LifeProject) => void uiHandlersRef.current.handleToggleFavoriteProject(p),
    []
  );
  const stableRenameProject = useCallback(
    (id: string, title: string) => void uiHandlersRef.current.handleRenameProject(id, title),
    []
  );
  const stableQuickAppearanceProject = useCallback(
    (id: string, patch: { color?: string; icon?: string }) =>
      void uiHandlersRef.current.handleQuickAppearanceProject(id, patch),
    []
  );
  const stableMoveProjectToLocation = useCallback(
    (id: string, wsId: string | undefined, fldId: string | null) =>
      void uiHandlersRef.current.handleMoveProjectToLocation(id, wsId, fldId),
    []
  );
  const stableReorderWorkstreams = useCallback(
    (ids: string[]) => void uiHandlersRef.current.handleReorderWorkstreams(ids),
    []
  );
  const stableReorderOrMoveFolder = useCallback(
    (fid: string, wsId: string, ids: string[]) =>
      void uiHandlersRef.current.handleReorderOrMoveFolder(fid, wsId, ids),
    []
  );
  const stableReorderOrMoveProject = useCallback(
    (pid: string, wsId: string | undefined, fid: string | null, ids: string[]) =>
      void uiHandlersRef.current.handleReorderOrMoveProject(pid, wsId, fid, ids),
    []
  );
  const stableDuplicateProject = useCallback(
    (id: string, includeTasks: boolean) =>
      void uiHandlersRef.current.handleDuplicateProject(id, includeTasks),
    []
  );
  const stableToggleArchiveProject = useCallback(
    (id: string, archived: boolean) =>
      void uiHandlersRef.current.handleToggleArchiveProject(id, archived),
    []
  );
  const stableDeleteProject = useCallback(
    (id: string) => void uiHandlersRef.current.handleDeleteProject(id),
    []
  );
  const stableEditStatuses = useCallback(
    (target: { kind: 'workstream' | 'folder' | 'project'; id: string; name: string }) =>
      setStatusesTarget(target),
    []
  );
  const stableOpenShare = useCallback((target: WorkShareTarget) => setShareTarget(target), []);
  const stableShareWorkspace = useCallback(
    () =>
      setShareTarget({
        kind: 'workspace',
        id: 'work',
        name:
          uiHandlersRef.current.workspaceDir === 'rtl'
            ? 'مساحة العمل بالكامل'
            : 'Whole Workspace',
        color: '#5e6ad2',
        includeChildren: true,
      }),
    []
  );
  const stableRespondShareGrant = useCallback(
    (grantId: string, accept: boolean) =>
      void uiHandlersRef.current.handleRespondShareGrant(grantId, accept),
    []
  );
  const stableRequestCrossSpaceTransfer = useCallback(
    (req: WorkTransferRequest) => setTransferRequest(req),
    []
  );
  const stableMoveFavoritesToSidebar = useCallback(
    () => uiHandlersRef.current.handleChangeFavoritePlacement('sidebar'),
    []
  );
  const stableOpenSyncConflicts = useCallback(() => setConflictModalOpen(true), []);
  const stableChangeFilters = useCallback(
    (next: Partial<WorkFilterState>) => setFilters((prev) => ({ ...prev, ...next })),
    []
  );
  const stableClearFilters = useCallback(
    () =>
      setFilters((prev) => ({
        ...DEFAULT_FILTERS,
        searchQuery: prev.searchQuery,
        showCompleted: prev.showCompleted,
      })),
    []
  );
  const stableToggleBoardExpandSubtasks = useCallback(
    () => setBoardExpandSubtasks((prev) => !prev),
    []
  );
  const stableChangeActiveViewConfig = useCallback(
    (patch: Partial<WorkViewConfig>) => {
      const mode = uiHandlersRef.current.viewMode === 'table' ? 'table' : 'list';
      uiHandlersRef.current.handleChangeActiveViewConfig(mode, patch);
    },
    []
  );
  const stableSaveActiveViewConfig = useCallback(() => {
    const mode = uiHandlersRef.current.viewMode === 'table' ? 'table' : 'list';
    uiHandlersRef.current.handleSaveActiveViewConfig(mode);
  }, []);
  const stableResetActiveViewConfig = useCallback(() => {
    const mode = uiHandlersRef.current.viewMode === 'table' ? 'table' : 'list';
    uiHandlersRef.current.handleResetActiveViewConfig(mode);
  }, []);
  const stableChangeTableViewConfig = useCallback(
    (patch: Partial<WorkViewConfig>) =>
      uiHandlersRef.current.handleChangeActiveViewConfig('table', patch),
    []
  );
  const stableTogglePinDescription = useCallback(() => {
    const pid = uiHandlersRef.current.activeScopedProjectId;
    if (pid) uiHandlersRef.current.handleTogglePinDescription(pid);
  }, []);
  const stableOpenNewTask = useCallback(() => {
    setNewTaskOverrideScope(null);
    setNewTaskModalOpen(true);
  }, []);
  const stableOpenQuickCapture = useCallback(() => setQuickCaptureOpen(true), []);
  const stablePauseFocus = useCallback(() => {
    void uiHandlersRef.current.requestStopFocus();
  }, []);
  const stableOpenFocusedTask = useCallback(() => {
    const id = uiHandlersRef.current.focusedTaskId;
    if (id) setSelectedTaskId(id);
  }, [setSelectedTaskId]);
  const stableBatchPatchTasks = useCallback<typeof handleBatchPatchTasks>(
    (updates, labelEn, labelAr) =>
      uiHandlersRef.current.handleBatchPatchTasks(updates, labelEn, labelAr),
    []
  );
  const stableReorderTableRows = useCallback<typeof handleReorderTableRows>(
    (groupKey, orderedTaskIds) =>
      uiHandlersRef.current.handleReorderTableRows(groupKey, orderedTaskIds),
    []
  );
  const stableAddCustomField = useCallback(() => {
    setEditingCustomField(null);
    setCustomFieldModalOpen(true);
  }, []);
  const stableEditCustomField = useCallback((field: ScopedCustomFieldDef) => {
    setEditingCustomField(field);
    setCustomFieldModalOpen(true);
  }, []);

  const sharedBanner = useMemo(() => {
    if (!activeSharedBundle) return null;
    const desc = describeWorkShareScope(
      activeSharedBundle.targetKind,
      activeSharedBundle.includeChildren !== false,
      workspaceDir
    );
    let subPath: string | undefined;
    if (scope.type === 'shared_workstream' && activeSharedBundle.targetKind === 'workspace') {
      subPath = activeSharedBundle.workstreams.find((w) => w.id === scope.workstreamId)?.name;
    } else if (
      scope.type === 'shared_folder' &&
      (activeSharedBundle.targetKind === 'workspace' ||
        activeSharedBundle.targetKind === 'workstream')
    ) {
      subPath = activeSharedBundle.folders.find((f) => f.id === scope.folderId)?.name;
    } else if (
      scope.type === 'shared_project' &&
      activeSharedBundle.targetKind !== 'project'
    ) {
      subPath = activeSharedBundle.projects.find((p) => p.id === scope.projectId)?.title;
    }
    return {
      title: activeSharedBundle.title,
      subPath,
      scopeBadge: desc.modeBadge,
      scopeDescription: desc.description,
      ownerName: activeSharedBundle.ownerName,
      readOnly: isSharedReadOnly,
    };
  }, [activeSharedBundle, scope, workspaceDir, isSharedReadOnly]);

  const executionQueueCount = useMemo(
    () => ({
      ready: executionQueueSummary.ready.length,
      blocked: executionQueueSummary.blocked.length,
      hasDeps: executionQueueSummary.hasAnyDependencies,
    }),
    [
      executionQueueSummary.ready.length,
      executionQueueSummary.blocked.length,
      executionQueueSummary.hasAnyDependencies,
    ]
  );

  // Standalone full-page task view (opened via Context Menu -> New tab)
  if (standaloneTaskMode) {
    return (
      <div
        dir={workspaceDir}
        className="flex h-[100dvh] max-md:h-[calc(100dvh-64px)] min-h-[480px] w-full rounded-none bg-[var(--cu-bg-elevated)] overflow-hidden"
      >
        {selectedTask ? (
          <Suspense fallback={<div className="flex-1 flex items-center justify-center text-sm text-[var(--cu-text-muted)]">{workspaceDir === 'rtl' ? 'جارٍ تحميل المهمة…' : 'Loading task…'}</div>}>
          <TaskDetailDrawer
            standalone
            dir={workspaceDir}
            task={selectedTask}
            allTasks={activeTasks}
            projects={moveTargets.projects}
            folders={moveTargets.folders}
            workstreams={moveTargets.workstreams}
            focusedTaskId={activeFocus.focusedTaskId}
            activeFocusStartedAt={activeFocusStartedAt}
            ownerUserId={
              activeSharedBundle
                ? activeSharedBundle.grant.invitedByUserId
                : sharingState.currentUserId
            }
            collaboratorNames={standaloneCollaboratorNames}
            onSelectTask={setSelectedTaskId}
            readOnly={isSharedReadOnly}
            onOpenShare={isSharedView ? undefined : () => handleOpenShareForTask(selectedTask)}
            onClose={handleExitStandalone}
            onExitStandalone={handleExitStandalone}
            statusList={activeScopeStatuses}
            taskStatusOverrides={statusStore.taskOverrides}
            onChangeTaskStatus={stableChangeTaskStatus}
            onPatchTask={stablePatchTask}
            onDeleteTask={async (id) => {
              await stableDeleteTask(id);
              handleExitStandalone();
            }}
            onToggleFocus={stableToggleFocus}
            onAddSubtask={stableAddSubtask}
            onToggleSubtask={stableToggleSubtask}
            onUpdateSubtask={stableUpdateSubtask}
            onDeleteSubtask={stableDeleteSubtask}
          />
          </Suspense>
        ) : !hasLoadedData ? (
          <div className="flex-1 flex items-center justify-center text-sm text-[var(--cu-text-muted)]">
            {workspaceDir === 'rtl' ? 'جارٍ تحميل المهمة…' : 'Loading task…'}
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="text-sm font-semibold text-[var(--cu-text-primary)]">
              {workspaceDir === 'rtl' ? 'المهمة غير موجودة أو تم حذفها' : 'Task not found'}
            </p>
            <button
              type="button"
              onClick={handleExitStandalone}
              className="h-9 px-4 rounded-[var(--cu-radius-sm)] bg-[var(--cu-accent)] text-white text-on-accent text-xs font-bold cursor-pointer"
              data-preserve-white
            >
              {workspaceDir === 'rtl' ? 'العودة لمساحة العمل' : 'Back to Workspace'}
            </button>
          </div>
        )}

        {Boolean(shareTarget) && (
        <Suspense fallback={null}>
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
        </Suspense>
        )}
      </div>
    );
  }

  const activePillQuery = viewMode === 'calendar' ? calendarMeta.searchQuery : filters.searchQuery;
  const activePillFilterCount =
    viewMode === 'calendar' ? calendarMeta.filterCount : activeWorkspaceFilterCount;
  const showFloatingPill =
    isMobile &&
    scope.type !== 'daily_plan' &&
    !selectedTaskId &&
    !mobileSidebarOpen &&
    !mobileMoreViewsOpen &&
    (mobileNavHidden || floatingSearchOpen || viewMode === 'calendar');

  return (
    <div
      dir={workspaceDir}
      className="relative flex h-[100dvh] min-h-[480px] w-full rounded-none bg-[var(--cu-bg-app)] overflow-hidden"
    >
      <WorkAtmosphereLayer atmosphere={workAtmosphere} />
      {/* Hierarchy Sidebar */}
      <WorkHierarchySidebar
        dir={workspaceDir}
        workAtmosphere={workAtmosphere}
        isOpen={sidebarOpen}
        isMobileOpen={mobileSidebarOpen}
        onCloseMobile={stableCloseMobileSidebar}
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
        onApplyTemplate={stableApplyTemplate}
        onFilterByTag={handleFilterByTag}
        sharedBundles={sharingState.sharedBundles}
        sharedSpaceContextMap={sharedSpaceContextMap}
        onToggleSharedSpaceContext={handleToggleSharedSpaceContext}
        incomingPendingGrants={sharingState.incomingPendingGrants}
        participantNames={sharingState.participantNames}
        scope={scope}
        onSelectScope={handleSelectScope}
        dailyPlanSummary={dailyPlanSummary}
        onCreateWorkstream={stableCreateWorkstream}
        onEditWorkstream={stableEditWorkstream}
        onToggleFavoriteWorkstream={stableToggleFavoriteWorkstream}
        onRenameWorkstream={stableRenameWorkstream}
        onQuickAppearanceWorkstream={stableQuickAppearanceWorkstream}
        onDuplicateWorkstream={stableDuplicateWorkstream}
        onToggleArchiveWorkstream={stableToggleArchiveWorkstream}
        onDeleteWorkstream={stableDeleteWorkstream}
        onCreateFolder={stableCreateFolder}
        onEditFolder={stableEditFolder}
        onToggleFavoriteFolder={stableToggleFavoriteFolder}
        onRenameFolder={stableRenameFolder}
        onQuickAppearanceFolder={stableQuickAppearanceFolder}
        onMoveFolderToWorkstream={stableMoveFolderToWorkstream}
        onDuplicateFolder={stableDuplicateFolder}
        onToggleArchiveFolder={stableToggleArchiveFolder}
        onDeleteFolder={stableDeleteFolder}
        onCreateProject={stableCreateProject}
        onCreateTaskInContext={stableCreateTaskInContext}
        onEditProject={stableEditProject}
        onOpenProjectHub={stableOpenProjectHub}
        onToggleFavoriteProject={stableToggleFavoriteProject}
        onRenameProject={stableRenameProject}
        onQuickAppearanceProject={stableQuickAppearanceProject}
        onMoveProjectToLocation={stableMoveProjectToLocation}
        onReorderWorkstreams={stableReorderWorkstreams}
        onReorderOrMoveFolder={stableReorderOrMoveFolder}
        onReorderOrMoveProject={stableReorderOrMoveProject}
        onDuplicateProject={stableDuplicateProject}
        onToggleArchiveProject={stableToggleArchiveProject}
        onDeleteProject={stableDeleteProject}
        onEditStatuses={stableEditStatuses}
        onOpenShare={stableOpenShare}
        onShareWorkspace={stableShareWorkspace}
        onRespondShareGrant={stableRespondShareGrant}
        currentUserId={sharingState.currentUserId}
        onRequestCrossSpaceTransfer={stableRequestCrossSpaceTransfer}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <WorkWorkspaceHeader
          dir={workspaceDir}
          onToggleDir={handleToggleWorkspaceDir}
          theme={theme}
          onToggleTheme={onToggleTheme}
          workTheme={workTheme}
          onChangeWorkTheme={handleChangeWorkTheme}
          workAtmosphere={workAtmosphere}
          onChangeWorkAtmosphere={handleChangeWorkAtmosphere}
          scope={scope}
          workstreams={workstreams}
          folders={folders}
          projects={projects}
          favoritePinPlacement={favoritePinPlacement}
          onMoveFavoritesToSidebar={stableMoveFavoritesToSidebar}
          sharedBanner={sharedBanner}
          onOpenShare={isSharedView ? undefined : stableOpenShareForCurrentScope}
          onOpenSyncConflicts={stableOpenSyncConflicts}
          onlinePeers={onlinePeers}
          onSelectOnlinePeer={handleSelectOnlinePeer}
          viewMode={viewMode}
          onChangeViewMode={stableChangeViewMode}
          onSelectScope={handleSelectScope}
          onOpenProjectHub={stableOpenProjectHub}
          onToggleFavoriteWorkstream={stableToggleFavoriteWorkstream}
          onToggleFavoriteProject={stableToggleFavoriteProject}
          filters={filters}
          onChangeFilters={stableChangeFilters}
          onClearFilters={stableClearFilters}
          boardGroupBy={effectiveBoardGroupBy}
          onChangeBoardGroupBy={setBoardGroupBy}
          boardCardFields={boardCardFields}
          onChangeBoardCardFields={handleChangeBoardCardFields}
          boardExpandSubtasks={boardExpandSubtasks}
          onToggleBoardExpandSubtasks={stableToggleBoardExpandSubtasks}
          activeViewConfig={viewMode === 'table' ? tableViewConfig : listViewConfig}
          onChangeActiveViewConfig={stableChangeActiveViewConfig}
          onSaveActiveViewConfig={stableSaveActiveViewConfig}
          onResetActiveViewConfig={stableResetActiveViewConfig}
          hasUnsavedViewConfig={viewMode === 'table' ? unsavedViews.table : unsavedViews.list}
          assigneeOptions={assigneeOptions}
          unassignedCount={unassignedTaskCount}
          availableTags={availableWorkspaceTags}
          statusList={activeScopeStatuses}
          customFields={scopedCustomFields}
          isDescriptionPinned={isActiveDescriptionPinned}
          onTogglePinDescription={
            activeScopedProject ? stableTogglePinDescription : undefined
          }
          sidebarOpen={sidebarOpen}
          onToggleSidebar={handleToggleSidebar}
          onOpenMobileSidebar={stableOpenMobileSidebar}
          onNavigateAway={handleNavigateAway}
          onOpenNewTask={stableOpenNewTask}
          onOpenQuickCapture={isSharedReadOnly ? undefined : stableOpenQuickCapture}
          scopeTrackedMinutes={scopeTrackedMinutes}
          scopeBillableAmount={scopeBillableAmount}
          scopeCurrency={scopeCurrency}
          focusedTask={focusedTask}
          activeFocusStartedAt={activeFocusStartedAt}
          onPauseFocus={stablePauseFocus}
          onOpenFocusedTask={stableOpenFocusedTask}
          showExecutionQueue={showExecutionQueue}
          onToggleExecutionQueue={handleToggleExecutionQueue}
          executionQueueCount={executionQueueCount}
          dailyPlanSummary={dailyPlanSummary}
        />

        {isActiveDescriptionPinned && activeScopedProject?.description && (
          <div className="mx-3 mt-2 px-3 py-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] flex items-start justify-between gap-2 shrink-0 text-xs">
            <Suspense fallback={null}>
              <WorkRichTextView
                text={activeScopedProject.description}
                dir={workspaceDir}
                compact
                className="flex-1 min-w-0 text-[var(--cu-text-secondary)]"
              />
            </Suspense>
            <button
              type="button"
              onClick={() => handleTogglePinDescription(activeScopedProject.id)}
              className="min-h-11 md:min-h-6 px-2 rounded-md text-[10.5px] font-semibold text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
            >
              {workspaceDir === 'rtl' ? 'إلغاء التثبيت' : 'Unpin'}
            </button>
          </div>
        )}

        <div
          className={`flex-1 flex min-h-0 overflow-hidden ${
            scope.type === 'daily_plan' || mobileNavHidden || isKeyboardOpen
              ? 'max-md:pb-[env(safe-area-inset-bottom)]'
              : 'max-md:pb-[calc(58px+env(safe-area-inset-bottom))]'
          }`}
          onScrollCapture={handleWorkspaceScrollCapture}
        >
          <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        <Suspense fallback={<div className="flex-1 min-h-0" />}>
        {scope.type === 'daily_plan' && !isSharedView ? (
            <WorkDailyPlanView
              dir={workspaceDir}
              snapshot={dailyPlanSnapshot}
              workdayCapacityMinutes={workdayCapacity.availableMinutes}
              allWorkTasks={tasks}
              projects={projects}
              folders={folders}
              workstreams={workstreams}
              sharedBundles={dailySharedBundleInputs}
              sharedSpaceContextMap={sharedSpaceContextMap}
              statusStore={statusStore}
              focusedTaskId={activeFocus.focusedTaskId}
              activeFocusStartedAt={activeFocusStartedAt}
              searchQuery={filters.searchQuery}
              onSelectTask={setSelectedTaskId}
              onPatchTask={stablePatchTask}
              onChangeTaskStatus={stableChangeTaskStatus}
              onToggleFocus={stableToggleFocus}
              onOpenTaskMenu={handleOpenTaskMenu}
              onToggleTaskInDailyPlan={handleToggleTaskDailyPlan}
              onToggleEssential={handleToggleEssentialDailyPlan}
              onAddTasksToDailyPlan={handleAddTasksToDailyPlan}
              onRemoveTaskFromDailyPlan={handleRemoveTaskFromDailyPlan}
              onReorderDailyPlan={handleReorderDailyPlan}
              onDismissRollover={handleDismissRollover}
              onQuickCreateDailyTask={handleQuickCreateDailyTask}
              onNavigateToOrigin={handleSelectScope}
            />
        ) : viewMode === 'list' ? (
          <WorkListView
            dir={workspaceDir}
            groups={listGroups}
            allTasks={activeTasks}
            groupBy={effectiveListGroupBy}
            viewConfig={listViewConfig}
            showClosedSubtasks={Boolean(filters.showClosedSubtasks)}
            projects={activeProjects}
            workstreams={activeWorkstreams}
            assigneeOptions={assigneeOptions}
            availableTags={availableWorkspaceTags}
            statusList={activeScopeStatuses}
            taskStatusOverrides={statusStore.taskOverrides}
            onChangeTaskStatus={stableChangeTaskStatus}
            focusedTaskId={activeFocus.focusedTaskId}
            activeFocusStartedAt={activeFocusStartedAt}
            onSelectTask={setSelectedTaskId}
            onPatchTask={stablePatchTask}
            onQuickAdd={stableQuickAdd}
            onToggleFocus={stableToggleFocus}
            onAddSubtask={stableAddSubtask}
            onToggleSubtask={stableToggleSubtask}
            onDeleteSubtask={stableDeleteSubtask}
            onOpenTaskMenu={handleOpenTaskMenu}
            onCreateExternalAssignee={handleCreateExternalAssignee}
            onRemoveExternalAssignee={handleRemoveExternalAssignee}
            selectedTaskIds={selectedTaskIds}
            onToggleSelectTask={handleToggleSelectTask}
            onToggleSelectAll={handleToggleSelectAll}
            renamingTaskId={renamingTaskId}
            onCommitRename={stableCommitRename}
            onCancelRename={stableCancelRename}
            dailyPlanTaskIds={dailyPlanSnapshot.plannedTaskIds}
            onToggleDailyPlan={stableToggleDailyPlanVoid}
            readOnly={isSharedReadOnly}
            customFields={scopedCustomFields}
          />
        ) : viewMode === 'table' ? (
          <WorkTableView
            dir={workspaceDir}
            groups={tableGroups}
            allTasks={activeTasks}
            groupBy={effectiveTableGroupBy}
            viewConfig={tableViewConfig}
            onChangeViewConfig={stableChangeTableViewConfig}
            showClosedSubtasks={Boolean(filters.showClosedSubtasks)}
            projects={activeProjects}
            workstreams={activeWorkstreams}
            assigneeOptions={assigneeOptions}
            availableTags={availableWorkspaceTags}
            statusList={activeScopeStatuses}
            taskStatusOverrides={statusStore.taskOverrides}
            onChangeTaskStatus={stableChangeTaskStatus}
            onSelectTask={setSelectedTaskId}
            onPatchTask={stablePatchTask}
            onBatchPatchTasks={stableBatchPatchTasks}
            onQuickAdd={stableQuickAdd}
            onAddSubtask={stableAddSubtask}
            onToggleSubtask={stableToggleSubtask}
            onOpenTaskMenu={handleOpenTaskMenu}
            onCreateExternalAssignee={handleCreateExternalAssignee}
            onRemoveExternalAssignee={handleRemoveExternalAssignee}
            selectedTaskIds={selectedTaskIds}
            onToggleSelectTask={handleToggleSelectTask}
            onToggleSelectAll={handleToggleSelectAll}
            onReorderTasks={stableReorderTableRows}
            renamingTaskId={renamingTaskId}
            onCommitRename={stableCommitRename}
            onCancelRename={stableCancelRename}
            dailyPlanTaskIds={dailyPlanSnapshot.plannedTaskIds}
            onToggleDailyPlan={stableToggleDailyPlanVoid}
            readOnly={isSharedReadOnly}
            customFields={scopedCustomFields}
            canManageCustomFields={canManageCustomFields}
            scopeTitle={
              activeSharedBundle?.title ||
              (scope.type === 'project'
                ? activeProjects.find((p) => p.id === scope.projectId)?.title
                : scope.type === 'folder'
                ? activeFolders.find((f) => f.id === scope.folderId)?.name
                : scope.type === 'workstream'
                ? activeWorkstreams.find((w) => w.id === scope.workstreamId)?.name
                : undefined) ||
              (workspaceDir === 'rtl' ? 'كل المهام' : 'All Tasks')
            }
            onAddCustomField={stableAddCustomField}
            onEditCustomField={stableEditCustomField}
          />
        ) : viewMode === 'calendar' ? (
          <div className="flex-1 min-h-0 p-0 overflow-hidden flex">
            <ClickUpCalendar
              dir={workspaceDir}
              mode="space"
              spaceId="work"
              projectId={
                scope.type === 'project' || scope.type === 'shared_project'
                  ? scope.projectId
                  : undefined
              }
              workstreamId={
                scope.type === 'workstream' || scope.type === 'shared_workstream'
                  ? scope.workstreamId
                  : undefined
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
              hideMobileActionBar
              className="h-full md:h-full min-h-0 flex-1 rounded-none border-0 shadow-none"
            />
          </div>
        ) : viewMode === 'gantt' ? (
          <div className="flex-1 min-h-0 p-2 overflow-hidden flex">
            <ClickUpGantt
              dir={workspaceDir}
              onDirectionChange={(nextDir) => {
                setWorkspaceDir(nextDir);
                saveWorkspaceDir(nextDir);
              }}
              scopeKey={`work:${scope.type}:${scope.type === 'project' ? scope.projectId : scope.type === 'workstream' ? scope.workstreamId : scope.type === 'folder' ? scope.folderId : isSharedView ? activeSharedBundle?.grant.id ?? 'shared' : 'all'}`}
              spaceId="work"
              projectId={
                scope.type === 'project' || scope.type === 'shared_project'
                  ? scope.projectId
                  : undefined
              }
              workstreamId={
                scope.type === 'workstream' || scope.type === 'shared_workstream'
                  ? scope.workstreamId
                  : undefined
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
          <WorkDashboardView
            dir={workspaceDir}
            scopeKey={
              scope.type === 'project'
                ? `project:${scope.projectId}`
                : scope.type === 'folder'
                ? `folder:${scope.folderId}`
                : scope.type === 'workstream'
                ? `ws:${scope.workstreamId}`
                : isSharedView
                ? `shared:${activeSharedBundle?.grant.id ?? 'x'}`
                : 'all'
            }
            scopeLabel={
              activeSharedBundle?.title ||
              (scope.type === 'project'
                ? projects.find((p) => p.id === scope.projectId)?.title
                : scope.type === 'folder'
                ? folders.find((f) => f.id === scope.folderId)?.name
                : scope.type === 'workstream'
                ? workstreams.find((w) => w.id === scope.workstreamId)?.name
                : undefined) ||
              (workspaceDir === 'rtl' ? 'كل المهام' : 'All Tasks')
            }
            tasks={activeTasks}
            projects={activeProjects}
            workstreams={activeWorkstreams}
            statusList={activeScopeStatuses}
            assigneeOptions={assigneeOptions}
            readOnly={isSharedReadOnly}
            onSelectTask={(taskId) => setSelectedTaskId(taskId)}
            onOpenNewTask={() => setNewTaskModalOpen(true)}
          />
        ) : (
          <WorkKanbanView
            dir={workspaceDir}
            groups={boardGroups}
            allTasks={activeTasks}
            groupBy={effectiveBoardGroupBy}
            projects={activeProjects}
            workstreams={activeWorkstreams}
            assigneeOptions={assigneeOptions}
            availableTags={availableWorkspaceTags}
            cardFields={boardCardFields}
            defaultExpandSubtasks={boardExpandSubtasks}
            focusedTaskId={activeFocus.focusedTaskId}
            recentlyUpdatedTaskId={recentlyUpdatedTaskId}
            activeFocusStartedAt={activeFocusStartedAt}
            onSelectTask={setSelectedTaskId}
            onMoveTask={stableMoveTask}
            onQuickAdd={stableQuickAdd}
            onPatchTask={stablePatchTask}
            onDuplicateTask={stableDuplicateTask}
            onDeleteTask={stableDeleteTask}
            onToggleSubtask={stableToggleSubtask}
            onToggleFocus={stableToggleFocus}
            onOpenTaskMenu={handleOpenTaskMenu}
            dailyPlanTaskIds={dailyPlanSnapshot.plannedTaskIds}
            onToggleDailyPlan={stableToggleDailyPlanVoid}
            renamingTaskId={renamingTaskId}
            onCommitRename={stableCommitRename}
            onCancelRename={stableCancelRename}
            readOnly={isSharedReadOnly}
            onQuickCreateStatus={
              !isSharedReadOnly
                ? (payload) => {
                    const nodeKey =
                      scope.type === 'project'
                        ? makeNodeKey('project', scope.projectId)
                        : scope.type === 'folder'
                        ? makeNodeKey('folder', scope.folderId)
                        : scope.type === 'workstream'
                        ? makeNodeKey('workstream', scope.workstreamId)
                        : WORKSPACE_STATUS_NODE_KEY;
                    appendCustomStatusToNode(nodeKey, activeScopeStatuses, payload);
                    refreshStatusStore();
                    appFeedback.success(
                      workspaceDir === 'rtl'
                        ? `تمت إضافة الحالة "${payload.label}"`
                        : `Added status "${payload.label}"`
                    );
                  }
                : undefined
            }
            onAddGroup={() => {
              if (effectiveBoardGroupBy === 'project') {
                setEditingProject(null);
                setDefaultProjectWorkstreamId(
                  scope.type === 'workstream' ? scope.workstreamId : undefined
                );
                setDefaultProjectFolderId(scope.type === 'folder' ? scope.folderId : null);
                setProjectModalOpen(true);
              } else if (effectiveBoardGroupBy === 'workstream') {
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
        </Suspense>
          </div>

          {/* Execution Queue: Compact trailing side panel on desktop, Bottom Sheet on < md */}
          {showExecutionQueue && (viewMode === 'list' || viewMode === 'table' || viewMode === 'board') && !isMobile && (
            <aside className="hidden lg:flex flex-col w-[320px] xl:w-[340px] shrink-0 border-s border-[var(--cu-border)] bg-[var(--cu-bg-surface)] min-h-0 overflow-hidden">
              <div className="h-9 px-3 border-b border-[var(--cu-border)] flex items-center justify-between gap-2 shrink-0">
                <span className="text-xs font-bold text-[var(--cu-text-primary)] truncate">
                  {workspaceDir === 'rtl' ? 'ترتيب التنفيذ' : 'Execution Queue'}
                </span>
                <button
                  type="button"
                  onClick={handleToggleExecutionQueue}
                  aria-label={workspaceDir === 'rtl' ? 'إغلاق ترتيب التنفيذ' : 'Close Execution Queue'}
                  className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-2.5">
                <Suspense fallback={null}>
                <ExecutionQueuePanel
                  tasks={boardTasks}
                  projects={projects}
                  title={workspaceDir === 'rtl' ? 'ترتيب التنفيذ' : 'Execution Queue'}
                  collapsible={false}
                  defaultCollapsed={false}
                  maxItemsPerTab={8}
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
                />
                </Suspense>
              </div>
            </aside>
          )}
        </div>

        {showExecutionQueue && (viewMode === 'list' || viewMode === 'table' || viewMode === 'board') && isMobile && (
          <ResponsiveOverlay
            open={showExecutionQueue}
            onOpenChange={(next) => {
              if (!next) handleToggleExecutionQueue();
            }}
            dir={workspaceDir}
            kind="details"
            title={workspaceDir === 'rtl' ? 'ترتيب التنفيذ' : 'Execution Queue'}
            bodyClassName="py-3"
          >
            <Suspense fallback={null}>
            <ExecutionQueuePanel
              tasks={boardTasks}
              projects={projects}
              title={workspaceDir === 'rtl' ? 'ترتيب التنفيذ' : 'Execution Queue'}
              collapsible={false}
              defaultCollapsed={false}
              maxItemsPerTab={8}
              showProjectBadge
              onStartTask={(t) => handlePatchTask(t.id, { status: 'IN_PROGRESS', isCompleted: false })}
              onCompleteTask={(t) =>
                handlePatchTask(t.id, {
                  status: 'DONE',
                  isCompleted: true,
                  completedAt: new Date().toISOString(),
                })
              }
              onOpenTask={(t) => {
                setSelectedTaskId(t.id);
                handleToggleExecutionQueue();
              }}
            />
            </Suspense>
          </ResponsiveOverlay>
        )}
      </div>

      {/* Floating Bulk Action Bar (Table & List views, hidden inside Daily Plan cockpit) */}
      {scope.type !== 'daily_plan' && (viewMode === 'table' || viewMode === 'list') && selectedTasksList.length > 0 && (
        <Suspense fallback={null}>
        <WorkBulkActionBar
          dir={workspaceDir}
          selectedCount={selectedTasksList.length}
          readOnly={isSharedReadOnly}
          statusList={activeScopeStatuses}
          assigneeOptions={assigneeOptions}
          availableTags={availableWorkspaceTags}
          projects={activeProjects}
          workstreams={activeWorkstreams}
          onClear={() => setSelectedTaskIds(new Set())}
          onBulkStatus={handleBulkStatus}
          onBulkAssignees={handleBulkAssignees}
          onCreateExternalAssignee={handleCreateExternalAssignee}
          onRemoveExternalAssignee={handleRemoveExternalAssignee}
          onBulkDates={(dates) =>
            runBulkPatch(
              dates,
              `Updated dates (${selectedTasksList.length})`,
              `تحديث التواريخ (${selectedTasksList.length})`
            )
          }
          onBulkTags={async (tags) => {
            if (tags.length === 0) return;
            await runBulkPerTaskUpdate(
              (task) => ({
                ...task,
                tags: [...new Set([...(task.tags ?? []), ...tags])],
              }),
              `Added tags (${selectedTasksList.length})`,
              `إضافة وسوم (${selectedTasksList.length})`
            );
          }}
          onBulkMove={handleBulkMove}
          onBulkDuplicate={handleBulkDuplicate}
          onBulkPriority={(priority) =>
            runBulkPatch(
              { priority },
              `Set priority to ${priority} (${selectedTasksList.length})`,
              `تغيير الأولوية (${selectedTasksList.length})`
            )
          }
          onBulkArchive={() =>
            runBulkPatch(
              { isArchived: true },
              `Archived ${selectedTasksList.length} tasks`,
              `أرشفة ${selectedTasksList.length} مهام`
            )
          }
          onBulkDelete={handleBulkDelete}
          allSelectedInDailyPlan={
            selectedTasksList.length > 0 &&
            selectedTasksList.every((t) => dailyPlanSnapshot.plannedTaskIds.has(t.id))
          }
          onBulkToggleDailyPlan={async () => {
            const allIn =
              selectedTasksList.length > 0 &&
              selectedTasksList.every((t) => dailyPlanSnapshot.plannedTaskIds.has(t.id));
            if (allIn) {
              const nextPlan = await removeItemsFromDayPlan(
                todayStr,
                selectedTasksList.map(taskRefKeyFor)
              );
              setTodayDayPlan(nextPlan);
              appFeedback.success(
                workspaceDir === 'rtl'
                  ? `أُزيلت ${selectedTasksList.length} مهام من قائمة اليوم`
                  : `Removed ${selectedTasksList.length} tasks from Today's List`
              );
            } else {
              const toAdd = selectedTasksList.filter(
                (t) => !dailyPlanSnapshot.plannedTaskIds.has(t.id)
              );
              await handleAddTasksToDailyPlan(toAdd.map((t) => t.id));
            }
            setSelectedTaskIds(new Set());
          }}
          selectedAttachmentCount={selectedAttachmentsList.length}
          onBulkCopyForAi={handleBulkCopyForAi}
          onBulkDownloadAttachments={handleBulkDownloadAttachments}
          onBulkDownloadAttachmentsZip={handleBulkDownloadAttachmentsZip}
        />
        </Suspense>
      )}

      {/* Task Detail: Floating multi-window manager on Desktop, single Drawer on Mobile */}
      <Suspense fallback={null}>
      {isMobile ? (
        selectedTask ? (() => {
          const mobileBundle = selectedTaskCtx?.bundle ?? null;
          const mobileTargets = getMoveTargetsForBundle(mobileBundle);
          const mobileStatuses =
            selectedTask && !mobileBundle
              ? resolveStatusesForTask(selectedTask, projects, folders, workstreams, statusStore)
              : activeScopeStatuses;
          return (
            <TaskDetailDrawer
              dir={workspaceDir}
              task={selectedTask}
              allTasks={mobileBundle ? mobileBundle.tasks : activeTasks}
              projects={mobileTargets.projects}
              folders={mobileTargets.folders}
              workstreams={mobileTargets.workstreams}
              focusedTaskId={mobileBundle ? null : activeFocus.focusedTaskId}
              activeFocusStartedAt={mobileBundle ? null : activeFocusStartedAt}
              orderedTaskIds={orderedTaskIds}
              ownerUserId={
                mobileBundle
                  ? mobileBundle.grant.invitedByUserId
                  : sharingState.currentUserId
              }
              collaboratorNames={collaboratorNames}
              assigneeOptions={assigneeOptions}
              onCreateExternalAssignee={handleCreateExternalAssignee}
              onRemoveExternalAssignee={handleRemoveExternalAssignee}
              onSelectTask={setSelectedTaskId}
              readOnly={selectedTaskCtx ? selectedTaskCtx.readOnly : isSharedReadOnly}
              onOpenShare={mobileBundle || isSharedView ? undefined : handleOpenShareForCurrentScope}
              liveViewers={selectedTaskViewers}
              onClose={() => setSelectedTaskId(null)}
              statusList={mobileStatuses}
              taskStatusOverrides={statusStore.taskOverrides}
              onChangeTaskStatus={stableChangeTaskStatus}
              onPatchTask={stablePatchTask}
              onDeleteTask={stableDeleteTask}
              onToggleFocus={stableToggleFocus}
              onAddSubtask={stableAddSubtask}
              onToggleSubtask={stableToggleSubtask}
              onUpdateSubtask={stableUpdateSubtask}
              onDeleteSubtask={stableDeleteSubtask}
            />
          );
        })() : null
      ) : openTaskWindows.length > 0 ? (
        <>
          {openTaskWindows.map((win) => {
            const winCtx = resolveTaskContext(win.taskId);
            if (!winCtx) return null;
            const winTask = winCtx.task;
            const winBundle = winCtx.bundle;
            const winTargets = getMoveTargetsForBundle(winBundle);
            const winStatuses = !winBundle
              ? resolveStatusesForTask(winTask, projects, folders, workstreams, statusStore)
              : activeScopeStatuses;
            const winViewers = onlinePeers.filter((p) => p.taskId === win.taskId);
            const isActiveWin = desktopActiveWindow?.taskId === win.taskId;
            return (
              <WorkFloatingWindow
                key={win.taskId}
                windowId={win.taskId}
                zIndex={win.zIndex}
                isActive={isActiveWin}
                minimized={win.minimized}
                cascadeIndex={win.cascadeIndex}
                onFocus={() => focusTaskWindow(win.taskId)}
                onMinimize={() => minimizeTaskWindow(win.taskId)}
                registerSnapHandler={registerWindowSnapHandler}
                renderContent={(controls) => (
                  <TaskDetailDrawer
                    dir={workspaceDir}
                    task={winTask}
                    floatingWindow={controls}
                    allTasks={winBundle ? winBundle.tasks : activeTasks}
                    projects={winTargets.projects}
                    folders={winTargets.folders}
                    workstreams={winTargets.workstreams}
                    focusedTaskId={winBundle ? null : activeFocus.focusedTaskId}
                    activeFocusStartedAt={winBundle ? null : activeFocusStartedAt}
                    orderedTaskIds={orderedTaskIds}
                    ownerUserId={
                      winBundle
                        ? winBundle.grant.invitedByUserId
                        : sharingState.currentUserId
                    }
                    collaboratorNames={collaboratorNames}
                    assigneeOptions={assigneeOptions}
                    onCreateExternalAssignee={handleCreateExternalAssignee}
                    onRemoveExternalAssignee={handleRemoveExternalAssignee}
                    onSelectTask={setSelectedTaskId}
                    readOnly={winCtx.readOnly}
                    onOpenShare={winBundle || isSharedView ? undefined : handleOpenShareForCurrentScope}
                    liveViewers={winViewers}
                    onClose={() => closeTaskWindow(win.taskId)}
                    statusList={winStatuses}
                    taskStatusOverrides={statusStore.taskOverrides}
                    onChangeTaskStatus={stableChangeTaskStatus}
                    onPatchTask={stablePatchTask}
                    onDeleteTask={stableDeleteTask}
                    onToggleFocus={stableToggleFocus}
                    onAddSubtask={stableAddSubtask}
                    onToggleSubtask={stableToggleSubtask}
                    onUpdateSubtask={stableUpdateSubtask}
                    onDeleteSubtask={stableDeleteSubtask}
                  />
                )}
              />
            );
          })}

          <WorkWindowDock
            dir={workspaceDir}
            windows={openTaskWindows
              .map((win) => {
                const winCtx = resolveTaskContext(win.taskId);
                if (!winCtx) return null;
                const winTask = winCtx.task;
                const statusKey = statusStore.taskOverrides[winTask.id] || winTask.status || 'TODO';
                const statusMeta =
                  activeScopeStatuses.find((s) => s.id === statusKey || s.coreStatus === statusKey) ||
                  activeScopeStatuses[0];
                return {
                  taskId: win.taskId,
                  title: winTask.title,
                  statusColor: statusMeta?.color || 'var(--cu-accent)',
                  minimized: win.minimized,
                  isActive: desktopActiveWindow?.taskId === win.taskId,
                };
              })
              .filter((x): x is NonNullable<typeof x> => Boolean(x))}
            onFocusWindow={focusTaskWindow}
            onCloseWindow={closeTaskWindow}
            onCloseAll={closeAllTaskWindows}
          />
        </>
      ) : null}
      </Suspense>

      {shortcutsHelpOpen && (
      <Suspense fallback={null}>
      <WorkShortcutsModal
        open={shortcutsHelpOpen}
        onOpenChange={setShortcutsHelpOpen}
        dir={workspaceDir}
      />
      </Suspense>
      )}

      {Boolean(transferRequest) && (
      <Suspense fallback={null}>
      <WorkTransferModal
        open={Boolean(transferRequest)}
        onOpenChange={(next) => {
          if (!next) setTransferRequest(null);
        }}
        dir={workspaceDir}
        request={transferRequest}
        destinations={
          transferRequest && sharingState.currentUserId
            ? buildTransferDestinations({
                currentUserId: sharingState.currentUserId,
                ownWorkstreams: workstreams,
                ownFolders: folders,
                sharedBundles: sharingState.sharedBundles,
                entityKind: transferRequest.entityKind,
                dir: workspaceDir,
              })
            : []
        }
        onConfirm={async ({ mode, target, onProgress }) => {
          if (!transferRequest || !sharingState.currentUserId) {
            return {
              success: false,
              error: workspaceDir === 'rtl' ? 'يجب تسجيل الدخول أولاً.' : 'Please sign in first.',
            };
          }
          const res = await executeWorkContainerTransfer({
            entityKind: transferRequest.entityKind,
            mode,
            sourceOwnerId: transferRequest.sourceOwnerId,
            sourceId: transferRequest.sourceId,
            target,
            currentUserId: sharingState.currentUserId,
            dir: workspaceDir,
            onProgress,
          });
          if (res.success) {
            await Promise.all([loadData(), loadSharing(true)]);
            bumpCalendarRefresh();
            if (mode === 'move') {
              const wasViewingSource =
                (transferRequest.entityKind === 'project' &&
                  ((scope.type === 'project' && scope.projectId === transferRequest.sourceId) ||
                    (scope.type === 'shared_project' && scope.projectId === transferRequest.sourceId))) ||
                (transferRequest.entityKind === 'folder' &&
                  ((scope.type === 'folder' && scope.folderId === transferRequest.sourceId) ||
                    (scope.type === 'shared_folder' && scope.folderId === transferRequest.sourceId)));
              if (wasViewingSource) {
                if (!target.isShared && target.folderId) {
                  handleSelectScope({ type: 'folder', folderId: target.folderId });
                } else if (!target.isShared && target.workstreamId) {
                  handleSelectScope({ type: 'workstream', workstreamId: target.workstreamId });
                } else {
                  handleSelectScope({ type: 'all' });
                }
              }
            }
            appFeedback.success(
              workspaceDir === 'rtl'
                ? mode === 'move'
                  ? `تم نقل «${transferRequest.sourceTitle}» إلى «${target.label}» بنجاح`
                  : `تم نسخ «${transferRequest.sourceTitle}» إلى «${target.label}» بنجاح`
                : mode === 'move'
                ? `Moved "${transferRequest.sourceTitle}" to "${target.label}"`
                : `Copied "${transferRequest.sourceTitle}" to "${target.label}"`
            );
          }
          return { success: res.success, error: res.error };
        }}
      />
      </Suspense>
      )}

      {customFieldModalOpen && (
      <Suspense fallback={null}>
      <WorkCustomFieldModal
        open={customFieldModalOpen}
        onOpenChange={(next) => {
          setCustomFieldModalOpen(next);
          if (!next) setEditingCustomField(null);
        }}
        dir={workspaceDir}
        projects={projects}
        defaultProjectId={
          scope.type === 'project' ? scope.projectId : undefined
        }
        editingField={editingCustomField}
        onSave={handleSaveCustomField}
        onApplyPreset={handleApplyCustomFieldPreset}
        onDelete={handleDeleteCustomField}
      />
      </Suspense>
      )}

      {/* Waiting Context Quick Popover */}
      {Boolean(waitingPromptTask) && (
      <Suspense fallback={null}>
      <WaitingContextPopover
        dir={workspaceDir}
        isOpen={Boolean(waitingPromptTask)}
        task={waitingPromptTask}
        onSave={handleSaveWaitingContext}
        onSkip={() => setWaitingPromptTaskId(null)}
      />
      </Suspense>
      )}

      {/* Workstream Modal */}
      {workstreamModalOpen && (
      <Suspense fallback={null}>
      <WorkstreamModal
        dir={workspaceDir}
        isOpen={workstreamModalOpen}
        initialWorkstream={editingWorkstream}
        onClose={() => {
          setWorkstreamModalOpen(false);
          setEditingWorkstream(null);
        }}
        onSave={async (data) => {
          await handleSaveWorkstream(data);
          refreshStatusStore();
        }}
        onDelete={handleDeleteWorkstream}
      />
      </Suspense>
      )}

      {/* Folder Modal */}
      {folderModalOpen && (
      <Suspense fallback={null}>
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
        onSave={async (data) => {
          await handleSaveFolder(data);
          refreshStatusStore();
        }}
        onDelete={handleDeleteFolder}
      />
      </Suspense>
      )}

      {/* Project Modal */}
      {projectModalOpen && (
      <Suspense fallback={null}>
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
          refreshStatusStore();
          void loadData();
          bumpCalendarRefresh();
        }}
        initialProject={editingProject}
        workstreams={workstreams}
        folders={folders}
        defaultWorkstreamId={defaultProjectWorkstreamId}
        defaultFolderId={defaultProjectFolderId}
      />
      </Suspense>
      )}

      {/* In-Workspace Compact Sync Conflict Resolver */}
      {conflictModalOpen && (
      <Suspense fallback={null}>
      <SyncConflictResolverModal
        open={conflictModalOpen}
        onOpenChange={setConflictModalOpen}
        dir={workspaceDir}
        onResolved={() => {
          void loadData();
          bumpCalendarRefresh();
        }}
      />
      </Suspense>
      )}

      {/* Sharing & Permissions Modal */}
      {Boolean(shareTarget) && (
      <Suspense fallback={null}>
      <WorkShareModal
        dir={workspaceDir}
        isOpen={Boolean(shareTarget)}
        target={shareTarget}
        currentUserId={sharingState.currentUserId}
        outgoingGrants={sharingState.outgoingGrants}
        participantNames={resolvedParticipantNames}
        participantAvatars={resolvedParticipantAvatars}
        workstreams={workstreams}
        folders={folders}
        projects={projects}
        tasks={tasks}
        onClose={() => setShareTarget(null)}
        onChanged={() => void loadSharing()}
        onTogglePrivate={handleTogglePrivateTarget}
      />
      </Suspense>
      )}

      {/* Project Hub Modal */}
      {Boolean(hubProject) && (
      <Suspense fallback={null}>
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
      </Suspense>
      )}

      {/* New Task Modal */}
      {newTaskModalOpen && (
      <Suspense fallback={null}>
      <WorkTaskModal
        dir={workspaceDir}
        isOpen={newTaskModalOpen}
        onClose={() => {
          setNewTaskModalOpen(false);
          setNewTaskOverrideScope(null);
        }}
        onTaskSaved={() => {
          if (!activeSharedBundle) void loadData();
          bumpCalendarRefresh();
        }}
        onSaveOverride={
          activeSharedBundle
            ? (task) => persistWorkTask(task, { isCreate: true })
            : scope.type === 'daily_plan'
            ? async (task) => {
                await saveTask(task);
                const nextPlan = await addItemToDayPlan(
                  todayStr,
                  toDayPlanInputForTask(task),
                  workdayCapacity
                );
                setTodayDayPlan(nextPlan);
                return true;
              }
            : undefined
        }
        workProjects={activeProjects}
        workstreams={activeWorkstreams}
        availableTags={availableWorkspaceTags}
        defaultWorkstreamId={defaultTaskWorkstreamId}
        defaultProjectId={defaultTaskProjectId}
        defaultStatus={scope.type === 'waiting' ? 'WAITING' : 'TODO'}
        defaultDueDate={scope.type === 'today' ? getLocalDateString() : undefined}
        defaultIsFavorite={scope.type === 'favorites' ? true : undefined}
      />
      </Suspense>
      )}

      {/* Details-First Quick Capture Modal (Shift+N) */}
      {quickCaptureOpen && (
      <Suspense fallback={null}>
      <WorkQuickCaptureModal
        open={quickCaptureOpen}
        onOpenChange={setQuickCaptureOpen}
        dir={workspaceDir}
        projects={activeProjects}
        workstreams={activeWorkstreams}
        defaultProjectId={defaultTaskProjectId}
        defaultWorkstreamId={defaultTaskWorkstreamId}
        availableTags={availableWorkspaceTags}
        onSubmit={handleQuickCaptureSubmit}
      />
      </Suspense>
      )}

      {/* ClickUp Task Statuses Modal (Space / Folder / List) */}
      {statusesTarget && (() => {
        const resolved = resolveStatusesForNode(
          statusesTarget.kind,
          statusesTarget.id,
          projects,
          folders,
          workstreams,
          statusStore
        );
        const inheritLabel =
          statusesTarget.kind === 'workstream'
            ? workspaceDir === 'rtl'
              ? 'استخدام الحالات الافتراضية'
              : 'Use Workspace defaults'
            : statusesTarget.kind === 'folder'
            ? workspaceDir === 'rtl'
              ? 'وراثة من المساحة'
              : 'Inherit from Space'
            : workspaceDir === 'rtl'
            ? 'وراثة من المجلد / المساحة'
            : `Inherit (${resolved.inheritedFrom})`;
        return (
          <Suspense fallback={null}>
          <WorkStatusesModal
            dir={workspaceDir}
            isOpen
            title={
              workspaceDir === 'rtl'
                ? `حالات المهام — ${statusesTarget.name}`
                : `Statuses — ${statusesTarget.name}`
            }
            inheritLabel={inheritLabel}
            initialConfig={{
              mode: resolved.mode,
              template: resolved.template,
              statuses:
                resolved.statuses.length > 0
                  ? resolved.statuses
                  : cloneStatuses(DEFAULT_WORKSPACE_STATUSES),
            }}
            onClose={() => setStatusesTarget(null)}
            onSave={(cfg) => {
              saveNodeStatusConfig(makeNodeKey(statusesTarget.kind, statusesTarget.id), cfg);
              refreshStatusStore();
              appFeedback.success(workspaceDir === 'rtl' ? 'تم حفظ حالات المهام' : 'Statuses updated');
            }}
          />
          </Suspense>
        );
      })()}

      {/* Unified Task Context Menu (right-click & ⋯ across Board / List / Table) */}
      {activeTaskForMenu && activeMenuTaskCtx && taskMenuState && (() => {
        const menuBundle = activeMenuTaskCtx.bundle;
        const menuTargets = getMoveTargetsForBundle(menuBundle);
        return (
        <Suspense fallback={null}>
        <WorkTaskContextMenu
          dir={workspaceDir}
          task={activeTaskForMenu}
          allTasks={menuBundle ? menuBundle.tasks : activeTasks}
          projects={menuTargets.projects}
          workstreams={menuTargets.workstreams}
          position={taskMenuState.position}
          isFocused={!menuBundle && activeFocus.focusedTaskId === activeTaskForMenu.id}
          readOnly={activeMenuTaskCtx.readOnly}
          onClose={() => setTaskMenuState(null)}
          onOpenDetails={() => setSelectedTaskId(activeTaskForMenu.id)}
          onCopyLink={() =>
            void copyTaskText(`${window.location.origin}/work?task=${activeTaskForMenu.id}`, workspaceDir === 'rtl' ? 'رابط المهمة' : 'task link')
          }
          onCopyId={() =>
            void copyTaskText(activeTaskForMenu.id, workspaceDir === 'rtl' ? 'معرّف المهمة' : 'task ID')
          }
          onOpenNewTab={() =>
            window.open(
              `${window.location.origin}/work?task=${activeTaskForMenu.id}&standalone=1`,
              '_blank',
              'noopener,noreferrer'
            )
          }
          onToggleFavorite={() =>
            void handlePatchTask(activeTaskForMenu.id, { isFavorite: !activeTaskForMenu.isFavorite })
          }
          isInDailyPlan={dailyPlanSnapshot.plannedTaskIds.has(activeTaskForMenu.id)}
          onToggleDailyPlan={() => void handleToggleTaskDailyPlan(activeTaskForMenu.id)}
          sharedSpaceContext={
            menuBundle && scope.type === 'daily_plan'
              ? sharedSpaceContextMap[menuBundle.grant.id] === 'personal'
                ? 'personal'
                : 'work'
              : undefined
          }
          sharedSpaceLabel={menuBundle && scope.type === 'daily_plan' ? menuBundle.title : undefined}
          onToggleSharedSpaceContext={
            menuBundle && scope.type === 'daily_plan'
              ? () => handleToggleSharedSpaceContext(menuBundle.grant.id)
              : undefined
          }
          onStartRename={() => setRenamingTaskId(activeTaskForMenu.id)}
          onSetReminder={(dueDate, scheduledTime) => {
            void handlePatchTask(activeTaskForMenu.id, {
              dueDate,
              ...(scheduledTime ? { scheduledTime } : {}),
            });
            appFeedback.success(workspaceDir === 'rtl' ? 'تم ضبط التذكير' : 'Reminder set');
          }}
          onMoveToProject={(projectId, workstreamId) => {
            void handlePatchTask(activeTaskForMenu.id, {
              projectId,
              workstreamId,
              sourceType: projectId ? 'project' : 'manual',
            });
            appFeedback.success(workspaceDir === 'rtl' ? 'تم نقل المهمة' : 'Task moved');
          }}
          onDuplicate={() => void handleDuplicateTask(activeTaskForMenu.id)}
          onConvertToList={() => void handleConvertTaskToList(activeTaskForMenu)}
          onConvertToSubtask={(parentTaskId) => void handleConvertTaskToSubtask(activeTaskForMenu, parentTaskId)}
          onToggleDependency={(dependsOnId) => void handleToggleTaskDependency(activeTaskForMenu, dependsOnId)}
          onToggleTimer={() => void handleToggleFocus(activeTaskForMenu.id)}
          onToggleArchive={() => {
            const nextArchived = !activeTaskForMenu.isArchived;
            void handlePatchTask(activeTaskForMenu.id, { isArchived: nextArchived });
            appFeedback.success(
              nextArchived
                ? workspaceDir === 'rtl' ? 'تمت أرشفة المهمة' : 'Task archived'
                : workspaceDir === 'rtl' ? 'تمت استعادة المهمة' : 'Task unarchived'
            );
          }}
          onRequestDelete={() => setDeleteConfirmTask(activeTaskForMenu)}
          onOpenShare={menuBundle || isSharedView ? undefined : () => handleOpenShareForTask(activeTaskForMenu)}
        />
        </Suspense>
        );
      })()}

      {/* Delete Task Confirm Overlay (replaces window.confirm) */}
      <ConfirmOverlay
        open={Boolean(deleteConfirmTask)}
        dir={workspaceDir}
        destructive
        title={workspaceDir === 'rtl' ? 'حذف المهمة' : 'Delete task'}
        description={
          deleteConfirmTask
            ? workspaceDir === 'rtl'
              ? `هل أنت متأكد من حذف المهمة "${deleteConfirmTask.title}"؟`
              : `Delete "${deleteConfirmTask.title}"? This action cannot be undone.`
            : undefined
        }
        confirmLabel={workspaceDir === 'rtl' ? 'حذف' : 'Delete'}
        cancelLabel={workspaceDir === 'rtl' ? 'إلغاء' : 'Cancel'}
        onCancel={() => setDeleteConfirmTask(null)}
        onConfirm={() => {
          if (deleteConfirmTask) {
            void handleDeleteTask(deleteConfirmTask.id);
          }
          setDeleteConfirmTask(null);
        }}
      />

      {/* ClickUp / Home-style Floating Quick Search & View Pill (Mobile < md) */}
      <AnimatePresence>
        {showFloatingPill && (
          <motion.div
            key="work-floating-pill"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 18 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            dir={workspaceDir}
            style={isKeyboardOpen ? { bottom: keyboardInset + 8 } : undefined}
            className={`md:hidden fixed inset-x-0 z-[var(--z-nav)] pointer-events-none flex justify-center px-3 transition-[bottom] duration-200 ${
              isKeyboardOpen
                ? ''
                : viewMode === 'calendar' && !mobileNavHidden && !floatingSearchOpen
                ? 'bottom-[calc(66px+env(safe-area-inset-bottom))]'
                : 'bottom-[max(12px,env(safe-area-inset-bottom))]'
            }`}
          >
            {floatingSearchOpen ? (
              <div className="pointer-events-auto flex items-center gap-2 w-full max-w-md">
                <div className="flex-1 min-w-0 h-11 rounded-full border border-[var(--cu-accent)]/70 bg-[var(--cu-bg-surface)]/95 backdrop-blur-xl shadow-[var(--shadow-elevated)] px-3.5 flex items-center gap-2">
                  <Search className="w-4 h-4 text-[var(--cu-accent)] shrink-0" />
                  <input
                    ref={floatingSearchInputRef}
                    type="search"
                    dir="auto"
                    value={activePillQuery}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (viewMode === 'calendar') dispatchCalendarAction('search', val);
                      else setFilters((prev) => ({ ...prev, searchQuery: val }));
                    }}
                    placeholder={
                      viewMode === 'calendar'
                        ? workspaceDir === 'rtl'
                          ? 'بحث في التقويم...'
                          : 'Search calendar...'
                        : workspaceDir === 'rtl'
                        ? 'بحث سريع في المهام...'
                        : 'Quick search...'
                    }
                    className="flex-1 min-w-0 bg-transparent text-[13px] font-medium text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
                  />
                  {activePillQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        if (viewMode === 'calendar') dispatchCalendarAction('search', '');
                        else setFilters((prev) => ({ ...prev, searchQuery: '' }));
                      }}
                      aria-label={workspaceDir === 'rtl' ? 'مسح' : 'Clear'}
                      className="min-w-10 min-h-10 rounded-full flex items-center justify-center text-[var(--cu-text-muted)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setFloatingSearchOpen(false)}
                  aria-label={workspaceDir === 'rtl' ? 'إغلاق البحث' : 'Close search'}
                  className="size-11 shrink-0 rounded-full border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)]/95 backdrop-blur-xl shadow-[var(--shadow-elevated)] flex items-center justify-center text-[var(--cu-text-primary)] cursor-pointer active:scale-95"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="pointer-events-auto inline-flex h-11 max-w-full items-center gap-0.5 rounded-full border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)]/92 backdrop-blur-xl shadow-[var(--shadow-elevated)] ps-3 pe-1.5">
                <button
                  type="button"
                  onClick={() => setFloatingSearchOpen(true)}
                  aria-label={workspaceDir === 'rtl' ? 'فتح البحث السريع' : 'Open quick search'}
                  className="min-h-11 inline-flex items-center gap-1.5 pe-2 text-xs font-bold text-[var(--cu-text-primary)] cursor-pointer"
                >
                  <Search className="w-4 h-4 text-[var(--cu-accent)] shrink-0" />
                  <span dir="auto" className="max-w-[110px] truncate">
                    {activePillQuery || (workspaceDir === 'rtl' ? 'بحث…' : 'Search…')}
                  </span>
                  {activePillQuery && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--cu-accent)] shrink-0" />
                  )}
                </button>

                <span aria-hidden="true" className="h-5 w-px bg-[var(--cu-border)] mx-0.5 shrink-0" />

                {viewMode === 'calendar' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => dispatchCalendarAction('go-today')}
                      aria-label={workspaceDir === 'rtl' ? 'اليوم' : 'Today'}
                      className="min-w-9 min-h-11 rounded-full flex items-center justify-center text-[var(--cu-text-secondary)] active:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                    >
                      <Calendar className="w-4 h-4" />
                    </button>
                    {!isSharedReadOnly && (
                      <button
                        type="button"
                        onClick={() => dispatchCalendarAction('open-backlog')}
                        aria-label={workspaceDir === 'rtl' ? 'غير المجدولة' : 'Unscheduled'}
                        className="relative min-w-9 min-h-11 rounded-full flex items-center justify-center text-[var(--cu-text-secondary)] active:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                      >
                        <Inbox className="w-4 h-4" />
                        {calendarMeta.backlogCount > 0 && (
                          <span className="absolute top-2 end-1 min-w-3.5 h-3.5 px-1 rounded-full bg-[var(--cu-accent)] text-white text-[9px] font-bold tabular-nums flex items-center justify-center leading-none">
                            {calendarMeta.backlogCount > 99 ? '99+' : calendarMeta.backlogCount}
                          </span>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => dispatchCalendarAction('open-filters')}
                      aria-label={workspaceDir === 'rtl' ? 'فلترة' : 'Filter'}
                      className={`relative min-w-9 min-h-11 rounded-full flex items-center justify-center active:bg-[var(--cu-bg-surface-hover)] cursor-pointer ${
                        activePillFilterCount > 0
                          ? 'text-[var(--cu-accent)]'
                          : 'text-[var(--cu-text-secondary)]'
                      }`}
                    >
                      <Filter className="w-4 h-4" />
                      {activePillFilterCount > 0 && (
                        <span className="absolute top-2 end-1 min-w-3.5 h-3.5 px-1 rounded-full bg-[var(--cu-accent)] text-white text-[9px] font-bold tabular-nums flex items-center justify-center leading-none">
                          {activePillFilterCount}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => dispatchCalendarAction('open-customize')}
                      aria-label={workspaceDir === 'rtl' ? 'تخصيص' : 'Customize'}
                      className="min-w-9 min-h-11 rounded-full flex items-center justify-center text-[var(--cu-text-secondary)] active:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                    </button>
                  </>
                ) : viewMode === 'list' || viewMode === 'table' || viewMode === 'board' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('work:open-mobile-filter'))}
                      aria-label={workspaceDir === 'rtl' ? 'فلتر' : 'Filter'}
                      className={`relative min-w-9 min-h-11 rounded-full flex items-center justify-center active:bg-[var(--cu-bg-surface-hover)] cursor-pointer ${
                        activePillFilterCount > 0
                          ? 'text-[var(--cu-accent)]'
                          : 'text-[var(--cu-text-secondary)]'
                      }`}
                    >
                      <Filter className="w-4 h-4" />
                      {activePillFilterCount > 0 && (
                        <span className="absolute top-2 end-1 min-w-3.5 h-3.5 px-1 rounded-full bg-[var(--cu-accent)] text-white text-[9px] font-bold tabular-nums flex items-center justify-center leading-none">
                          {activePillFilterCount}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('work:open-mobile-options'))}
                      aria-label={workspaceDir === 'rtl' ? 'إعدادات العرض' : 'View options'}
                      className="min-w-9 min-h-11 rounded-full flex items-center justify-center text-[var(--cu-text-secondary)] active:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setMobileNavHidden(false)}
                    aria-label={workspaceDir === 'rtl' ? 'إظهار التنقل' : 'Show navigation'}
                    className="min-w-9 min-h-11 rounded-full flex items-center justify-center text-[var(--cu-text-secondary)] active:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                )}

                {!isSharedReadOnly && (
                  <button
                    type="button"
                    data-preserve-white
                    onClick={() => {
                      if (viewMode === 'calendar') {
                        dispatchCalendarAction('add-task');
                      } else {
                        setNewTaskOverrideScope(null);
                        setNewTaskModalOpen(true);
                      }
                    }}
                    aria-label={workspaceDir === 'rtl' ? 'إضافة مهمة' : 'Add task'}
                    className="size-8 ms-1 rounded-full bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                  </button>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sleek Work Mobile Bottom Nav (5 balanced tabs, hidden inside Daily Plan cockpit) */}
      {scope.type !== 'daily_plan' && (
      <nav
        aria-label={workspaceDir === 'rtl' ? 'التنقل داخل مساحة العمل' : 'Work views navigation'}
        dir={workspaceDir}
        className={`md:hidden fixed bottom-0 inset-x-0 z-[var(--z-nav)] bg-[var(--cu-bg-surface)]/95 backdrop-blur-md border-t border-[var(--cu-border)] px-1.5 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] transition-all duration-200 ${
          mobileNavHidden || isKeyboardOpen
            ? 'translate-y-full opacity-0 pointer-events-none'
            : 'translate-y-0 opacity-100'
        }`}
      >
        <div className="grid grid-cols-5 items-center gap-0.5">
          {(
            [
              {
                id: 'list',
                label: workspaceDir === 'rtl' ? 'القائمة' : 'List',
                icon: List,
                active: viewMode === 'list',
              },
              {
                id: 'board',
                label: workspaceDir === 'rtl' ? 'اللوحة' : 'Board',
                icon: ClickUpBoardIcon,
                active: viewMode === 'board',
              },
              {
                id: 'table',
                label: workspaceDir === 'rtl' ? 'الجدول' : 'Table',
                icon: Table2,
                active: viewMode === 'table',
              },
              {
                id: 'calendar',
                label: workspaceDir === 'rtl' ? 'التقويم' : 'Calendar',
                icon: Calendar,
                active: viewMode === 'calendar',
              },
              {
                id: 'more',
                label: workspaceDir === 'rtl' ? 'المزيد' : 'More',
                icon: LayoutGrid,
                active: viewMode === 'gantt' || viewMode === 'dashboard',
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id === 'more') {
                    setMobileMoreViewsOpen(true);
                    return;
                  }
                  handleChangeViewMode(tab.id);
                }}
                aria-current={tab.active ? 'page' : undefined}
                className="min-h-[46px] flex flex-col items-center justify-center gap-0.5 rounded-lg cursor-pointer transition-colors"
              >
                <span
                  className={`px-3 py-1 rounded-full flex items-center justify-center transition-colors ${
                    tab.active
                      ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                      : 'text-[var(--cu-text-muted)]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" strokeWidth={tab.active ? 2.2 : 1.75} />
                </span>
                <span
                  className={`text-[10.5px] leading-none truncate max-w-full ${
                    tab.active
                      ? 'font-bold text-[var(--cu-accent)]'
                      : 'font-medium text-[var(--cu-text-muted)]'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      )}

      {/* Mobile "More Views" Sheet (Gantt, Dashboard, All Spaces) */}
      <ResponsiveOverlay
        open={mobileMoreViewsOpen}
        onOpenChange={setMobileMoreViewsOpen}
        dir={workspaceDir}
        kind="details"
        title={workspaceDir === 'rtl' ? 'عروض أخرى' : 'More Views'}
        bodyClassName="py-3"
      >
        <div className="space-y-1">
          {(
            [
              {
                key: 'gantt' as WorkViewMode,
                label: workspaceDir === 'rtl' ? 'المخطط الزمني' : 'Gantt',
                icon: GanttChartSquare,
              },
              {
                key: 'dashboard' as WorkViewMode,
                label: workspaceDir === 'rtl' ? 'لوحة التحكم' : 'Dashboard',
                icon: LayoutDashboard,
              },
            ]
          ).map((item) => {
            const Icon = item.icon;
            const active = viewMode === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  handleChangeViewMode(item.key);
                  setMobileMoreViewsOpen(false);
                }}
                className={`w-full min-h-11 px-3 rounded-md flex items-center justify-between text-sm font-semibold cursor-pointer ${
                  active
                    ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </span>
                {active && (
                  <span className="w-2 h-2 rounded-full bg-[var(--cu-accent)]" />
                )}
              </button>
            );
          })}
          <div className="my-1.5 h-px bg-[var(--cu-border)]" />
          <button
            type="button"
            onClick={() => {
              setMobileMoreViewsOpen(false);
              handleNavigateAway('/spaces');
            }}
            className="w-full min-h-11 px-3 rounded-md flex items-center gap-2.5 text-sm font-semibold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
          >
            <LayoutGrid className="w-4 h-4" />
            <span>{workspaceDir === 'rtl' ? 'العودة لكل المساحات' : 'All Spaces'}</span>
          </button>
        </div>
      </ResponsiveOverlay>

      {Boolean(guardModalProps.open && guardModalProps.task && guardModalProps.evaluation) && (
        <Suspense fallback={null}>
          <WorkTimerGuardModal {...guardModalProps} dir={workspaceDir} />
        </Suspense>
      )}
    </div>
  );
};
