import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronLeft,
  Folder,
  Hourglass,
  Inbox,
  Layers,
  MoreHorizontal,
  PanelRightClose,
  Pencil,
  Plus,
  Search,
  Star,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { Input } from '../../../components/ui/input';
import type { LifeProject, LifeTask, Workstream, WorkstreamEngagementType } from '../../../types';
import { ENGAGEMENT_TYPE_MAP } from '../design/clickupTokens';
import { computeSidebarCounts, type WorkScope } from './workWorkspaceEngine';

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

interface WorkHierarchySidebarProps {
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
  onCreateProject: (defaultWorkstreamId?: string) => void;
  onEditProject: (project: LifeProject) => void;
  onOpenProjectHub: (project: LifeProject) => void;
}

export const WorkHierarchySidebar: React.FC<WorkHierarchySidebarProps> = ({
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
  onCreateProject,
  onEditProject,
  onOpenProjectHub,
}) => {
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => loadCollapsedIds());
  const [treeQuery, setTreeQuery] = useState('');

  const counts = useMemo(() => computeSidebarCounts(tasks, projects), [tasks, projects]);

  const normalizedQuery = treeQuery.trim().toLowerCase();

  const filteredWorkstreams = useMemo(() => {
    if (!normalizedQuery) {
      return workstreams.map((ws) => ({
        workstream: ws,
        projects: projects.filter((p) => p.workstreamId === ws.id),
      }));
    }

    return workstreams
      .map((ws) => {
        const wsMatches = ws.name.toLowerCase().includes(normalizedQuery);
        const wsProjects = projects.filter((p) => p.workstreamId === ws.id);
        const matchingProjects = wsProjects.filter((p) =>
          p.title.toLowerCase().includes(normalizedQuery)
        );
        if (wsMatches) {
          return { workstream: ws, projects: wsProjects };
        }
        if (matchingProjects.length > 0) {
          return { workstream: ws, projects: matchingProjects };
        }
        return null;
      })
      .filter((entry): entry is { workstream: Workstream; projects: LifeProject[] } => entry !== null);
  }, [workstreams, projects, normalizedQuery]);

  const legacyProjects = useMemo(() => {
    const base = projects.filter(
      (p) => !p.workstreamId || !workstreams.some((ws) => ws.id === p.workstreamId)
    );
    if (!normalizedQuery) return base;
    return base.filter((p) => p.title.toLowerCase().includes(normalizedQuery));
  }, [projects, workstreams, normalizedQuery]);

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

  const smartViews: Array<{
    scope: WorkScope;
    label: string;
    count: number;
    icon: React.ReactNode;
    badgeClass?: string;
  }> = [
    {
      scope: { type: 'all' },
      label: 'كل المهام',
      count: counts.totalActive,
      icon: <Layers className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      scope: { type: 'today' },
      label: 'اليوم',
      count: counts.today,
      icon: <Sun className="w-3.5 h-3.5 shrink-0 text-amber-400" />,
    },
    {
      scope: { type: 'overdue' },
      label: 'المتأخرة',
      count: counts.overdue,
      icon: <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-400" />,
      badgeClass:
        counts.overdue > 0
          ? 'bg-red-500/15 text-red-500 dark:text-red-400 border border-red-500/30 font-bold px-1.5 rounded-full'
          : undefined,
    },
    {
      scope: { type: 'waiting' },
      label: 'في الانتظار',
      count: counts.waiting,
      icon: <Hourglass className="w-3.5 h-3.5 shrink-0 text-[var(--cu-status-waiting)]" />,
      badgeClass:
        counts.waiting > 0
          ? 'bg-[var(--cu-status-waiting-soft)] text-[var(--cu-status-waiting)] border border-[var(--cu-status-waiting)]/30 font-bold px-1.5 rounded-full'
          : undefined,
    },
    {
      scope: { type: 'favorites' },
      label: 'المفضلة',
      count: counts.favorites,
      icon: <Star className="w-3.5 h-3.5 shrink-0 text-amber-400" />,
    },
    {
      scope: { type: 'unassigned' },
      label: 'بدون تصنيف',
      count: counts.unassigned,
      icon: <Inbox className="w-3.5 h-3.5 shrink-0" />,
    },
  ];

  const renderProjectRow = (project: LifeProject, fallbackColor: string, isLegacy = false) => {
    const pActive = isScopeActive({ type: 'project', projectId: project.id });
    const pCount = counts.byProject.get(project.id) ?? 0;
    return (
      <div
        key={project.id}
        className={`group h-7 px-1.5 rounded-md flex items-center justify-between gap-1 cursor-pointer transition-colors ${
          pActive
            ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-bold'
            : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] hover:text-[var(--cu-text-primary)]'
        }`}
      >
        <button
          type="button"
          onClick={() => handleSelect({ type: 'project', projectId: project.id })}
          className="flex items-center gap-1.5 min-w-0 flex-1 text-start cursor-pointer"
        >
          {isLegacy ? (
            <Folder className="w-3 h-3 shrink-0 opacity-75" />
          ) : (
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: project.color || fallbackColor }}
            />
          )}
          <span className="text-[11px] truncate">{project.title}</span>
        </button>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenProjectHub(project);
              onCloseMobile();
            }}
            className={`w-5 h-5 rounded items-center justify-center text-amber-500 hover:bg-[var(--cu-bg-elevated)] cursor-pointer transition-colors ${
              pActive ? 'flex' : 'hidden group-hover:flex'
            }`}
            title="فتح لوحة المشروع (Project Hub)"
            aria-label="فتح لوحة المشروع"
          >
            <Zap className="w-2.5 h-2.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEditProject(project);
            }}
            className={`w-5 h-5 rounded items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer transition-colors ${
              pActive ? 'flex' : 'hidden group-hover:flex'
            }`}
            title="تعديل المشروع"
            aria-label="تعديل المشروع"
          >
            <Pencil className="w-2.5 h-2.5" />
          </button>
          <span
            className={`text-[10px] font-mono text-[var(--cu-text-muted)] px-0.5 ${
              pActive ? 'hidden' : 'group-hover:hidden'
            }`}
          >
            {pCount}
          </span>
        </div>
      </div>
    );
  };

  const sidebarContent = (
    <aside
      dir="rtl"
      className="flex flex-col h-full w-[252px] shrink-0 bg-[var(--cu-bg-sidebar)] border-e border-[var(--cu-border)] text-[var(--cu-text-primary)] select-none"
    >
      {/* Sidebar Header */}
      <div className="h-[44px] px-3 flex items-center justify-between border-b border-[var(--cu-border)] shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-extrabold tracking-tight truncate">مساحات الشغل</span>
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-bold">
            {workstreams.length}
          </span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onCreateWorkstream()}
            className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
            title="إضافة مساحة جديدة"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              onCollapseDesktop();
              onCloseMobile();
            }}
            className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
            title="طي القائمة الجانبية"
          >
            <PanelRightClose className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Tree Search */}
      <div className="px-2 pt-2 pb-1 shrink-0">
        <div className="relative">
          <Search className="w-3 h-3 text-[var(--cu-text-muted)] absolute start-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={treeQuery}
            onChange={(e) => setTreeQuery(e.target.value)}
            placeholder="بحث في المساحات والمشاريع..."
            aria-label="بحث في المساحات والمشاريع"
            className="h-7 text-[11px] ps-7 pe-6 py-0 rounded-md border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)]"
          />
          {treeQuery && (
            <button
              type="button"
              onClick={() => setTreeQuery('')}
              aria-label="مسح البحث"
              className="w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] absolute end-1 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Tree Body */}
      <div className="flex-1 overflow-y-auto px-2 py-1.5 space-y-0.5">
        {/* Smart Views */}
        {smartViews.map((sv) => {
          const active = isScopeActive(sv.scope);
          return (
            <button
              key={sv.scope.type}
              type="button"
              onClick={() => handleSelect(sv.scope)}
              className={`w-full h-8 px-2 rounded-md flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer transition-colors ${
                active
                  ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                  : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] hover:text-[var(--cu-text-primary)]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                {sv.icon}
                <span className="truncate">{sv.label}</span>
              </span>
              <span className={`text-[10px] font-mono shrink-0 ${sv.badgeClass ?? 'opacity-80'}`}>
                {sv.count}
              </span>
            </button>
          );
        })}

        {/* Section divider */}
        <div className="pt-3 pb-1 px-2 flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
            المساحات والمشاريع
          </span>
          <button
            type="button"
            onClick={() => onCreateWorkstream()}
            className="text-[10px] font-bold text-[var(--cu-accent)] hover:underline cursor-pointer"
          >
            + مساحة
          </button>
        </div>

        {/* Empty bootstrap presets */}
        {workstreams.length === 0 && (
          <div className="mx-1 p-2.5 rounded-lg border border-dashed border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] space-y-1.5">
            <p className="text-[10px] text-[var(--cu-text-muted)] leading-relaxed">
              قسّم شغلك زي ClickUp (شركة، بارت تايم، فريلانس، مشاريع خاصة) بضغطة واحدة:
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

        {/* Workstream Tree */}
        {filteredWorkstreams.map(({ workstream: ws, projects: wsProjects }) => {
          const isCollapsed = !normalizedQuery && collapsedIds.has(ws.id);
          const wsActive = isScopeActive({ type: 'workstream', workstreamId: ws.id });
          const wsCount = counts.byWorkstream.get(ws.id) ?? 0;
          const engagement = ENGAGEMENT_TYPE_MAP[ws.engagementType];

          return (
            <div key={ws.id} className="space-y-0.5">
              <div
                className={`group h-8 px-1.5 rounded-md flex items-center justify-between gap-1 cursor-pointer transition-colors ${
                  wsActive
                    ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-text-primary)]'
                    : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] hover:text-[var(--cu-text-primary)]'
                }`}
              >
                <div className="flex items-center gap-1 min-w-0 flex-1">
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
                      <ChevronLeft className="w-3 h-3" />
                    ) : (
                      <ChevronDown className="w-3 h-3" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelect({ type: 'workstream', workstreamId: ws.id })}
                    className="flex items-center gap-1.5 min-w-0 flex-1 text-start cursor-pointer"
                  >
                    <span
                      className="w-4.5 h-4.5 rounded text-[10px] flex items-center justify-center shrink-0 text-white font-bold"
                      style={{ backgroundColor: ws.color }}
                    >
                      {ws.icon || ws.name.slice(0, 1)}
                    </span>
                    <span className="text-xs font-bold truncate">{ws.name}</span>
                  </button>
                </div>

                {/* Hover Actions & Count */}
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCreateProject(ws.id);
                    }}
                    className={`w-5 h-5 rounded items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer ${
                      wsActive ? 'flex' : 'hidden group-hover:flex'
                    }`}
                    title="إضافة مشروع داخل هذه المساحة"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditWorkstream(ws);
                    }}
                    className={`w-5 h-5 rounded items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer ${
                      wsActive ? 'flex' : 'hidden group-hover:flex'
                    }`}
                    title="تعديل المساحة"
                  >
                    <MoreHorizontal className="w-3 h-3" />
                  </button>
                  <span
                    className={`text-[10px] font-mono text-[var(--cu-text-muted)] px-1 ${
                      wsActive ? 'hidden' : 'group-hover:hidden'
                    }`}
                    title={engagement?.labelAr}
                  >
                    {wsCount}
                  </span>
                </div>
              </div>

              {/* Nested Projects */}
              {!isCollapsed && (
                <div className="ms-4 ps-2 border-s border-[var(--cu-border)] space-y-0.5">
                  {wsProjects.map((project) => renderProjectRow(project, ws.color))}

                  <button
                    type="button"
                    onClick={() => onCreateProject(ws.id)}
                    className="w-full h-6 px-1.5 rounded text-[10px] font-semibold text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    <span>مشروع جديد</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {/* Search Empty State */}
        {normalizedQuery && filteredWorkstreams.length === 0 && legacyProjects.length === 0 && (
          <div className="px-2 py-4 text-center text-[11px] text-[var(--cu-text-muted)]">
            لا توجد مساحات أو مشاريع مطابقة للبحث.
          </div>
        )}

        {/* Legacy / Unassigned Projects */}
        {legacyProjects.length > 0 && (
          <div className="pt-2 space-y-0.5">
            <div className="px-2 pb-0.5 flex items-center justify-between">
              <span className="text-[10px] font-bold text-[var(--cu-text-muted)]">
                مشاريع غير مصنفة
              </span>
              <button
                type="button"
                onClick={() => onCreateProject()}
                className="text-[10px] font-bold text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer"
                title="إضافة مشروع جديد"
              >
                +
              </button>
            </div>
            {legacyProjects.map((project) => renderProjectRow(project, '#3b82f6', true))}
          </div>
        )}
      </div>

      {/* Sticky Footer CTA */}
      <div className="p-2 border-t border-[var(--cu-border)] bg-[var(--cu-bg-sidebar)] shrink-0">
        <button
          type="button"
          onClick={() => onCreateWorkstream()}
          className="w-full h-8 px-2.5 rounded-lg border border-dashed border-[var(--cu-border-strong)] hover:border-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-accent)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>مساحة جديدة</span>
        </button>
      </div>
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
