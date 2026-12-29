import { workspaceStorage } from '../../../db/workspaceScope';

export type DashboardTemplateId = 'simple' | 'project_management' | 'blank';

export type DashboardCardKind =
  | 'kpi_unassigned'
  | 'kpi_in_progress'
  | 'kpi_completed'
  | 'kpi_overdue_blocked'
  | 'chart_workload_status'
  | 'list_completed_week'
  | 'chart_tasks_by_assignee'
  | 'chart_open_by_assignee'
  | 'chart_priority_breakdown'
  | 'list_upcoming_due'
  | 'list_recent_activity'
  | 'list_project_progress';

export type DashboardColSpan = 3 | 4 | 6 | 8 | 12;
export type DashboardRowSpan = 1 | 2;

export interface DashboardCardFilter {
  status?: string;
  priority?: 'high' | 'medium' | 'low' | 'all';
  assigneeId?: string;
  projectId?: string;
  dateWindow?: 'all' | '7d' | '30d';
}

export interface DashboardCardConfig {
  id: string;
  kind: DashboardCardKind;
  title?: string;
  colSpan: DashboardColSpan;
  rowSpan: DashboardRowSpan;
  filter?: DashboardCardFilter;
}

export interface WorkDashboardPrefs {
  templateId: DashboardTemplateId;
  autoFit: boolean;
  cards: DashboardCardConfig[];
}

export interface DashboardCardMeta {
  kind: DashboardCardKind;
  labelEn: string;
  labelAr: string;
  descEn: string;
  descAr: string;
  defaultColSpan: DashboardColSpan;
  defaultRowSpan: DashboardRowSpan;
  category: 'kpi' | 'chart' | 'list';
}

export const DASHBOARD_COL_SPANS: DashboardColSpan[] = [3, 4, 6, 8, 12];

export const DASHBOARD_CARD_CATALOG: DashboardCardMeta[] = [
  {
    kind: 'kpi_unassigned',
    labelEn: 'Unassigned Tasks',
    labelAr: 'مهام بدون مسؤول',
    descEn: 'Open tasks without an assignee',
    descAr: 'المهام المفتوحة غير المُسندة',
    defaultColSpan: 3,
    defaultRowSpan: 1,
    category: 'kpi',
  },
  {
    kind: 'kpi_in_progress',
    labelEn: 'In Progress',
    labelAr: 'قيد التنفيذ',
    descEn: 'Active tasks currently underway',
    descAr: 'المهام الجارية حالياً',
    defaultColSpan: 3,
    defaultRowSpan: 1,
    category: 'kpi',
  },
  {
    kind: 'kpi_completed',
    labelEn: 'Completed Tasks',
    labelAr: 'المهام المكتملة',
    descEn: 'Total finished tasks in scope',
    descAr: 'إجمالي المهام المنجزة',
    defaultColSpan: 3,
    defaultRowSpan: 1,
    category: 'kpi',
  },
  {
    kind: 'kpi_overdue_blocked',
    labelEn: 'Overdue & Blocked',
    labelAr: 'متأخرة وموقوفة',
    descEn: 'Past-due or waiting on dependencies',
    descAr: 'مهام متأخرة أو تعتمد على مهام أخرى',
    defaultColSpan: 3,
    defaultRowSpan: 1,
    category: 'kpi',
  },
  {
    kind: 'chart_workload_status',
    labelEn: 'Workload by Status',
    labelAr: 'توزيع المهام حسب الحالة',
    descEn: 'Horizontal bar chart by task status',
    descAr: 'رسم شريطي لتوزيع الحالات',
    defaultColSpan: 6,
    defaultRowSpan: 1,
    category: 'chart',
  },
  {
    kind: 'list_completed_week',
    labelEn: 'Completed This Week',
    labelAr: 'مُنجزة هذا الأسبوع',
    descEn: 'Recently completed tasks in scope',
    descAr: 'أحدث المهام المكتملة خلال 7 أيام',
    defaultColSpan: 6,
    defaultRowSpan: 1,
    category: 'list',
  },
  {
    kind: 'chart_tasks_by_assignee',
    labelEn: 'Total Tasks by Assignee',
    labelAr: 'المهام حسب المسؤول',
    descEn: 'Donut breakdown across assignees',
    descAr: 'رسم دائري لكل مسؤول',
    defaultColSpan: 6,
    defaultRowSpan: 1,
    category: 'chart',
  },
  {
    kind: 'chart_open_by_assignee',
    labelEn: 'Open Tasks by Assignee',
    labelAr: 'المفتوحة حسب المسؤول',
    descEn: 'Bar chart of unfinished workload',
    descAr: 'أعمدة عبء العمل غير المنجز',
    defaultColSpan: 6,
    defaultRowSpan: 1,
    category: 'chart',
  },
  {
    kind: 'chart_priority_breakdown',
    labelEn: 'Priority Breakdown',
    labelAr: 'توزيع الأولويات',
    descEn: 'Open tasks grouped by priority',
    descAr: 'المهام المفتوحة حسب الأولوية',
    defaultColSpan: 6,
    defaultRowSpan: 1,
    category: 'chart',
  },
  {
    kind: 'list_upcoming_due',
    labelEn: 'Due This Week & Overdue',
    labelAr: 'المتأخرة وهذا الأسبوع',
    descEn: 'Overdue and due-soon open tasks',
    descAr: 'المهام المتأخرة والمطلوبة هذا الأسبوع',
    defaultColSpan: 6,
    defaultRowSpan: 1,
    category: 'list',
  },
  {
    kind: 'list_recent_activity',
    labelEn: 'Last Activities',
    labelAr: 'آخر الأنشطة',
    descEn: 'Recent updates, completions & actions',
    descAr: 'آخر التحديثات والإنجازات في المساحة',
    defaultColSpan: 6,
    defaultRowSpan: 1,
    category: 'list',
  },
  {
    kind: 'list_project_progress',
    labelEn: 'Project Progress',
    labelAr: 'تقدم القوائم والمشاريع',
    descEn: 'Completion percentage per List',
    descAr: 'نسبة إنجاز كل قائمة أو مشروع',
    defaultColSpan: 6,
    defaultRowSpan: 1,
    category: 'list',
  },
];

export const DASHBOARD_CARD_META_MAP: Record<DashboardCardKind, DashboardCardMeta> =
  DASHBOARD_CARD_CATALOG.reduce(
    (acc, item) => {
      acc[item.kind] = item;
      return acc;
    },
    {} as Record<DashboardCardKind, DashboardCardMeta>
  );

let cardSeq = 1;
export function createDashboardCard(
  kind: DashboardCardKind,
  overrides?: Partial<Pick<DashboardCardConfig, 'title' | 'colSpan' | 'rowSpan' | 'filter'>>
): DashboardCardConfig {
  const meta = DASHBOARD_CARD_META_MAP[kind];
  cardSeq += 1;
  return {
    id: `dash_${kind}_${Date.now().toString(36)}_${cardSeq}`,
    kind,
    title: overrides?.title?.trim() || undefined,
    colSpan: overrides?.colSpan ?? meta.defaultColSpan,
    rowSpan: overrides?.rowSpan ?? meta.defaultRowSpan,
    filter: overrides?.filter,
  };
}

export function duplicateDashboardCard(card: DashboardCardConfig): DashboardCardConfig {
  cardSeq += 1;
  return {
    ...card,
    id: `dash_${card.kind}_${Date.now().toString(36)}_${cardSeq}`,
    filter: card.filter ? { ...card.filter } : undefined,
  };
}

export function buildDashboardTemplate(templateId: DashboardTemplateId): WorkDashboardPrefs {
  if (templateId === 'blank') {
    return { templateId: 'blank', autoFit: true, cards: [] };
  }
  if (templateId === 'simple') {
    return {
      templateId: 'simple',
      autoFit: true,
      cards: [
        { id: 's_kpi_unassigned', kind: 'kpi_unassigned', colSpan: 4, rowSpan: 1 },
        { id: 's_kpi_progress', kind: 'kpi_in_progress', colSpan: 4, rowSpan: 1 },
        { id: 's_kpi_done', kind: 'kpi_completed', colSpan: 4, rowSpan: 1 },
        { id: 's_workload', kind: 'chart_workload_status', colSpan: 6, rowSpan: 1 },
        { id: 's_completed_week', kind: 'list_completed_week', colSpan: 6, rowSpan: 1 },
      ],
    };
  }
  // ClickUp-style Project Management Dashboard layout (matching attached screenshot)
  return {
    templateId: 'project_management',
    autoFit: true,
    cards: [
      { id: 'pm_kpi_unassigned', kind: 'kpi_unassigned', colSpan: 4, rowSpan: 1 },
      { id: 'pm_kpi_progress', kind: 'kpi_in_progress', colSpan: 4, rowSpan: 1 },
      { id: 'pm_kpi_done', kind: 'kpi_completed', colSpan: 4, rowSpan: 1 },
      { id: 'pm_workload', kind: 'chart_workload_status', colSpan: 12, rowSpan: 1 },
      { id: 'pm_by_assignee', kind: 'chart_tasks_by_assignee', colSpan: 4, rowSpan: 1 },
      { id: 'pm_open_assignee', kind: 'chart_open_by_assignee', colSpan: 4, rowSpan: 1 },
      { id: 'pm_completed_week', kind: 'list_completed_week', colSpan: 4, rowSpan: 1 },
      { id: 'pm_upcoming', kind: 'list_upcoming_due', colSpan: 8, rowSpan: 2 },
      { id: 'pm_activity', kind: 'list_recent_activity', colSpan: 4, rowSpan: 2 },
    ],
  };
}

/**
 * Snap-packs cards into 12-column rows and cleanly stretches any partial row so
 * cards auto-fit available width with zero trailing gaps (e.g., 6->12, 4+4->6+6, 3+3+3->4+4+4).
 */
export function autoFitDashboardCards(cards: DashboardCardConfig[]): DashboardCardConfig[] {
  if (cards.length === 0) return [];
  const rows: DashboardCardConfig[][] = [];
  let currentRow: DashboardCardConfig[] = [];
  let rowSum = 0;

  for (const card of cards) {
    const span = card.colSpan;
    if (currentRow.length > 0 && rowSum + span > 12) {
      rows.push(currentRow);
      currentRow = [];
      rowSum = 0;
    }
    currentRow.push({ ...card });
    rowSum += span;
  }
  if (currentRow.length > 0) rows.push(currentRow);

  const result: DashboardCardConfig[] = [];
  for (const row of rows) {
    const n = row.length;
    const sum = row.reduce((acc, c) => acc + c.colSpan, 0);
    if (sum === 12) {
      result.push(...row);
      continue;
    }
    if (n === 1) {
      result.push({ ...row[0], colSpan: 12 });
    } else if (n === 2) {
      const first = row[0].colSpan;
      const second = row[1].colSpan;
      if (first === second) {
        result.push({ ...row[0], colSpan: 6 }, { ...row[1], colSpan: 6 });
      } else if (first < second) {
        result.push({ ...row[0], colSpan: 4 }, { ...row[1], colSpan: 8 });
      } else {
        result.push({ ...row[0], colSpan: 8 }, { ...row[1], colSpan: 4 });
      }
    } else if (n === 3) {
      result.push(
        { ...row[0], colSpan: 4 },
        { ...row[1], colSpan: 4 },
        { ...row[2], colSpan: 4 }
      );
    } else if (n === 4) {
      result.push(
        { ...row[0], colSpan: 3 },
        { ...row[1], colSpan: 3 },
        { ...row[2], colSpan: 3 },
        { ...row[3], colSpan: 3 }
      );
    } else {
      result.push(...row);
    }
  }
  return result;
}

const STORAGE_PREFIX = 'work_dashboard_prefs_v1:';

function normalizeSpan(value: unknown, fallback: DashboardColSpan): DashboardColSpan {
  if (value === 3 || value === 4 || value === 6 || value === 8 || value === 12) return value;
  return fallback;
}

export function loadWorkDashboardPrefs(scopeKey: string): WorkDashboardPrefs {
  const key = `${STORAGE_PREFIX}${scopeKey}`;
  let raw: Partial<WorkDashboardPrefs> | null = null;
  try {
    const str = workspaceStorage.getItem(key);
    if (str) raw = JSON.parse(str) as Partial<WorkDashboardPrefs>;
  } catch {
    raw = null;
  }
  if (!raw || !Array.isArray(raw.cards)) {
    return buildDashboardTemplate('project_management');
  }
  const templateId: DashboardTemplateId =
    raw.templateId === 'simple' || raw.templateId === 'blank' || raw.templateId === 'project_management'
      ? raw.templateId
      : 'project_management';
  const validCards: DashboardCardConfig[] = [];
  for (const item of raw.cards) {
    if (!item || typeof item.id !== 'string' || typeof item.kind !== 'string') continue;
    const meta = DASHBOARD_CARD_META_MAP[item.kind as DashboardCardKind];
    if (!meta) continue;
    const rawFilter = item.filter;
    const filter: DashboardCardFilter | undefined =
      rawFilter && typeof rawFilter === 'object'
        ? {
            status: typeof rawFilter.status === 'string' ? rawFilter.status : undefined,
            priority:
              rawFilter.priority === 'high' ||
              rawFilter.priority === 'medium' ||
              rawFilter.priority === 'low' ||
              rawFilter.priority === 'all'
                ? rawFilter.priority
                : undefined,
            assigneeId: typeof rawFilter.assigneeId === 'string' ? rawFilter.assigneeId : undefined,
            projectId: typeof rawFilter.projectId === 'string' ? rawFilter.projectId : undefined,
            dateWindow:
              rawFilter.dateWindow === '7d' ||
              rawFilter.dateWindow === '30d' ||
              rawFilter.dateWindow === 'all'
                ? rawFilter.dateWindow
                : undefined,
          }
        : undefined;
    validCards.push({
      id: item.id,
      kind: meta.kind,
      title: typeof item.title === 'string' ? item.title : undefined,
      colSpan: normalizeSpan(item.colSpan, meta.defaultColSpan),
      rowSpan: item.rowSpan === 2 ? 2 : 1,
      filter,
    });
  }
  const autoFit = typeof raw.autoFit === 'boolean' ? raw.autoFit : true;
  return {
    templateId,
    autoFit,
    cards: autoFit ? autoFitDashboardCards(validCards) : validCards,
  };
}

export function saveWorkDashboardPrefs(scopeKey: string, prefs: WorkDashboardPrefs): void {
  try {
    workspaceStorage.setItem(`${STORAGE_PREFIX}${scopeKey}`, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function snapColSpan(rawSpan: number): DashboardColSpan {
  const candidates: DashboardColSpan[] = [3, 4, 6, 8, 12];
  let best: DashboardColSpan = 6;
  let bestDiff = Infinity;
  for (const c of candidates) {
    const diff = Math.abs(c - rawSpan);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = c;
    }
  }
  return best;
}
