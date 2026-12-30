import { workspaceStorage } from '../../../db/workspaceScope';
import {
  isValidSummaryOp,
  type WorkColumnSummaryOp,
} from './workCustomFields';
import {
  DEFAULT_BOARD_CARD_FIELDS,
  parseStoredWorkScope,
  serializeWorkScope,
  type WorkBoardCardFields,
  type WorkListGroupBy,
  type WorkScope,
  type WorkViewMode,
} from './workWorkspaceEngine';

export type WorkGroupDirection = 'asc' | 'desc';
export type WorkSubtasksMode = 'collapsed' | 'expanded' | 'separate';
export type WorkDueFilter = 'all' | 'overdue' | 'today' | 'upcoming' | 'no_date';

export type WorkColumnId =
  | 'status'
  | 'assignee'
  | 'dueDate'
  | 'startDate'
  | 'deadline'
  | 'priority'
  | 'tags'
  | 'estimate'
  | 'tracked'
  | 'progress'
  | 'subtasksCount'
  | 'dependencies'
  | 'recurring'
  | 'attachmentsCount'
  | 'project';

export interface WorkColumnMeta {
  id: WorkColumnId;
  labelEn: string;
  labelAr: string;
}

export const WORK_COLUMN_CATALOG: WorkColumnMeta[] = [
  { id: 'status', labelEn: 'Status', labelAr: 'الحالة' },
  { id: 'assignee', labelEn: 'Assignee', labelAr: 'المسؤول' },
  { id: 'dueDate', labelEn: 'Due date', labelAr: 'تاريخ الاستحقاق' },
  { id: 'startDate', labelEn: 'Start date', labelAr: 'تاريخ البداية' },
  { id: 'deadline', labelEn: 'Deadline', labelAr: 'الموعد النهائي' },
  { id: 'priority', labelEn: 'Priority', labelAr: 'الأولوية' },
  { id: 'tags', labelEn: 'Tags', labelAr: 'الوسوم' },
  { id: 'estimate', labelEn: 'Estimate', labelAr: 'الوقت المتوقع' },
  { id: 'tracked', labelEn: 'Tracked', labelAr: 'الوقت المسجّل' },
  { id: 'progress', labelEn: 'Progress (Auto)', labelAr: 'التقدّم (تلقائي)' },
  { id: 'subtasksCount', labelEn: 'Subtasks', labelAr: 'المهام الفرعية' },
  { id: 'dependencies', labelEn: 'Dependencies', labelAr: 'الاعتماديات' },
  { id: 'recurring', labelEn: 'Recurring', labelAr: 'التكرار' },
  { id: 'attachmentsCount', labelEn: 'Attachments', labelAr: 'المرفقات' },
  { id: 'project', labelEn: 'Location', labelAr: 'الموقع' },
];

export const WORK_COLUMN_MAP: Record<WorkColumnId, WorkColumnMeta> = WORK_COLUMN_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<WorkColumnId, WorkColumnMeta>
);

const VALID_COLUMN_IDS = new Set<string>(WORK_COLUMN_CATALOG.map((c) => c.id));

const VALID_GROUP_BY = new Set<string>([
  'status',
  'assignee',
  'priority',
  'tags',
  'dueDate',
  'workstream',
  'project',
  'none',
]);

export const DEFAULT_LIST_COLUMNS: WorkColumnId[] = [
  'assignee',
  'dueDate',
  'priority',
  'tracked',
  'project',
];

export const DEFAULT_TABLE_COLUMNS: WorkColumnId[] = [
  'assignee',
  'status',
  'dueDate',
  'priority',
  'progress',
];

export type WorkResizableColumnKey = 'name' | WorkColumnId | `cf:${string}`;
export type WorkSortColumnKey = 'name' | WorkColumnId | `cf:${string}`;

export function isValidResizableColumnKey(key: string): key is WorkResizableColumnKey {
  return key === 'name' || VALID_COLUMN_IDS.has(key) || (key.startsWith('cf:') && key.length > 3);
}

export const WORK_COLUMN_WIDTH_BOUNDS = {
  name: { min: 180, max: 640, defaultPx: 320 },
  default: { min: 72, max: 480 },
} as const;

export function getDefaultColumnWidthPx(key: WorkResizableColumnKey): number {
  switch (key) {
    case 'name':
      return WORK_COLUMN_WIDTH_BOUNDS.name.defaultPx;
    case 'status':
    case 'assignee':
    case 'dueDate':
    case 'startDate':
    case 'deadline':
    case 'project':
      return 128;
    case 'tags':
      return 144;
    case 'progress':
      return 112;
    case 'priority':
    case 'estimate':
    case 'tracked':
      return 96;
    case 'subtasksCount':
    case 'dependencies':
    case 'attachmentsCount':
    case 'recurring':
      return 80;
    default:
      return 96;
  }
}

export function clampWorkColumnWidth(key: WorkResizableColumnKey, width: number): number {
  const bounds =
    key === 'name' ? WORK_COLUMN_WIDTH_BOUNDS.name : WORK_COLUMN_WIDTH_BOUNDS.default;
  const rounded = Math.round(Number.isFinite(width) ? width : getDefaultColumnWidthPx(key));
  return Math.max(bounds.min, Math.min(bounds.max, rounded));
}

export interface WorkViewConfig {
  groupBy: WorkListGroupBy;
  groupDirection: WorkGroupDirection;
  subtasksMode: WorkSubtasksMode;
  visibleColumns: WorkColumnId[];
  columnWidths?: Partial<Record<WorkResizableColumnKey, number>>;
  columnSummaries?: Record<string, WorkColumnSummaryOp>;
  hiddenCustomFieldIds?: string[];
  sortBy?: WorkSortColumnKey | null;
  sortDirection?: 'asc' | 'desc';
  wrapText: boolean;
  showEmptyStatuses: boolean;
  showTaskLocations: boolean;
  defaultToMeMode: boolean;
  autosave: boolean;
}

export const DEFAULT_LIST_VIEW_CONFIG: WorkViewConfig = {
  groupBy: 'status',
  groupDirection: 'asc',
  subtasksMode: 'collapsed',
  visibleColumns: DEFAULT_LIST_COLUMNS,
  wrapText: false,
  showEmptyStatuses: true,
  showTaskLocations: true,
  defaultToMeMode: false,
  autosave: true,
};

export const DEFAULT_TABLE_VIEW_CONFIG: WorkViewConfig = {
  groupBy: 'status',
  groupDirection: 'asc',
  subtasksMode: 'collapsed',
  visibleColumns: DEFAULT_TABLE_COLUMNS,
  wrapText: false,
  showEmptyStatuses: false,
  showTaskLocations: true,
  defaultToMeMode: false,
  autosave: true,
};

export const WORK_VIEW_PREF_KEYS = {
  viewMode: 'work_clickup_view_mode',
  scope: 'work_clickup_scope_v1',
  executionQueue: 'work_show_execution_queue',
  boardFields: 'work_clickup_board_fields_v1',
  dir: 'work_clickup_dir_v1',
  listConfig: 'work_clickup_list_view_cfg_v1',
  tableConfig: 'work_clickup_table_view_cfg_v1',
  pinnedDescriptions: 'work_clickup_pinned_desc_v1',
} as const;

function readWithLegacyFallback(key: string): string | null {
  try {
    const scoped = workspaceStorage.getItem(key);
    if (scoped !== null) return scoped;
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeScoped(key: string, value: string): void {
  try {
    workspaceStorage.setItem(key, value);
  } catch {
    // ignore storage quota errors
  }
}

export function getDefaultWorkViewConfig(view: 'list' | 'table'): WorkViewConfig {
  const base = view === 'table' ? DEFAULT_TABLE_VIEW_CONFIG : DEFAULT_LIST_VIEW_CONFIG;
  return {
    ...base,
    visibleColumns: [...base.visibleColumns],
  };
}

export function loadWorkViewConfig(view: 'list' | 'table'): WorkViewConfig {
  const fallback = getDefaultWorkViewConfig(view);
  const key = view === 'table' ? WORK_VIEW_PREF_KEYS.tableConfig : WORK_VIEW_PREF_KEYS.listConfig;
  const raw = readWithLegacyFallback(key);
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<WorkViewConfig>;
    if (!parsed || typeof parsed !== 'object') return fallback;
    const validCols = Array.isArray(parsed.visibleColumns)
      ? parsed.visibleColumns.filter((id): id is WorkColumnId => typeof id === 'string' && VALID_COLUMN_IDS.has(id))
      : fallback.visibleColumns;
    let columnWidths: Partial<Record<WorkResizableColumnKey, number>> | undefined;
    if (parsed.columnWidths && typeof parsed.columnWidths === 'object' && !Array.isArray(parsed.columnWidths)) {
      const cleaned: Partial<Record<WorkResizableColumnKey, number>> = {};
      for (const [k, v] of Object.entries(parsed.columnWidths)) {
        if (isValidResizableColumnKey(k) && typeof v === 'number' && Number.isFinite(v)) {
          cleaned[k] = clampWorkColumnWidth(k, v);
        }
      }
      if (Object.keys(cleaned).length > 0) columnWidths = cleaned;
    }
    let columnSummaries: Record<string, WorkColumnSummaryOp> | undefined;
    if (parsed.columnSummaries && typeof parsed.columnSummaries === 'object' && !Array.isArray(parsed.columnSummaries)) {
      const cleanedSummaries: Record<string, WorkColumnSummaryOp> = {};
      for (const [k, v] of Object.entries(parsed.columnSummaries)) {
        if (isValidSummaryOp(v)) cleanedSummaries[k] = v;
      }
      if (Object.keys(cleanedSummaries).length > 0) columnSummaries = cleanedSummaries;
    }
    const hiddenCustomFieldIds = Array.isArray(parsed.hiddenCustomFieldIds)
      ? parsed.hiddenCustomFieldIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : undefined;
    const sortBy =
      typeof parsed.sortBy === 'string' && isValidResizableColumnKey(parsed.sortBy)
        ? (parsed.sortBy as WorkSortColumnKey)
        : undefined;
    const sortDirection: 'asc' | 'desc' | undefined =
      parsed.sortDirection === 'desc' ? 'desc' : parsed.sortDirection === 'asc' ? 'asc' : undefined;
    return {
      groupBy:
        typeof parsed.groupBy === 'string' &&
        (VALID_GROUP_BY.has(parsed.groupBy) ||
          (parsed.groupBy.startsWith('cf:') && parsed.groupBy.length > 3))
          ? (parsed.groupBy as WorkListGroupBy)
          : fallback.groupBy,
      groupDirection: parsed.groupDirection === 'desc' ? 'desc' : 'asc',
      subtasksMode:
        parsed.subtasksMode === 'expanded' || parsed.subtasksMode === 'separate'
          ? parsed.subtasksMode
          : 'collapsed',
      visibleColumns: Array.isArray(parsed.visibleColumns) ? validCols : fallback.visibleColumns,
      ...(columnWidths ? { columnWidths } : {}),
      ...(columnSummaries ? { columnSummaries } : {}),
      ...(hiddenCustomFieldIds && hiddenCustomFieldIds.length > 0 ? { hiddenCustomFieldIds } : {}),
      ...(sortBy ? { sortBy } : {}),
      ...(sortDirection ? { sortDirection } : {}),
      wrapText: typeof parsed.wrapText === 'boolean' ? parsed.wrapText : fallback.wrapText,
      showEmptyStatuses:
        typeof parsed.showEmptyStatuses === 'boolean'
          ? parsed.showEmptyStatuses
          : fallback.showEmptyStatuses,
      showTaskLocations:
        typeof parsed.showTaskLocations === 'boolean'
          ? parsed.showTaskLocations
          : fallback.showTaskLocations,
      defaultToMeMode:
        typeof parsed.defaultToMeMode === 'boolean'
          ? parsed.defaultToMeMode
          : fallback.defaultToMeMode,
      autosave: typeof parsed.autosave === 'boolean' ? parsed.autosave : fallback.autosave,
    };
  } catch {
    return fallback;
  }
}

export function saveWorkViewConfig(view: 'list' | 'table', config: WorkViewConfig): void {
  const key = view === 'table' ? WORK_VIEW_PREF_KEYS.tableConfig : WORK_VIEW_PREF_KEYS.listConfig;
  writeScoped(key, JSON.stringify(config));
}

export function resetWorkViewConfig(view: 'list' | 'table'): WorkViewConfig {
  const defaults = getDefaultWorkViewConfig(view);
  saveWorkViewConfig(view, defaults);
  return defaults;
}

export function loadViewMode(): WorkViewMode {
  const saved = readWithLegacyFallback(WORK_VIEW_PREF_KEYS.viewMode);
  if (
    saved === 'list' ||
    saved === 'board' ||
    saved === 'table' ||
    saved === 'calendar' ||
    saved === 'gantt' ||
    saved === 'dashboard'
  ) {
    return saved;
  }
  return 'board';
}

export function saveViewMode(mode: WorkViewMode): void {
  writeScoped(WORK_VIEW_PREF_KEYS.viewMode, mode);
}

export function loadWorkspaceScope(): WorkScope {
  return parseStoredWorkScope(readWithLegacyFallback(WORK_VIEW_PREF_KEYS.scope));
}

export function saveWorkspaceScope(scope: WorkScope): void {
  writeScoped(WORK_VIEW_PREF_KEYS.scope, serializeWorkScope(scope));
}

export function loadWorkspaceDir(): 'ltr' | 'rtl' {
  return readWithLegacyFallback(WORK_VIEW_PREF_KEYS.dir) === 'rtl' ? 'rtl' : 'ltr';
}

export function saveWorkspaceDir(dir: 'ltr' | 'rtl'): void {
  writeScoped(WORK_VIEW_PREF_KEYS.dir, dir);
}

export function loadShowExecutionQueue(): boolean {
  return readWithLegacyFallback(WORK_VIEW_PREF_KEYS.executionQueue) === 'true';
}

export function saveShowExecutionQueue(value: boolean): void {
  writeScoped(WORK_VIEW_PREF_KEYS.executionQueue, String(value));
}

export function loadBoardCardFields(): WorkBoardCardFields {
  const raw = readWithLegacyFallback(WORK_VIEW_PREF_KEYS.boardFields);
  if (!raw) return DEFAULT_BOARD_CARD_FIELDS;
  try {
    const parsed = JSON.parse(raw) as Partial<WorkBoardCardFields>;
    return {
      ...DEFAULT_BOARD_CARD_FIELDS,
      ...parsed,
    };
  } catch {
    return DEFAULT_BOARD_CARD_FIELDS;
  }
}

export function saveBoardCardFields(fields: WorkBoardCardFields): void {
  writeScoped(WORK_VIEW_PREF_KEYS.boardFields, JSON.stringify(fields));
}

export function loadPinnedDescriptionProjectIds(): Set<string> {
  const raw = readWithLegacyFallback(WORK_VIEW_PREF_KEYS.pinnedDescriptions);
  if (!raw) return new Set();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((id): id is string => typeof id === 'string' && id.length > 0));
    }
  } catch {
    // ignore
  }
  return new Set();
}

export function savePinnedDescriptionProjectIds(ids: Set<string>): void {
  writeScoped(WORK_VIEW_PREF_KEYS.pinnedDescriptions, JSON.stringify([...ids]));
}

export type TaskDetailFieldId =
  | 'assignee'
  | 'priority'
  | 'dates'
  | 'deadline'
  | 'recurring'
  | 'tags'
  | 'trackTime'
  | 'location';

export const TASK_DETAIL_FIELD_CATALOG: ReadonlyArray<{
  id: TaskDetailFieldId;
  labelEn: string;
  labelAr: string;
}> = [
  { id: 'assignee', labelEn: 'Assignee', labelAr: 'المسؤول' },
  { id: 'priority', labelEn: 'Priority', labelAr: 'الأولوية' },
  { id: 'dates', labelEn: 'Dates', labelAr: 'التواريخ' },
  { id: 'deadline', labelEn: 'Deadline', labelAr: 'الموعد النهائي' },
  { id: 'recurring', labelEn: 'Recurring', labelAr: 'التكرار' },
  { id: 'tags', labelEn: 'Tags', labelAr: 'الوسوم' },
  { id: 'trackTime', labelEn: 'Track time', labelAr: 'تتبع الوقت' },
  { id: 'location', labelEn: 'Location', labelAr: 'الموقع' },
];

export const DEFAULT_TASK_DETAIL_FIELDS: TaskDetailFieldId[] = [
  'assignee',
  'priority',
  'dates',
  'tags',
  'trackTime',
  'location',
];

const VALID_DETAIL_FIELD_IDS = new Set<string>(TASK_DETAIL_FIELD_CATALOG.map((f) => f.id));
const TASK_DETAIL_FIELDS_KEY = 'work_task_detail_fields_v1';

export function loadTaskDetailVisibleFields(): TaskDetailFieldId[] {
  const raw = readWithLegacyFallback(TASK_DETAIL_FIELDS_KEY);
  if (!raw) return DEFAULT_TASK_DETAIL_FIELDS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const clean = parsed.filter(
        (id): id is TaskDetailFieldId => typeof id === 'string' && VALID_DETAIL_FIELD_IDS.has(id)
      );
      return clean;
    }
  } catch {
    // ignore
  }
  return DEFAULT_TASK_DETAIL_FIELDS;
}

export function saveTaskDetailVisibleFields(fields: TaskDetailFieldId[]): void {
  writeScoped(TASK_DETAIL_FIELDS_KEY, JSON.stringify(fields));
}
