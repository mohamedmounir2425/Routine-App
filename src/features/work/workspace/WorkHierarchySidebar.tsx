import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  List,
  MoreHorizontal,
  PanelLeftClose,
  PanelRightClose,
  Plus,
  Star,
} from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '../../../components/ui/input';
import type { LifeProject, LifeTask, Workstream, WorkstreamEngagementType } from '../../../types';
import { computeSidebarCounts, type WorkScope } from './workWorkspaceEngine';
import {
  ProjectContextMenu,
  QuickCreatePopover,
  SpaceContextMenu,
  type MenuAnchorPosition,
} from './WorkSidebarMenus';

const COLLAPSED_WS_KEY = 'work_clickup_collapsed_ws_v1';

function loadCollapsedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(COLLAPSED_WS_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((item): item is string => typeof item === 'string'));
    }
  } catch {
    // ignore
  }
  return new Set();
}

function saveCollapsedIds(ids: Set<string>): void {
  try {
    localStorage.setItem(COLLAPSED_WS_KEY, JSON.stringify([...ids]));
  } catch {
    // ignore
  }
}

async function copyShareLink(url: string, label: string) {
  try {
    await navigator.clipboard.writeText(url);
    toast.success(`تم نسخ رابط ${label}`);
  } catch {
    toast.error('تعذر نسخ الرابط');
  }
}

interface WorkHierarchySidebarProps {
  dir?: 'ltr' | 'rtl';
  isOpen: boolean;
  onCloseMobile: () => void;
  onCollapseDesktop: () => void;
  workstreams: Workstream[];
  projects: LifeProject[];
  tasks: LifeTask[];
  scope: WorkScope;
  onSelectScope: (scope: WorkScope) => void;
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
  onArchiveWorkstream: (workstreamId: string) => void;
  onDeleteWorkstream: (workstreamId: string) => void;
  onCreateProject: (defaultWorkstreamId?: string) => void;
  onCreateTaskInContext: (context: { workstreamId?: string; projectId?: string }) => void;
  onEditProject: (project: LifeProject) => void;
  onOpenProjectHub: (project: LifeProject) => void;
  onToggleFavoriteProject: (project: LifeProject) => void;
  onRenameProject: (projectId: string, title: string) => void;
  onQuickAppearanceProject: (projectId: string, patch: { color?: string; icon?: string }) => void;
  onMoveProjectToWorkstream: (projectId: string, workstreamId: string | undefined) => void;
  onDuplicateProject: (projectId: string, includeTasks: boolean) => void;
  onArchiveProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
}

type ActiveMenuState =
  | { kind: 'space'; id: string; position: MenuAnchorPosition }
  | { kind: 'project'; id: string; position: MenuAnchorPosition }
  | { kind: 'quick_create'; workstreamId?: string; projectId?: string; label: string; position: MenuAnchorPosition }
  | null;

export const WorkHierarchySidebar: React.FC<WorkHierarchySidebarProps> = ({
  dir = 'ltr',
  isOpen,
  onCloseMobile,
  onCollapseDesktop,
  workstreams,
  projects,
  tasks,
  scope,
  onSelectScope,
  onCreateWorkstream,
  onEditWorkstream,
  onToggleFavoriteWorkstream,
  onRenameWorkstream,
  onQuickAppearanceWorkstream,
  onDuplicateWorkstream,
  onArchiveWorkstream,
  onDeleteWorkstream,
  onCreateProject,
  onCreateTaskInContext,
  onEditProject,
  onOpenProjectHub,
  onToggleFavoriteProject,
  onRenameProject,
  onQuickAppearanceProject,
  onMoveProjectToWorkstream,
  onDuplicateProject,
  onArchiveProject,
  onDeleteProject,
}) => {
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => loadCollapsedIds());
  const [activeMenu, setActiveMenu] = useState<ActiveMenuState>(null);
  const [renaming, setRenaming] = useState<{ kind: 'space' | 'project'; id: string; draft: string } | null>(
    null
  );

  const counts = useMemo(() => computeSidebarCounts(tasks, projects), [tasks, projects]);

  const favoriteWorkstreams = useMemo(
    () => workstreams.filter((ws) => ws.isFavorite),
    [workstreams]
  );

  const favoriteProjects = useMemo(
    () => projects.filter((p) => p.isFavorite),
    [projects]
  );

  const legacyProjects = useMemo(
    () =>
      projects.filter(
        (p) => !p.workstreamId || !workstreams.some((ws) => ws.id === p.workstreamId)
      ),
    [projects, workstreams]
  );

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
    if (candidate.type === 'project' && scope.type === 'project') {
      return candidate.projectId === scope.projectId;
    }
    return true;
  };

  const commitRename = () => {
    if (!renaming) return;
    const trimmed = renaming.draft.trim();
    if (trimmed) {
      if (renaming.kind === 'space') {
        onRenameWorkstream(renaming.id, trimmed);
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
          setActiveMenu({
            kind: 'project',
            id: project.id,
            position: { x: e.clientX, y: e.clientY },
          });
        }}
        className={`group h-7 px-1.5 rounded-md flex items-center justify-between gap-1 cursor-pointer transition-colors ${
          pActive
            ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-bold'
            : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] hover:text-[var(--cu-text-primary)]'
        }`}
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
            className="h-6 px-1.5 py-0 text-[11px] rounded bg-[var(--cu-bg-input)] border-[var(--cu-accent)]"
          />
        ) : (
          <>
            <button
              type="button"
              onClick={() => handleSelect({ type: 'project', projectId: project.id })}
              className="flex items-center gap-1.5 min-w-0 flex-1 text-start cursor-pointer"
            >
              {project.icon ? (
                <span className="text-[11px] shrink-0 leading-none">{project.icon}</span>
              ) : (
                <List
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: project.color || fallbackColor }}
                />
              )}
              <span dir="auto" className="text-[11.5px] truncate">{project.title}</span>
            </button>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveMenu({
                    kind: 'project',
                    id: project.id,
                    position: getButtonAnchor(e),
                  });
                }}
                className={`w-5 h-5 rounded items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer transition-colors ${
                  pActive ? 'flex' : 'hidden group-hover:flex'
                }`}
                title="خيارات المشروع"
                aria-label="خيارات المشروع"
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveMenu({
                    kind: 'quick_create',
                    workstreamId: project.workstreamId,
                    projectId: project.id,
                    label: project.title,
                    position: getButtonAnchor(e),
                  });
                }}
                className={`w-5 h-5 rounded items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer transition-colors ${
                  pActive ? 'flex' : 'hidden group-hover:flex'
                }`}
                title="إنشاء سريع"
                aria-label="إنشاء سريع"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <span
                className={`text-[10px] font-mono text-[var(--cu-text-muted)] px-1 ${
                  pActive ? 'hidden' : 'group-hover:hidden'
                }`}
              >
                {pCount}
              </span>
            </div>
          </>
        )}
      </div>
    );
  };

  const renderSpaceRow = (ws: Workstream, inFavorites = false) => {
    const isCollapsed = !inFavorites && collapsedIds.has(ws.id);
    const wsActive = isScopeActive({ type: 'workstream', workstreamId: ws.id });
    const wsCount = counts.byWorkstream.get(ws.id) ?? 0;
    const isRenaming = !inFavorites && renaming?.kind === 'space' && renaming.id === ws.id;

    return (
      <div
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setActiveMenu({
            kind: 'space',
            id: ws.id,
            position: { x: e.clientX, y: e.clientY },
          });
        }}
        className={`group h-8 px-1.5 rounded-md flex items-center justify-between gap-1 cursor-pointer transition-colors ${
          wsActive
            ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-text-primary)]'
            : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] hover:text-[var(--cu-text-primary)]'
        }`}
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
            className="h-6 px-1.5 py-0 text-xs rounded bg-[var(--cu-bg-input)] border-[var(--cu-accent)]"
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
                  className="w-4 h-4 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] shrink-0 cursor-pointer"
                  aria-label={isCollapsed ? 'توسيع' : 'طي'}
                >
                  {isCollapsed ? (
                    dir === 'ltr' ? (
                      <ChevronRight className="w-3 h-3" />
                    ) : (
                      <ChevronLeft className="w-3 h-3" />
                    )
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => handleSelect({ type: 'workstream', workstreamId: ws.id })}
                className="flex items-center gap-1.5 min-w-0 flex-1 text-start cursor-pointer"
              >
                <span
                  className="w-5 h-5 rounded-[5px] text-[10px] flex items-center justify-center shrink-0 text-white font-bold shadow-xs"
                  style={{ backgroundColor: ws.color }}
                >
                  {ws.icon || ws.name.slice(0, 1)}
                </span>
                <span dir="auto" className="text-xs font-bold truncate">{ws.name}</span>
              </button>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveMenu({
                    kind: 'space',
                    id: ws.id,
                    position: getButtonAnchor(e),
                  });
                }}
                className={`w-5 h-5 rounded items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer ${
                  wsActive ? 'flex' : 'hidden group-hover:flex'
                }`}
                title="خيارات المساحة"
                aria-label="خيارات المساحة"
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveMenu({
                    kind: 'quick_create',
                    workstreamId: ws.id,
                    label: ws.name,
                    position: getButtonAnchor(e),
                  });
                }}
                className={`w-5 h-5 rounded items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer ${
                  wsActive ? 'flex' : 'hidden group-hover:flex'
                }`}
                title="إنشاء سريع داخل المساحة"
                aria-label="إنشاء سريع داخل المساحة"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <span
                className={`text-[10px] font-mono text-[var(--cu-text-muted)] px-1 ${
                  wsActive ? 'hidden' : 'group-hover:hidden'
                }`}
              >
                {wsCount}
              </span>
            </div>
          </>
        )}
      </div>
    );
  };

  const activeSpaceForMenu =
    activeMenu?.kind === 'space' ? workstreams.find((w) => w.id === activeMenu.id) : undefined;
  const activeProjectForMenu =
    activeMenu?.kind === 'project' ? projects.find((p) => p.id === activeMenu.id) : undefined;

  const sidebarContent = (
    <aside
      dir={dir}
      className="flex flex-col h-full w-[248px] shrink-0 bg-[var(--cu-bg-sidebar)] border-e border-[var(--cu-border)] text-[var(--cu-text-primary)] select-none"
    >
      {/* Clean Header: المساحات + (+) + Collapse */}
      <div className="h-[44px] px-3 flex items-center justify-between border-b border-[var(--cu-border)] shrink-0">
        <span className="text-xs font-extrabold tracking-tight truncate">المساحات</span>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onCreateWorkstream()}
            className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
            title="إنشاء مساحة جديدة"
            aria-label="إنشاء مساحة جديدة"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onCollapseDesktop();
              onCloseMobile();
            }}
            className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
            title="طي القائمة الجانبية"
            aria-label="طي القائمة الجانبية"
          >
            {dir === 'ltr' ? (
              <PanelLeftClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightClose className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Tree Body */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {/* Single top row: كل المهام */}
        <button
          type="button"
          onClick={() => handleSelect({ type: 'all' })}
          className={`w-full h-8 px-2 rounded-md flex items-center justify-between gap-2 text-xs font-bold cursor-pointer transition-colors ${
            isScopeActive({ type: 'all' })
              ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
              : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] hover:text-[var(--cu-text-primary)]'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">كل المهام</span>
          </span>
          <span className="text-[10px] font-mono opacity-80 shrink-0">{counts.totalActive}</span>
        </button>

        {/* Conditional Favorites Section */}
        {(favoriteWorkstreams.length > 0 || favoriteProjects.length > 0) && (
          <div className="pt-2.5 space-y-0.5">
            <div className="px-2 pb-0.5 flex items-center gap-1 text-[10px] font-bold text-[var(--cu-text-muted)]">
              <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400" />
              <span>المفضلة</span>
            </div>
            {favoriteWorkstreams.map((ws) => (
              <div key={`fav-ws-${ws.id}`}>{renderSpaceRow(ws, true)}</div>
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

        {/* Spaces Section */}
        <div className="pt-2.5 space-y-0.5">
          {/* Empty bootstrap presets */}
          {workstreams.length === 0 && (
            <div className="mx-1 mb-2 p-2.5 rounded-lg border border-dashed border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] space-y-1.5">
              <p className="text-[10px] text-[var(--cu-text-muted)] leading-relaxed">
                قسّم شغلك زي ClickUp بضغطة واحدة:
              </p>
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onCreateWorkstream({
                      name: 'الشركة الأساسية',
                      engagementType: 'full_time',
                      color: '#3b82f6',
                      icon: '🏢',
                    })
                  }
                  className="h-7 px-2 rounded text-[11px] font-semibold text-start flex items-center gap-1.5 border border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
                >
                  <span>🏢</span>
                  <span>+ الشركة الأساسية</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onCreateWorkstream({
                      name: 'شغل بارت تايم',
                      engagementType: 'part_time',
                      color: '#7b68ee',
                      icon: '⏱️',
                    })
                  }
                  className="h-7 px-2 rounded text-[11px] font-semibold text-start flex items-center gap-1.5 border border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
                >
                  <span>⏱️</span>
                  <span>+ بارت تايم</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onCreateWorkstream({
                      name: 'فريلانس / عملاء',
                      engagementType: 'freelance',
                      color: '#f59e0b',
                      icon: '💻',
                    })
                  }
                  className="h-7 px-2 rounded text-[11px] font-semibold text-start flex items-center gap-1.5 border border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
                >
                  <span>💻</span>
                  <span>+ فريلانس</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onCreateWorkstream({
                      name: 'مشاريع خاصة',
                      engagementType: 'personal',
                      color: '#10b981',
                      icon: '🚀',
                    })
                  }
                  className="h-7 px-2 rounded text-[11px] font-semibold text-start flex items-center gap-1.5 border border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
                >
                  <span>🚀</span>
                  <span>+ مشاريع خاصة</span>
                </button>
              </div>
            </div>
          )}

          {workstreams.map((ws) => {
            const isCollapsed = collapsedIds.has(ws.id);
            const wsProjects = projects.filter((p) => p.workstreamId === ws.id);

            return (
              <div key={ws.id} className="space-y-0.5">
                {renderSpaceRow(ws)}

                {!isCollapsed && wsProjects.length > 0 && (
                  <div className="ms-4 ps-2 border-s border-[var(--cu-border)] space-y-0.5">
                    {wsProjects.map((project) => renderProjectRow(project, ws.color))}
                  </div>
                )}
              </div>
            );
          })}

          {/* Unassigned Projects */}
          {legacyProjects.length > 0 && (
            <div className="pt-2 space-y-0.5">
              <div className="px-2 pb-0.5 text-[10px] font-bold text-[var(--cu-text-muted)]">
                مشاريع بدون مساحة
              </div>
              {legacyProjects.map((project) => renderProjectRow(project, '#87909e'))}
            </div>
          )}

          {/* Quiet "+ مساحة جديدة" button at end of list */}
          <button
            type="button"
            onClick={() => onCreateWorkstream()}
            className="w-full h-8 mt-1 px-2 rounded-md flex items-center gap-1.5 text-xs font-semibold text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>مساحة جديدة</span>
          </button>
        </div>
      </div>

      {/* Context Menus & Quick Create Popover */}
      {activeSpaceForMenu && activeMenu?.kind === 'space' && (
        <SpaceContextMenu
          dir={dir}
          workstream={activeSpaceForMenu}
          position={activeMenu.position}
          onClose={() => setActiveMenu(null)}
          onToggleFavorite={() => onToggleFavoriteWorkstream(activeSpaceForMenu)}
          onStartRename={() =>
            setRenaming({
              kind: 'space',
              id: activeSpaceForMenu.id,
              draft: activeSpaceForMenu.name,
            })
          }
          onCopyLink={() => {
            const url = `${window.location.origin}/work?workstream=${encodeURIComponent(activeSpaceForMenu.id)}`;
            void copyShareLink(url, `المساحة "${activeSpaceForMenu.name}"`);
          }}
          onCreateProject={() => onCreateProject(activeSpaceForMenu.id)}
          onCreateTask={() => onCreateTaskInContext({ workstreamId: activeSpaceForMenu.id })}
          onQuickAppearance={(patch) => onQuickAppearanceWorkstream(activeSpaceForMenu.id, patch)}
          onEdit={() => onEditWorkstream(activeSpaceForMenu)}
          onDuplicate={() => onDuplicateWorkstream(activeSpaceForMenu.id)}
          onArchive={() => onArchiveWorkstream(activeSpaceForMenu.id)}
          onDelete={() => onDeleteWorkstream(activeSpaceForMenu.id)}
        />
      )}

      {activeProjectForMenu && activeMenu?.kind === 'project' && (
        <ProjectContextMenu
          dir={dir}
          project={activeProjectForMenu}
          workstreams={workstreams}
          position={activeMenu.position}
          onClose={() => setActiveMenu(null)}
          onToggleFavorite={() => onToggleFavoriteProject(activeProjectForMenu)}
          onStartRename={() =>
            setRenaming({
              kind: 'project',
              id: activeProjectForMenu.id,
              draft: activeProjectForMenu.title,
            })
          }
          onCopyLink={() => {
            const url = `${window.location.origin}/work?project=${encodeURIComponent(activeProjectForMenu.id)}`;
            void copyShareLink(url, `المشروع "${activeProjectForMenu.title}"`);
          }}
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
          onMoveToWorkstream={(wsId) => onMoveProjectToWorkstream(activeProjectForMenu.id, wsId)}
          onEdit={() => onEditProject(activeProjectForMenu)}
          onDuplicate={(includeTasks) => onDuplicateProject(activeProjectForMenu.id, includeTasks)}
          onArchive={() => onArchiveProject(activeProjectForMenu.id)}
          onDelete={() => onDeleteProject(activeProjectForMenu.id)}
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
          onCreateProject={() => onCreateProject(activeMenu.workstreamId)}
        />
      )}
    </aside>
  );

  return (
    <>
      {/* Desktop sidebar */}
      {isOpen && <div className="hidden lg:flex h-full shrink-0">{sidebarContent}</div>}

      {/* Mobile overlay drawer */}
      {isOpen && (
        <div
          className="lg:hidden fixed inset-0 z-[var(--z-overlay)] flex bg-black/50 backdrop-blur-[1px]"
          onClick={onCloseMobile}
        >
          <div className="h-full shadow-2xl" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
