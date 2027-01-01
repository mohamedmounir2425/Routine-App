import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  Briefcase,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  Layers,
  List,
  MoreHorizontal,
  PanelLeftClose,
  PanelRightClose,
  Plus,
  Search,
  Settings,
  Star,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import { appFeedback } from '../../../shared/ui/appFeedback';
import { Drawer, DrawerContent } from '../../../components/ui/drawer';
import { Input } from '../../../components/ui/input';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useBackClose } from '../../../hooks/useBackClose';
import type { ShareGrant } from '../../../db/sharing/shareModel';
import { cn } from '../../../lib/utils';
import type { LifeProject, LifeTask, WorkFolder, Workstream, WorkstreamEngagementType } from '../../../types';
import {
  describeWorkShareScope,
  type SharedWorkBundle,
  type WorkShareTarget,
} from '../sharing/workSharingService';
import {
  buildTransferDestinations,
  type WorkTransferDestination,
  type WorkTransferRequest,
} from '../sharing/workTransferService';
import { computeSidebarCounts, type WorkScope } from './workWorkspaceEngine';
import { formatCompactDuration } from './workDailyPlanEngine';
import {
  FolderContextMenu,
  GlobalQuickCreateMenu,
  ProjectContextMenu,
  QuickCreatePopover,
  SidebarOptionsMenu,
  SpaceContextMenu,
  type MenuAnchorPosition,
} from './WorkSidebarMenus';
import { WorkMenuTriggerContext } from './workMenuTriggerContext';
import { WorkEntityIcon } from '../design/workIconRegistry';
import { getContrastInkClass } from './workStatusConfig';
import { WorkSidebarCornerArt } from '../design/WorkAtmosphereLayer';
import type { WorkAtmosphereId } from '../design/workThemes';
import {
  loadCollapsedIds,
  saveCollapsedIds,
  type FavoritePinPlacement,
  type SharedSpaceContextMap,
  type WorkLocalTemplate,
} from './workSidebarPrefs';

interface SidebarDragData {
  kind: 'space' | 'folder' | 'project';
  id: string;
  workstreamId?: string;
  folderId?: string | null;
  label: string;
  color: string;
  icon?: string;
}

const isValidSidebarDrop = (active: SidebarDragData | null, over: SidebarDragData | null): boolean => {
  if (!active || !over) return false;
  if (active.kind === over.kind && active.id === over.id) return false;
  if (active.kind === 'space') return over.kind === 'space';
  if (active.kind === 'folder') return over.kind === 'space' || over.kind === 'folder';
  return true; // project can drop onto space, folder, or project
};

const SidebarDndRow: React.FC<{
  data: SidebarDragData;
  enabled: boolean;
  isDropTarget: boolean;
  dropMode: 'nest' | 'reorder' | null;
  children: React.ReactNode;
}> = ({ data, enabled, isDropTarget, dropMode, children }) => {
  const dragId = `${data.kind}:${data.id}`;
  const { attributes, listeners, setNodeRef: setDragRef, isDragging } = useDraggable({
    id: dragId,
    data,
    disabled: !enabled,
  });
  const { setNodeRef: setDropRef } = useDroppable({
    id: dragId,
    data,
    disabled: !enabled,
  });
  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      setDragRef(node);
      setDropRef(node);
    },
    [setDragRef, setDropRef]
  );

  return (
    <div
      ref={setRefs}
      {...(enabled ? attributes : {})}
      {...(enabled ? listeners : {})}
      className={cn(
        'relative rounded-md transition-colors',
        isDragging && 'opacity-35',
        isDropTarget && dropMode === 'nest' && 'bg-[var(--cu-accent-soft)]/35'
      )}
    >
      {/* ClickUp-style horizontal drop line with leading anchor dot (no rectangle border) */}
      {isDropTarget && dropMode === 'reorder' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-1 -top-[1px] z-20 flex items-center"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--cu-accent)] shrink-0" />
          <span className="flex-1 h-[2px] bg-[var(--cu-accent)] rounded-full" />
        </div>
      )}
      {isDropTarget && dropMode === 'nest' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute start-5 end-1 -bottom-[1px] z-20 flex items-center"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--cu-accent)] shrink-0" />
          <span className="flex-1 h-[2px] bg-[var(--cu-accent)] rounded-full" />
        </div>
      )}
      {children}
    </div>
  );
};

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    appFeedback.success(`تم نسخ ${label}`);
  } catch {
    appFeedback.error('تعذر النسخ');
  }
}

interface WorkHierarchySidebarProps {
  dir?: 'ltr' | 'rtl';
  workAtmosphere?: WorkAtmosphereId;
  isOpen: boolean;
  isMobileOpen?: boolean;
  onCloseMobile: () => void;
  onCollapseDesktop: () => void;
  workstreams: Workstream[];
  folders?: WorkFolder[];
  projects: LifeProject[];
  tasks: LifeTask[];
  hiddenWorkstreamIds?: Set<string>;
  showAllSpaces?: boolean;
  showArchived?: boolean;
  favoritePinPlacement?: FavoritePinPlacement;
  onToggleHideWorkstream?: (workstreamId: string) => void;
  onToggleShowAllSpaces?: () => void;
  onToggleShowArchived?: () => void;
  onChangeFavoritePlacement?: (placement: FavoritePinPlacement) => void;
  onApplyTemplate?: (template: WorkLocalTemplate) => void;
  onFilterByTag?: (tag: string, workstreamId?: string) => void;
  sharedBundles?: SharedWorkBundle[];
  sharedSpaceContextMap?: SharedSpaceContextMap;
  onToggleSharedSpaceContext?: (grantId: string) => void;
  incomingPendingGrants?: ShareGrant[];
  participantNames?: Record<string, string>;
  scope: WorkScope;
  onSelectScope: (scope: WorkScope) => void;
  dailyPlanSummary?: {
    activeCount: number;
    completedCount: number;
    totalCount: number;
    activeEstimatedMinutes: number;
    isOverCapacity?: boolean;
  };
  onCreateWorkstream: (preset?: {
    name: string;
    engagementType: WorkstreamEngagementType;
    color: string;
    icon: string;
  }) => void;
  onEditWorkstream: (workstream: Workstream) => void;
  onToggleFavoriteWorkstream: (workstream: Workstream) => void;
  onRenameWorkstream: (workstreamId: string, name: string) => void;
  onQuickAppearanceWorkstream: (workstreamId: string, patch: { color?: string; icon?: string }) => void;
  onDuplicateWorkstream: (workstreamId: string) => void;
  onToggleArchiveWorkstream: (workstreamId: string, archived: boolean) => void;
  onDeleteWorkstream: (workstreamId: string) => void;
  onCreateFolder?: (defaultWorkstreamId: string) => void;
  onEditFolder?: (folder: WorkFolder) => void;
  onToggleFavoriteFolder?: (folder: WorkFolder) => void;
  onRenameFolder?: (folderId: string, name: string) => void;
  onQuickAppearanceFolder?: (folderId: string, patch: { color?: string; icon?: string }) => void;
  onMoveFolderToWorkstream?: (folderId: string, workstreamId: string) => void;
  onDuplicateFolder?: (folderId: string) => void;
  onToggleArchiveFolder?: (folderId: string, archived: boolean) => void;
  onDeleteFolder?: (folderId: string) => void;
  onCreateProject: (defaultWorkstreamId?: string, defaultFolderId?: string | null) => void;
  onCreateTaskInContext: (context: { workstreamId?: string; projectId?: string }) => void;
  onEditProject: (project: LifeProject) => void;
  onOpenProjectHub: (project: LifeProject) => void;
  onToggleFavoriteProject: (project: LifeProject) => void;
  onRenameProject: (projectId: string, title: string) => void;
  onQuickAppearanceProject: (projectId: string, patch: { color?: string; icon?: string }) => void;
  onMoveProjectToLocation: (projectId: string, workstreamId: string | undefined, folderId: string | null) => void;
  onReorderWorkstreams?: (orderedIds: string[]) => void;
  onReorderOrMoveFolder?: (folderId: string, targetWorkstreamId: string, orderedFolderIdsInTarget: string[]) => void;
  onReorderOrMoveProject?: (
    projectId: string,
    targetWorkstreamId: string | undefined,
    targetFolderId: string | null,
    orderedProjectIds: string[]
  ) => void;
  onDuplicateProject: (projectId: string, includeTasks: boolean) => void;
  onToggleArchiveProject: (projectId: string, archived: boolean) => void;
  onDeleteProject: (projectId: string) => void;
  onEditStatuses?: (target: { kind: 'workstream' | 'folder' | 'project'; id: string; name: string }) => void;
  onOpenShare?: (target: WorkShareTarget) => void;
  onShareWorkspace?: () => void;
  onRespondShareGrant?: (grantId: string, accept: boolean) => void;
  currentUserId?: string | null;
  onRequestCrossSpaceTransfer?: (request: WorkTransferRequest) => void;
}

type ActiveMenuState =
  | { kind: 'sidebar_options'; position: MenuAnchorPosition }
  | { kind: 'global_create'; position: MenuAnchorPosition }
  | { kind: 'space'; id: string; position: MenuAnchorPosition }
  | { kind: 'folder'; id: string; position: MenuAnchorPosition }
  | { kind: 'project'; id: string; position: MenuAnchorPosition }
  | {
      kind: 'quick_create';
      workstreamId?: string;
      folderId?: string | null;
      projectId?: string;
      allowFolder?: boolean;
      label: string;
      position: MenuAnchorPosition;
    }
  | null;

type PendingDelete =
  | { kind: 'space'; id: string; name: string }
  | { kind: 'folder'; id: string; name: string }
  | { kind: 'project'; id: string; name: string }
  | null;

export const WorkHierarchySidebar: React.FC<WorkHierarchySidebarProps> = React.memo(({
  dir = 'ltr',
  workAtmosphere = 'none',
  isOpen,
  isMobileOpen = false,
  onCloseMobile,
  onCollapseDesktop,
  workstreams,
  folders = [],
  projects,
  tasks,
  hiddenWorkstreamIds = new Set(),
  showAllSpaces = false,
  showArchived = false,
  favoritePinPlacement = 'sidebar',
  onToggleHideWorkstream,
  onToggleShowAllSpaces,
  onToggleShowArchived,
  onChangeFavoritePlacement,
  onApplyTemplate,
  onFilterByTag,
  sharedBundles = [],
  sharedSpaceContextMap = {},
  onToggleSharedSpaceContext,
  incomingPendingGrants = [],
  participantNames = {},
  scope,
  onSelectScope,
  dailyPlanSummary,
  onCreateWorkstream,
  onEditWorkstream,
  onToggleFavoriteWorkstream,
  onRenameWorkstream,
  onQuickAppearanceWorkstream,
  onDuplicateWorkstream,
  onToggleArchiveWorkstream,
  onDeleteWorkstream,
  onCreateFolder,
  onEditFolder,
  onToggleFavoriteFolder,
  onRenameFolder,
  onQuickAppearanceFolder,
  onMoveFolderToWorkstream,
  onDuplicateFolder,
  onToggleArchiveFolder,
  onDeleteFolder,
  onCreateProject,
  onCreateTaskInContext,
  onEditProject,
  onOpenProjectHub,
  onToggleFavoriteProject,
  onRenameProject,
  onQuickAppearanceProject,
  onMoveProjectToLocation,
  onReorderWorkstreams,
  onReorderOrMoveFolder,
  onReorderOrMoveProject,
  onDuplicateProject,
  onToggleArchiveProject,
  onDeleteProject,
  onEditStatuses,
  onOpenShare,
  onShareWorkspace,
  onRespondShareGrant,
  currentUserId = null,
  onRequestCrossSpaceTransfer,
}) => {
  const isRtl = dir === 'rtl';
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => loadCollapsedIds());
  const [expandedSharedIds, setExpandedSharedIds] = useState<Set<string>>(() => new Set());
  const [activeMenu, setActiveMenu] = useState<ActiveMenuState>(null);
  const toggleSharedExpand = (key: string) => {
    setExpandedSharedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const activeTriggerRef = useRef<HTMLElement | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [manageSpacesOpen, setManageSpacesOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [renaming, setRenaming] = useState<{
    kind: 'space' | 'folder' | 'project';
    id: string;
    draft: string;
  } | null>(null);
  useBackClose(Boolean(isMobileOpen), onCloseMobile);
  const [activeDrag, setActiveDrag] = useState<SidebarDragData | null>(null);
  const [overDrag, setOverDrag] = useState<SidebarDragData | null>(null);

  const dndSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const handleTreeDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as SidebarDragData | undefined;
    if (data) setActiveDrag(data);
  };

  const handleTreeDragOver = (event: DragOverEvent) => {
    const data = event.over?.data.current as SidebarDragData | undefined;
    setOverDrag(data ?? null);
  };

  const handleTreeDragEnd = (event: DragEndEvent) => {
    const activeData = event.active.data.current as SidebarDragData | undefined;
    const overData = event.over?.data.current as SidebarDragData | undefined;
    setActiveDrag(null);
    setOverDrag(null);
    if (!activeData || !overData || !isValidSidebarDrop(activeData, overData)) return;

    if (activeData.kind === 'space' && overData.kind === 'space' && onReorderWorkstreams) {
      const ids = workstreams.map((w) => w.id);
      const fromIdx = ids.indexOf(activeData.id);
      const toIdx = ids.indexOf(overData.id);
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
      const next = [...ids];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      onReorderWorkstreams(next);
      return;
    }

    if (activeData.kind === 'folder' && onReorderOrMoveFolder) {
      const targetWsId =
        overData.kind === 'space' ? overData.id : overData.workstreamId || activeData.workstreamId;
      if (!targetWsId) return;
      const targetFolders = folders
        .filter((f) => f.workstreamId === targetWsId && f.id !== activeData.id)
        .map((f) => f.id);
      if (overData.kind === 'folder') {
        const toIdx = targetFolders.indexOf(overData.id);
        if (toIdx >= 0) targetFolders.splice(toIdx, 0, activeData.id);
        else targetFolders.push(activeData.id);
      } else {
        targetFolders.push(activeData.id);
      }
      onReorderOrMoveFolder(activeData.id, targetWsId, targetFolders);
      return;
    }

    if (activeData.kind === 'project') {
      let targetWsId: string | undefined;
      let targetFolderId: string | null = null;
      if (overData.kind === 'space') {
        targetWsId = overData.id;
        targetFolderId = null;
      } else if (overData.kind === 'folder') {
        targetWsId = overData.workstreamId;
        targetFolderId = overData.id;
      } else {
        targetWsId = overData.workstreamId;
        targetFolderId = overData.folderId ?? null;
      }
      const ids = projects.map((p) => p.id).filter((id) => id !== activeData.id);
      if (overData.kind === 'project') {
        const toIdx = ids.indexOf(overData.id);
        if (toIdx >= 0) ids.splice(toIdx, 0, activeData.id);
        else ids.push(activeData.id);
      } else {
        ids.push(activeData.id);
      }
      if (onReorderOrMoveProject) {
        onReorderOrMoveProject(activeData.id, targetWsId, targetFolderId, ids);
      } else {
        onMoveProjectToLocation(activeData.id, targetWsId, targetFolderId);
      }
    }
  };

  const counts = useMemo(() => computeSidebarCounts(tasks, projects), [tasks, projects]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Filter visibility: hide hiddenWorkstreamIds unless showAllSpaces is enabled (or searching)
  const visibleWorkstreams = useMemo(
    () =>
      workstreams.filter((ws) => {
        if (!showArchived && ws.isArchived) return false;
        if (!showAllSpaces && !normalizedQuery && hiddenWorkstreamIds.has(ws.id)) return false;
        return true;
      }),
    [workstreams, showArchived, showAllSpaces, hiddenWorkstreamIds, normalizedQuery]
  );

  const matchesQuery = useCallback(
    (text: string) => !normalizedQuery || text.toLowerCase().includes(normalizedQuery),
    [normalizedQuery]
  );

  const filteredTreeWorkstreams = useMemo(() => {
    if (!normalizedQuery) return visibleWorkstreams;
    return visibleWorkstreams.filter((ws) => {
      if (matchesQuery(ws.name)) return true;
      const wsFolders = folders.filter((f) => f.workstreamId === ws.id);
      if (wsFolders.some((f) => matchesQuery(f.name))) return true;
      const wsProjects = projects.filter((p) => p.workstreamId === ws.id);
      return wsProjects.some((p) => matchesQuery(p.title));
    });
  }, [visibleWorkstreams, folders, projects, normalizedQuery, matchesQuery]);

  const favoriteWorkstreams = useMemo(
    () =>
      visibleWorkstreams.filter(
        (ws) => ws.isFavorite && matchesQuery(ws.name)
      ),
    [visibleWorkstreams, matchesQuery]
  );

  const favoriteFolders = useMemo(
    () =>
      folders.filter(
        (f) => f.isFavorite && (showArchived || !f.isArchived) && matchesQuery(f.name)
      ),
    [folders, showArchived, matchesQuery]
  );

  const favoriteProjects = useMemo(
    () =>
      projects.filter(
        (p) => p.isFavorite && (showArchived || !p.isArchived) && matchesQuery(p.title)
      ),
    [projects, showArchived, matchesQuery]
  );

  const legacyProjects = useMemo(
    () =>
      projects.filter(
        (p) =>
          (showArchived || !p.isArchived) &&
          (!p.workstreamId || !workstreams.some((ws) => ws.id === p.workstreamId)) &&
          matchesQuery(p.title)
      ),
    [projects, workstreams, showArchived, matchesQuery]
  );

  const tagsByWorkstream = useMemo(() => {
    const map = new Map<string, Set<string>>();
    const projectMap = new Map(projects.map((p) => [p.id, p]));
    for (const t of tasks) {
      const wsId = t.workstreamId || (t.projectId ? projectMap.get(t.projectId)?.workstreamId : undefined);
      if (!wsId || !Array.isArray(t.tags) || t.tags.length === 0) continue;
      const set = map.get(wsId) ?? new Set<string>();
      for (const tag of t.tags) {
        if (tag.trim()) set.add(tag.trim());
      }
      map.set(wsId, set);
    }
    const out = new Map<string, string[]>();
    for (const [k, v] of map.entries()) out.set(k, [...v].sort((a, b) => a.localeCompare(b)));
    return out;
  }, [tasks, projects]);

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      saveCollapsedIds(next);
      return next;
    });
  };

  const handleSelect = (nextScope: WorkScope) => {
    onSelectScope(nextScope);
    onCloseMobile();
  };

  const isScopeActive = (candidate: WorkScope): boolean => {
    if (candidate.type !== scope.type) return false;
    if (candidate.type === 'workstream' && scope.type === 'workstream') {
      return candidate.workstreamId === scope.workstreamId;
    }
    if (candidate.type === 'folder' && scope.type === 'folder') {
      return candidate.folderId === scope.folderId;
    }
    if (candidate.type === 'project' && scope.type === 'project') {
      return candidate.projectId === scope.projectId;
    }
    if (candidate.type === 'shared_workspace' && scope.type === 'shared_workspace') {
      return candidate.grantId === scope.grantId;
    }
    if (candidate.type === 'shared_workstream' && scope.type === 'shared_workstream') {
      return candidate.grantId === scope.grantId && candidate.workstreamId === scope.workstreamId;
    }
    if (candidate.type === 'shared_folder' && scope.type === 'shared_folder') {
      return candidate.grantId === scope.grantId && candidate.folderId === scope.folderId;
    }
    if (candidate.type === 'shared_project' && scope.type === 'shared_project') {
      return candidate.grantId === scope.grantId && candidate.projectId === scope.projectId;
    }
    return true;
  };

  const commitRename = () => {
    if (!renaming) return;
    const trimmed = renaming.draft.trim();
    if (trimmed) {
      if (renaming.kind === 'space') {
        onRenameWorkstream(renaming.id, trimmed);
      } else if (renaming.kind === 'folder') {
        onRenameFolder?.(renaming.id, trimmed);
      } else {
        onRenameProject(renaming.id, trimmed);
      }
    }
    setRenaming(null);
  };

  const getButtonAnchor = (e: React.MouseEvent<HTMLButtonElement>): MenuAnchorPosition => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: rect.left, y: rect.bottom + 4 };
  };

  const openSearch = () => {
    setSearchOpen(true);
    requestAnimationFrame(() => searchInputRef.current?.focus());
  };

  useEffect(() => {
    const onFocusSidebarSearch = () => {
      setSearchOpen(true);
      requestAnimationFrame(() => {
        searchInputRef.current?.focus();
        searchInputRef.current?.select?.();
      });
    };
    window.addEventListener('work:focus-sidebar-search', onFocusSidebarSearch);
    return () => window.removeEventListener('work:focus-sidebar-search', onFocusSidebarSearch);
  }, []);

  const toggleMenu = (
    next: Exclude<ActiveMenuState, null>,
    triggerEl?: HTMLElement | null
  ) => {
    setActiveMenu((prev) => {
      const sameKind = prev?.kind === next.kind;
      const sameId =
        prev && next && 'id' in prev && 'id' in next
          ? prev.id === next.id
          : prev?.kind === 'quick_create' &&
            next.kind === 'quick_create' &&
            prev.workstreamId === next.workstreamId &&
            prev.folderId === next.folderId &&
            prev.projectId === next.projectId;
      if (sameKind && (sameId || (!('id' in next) && next.kind !== 'quick_create'))) {
        activeTriggerRef.current = null;
        return null;
      }
      activeTriggerRef.current = triggerEl ?? null;
      return next;
    });
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.kind === 'space') onDeleteWorkstream(pendingDelete.id);
    else if (pendingDelete.kind === 'folder') onDeleteFolder?.(pendingDelete.id);
    else onDeleteProject(pendingDelete.id);
    setPendingDelete(null);
  };

  const renderRowActions = (
    active: boolean,
    count: number,
    onMore: (e: React.MouseEvent<HTMLButtonElement>) => void,
    onAdd: (e: React.MouseEvent<HTMLButtonElement>) => void,
    moreLabel: string,
    addLabel: string
  ) => (
    <div className="flex items-center gap-0.5 shrink-0">
      <button
        type="button"
        onClick={onMore}
        className={cn(
          'min-w-11 min-h-11 md:min-w-5 md:min-h-5 md:w-5 md:h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer transition-colors',
          active ? 'flex' : 'flex md:hidden md:group-hover:flex'
        )}
        title={moreLabel}
        aria-label={moreLabel}
      >
        <MoreHorizontal className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onAdd}
        className={cn(
          'min-w-11 min-h-11 md:min-w-5 md:min-h-5 md:w-5 md:h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer transition-colors',
          active ? 'flex' : 'flex md:hidden md:group-hover:flex'
        )}
        title={addLabel}
        aria-label={addLabel}
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
      <span
        className={cn(
          'hidden md:inline text-[10px] font-mono tabular-nums text-[var(--cu-text-muted)] px-1',
          active ? 'md:hidden' : 'md:group-hover:hidden'
        )}
      >
        {count}
      </span>
    </div>
  );

  const renderProjectRow = (project: LifeProject, fallbackColor: string) => {
    const pActive = isScopeActive({ type: 'project', projectId: project.id });
    const pCount = counts.byProject.get(project.id) ?? 0;
    const isRenaming = renaming?.kind === 'project' && renaming.id === project.id;

    return (
      <div
        key={project.id}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setActiveMenu({ kind: 'project', id: project.id, position: { x: e.clientX, y: e.clientY } });
        }}
        className={cn(
          'group min-h-11 md:min-h-7 md:h-7 px-1.5 rounded-md flex items-center justify-between gap-1 cursor-pointer transition-colors',
          pActive
            ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-bold'
            : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] hover:text-[var(--cu-text-primary)]',
          project.isArchived && 'opacity-60'
        )}
      >
        {isRenaming ? (
          <Input
            autoFocus
            dir="auto"
            value={renaming.draft}
            onChange={(e) => setRenaming({ ...renaming, draft: e.target.value })}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                commitRename();
              } else if (e.key === 'Escape') {
                setRenaming(null);
              }
            }}
            className="h-7 md:h-6 px-1.5 py-0 text-xs md:text-[11px] rounded bg-[var(--cu-bg-input)] border-[var(--cu-accent)]"
          />
        ) : (
          <>
            <button
              type="button"
              onClick={() => handleSelect({ type: 'project', projectId: project.id })}
              className="flex items-center gap-1.5 min-w-0 flex-1 text-start cursor-pointer min-h-10 md:min-h-0"
            >
              {project.icon ? (
                <WorkEntityIcon icon={project.icon} className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <List
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: project.color || fallbackColor }}
                />
              )}
              <span dir="auto" className="text-xs md:text-[11.5px] truncate">{project.title}</span>
              {project.isArchived && (
                <span className="text-[9px] px-1 rounded bg-black/5 dark:bg-white/10 text-[var(--cu-text-muted)] shrink-0">
                  {isRtl ? 'مؤرشف' : 'Archived'}
                </span>
              )}
            </button>
            {renderRowActions(
              pActive,
              pCount,
              (e) => {
                e.stopPropagation();
                toggleMenu({ kind: 'project', id: project.id, position: getButtonAnchor(e) }, e.currentTarget);
              },
              (e) => {
                e.stopPropagation();
                toggleMenu(
                  {
                    kind: 'quick_create',
                    workstreamId: project.workstreamId,
                    projectId: project.id,
                    label: project.title,
                    position: getButtonAnchor(e),
                  },
                  e.currentTarget
                );
              },
              isRtl ? 'خيارات القائمة' : 'List options',
              isRtl ? 'إنشاء سريع' : 'Quick create'
            )}
          </>
        )}
      </div>
    );
  };

  const renderFolderRow = (folder: WorkFolder, inFavorites = false) => {
    const isCollapsed = !inFavorites && !normalizedQuery && collapsedIds.has(`fld:${folder.id}`);
    const fActive = isScopeActive({ type: 'folder', folderId: folder.id });
    const fCount = counts.byFolder.get(folder.id) ?? 0;
    const isRenaming = !inFavorites && renaming?.kind === 'folder' && renaming.id === folder.id;

    return (
      <div
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setActiveMenu({ kind: 'folder', id: folder.id, position: { x: e.clientX, y: e.clientY } });
        }}
        className={cn(
          'group min-h-11 md:min-h-7 md:h-7 px-1.5 rounded-md flex items-center justify-between gap-1 cursor-pointer transition-colors',
          fActive
            ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-bold'
            : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] hover:text-[var(--cu-text-primary)]',
          folder.isArchived && 'opacity-60'
        )}
      >
        {isRenaming ? (
          <Input
            autoFocus
            dir="auto"
            value={renaming.draft}
            onChange={(e) => setRenaming({ ...renaming, draft: e.target.value })}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                commitRename();
              } else if (e.key === 'Escape') {
                setRenaming(null);
              }
            }}
            className="h-7 md:h-6 px-1.5 py-0 text-xs md:text-[11px] rounded bg-[var(--cu-bg-input)] border-[var(--cu-accent)]"
          />
        ) : (
          <>
            <div className="flex items-center gap-1 min-w-0 flex-1">
              {!inFavorites && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleCollapse(`fld:${folder.id}`);
                  }}
                  className="min-w-8 min-h-8 md:min-w-4 md:min-h-4 md:w-4 md:h-4 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] shrink-0 cursor-pointer"
                  aria-label={isCollapsed ? 'Expand folder' : 'Collapse folder'}
                >
                  {isCollapsed ? (
                    dir === 'ltr' ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleSelect({ type: 'folder', folderId: folder.id })}
                className="flex items-center gap-1.5 min-w-0 flex-1 text-start cursor-pointer min-h-10 md:min-h-0"
              >
                {isCollapsed ? (
                  <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: folder.color }} />
                ) : (
                  <FolderOpen className="w-3.5 h-3.5 shrink-0" style={{ color: folder.color }} />
                )}
                <span dir="auto" className="text-xs md:text-[11.5px] font-semibold truncate">
                  {folder.name}
                </span>
                {folder.isArchived && (
                  <span className="text-[9px] px-1 rounded bg-black/5 dark:bg-white/10 text-[var(--cu-text-muted)] shrink-0">
                    {isRtl ? 'مؤرشف' : 'Archived'}
                  </span>
                )}
              </button>
            </div>
            {renderRowActions(
              fActive,
              fCount,
              (e) => {
                e.stopPropagation();
                toggleMenu({ kind: 'folder', id: folder.id, position: getButtonAnchor(e) }, e.currentTarget);
              },
              (e) => {
                e.stopPropagation();
                toggleMenu(
                  {
                    kind: 'quick_create',
                    workstreamId: folder.workstreamId,
                    folderId: folder.id,
                    label: folder.name,
                    position: getButtonAnchor(e),
                  },
                  e.currentTarget
                );
              },
              isRtl ? 'خيارات المجلد' : 'Folder options',
              isRtl ? 'إنشاء داخل المجلد' : 'Quick create inside folder'
            )}
          </>
        )}
      </div>
    );
  };

  const renderSpaceRow = (ws: Workstream, inFavorites = false) => {
    const isCollapsed = !inFavorites && !normalizedQuery && collapsedIds.has(ws.id);
    const wsActive = isScopeActive({ type: 'workstream', workstreamId: ws.id });
    const wsCount = counts.byWorkstream.get(ws.id) ?? 0;
    const isRenaming = !inFavorites && renaming?.kind === 'space' && renaming.id === ws.id;
    const isHidden = hiddenWorkstreamIds.has(ws.id);

    return (
      <div
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setActiveMenu({ kind: 'space', id: ws.id, position: { x: e.clientX, y: e.clientY } });
        }}
        className={cn(
          'group min-h-11 md:min-h-8 md:h-8 px-1.5 rounded-md flex items-center justify-between gap-1 cursor-pointer transition-colors',
          wsActive
            ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-text-primary)]'
            : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] hover:text-[var(--cu-text-primary)]',
          (ws.isArchived || isHidden) && 'opacity-65'
        )}
      >
        {isRenaming ? (
          <Input
            autoFocus
            dir="auto"
            value={renaming.draft}
            onChange={(e) => setRenaming({ ...renaming, draft: e.target.value })}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                commitRename();
              } else if (e.key === 'Escape') {
                setRenaming(null);
              }
            }}
            className="h-7 md:h-6 px-1.5 py-0 text-xs rounded bg-[var(--cu-bg-input)] border-[var(--cu-accent)]"
          />
        ) : (
          <>
            <div className="flex items-center gap-1 min-w-0 flex-1">
              {!inFavorites && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleCollapse(ws.id);
                  }}
                  className="min-w-8 min-h-8 md:min-w-4 md:min-h-4 md:w-4 md:h-4 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] shrink-0 cursor-pointer"
                  aria-label={isCollapsed ? 'Expand Space' : 'Collapse Space'}
                >
                  {isCollapsed ? (
                    dir === 'ltr' ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => handleSelect({ type: 'workstream', workstreamId: ws.id })}
                className="flex items-center gap-1.5 min-w-0 flex-1 text-start cursor-pointer min-h-10 md:min-h-0"
              >
                <span
                  className={cn(
                    'w-5 h-5 rounded-md text-[10px] flex items-center justify-center shrink-0 font-bold shadow-xs',
                    getContrastInkClass(ws.color)
                  )}
                  style={{ backgroundColor: ws.color }}
                >
                  <WorkEntityIcon
                    icon={ws.icon}
                    fallbackLetter={ws.name.slice(0, 1).toUpperCase()}
                    className="w-3 h-3"
                  />
                </span>
                <span dir="auto" className="text-xs font-bold truncate">{ws.name}</span>
                {isHidden && (
                  <EyeOff className="w-3 h-3 text-[var(--cu-text-muted)] shrink-0" />
                )}
                {ws.isArchived && (
                  <span className="text-[9px] px-1 rounded bg-black/5 dark:bg-white/10 text-[var(--cu-text-muted)] shrink-0">
                    {isRtl ? 'مؤرشف' : 'Archived'}
                  </span>
                )}
              </button>
            </div>
            {renderRowActions(
              wsActive,
              wsCount,
              (e) => {
                e.stopPropagation();
                toggleMenu({ kind: 'space', id: ws.id, position: getButtonAnchor(e) }, e.currentTarget);
              },
              (e) => {
                e.stopPropagation();
                toggleMenu(
                  {
                    kind: 'quick_create',
                    workstreamId: ws.id,
                    allowFolder: Boolean(onCreateFolder),
                    label: ws.name,
                    position: getButtonAnchor(e),
                  },
                  e.currentTarget
                );
              },
              isRtl ? 'خيارات المساحة' : 'Space options',
              isRtl ? 'إنشاء داخل المساحة' : 'Quick create in Space'
            )}
          </>
        )}
      </div>
    );
  };

  const activeSpaceForMenu =
    activeMenu?.kind === 'space' ? workstreams.find((w) => w.id === activeMenu.id) : undefined;
  const activeFolderForMenu =
    activeMenu?.kind === 'folder' ? folders.find((f) => f.id === activeMenu.id) : undefined;
  const activeProjectForMenu =
    activeMenu?.kind === 'project' ? projects.find((p) => p.id === activeMenu.id) : undefined;

  const hasSidebarFavorites =
    favoritePinPlacement === 'sidebar' &&
    (favoriteWorkstreams.length > 0 || favoriteFolders.length > 0 || favoriteProjects.length > 0);

  const renderSidebarBody = (mobileSheet = false) => (
    <aside
      dir={dir}
      className={cn(
        'relative overflow-hidden flex flex-col h-full bg-[var(--cu-bg-sidebar)] text-[var(--cu-text-primary)] select-none',
        mobileSheet ? 'w-full' : 'w-[252px] shrink-0 border-e border-[var(--cu-border)]'
      )}
    >
      {/* Decorative Corner Artwork (non-interactive, tucked into empty bottom corner) */}
      <WorkSidebarCornerArt atmosphere={workAtmosphere} dir={dir} />

      {/* Header: Spaces + (...) + Search + Collapse + (+) */}
      <div className="relative z-10 min-h-[44px] px-3 flex items-center justify-between border-b border-[var(--cu-border)] shrink-0">
        <span className="text-xs font-extrabold tracking-tight truncate">
          {isRtl ? 'المساحات' : 'Spaces'}
        </span>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={(e) =>
              toggleMenu({ kind: 'sidebar_options', position: getButtonAnchor(e) }, e.currentTarget)
            }
            className="min-w-11 min-h-11 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
            title={isRtl ? 'خيارات المساحات' : 'Spaces options'}
            aria-label={isRtl ? 'خيارات المساحات' : 'Spaces options'}
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => (searchOpen ? (setSearchQuery(''), setSearchOpen(false)) : openSearch())}
            className={cn(
              'min-w-10 min-h-10 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded flex items-center justify-center cursor-pointer transition-colors',
              searchOpen || searchQuery
                ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)]'
            )}
            title={isRtl ? 'بحث في الشجرة' : 'Search sidebar'}
            aria-label={isRtl ? 'بحث في الشجرة' : 'Search sidebar'}
          >
            <Search className="w-3.5 h-3.5" />
          </button>
          {!mobileSheet && (
            <button
              type="button"
              onClick={onCollapseDesktop}
              className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
              title="Close sidebar (Ctrl+\)"
              aria-label="Close sidebar"
            >
              {dir === 'ltr' ? (
                <PanelLeftClose className="w-3.5 h-3.5" />
              ) : (
                <PanelRightClose className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={(e) =>
              toggleMenu({ kind: 'global_create', position: getButtonAnchor(e) }, e.currentTarget)
            }
            className="min-w-11 min-h-11 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] flex items-center justify-center text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
            title={isRtl ? 'إنشاء سريع' : 'Quick Create'}
            aria-label={isRtl ? 'إنشاء سريع' : 'Quick Create'}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Client-Side Search (zero Supabase calls) */}
      {(searchOpen || searchQuery) && (
        <div className="relative z-10 px-2 pt-2 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              dir="auto"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setSearchQuery('');
                  setSearchOpen(false);
                }
              }}
              placeholder={isRtl ? 'ابحث في المساحات...' : 'Search sidebar...'}
              className="w-full min-h-10 md:min-h-8 md:h-8 ps-8 pe-9 md:pe-7 rounded-md border border-[var(--cu-accent)]/70 bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--cu-accent)]/25"
            />
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchOpen(false);
              }}
              aria-label={isRtl ? 'مسح البحث' : 'Clear search'}
              className="min-w-9 min-h-9 md:min-w-5 md:min-h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] absolute end-0.5 md:end-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Tree Body */}
      <div className="relative z-10 flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {/* Daily Focus / LineUp row */}
        {dailyPlanSummary && (
          <button
            type="button"
            onClick={() => handleSelect({ type: 'daily_plan' })}
            className={cn(
              'w-full min-h-11 md:min-h-8 md:h-8 px-2 rounded-md flex items-center justify-between gap-2 text-xs font-bold cursor-pointer transition-colors border',
              isScopeActive({ type: 'daily_plan' })
                ? 'border-amber-500/45 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : dailyPlanSummary.isOverCapacity
                ? 'border-amber-500/35 bg-amber-500/[0.06] text-[var(--cu-text-primary)] hover:bg-amber-500/12'
                : 'border-transparent text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] hover:text-[var(--cu-text-primary)]'
            )}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Sun className="w-3.5 h-3.5 shrink-0 text-amber-500" />
              <span className="truncate">{isRtl ? 'قائمة اليوم' : "Today's List"}</span>
            </span>
            <span className="flex items-center gap-1 shrink-0 tabular-nums">
              {dailyPlanSummary.activeEstimatedMinutes > 0 && (
                <span className="text-[10px] font-mono px-1 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.08] text-[var(--cu-text-muted)]">
                  {formatCompactDuration(dailyPlanSummary.activeEstimatedMinutes, dir)}
                </span>
              )}
              <span
                className={cn(
                  'text-[10px] font-mono min-w-[18px] text-center',
                  dailyPlanSummary.totalCount > 0 ? 'font-bold opacity-95' : 'opacity-65'
                )}
              >
                {dailyPlanSummary.totalCount > 0
                  ? dailyPlanSummary.completedCount > 0
                    ? `${dailyPlanSummary.completedCount}/${dailyPlanSummary.totalCount}`
                    : `${dailyPlanSummary.activeCount}`
                  : '0'}
              </span>
            </span>
          </button>
        )}

        {/* Aggregate All Tasks row */}
        <button
          type="button"
          onClick={() => handleSelect({ type: 'all' })}
          className={cn(
            'w-full min-h-11 md:min-h-8 md:h-8 px-2 rounded-md flex items-center justify-between gap-2 text-xs font-bold cursor-pointer transition-colors',
            isScopeActive({ type: 'all' })
              ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
              : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] hover:text-[var(--cu-text-primary)]'
          )}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isRtl ? 'كل المهام' : 'All Tasks'}</span>
          </span>
          <span className="text-[10px] font-mono tabular-nums opacity-80 shrink-0">
            {counts.totalActive}
          </span>
        </button>

        {/* Favorites Section (when pin placement = sidebar) */}
        {hasSidebarFavorites && (
          <div className="pt-2.5 space-y-0.5">
            <div className="px-2 pb-0.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
              <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400" />
              <span>{isRtl ? 'المفضلة' : 'Favorites'}</span>
            </div>
            {favoriteWorkstreams.map((ws) => (
              <div key={`fav-ws-${ws.id}`}>{renderSpaceRow(ws, true)}</div>
            ))}
            {favoriteFolders.map((fld) => (
              <div key={`fav-fld-${fld.id}`}>{renderFolderRow(fld, true)}</div>
            ))}
            {favoriteProjects.map((project) => (
              <div key={`fav-proj-${project.id}`}>
                {renderProjectRow(
                  project,
                  workstreams.find((w) => w.id === project.workstreamId)?.color || '#3b82f6'
                )}
              </div>
            ))}
          </div>
        )}

        {/* Spaces Tree */}
        <div className="pt-2 space-y-0.5">
          {filteredTreeWorkstreams.length === 0 && normalizedQuery && (
            <div className="py-4 px-2 text-center text-[11px] text-[var(--cu-text-muted)]">
              {isRtl ? 'لا توجد نتائج مطابقة' : 'No matching items'}
            </div>
          )}

          {workstreams.length === 0 && !normalizedQuery && (
            <div className="mx-1 mb-2 p-2.5 rounded-lg border border-dashed border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] space-y-1.5">
              <p className="text-[10.5px] text-[var(--cu-text-muted)] leading-relaxed">
                {isRtl ? 'قسّم شغلك بضغطة واحدة:' : 'Quick start your Spaces:'}
              </p>
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onCreateWorkstream({
                      name: 'الشركة الأساسية',
                      engagementType: 'full_time',
                      color: '#3b82f6',
                      icon: 'building',
                    })
                  }
                  className="min-h-10 md:min-h-7 md:h-7 px-2 rounded-md text-[11px] font-semibold text-start flex items-center gap-1.5 border border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
                >
                  <WorkEntityIcon icon="building" className="w-3.5 h-3.5 text-[#3b82f6]" />
                  <span>+ الشركة الأساسية</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onCreateWorkstream({
                      name: 'شغل بارت تايم',
                      engagementType: 'part_time',
                      color: '#7b68ee',
                      icon: 'clock',
                    })
                  }
                  className="min-h-10 md:min-h-7 md:h-7 px-2 rounded-md text-[11px] font-semibold text-start flex items-center gap-1.5 border border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
                >
                  <WorkEntityIcon icon="clock" className="w-3.5 h-3.5 text-[#7b68ee]" />
                  <span>+ بارت تايم</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onCreateWorkstream({
                      name: 'مشاريع خاصة',
                      engagementType: 'personal',
                      color: '#10b981',
                      icon: 'rocket',
                    })
                  }
                  className="min-h-10 md:min-h-7 md:h-7 px-2 rounded-md text-[11px] font-semibold text-start flex items-center gap-1.5 border border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
                >
                  <WorkEntityIcon icon="rocket" className="w-3.5 h-3.5 text-[#10b981]" />
                  <span>+ مشاريع خاصة</span>
                </button>
              </div>
            </div>
          )}

          <DndContext
            sensors={dndSensors}
            collisionDetection={closestCenter}
            onDragStart={handleTreeDragStart}
            onDragOver={handleTreeDragOver}
            onDragEnd={handleTreeDragEnd}
          >
            {filteredTreeWorkstreams.map((ws) => {
              const isCollapsed = !normalizedQuery && collapsedIds.has(ws.id);
              const wsMatches = matchesQuery(ws.name);
              const wsFolders = folders.filter(
                (f) => f.workstreamId === ws.id && (showArchived || !f.isArchived)
              );
              const visibleFolders = normalizedQuery && !wsMatches
                ? wsFolders.filter(
                    (f) =>
                      matchesQuery(f.name) ||
                      projects.some((p) => p.folderId === f.id && matchesQuery(p.title))
                  )
                : wsFolders;
              const wsFolderIds = new Set(wsFolders.map((f) => f.id));
              const directProjects = projects.filter(
                (p) =>
                  p.workstreamId === ws.id &&
                  (showArchived || !p.isArchived) &&
                  (!p.folderId || !wsFolderIds.has(p.folderId)) &&
                  (wsMatches || matchesQuery(p.title))
              );
              const dndEnabled = !mobileSheet && !renaming && !normalizedQuery;
              const wsDropValid =
                isValidSidebarDrop(activeDrag, {
                  kind: 'space',
                  id: ws.id,
                  label: ws.name,
                  color: ws.color,
                  icon: ws.icon,
                }) &&
                overDrag?.kind === 'space' &&
                overDrag.id === ws.id;

              return (
                <div key={ws.id} className="space-y-0.5">
                  <SidebarDndRow
                    data={{
                      kind: 'space',
                      id: ws.id,
                      label: ws.name,
                      color: ws.color,
                      icon: ws.icon,
                    }}
                    enabled={dndEnabled}
                    isDropTarget={wsDropValid}
                    dropMode={wsDropValid ? (activeDrag?.kind === 'space' ? 'reorder' : 'nest') : null}
                  >
                    {renderSpaceRow(ws)}
                  </SidebarDndRow>

                  {!isCollapsed && (visibleFolders.length > 0 || directProjects.length > 0) && (
                    <div className="ms-4 ps-2 border-s border-[var(--cu-border)] space-y-0.5">
                      {visibleFolders.map((folder) => {
                        const folderCollapsed = !normalizedQuery && collapsedIds.has(`fld:${folder.id}`);
                        const folderProjects = projects.filter(
                          (p) =>
                            p.folderId === folder.id &&
                            (showArchived || !p.isArchived) &&
                            (wsMatches || matchesQuery(folder.name) || matchesQuery(p.title))
                        );
                        const fldDropValid =
                          isValidSidebarDrop(activeDrag, {
                            kind: 'folder',
                            id: folder.id,
                            workstreamId: folder.workstreamId,
                            label: folder.name,
                            color: folder.color,
                          }) &&
                          overDrag?.kind === 'folder' &&
                          overDrag.id === folder.id;

                        return (
                          <div key={folder.id} className="space-y-0.5">
                            <SidebarDndRow
                              data={{
                                kind: 'folder',
                                id: folder.id,
                                workstreamId: folder.workstreamId,
                                label: folder.name,
                                color: folder.color,
                              }}
                              enabled={dndEnabled}
                              isDropTarget={fldDropValid}
                              dropMode={fldDropValid ? (activeDrag?.kind === 'folder' ? 'reorder' : 'nest') : null}
                            >
                              {renderFolderRow(folder)}
                            </SidebarDndRow>
                            {!folderCollapsed && folderProjects.length > 0 && (
                              <div className="ms-4 ps-2 border-s border-[var(--cu-border)] space-y-0.5">
                                {folderProjects.map((project) => {
                                  const projDropValid =
                                    isValidSidebarDrop(activeDrag, {
                                      kind: 'project',
                                      id: project.id,
                                      workstreamId: project.workstreamId,
                                      folderId: project.folderId ?? null,
                                      label: project.title,
                                      color: project.color || folder.color,
                                      icon: project.icon,
                                    }) &&
                                    overDrag?.kind === 'project' &&
                                    overDrag.id === project.id;
                                  return (
                                    <SidebarDndRow
                                      key={project.id}
                                      data={{
                                        kind: 'project',
                                        id: project.id,
                                        workstreamId: project.workstreamId,
                                        folderId: project.folderId ?? null,
                                        label: project.title,
                                        color: project.color || folder.color,
                                        icon: project.icon,
                                      }}
                                      enabled={dndEnabled}
                                      isDropTarget={projDropValid}
                                      dropMode={projDropValid ? 'reorder' : null}
                                    >
                                      {renderProjectRow(project, folder.color)}
                                    </SidebarDndRow>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                      {directProjects.map((project) => {
                        const projDropValid =
                          isValidSidebarDrop(activeDrag, {
                            kind: 'project',
                            id: project.id,
                            workstreamId: project.workstreamId,
                            folderId: project.folderId ?? null,
                            label: project.title,
                            color: project.color || ws.color,
                            icon: project.icon,
                          }) &&
                          overDrag?.kind === 'project' &&
                          overDrag.id === project.id;
                        return (
                          <SidebarDndRow
                            key={project.id}
                            data={{
                              kind: 'project',
                              id: project.id,
                              workstreamId: project.workstreamId,
                              folderId: project.folderId ?? null,
                              label: project.title,
                              color: project.color || ws.color,
                              icon: project.icon,
                            }}
                            enabled={dndEnabled}
                            isDropTarget={projDropValid}
                            dropMode={projDropValid ? 'reorder' : null}
                          >
                            {renderProjectRow(project, ws.color)}
                          </SidebarDndRow>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            <DragOverlay>
              {activeDrag ? (
                <div className="px-2.5 py-1.5 rounded-md border border-[var(--cu-accent)] bg-[var(--cu-bg-elevated)] shadow-lg flex items-center gap-1.5 text-xs font-semibold text-[var(--cu-text-primary)] opacity-95">
                  {activeDrag.kind === 'folder' ? (
                    <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: activeDrag.color }} />
                  ) : activeDrag.kind === 'project' ? (
                    activeDrag.icon ? (
                      <WorkEntityIcon icon={activeDrag.icon} className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <List className="w-3.5 h-3.5 shrink-0" style={{ color: activeDrag.color }} />
                    )
                  ) : (
                    <span
                      className={cn(
                        'w-4 h-4 rounded-sm flex items-center justify-center shrink-0',
                        getContrastInkClass(activeDrag.color)
                      )}
                      style={{ backgroundColor: activeDrag.color }}
                    >
                      <WorkEntityIcon icon={activeDrag.icon} fallbackLetter={activeDrag.label.slice(0, 1)} className="w-2.5 h-2.5" />
                    </span>
                  )}
                  <span dir="auto" className="truncate max-w-[180px]">{activeDrag.label}</span>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>

          {/* Unassigned Lists */}
          {legacyProjects.length > 0 && (
            <div className="pt-2 space-y-0.5">
              <div className="px-2 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
                {isRtl ? 'قوائم بدون مساحة' : 'Unassigned Lists'}
              </div>
              {legacyProjects.map((project) => renderProjectRow(project, '#87909e'))}
            </div>
          )}

          {/* New Space CTA */}
          <button
            type="button"
            onClick={() => onCreateWorkstream()}
            className="w-full min-h-11 md:min-h-8 md:h-8 mt-1 px-2 rounded-md flex items-center gap-1.5 text-xs font-semibold text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isRtl ? 'مساحة جديدة' : 'New Space'}</span>
          </button>

          {/* Shared with me */}
          {(incomingPendingGrants.length > 0 || sharedBundles.length > 0) && (
            <div className="pt-3 mt-2 border-t border-[var(--cu-border)] space-y-1">
              <div className="px-2 pb-0.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
                <span className="flex items-center gap-1.5">
                  <Users className="w-3 h-3 text-[var(--cu-accent)]" />
                  <span>Shared with me</span>
                </span>
                {incomingPendingGrants.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[var(--cu-accent)] text-white text-[9px] font-extrabold tabular-nums">
                    {incomingPendingGrants.length}
                  </span>
                )}
              </div>

              {incomingPendingGrants.map((grant) => {
                const inviter =
                  participantNames[grant.invitedByUserId] ||
                  grant.partnerDisplayName ||
                  (isRtl ? 'متعاون' : 'Collaborator');
                const grantKind =
                  grant.userSpaceId === 'work'
                    ? 'workspace'
                    : grant.workstreamId
                    ? 'workstream'
                    : grant.folderId
                    ? 'folder'
                    : 'project';
                const scopeDesc = describeWorkShareScope(
                  grantKind,
                  grant.includeChildren !== false,
                  dir
                );
                return (
                  <div
                    key={grant.id}
                    className="mx-1 p-2 rounded-lg border border-[var(--cu-accent)]/35 bg-[var(--cu-accent-soft)] space-y-1.5"
                  >
                    <div dir="auto" className="text-[11px] font-bold text-[var(--cu-text-primary)] truncate">
                      {grant.targetTitle || `${inviter} · ${scopeDesc.kindLabel}`}
                    </div>
                    <div className="flex items-center flex-wrap gap-1 text-[9.5px] text-[var(--cu-text-secondary)]">
                      <span dir="auto" className="truncate max-w-[110px]">{inviter}</span>
                      <span>·</span>
                      <span className="font-semibold text-[var(--cu-accent)]">{scopeDesc.modeBadge}</span>
                      <span className="px-1 py-0.2 rounded bg-[var(--cu-bg-elevated)] border border-[var(--cu-border)] font-bold">
                        {grant.permission === 'edit' ? (isRtl ? 'تعديل' : 'Edit') : isRtl ? 'عرض' : 'View'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onRespondShareGrant?.(grant.id, true)}
                        className="flex-1 min-h-9 md:min-h-6 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-[10.5px] font-bold cursor-pointer"
                      >
                        {isRtl ? 'قبول' : 'Accept'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondShareGrant?.(grant.id, false)}
                        className="flex-1 min-h-9 md:min-h-6 rounded-md border border-[var(--cu-border-strong)] hover:bg-[var(--cu-bg-surface-hover)] text-[10.5px] font-semibold cursor-pointer"
                      >
                        {isRtl ? 'رفض' : 'Decline'}
                      </button>
                    </div>
                  </div>
                );
              })}

              {sharedBundles.map((bundle) => {
                const ownerId = bundle.grant.invitedByUserId;
                const grantId = bundle.grant.id;
                const rootKey = `root:${grantId}`;
                const hasChildren =
                  (bundle.targetKind === 'workspace' &&
                    (bundle.workstreams.length > 0 || bundle.projects.length > 0)) ||
                  (bundle.targetKind === 'workstream' &&
                    (bundle.folders.length > 0 || bundle.projects.length > 0)) ||
                  (bundle.targetKind === 'folder' && bundle.projects.length > 0);
                const rootExpanded = expandedSharedIds.has(rootKey);
                const bundleScope: WorkScope =
                  bundle.targetKind === 'workspace'
                    ? { type: 'shared_workspace', grantId, ownerId }
                    : bundle.targetKind === 'workstream'
                    ? { type: 'shared_workstream', grantId, ownerId, workstreamId: bundle.targetId }
                    : bundle.targetKind === 'folder'
                    ? { type: 'shared_folder', grantId, ownerId, folderId: bundle.targetId }
                    : { type: 'shared_project', grantId, ownerId, projectId: bundle.targetId };
                const active = isScopeActive(bundleScope);
                const bundleDesc = describeWorkShareScope(
                  bundle.targetKind,
                  bundle.includeChildren !== false,
                  dir
                );

                const renderSharedProjectRow = (proj: LifeProject, indentClass: string) => {
                  const pScope: WorkScope = {
                    type: 'shared_project',
                    grantId,
                    ownerId,
                    projectId: proj.id,
                  };
                  const projTasks = bundle.tasks.filter((t) => t.projectId === proj.id);
                  const pCount = projTasks.filter((t) => !t.isCompleted).length;
                  const pAttCount = projTasks.reduce((s, t) => s + (t.attachments?.length ?? 0), 0);
                  return (
                    <div
                      key={`sp:${grantId}:${proj.id}`}
                      className={cn(
                        'group/sp flex items-center gap-0.5 rounded-md transition-colors pe-1',
                        indentClass,
                        isScopeActive(pScope)
                          ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                          : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)]'
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelect(pScope)}
                        className="flex-1 min-w-0 min-h-9 md:min-h-7 py-1 flex items-center justify-between gap-1.5 text-start cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <List className="w-3 h-3 shrink-0" style={{ color: proj.color || bundle.color }} />
                          <span dir="auto" className="text-[11px] truncate">{proj.title}</span>
                        </span>
                        {bundle.includeChildren !== false && pCount > 0 && (
                          <span className="text-[9.5px] font-mono tabular-nums text-[var(--cu-text-muted)] shrink-0">
                            {pCount}
                          </span>
                        )}
                      </button>
                      {onRequestCrossSpaceTransfer && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRequestCrossSpaceTransfer({
                              entityKind: 'project',
                              sourceId: proj.id,
                              sourceTitle: proj.title,
                              sourceOwnerId: ownerId,
                              sourceOwnerName: bundle.ownerName,
                              sourceIsShared: true,
                              canMoveSource: bundle.grant.permission === 'edit',
                              taskCount: projTasks.length,
                              attachmentCount: pAttCount,
                            });
                          }}
                          title={isRtl ? 'نقل أو نسخ إلى مساحة...' : 'Move or copy to Space...'}
                          aria-label={isRtl ? 'نقل أو نسخ إلى مساحة' : 'Move or copy to Space'}
                          className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] md:opacity-0 md:group-hover/sp:opacity-100 focus-visible:opacity-100 cursor-pointer shrink-0 transition-opacity"
                        >
                          <ArrowLeftRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                };

                const renderSharedFolderNode = (fld: WorkFolder, indentClass: string, childIndent: string) => {
                  const fldKey = `fld:${grantId}:${fld.id}`;
                  const fldExpanded = expandedSharedIds.has(fldKey);
                  const fProjects = bundle.projects.filter((p) => p.folderId === fld.id);
                  const fScope: WorkScope = {
                    type: 'shared_folder',
                    grantId,
                    ownerId,
                    folderId: fld.id,
                  };
                  return (
                    <div key={fldKey} className="space-y-0.5">
                      <div className={cn('flex items-center gap-0.5', indentClass)}>
                        {fProjects.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => toggleSharedExpand(fldKey)}
                            className="w-5 h-5 flex items-center justify-center rounded hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-muted)] cursor-pointer shrink-0"
                            aria-label={isRtl ? 'تبديل المجلد' : 'Toggle folder'}
                          >
                            {fldExpanded ? (
                              <ChevronDown className="w-3 h-3" />
                            ) : isRtl ? (
                              <ChevronLeft className="w-3 h-3" />
                            ) : (
                              <ChevronRight className="w-3 h-3" />
                            )}
                          </button>
                        ) : (
                          <span className="w-5 shrink-0" />
                        )}
                        <div
                          className={cn(
                            'group/sf flex-1 min-w-0 flex items-center gap-1 rounded-md pe-1 transition-colors',
                            isScopeActive(fScope)
                              ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                              : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)]'
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelect(fScope)}
                            className="flex-1 min-h-9 md:min-h-7 px-1.5 py-1 flex items-center gap-1.5 text-start cursor-pointer min-w-0"
                          >
                            <Folder className="w-3 h-3 shrink-0" style={{ color: fld.color || bundle.color }} />
                            <span dir="auto" className="text-[11px] font-medium truncate">{fld.name}</span>
                          </button>
                          {onRequestCrossSpaceTransfer && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const fldProjIds = new Set(fProjects.map((p) => p.id));
                                const fldTasks = bundle.tasks.filter(
                                  (t) => t.projectId && fldProjIds.has(t.projectId)
                                );
                                onRequestCrossSpaceTransfer({
                                  entityKind: 'folder',
                                  sourceId: fld.id,
                                  sourceTitle: fld.name,
                                  sourceOwnerId: ownerId,
                                  sourceOwnerName: bundle.ownerName,
                                  sourceIsShared: true,
                                  canMoveSource: bundle.grant.permission === 'edit',
                                  taskCount: fldTasks.length,
                                  attachmentCount: fldTasks.reduce(
                                    (s, t) => s + (t.attachments?.length ?? 0),
                                    0
                                  ),
                                });
                              }}
                              title={isRtl ? 'نقل أو نسخ المجلد...' : 'Move or copy folder...'}
                              aria-label={isRtl ? 'نقل أو نسخ المجلد' : 'Move or copy folder'}
                              className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] md:opacity-0 md:group-hover/sf:opacity-100 focus-visible:opacity-100 cursor-pointer shrink-0 transition-opacity"
                            >
                              <ArrowLeftRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      {fldExpanded && fProjects.map((p) => renderSharedProjectRow(p, childIndent))}
                    </div>
                  );
                };

                const isPersonalCtx = sharedSpaceContextMap[grantId] === 'personal';

                return (
                  <div key={grantId} className="space-y-0.5">
                    <div className="group/sb flex items-center gap-0.5">
                      {hasChildren && (
                        <button
                          type="button"
                          onClick={() => toggleSharedExpand(rootKey)}
                          className="w-5 h-5 flex items-center justify-center rounded hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-muted)] cursor-pointer shrink-0"
                          aria-label={isRtl ? 'توسيع أو طي' : 'Expand or collapse'}
                        >
                          {rootExpanded ? (
                            <ChevronDown className="w-3 h-3" />
                          ) : isRtl ? (
                            <ChevronLeft className="w-3 h-3" />
                          ) : (
                            <ChevronRight className="w-3 h-3" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSelect(bundleScope)}
                        title={`${bundleDesc.kindLabel} · ${bundleDesc.modeBadge}`}
                        className={cn(
                          'flex-1 min-w-0 min-h-11 md:min-h-8 px-2 py-1.5 rounded-md flex items-center justify-between gap-1.5 text-start cursor-pointer transition-colors',
                          active
                            ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                            : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)]'
                        )}
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          {bundle.targetKind === 'workspace' ? (
                            <Layers className="w-3.5 h-3.5 shrink-0 text-[var(--cu-accent)]" />
                          ) : bundle.targetKind === 'folder' ? (
                            <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: bundle.color }} />
                          ) : bundle.targetKind === 'project' ? (
                            <List className="w-3.5 h-3.5 shrink-0" style={{ color: bundle.color }} />
                          ) : (
                            <span
                              className={cn(
                                'w-4 h-4 rounded text-[9px] font-bold flex items-center justify-center shrink-0',
                                getContrastInkClass(bundle.color)
                              )}
                              style={{ backgroundColor: bundle.color }}
                            >
                              <WorkEntityIcon
                                icon={bundle.icon}
                                fallbackLetter={bundle.title.slice(0, 1)}
                                className="w-2.5 h-2.5"
                              />
                            </span>
                          )}
                          <span dir="auto" className="text-[11px] font-semibold truncate">
                            {bundle.title}
                          </span>
                        </span>
                        <span className="flex items-center gap-1 shrink-0">
                          {bundle.targetKind !== 'workspace' && bundle.includeChildren === false && (
                            <span className="text-[8.5px] font-bold px-1 py-0.5 rounded bg-[var(--cu-bg-column)] text-[var(--cu-text-muted)]">
                              {isRtl ? 'فقط' : 'Only'}
                            </span>
                          )}
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[var(--cu-bg-elevated)] border border-[var(--cu-border)] text-[var(--cu-text-muted)]">
                            {bundle.grant.permission === 'edit' ? (isRtl ? 'تعديل' : 'Edit') : isRtl ? 'عرض' : 'View'}
                          </span>
                        </span>
                      </button>
                      {onToggleSharedSpaceContext && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleSharedSpaceContext(grantId);
                          }}
                          title={
                            isPersonalCtx
                              ? isRtl
                                ? 'مصنّفة كـ «شخصي» في قائمة اليوم — اضغط للتبديل إلى «عمل» (لديك فقط)'
                                : "Classified as Personal in Today's List — click to switch to Work (local only)"
                              : isRtl
                              ? 'تصنيف كـ «شخصي» في قائمة اليوم (لديك فقط)'
                              : "Classify as Personal in Today's List (local only)"
                          }
                          aria-label={
                            isPersonalCtx
                              ? isRtl
                                ? 'تبديل تصنيف المساحة المشتركة إلى عمل'
                                : 'Switch shared space classification to Work'
                              : isRtl
                              ? 'تصنيف المساحة المشتركة كـ شخصي'
                              : 'Classify shared space as Personal'
                          }
                          className={cn(
                            'rounded border flex items-center justify-center gap-0.5 shrink-0 cursor-pointer transition-all',
                            isPersonalCtx
                              ? 'h-6 px-1.5 border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 text-[9px] font-bold opacity-100'
                              : 'w-6 h-6 border-transparent text-[var(--cu-text-muted)] hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-500/10 md:opacity-0 md:group-hover/sb:opacity-100 focus-visible:opacity-100'
                          )}
                        >
                          {isPersonalCtx ? (
                            <>
                              <User className="w-2.5 h-2.5 shrink-0" />
                              <span>{isRtl ? 'شخصي' : 'Personal'}</span>
                            </>
                          ) : (
                            <Briefcase className="w-3 h-3 shrink-0" />
                          )}
                        </button>
                      )}
                    </div>

                    {rootExpanded && hasChildren && (
                      <div className="space-y-0.5 pt-0.5">
                        {bundle.targetKind === 'workspace' && (
                          <>
                            {bundle.workstreams.map((ws) => {
                              const wsKey = `ws:${grantId}:${ws.id}`;
                              const wsExpanded = expandedSharedIds.has(wsKey);
                              const wsFolders = bundle.folders.filter((f) => f.workstreamId === ws.id);
                              const wsDirectProjects = bundle.projects.filter(
                                (p) => p.workstreamId === ws.id && !p.folderId
                              );
                              const wsHasKids = wsFolders.length > 0 || wsDirectProjects.length > 0;
                              const wsScope: WorkScope = {
                                type: 'shared_workstream',
                                grantId,
                                ownerId,
                                workstreamId: ws.id,
                              };
                              return (
                                <div key={wsKey} className="space-y-0.5">
                                  <div className="flex items-center gap-0.5 ps-3">
                                    {wsHasKids ? (
                                      <button
                                        type="button"
                                        onClick={() => toggleSharedExpand(wsKey)}
                                        className="w-5 h-5 flex items-center justify-center rounded hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-muted)] cursor-pointer shrink-0"
                                        aria-label={isRtl ? 'تبديل المساحة' : 'Toggle space'}
                                      >
                                        {wsExpanded ? (
                                          <ChevronDown className="w-3 h-3" />
                                        ) : isRtl ? (
                                          <ChevronLeft className="w-3 h-3" />
                                        ) : (
                                          <ChevronRight className="w-3 h-3" />
                                        )}
                                      </button>
                                    ) : (
                                      <span className="w-5 shrink-0" />
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleSelect(wsScope)}
                                      className={cn(
                                        'flex-1 min-h-9 md:min-h-7 px-1.5 py-1 rounded-md flex items-center gap-1.5 text-start cursor-pointer transition-colors min-w-0',
                                        isScopeActive(wsScope)
                                          ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                                          : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)]'
                                      )}
                                    >
                                      <span
                                        className={cn(
                                          'w-3.5 h-3.5 rounded text-[8px] font-bold flex items-center justify-center shrink-0',
                                          getContrastInkClass(ws.color)
                                        )}
                                        style={{ backgroundColor: ws.color }}
                                      >
                                        <WorkEntityIcon
                                          icon={ws.icon}
                                          fallbackLetter={ws.name.slice(0, 1)}
                                          className="w-2.5 h-2.5"
                                        />
                                      </span>
                                      <span dir="auto" className="text-[11px] font-semibold truncate">
                                        {ws.name}
                                      </span>
                                    </button>
                                  </div>
                                  {wsExpanded && (
                                    <div className="space-y-0.5">
                                      {wsFolders.map((fld) =>
                                        renderSharedFolderNode(fld, 'ps-7', 'ps-12')
                                      )}
                                      {wsDirectProjects.map((proj) =>
                                        renderSharedProjectRow(proj, 'ps-9')
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                            {bundle.projects
                              .filter((p) => !p.workstreamId && !p.folderId)
                              .map((proj) => renderSharedProjectRow(proj, 'ps-6'))}
                          </>
                        )}

                        {bundle.targetKind === 'workstream' && (
                          <>
                            {bundle.folders.map((fld) =>
                              renderSharedFolderNode(fld, 'ps-4', 'ps-9')
                            )}
                            {bundle.projects
                              .filter((p) => !p.folderId)
                              .map((proj) => renderSharedProjectRow(proj, 'ps-6'))}
                          </>
                        )}

                        {bundle.targetKind === 'folder' &&
                          bundle.projects.map((proj) => renderSharedProjectRow(proj, 'ps-6'))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );

  return (
    <WorkMenuTriggerContext.Provider value={activeTriggerRef}>
      {/* Desktop sidebar */}
      {isOpen && <div className="hidden lg:flex h-full shrink-0">{renderSidebarBody(false)}</div>}

      {/* Mobile Vaul Drawer */}
      <Drawer open={isMobileOpen} onOpenChange={(next) => { if (!next) onCloseMobile(); }}>
        <DrawerContent dir={dir} className="lg:hidden p-0 h-[85dvh] max-h-[85dvh]">
          <div data-vaul-no-drag className="flex-1 min-h-0 overflow-hidden">
            {renderSidebarBody(true)}
          </div>
        </DrawerContent>
      </Drawer>

      {/* Single-mount Context & Quick Create Menus */}
      {activeMenu?.kind === 'sidebar_options' && (
        <SidebarOptionsMenu
          dir={dir}
          position={activeMenu.position}
          showAllSpaces={showAllSpaces}
          showArchived={showArchived}
          onClose={() => setActiveMenu(null)}
          onCreateSpace={() => onCreateWorkstream()}
          onShareWorkspace={onShareWorkspace}
          onManageSpaces={() => setManageSpacesOpen(true)}
          onToggleShowAllSpaces={() => onToggleShowAllSpaces?.()}
          onToggleShowArchived={() => onToggleShowArchived?.()}
        />
      )}

      {activeMenu?.kind === 'global_create' && (
        <GlobalQuickCreateMenu
          dir={dir}
          position={activeMenu.position}
          onClose={() => setActiveMenu(null)}
          onCreateTask={() => onCreateTaskInContext({})}
          onCreateList={() => onCreateProject()}
          onCreateSpace={() => onCreateWorkstream()}
          onApplyTemplate={(tpl) => onApplyTemplate?.(tpl)}
        />
      )}

      {activeSpaceForMenu && activeMenu?.kind === 'space' && (
        <SpaceContextMenu
          dir={dir}
          workstream={activeSpaceForMenu}
          availableTags={tagsByWorkstream.get(activeSpaceForMenu.id) ?? []}
          isHidden={hiddenWorkstreamIds.has(activeSpaceForMenu.id)}
          pinPlacement={favoritePinPlacement}
          position={activeMenu.position}
          onClose={() => setActiveMenu(null)}
          onToggleFavorite={() => onToggleFavoriteWorkstream(activeSpaceForMenu)}
          onChangeFavoritePlacement={(p) => onChangeFavoritePlacement?.(p)}
          onStartRename={() =>
            setRenaming({ kind: 'space', id: activeSpaceForMenu.id, draft: activeSpaceForMenu.name })
          }
          onCopyLink={() => {
            const url = `${window.location.origin}/work?workstream=${encodeURIComponent(activeSpaceForMenu.id)}`;
            void copyText(url, `رابط المساحة "${activeSpaceForMenu.name}"`);
          }}
          onCopyId={() => void copyText(activeSpaceForMenu.id, 'معرّف المساحة')}
          onOpenNewTab={() =>
            window.open(
              `${window.location.origin}/work?workstream=${encodeURIComponent(activeSpaceForMenu.id)}`,
              '_blank',
              'noopener,noreferrer'
            )
          }
          onCreateProject={() => onCreateProject(activeSpaceForMenu.id)}
          onCreateFolder={onCreateFolder ? () => onCreateFolder(activeSpaceForMenu.id) : undefined}
          onCreateTask={() => onCreateTaskInContext({ workstreamId: activeSpaceForMenu.id })}
          onQuickAppearance={(patch) => onQuickAppearanceWorkstream(activeSpaceForMenu.id, patch)}
          onEditStatuses={
            onEditStatuses
              ? () => onEditStatuses({ kind: 'workstream', id: activeSpaceForMenu.id, name: activeSpaceForMenu.name })
              : undefined
          }
          onFilterByTag={(tag) => onFilterByTag?.(tag, activeSpaceForMenu.id)}
          onEdit={() => onEditWorkstream(activeSpaceForMenu)}
          onToggleHide={() => onToggleHideWorkstream?.(activeSpaceForMenu.id)}
          onDuplicate={() => onDuplicateWorkstream(activeSpaceForMenu.id)}
          onToggleArchive={() =>
            onToggleArchiveWorkstream(activeSpaceForMenu.id, !activeSpaceForMenu.isArchived)
          }
          onRequestDelete={() =>
            setPendingDelete({
              kind: 'space',
              id: activeSpaceForMenu.id,
              name: activeSpaceForMenu.name,
            })
          }
          onOpenShare={
            onOpenShare
              ? () =>
                  onOpenShare({
                    kind: 'workstream',
                    id: activeSpaceForMenu.id,
                    name: activeSpaceForMenu.name,
                    color: activeSpaceForMenu.color,
                    icon: activeSpaceForMenu.icon,
                    isPrivate: activeSpaceForMenu.isPrivate,
                  })
              : undefined
          }
        />
      )}

      {activeFolderForMenu && activeMenu?.kind === 'folder' && (
        <FolderContextMenu
          dir={dir}
          folder={activeFolderForMenu}
          workstreams={workstreams}
          pinPlacement={favoritePinPlacement}
          position={activeMenu.position}
          onClose={() => setActiveMenu(null)}
          onToggleFavorite={() => onToggleFavoriteFolder?.(activeFolderForMenu)}
          onChangeFavoritePlacement={(p) => onChangeFavoritePlacement?.(p)}
          onStartRename={() =>
            setRenaming({ kind: 'folder', id: activeFolderForMenu.id, draft: activeFolderForMenu.name })
          }
          onCopyLink={() => {
            const url = `${window.location.origin}/work?folder=${encodeURIComponent(activeFolderForMenu.id)}`;
            void copyText(url, `رابط المجلد "${activeFolderForMenu.name}"`);
          }}
          onCopyId={() => void copyText(activeFolderForMenu.id, 'معرّف المجلد')}
          onOpenNewTab={() =>
            window.open(
              `${window.location.origin}/work?folder=${encodeURIComponent(activeFolderForMenu.id)}`,
              '_blank',
              'noopener,noreferrer'
            )
          }
          onCreateProject={() => onCreateProject(activeFolderForMenu.workstreamId, activeFolderForMenu.id)}
          onQuickAppearance={(patch) => onQuickAppearanceFolder?.(activeFolderForMenu.id, patch)}
          onEditStatuses={
            onEditStatuses
              ? () => onEditStatuses({ kind: 'folder', id: activeFolderForMenu.id, name: activeFolderForMenu.name })
              : undefined
          }
          onMoveToWorkstream={(wsId) => onMoveFolderToWorkstream?.(activeFolderForMenu.id, wsId)}
          sharedDestinations={
            onRequestCrossSpaceTransfer && currentUserId
              ? buildTransferDestinations({
                  currentUserId,
                  ownWorkstreams: [],
                  ownFolders: [],
                  sharedBundles,
                  entityKind: 'folder',
                  dir,
                })
              : []
          }
          onCrossSpaceTransfer={
            onRequestCrossSpaceTransfer && currentUserId
              ? (target: WorkTransferDestination) => {
                  const fldProjIds = new Set(
                    projects.filter((p) => p.folderId === activeFolderForMenu.id).map((p) => p.id)
                  );
                  const fldTasks = tasks.filter(
                    (t) => t.projectId && fldProjIds.has(t.projectId)
                  );
                  onRequestCrossSpaceTransfer({
                    entityKind: 'folder',
                    sourceId: activeFolderForMenu.id,
                    sourceTitle: activeFolderForMenu.name,
                    sourceOwnerId: currentUserId,
                    sourceOwnerName: dir === 'rtl' ? 'مساحاتي' : 'My Spaces',
                    sourceIsShared: false,
                    canMoveSource: true,
                    taskCount: fldTasks.length,
                    attachmentCount: fldTasks.reduce(
                      (s, t) => s + (t.attachments?.length ?? 0),
                      0
                    ),
                    initialTarget: target,
                  });
                }
              : undefined
          }
          onEdit={() => onEditFolder?.(activeFolderForMenu)}
          onDuplicate={() => onDuplicateFolder?.(activeFolderForMenu.id)}
          onToggleArchive={() =>
            onToggleArchiveFolder?.(activeFolderForMenu.id, !activeFolderForMenu.isArchived)
          }
          onRequestDelete={() =>
            setPendingDelete({
              kind: 'folder',
              id: activeFolderForMenu.id,
              name: activeFolderForMenu.name,
            })
          }
          onOpenShare={
            onOpenShare
              ? () =>
                  onOpenShare({
                    kind: 'folder',
                    id: activeFolderForMenu.id,
                    name: activeFolderForMenu.name,
                    color: activeFolderForMenu.color,
                    icon: activeFolderForMenu.icon,
                    workstreamId: activeFolderForMenu.workstreamId,
                    isPrivate: activeFolderForMenu.isPrivate,
                  })
              : undefined
          }
        />
      )}

      {activeProjectForMenu && activeMenu?.kind === 'project' && (
        <ProjectContextMenu
          dir={dir}
          project={activeProjectForMenu}
          workstreams={workstreams}
          folders={folders.filter((f) => showArchived || !f.isArchived)}
          pinPlacement={favoritePinPlacement}
          position={activeMenu.position}
          onClose={() => setActiveMenu(null)}
          onToggleFavorite={() => onToggleFavoriteProject(activeProjectForMenu)}
          onChangeFavoritePlacement={(p) => onChangeFavoritePlacement?.(p)}
          onStartRename={() =>
            setRenaming({ kind: 'project', id: activeProjectForMenu.id, draft: activeProjectForMenu.title })
          }
          onCopyLink={() => {
            const url = `${window.location.origin}/work?project=${encodeURIComponent(activeProjectForMenu.id)}`;
            void copyText(url, `رابط القائمة "${activeProjectForMenu.title}"`);
          }}
          onCopyId={() => void copyText(activeProjectForMenu.id, 'معرّف القائمة')}
          onOpenNewTab={() =>
            window.open(
              `${window.location.origin}/work?project=${encodeURIComponent(activeProjectForMenu.id)}`,
              '_blank',
              'noopener,noreferrer'
            )
          }
          onOpenHub={() => {
            onOpenProjectHub(activeProjectForMenu);
            onCloseMobile();
          }}
          onCreateTask={() =>
            onCreateTaskInContext({
              workstreamId: activeProjectForMenu.workstreamId,
              projectId: activeProjectForMenu.id,
            })
          }
          onQuickAppearance={(patch) => onQuickAppearanceProject(activeProjectForMenu.id, patch)}
          onEditStatuses={
            onEditStatuses
              ? () => onEditStatuses({ kind: 'project', id: activeProjectForMenu.id, name: activeProjectForMenu.title })
              : undefined
          }
          onMoveToLocation={(wsId, fldId) =>
            onMoveProjectToLocation(activeProjectForMenu.id, wsId, fldId)
          }
          sharedDestinations={
            onRequestCrossSpaceTransfer && currentUserId
              ? buildTransferDestinations({
                  currentUserId,
                  ownWorkstreams: [],
                  ownFolders: [],
                  sharedBundles,
                  entityKind: 'project',
                  dir,
                })
              : []
          }
          onCrossSpaceTransfer={
            onRequestCrossSpaceTransfer && currentUserId
              ? (target: WorkTransferDestination) => {
                  const projTasks = tasks.filter((t) => t.projectId === activeProjectForMenu.id);
                  onRequestCrossSpaceTransfer({
                    entityKind: 'project',
                    sourceId: activeProjectForMenu.id,
                    sourceTitle: activeProjectForMenu.title,
                    sourceOwnerId: currentUserId,
                    sourceOwnerName: dir === 'rtl' ? 'مساحاتي' : 'My Spaces',
                    sourceIsShared: false,
                    canMoveSource: true,
                    taskCount: projTasks.length,
                    attachmentCount: projTasks.reduce(
                      (s, t) => s + (t.attachments?.length ?? 0),
                      0
                    ),
                    initialTarget: target,
                  });
                }
              : undefined
          }
          onEdit={() => onEditProject(activeProjectForMenu)}
          onDuplicate={(includeTasks) => onDuplicateProject(activeProjectForMenu.id, includeTasks)}
          onToggleArchive={() =>
            onToggleArchiveProject(activeProjectForMenu.id, !activeProjectForMenu.isArchived)
          }
          onRequestDelete={() =>
            setPendingDelete({
              kind: 'project',
              id: activeProjectForMenu.id,
              name: activeProjectForMenu.title,
            })
          }
          onOpenShare={
            onOpenShare
              ? () =>
                  onOpenShare({
                    kind: 'project',
                    id: activeProjectForMenu.id,
                    name: activeProjectForMenu.title,
                    color: activeProjectForMenu.color,
                    icon: activeProjectForMenu.icon,
                    workstreamId: activeProjectForMenu.workstreamId,
                    folderId: activeProjectForMenu.folderId,
                  })
              : undefined
          }
        />
      )}

      {activeMenu?.kind === 'quick_create' && (
        <QuickCreatePopover
          dir={dir}
          position={activeMenu.position}
          contextLabel={activeMenu.label}
          onClose={() => setActiveMenu(null)}
          onCreateTask={() =>
            onCreateTaskInContext({
              workstreamId: activeMenu.workstreamId,
              projectId: activeMenu.projectId,
            })
          }
          onCreateProject={() => onCreateProject(activeMenu.workstreamId, activeMenu.folderId)}
          onCreateFolder={
            activeMenu.allowFolder && activeMenu.workstreamId && onCreateFolder
              ? () => onCreateFolder(activeMenu.workstreamId!)
              : undefined
          }
        />
      )}

      {/* Manage Spaces Modal */}
      <ResponsiveOverlay
        open={manageSpacesOpen}
        onOpenChange={setManageSpacesOpen}
        dir={dir}
        kind="details"
        title={isRtl ? 'إدارة المساحات' : 'Manage Spaces'}
        description={isRtl ? 'تحكم في إظهار وإخفاء وأرشفة المساحات' : 'Show, hide, favorite, or archive Spaces'}
        desktopClassName="max-w-md rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-lg"
      >
        <div className="space-y-1.5">
          {workstreams.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--cu-text-muted)]">
              {isRtl ? 'لا توجد مساحات بعد' : 'No Spaces yet'}
            </p>
          ) : (
            workstreams.map((ws) => {
              const hidden = hiddenWorkstreamIds.has(ws.id);
              return (
                <div
                  key={ws.id}
                  className="p-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={cn(
                        'w-6 h-6 rounded-md text-xs flex items-center justify-center shrink-0',
                        getContrastInkClass(ws.color)
                      )}
                      style={{ backgroundColor: ws.color }}
                    >
                      {ws.icon || ws.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0">
                      <div dir="auto" className="text-xs font-bold truncate">{ws.name}</div>
                      <div className="text-[10px] text-[var(--cu-text-muted)] flex items-center gap-1.5">
                        {hidden && <span>{isRtl ? 'مخفية' : 'Hidden'}</span>}
                        {ws.isArchived && <span>{isRtl ? 'مؤرشفة' : 'Archived'}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleFavoriteWorkstream(ws)}
                      className={cn(
                        'min-w-9 min-h-9 md:min-w-7 md:min-h-7 rounded-md flex items-center justify-center cursor-pointer hover:bg-black/5 dark:hover:bg-white/10',
                        ws.isFavorite ? 'text-amber-400' : 'text-[var(--cu-text-muted)]'
                      )}
                      aria-label="Favorite"
                    >
                      <Star className={cn('w-3.5 h-3.5', ws.isFavorite && 'fill-amber-400')} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleHideWorkstream?.(ws.id)}
                      className="min-w-9 min-h-9 md:min-w-7 md:min-h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      aria-label={hidden ? 'Show Space' : 'Hide Space'}
                    >
                      {hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleArchiveWorkstream(ws.id, !ws.isArchived)}
                      className="min-w-9 min-h-9 md:min-w-7 md:min-h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      aria-label={ws.isArchived ? 'Unarchive' : 'Archive'}
                    >
                      {ws.isArchived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setManageSpacesOpen(false);
                        onEditWorkstream(ws);
                      }}
                      className="min-w-9 min-h-9 md:min-w-7 md:min-h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      aria-label="Edit Space"
                    >
                      <Settings className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ResponsiveOverlay>

      {/* Delete Confirmation */}
      <ConfirmOverlay
        open={Boolean(pendingDelete)}
        dir={dir}
        title={
          pendingDelete
            ? isRtl
              ? `حذف "${pendingDelete.name}"؟`
              : `Delete "${pendingDelete.name}"?`
            : ''
        }
        description={
          pendingDelete?.kind === 'space'
            ? isRtl
              ? 'ستبقى المشاريع والمهام محفوظة بدون مساحة.'
              : 'Lists and tasks inside this Space will remain as unassigned.'
            : pendingDelete?.kind === 'folder'
            ? isRtl
              ? 'ستبقى القوائم داخل هذا المجلد تحت المساحة مباشرة.'
              : 'Lists inside this Folder will stay directly under the Space.'
            : isRtl
            ? 'سيتم حذف هذه القائمة والمهام المرتبطة بها ومرفقاتها.'
            : 'This List and its linked tasks/attachments will be deleted.'
        }
        confirmLabel={isRtl ? 'حذف' : 'Delete'}
        cancelLabel={isRtl ? 'إلغاء' : 'Cancel'}
        tone="danger"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </WorkMenuTriggerContext.Provider>
  );
});
WorkHierarchySidebar.displayName = 'WorkHierarchySidebar';
