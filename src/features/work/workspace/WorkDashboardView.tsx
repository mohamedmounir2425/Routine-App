import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Filter,
  Flag,
  FolderKanban,
  LayoutGrid,
  ListChecks,
  MoreHorizontal,
  Pencil,
  PieChart as PieChartIcon,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { cn } from '../../../lib/utils';
import type { LifeProject, LifeTask, TaskPriority, Workstream } from '../../../types';
import { CLICKUP_PRIORITY_MAP } from '../design/clickupTokens';
import { normalizeTaskStatus } from '../focus/focusEngine';
import {
  isSyntheticUserIdLabel,
  resolveTaskAssignees,
  taskMatchesAssigneeIds,
} from './workAssignees';
import type { WorkAssigneeOption } from './WorkAssigneePopover';
import { WorkCompactSelect } from './WorkCompactSelect';
import {
  DASHBOARD_CARD_CATALOG,
  DASHBOARD_CARD_META_MAP,
  DASHBOARD_COL_SPANS,
  autoFitDashboardCards,
  buildDashboardTemplate,
  createDashboardCard,
  duplicateDashboardCard,
  loadWorkDashboardPrefs,
  saveWorkDashboardPrefs,
  snapColSpan,
  type DashboardCardConfig,
  type DashboardCardFilter,
  type DashboardCardKind,
  type DashboardColSpan,
  type DashboardRowSpan,
  type DashboardTemplateId,
  type WorkDashboardPrefs,
} from './workDashboardPrefs';
import { getTaskStatusOverrideMap, type WorkCustomStatus } from './workStatusConfig';
import { getBlockedByCount, getChecklistStats, getSubtaskStats } from './workWorkspaceEngine';

interface WorkDashboardViewProps {
  dir?: 'ltr' | 'rtl';
  scopeKey: string;
  scopeLabel: string;
  tasks: LifeTask[];
  projects: LifeProject[];
  workstreams: Workstream[];
  statusList: WorkCustomStatus[];
  assigneeOptions: WorkAssigneeOption[];
  readOnly?: boolean;
  onSelectTask: (taskId: string) => void;
  onOpenNewTask?: () => void;
}

const TEMPLATE_OPTIONS: Array<{ value: DashboardTemplateId; labelEn: string; labelAr: string }> = [
  { value: 'project_management', labelEn: 'Project Management', labelAr: 'إدارة المشاريع' },
  { value: 'simple', labelEn: 'Simple Dashboard', labelAr: 'لوحة مبسطة' },
  { value: 'blank', labelEn: 'Start from scratch', labelAr: 'ابدأ من الصفر' },
];

const DATE_WINDOW_OPTIONS: Array<{ value: string; labelEn: string; labelAr: string }> = [
  { value: 'all', labelEn: 'All dates', labelAr: 'كل التواريخ' },
  { value: '7d', labelEn: 'Last / Next 7d', labelAr: '7 أيام' },
  { value: '30d', labelEn: 'Last / Next 30d', labelAr: '30 يوم' },
];

const WORKLOAD_TICKS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

const ASSIGNEE_PALETTE = [
  '#5c667a',
  '#5e6ad2',
  '#3b82f6',
  '#10b981',
  '#d97706',
  '#8b5cf6',
  '#dc2626',
  '#0891b2',
];

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function addDaysIso(baseIso: string, delta: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function formatShortDate(iso: string): string {
  const parts = iso.slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  return `${Number(parts[1])}/${Number(parts[2])}/${parts[0].slice(2)}`;
}

function formatClockTime(iso: string, isRtl: boolean): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const hh = dt.getHours();
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const h12 = hh % 12 || 12;
  const suffix = hh >= 12 ? (isRtl ? 'م' : 'pm') : isRtl ? 'ص' : 'am';
  return `${h12}:${mm} ${suffix}`;
}

function hasCardFilter(filter?: DashboardCardFilter): boolean {
  if (!filter) return false;
  return Boolean(
    (filter.status && filter.status !== 'all') ||
      (filter.priority && filter.priority !== 'all') ||
      (filter.assigneeId && filter.assigneeId !== 'all') ||
      (filter.projectId && filter.projectId !== 'all') ||
      (filter.dateWindow && filter.dateWindow !== 'all')
  );
}

function countActiveCardFilters(filter?: DashboardCardFilter): number {
  if (!filter) return 0;
  let count = 0;
  if (filter.status && filter.status !== 'all') count += 1;
  if (filter.priority && filter.priority !== 'all') count += 1;
  if (filter.assigneeId && filter.assigneeId !== 'all') count += 1;
  if (filter.projectId && filter.projectId !== 'all') count += 1;
  if (filter.dateWindow && filter.dateWindow !== 'all') count += 1;
  return count;
}

function applyTaskFilter(
  source: LifeTask[],
  filter: DashboardCardFilter | undefined,
  todayIso: string,
  overrides: Record<string, string>
): LifeTask[] {
  if (!hasCardFilter(filter) || !filter) return source;
  const min7 = addDaysIso(todayIso, -7);
  const max7 = addDaysIso(todayIso, 7);
  const min30 = addDaysIso(todayIso, -30);
  const max30 = addDaysIso(todayIso, 30);

  return source.filter((t) => {
    if (filter.status && filter.status !== 'all') {
      const st = normalizeTaskStatus(t);
      const customId = overrides[t.id];
      if (st !== filter.status && customId !== filter.status) return false;
    }
    if (filter.priority && filter.priority !== 'all' && t.priority !== filter.priority) {
      return false;
    }
    if (filter.assigneeId === '__unassigned__' && resolveTaskAssignees(t).length > 0) return false;
    if (
      filter.assigneeId &&
      filter.assigneeId !== 'all' &&
      filter.assigneeId !== '__unassigned__' &&
      !taskMatchesAssigneeIds(t, [filter.assigneeId])
    ) {
      return false;
    }
    if (filter.projectId && filter.projectId !== 'all' && t.projectId !== filter.projectId) {
      return false;
    }
    if (filter.dateWindow === '7d' || filter.dateWindow === '30d') {
      const minD = filter.dateWindow === '7d' ? min7 : min30;
      const maxD = filter.dateWindow === '7d' ? max7 : max30;
      const dateRef = t.dueDate || t.completedAt?.slice(0, 10) || t.startDate;
      if (!dateRef || dateRef < minD || dateRef > maxD) return false;
    }
    return true;
  });
}

function getCardIcon(kind: DashboardCardKind): React.ReactNode {
  switch (kind) {
    case 'kpi_unassigned':
    case 'kpi_in_progress':
    case 'kpi_completed':
      return <CheckCircle2 className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />;
    case 'kpi_overdue_blocked':
      return <AlertTriangle className="w-3.5 h-3.5 text-[var(--cu-priority-high)]" />;
    case 'chart_tasks_by_assignee':
      return <PieChartIcon className="w-3.5 h-3.5 text-[var(--cu-accent)]" />;
    case 'chart_workload_status':
    case 'chart_open_by_assignee':
    case 'chart_priority_breakdown':
      return <BarChart3 className="w-3.5 h-3.5 text-[var(--cu-accent)]" />;
    case 'list_completed_week':
      return <CheckCircle2 className="w-3.5 h-3.5 text-[var(--cu-status-done)]" />;
    case 'list_upcoming_due':
      return <CalendarClock className="w-3.5 h-3.5 text-[var(--cu-priority-high)]" />;
    case 'list_recent_activity':
      return <Activity className="w-3.5 h-3.5 text-[var(--cu-accent)]" />;
    case 'list_project_progress':
      return <FolderKanban className="w-3.5 h-3.5 text-[var(--cu-accent)]" />;
  }
}

interface WidgetTooltipProps {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string; payload?: { color?: string } }>;
  label?: string;
  total?: number;
}

const ChartTooltip: React.FC<WidgetTooltipProps> = ({ active, payload, label, total }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  const val = Number(item.value ?? 0);
  const pct = total && total > 0 ? Math.round((val / total) * 1000) / 10 : null;
  const swatch = item.color || item.payload?.color;
  return (
    <div className="px-2.5 py-1.5 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg text-[11px] text-[var(--cu-text-primary)]">
      {label && <div className="font-bold mb-0.5">{label}</div>}
      <div className="flex items-center gap-1.5 tabular-nums">
        {swatch && (
          <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: swatch }} />
        )}
        <span className="font-semibold text-[var(--cu-text-secondary)]">{item.name}:</span>
        <span className="font-mono font-bold">{val}</span>
        {pct !== null && (
          <span className="text-[10px] font-mono text-[var(--cu-text-muted)]">({pct}%)</span>
        )}
      </div>
    </div>
  );
};

interface CardAnalytics {
  total: number;
  unassigned: number;
  inProgress: number;
  completed: number;
  overdue: number;
  blocked: number;
  workloadByStatus: Array<{ name: string; value: number; pct: number; color: string }>;
  totalAssigneeData: Array<{ name: string; value: number; pct: number; color: string }>;
  openAssigneeData: Array<{ name: string; value: number; color: string }>;
  priorityData: Array<{ name: string; value: number; color: string }>;
  completedGroups: Array<{ id: string; label: string; initials: string; tasks: LifeTask[] }>;
  overdueTasks: LifeTask[];
  dueThisWeekTasks: LifeTask[];
  recentActivities: Array<{
    task: LifeTask;
    ts: string;
    dayBucket: 'today' | 'earlier';
    kind: 'completed' | 'updated' | 'created';
    statusLabel: string;
    statusColor: string;
    assigneeLabel: string;
    assigneeInitials: string;
  }>;
  projectProgress: Array<{
    id: string;
    title: string;
    color: string;
    total: number;
    done: number;
    pct: number;
  }>;
}

function computeAnalytics(
  sourceTasks: LifeTask[],
  statusList: WorkCustomStatus[],
  projects: LifeProject[],
  wsMap: Map<string, Workstream>,
  assigneeMap: Map<string, WorkAssigneeOption>,
  taskMap: Map<string, LifeTask>,
  overrides: Record<string, string>,
  todayIso: string,
  isRtl: boolean
): CardAnalytics {
  const weekAgo = addDaysIso(todayIso, -7);
  const weekAhead = addDaysIso(todayIso, 7);
  let unassigned = 0;
  let inProgress = 0;
  let completed = 0;
  let overdue = 0;
  let blocked = 0;

  const statusCounts = new Map<string, number>();
  const statusById = new Map(statusList.map((s) => [s.id, s]));
  const statusByCore = new Map<string, WorkCustomStatus>();
  for (const s of statusList) {
    if (!statusByCore.has(s.coreStatus)) statusByCore.set(s.coreStatus, s);
  }

  const priorityCounts: Record<TaskPriority, number> = { high: 0, medium: 0, low: 0 };
  const totalByAssignee = new Map<string, number>();
  const openByAssignee = new Map<string, number>();
  const completedByAssignee = new Map<
    string,
    { label: string; initials: string; tasks: LifeTask[] }
  >();
  const overdueTasks: LifeTask[] = [];
  const dueThisWeekTasks: LifeTask[] = [];

  const fallbackMemberLabel = isRtl ? 'عضو' : 'Member';

  const formatAssignee = (id?: string, fallbackName?: string) => {
    if (!id || id === '__unassigned__') {
      return { label: isRtl ? 'بدون مسؤول' : 'Unassigned', initials: '?' };
    }
    const meta = assigneeMap.get(id);
    const label =
      meta?.label && !isSyntheticUserIdLabel(meta.label, id)
        ? meta.label
        : fallbackName && !isSyntheticUserIdLabel(fallbackName, id)
        ? fallbackName
        : fallbackMemberLabel;
    return {
      label,
      initials: meta?.initials || label.slice(0, 2).toUpperCase(),
    };
  };

  for (const t of sourceTasks) {
    const st = normalizeTaskStatus(t);
    const isDone = st === 'DONE' || Boolean(t.isCompleted);
    const resolvedAssignees = resolveTaskAssignees(t, assigneeMap, fallbackMemberLabel);
    const bucketEntries =
      resolvedAssignees.length > 0
        ? resolvedAssignees.map((a) => ({ key: a.id, name: a.name }))
        : [{ key: '__unassigned__', name: undefined as string | undefined }];

    for (const entry of bucketEntries) {
      totalByAssignee.set(entry.key, (totalByAssignee.get(entry.key) ?? 0) + 1);
    }

    const statusBucketKey = overrides[t.id] || st;
    statusCounts.set(statusBucketKey, (statusCounts.get(statusBucketKey) ?? 0) + 1);

    if (isDone) {
      completed += 1;
      const compDay = t.completedAt?.slice(0, 10) || '';
      if (compDay >= weekAgo) {
        for (const entry of bucketEntries) {
          const info = formatAssignee(entry.key, entry.name);
          const group = completedByAssignee.get(entry.key) ?? {
            label: info.label,
            initials: info.initials,
            tasks: [],
          };
          group.tasks.push(t);
          completedByAssignee.set(entry.key, group);
        }
      }
    } else {
      for (const entry of bucketEntries) {
        openByAssignee.set(entry.key, (openByAssignee.get(entry.key) ?? 0) + 1);
      }
      priorityCounts[t.priority] = (priorityCounts[t.priority] ?? 0) + 1;
      if (resolvedAssignees.length === 0) unassigned += 1;
      if (st === 'IN_PROGRESS' || st === 'IN_REVIEW') inProgress += 1;
      if (t.dueDate && t.dueDate < todayIso) {
        overdue += 1;
        overdueTasks.push(t);
      } else if (t.dueDate && t.dueDate >= todayIso && t.dueDate <= weekAhead) {
        dueThisWeekTasks.push(t);
      }
      if (getBlockedByCount(t, taskMap) > 0) blocked += 1;
    }
  }

  const assigneeFallbackNames = new Map<string, string>();
  for (const t of sourceTasks) {
    for (const a of resolveTaskAssignees(t, assigneeMap, fallbackMemberLabel)) {
      if (!assigneeFallbackNames.has(a.id) && !isSyntheticUserIdLabel(a.name, a.id)) {
        assigneeFallbackNames.set(a.id, a.name);
      }
    }
  }

  const total = sourceTasks.length;
  const workloadByStatus = statusList.map((s) => {
    const value = statusCounts.get(s.id) ?? statusCounts.get(s.coreStatus) ?? 0;
    const pct = total > 0 ? Math.round((value / total) * 100) : 0;
    return { name: s.label, value, pct, color: s.color };
  });

  const totalAssigneeData = [...totalByAssignee.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, value], idx) => ({
      name: formatAssignee(id, assigneeFallbackNames.get(id)).label,
      value,
      pct: total > 0 ? Math.round((value / total) * 1000) / 10 : 0,
      color: ASSIGNEE_PALETTE[idx % ASSIGNEE_PALETTE.length],
    }));

  const openAssigneeData = [...openByAssignee.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, value], idx) => ({
      name: formatAssignee(id, assigneeFallbackNames.get(id)).label,
      value,
      color: ASSIGNEE_PALETTE[idx % ASSIGNEE_PALETTE.length],
    }));

  const priorityData = (['high', 'medium', 'low'] as TaskPriority[]).map((p) => ({
    name: isRtl ? CLICKUP_PRIORITY_MAP[p].labelAr : CLICKUP_PRIORITY_MAP[p].labelEn,
    value: priorityCounts[p],
    color: CLICKUP_PRIORITY_MAP[p].color,
  }));

  const recentActivities = [...sourceTasks]
    .sort((a, b) =>
      (b.completedAt || b.updatedAt || b.createdAt).localeCompare(
        a.completedAt || a.updatedAt || a.createdAt
      )
    )
    .slice(0, 14)
    .map((t) => {
      const st = normalizeTaskStatus(t);
      const isDone = Boolean(t.isCompleted) || st === 'DONE';
      const ts = t.completedAt || t.updatedAt || t.createdAt;
      const dayBucket: 'today' | 'earlier' = ts.slice(0, 10) === todayIso ? 'today' : 'earlier';
      const kind: 'completed' | 'updated' | 'created' = isDone
        ? 'completed'
        : t.updatedAt && t.updatedAt !== t.createdAt
        ? 'updated'
        : 'created';
      const statusMeta = statusById.get(overrides[t.id]) ?? statusByCore.get(st);
      const firstAssignee = resolveTaskAssignees(t, assigneeMap, fallbackMemberLabel)[0];
      const assigneeInfo = formatAssignee(firstAssignee?.id, firstAssignee?.name);
      return {
        task: t,
        ts,
        dayBucket,
        kind,
        statusLabel: statusMeta?.label ?? st,
        statusColor: statusMeta?.color ?? 'var(--cu-accent)',
        assigneeLabel: assigneeInfo.label,
        assigneeInitials: assigneeInfo.initials,
      };
    });

  const projectProgress = projects
    .filter((p) => !p.isArchived)
    .map((p) => {
      const listTasks = sourceTasks.filter((t) => t.projectId === p.id);
      const done = listTasks.filter(
        (t) => Boolean(t.isCompleted) || normalizeTaskStatus(t) === 'DONE'
      ).length;
      const pct = listTasks.length > 0 ? Math.round((done / listTasks.length) * 100) : 0;
      const ws = p.workstreamId ? wsMap.get(p.workstreamId) : undefined;
      return {
        id: p.id,
        title: p.title,
        color: p.color || ws?.color || 'var(--cu-accent)',
        total: listTasks.length,
        done,
        pct,
      };
    })
    .filter((p) => p.total > 0)
    .sort((a, b) => b.total - a.total);

  overdueTasks.sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
  dueThisWeekTasks.sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));

  return {
    total,
    unassigned,
    inProgress,
    completed,
    overdue,
    blocked,
    workloadByStatus,
    totalAssigneeData,
    openAssigneeData,
    priorityData,
    completedGroups: [...completedByAssignee.entries()].map(([id, g]) => ({ id, ...g })),
    overdueTasks: overdueTasks.slice(0, 20),
    dueThisWeekTasks: dueThisWeekTasks.slice(0, 20),
    recentActivities,
    projectProgress,
  };
}

interface UpcomingDueTableProps {
  dir: 'ltr' | 'rtl';
  isRtl: boolean;
  overdueTasks: LifeTask[];
  dueThisWeekTasks: LifeTask[];
  allScopedTasks: LifeTask[];
  projectMap: Map<string, LifeProject>;
  wsMap: Map<string, Workstream>;
  assigneeMap: Map<string, WorkAssigneeOption>;
  taskMap: Map<string, LifeTask>;
  statusList: WorkCustomStatus[];
  overrides: Record<string, string>;
  onSelectTask: (taskId: string) => void;
}

const UpcomingDueTable: React.FC<UpcomingDueTableProps> = ({
  dir,
  isRtl,
  overdueTasks,
  dueThisWeekTasks,
  allScopedTasks,
  projectMap,
  wsMap,
  assigneeMap,
  taskMap,
  statusList,
  overrides,
  onSelectTask,
}) => {
  const [search, setSearch] = useState('');
  const [showClosed, setShowClosed] = useState(false);
  const [overdueOpen, setOverdueOpen] = useState(true);
  const [weekOpen, setWeekOpen] = useState(true);

  const statusById = useMemo(() => new Map(statusList.map((s) => [s.id, s])), [statusList]);
  const statusByCore = useMemo(() => {
    const m = new Map<string, WorkCustomStatus>();
    for (const s of statusList) {
      if (!m.has(s.coreStatus)) m.set(s.coreStatus, s);
    }
    return m;
  }, [statusList]);

  const query = search.trim().toLowerCase();
  const matchQuery = (t: LifeTask) => !query || t.title.toLowerCase().includes(query);

  const filteredOverdue = overdueTasks.filter(matchQuery);
  const filteredWeek = dueThisWeekTasks.filter(matchQuery);
  const closedRecently = useMemo(() => {
    if (!showClosed) return [];
    return allScopedTasks
      .filter((t) => (Boolean(t.isCompleted) || normalizeTaskStatus(t) === 'DONE') && matchQuery(t))
      .slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showClosed, allScopedTasks, query]);

  const renderTaskRow = (t: LifeTask, isOverdue: boolean) => {
    const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
    const ws = t.workstreamId
      ? wsMap.get(t.workstreamId)
      : proj?.workstreamId
      ? wsMap.get(proj.workstreamId)
      : undefined;
    const st = normalizeTaskStatus(t);
    const statusMeta = statusById.get(overrides[t.id]) ?? statusByCore.get(st);
    const isDone = st === 'DONE' || Boolean(t.isCompleted);
    const subStats = getSubtaskStats(t);
    const clStats = getChecklistStats(t);
    const blockedCount = getBlockedByCount(t, taskMap);
    const assignee = t.assignedUserId ? assigneeMap.get(t.assignedUserId) : undefined;
    const priorityColor = CLICKUP_PRIORITY_MAP[t.priority]?.color ?? 'var(--cu-text-muted)';
    const breadcrumb = [ws?.name, proj?.title].filter(Boolean).join(' / ');

    return (
      <button
        key={t.id}
        type="button"
        onClick={() => onSelectTask(t.id)}
        className="w-full min-h-[44px] px-2.5 py-1.5 border-b border-[var(--cu-border)]/70 last:border-b-0 hover:bg-[var(--cu-bg-surface-hover)] grid grid-cols-[minmax(0,1fr)_52px_74px_40px] sm:grid-cols-[minmax(0,1fr)_76px_84px_56px] items-center gap-2 text-start cursor-pointer transition-colors"
      >
        <div className="flex items-start gap-2 min-w-0">
          <span
            className="mt-1 w-2.5 h-2.5 rounded-[3px] shrink-0"
            style={{
              backgroundColor: statusMeta?.color ?? 'var(--cu-status-todo)',
              opacity: isDone ? 0.85 : 1,
            }}
          />
          <div className="min-w-0 flex-1">
            {breadcrumb && (
              <div
                dir="auto"
                className="text-[10px] leading-tight text-[var(--cu-text-muted)] truncate"
              >
                {breadcrumb}
              </div>
            )}
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                dir="auto"
                className={cn(
                  'text-[12px] font-semibold text-[var(--cu-text-primary)] truncate',
                  isDone && 'line-through text-[var(--cu-text-muted)]'
                )}
              >
                {t.title}
              </span>
              {subStats.total > 0 && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[var(--cu-text-muted)] shrink-0">
                  <ListChecks className="w-2.5 h-2.5" />
                  {subStats.completed}/{subStats.total}
                </span>
              )}
              {clStats.total > 0 && (
                <span className="hidden sm:inline-flex items-center gap-0.5 text-[10px] font-mono text-[var(--cu-text-muted)] shrink-0">
                  {clStats.completed}/{clStats.total}
                </span>
              )}
              {blockedCount > 0 && (
                <AlertTriangle className="w-3 h-3 text-[var(--cu-priority-high)] shrink-0" />
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center shrink-0">
          {assignee ? (
            <span
              title={assignee.label}
              className="w-6 h-6 rounded-full bg-[#3f4656] text-white text-[9.5px] font-bold inline-flex items-center justify-center"
            >
              {assignee.initials}
            </span>
          ) : (
            <UserPlus className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
          )}
        </div>

        <div
          className={cn(
            'text-[11px] font-mono tabular-nums text-center shrink-0',
            isOverdue && !isDone
              ? 'font-bold text-danger-text'
              : 'text-[var(--cu-text-secondary)]'
          )}
        >
          {t.dueDate ? formatShortDate(t.dueDate) : '—'}
        </div>

        <div className="flex items-center justify-center shrink-0">
          <Flag
            className="w-3.5 h-3.5"
            style={{ color: priorityColor }}
            fill={t.priority === 'high' ? priorityColor : 'none'}
          />
        </div>
      </button>
    );
  };

  return (
    <div dir={dir} className="flex-1 min-h-0 flex flex-col gap-2">
      {/* Mini Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="h-6 px-2 rounded-md border border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10.5px] font-bold inline-flex items-center gap-1">
            <CalendarClock className="w-3 h-3" />
            <span>{isRtl ? 'حسب الاستحقاق' : 'Group: Due date'}</span>
          </span>
          <button
            type="button"
            onClick={() => setShowClosed((v) => !v)}
            className={cn(
              'h-6 px-2 rounded-md border text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors',
              showClosed
                ? 'border-[var(--cu-status-done)]/40 bg-[var(--cu-status-done-soft)] text-[var(--cu-status-done)]'
                : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)]'
            )}
          >
            <CheckCircle2 className="w-3 h-3" />
            <span>{isRtl ? 'المكتملة' : 'Closed'}</span>
          </button>
        </div>

        <div className="relative w-full sm:w-44">
          <Search className="w-3 h-3 text-[var(--cu-text-muted)] absolute start-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            dir="auto"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isRtl ? 'بحث في القائمة...' : 'Search tasks...'}
            className="w-full h-6 ps-6 pe-6 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[11px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="w-4 h-4 rounded-sm flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] absolute end-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
      </div>

      {/* Column Headers */}
      <div className="grid grid-cols-[minmax(0,1fr)_52px_74px_40px] sm:grid-cols-[minmax(0,1fr)_76px_84px_56px] items-center gap-2 px-2.5 py-1 border-b border-[var(--cu-border)] text-[10.5px] font-semibold text-[var(--cu-text-muted)]">
        <span>{isRtl ? 'المهمة' : 'Name'}</span>
        <span className="text-center">{isRtl ? 'المسؤول' : 'Assignee'}</span>
        <span className="text-center">{isRtl ? 'الاستحقاق ↑' : 'Due date ↑'}</span>
        <span className="text-center">{isRtl ? 'الأولوية' : 'Priority'}</span>
      </div>

      {/* Collapsible Groups */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pe-0.5">
        {/* Overdue Group */}
        <div>
          <button
            type="button"
            onClick={() => setOverdueOpen((v) => !v)}
            className="w-full py-1 px-1 flex items-center gap-1.5 text-[11.5px] font-bold text-danger-text hover:bg-[var(--cu-bg-surface-hover)] rounded-md cursor-pointer"
          >
            {overdueOpen ? (
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ChevronRight className={cn('w-3.5 h-3.5 shrink-0', isRtl && 'rotate-180')} />
            )}
            <span>{isRtl ? 'متأخرة' : 'Overdue'}</span>
            <span className="font-mono text-[10.5px] text-[var(--cu-text-muted)] tabular-nums">
              {filteredOverdue.length}
            </span>
          </button>
          {overdueOpen && (
            <div className="mt-0.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)]/50 overflow-hidden">
              {filteredOverdue.length === 0 ? (
                <div className="py-3 text-center text-[11px] text-[var(--cu-text-muted)]">
                  {isRtl ? 'ممتاز! لا توجد مهام متأخرة' : 'No overdue tasks'}
                </div>
              ) : (
                filteredOverdue.map((t) => renderTaskRow(t, true))
              )}
            </div>
          )}
        </div>

        {/* Due This Week Group */}
        <div>
          <button
            type="button"
            onClick={() => setWeekOpen((v) => !v)}
            className="w-full py-1 px-1 flex items-center gap-1.5 text-[11.5px] font-bold text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] rounded-md cursor-pointer"
          >
            {weekOpen ? (
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ChevronRight className={cn('w-3.5 h-3.5 shrink-0', isRtl && 'rotate-180')} />
            )}
            <span>{isRtl ? 'مستحقة هذا الأسبوع' : 'Due This Week'}</span>
            <span className="font-mono text-[10.5px] text-[var(--cu-text-muted)] tabular-nums">
              {filteredWeek.length}
            </span>
          </button>
          {weekOpen && (
            <div className="mt-0.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)]/50 overflow-hidden">
              {filteredWeek.length === 0 ? (
                <div className="py-3 text-center text-[11px] text-[var(--cu-text-muted)]">
                  {isRtl ? 'لا توجد مواعيد خلال 7 أيام' : 'No tasks due this week'}
                </div>
              ) : (
                filteredWeek.map((t) => renderTaskRow(t, false))
              )}
            </div>
          )}
        </div>

        {showClosed && closedRecently.length > 0 && (
          <div>
            <div className="py-1 px-1 flex items-center gap-1.5 text-[11.5px] font-bold text-[var(--cu-status-done)]">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{isRtl ? 'مكتملة مؤخراً' : 'Closed'}</span>
              <span className="font-mono text-[10.5px] text-[var(--cu-text-muted)] tabular-nums">
                {closedRecently.length}
              </span>
            </div>
            <div className="mt-0.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)]/40 overflow-hidden">
              {closedRecently.map((t) => renderTaskRow(t, false))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface SortableCardShellProps {
  card: DashboardCardConfig;
  dir: 'ltr' | 'rtl';
  isMobile: boolean;
  gridWidth: number;
  title: string;
  filterCount: number;
  onEdit: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onResize: (colSpan: DashboardColSpan, rowSpan: DashboardRowSpan) => void;
  children: React.ReactNode;
}

const SortableDashboardCard: React.FC<SortableCardShellProps> = ({
  card,
  dir,
  isMobile,
  gridWidth,
  title,
  filterCount,
  onEdit,
  onDuplicate,
  onRemove,
  onResize,
  children,
}) => {
  const isRtl = dir === 'rtl';
  const meta = DASHBOARD_CARD_META_MAP[card.kind];
  const isKpi = meta.category === 'kpi';
  const isWorkload = card.kind === 'chart_workload_status';
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    disabled: isMobile,
  });

  const [resizingSpan, setResizingSpan] = useState<{
    colSpan: DashboardColSpan;
    rowSpan: DashboardRowSpan;
  } | null>(null);
  const resizeCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      resizeCleanupRef.current?.();
    };
  }, []);

  const effectiveColSpan = resizingSpan?.colSpan ?? card.colSpan;
  const effectiveRowSpan = resizingSpan?.rowSpan ?? card.rowSpan;

  const startEdgeResize = (
    e: React.PointerEvent<HTMLDivElement>,
    mode: 'width' | 'height' | 'both'
  ) => {
    if (isMobile) return;
    e.stopPropagation();
    e.preventDefault();
    resizeCleanupRef.current?.();
    const startX = e.clientX;
    const startY = e.clientY;
    const colWidth = Math.max(40, (gridWidth || 960) / 12);
    const startCols = card.colSpan;
    const startRows = card.rowSpan;

    const computeNext = (clientX: number, clientY: number) => {
      const dx = isRtl ? startX - clientX : clientX - startX;
      const dy = clientY - startY;
      const nextCol = mode === 'height' ? startCols : snapColSpan(startCols + dx / colWidth);
      const nextRow: DashboardRowSpan =
        mode === 'width' ? startRows : startRows === 1 ? (dy > 80 ? 2 : 1) : dy < -80 ? 1 : 2;
      return { colSpan: nextCol, rowSpan: nextRow };
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      if (resizeCleanupRef.current === cleanup) resizeCleanupRef.current = null;
    };

    const onMove = (ev: PointerEvent) => {
      setResizingSpan(computeNext(ev.clientX, ev.clientY));
    };

    const onUp = (ev: PointerEvent) => {
      const next = computeNext(ev.clientX, ev.clientY);
      setResizingSpan(null);
      if (next.colSpan !== card.colSpan || next.rowSpan !== card.rowSpan) {
        onResize(next.colSpan, next.rowSpan);
      }
      cleanup();
    };

    const onCancel = () => {
      setResizingSpan(null);
      cleanup();
    };

    resizeCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition: transition ?? 'transform 220ms cubic-bezier(0.2, 0, 0, 1)',
    gridColumn: isMobile
      ? isKpi
        ? 'span 1 / span 1'
        : 'span 2 / span 2'
      : `span ${effectiveColSpan} / span ${effectiveColSpan}`,
    gridRow: isMobile ? undefined : `span ${effectiveRowSpan} / span ${effectiveRowSpan}`,
  };

  const heightClass = isKpi
    ? effectiveRowSpan === 2
      ? 'min-h-[210px]'
      : 'min-h-[128px]'
    : isWorkload
    ? effectiveRowSpan === 2
      ? 'min-h-[260px]'
      : 'min-h-[156px]'
    : effectiveRowSpan === 2
    ? 'min-h-[440px]'
    : 'min-h-[278px]';

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className={cn(
          'rounded-xl bg-black/[0.06] dark:bg-white/[0.07] border border-transparent',
          heightClass
        )}
        aria-hidden="true"
      />
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'group/card relative flex flex-col rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] shadow-[var(--cu-shadow-card)] hover:border-[var(--cu-border-strong)] hover:shadow-[var(--cu-shadow-card-hover)] transition-[border-color,box-shadow] overflow-hidden',
        heightClass,
        resizingSpan && 'ring-2 ring-[var(--cu-accent)]/45 z-20'
      )}
    >
      {/* Clean ClickUp Card Header */}
      <div
        {...(!isMobile ? attributes : {})}
        {...(!isMobile ? listeners : {})}
        className={cn(
          'px-4 pt-3.5 pb-1.5 flex items-center justify-between gap-2 shrink-0 select-none',
          !isMobile && 'cursor-grab active:cursor-grabbing'
        )}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <h3 dir="auto" className="text-[13.5px] font-bold text-[var(--cu-text-primary)] truncate">
            {title}
          </h3>
          {filterCount > 0 && (
            <span
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[9.5px] font-bold shrink-0"
              title={isRtl ? 'فلتر مخصص مفعّل على هذه البطاقة' : 'Card filter active'}
            >
              <Filter className="w-2.5 h-2.5" />
              {filterCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] opacity-100 md:opacity-0 md:group-hover/card:opacity-100 focus:opacity-100 cursor-pointer transition-opacity shrink-0"
            aria-label={isRtl ? 'تعديل البطاقة' : 'Edit card'}
            title={isRtl ? 'تعديل البطاقة' : 'Edit card'}
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>

          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] opacity-100 md:opacity-0 md:group-hover/card:opacity-100 focus:opacity-100 cursor-pointer transition-opacity shrink-0"
                aria-label={isRtl ? 'خيارات البطاقة' : 'Card options'}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </PopoverTrigger>
            <PopoverContent
              dir={dir}
              align="end"
              className="w-44 p-1.5 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg space-y-0.5"
            >
              <button
                type="button"
                onClick={onEdit}
                className="w-full h-8 px-2 rounded-md text-xs font-medium flex items-center gap-2 text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer text-start"
              >
                <Pencil className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
                <span>{isRtl ? 'تعديل البطاقة' : 'Edit card'}</span>
              </button>
              <button
                type="button"
                onClick={onDuplicate}
                className="w-full h-8 px-2 rounded-md text-xs font-medium flex items-center gap-2 text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer text-start"
              >
                <Copy className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
                <span>{isRtl ? 'تكرار البطاقة' : 'Duplicate'}</span>
              </button>
              <button
                type="button"
                onClick={() => onResize(meta.defaultColSpan, meta.defaultRowSpan)}
                className="w-full h-8 px-2 rounded-md text-xs font-medium flex items-center gap-2 text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer text-start"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
                <span>{isRtl ? 'استعادة الحجم' : 'Reset size'}</span>
              </button>
              <div className="my-1 h-px bg-[var(--cu-border)]" />
              <button
                type="button"
                onClick={onRemove}
                className="w-full h-8 px-2 rounded-md text-xs font-medium flex items-center gap-2 text-danger-text hover:bg-danger-soft cursor-pointer text-start"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isRtl ? 'إزالة البطاقة' : 'Remove card'}</span>
              </button>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Card Body */}
      <div className="flex-1 min-h-0 px-4 pb-4 flex flex-col">{children}</div>

      {/* Invisible ClickUp Edge & Corner Resize Zones */}
      {!isMobile && (
        <>
          <div
            onPointerDown={(e) => startEdgeResize(e, 'width')}
            className="absolute inset-y-2 end-0 w-2.5 cursor-ew-resize touch-none z-10"
            aria-hidden="true"
          />
          <div
            onPointerDown={(e) => startEdgeResize(e, 'height')}
            className="absolute inset-x-2 bottom-0 h-2.5 cursor-ns-resize touch-none z-10"
            aria-hidden="true"
          />
          <div
            onPointerDown={(e) => startEdgeResize(e, 'both')}
            className="absolute bottom-0 end-0 w-4 h-4 cursor-nwse-resize touch-none z-20"
            aria-hidden="true"
          />
        </>
      )}
    </div>
  );
};

export const WorkDashboardView: React.FC<WorkDashboardViewProps> = ({
  dir = 'ltr',
  scopeKey,
  scopeLabel,
  tasks,
  projects,
  workstreams,
  statusList,
  assigneeOptions,
  readOnly = false,
  onSelectTask,
  onOpenNewTask,
}) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [gridWidth, setGridWidth] = useState(960);

  const [prefs, setPrefs] = useState<WorkDashboardPrefs>(() => loadWorkDashboardPrefs(scopeKey));
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [addCardOpen, setAddCardOpen] = useState(false);
  const [addCardSearch, setAddCardSearch] = useState('');
  const [addCardCategory, setAddCardCategory] = useState<'all' | 'kpi' | 'chart' | 'list'>('all');
  const [addCardTitleDraft, setAddCardTitleDraft] = useState('');
  const [customizeOpen, setCustomizeOpen] = useState(false);

  // Edit Card Studio state
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editKind, setEditKind] = useState<DashboardCardKind>('kpi_unassigned');
  const [editColSpan, setEditColSpan] = useState<DashboardColSpan>(4);
  const [editRowSpan, setEditRowSpan] = useState<DashboardRowSpan>(1);
  const [editFilter, setEditFilter] = useState<DashboardCardFilter>({});

  // Global client-side filters (zero DB queries)
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterPriority, setFilterPriority] = useState<string>('all');
  const [filterAssignee, setFilterAssignee] = useState<string>('all');
  const [dateWindow, setDateWindow] = useState<string>('all');

  useEffect(() => {
    setPrefs(loadWorkDashboardPrefs(scopeKey));
  }, [scopeKey]);

  useEffect(() => {
    const el = gridRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    setGridWidth(el.clientWidth);
    const obs = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) setGridWidth(w);
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const updatePrefs = useCallback(
    (updater: (prev: WorkDashboardPrefs) => WorkDashboardPrefs) => {
      setPrefs((prev) => {
        const next = updater(prev);
        const packed: WorkDashboardPrefs = next.autoFit
          ? { ...next, cards: autoFitDashboardCards(next.cards) }
          : next;
        saveWorkDashboardPrefs(scopeKey, packed);
        return packed;
      });
    },
    [scopeKey]
  );

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const todayIso = useMemo(() => getTodayIso(), []);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const wsMap = useMemo(() => new Map(workstreams.map((w) => [w.id, w])), [workstreams]);
  const assigneeMap = useMemo(
    () => new Map(assigneeOptions.map((a) => [a.id, a])),
    [assigneeOptions]
  );
  const taskMap = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const statusOverrides = useMemo(() => getTaskStatusOverrideMap(), [tasks]); // eslint-disable-line react-hooks/exhaustive-deps

  const baseTasks = useMemo(
    () =>
      applyTaskFilter(
        tasks.filter((t) => !t.isArchived),
        {
          status: filterStatus,
          priority: filterPriority as DashboardCardFilter['priority'],
          assigneeId: filterAssignee,
          dateWindow: dateWindow as DashboardCardFilter['dateWindow'],
        },
        todayIso,
        statusOverrides
      ),
    [tasks, filterStatus, filterPriority, filterAssignee, dateWindow, todayIso, statusOverrides]
  );

  const globalAnalytics = useMemo(
    () =>
      computeAnalytics(
        baseTasks,
        statusList,
        projects,
        wsMap,
        assigneeMap,
        taskMap,
        statusOverrides,
        todayIso,
        isRtl
      ),
    [baseTasks, statusList, projects, wsMap, assigneeMap, taskMap, statusOverrides, todayIso, isRtl]
  );

  const openEditCard = useCallback((card: DashboardCardConfig) => {
    setEditingCardId(card.id);
    setEditTitle(card.title ?? '');
    setEditKind(card.kind);
    setEditColSpan(card.colSpan);
    setEditRowSpan(card.rowSpan);
    setEditFilter(card.filter ? { ...card.filter } : {});
  }, []);

  const handleSaveEditCard = () => {
    if (!editingCardId) return;
    const cleanFilter: DashboardCardFilter | undefined = hasCardFilter(editFilter)
      ? {
          status: editFilter.status && editFilter.status !== 'all' ? editFilter.status : undefined,
          priority:
            editFilter.priority && editFilter.priority !== 'all' ? editFilter.priority : undefined,
          assigneeId:
            editFilter.assigneeId && editFilter.assigneeId !== 'all'
              ? editFilter.assigneeId
              : undefined,
          projectId:
            editFilter.projectId && editFilter.projectId !== 'all'
              ? editFilter.projectId
              : undefined,
          dateWindow:
            editFilter.dateWindow && editFilter.dateWindow !== 'all'
              ? editFilter.dateWindow
              : undefined,
        }
      : undefined;

    setPrefs((prev) => {
      const next: WorkDashboardPrefs = {
        ...prev,
        cards: prev.cards.map((c) =>
          c.id === editingCardId
            ? {
                ...c,
                kind: editKind,
                title: editTitle.trim() || undefined,
                colSpan: editColSpan,
                rowSpan: editRowSpan,
                filter: cleanFilter,
              }
            : c
        ),
      };
      saveWorkDashboardPrefs(scopeKey, next);
      return next;
    });
    setEditingCardId(null);
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    updatePrefs((prev) => {
      const oldIdx = prev.cards.findIndex((c) => c.id === active.id);
      const newIdx = prev.cards.findIndex((c) => c.id === over.id);
      if (oldIdx < 0 || newIdx < 0) return prev;
      return { ...prev, cards: arrayMove(prev.cards, oldIdx, newIdx) };
    });
  };

  const handleAddCard = (kind: DashboardCardKind) => {
    updatePrefs((prev) => ({
      ...prev,
      cards: [
        ...prev.cards,
        createDashboardCard(kind, {
          title: addCardTitleDraft.trim() || undefined,
        }),
      ],
    }));
    setAddCardTitleDraft('');
    setAddCardSearch('');
    setAddCardOpen(false);
  };

  const handleDuplicateCard = (card: DashboardCardConfig) => {
    updatePrefs((prev) => {
      const idx = prev.cards.findIndex((c) => c.id === card.id);
      const clone = duplicateDashboardCard(card);
      if (idx < 0) return { ...prev, cards: [...prev.cards, clone] };
      const nextCards = [...prev.cards];
      nextCards.splice(idx + 1, 0, clone);
      return { ...prev, cards: nextCards };
    });
    if (editingCardId === card.id) setEditingCardId(null);
  };

  const handleRemoveCard = (id: string) => {
    updatePrefs((prev) => ({
      ...prev,
      cards: prev.cards.filter((c) => c.id !== id),
    }));
    if (editingCardId === id) setEditingCardId(null);
  };

  const handleResizeCard = (id: string, colSpan: DashboardColSpan, rowSpan: DashboardRowSpan) => {
    setPrefs((prev) => {
      const next: WorkDashboardPrefs = {
        ...prev,
        autoFit: false,
        cards: prev.cards.map((c) => (c.id === id ? { ...c, colSpan, rowSpan } : c)),
      };
      saveWorkDashboardPrefs(scopeKey, next);
      return next;
    });
  };

  const handleMoveCard = (id: string, delta: -1 | 1) => {
    updatePrefs((prev) => {
      const idx = prev.cards.findIndex((c) => c.id === id);
      const nextIdx = idx + delta;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.cards.length) return prev;
      return { ...prev, cards: arrayMove(prev.cards, idx, nextIdx) };
    });
  };

  const handleApplyTemplate = (templateId: DashboardTemplateId) => {
    const next = buildDashboardTemplate(templateId);
    setPrefs(next);
    saveWorkDashboardPrefs(scopeKey, next);
  };

  const handleAutoFitNow = () => {
    setPrefs((prev) => {
      const next: WorkDashboardPrefs = {
        ...prev,
        autoFit: true,
        cards: autoFitDashboardCards(prev.cards),
      };
      saveWorkDashboardPrefs(scopeKey, next);
      return next;
    });
  };

  const hasFilters =
    filterStatus !== 'all' ||
    filterPriority !== 'all' ||
    filterAssignee !== 'all' ||
    dateWindow !== 'all';

  const statusSelectOptions = useMemo(
    () => [
      { value: 'all', label: isRtl ? 'كل الحالات' : 'All statuses' },
      ...statusList.map((s) => ({ value: s.id, label: s.label, color: s.color })),
    ],
    [statusList, isRtl]
  );

  const prioritySelectOptions = useMemo(
    () => [
      { value: 'all', label: isRtl ? 'كل الأولويات' : 'All priorities' },
      { value: 'high', label: isRtl ? 'عالي' : 'High', color: CLICKUP_PRIORITY_MAP.high.color },
      { value: 'medium', label: isRtl ? 'متوسط' : 'Normal', color: CLICKUP_PRIORITY_MAP.medium.color },
      { value: 'low', label: isRtl ? 'منخفض' : 'Low', color: CLICKUP_PRIORITY_MAP.low.color },
    ],
    [isRtl]
  );

  const assigneeSelectOptions = useMemo(
    () => [
      { value: 'all', label: isRtl ? 'الكل' : 'All assignees' },
      { value: '__unassigned__', label: isRtl ? 'بدون مسؤول' : 'Unassigned' },
      ...assigneeOptions.map((o) => ({ value: o.id, label: o.label })),
    ],
    [assigneeOptions, isRtl]
  );

  const projectSelectOptions = useMemo(
    () => [
      { value: 'all', label: isRtl ? 'كل القوائم' : 'All lists' },
      ...projects
        .filter((p) => !p.isArchived)
        .map((p) => ({ value: p.id, label: p.title, color: p.color })),
    ],
    [projects, isRtl]
  );

  const filteredCatalog = useMemo(() => {
    const q = addCardSearch.trim().toLowerCase();
    return DASHBOARD_CARD_CATALOG.filter((item) => {
      if (addCardCategory !== 'all' && item.category !== addCardCategory) return false;
      if (!q) return true;
      return (
        item.labelEn.toLowerCase().includes(q) ||
        item.labelAr.toLowerCase().includes(q) ||
        item.descEn.toLowerCase().includes(q) ||
        item.descAr.toLowerCase().includes(q)
      );
    });
  }, [addCardSearch, addCardCategory]);

  const renderPieLabel = (props: {
    cx?: number;
    cy?: number;
    midAngle?: number;
    outerRadius?: number;
    percent?: number;
  }) => {
    const { cx = 0, cy = 0, midAngle = 0, outerRadius = 0, percent = 0 } = props;
    if (percent < 0.08) return null;
    const RADIAN = Math.PI / 180;
    const radius = outerRadius + 16;
    const x = cx + radius * Math.cos(-midAngle * RADIAN);
    const y = cy + radius * Math.sin(-midAngle * RADIAN);
    return (
      <text
        x={x}
        y={y}
        fill="var(--cu-text-secondary)"
        textAnchor={x > cx ? 'start' : 'end'}
        dominantBaseline="central"
        fontSize={10.5}
        fontWeight={600}
      >
        {`${Math.round(percent * 1000) / 10}%`}
      </text>
    );
  };

  const renderCardContent = (card: DashboardCardConfig): React.ReactNode => {
    const cardHasCustomFilter = hasCardFilter(card.filter);
    const cardTasks = cardHasCustomFilter
      ? applyTaskFilter(baseTasks, card.filter, todayIso, statusOverrides)
      : baseTasks;
    const analytics = cardHasCustomFilter
      ? computeAnalytics(
          cardTasks,
          statusList,
          projects,
          wsMap,
          assigneeMap,
          taskMap,
          statusOverrides,
          todayIso,
          isRtl
        )
      : globalAnalytics;

    switch (card.kind) {
      case 'kpi_unassigned':
        return (
          <div className="flex-1 flex flex-col items-center justify-center text-center">
            <span className="text-[42px] leading-none font-bold tabular-nums text-[var(--cu-text-primary)] tracking-tight">
              {analytics.unassigned}
            </span>
            <span className="mt-1.5 text-xs font-medium text-[var(--cu-text-muted)]">
              {isRtl ? 'مهام' : 'tasks'}
            </span>
          </div>
        );

      case 'kpi_in_progress':
        return (
          <div className="flex-1 flex flex-col items-center justify-center text-center">
            <span className="text-[42px] leading-none font-bold tabular-nums text-[var(--cu-text-primary)] tracking-tight">
              {analytics.inProgress}
            </span>
            <span className="mt-1.5 text-xs font-medium text-[var(--cu-text-muted)]">
              {isRtl ? 'مهام' : 'tasks'}
            </span>
          </div>
        );

      case 'kpi_completed':
        return (
          <div className="flex-1 flex flex-col items-center justify-center text-center">
            <span className="text-[42px] leading-none font-bold tabular-nums text-[var(--cu-text-primary)] tracking-tight">
              {analytics.completed}
            </span>
            <span className="mt-1.5 text-xs font-medium text-[var(--cu-text-muted)]">
              {isRtl ? 'مهام' : 'tasks'}
            </span>
          </div>
        );

      case 'kpi_overdue_blocked':
        return (
          <div className="flex-1 flex items-center justify-center gap-6 text-center">
            <div>
              <span className="block text-[34px] leading-none font-bold tabular-nums text-[var(--cu-priority-high)]">
                {analytics.overdue}
              </span>
              <span className="mt-1 block text-xs font-medium text-[var(--cu-text-muted)]">
                {isRtl ? 'متأخرة' : 'overdue'}
              </span>
            </div>
            <div className="h-9 w-px bg-[var(--cu-border)]" />
            <div>
              <span className="block text-[34px] leading-none font-bold tabular-nums text-warning-text">
                {analytics.blocked}
              </span>
              <span className="mt-1 block text-xs font-medium text-[var(--cu-text-muted)]">
                {isRtl ? 'موقوفة' : 'blocked'}
              </span>
            </div>
          </div>
        );

      case 'chart_workload_status':
        return (
          <div className="flex-1 flex flex-col justify-center gap-2">
            {analytics.total === 0 ? (
              <div className="text-center text-xs text-[var(--cu-text-muted)] py-4">
                {isRtl ? 'لا توجد مهام' : 'No tasks in scope'}
              </div>
            ) : (
              <>
                <div className="w-full h-5 rounded-sm overflow-hidden flex bg-[var(--cu-bg-column)]">
                  {analytics.workloadByStatus.map((seg, idx) =>
                    seg.value > 0 ? (
                      <div
                        key={idx}
                        title={`${seg.name}: ${seg.value} (${seg.pct}%)`}
                        style={{
                          width: `${(seg.value / analytics.total) * 100}%`,
                          backgroundColor: seg.color,
                        }}
                        className="h-full transition-all duration-300 first:rounded-s-sm last:rounded-e-sm border-e border-white/35 last:border-e-0 hover:brightness-110"
                      />
                    ) : null
                  )}
                </div>
                <div className="relative pt-1">
                  <div className="h-px bg-[var(--cu-border)] w-full" />
                  <div className="flex items-center justify-between text-[10px] font-mono text-[var(--cu-text-muted)] tabular-nums pt-1">
                    {WORKLOAD_TICKS.map((tick) => (
                      <span
                        key={tick}
                        className={cn(tick % 20 !== 0 && 'hidden sm:inline')}
                      >
                        {tick}
                      </span>
                    ))}
                  </div>
                  <div className="text-center text-[10px] font-semibold text-[var(--cu-text-muted)] mt-0.5">
                    {isRtl ? 'نسبة المهام (%)' : 'Tasks (%)'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5">
                  {analytics.workloadByStatus.map((seg, idx) => (
                    <div key={idx} className="flex items-center gap-1.5 text-[11px]">
                      <span
                        className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="font-semibold text-[var(--cu-text-secondary)]">
                        {seg.name}
                      </span>
                      <span className="font-mono text-[var(--cu-text-muted)] tabular-nums">
                        {seg.value} ({seg.pct}%)
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        );

      case 'chart_priority_breakdown':
        return (
          <div className="flex-1 min-h-[190px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.priorityData}
                margin={{ top: 18, right: 12, left: -16, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--cu-border)"
                  strokeOpacity={0.55}
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fill: 'var(--cu-text-secondary)', fontSize: 11, fontWeight: 600 }}
                  axisLine={{ stroke: 'var(--cu-border)' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: 'var(--cu-text-muted)', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={<ChartTooltip total={analytics.total - analytics.completed} />}
                  cursor={{ fill: 'var(--cu-bg-surface-hover)' }}
                />
                <Bar
                  dataKey="value"
                  name={isRtl ? 'مفتوحة' : 'Open'}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                >
                  {analytics.priorityData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                  <LabelList
                    dataKey="value"
                    position="top"
                    fill="var(--cu-text-secondary)"
                    fontSize={11}
                    fontWeight={700}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        );

      case 'chart_tasks_by_assignee':
        if (analytics.totalAssigneeData.length === 0) {
          return (
            <div className="flex-1 flex items-center justify-center text-xs text-[var(--cu-text-muted)]">
              {isRtl ? 'لا توجد بيانات' : 'No tasks in scope'}
            </div>
          );
        }
        return (
          <div className="flex-1 min-h-[195px] flex flex-col justify-between gap-2">
            <div className="relative flex-1 min-h-[150px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.totalAssigneeData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={0}
                    outerRadius="68%"
                    paddingAngle={1}
                    label={renderPieLabel}
                    labelLine={false}
                  >
                    {analytics.totalAssigneeData.map((entry, idx) => (
                      <Cell
                        key={idx}
                        fill={entry.color}
                        stroke="var(--cu-bg-surface)"
                        strokeWidth={1.5}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip total={analytics.total} />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
              {analytics.totalAssigneeData.slice(0, 6).map((entry, idx) => (
                <div key={idx} className="flex items-center gap-1.5 text-[11px]">
                  <span
                    className="w-2 h-2 rounded-sm shrink-0"
                    style={{ backgroundColor: entry.color }}
                  />
                  <span
                    dir="auto"
                    className="text-[var(--cu-text-secondary)] truncate max-w-[105px]"
                  >
                    {entry.name}
                  </span>
                  <span className="font-mono font-bold text-[var(--cu-text-primary)] tabular-nums">
                    {entry.pct}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        );

      case 'chart_open_by_assignee':
        if (analytics.openAssigneeData.length === 0) {
          return (
            <div className="flex-1 flex items-center justify-center text-xs text-[var(--cu-text-muted)]">
              {isRtl ? 'كل المهام مكتملة' : 'All tasks completed'}
            </div>
          );
        }
        return (
          <div className="flex-1 min-h-[195px] flex flex-col">
            <span className="text-[10px] font-semibold text-[var(--cu-text-muted)] mb-1">
              {isRtl ? 'مهام' : 'Tasks'}
            </span>
            <div className="flex-1 min-h-[160px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.openAssigneeData}
                  margin={{ top: 14, right: 12, left: -18, bottom: 4 }}
                >
                  <CartesianGrid
                    stroke="var(--cu-border)"
                    strokeOpacity={0.65}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: 'var(--cu-text-secondary)', fontSize: 10.5, fontWeight: 600 }}
                    axisLine={{ stroke: 'var(--cu-border)' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: 'var(--cu-text-muted)', fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={<ChartTooltip total={analytics.total - analytics.completed} />}
                    cursor={{ fill: 'var(--cu-bg-surface-hover)' }}
                  />
                  <Bar
                    dataKey="value"
                    name={isRtl ? 'مفتوحة' : 'Open'}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={58}
                  >
                    {analytics.openAssigneeData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                    <LabelList
                      dataKey="value"
                      position="top"
                      fill="var(--cu-text-secondary)"
                      fontSize={11}
                      fontWeight={700}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        );

      case 'list_completed_week': {
        const totalCompletedWeek = analytics.completedGroups.reduce(
          (sum, g) => sum + g.tasks.length,
          0
        );
        return (
          <div className="flex-1 min-h-0 flex flex-col justify-between gap-2">
            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 max-h-[210px]">
              {analytics.completedGroups.length === 0 ? (
                <div className="h-full min-h-[120px] flex items-center justify-center text-xs text-[var(--cu-text-muted)]">
                  {isRtl ? 'لا توجد مهام منجزة هذا الأسبوع' : 'No tasks completed this week'}
                </div>
              ) : (
                <>
                  <div className="text-[10.5px] font-semibold text-[var(--cu-text-muted)] border-b border-[var(--cu-border)] pb-1">
                    {isRtl ? 'المهام' : 'Tasks'}
                  </div>
                  {analytics.completedGroups.map((grp) => (
                    <div
                      key={grp.id}
                      className="pb-2 border-b border-[var(--cu-border)]/60 last:border-b-0 space-y-1"
                    >
                      <div className="flex items-center gap-2 py-0.5">
                        <span
                          data-preserve-white
                          className="min-w-[24px] h-5 px-1.5 rounded-full bg-[var(--cu-status-done)] text-white text-on-accent text-[10.5px] font-bold tabular-nums inline-flex items-center justify-center"
                        >
                          {grp.tasks.length}
                        </span>
                        <span className="w-6 h-6 rounded-full bg-[#3f4656] text-white text-[9.5px] font-bold inline-flex items-center justify-center shrink-0">
                          {grp.initials}
                        </span>
                        <span
                          dir="auto"
                          className="text-xs font-semibold text-[var(--cu-text-primary)] truncate"
                        >
                          {grp.label}
                        </span>
                      </div>
                      <div className="ps-8 space-y-0.5">
                        {grp.tasks.slice(0, 3).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => onSelectTask(t.id)}
                            dir="auto"
                            className="w-full text-start text-[11px] text-[var(--cu-text-secondary)] hover:text-[var(--cu-accent)] truncate cursor-pointer block"
                          >
                            {t.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
            <div className="pt-1.5 border-t border-[var(--cu-border)] flex items-center justify-between text-[11px] text-[var(--cu-text-muted)]">
              <span>{isRtl ? 'الإجمالي' : 'Total'}</span>
              <span className="font-mono font-bold text-[var(--cu-text-primary)] tabular-nums">
                {totalCompletedWeek} {isRtl ? 'مهمة' : 'tasks'}
              </span>
            </div>
          </div>
        );
      }

      case 'list_upcoming_due':
        return (
          <UpcomingDueTable
            dir={dir}
            isRtl={isRtl}
            overdueTasks={analytics.overdueTasks}
            dueThisWeekTasks={analytics.dueThisWeekTasks}
            allScopedTasks={cardTasks}
            projectMap={projectMap}
            wsMap={wsMap}
            assigneeMap={assigneeMap}
            taskMap={taskMap}
            statusList={statusList}
            overrides={statusOverrides}
            onSelectTask={onSelectTask}
          />
        );

      case 'list_recent_activity': {
        const todayActs = analytics.recentActivities.filter((a) => a.dayBucket === 'today');
        const earlierActs = analytics.recentActivities.filter((a) => a.dayBucket === 'earlier');
        const renderActGroup = (label: string, items: typeof analytics.recentActivities) =>
          items.length === 0 ? null : (
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-[var(--cu-text-secondary)]">{label}</div>
              {items.map((act) => (
                <button
                  key={`${act.task.id}-${act.ts}`}
                  type="button"
                  onClick={() => onSelectTask(act.task.id)}
                  className="w-full rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)]/55 hover:bg-[var(--cu-bg-surface-hover)] p-2.5 text-start cursor-pointer transition-colors space-y-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                      style={{ backgroundColor: act.statusColor }}
                    />
                    <span
                      dir="auto"
                      className="text-[12px] font-bold text-[var(--cu-text-primary)] truncate"
                    >
                      {act.task.title}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-[#3f4656] text-white text-[9px] font-bold inline-flex items-center justify-center shrink-0">
                        {act.assigneeInitials}
                      </span>
                      <span dir="auto" className="text-[var(--cu-text-secondary)] truncate">
                        {act.kind === 'completed'
                          ? isRtl
                            ? `أُنجزت · ${act.statusLabel}`
                            : `Completed · ${act.statusLabel}`
                          : act.kind === 'updated'
                          ? isRtl
                            ? `تحديث الحالة: ${act.statusLabel}`
                            : `Status: ${act.statusLabel}`
                          : isRtl
                          ? `أُنشئت · ${act.statusLabel}`
                          : `Created · ${act.statusLabel}`}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-[var(--cu-text-muted)] shrink-0 tabular-nums">
                      {act.dayBucket === 'today'
                        ? formatClockTime(act.ts, isRtl)
                        : formatShortDate(act.ts)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          );

        return (
          <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pe-0.5">
            {analytics.recentActivities.length === 0 ? (
              <div className="h-full min-h-[120px] flex items-center justify-center text-xs text-[var(--cu-text-muted)]">
                {isRtl ? 'لا توجد أنشطة حديثة' : 'No recent activity'}
              </div>
            ) : (
              <>
                {renderActGroup(isRtl ? 'اليوم' : 'Today', todayActs)}
                {renderActGroup(isRtl ? 'سابقاً' : 'Earlier', earlierActs)}
              </>
            )}
          </div>
        );
      }

      case 'list_project_progress':
        return (
          <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 max-h-[240px]">
            {analytics.projectProgress.length === 0 ? (
              <div className="h-full min-h-[120px] flex items-center justify-center text-xs text-[var(--cu-text-muted)]">
                {isRtl ? 'لا توجد قوائم بمهام حالياً' : 'No active Lists with tasks'}
              </div>
            ) : (
              analytics.projectProgress.map((p) => (
                <div key={p.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: p.color }}
                      />
                      <span
                        dir="auto"
                        className="font-semibold text-[var(--cu-text-primary)] truncate"
                      >
                        {p.title}
                      </span>
                    </span>
                    <span className="text-[10.5px] font-mono tabular-nums text-[var(--cu-text-muted)] shrink-0">
                      {p.done}/{p.total} · {p.pct}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-sm bg-[var(--cu-bg-column)] overflow-hidden">
                    <div
                      className="h-full rounded-sm transition-all duration-300"
                      style={{ width: `${p.pct}%`, backgroundColor: p.color }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        );
    }
  };

  const editingCard = editingCardId ? prefs.cards.find((c) => c.id === editingCardId) : undefined;

  const addCardBody = (
    <div dir={dir} className="space-y-3">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          dir="auto"
          value={addCardSearch}
          onChange={(e) => setAddCardSearch(e.target.value)}
          placeholder={isRtl ? 'ابحث عن بطاقة...' : 'Search cards...'}
          className="w-full h-9 ps-8 pe-8 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
        />
        {addCardSearch && (
          <button
            type="button"
            onClick={() => setAddCardSearch('')}
            className="w-6 h-6 flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] absolute end-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Category tabs */}
      <div className="flex items-center gap-1 p-0.5 rounded-md bg-[var(--cu-bg-column)] border border-[var(--cu-border)]">
        {(
          [
            { id: 'all', labelAr: 'الكل', labelEn: 'All' },
            { id: 'kpi', labelAr: 'مؤشرات', labelEn: 'KPIs' },
            { id: 'chart', labelAr: 'رسوم', labelEn: 'Charts' },
            { id: 'list', labelAr: 'قوائم', labelEn: 'Lists' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setAddCardCategory(tab.id)}
            className={cn(
              'flex-1 h-7 rounded-sm text-[11px] font-bold cursor-pointer transition-colors',
              addCardCategory === tab.id
                ? 'bg-[var(--cu-bg-surface)] text-[var(--cu-accent)] shadow-xs'
                : 'text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
            )}
          >
            {isRtl ? tab.labelAr : tab.labelEn}
          </button>
        ))}
      </div>

      {/* Optional custom title */}
      <input
        type="text"
        dir="auto"
        value={addCardTitleDraft}
        onChange={(e) => setAddCardTitleDraft(e.target.value)}
        placeholder={isRtl ? 'عنوان مخصص (اختياري)...' : 'Custom title (optional)...'}
        className="w-full h-8 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
      />

      <div className="space-y-1 max-h-72 overflow-y-auto">
        {filteredCatalog.map((item) => (
          <button
            key={item.kind}
            type="button"
            onClick={() => handleAddCard(item.kind)}
            className="w-full min-h-11 px-2.5 py-2 rounded-lg border border-transparent hover:border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center gap-2.5 text-start cursor-pointer transition-colors"
          >
            <span className="w-8 h-8 rounded-md bg-[var(--cu-bg-column)] border border-[var(--cu-border)] flex items-center justify-center shrink-0">
              {getCardIcon(item.kind)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold text-[var(--cu-text-primary)] truncate">
                {isRtl ? item.labelAr : item.labelEn}
              </span>
              <span className="block text-[10.5px] text-[var(--cu-text-muted)] truncate">
                {isRtl ? item.descAr : item.descEn}
              </span>
            </span>
            <Plus className="w-4 h-4 text-[var(--cu-accent)] shrink-0" />
          </button>
        ))}
        {filteredCatalog.length === 0 && (
          <div className="py-6 text-center text-xs text-[var(--cu-text-muted)]">
            {isRtl ? 'لا توجد بطاقات مطابقة' : 'No matching cards'}
          </div>
        )}
      </div>
    </div>
  );

  const editCardBody = editingCard ? (
    <div dir={dir} className="space-y-4">
      <div className="space-y-1.5">
        <label className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">
          {isRtl ? 'عنوان البطاقة' : 'Card title'}
        </label>
        <input
          type="text"
          dir="auto"
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
          placeholder={
            isRtl
              ? DASHBOARD_CARD_META_MAP[editKind].labelAr
              : DASHBOARD_CARD_META_MAP[editKind].labelEn
          }
          className="w-full h-9 px-3 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs font-semibold text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)]"
        />
      </div>

      <div className="space-y-1.5">
        <label className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">
          {isRtl ? 'نوع البطاقة' : 'Card type'}
        </label>
        <WorkCompactSelect
          dir={dir}
          value={editKind}
          onChange={(v) => setEditKind(v as DashboardCardKind)}
          options={DASHBOARD_CARD_CATALOG.map((c) => ({
            value: c.kind,
            label: isRtl ? c.labelAr : c.labelEn,
          }))}
          searchable
          menuWidth={260}
          className="w-full h-9 px-2.5 text-xs font-semibold"
          ariaLabel={isRtl ? 'نوع البطاقة' : 'Card type'}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">
            {isRtl ? 'العرض (أعمدة من 12)' : 'Width (cols / 12)'}
          </label>
          <div className="flex items-center gap-1">
            {DASHBOARD_COL_SPANS.map((span) => (
              <button
                key={span}
                type="button"
                onClick={() => setEditColSpan(span)}
                className={cn(
                  'flex-1 h-8 rounded-md border text-[11px] font-mono font-bold cursor-pointer transition-colors',
                  editColSpan === span
                    ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)]'
                )}
              >
                {span}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">
            {isRtl ? 'الارتفاع' : 'Height'}
          </label>
          <div className="flex items-center gap-1.5">
            {([1, 2] as DashboardRowSpan[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setEditRowSpan(r)}
                className={cn(
                  'flex-1 h-8 rounded-md border text-[11px] font-bold cursor-pointer transition-colors',
                  editRowSpan === r
                    ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)]'
                )}
              >
                {r === 1 ? (isRtl ? 'قياسي (1×)' : 'Compact (1×)') : isRtl ? 'كبير (2×)' : 'Tall (2×)'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Card-level optional filters */}
      <div className="pt-2 border-t border-[var(--cu-border)] space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-[var(--cu-text-primary)] flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
            <span>{isRtl ? 'فلاتر خاصة بالبطاقة (اختياري)' : 'Card-level filters (optional)'}</span>
          </span>
          {hasCardFilter(editFilter) && (
            <button
              type="button"
              onClick={() => setEditFilter({})}
              className="text-[10.5px] font-semibold text-danger-text hover:underline cursor-pointer"
            >
              {isRtl ? 'مسح الفلاتر' : 'Reset'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <WorkCompactSelect
            dir={dir}
            value={editFilter.status ?? 'all'}
            onChange={(v) => setEditFilter((prev) => ({ ...prev, status: v }))}
            options={statusSelectOptions}
            searchable={false}
            menuWidth={180}
            className="w-full h-8 px-2 text-[11px] font-semibold"
            ariaLabel={isRtl ? 'الحالة' : 'Status'}
          />
          <WorkCompactSelect
            dir={dir}
            value={editFilter.priority ?? 'all'}
            onChange={(v) =>
              setEditFilter((prev) => ({
                ...prev,
                priority: v as DashboardCardFilter['priority'],
              }))
            }
            options={prioritySelectOptions}
            searchable={false}
            menuWidth={160}
            className="w-full h-8 px-2 text-[11px] font-semibold"
            ariaLabel={isRtl ? 'الأولوية' : 'Priority'}
          />
          <WorkCompactSelect
            dir={dir}
            value={editFilter.assigneeId ?? 'all'}
            onChange={(v) => setEditFilter((prev) => ({ ...prev, assigneeId: v }))}
            options={assigneeSelectOptions}
            searchable={false}
            menuWidth={190}
            className="w-full h-8 px-2 text-[11px] font-semibold"
            ariaLabel={isRtl ? 'المسؤول' : 'Assignee'}
          />
          <WorkCompactSelect
            dir={dir}
            value={editFilter.projectId ?? 'all'}
            onChange={(v) => setEditFilter((prev) => ({ ...prev, projectId: v }))}
            options={projectSelectOptions}
            searchable
            menuWidth={210}
            className="w-full h-8 px-2 text-[11px] font-semibold"
            ariaLabel={isRtl ? 'القائمة' : 'List'}
          />
        </div>
        <WorkCompactSelect
          dir={dir}
          value={editFilter.dateWindow ?? 'all'}
          onChange={(v) =>
            setEditFilter((prev) => ({
              ...prev,
              dateWindow: v as DashboardCardFilter['dateWindow'],
            }))
          }
          options={DATE_WINDOW_OPTIONS.map((d) => ({
            value: d.value,
            label: isRtl ? d.labelAr : d.labelEn,
          }))}
          searchable={false}
          menuWidth={180}
          className="w-full h-8 px-2 text-[11px] font-semibold"
          ariaLabel={isRtl ? 'الفترة الزمنية' : 'Date window'}
        />
      </div>

      {/* Footer Actions */}
      <div className="pt-3 border-t border-[var(--cu-border)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleDuplicateCard(editingCard)}
            className="min-h-9 px-2.5 rounded-md border border-[var(--cu-border)] text-xs font-semibold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{isRtl ? 'تكرار' : 'Duplicate'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleRemoveCard(editingCard.id)}
            className="min-h-9 px-2.5 rounded-md border border-danger-soft text-xs font-semibold text-danger-text hover:bg-danger-soft flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isRtl ? 'حذف' : 'Delete'}</span>
          </button>
        </div>

        <button
          type="button"
          data-preserve-white
          onClick={handleSaveEditCard}
          className="min-h-9 px-4 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-xs font-bold cursor-pointer shadow-xs"
        >
          {isRtl ? 'حفظ التعديلات' : 'Save changes'}
        </button>
      </div>
    </div>
  ) : null;

  const customizeBody = (
    <div dir={dir} className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--cu-border)]">
        <span className="text-xs font-bold text-[var(--cu-text-primary)]">
          {isRtl ? 'ترتيب البطاقات' : 'Arrange cards'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleAutoFitNow}
            className="min-h-9 md:min-h-7 px-2 rounded-md border border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            <span>{isRtl ? 'ملاءمة تلقائية' : 'Auto-fit'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleApplyTemplate(prefs.templateId)}
            className="min-h-9 md:min-h-7 px-2 rounded-md border border-[var(--cu-border)] text-[11px] font-semibold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{isRtl ? 'استعادة' : 'Reset'}</span>
          </button>
        </div>
      </div>

      <div className="space-y-1 max-h-72 overflow-y-auto">
        {prefs.cards.map((card, idx) => {
          const meta = DASHBOARD_CARD_META_MAP[card.kind];
          return (
            <div
              key={card.id}
              className="px-2 py-1.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-2 min-w-0">
                {getCardIcon(card.kind)}
                <span dir="auto" className="text-xs font-semibold truncate">
                  {card.title || (isRtl ? meta.labelAr : meta.labelEn)}
                </span>
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setCustomizeOpen(false);
                    openEditCard(card);
                  }}
                  className="min-w-9 min-h-9 md:min-w-6 md:min-h-6 rounded-sm flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                  aria-label="Edit"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMoveCard(card.id, -1)}
                  className="min-w-9 min-h-9 md:min-w-6 md:min-h-6 rounded-sm flex items-center justify-center hover:bg-[var(--cu-bg-surface-hover)] disabled:opacity-35 cursor-pointer"
                  aria-label="Move up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === prefs.cards.length - 1}
                  onClick={() => handleMoveCard(card.id, 1)}
                  className="min-w-9 min-h-9 md:min-w-6 md:min-h-6 rounded-sm flex items-center justify-center hover:bg-[var(--cu-bg-surface-hover)] disabled:opacity-35 cursor-pointer"
                  aria-label="Move down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveCard(card.id)}
                  className="min-w-9 min-h-9 md:min-w-6 md:min-h-6 rounded-sm flex items-center justify-center text-[var(--cu-text-muted)] hover:text-danger-text hover:bg-danger-soft cursor-pointer"
                  aria-label="Remove"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const activeDragCard = activeDragId
    ? prefs.cards.find((c) => c.id === activeDragId)
    : undefined;

  return (
    <div dir={dir} className="flex-1 min-h-0 flex flex-col bg-[var(--cu-bg-column)]/60 overflow-hidden">
      {/* ClickUp Dashboard Toolbar */}
      <div className="px-3 py-2 bg-[var(--cu-bg-surface)] border-b border-[var(--cu-border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <div className="flex items-center gap-1.5 px-1.5 min-h-9 md:min-h-7 rounded-md bg-[var(--cu-bg-app)] border border-[var(--cu-border)]">
            <LayoutGrid className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
            <div className="w-[140px]">
              <WorkCompactSelect
                dir={dir}
                value={prefs.templateId}
                onChange={(val) => handleApplyTemplate(val as DashboardTemplateId)}
                options={TEMPLATE_OPTIONS.map((t) => ({
                  value: t.value,
                  label: isRtl ? t.labelAr : t.labelEn,
                }))}
                searchable={false}
                menuWidth={190}
                className="h-6 px-1 text-[11px] font-bold border-0 bg-transparent"
                ariaLabel={isRtl ? 'قالب اللوحة' : 'Dashboard template'}
              />
            </div>
          </div>

          <div className="w-[116px] hidden sm:block">
            <WorkCompactSelect
              dir={dir}
              value={filterStatus}
              onChange={setFilterStatus}
              options={statusSelectOptions}
              searchable={false}
              menuWidth={170}
              className="h-7 px-2 text-[11px] font-semibold"
              ariaLabel={isRtl ? 'الحالة' : 'Status filter'}
            />
          </div>

          <div className="w-[106px] hidden sm:block">
            <WorkCompactSelect
              dir={dir}
              value={filterPriority}
              onChange={setFilterPriority}
              options={prioritySelectOptions}
              searchable={false}
              menuWidth={150}
              className="h-7 px-2 text-[11px] font-semibold"
              ariaLabel={isRtl ? 'الأولوية' : 'Priority filter'}
            />
          </div>

          <div className="w-[118px] hidden lg:block">
            <WorkCompactSelect
              dir={dir}
              value={filterAssignee}
              onChange={setFilterAssignee}
              options={assigneeSelectOptions}
              searchable={false}
              menuWidth={180}
              className="h-7 px-2 text-[11px] font-semibold"
              ariaLabel={isRtl ? 'المسؤول' : 'Assignee filter'}
            />
          </div>

          <div className="w-[116px] hidden md:block">
            <WorkCompactSelect
              dir={dir}
              value={dateWindow}
              onChange={setDateWindow}
              options={DATE_WINDOW_OPTIONS.map((d) => ({
                value: d.value,
                label: isRtl ? d.labelAr : d.labelEn,
              }))}
              searchable={false}
              menuWidth={150}
              className="h-7 px-2 text-[11px] font-semibold"
              ariaLabel={isRtl ? 'الفترة الزمنية' : 'Date window'}
            />
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setFilterStatus('all');
                setFilterPriority('all');
                setFilterAssignee('all');
                setDateWindow('all');
              }}
              className="min-h-9 md:min-h-7 px-2 rounded-md border border-[var(--cu-border)] text-[11px] font-semibold text-danger-text hover:bg-danger-soft cursor-pointer"
            >
              {isRtl ? 'مسح' : 'Clear'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden xl:inline-flex items-center gap-1 text-[11px] text-[var(--cu-text-muted)] me-1">
            <Users className="w-3 h-3" />
            <span dir="auto" className="truncate max-w-[140px]">
              {scopeLabel}
            </span>
          </span>

          {!isMobile && (
            <button
              type="button"
              onClick={handleAutoFitNow}
              className={cn(
                'min-h-7 px-2.5 rounded-md border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors',
                prefs.autoFit
                  ? 'border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                  : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
              )}
              title={isRtl ? 'ملاءمة تلقائية لجميع البطاقات' : 'Auto-fit cards to fill width'}
            >
              <Sparkles className="w-3 h-3" />
              <span>{isRtl ? 'ملاءمة تلقائية' : 'Auto-fit'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setCustomizeOpen((prev) => !prev)}
            className={cn(
              'min-h-9 md:min-h-7 px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors',
              customizeOpen
                ? 'border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
            )}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span className="hidden sm:inline">{isRtl ? 'تخصيص' : 'Customize'}</span>
          </button>

          <button
            type="button"
            data-preserve-white
            onClick={() => setAddCardOpen(true)}
            className="min-h-9 md:min-h-7 h-7 px-3 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-xs font-bold flex items-center gap-1 cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>{isRtl ? 'إضافة بطاقة' : 'Add card'}</span>
          </button>
        </div>
      </div>

      {/* Main Dashboard Canvas */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5">
        {prefs.cards.length === 0 ? (
          <div className="max-w-lg mx-auto my-12 p-6 rounded-xl border border-dashed border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] text-center space-y-4">
            <LayoutGrid className="w-8 h-8 mx-auto text-[var(--cu-accent)] opacity-85" />
            <div className="space-y-1">
              <h2 className="text-sm font-extrabold text-[var(--cu-text-primary)]">
                {isRtl ? 'لوحة تحكم فارغة' : 'Build your Dashboard'}
              </h2>
              <p className="text-xs text-[var(--cu-text-muted)]">
                {isRtl
                  ? 'اختر قالباً جاهزاً أو أضف بطاقات مخصصة، ثم اسحبها وغيّر حجمها من الحواف بحرية.'
                  : 'Choose a template or add cards, then drag to reorder and resize from any edge.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                data-preserve-white
                onClick={() => handleApplyTemplate('project_management')}
                className="min-h-10 md:min-h-8 px-3 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-xs font-bold cursor-pointer"
              >
                {isRtl ? 'قالب إدارة المشاريع' : 'Project Management'}
              </button>
              <button
                type="button"
                onClick={() => handleApplyTemplate('simple')}
                className="min-h-10 md:min-h-8 px-3 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-app)] text-xs font-semibold text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
              >
                {isRtl ? 'لوحة مبسطة' : 'Simple Dashboard'}
              </button>
              <button
                type="button"
                onClick={() => setAddCardOpen(true)}
                className="min-h-10 md:min-h-8 px-3 rounded-md border border-[var(--cu-border)] text-xs font-semibold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
              >
                + {isRtl ? 'إضافة بطاقة' : 'Add card'}
              </button>
            </div>
            {!readOnly && onOpenNewTask && (
              <button
                type="button"
                onClick={onOpenNewTask}
                className="text-[11px] font-semibold text-[var(--cu-accent)] hover:underline cursor-pointer"
              >
                {isRtl ? 'أو أضف مهمة جديدة' : 'or create a new task'}
              </button>
            )}
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={prefs.cards.map((c) => c.id)} strategy={rectSortingStrategy}>
              <div
                ref={gridRef}
                className={cn('grid gap-3.5 w-full', isMobile ? 'grid-cols-2' : 'grid-cols-12')}
              >
                {prefs.cards.map((card) => {
                  const meta = DASHBOARD_CARD_META_MAP[card.kind];
                  return (
                    <SortableDashboardCard
                      key={card.id}
                      card={card}
                      dir={dir}
                      isMobile={isMobile}
                      gridWidth={gridWidth}
                      title={card.title || (isRtl ? meta.labelAr : meta.labelEn)}
                      filterCount={countActiveCardFilters(card.filter)}
                      onEdit={() => openEditCard(card)}
                      onDuplicate={() => handleDuplicateCard(card)}
                      onRemove={() => handleRemoveCard(card.id)}
                      onResize={(c, r) => handleResizeCard(card.id, c, r)}
                    >
                      {renderCardContent(card)}
                    </SortableDashboardCard>
                  );
                })}
              </div>
            </SortableContext>

            <DragOverlay dropAnimation={{ duration: 220, easing: 'cubic-bezier(0.2, 0, 0, 1)' }}>
              {activeDragCard ? (
                <div className="w-[340px] max-w-[85vw] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-2xl p-4 opacity-95 rotate-[0.5deg] pointer-events-none">
                  <div className="flex items-center gap-2 text-[13.5px] font-bold text-[var(--cu-text-primary)] mb-2">
                    {getCardIcon(activeDragCard.kind)}
                    <span dir="auto">
                      {activeDragCard.title ||
                        (isRtl
                          ? DASHBOARD_CARD_META_MAP[activeDragCard.kind].labelAr
                          : DASHBOARD_CARD_META_MAP[activeDragCard.kind].labelEn)}
                    </span>
                  </div>
                  <div className="h-20 rounded-md bg-[var(--cu-bg-column)]/70 flex items-center justify-center text-xs text-[var(--cu-text-muted)]">
                    {isRtl ? 'جارٍ نقل البطاقة...' : 'Moving card...'}
                  </div>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
      </div>

      {/* Add Card Studio (ResponsiveOverlay works cleanly on both desktop & mobile) */}
      <ResponsiveOverlay
        open={addCardOpen}
        onOpenChange={setAddCardOpen}
        dir={dir}
        kind="details"
        title={isRtl ? 'إضافة بطاقة للوحة التحكم' : 'Add Dashboard card'}
        bodyClassName="py-3"
      >
        {addCardBody}
      </ResponsiveOverlay>

      {/* Edit Card Studio */}
      <ResponsiveOverlay
        open={Boolean(editingCard)}
        onOpenChange={(open) => {
          if (!open) setEditingCardId(null);
        }}
        dir={dir}
        kind="details"
        title={isRtl ? 'تعديل البطاقة' : 'Edit card'}
        bodyClassName="py-3"
      >
        {editCardBody}
      </ResponsiveOverlay>

      {/* Customize Sheet / Overlay */}
      <ResponsiveOverlay
        open={customizeOpen}
        onOpenChange={setCustomizeOpen}
        dir={dir}
        kind="details"
        title={isRtl ? 'تخصيص لوحة التحكم' : 'Customize Dashboard'}
        bodyClassName="py-3"
      >
        {customizeBody}
      </ResponsiveOverlay>
    </div>
  );
};
