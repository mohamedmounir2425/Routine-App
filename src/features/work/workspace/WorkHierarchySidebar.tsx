import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  Folder,
  Inbox,
  Layers,
  MoreHorizontal,
  PanelRightClose,
  Pencil,
  Plus,
} from 'lucide-react';
import type { LifeProject, LifeTask, Workstream, WorkstreamEngagementType } from '../../../types';
import { ENGAGEMENT_TYPE_MAP } from '../design/clickupTokens';
import { normalizeTaskStatus } from '../focus/focusEngine';
import { buildProjectMap, resolveTaskWorkstreamId, type WorkScope } from './workWorkspaceEngine';

interface WorkHierarchySidebarProps {
  isOpen: boolean;
  onCloseMobile: () => void;
  onCollapseDesktop: () => void;
  workstreams: Workstream[];
  projects: LifeProject[];
  tasks: LifeTask[];
  scope: WorkScope;
  onSelectScope: (scope: WorkScope) => void;
  onCreateWorkstream: (preset?: { name: string; engagementType: WorkstreamEngagementType; color: string; icon: string }) => void;
  onEditWorkstream: (workstream: Workstream) => void;
  onCreateProject: (defaultWorkstreamId?: string) => void;
  onEditProject: (project: LifeProject) => void;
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
}) => {
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());

  const projectMap = useMemo(() => buildProjectMap(projects), [projects]);

  const counts = useMemo(() => {
    const activeTasks = tasks.filter((t) => normalizeTaskStatus(t) !== 'DONE');
    const byWorkstream = new Map<string, number>();
    const byProject = new Map<string, number>();
    let unassignedCount = 0;

    for (const t of activeTasks) {
      if (t.projectId) {
        byProject.set(t.projectId, (byProject.get(t.projectId) ?? 0) + 1);
      }
      const wsId = resolveTaskWorkstreamId(t, projectMap);
      if (wsId) {
        byWorkstream.set(wsId, (byWorkstream.get(wsId) ?? 0) + 1);
      } else if (!t.projectId) {
        unassignedCount += 1;
      }
    }

    return {
      totalActive: activeTasks.length,
      byWorkstream,
      byProject,
      unassignedCount,
    };
  }, [tasks, projectMap]);

  const legacyProjects = useMemo(
    () => projects.filter((p) => !p.workstreamId || !workstreams.some((ws) => ws.id === p.workstreamId)),
    [projects, workstreams]
  );

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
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

  const sidebarContent = (
    <aside
      dir="rtl"
      className="flex flex-col h-full w-[248px] shrink-0 bg-[var(--cu-bg-sidebar)] border-e border-[var(--cu-border)] text-[var(--cu-text-primary)] select-none"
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
            title="إضافة جهة عمل جديدة"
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

      {/* Tree Body */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {/* Everything */}
        <button
          type="button"
          onClick={() => handleSelect({ type: 'all' })}
          className={`w-full h-8 px-2 rounded-md flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer transition-colors ${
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

        {/* Unassigned */}
        <button
          type="button"
          onClick={() => handleSelect({ type: 'unassigned' })}
          className={`w-full h-8 px-2 rounded-md flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer transition-colors ${
            isScopeActive({ type: 'unassigned' })
              ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
              : 'text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] hover:text-[var(--cu-text-primary)]'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Inbox className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">بدون جهة / مشروع</span>
          </span>
          <span className="text-[10px] font-mono opacity-80 shrink-0">{counts.unassignedCount}</span>
        </button>

        {/* Section divider */}
        <div className="pt-2.5 pb-1 px-2 flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
            الجهات والمشاريع
          </span>
          <button
            type="button"
            onClick={() => onCreateWorkstream()}
            className="text-[10px] font-bold text-[var(--cu-accent)] hover:underline cursor-pointer"
          >
            + جهة
          </button>
        </div>

        {/* Empty bootstrap presets */}
        {workstreams.length === 0 && (
          <div className="mx-1 p-2.5 rounded-lg border border-dashed border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] space-y-1.5">
            <p className="text-[10px] text-[var(--cu-text-muted)] leading-relaxed">
              قسّم شغلك زي ClickUp (شركة، بارت تايم، فريلانس) بضغطة واحدة:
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
            </div>
          </div>
        )}

        {/* Workstream Tree */}
        {workstreams.map((ws) => {
          const isCollapsed = collapsedIds.has(ws.id);
          const wsProjects = projects.filter((p) => p.workstreamId === ws.id);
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
                    className="w-5 h-5 rounded hidden group-hover:flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer"
                    title="إضافة مشروع داخل هذه الجهة"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditWorkstream(ws);
                    }}
                    className="w-5 h-5 rounded hidden group-hover:flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer"
                    title="تعديل جهة العمل"
                  >
                    <MoreHorizontal className="w-3 h-3" />
                  </button>
                  <span
                    className="text-[10px] font-mono text-[var(--cu-text-muted)] group-hover:hidden px-1"
                    title={engagement?.labelAr}
                  >
                    {wsCount}
                  </span>
                </div>
              </div>

              {/* Nested Projects */}
              {!isCollapsed && (
                <div className="ms-4 ps-2 border-s border-[var(--cu-border)] space-y-0.5">
                  {wsProjects.map((project) => {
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
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: project.color || ws.color }}
                          />
                          <span className="text-[11px] truncate">{project.title}</span>
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditProject(project);
                            }}
                            className="w-5 h-5 rounded hidden group-hover:flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer"
                            title="تعديل المشروع"
                          >
                            <Pencil className="w-2.5 h-2.5" />
                          </button>
                          <span className="text-[10px] font-mono text-[var(--cu-text-muted)] group-hover:hidden px-0.5">
                            {pCount}
                          </span>
                        </div>
                      </div>
                    );
                  })}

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
              >
                +
              </button>
            </div>
            {legacyProjects.map((project) => {
              const pActive = isScopeActive({ type: 'project', projectId: project.id });
              const pCount = counts.byProject.get(project.id) ?? 0;
              return (
                <div
                  key={project.id}
                  className={`group h-7 px-2 rounded-md flex items-center justify-between gap-1 cursor-pointer transition-colors ${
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
                    <Folder className="w-3 h-3 shrink-0 opacity-75" />
                    <span className="text-[11px] truncate">{project.title}</span>
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditProject(project);
                      }}
                      className="w-5 h-5 rounded hidden group-hover:flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer"
                      title="تعديل المشروع"
                    >
                      <Pencil className="w-2.5 h-2.5" />
                    </button>
                    <span className="text-[10px] font-mono text-[var(--cu-text-muted)] group-hover:hidden">
                      {pCount}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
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
