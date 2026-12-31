import React, { lazy, Suspense, useState, useEffect, useMemo } from 'react';
import { App, Popconfirm, Tooltip } from 'antd';
import { liveQuery } from 'dexie';
import {
  Plus,
  FolderKanban,
  Check,
  Trash2,
  Pencil,
  Calendar,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  GanttChartSquare,
  LayoutGrid,
  ListOrdered,
} from 'lucide-react';
import { DayPlan, HomeProject, LifeTask } from '../../../types';
import { db } from '../../../db/database';
import { saveTask } from '../../../db/taskQueries';
import {
  getHomeProjects,
  deleteProject,
  completeProjectStep,
  advanceToNextAction,
} from '../../../db/projectQueries';
import {
  getDayPlan,
  addItemToDayPlan,
  removeItemFromDayPlan,
  isItemSelectedForDay,
  buildProjectStepRefKey,
} from '../../../db/dayPlanQueries';
import { getLocalDateString } from '../../../utils/dateUtils';
import { useAuth } from '../../../context/AuthContext';
import { HomeProjectModal } from './HomeProjectModal';
import { useSharedHome } from '../sharing/SharedHomeContext';
import { SharedSectionGate, ReadOnlyBanner } from '../sharing/SharedSectionGate';
import { emitHomeCollabEvent } from '../sharing/homeRealtimeService';
import { isShoppingTask } from '../homeTasks';
const ClickUpGantt = lazy(() =>
  import('../../../components/gantt/ClickUpGantt').then((m) => ({ default: m.ClickUpGantt }))
);
import { ExecutionQueuePanel } from '../../../components/tasks/ExecutionQueuePanel';
import { HomeTaskDetailHost } from '../tasks/HomeTaskDetailHost';

type StatusFilter = 'all' | 'in_progress' | 'backlog' | 'completed';
type HomeProjectsViewMode = 'cards' | 'queue' | 'gantt';
const HOME_PROJECTS_VIEW_MODE_KEY = 'home_projects_view_mode';

export const HomeProjectsView: React.FC = () => {
  const { message } = App.useApp();
  const { user } = useAuth();
  const {
    isViewingShared,
    sharedData,
    loadingShared,
    sectionPermission,
    mutateSharedRow,
    currentActorName,
  } = useSharedHome();
  const canEditProjects = !isViewingShared || sectionPermission('home_projects') === 'edit';

  const [localProjects, setLocalProjects] = useState<HomeProject[]>([]);
  const [localHomeTasks, setLocalHomeTasks] = useState<LifeTask[]>([]);
  const [dayPlan, setDayPlan] = useState<DayPlan | undefined>(undefined);
  const [localLoading, setLocalLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<StatusFilter>('all');
  const [viewMode, setViewModeState] = useState<HomeProjectsViewMode>(() => {
    try {
      const saved = localStorage.getItem(HOME_PROJECTS_VIEW_MODE_KEY);
      if (saved === 'cards' || saved === 'queue' || saved === 'gantt') return saved;
    } catch {
      // ignore
    }
    return 'cards';
  });
  const setViewMode = (mode: HomeProjectsViewMode) => {
    setViewModeState(mode);
    try {
      localStorage.setItem(HOME_PROJECTS_VIEW_MODE_KEY, mode);
    } catch {
      // ignore
    }
  };
  const [ganttRefreshKey, setGanttRefreshKey] = useState(0);
  const [activeHomeTask, setActiveHomeTask] = useState<LifeTask | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<HomeProject | null>(null);
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});
  const today = getLocalDateString();

  const sharedProjects = sharedData?.projects;
  const projects = useMemo(
    () => (isViewingShared ? sharedProjects ?? [] : localProjects),
    [isViewingShared, sharedProjects, localProjects]
  );
  const isLoading = isViewingShared ? loadingShared && !sharedData : localLoading;

  useEffect(() => {
    if (isViewingShared) return;
    const sub = liveQuery(() => db.tasks.where('spaceId').equals('home').toArray()).subscribe({
      next: (rows) => setLocalHomeTasks(rows),
      error: (err) => console.error('Failed to observe home tasks:', err),
    });
    return () => sub.unsubscribe();
  }, [isViewingShared]);

  const homeProjectTasks = useMemo(() => {
    const source = isViewingShared ? (sharedData?.tasks ?? []) : localHomeTasks;
    const projectIds = new Set(projects.map((p) => p.id));
    const nonShopping = source.filter((t) => !t.isArchived && !isShoppingTask(t));
    const linked = nonShopping.filter((t) => t.projectId && projectIds.has(t.projectId));
    const linkedIds = new Set(linked.map((t) => t.id));
    const depIds = new Set<string>();
    for (const task of linked) {
      for (const depId of task.dependsOnTaskIds ?? []) {
        if (!linkedIds.has(depId)) depIds.add(depId);
      }
    }
    if (depIds.size === 0) return linked;
    return [
      ...linked,
      ...nonShopping.filter((t) => depIds.has(t.id)),
    ];
  }, [isViewingShared, sharedData?.tasks, localHomeTasks, projects]);

  const loadProjects = async () => {
    if (isViewingShared) return;
    setLocalLoading(true);
    try {
      const [list, plan] = await Promise.all([getHomeProjects(), getDayPlan(today)]);
      setLocalProjects(list);
      setDayPlan(plan);
    } catch (err) {
      console.error('Failed to load home projects:', err);
    } finally {
      setLocalLoading(false);
    }
  };

  useEffect(() => {
    if (!isViewingShared) void loadProjects();
  }, [today, isViewingShared]);

  const toggleExpand = (id: string) => {
    setExpandedProjects(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredProjects = useMemo(() => {
    return projects.filter(p => {
      if (activeTab === 'all') return true;
      if (activeTab === 'backlog') return p.status === 'backlog' || p.status === 'waiting';
      return p.status === activeTab;
    });
  }, [projects, activeTab]);

  const handleCompleteNextAction = async (projectId: string, stepId: string) => {
    if (!canEditProjects) return;
    if (isViewingShared && sharedData) {
      const proj = sharedData.projects.find(p => p.id === projectId);
      if (!proj) return;
      const nextSteps = (proj.steps || []).map(s =>
        s.id === stepId
          ? { ...s, isCompleted: true, completedAt: new Date().toISOString() }
          : s
      );
      const updated = advanceToNextAction({ ...proj, steps: nextSteps });
      try {
        await mutateSharedRow(
          'projects',
          updated.id,
          'upsert',
          updated as unknown as Record<string, unknown>
        );
        message.success('تم إنجاز الخطوة بنجاح');
      } catch (err) {
        message.error(err instanceof Error ? err.message : 'تعذر حفظ التغيير');
      }
      return;
    }
    await completeProjectStep(projectId, stepId);
    message.success('تم إنجاز الخطوة بنجاح');
    await loadProjects();
  };

  const handleToggleStepForToday = async (projectId: string, stepId: string) => {
    if (isViewingShared) return;
    const refKey = buildProjectStepRefKey(projectId, stepId);
    const selected = isItemSelectedForDay(dayPlan, refKey);
    if (selected) {
      await removeItemFromDayPlan(today, refKey);
    } else {
      await addItemToDayPlan(today, {
        refKey,
        sourceType: 'project_step',
        projectId,
        stepId,
      });
    }
    setDayPlan(await getDayPlan(today));
  };

  const handleDelete = async (id: string) => {
    if (!canEditProjects) return;
    if (isViewingShared && sharedData) {
      try {
        await mutateSharedRow('projects', id, 'delete', null);
        message.success('تم حذف المشروع');
      } catch (err) {
        message.error(err instanceof Error ? err.message : 'تعذر حذف المشروع');
      }
      return;
    }
    await deleteProject(id);
    message.success('تم حذف المشروع');
    await loadProjects();
  };

  const handleSaveSharedProject = async (project: HomeProject) => {
    await mutateSharedRow(
      'projects',
      project.id,
      'upsert',
      project as unknown as Record<string, unknown>
    );
    message.success('تم حفظ المشروع المشترك');
  };

  const handleExternalSaveTask = async (task: LifeTask) => {
    await mutateSharedRow(
      'life_tasks',
      task.id,
      'upsert',
      task as unknown as Record<string, unknown>
    );
  };

  const handleExternalDeleteTask = async (taskId: string) => {
    await mutateSharedRow('life_tasks', taskId, 'delete', null);
  };

  const persistQueueTaskUpdate = async (
    updated: LifeTask,
    detail: string
  ) => {
    if (!canEditProjects) return;
    if (isViewingShared && sharedData) {
      await mutateSharedRow(
        'life_tasks',
        updated.id,
        'upsert',
        updated as unknown as Record<string, unknown>
      );
      if (user) {
        emitHomeCollabEvent(
          {
            actorUserId: user.id,
            actorName: currentActorName,
            kind: 'task_toggled',
            title: 'مشاريع المنزل',
            detail,
            entityType: 'task',
            entityId: updated.id,
            targetRoute: '/home/projects',
          },
          sharedData.ownerUserId
        );
      }
      setGanttRefreshKey((k) => k + 1);
      return;
    }

    setLocalHomeTasks((prev) =>
      prev.map((t) => (t.id === updated.id ? updated : t))
    );
    await saveTask(updated);
    setGanttRefreshKey((k) => k + 1);
  };

  const handleQueueStartTask = async (task: LifeTask) => {
    const now = new Date().toISOString();
    const updated: LifeTask = {
      ...task,
      status: 'IN_PROGRESS',
      isCompleted: false,
      updatedAt: now,
    };
    await persistQueueTaskUpdate(updated, `بدأ تنفيذ «${task.title}»`);
  };

  const handleQueueCompleteTask = async (task: LifeTask) => {
    const now = new Date().toISOString();
    const updated: LifeTask = {
      ...task,
      status: 'DONE',
      isCompleted: true,
      completedAt: now,
      updatedAt: now,
    };
    await persistQueueTaskUpdate(updated, `أنجز المهمة «${task.title}» ✓`);
  };

  const getStatusBadge = (status: HomeProject['status']) => {
    switch (status) {
      case 'in_progress':
        return (
          <span className="rounded-full bg-emerald-500/14 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            قيد التنفيذ
          </span>
        );
      case 'backlog':
        return (
          <span className="rounded-full bg-amber-500/14 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
            لاحقًا / مؤجل
          </span>
        );
      case 'waiting':
        return (
          <span className="rounded-full bg-indigo-500/14 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
            بانتظار طرف آخر
          </span>
        );
      case 'completed':
        return (
          <span className="rounded-full bg-home-raised px-2.5 py-0.5 text-[11px] font-bold text-home-muted">
            مكتمل
          </span>
        );
    }
  };

  return (
    <SharedSectionGate section="home_projects" title="مشاريع المنزل">
    <section className="flex min-w-0 flex-col gap-4.5 text-home-text" dir="rtl">
      {isViewingShared && !canEditProjects && (
        <ReadOnlyBanner sectionLabel="مشاريع المنزل" />
      )}
      {/* ================= 1. SEGMENTED TABS + VIEW TOGGLE + CTA ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div
            role="tablist"
            aria-label="طريقة عرض مشاريع المنزل"
            className="inline-flex items-center gap-0.5 rounded-xl bg-home-raised p-1 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'cards'}
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-home-panel text-home-text shadow-xs'
                  : 'text-home-muted hover:text-home-text'
              }`}
            >
              <LayoutGrid size={13} />
              <span>البطاقات</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'queue'}
              onClick={() => setViewMode('queue')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'queue'
                  ? 'bg-home-panel text-home-text shadow-xs'
                  : 'text-home-muted hover:text-home-text'
              }`}
            >
              <ListOrdered size={13} />
              <span>ترتيب التنفيذ</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'gantt'}
              onClick={() => setViewMode('gantt')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'gantt'
                  ? 'bg-home-panel text-home-text shadow-xs'
                  : 'text-home-muted hover:text-home-text'
              }`}
            >
              <GanttChartSquare size={13} />
              <span>Gantt</span>
            </button>
          </div>

          {viewMode === 'cards' && (
            <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-home-raised p-1 [scrollbar-width:none]">
              {(
                [
                  { id: 'all' as const, label: 'الكل', count: projects.length },
                  {
                    id: 'in_progress' as const,
                    label: 'قيد التنفيذ',
                    count: projects.filter(p => p.status === 'in_progress').length,
                  },
                  {
                    id: 'backlog' as const,
                    label: 'لاحقًا / للمراجعة',
                    count: projects.filter(p => p.status === 'backlog' || p.status === 'waiting').length,
                  },
                  {
                    id: 'completed' as const,
                    label: 'المكتملة',
                    count: projects.filter(p => p.status === 'completed').length,
                  },
                ] as const
              ).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                    activeTab === tab.id
                      ? 'bg-home-panel text-home-text shadow-xs'
                      : 'text-home-muted hover:text-home-text'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="ms-1.5 tabular-nums opacity-65">{tab.count}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {canEditProjects && (
          <button
            type="button"
            onClick={() => {
              setEditingProject(null);
              setIsModalOpen(true);
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-home-button px-4 text-xs font-extrabold text-home-button-text shadow-xs transition-all hover:bg-home-button-hover active:scale-[0.98]"
          >
            <Plus size={16} strokeWidth={2.5} />
            <span>مشروع جديد</span>
          </button>
        )}
      </div>

      {/* ================= 2. GANTT / QUEUE VIEW OR PROJECTS LIST ================= */}
      {viewMode === 'queue' ? (
        <ExecutionQueuePanel
          tasks={homeProjectTasks}
          projects={projects}
          title="ترتيب تنفيذ مشاريع المنزل"
          subtitle="مرتّبة تلقائياً حسب الاعتماديات والأولوية وتاريخ الاستحقاق"
          readOnly={!canEditProjects}
          showProjectFilter
          showProjectBadge
          onStartTask={handleQueueStartTask}
          onCompleteTask={handleQueueCompleteTask}
          onOpenTask={(t) => setActiveHomeTask(t)}
        />
      ) : viewMode === 'gantt' ? (
        <Suspense fallback={<div className="p-8 text-center text-sm text-home-muted">جارٍ تحميل المخطط الزمني…</div>}>
        <ClickUpGantt
          scopeKey={
            isViewingShared && sharedData
              ? `home:shared:${sharedData.ownerUserId}:projects`
              : 'home:projects'
          }
          spaceId="home"
          defaultGroupBy="project"
          readOnly={!canEditProjects}
          externalData={
            isViewingShared && sharedData
              ? { tasks: sharedData.tasks, projects: sharedData.projects }
              : undefined
          }
          onExternalSaveTask={
            isViewingShared && sharedData && canEditProjects
              ? handleExternalSaveTask
              : undefined
          }
          onExternalDeleteTask={
            isViewingShared && sharedData && canEditProjects
              ? handleExternalDeleteTask
              : undefined
          }
          refreshKey={ganttRefreshKey}
          onOpenTask={(task) => setActiveHomeTask(task)}
          onTasksChanged={() => {
            if (!isViewingShared) void loadProjects();
          }}
          className="h-[calc(100vh-210px)] min-h-[520px]"
        />
        </Suspense>
      ) : isLoading ? (
        <div className="flex flex-col gap-3.5">
          <div className="h-36 animate-pulse rounded-2xl bg-home-raised/70" />
          <div className="h-36 animate-pulse rounded-2xl bg-home-raised/60" />
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="home-card-shadow flex flex-col items-center gap-3 rounded-2xl border border-home-border bg-home-panel px-6 py-14 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-indigo-500/12 text-indigo-500">
            <FolderKanban size={26} />
          </span>
          <h3 className="text-base font-black text-home-text">لا توجد مشاريع في هذا التصنيف</h3>
          <p className="max-w-sm text-xs leading-relaxed text-home-muted">
            أنشئ مشروعًا جديدًا للتنظيم أو التجديد أو الإصلاح، وقسّمه لخطوات واضحة يسهل تنفيذها.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {filteredProjects.map(project => {
            const totalSteps = project.steps?.length || 0;
            const completedSteps = project.steps?.filter(s => s.isCompleted).length || 0;
            const progressPct = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;
            const isExpanded = !!expandedProjects[project.id];
            const nextActionSelected = project.nextActionId
              ? isItemSelectedForDay(dayPlan, buildProjectStepRefKey(project.id, project.nextActionId))
              : false;

            return (
              <article
                key={project.id}
                className="home-card-shadow flex flex-col gap-4 rounded-2xl border border-home-border bg-home-panel p-5 transition-colors hover:border-home-border-strong"
              >
                {/* Top Bar: Title, Status, Meta, Controls */}
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="m-0 text-base font-black text-home-text">{project.title}</h3>
                      {getStatusBadge(project.status)}
                    </div>
                    {project.description && (
                      <p className="max-w-2xl text-xs leading-relaxed text-home-muted">
                        {project.description}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {project.reviewDate && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/12 px-2.5 py-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                        <Calendar size={12} />
                        <span>مراجعة: {project.reviewDate}</span>
                      </span>
                    )}
                    {project.targetDate && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-home-raised px-2.5 py-1 text-[11px] font-bold text-home-muted">
                        <Calendar size={12} className="text-home-accent" />
                        <span>{project.targetDate}</span>
                      </span>
                    )}
                    {canEditProjects && (
                      <>
                        <Tooltip title="تعديل المشروع">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProject(project);
                              setIsModalOpen(true);
                            }}
                            className="grid size-8.5 place-items-center rounded-xl text-home-muted transition-colors hover:bg-home-raised hover:text-home-text"
                          >
                            <Pencil size={15} />
                          </button>
                        </Tooltip>
                        <Popconfirm
                          title={`حذف مشروع «${project.title}» وجميع خطواته؟`}
                          okText="حذف"
                          cancelText="إلغاء"
                          okButtonProps={{ danger: true }}
                          onConfirm={() => void handleDelete(project.id)}
                        >
                          <Tooltip title="حذف المشروع">
                            <button
                              type="button"
                              className="grid size-8.5 place-items-center rounded-xl text-home-muted transition-colors hover:bg-rose-500/10 hover:text-rose-500"
                            >
                              <Trash2 size={15} />
                            </button>
                          </Tooltip>
                        </Popconfirm>
                      </>
                    )}
                  </div>
                </div>

                {/* Next Action Callout Card */}
                {project.nextActionTitle && project.nextActionId && project.status === 'in_progress' && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-home-accent/25 bg-home-selection/65 px-3.5 py-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-home-panel px-2 py-0.5 text-[10.5px] font-extrabold text-home-accent shadow-2xs">
                        <ArrowLeft size={11} />
                        <span>الخطوة التالية</span>
                      </span>
                      <span className="truncate text-xs font-extrabold text-home-text">
                        {project.nextActionTitle}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {!isViewingShared && (
                        <button
                          type="button"
                          onClick={() => void handleToggleStepForToday(project.id, project.nextActionId!)}
                          className={`inline-flex h-8 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition-colors ${
                            nextActionSelected
                              ? 'border-home-green-border bg-home-green-bg text-home-green-text'
                              : 'border-home-border bg-home-panel text-home-text hover:border-home-accent hover:text-home-accent'
                          }`}
                        >
                          {nextActionSelected ? <Check size={12} /> : <CalendarPlus size={12} />}
                          <span>{nextActionSelected ? 'في يومي' : 'أضف ليومي'}</span>
                        </button>
                      )}
                      {canEditProjects && (
                        <button
                          type="button"
                          onClick={() => void handleCompleteNextAction(project.id, project.nextActionId!)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-home-button px-3 text-[11px] font-extrabold text-home-button-text shadow-xs transition-all hover:bg-home-button-hover"
                        >
                          <Check size={13} strokeWidth={3} />
                          <span>إنجاز الخطوة</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Progress Bar & Toggle Steps */}
                <div className="space-y-2 border-t border-home-border pt-3">
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => toggleExpand(project.id)}
                      className="inline-flex items-center gap-1.5 font-bold text-home-text transition-colors hover:text-home-accent"
                    >
                      <span>الخطوات التفصيلية ({completedSteps}/{totalSteps})</span>
                      {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>
                    <span className="font-extrabold tabular-nums text-home-accent">{progressPct}%</span>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-home-raised">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-teal-400 to-emerald-500 transition-[width] duration-500"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                {/* Collapsible Steps Checklist */}
                {isExpanded && (
                  <div className="flex flex-col gap-2 border-t border-home-border pt-3">
                    {project.steps?.map((step, idx) => {
                      const stepSelected = isItemSelectedForDay(
                        dayPlan,
                        buildProjectStepRefKey(project.id, step.id)
                      );
                      return (
                        <div
                          key={step.id}
                          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                            step.isCompleted
                              ? 'border-home-green-border/50 bg-home-green-bg/40 text-home-muted'
                              : 'border-home-border bg-home-raised/55 text-home-text'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="grid size-5.5 shrink-0 place-items-center rounded-md bg-home-panel text-[10.5px] font-extrabold tabular-nums text-home-accent">
                              {idx + 1}
                            </span>
                            <span className={`font-bold ${step.isCompleted ? 'line-through opacity-75' : ''}`}>
                              {step.title}
                            </span>
                          </div>

                          {step.isCompleted ? (
                            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                              <Check size={13} strokeWidth={3} />
                              <span>تمت</span>
                            </span>
                          ) : canEditProjects ? (
                            <div className="flex shrink-0 items-center gap-1.5">
                              {!isViewingShared && project.status === 'in_progress' && (
                                <button
                                  type="button"
                                  onClick={() => void handleToggleStepForToday(project.id, step.id)}
                                  className={`rounded-lg border px-2 py-1 text-[10.5px] font-bold transition-colors ${
                                    stepSelected
                                      ? 'border-home-green-border bg-home-green-bg text-home-green-text'
                                      : 'border-home-border bg-home-panel text-home-muted hover:border-home-accent hover:text-home-text'
                                  }`}
                                >
                                  {stepSelected ? 'في يومي ✓' : '+ ليومي'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleCompleteNextAction(project.id, step.id)}
                                className="rounded-lg bg-home-selection px-2.5 py-1 text-[10.5px] font-bold text-home-selection-text transition-colors hover:bg-home-button hover:text-home-button-text"
                              >
                                تعليم كمنجز
                              </button>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <HomeProjectModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSaveProjectOverride={
          isViewingShared && sharedData && canEditProjects
            ? handleSaveSharedProject
            : undefined
        }
        onProjectSaved={() => {
          if (!isViewingShared) void loadProjects();
          setGanttRefreshKey((k) => k + 1);
        }}
        initialProject={editingProject}
      />

      <HomeTaskDetailHost
        task={activeHomeTask}
        readOnly={!canEditProjects}
        externalProjects={isViewingShared ? sharedData?.projects : undefined}
        onSaveTaskOverride={
          isViewingShared && sharedData && canEditProjects
            ? handleExternalSaveTask
            : undefined
        }
        onClose={() => setActiveHomeTask(null)}
        onTaskMutated={() => {
          if (!isViewingShared) void loadProjects();
          setGanttRefreshKey((k) => k + 1);
        }}
      />
    </section>
    </SharedSectionGate>
  );
};
