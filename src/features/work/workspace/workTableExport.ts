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
import { buildZipBytes } from './workAttachmentDownload';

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

// ============================================================================
// Styled Native OpenXML (.xlsx) Excel Exporter (Zero Dependencies)
// ============================================================================

export interface BuildWorkTableXlsxParams extends BuildWorkTableCsvParams {
  sheetTitle?: string;
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    // Strip XML 1.0 illegal control characters
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

export function colIndexToExcelLetter(index: number): string {
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters || 'A';
}

function sanitizeSheetName(raw: string): string {
  const cleaned = (raw || 'Tasks')
    .replace(/[\\/*?:[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'Tasks').slice(0, 31);
}

interface XlsxColSpec {
  header: string;
  align: 'start' | 'center' | 'end';
  widthChars: number;
  kind: 'text' | 'number' | 'money' | 'percent' | 'minutes';
  summaryOp: WorkColumnSummaryOp;
}

interface XlsxCellValue {
  type: 'text' | 'number';
  value: string | number;
  numStyle?: 'int' | 'dec' | 'percent';
}

const EXCEL_SUMMARY_FN: Record<Exclude<WorkColumnSummaryOp, 'none'>, string> = {
  sum: 'SUM',
  avg: 'AVERAGE',
  min: 'MIN',
  max: 'MAX',
  count: 'COUNT',
};

/**
 * Generates a real styled `.xlsx` OOXML workbook:
 * - Native RTL sheet view when dir === 'rtl'
 * - Merged title banner row (Row 1) + styled dark header row (Row 2)
 * - Frozen panes (top 2 rows) + Excel AutoFilter on Row 2
 * - Zebra-striped data rows with crisp borders and auto-sized column widths
 * - Proper numeric formatting (#,##0 / #,##0.00 / 0.0%)
 * - Live Excel formulas (=SUM, =AVERAGE, =MAX, =MIN, =COUNT) in Summary row
 */
export function buildWorkTableXlsxBytes({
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
  sheetTitle,
}: BuildWorkTableXlsxParams): Uint8Array {
  const isRtl = dir === 'rtl';
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const dateStamp = new Date().toISOString().slice(0, 10);
  const titleText = sheetTitle?.trim() || (isRtl ? 'جدول المهام' : 'Work Tasks');
  const safeSheetName = sanitizeSheetName(titleText);

  const getSummaryOp = (colKey: string, cf?: WorkCustomFieldDef): WorkColumnSummaryOp => {
    const saved = columnSummaries[colKey];
    if (saved) return saved;
    return getDefaultSummaryOpForField(colKey, cf?.type, cf?.formula?.format);
  };

  // Build column metadata
  const colSpecs: XlsxColSpec[] = [
    {
      header: isRtl ? 'الاسم' : 'Name',
      align: 'start',
      widthChars: 30,
      kind: 'text',
      summaryOp: 'none',
    },
  ];

  for (const colId of visibleColumns) {
    const meta = WORK_COLUMN_MAP[colId];
    const header = isRtl ? meta.labelAr : meta.labelEn;
    const isMins = colId === 'estimate' || colId === 'tracked';
    const isCentered =
      colId === 'status' ||
      colId === 'priority' ||
      colId === 'dueDate' ||
      colId === 'startDate' ||
      colId === 'deadline' ||
      colId === 'progress' ||
      colId === 'subtasksCount' ||
      colId === 'attachmentsCount' ||
      colId === 'dependencies';
    colSpecs.push({
      header,
      align: isMins ? 'end' : isCentered ? 'center' : 'start',
      widthChars: Math.max(12, Math.min(40, header.length + 6)),
      kind: isMins ? 'minutes' : colId === 'progress' ? 'percent' : 'text',
      summaryOp: isMins ? getSummaryOp(colId) : 'none',
    });
  }

  for (const cf of customFields) {
    const kind = getCustomFieldNumericKind(cf);
    let header = cf.name;
    if (cf.type === 'money') header = `${cf.name} (${cf.currency || 'ج.م'})`;
    else if (cf.type === 'formula' && cf.formula?.format === 'money') {
      header = `${cf.name} (${cf.formula.currency || cf.currency || 'ج.م'})`;
    } else if (cf.type === 'formula' && cf.formula?.format === 'percent') {
      header = `${cf.name} (%)`;
    }
    colSpecs.push({
      header,
      align: kind ? 'end' : cf.type === 'checkbox' || cf.type === 'dropdown' ? 'center' : 'start',
      widthChars: Math.max(13, Math.min(40, header.length + 6)),
      kind: kind ?? 'text',
      summaryOp: kind ? getSummaryOp(`cf:${cf.id}`, cf) : 'none',
    });
  }

  // Track max text width per column for auto-fit
  const maxWidths = colSpecs.map((s) => Math.max(10, Math.ceil(s.header.length * 1.25) + 4));
  const bumpWidth = (colIdx: number, val: string | number) => {
    const str = String(val);
    const hasArabic = /[\u0600-\u06FF]/.test(str);
    const est = Math.ceil(str.length * (hasArabic ? 1.2 : 1.05)) + 4;
    if (est > maxWidths[colIdx]) maxWidths[colIdx] = Math.min(44, est);
  };

  // Build data row matrix
  const matrix: XlsxCellValue[][] = [];
  for (const task of tasks) {
    const row: XlsxCellValue[] = [{ type: 'text', value: task.title }];
    bumpWidth(0, task.title);

    for (const colId of visibleColumns) {
      let cell: XlsxCellValue = { type: 'text', value: '' };
      switch (colId) {
        case 'status': {
          if (statusList && statusList.length > 0) {
            const key = resolveTaskStatusKey(task, statusList, taskStatusOverrides ?? {});
            const found = statusList.find((s) => s.id === key);
            cell = { type: 'text', value: found?.label || key };
          } else {
            cell = { type: 'text', value: normalizeTaskStatus(task) };
          }
          break;
        }
        case 'assignee': {
          const names = resolveTaskAssignees(task).map(
            (a) => participantNames[a.id] || a.name || a.id
          );
          cell = { type: 'text', value: names.join('، ') };
          break;
        }
        case 'dueDate':
          cell = { type: 'text', value: task.dueDate || '' };
          break;
        case 'startDate':
          cell = { type: 'text', value: task.startDate || '' };
          break;
        case 'deadline':
          cell = { type: 'text', value: task.deadlineAt || '' };
          break;
        case 'priority': {
          const meta = CLICKUP_PRIORITIES.find((p) => p.key === (task.priority || 'medium'));
          cell = {
            type: 'text',
            value: meta ? (isRtl ? meta.labelAr : meta.labelEn) : task.priority || '',
          };
          break;
        }
        case 'tags':
          cell = { type: 'text', value: (task.tags ?? []).join(', ') };
          break;
        case 'estimate':
          if (typeof task.estimatedMinutes === 'number' && Number.isFinite(task.estimatedMinutes)) {
            cell = { type: 'number', value: task.estimatedMinutes, numStyle: 'int' };
          }
          break;
        case 'tracked':
          if (typeof task.actualMinutes === 'number' && Number.isFinite(task.actualMinutes)) {
            cell = { type: 'number', value: task.actualMinutes, numStyle: 'int' };
          }
          break;
        case 'progress':
          cell = {
            type: 'number',
            value: Number((computeTaskAutoProgress(task).percent / 100).toFixed(4)),
            numStyle: 'percent',
          };
          break;
        case 'subtasksCount': {
          const subs = task.subtasks ?? [];
          const done = subs.filter((s) => s.isCompleted).length;
          cell = { type: 'text', value: subs.length > 0 ? `${done}/${subs.length}` : '' };
          break;
        }
        case 'attachmentsCount':
          cell = { type: 'number', value: (task.attachments ?? []).length, numStyle: 'int' };
          break;
        case 'dependencies':
          cell = { type: 'number', value: (task.dependsOnTaskIds ?? []).length, numStyle: 'int' };
          break;
        case 'recurring':
          cell = {
            type: 'text',
            value: task.isRecurring ? task.recurrenceRule || (isRtl ? 'متكررة' : 'Recurring') : '',
          };
          break;
        case 'project':
          cell = {
            type: 'text',
            value: task.projectId ? projectMap.get(task.projectId)?.title || '' : '',
          };
          break;
        default:
          break;
      }
      bumpWidth(row.length, cell.value);
      row.push(cell);
    }

    for (const cf of customFields) {
      let cell: XlsxCellValue = { type: 'text', value: '' };
      if (cf.type === 'money' || cf.type === 'number') {
        const raw = task.customFieldValues?.[cf.id];
        if (typeof raw === 'number' && Number.isFinite(raw)) {
          const isWhole = Math.abs(raw - Math.round(raw)) < 1e-6;
          cell = { type: 'number', value: isWhole ? Math.round(raw) : Number(raw.toFixed(2)), numStyle: isWhole ? 'int' : 'dec' };
        }
      } else if (cf.type === 'formula') {
        const val = evaluateCustomFieldNumericValue(cf, task, customFields);
        if (val !== null) {
          if (cf.formula?.format === 'percent') {
            cell = { type: 'number', value: Number(val.toFixed(4)), numStyle: 'percent' };
          } else {
            const isWhole = Math.abs(val - Math.round(val)) < 1e-6;
            cell = { type: 'number', value: isWhole ? Math.round(val) : Number(val.toFixed(2)), numStyle: isWhole ? 'int' : 'dec' };
          }
        }
      } else if (cf.type === 'checkbox') {
        const checked = task.customFieldValues?.[cf.id] === true;
        cell = { type: 'text', value: checked ? (isRtl ? 'نعم' : 'Yes') : isRtl ? 'لا' : 'No' };
      } else if (cf.type === 'dropdown') {
        const raw = task.customFieldValues?.[cf.id];
        const opt = typeof raw === 'string' ? cf.options?.find((o) => o.id === raw) : undefined;
        cell = { type: 'text', value: opt?.label || '' };
      } else {
        const raw = task.customFieldValues?.[cf.id];
        cell = { type: 'text', value: typeof raw === 'string' ? raw : '' };
      }
      bumpWidth(row.length, cell.value);
      row.push(cell);
    }

    matrix.push(row);
  }

  const colCount = colSpecs.length;
  const lastColLetter = colIndexToExcelLetter(colCount - 1);
  const firstDataRow = 3;
  const lastDataRow = Math.max(firstDataRow, firstDataRow + matrix.length - 1);
  const hasAnySummary =
    includeSummaryRow && matrix.length > 0 && colSpecs.some((c) => c.summaryOp !== 'none');

  // Style indices (matching xl/styles.xml below):
  // 0 = default
  // 1 = Title Banner (Indigo #4F46E5 fill, white bold 13pt, centered)
  // 2 = Table Header (Slate #1E293B fill, white bold 11pt, centered, thin border)
  // 3 = Data even text (white, thin border, start align, wrap)
  // 4 = Data even text center
  // 5 = Data even int (#,##0, right)
  // 6 = Data even dec (#,##0.00, right)
  // 7 = Data even pct (0.0%, right)
  // 8 = Data odd text (#F8FAFC fill, thin border, start align, wrap)
  // 9 = Data odd text center
  // 10 = Data odd int (#,##0, right, #F8FAFC)
  // 11 = Data odd dec (#,##0.00, right, #F8FAFC)
  // 12 = Data odd pct (0.0%, right, #F8FAFC)
  // 13 = Summary label (#EEF2FF fill, bold #1E1B4B, medium indigo top border)
  // 14 = Summary int (#,##0, #EEF2FF, bold #1E1B4B)
  // 15 = Summary dec (#,##0.00, #EEF2FF, bold #1E1B4B)
  // 16 = Summary pct (0.0%, #EEF2FF, bold #1E1B4B)
  const getDataStyleIdx = (cell: XlsxCellValue, spec: XlsxColSpec, isOdd: boolean): number => {
    const base = isOdd ? 8 : 3;
    if (cell.type === 'number') {
      if (cell.numStyle === 'percent') return base + 4;
      if (cell.numStyle === 'dec') return base + 3;
      return base + 2;
    }
    return spec.align === 'center' ? base + 1 : base;
  };

  const colsXml = colSpecs
    .map((_, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.max(12, Math.min(44, maxWidths[i]))}" customWidth="1"/>`)
    .join('');

  const bannerLabel = `${titleText} — ${dateStamp} (${tasks.length} ${isRtl ? 'مهمة' : 'tasks'})`;
  const row1Xml = `<row r="1" ht="30" customHeight="1">${colSpecs
    .map((_, i) => {
      const ref = `${colIndexToExcelLetter(i)}1`;
      if (i === 0) {
        return `<c r="${ref}" s="1" t="inlineStr"><is><t>${escapeXml(bannerLabel)}</t></is></c>`;
      }
      return `<c r="${ref}" s="1"/>`;
    })
    .join('')}</row>`;

  const row2Xml = `<row r="2" ht="26" customHeight="1">${colSpecs
    .map((spec, i) => {
      const ref = `${colIndexToExcelLetter(i)}2`;
      return `<c r="${ref}" s="2" t="inlineStr"><is><t>${escapeXml(spec.header)}</t></is></c>`;
    })
    .join('')}</row>`;

  const dataRowsXml = matrix
    .map((row, rIdx) => {
      const excelRowNum = firstDataRow + rIdx;
      const isOdd = rIdx % 2 === 1;
      const cellsXml = row
        .map((cell, cIdx) => {
          const ref = `${colIndexToExcelLetter(cIdx)}${excelRowNum}`;
          const styleIdx = getDataStyleIdx(cell, colSpecs[cIdx], isOdd);
          if (cell.type === 'number') {
            return `<c r="${ref}" s="${styleIdx}" t="n"><v>${cell.value}</v></c>`;
          }
          if (!cell.value) {
            return `<c r="${ref}" s="${styleIdx}"/>`;
          }
          return `<c r="${ref}" s="${styleIdx}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(cell.value))}</t></is></c>`;
        })
        .join('');
      return `<row r="${excelRowNum}" ht="22" customHeight="1">${cellsXml}</row>`;
    })
    .join('');

  let summaryRowXml = '';
  if (hasAnySummary) {
    const sumRowNum = firstDataRow + matrix.length;
    const sumCells = colSpecs
      .map((spec, cIdx) => {
        const colLetter = colIndexToExcelLetter(cIdx);
        const ref = `${colLetter}${sumRowNum}`;
        if (cIdx === 0) {
          return `<c r="${ref}" s="13" t="inlineStr"><is><t>${escapeXml(isRtl ? 'الملخص (الإجمالي)' : 'Summary')}</t></is></c>`;
        }
        if (spec.summaryOp === 'none') {
          return `<c r="${ref}" s="13"/>`;
        }
        const fn = EXCEL_SUMMARY_FN[spec.summaryOp];
        const range = `${colLetter}${firstDataRow}:${colLetter}${lastDataRow}`;
        const colNums = matrix.map((r) => (r[cIdx]?.type === 'number' ? Number(r[cIdx].value) : null));
        const cachedVal = computeNumericSummary(colNums, spec.summaryOp);
        const styleIdx =
          spec.summaryOp === 'count'
            ? 14
            : spec.kind === 'percent'
            ? 16
            : spec.kind === 'money' || spec.kind === 'minutes'
            ? 14
            : 15;
        return `<c r="${ref}" s="${styleIdx}"><f>${fn}(${range})</f>${cachedVal !== null ? `<v>${Number(cachedVal.toFixed(4))}</v>` : ''}</c>`;
      })
      .join('');
    summaryRowXml = `<row r="${sumRowNum}" ht="26" customHeight="1">${sumCells}</row>`;
  }

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView tabSelected="1"${isRtl ? ' rightToLeft="1"' : ''} workbookViewId="0">
      <pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="21"/>
  <cols>${colsXml}</cols>
  <sheetData>${row1Xml}${row2Xml}${dataRowsXml}${summaryRowXml}</sheetData>
  <autoFilter ref="A2:${lastColLetter}${lastDataRow}"/>
  <mergeCells count="1"><mergeCell ref="A1:${lastColLetter}1"/></mergeCells>
</worksheet>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="3">
    <numFmt numFmtId="164" formatCode="#,##0"/>
    <numFmt numFmtId="165" formatCode="#,##0.00"/>
    <numFmt numFmtId="166" formatCode="0.0%"/>
  </numFmts>
  <fonts count="4">
    <font><sz val="10.5"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10.5"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10.5"/><color rgb="FF1E1B4B"/><name val="Calibri"/></font>
  </fonts>
  <fills count="6">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF4F46E5"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E293B"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEEF2FF"/></patternFill></fill>
  </fills>
  <borders count="4">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FF334155"/></left>
      <right style="thin"><color rgb="FF334155"/></right>
      <top style="thin"><color rgb="FF334155"/></top>
      <bottom style="medium"><color rgb="FF4F46E5"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FFC7D2FE"/></left>
      <right style="thin"><color rgb="FFC7D2FE"/></right>
      <top style="medium"><color rgb="FF4F46E5"/></top>
      <bottom style="double"><color rgb="FF4F46E5"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="17">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="${isRtl ? 2 : 1}"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="${isRtl ? 2 : 1}"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${isRtl ? 'right' : 'left'}" vertical="center" wrapText="1" readingOrder="0"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="0"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${isRtl ? 'right' : 'left'}" vertical="center" wrapText="1" readingOrder="0"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="0"/></xf>
    <xf numFmtId="164" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="5" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${isRtl ? 'right' : 'left'}" vertical="center" readingOrder="${isRtl ? 2 : 1}"/></xf>
    <xf numFmtId="164" fontId="3" fillId="5" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="3" fillId="5" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="3" fillId="5" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${escapeXml(safeSheetName)}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const encoder = new TextEncoder();
  return buildZipBytes(
    [
      { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
      { name: '_rels/.rels', data: encoder.encode(relsXml) },
      { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
      { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRelsXml) },
      { name: 'xl/styles.xml', data: encoder.encode(stylesXml) },
      { name: 'xl/worksheets/sheet1.xml', data: encoder.encode(sheetXml) },
    ],
    new Date(),
    { preservePaths: true }
  );
}

export function downloadWorkTableXlsx(params: BuildWorkTableXlsxParams & { filenameBase?: string }): void {
  const bytes = buildWorkTableXlsxBytes(params);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `${sanitizeCsvFilename(params.filenameBase || params.sheetTitle || 'work-table')}-${dateStamp}.xlsx`;
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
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
