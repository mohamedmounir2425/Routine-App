import type { LifeProject, LifeTask, WorkCustomFieldDef } from '../../../types';
import { CLICKUP_PRIORITIES } from '../design/clickupTokens';
import { normalizeTaskStatus } from '../focus/focusEngine';
import { resolveTaskAssignees } from './workAssignees';
import {
  SUMMARY_OP_OPTIONS,
  computeNumericSummary,
  evaluateCustomFieldNumericValue,
  formatPercentValue,
  formatSummaryResult,
  getCustomFieldCurrency,
  getCustomFieldNumericKind,
  getDefaultSummaryOpForField,
  type WorkColumnSummaryOp,
} from './workCustomFields';
import { resolveTaskStatusKey, type WorkCustomStatus } from './workStatusConfig';
import { WORK_COLUMN_MAP, type WorkColumnId } from './workViewPrefs';
import { computeTaskAutoProgress } from './workWorkspaceEngine';

export function escapeCsvCell(
  value: string | number | null | undefined,
  options?: { isNumeric?: boolean }
): string {
  if (value === null || value === undefined) return '';
  if (options?.isNumeric && typeof value === 'number' && Number.isFinite(value)) {
    const rounded = Math.abs(value - Math.round(value)) < 1e-6 ? Math.round(value) : Number(value.toFixed(2));
    return String(rounded);
  }
  let str = String(value);
  if (!options?.isNumeric && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface BuildWorkTableCsvParams {
  tasks: LifeTask[];
  visibleColumns: WorkColumnId[];
  customFields: WorkCustomFieldDef[];
  dir?: 'ltr' | 'rtl';
  projects?: LifeProject[];
  statusList?: WorkCustomStatus[];
  taskStatusOverrides?: Record<string, string>;
  participantNames?: Record<string, string>;
  columnSummaries?: Record<string, WorkColumnSummaryOp>;
  includeSummaryRow?: boolean;
}

export function buildWorkTableCsv({
  tasks,
  visibleColumns,
  customFields,
  dir = 'rtl',
  projects = [],
  statusList,
  taskStatusOverrides,
  participantNames = {},
  columnSummaries = {},
  includeSummaryRow = true,
}: BuildWorkTableCsvParams): string {
  const isRtl = dir === 'rtl';
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const headers: string[] = [isRtl ? 'الاسم' : 'Name'];
  for (const colId of visibleColumns) {
    const meta = WORK_COLUMN_MAP[colId];
    headers.push(isRtl ? meta.labelAr : meta.labelEn);
  }
  for (const cf of customFields) {
    if (cf.type === 'money') {
      headers.push(`${cf.name} (${cf.currency || 'ج.م'})`);
    } else if (cf.type === 'formula' && cf.formula?.format === 'money') {
      headers.push(`${cf.name} (${cf.formula.currency || cf.currency || 'ج.م'})`);
    } else if (cf.type === 'formula' && cf.formula?.format === 'percent') {
      headers.push(`${cf.name} (%)`);
    } else {
      headers.push(cf.name);
    }
  }

  const rows: string[] = [headers.map((h) => escapeCsvCell(h)).join(',')];

  const getSummaryOp = (
    colKey: string,
    cf?: WorkCustomFieldDef
  ): WorkColumnSummaryOp => {
    const saved = columnSummaries[colKey];
    if (saved) return saved;
    return getDefaultSummaryOpForField(colKey, cf?.type, cf?.formula?.format);
  };

  for (const task of tasks) {
    const cells: string[] = [escapeCsvCell(task.title)];

    for (const colId of visibleColumns) {
      switch (colId) {
        case 'status': {
          if (statusList && statusList.length > 0) {
            const key = resolveTaskStatusKey(task, statusList, taskStatusOverrides ?? {});
            const found = statusList.find((s) => s.id === key);
            cells.push(escapeCsvCell(found?.label || key));
          } else {
            cells.push(escapeCsvCell(normalizeTaskStatus(task)));
          }
          break;
        }
        case 'assignee': {
          const names = resolveTaskAssignees(task).map(
            (a) => participantNames[a.id] || a.name || a.id
          );
          cells.push(escapeCsvCell(names.join(', ')));
          break;
        }
        case 'dueDate':
          cells.push(escapeCsvCell(task.dueDate || ''));
          break;
        case 'startDate':
          cells.push(escapeCsvCell(task.startDate || ''));
          break;
        case 'deadline':
          cells.push(escapeCsvCell(task.deadlineAt || ''));
          break;
        case 'priority': {
          const meta = CLICKUP_PRIORITIES.find((p) => p.key === (task.priority || 'medium'));
          cells.push(escapeCsvCell(meta ? (isRtl ? meta.labelAr : meta.labelEn) : task.priority));
          break;
        }
        case 'tags':
          cells.push(escapeCsvCell((task.tags ?? []).join(', ')));
          break;
        case 'estimate':
          cells.push(
            escapeCsvCell(
              typeof task.estimatedMinutes === 'number' ? task.estimatedMinutes : '',
              { isNumeric: typeof task.estimatedMinutes === 'number' }
            )
          );
          break;
        case 'tracked':
          cells.push(
            escapeCsvCell(
              typeof task.actualMinutes === 'number' ? task.actualMinutes : '',
              { isNumeric: typeof task.actualMinutes === 'number' }
            )
          );
          break;
        case 'progress':
          cells.push(escapeCsvCell(`${computeTaskAutoProgress(task).percent}%`));
          break;
        case 'subtasksCount': {
          const subs = task.subtasks ?? [];
          const done = subs.filter((s) => s.isCompleted).length;
          cells.push(escapeCsvCell(subs.length > 0 ? `${done}/${subs.length}` : ''));
          break;
        }
        case 'attachmentsCount': {
          const count = (task.attachments ?? []).length;
          cells.push(escapeCsvCell(count, { isNumeric: true }));
          break;
        }
        case 'dependencies': {
          const count = (task.dependsOnTaskIds ?? []).length;
          cells.push(escapeCsvCell(count, { isNumeric: true }));
          break;
        }
        case 'recurring':
          cells.push(escapeCsvCell(task.isRecurring ? task.recurrenceRule || 'recurring' : ''));
          break;
        case 'project':
          cells.push(
            escapeCsvCell(task.projectId ? projectMap.get(task.projectId)?.title || '' : '')
          );
          break;
        default:
          cells.push('');
      }
    }

    for (const cf of customFields) {
      if (cf.type === 'money' || cf.type === 'number') {
        const raw = task.customFieldValues?.[cf.id];
        cells.push(
          typeof raw === 'number' && Number.isFinite(raw)
            ? escapeCsvCell(raw, { isNumeric: true })
            : ''
        );
      } else if (cf.type === 'formula') {
        const val = evaluateCustomFieldNumericValue(cf, task, customFields);
        if (val === null) {
          cells.push('');
        } else if (cf.formula?.format === 'percent') {
          cells.push(escapeCsvCell(formatPercentValue(val)));
        } else {
          cells.push(escapeCsvCell(val, { isNumeric: true }));
        }
      } else if (cf.type === 'checkbox') {
        const checked = task.customFieldValues?.[cf.id] === true;
        cells.push(escapeCsvCell(checked ? (isRtl ? 'نعم' : 'Yes') : isRtl ? 'لا' : 'No'));
      } else if (cf.type === 'dropdown') {
        const raw = task.customFieldValues?.[cf.id];
        const opt = typeof raw === 'string' ? cf.options?.find((o) => o.id === raw) : undefined;
        cells.push(escapeCsvCell(opt?.label || ''));
      } else {
        const raw = task.customFieldValues?.[cf.id];
        cells.push(escapeCsvCell(typeof raw === 'string' ? raw : ''));
      }
    }

    rows.push(cells.join(','));
  }

  if (includeSummaryRow && tasks.length > 0) {
    let hasAnySummary = false;
    const summaryCells: string[] = [escapeCsvCell(isRtl ? 'الملخص' : 'Summary')];

    for (const colId of visibleColumns) {
      if (colId === 'estimate' || colId === 'tracked') {
        const op = getSummaryOp(colId);
        if (op !== 'none') {
          hasAnySummary = true;
          const nums = tasks.map((t) =>
            colId === 'estimate'
              ? typeof t.estimatedMinutes === 'number'
                ? t.estimatedMinutes
                : null
              : typeof t.actualMinutes === 'number'
              ? t.actualMinutes
              : null
          );
          const val = computeNumericSummary(nums, op);
          const opMeta = SUMMARY_OP_OPTIONS.find((o) => o.op === op);
          const label = opMeta ? (isRtl ? opMeta.shortAr : opMeta.shortEn) : '';
          summaryCells.push(
            escapeCsvCell(
              val !== null
                ? `${label}: ${formatSummaryResult(val, op, 'minutes', undefined, dir)}`
                : ''
            )
          );
          continue;
        }
      }
      summaryCells.push('');
    }

    for (const cf of customFields) {
      const kind = getCustomFieldNumericKind(cf);
      if (kind) {
        const op = getSummaryOp(`cf:${cf.id}`, cf);
        if (op !== 'none') {
          hasAnySummary = true;
          const nums = tasks.map((t) => evaluateCustomFieldNumericValue(cf, t, customFields));
          const val = computeNumericSummary(nums, op);
          const opMeta = SUMMARY_OP_OPTIONS.find((o) => o.op === op);
          const label = opMeta ? (isRtl ? opMeta.shortAr : opMeta.shortEn) : '';
          summaryCells.push(
            escapeCsvCell(
              val !== null
                ? `${label}: ${formatSummaryResult(val, op, kind, getCustomFieldCurrency(cf), dir)}`
                : ''
            )
          );
          continue;
        }
      }
      summaryCells.push('');
    }

    if (hasAnySummary) {
      rows.push(summaryCells.join(','));
    }
  }

  return `\uFEFF${rows.join('\r\n')}`;
}

export function sanitizeCsvFilename(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 60);
  return cleaned || 'work-table';
}

export function downloadWorkTableCsv(csvContent: string, filenameBase: string): void {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `${sanitizeCsvFilename(filenameBase)}-${dateStamp}.csv`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
