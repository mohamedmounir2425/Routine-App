import type {
  LifeProject,
  WorkCustomFieldDef,
  WorkCustomFieldType,
} from '../../../types';
import { formatMinutesCompact } from '../design/clickupTokens';

export const MAX_CUSTOM_FIELDS_PER_LIST = 8;

export const CUSTOM_FIELD_CURRENCIES = ['ج.م', '$', 'ر.س', 'د.إ', '€'] as const;

export const CUSTOM_FIELD_OPTION_COLORS = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#0ea5e9',
  '#ec4899',
  '#8b5cf6',
  '#64748b',
] as const;

export interface WorkCustomFieldTypeMeta {
  type: WorkCustomFieldType;
  labelAr: string;
  labelEn: string;
  hintAr: string;
  hintEn: string;
}

export const CUSTOM_FIELD_TYPES: WorkCustomFieldTypeMeta[] = [
  {
    type: 'money',
    labelAr: 'مبلغ مالي',
    labelEn: 'Money',
    hintAr: 'أسعار، دفعات، ميزانية مع مجموع تلقائي',
    hintEn: 'Prices, payments, budgets with auto sum',
  },
  {
    type: 'number',
    labelAr: 'رقم / كمية',
    labelEn: 'Number',
    hintAr: 'عدد القطع، الأمتار، أو النقاط',
    hintEn: 'Quantities, units, or points',
  },
  {
    type: 'dropdown',
    labelAr: 'قائمة اختيار',
    labelEn: 'Dropdown',
    hintAr: 'غرفة، مورّد، مرحلة، أو نوع بند ملوّن',
    hintEn: 'Room, vendor, phase, or colored category',
  },
  {
    type: 'checkbox',
    labelAr: 'مربع اختيار',
    labelEn: 'Checkbox',
    hintAr: 'تم الدفع؟ تم الاستلام؟ معتمد؟',
    hintEn: 'Paid? Delivered? Approved?',
  },
  {
    type: 'text',
    labelAr: 'نص قصير',
    labelEn: 'Text',
    hintAr: 'اسم المقاول، كود بند، ملاحظة سريعة',
    hintEn: 'Contractor name, ref code, short note',
  },
  {
    type: 'phone_url',
    labelAr: 'هاتف / رابط',
    labelEn: 'Phone / URL',
    hintAr: 'اتصال، واتساب، أو رابط منتج',
    hintEn: 'Call, WhatsApp, or product link',
  },
];

export type WorkColumnSummaryOp = 'none' | 'sum' | 'avg' | 'min' | 'max' | 'count';

export const SUMMARY_OP_OPTIONS: Array<{
  op: WorkColumnSummaryOp;
  labelAr: string;
  labelEn: string;
  shortAr: string;
  shortEn: string;
}> = [
  { op: 'sum', labelAr: 'المجموع (Sum)', labelEn: 'Sum', shortAr: 'مجموع', shortEn: 'Sum' },
  { op: 'avg', labelAr: 'المتوسط (Avg)', labelEn: 'Average', shortAr: 'متوسط', shortEn: 'Avg' },
  { op: 'max', labelAr: 'الأعلى (Max)', labelEn: 'Max', shortAr: 'أعلى', shortEn: 'Max' },
  { op: 'min', labelAr: 'الأقل (Min)', labelEn: 'Min', shortAr: 'أقل', shortEn: 'Min' },
  { op: 'count', labelAr: 'عدد الممتلئ (Count)', labelEn: 'Count', shortAr: 'عدد', shortEn: 'Count' },
  { op: 'none', labelAr: 'بدون حساب', labelEn: 'None', shortAr: 'حساب', shortEn: 'Calc' },
];

export function isValidSummaryOp(value: unknown): value is WorkColumnSummaryOp {
  return (
    value === 'none' ||
    value === 'sum' ||
    value === 'avg' ||
    value === 'min' ||
    value === 'max' ||
    value === 'count'
  );
}

export function getDefaultSummaryOpForField(
  colKey: string,
  fieldType?: WorkCustomFieldType
): WorkColumnSummaryOp {
  if (fieldType === 'money') return 'sum';
  if (colKey === 'estimate' || colKey === 'tracked') return 'none';
  return 'none';
}

export function computeNumericSummary(
  values: Array<number | null | undefined>,
  op: WorkColumnSummaryOp
): number | null {
  if (op === 'none') return null;
  const nums = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (op === 'count') return nums.length;
  if (nums.length === 0) return null;
  if (op === 'sum') return nums.reduce((acc, n) => acc + n, 0);
  if (op === 'avg') return nums.reduce((acc, n) => acc + n, 0) / nums.length;
  if (op === 'min') return Math.min(...nums);
  if (op === 'max') return Math.max(...nums);
  return null;
}

export interface CellSelectionStats {
  count: number;
  sum: number;
  avg: number;
  min: number;
  max: number;
}

export function computeCellSelectionStats(values: number[]): CellSelectionStats | null {
  const nums = values.filter((v) => Number.isFinite(v));
  if (nums.length === 0) return null;
  const sum = nums.reduce((acc, n) => acc + n, 0);
  return {
    count: nums.length,
    sum,
    avg: sum / nums.length,
    min: Math.min(...nums),
    max: Math.max(...nums),
  };
}

export function formatNumberValue(val: number): string {
  if (!Number.isFinite(val)) return '0';
  const isWhole = Math.abs(val - Math.round(val)) < 1e-6;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: isWhole ? 0 : 2,
  }).format(val);
}

export function formatMoneyValue(
  amount: number,
  currency = 'ج.م',
  dir: 'ltr' | 'rtl' = 'rtl'
): string {
  const formatted = formatNumberValue(amount);
  const curr = currency.trim() || 'ج.م';
  if (curr === '$' || curr === '€') {
    return `${curr}${formatted}`;
  }
  return dir === 'rtl' ? `${formatted} ${curr}` : `${formatted} ${curr}`;
}

export function formatSummaryResult(
  value: number | null,
  op: WorkColumnSummaryOp,
  kind: 'money' | 'number' | 'minutes',
  currency = 'ج.م',
  dir: 'ltr' | 'rtl' = 'rtl'
): string {
  if (op === 'none' || value === null) return '';
  if (op === 'count') return formatNumberValue(value);
  if (kind === 'money') return formatMoneyValue(value, currency, dir);
  if (kind === 'minutes') return formatMinutesCompact(Math.round(value));
  return formatNumberValue(value);
}

export function parsePhoneOrUrl(raw: string): {
  kind: 'url' | 'phone' | 'text';
  href?: string;
  whatsappHref?: string;
  display: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'text', display: '' };

  if (/^https?:\/\//i.test(trimmed)) {
    return {
      kind: 'url',
      href: trimmed,
      display: trimmed.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''),
    };
  }
  if (/^www\./i.test(trimmed) || /^[a-z0-9-]+\.[a-z]{2,}(\/|$)/i.test(trimmed)) {
    return {
      kind: 'url',
      href: `https://${trimmed}`,
      display: trimmed.replace(/^www\./i, '').replace(/\/$/, ''),
    };
  }

  const digits = trimmed.replace(/[^\d+]/g, '');
  const numericOnly = digits.replace(/\+/g, '');
  if (/^[+\d\s\-()]{7,20}$/.test(trimmed) && numericOnly.length >= 7) {
    let waDigits = numericOnly;
    // Egyptian local mobile format: 01xxxxxxxxx -> 201xxxxxxxxx
    if (/^01[0125]\d{8}$/.test(numericOnly)) {
      waDigits = `20${numericOnly.slice(1)}`;
    }
    return {
      kind: 'phone',
      href: `tel:${digits}`,
      whatsappHref: `https://wa.me/${waDigits}`,
      display: trimmed,
    };
  }

  return { kind: 'text', display: trimmed };
}

export type ScopedCustomFieldDef = WorkCustomFieldDef & { projectId: string };

export function collectScopedCustomFields(
  projects: LifeProject[],
  scopeProjectIds?: Set<string>
): ScopedCustomFieldDef[] {
  const out: ScopedCustomFieldDef[] = [];
  const seen = new Set<string>();
  for (const project of projects) {
    if (project.isArchived) continue;
    if (scopeProjectIds && !scopeProjectIds.has(project.id)) continue;
    if (!Array.isArray(project.customFields)) continue;
    for (const field of project.customFields) {
      if (!field?.id || !field.name?.trim() || seen.has(field.id)) continue;
      seen.add(field.id);
      out.push({ ...field, projectId: project.id });
    }
  }
  return out;
}

export function upsertProjectCustomField(
  existing: WorkCustomFieldDef[] | undefined,
  field: WorkCustomFieldDef
): { fields: WorkCustomFieldDef[]; error?: string } {
  const list = Array.isArray(existing) ? [...existing] : [];
  const idx = list.findIndex((item) => item.id === field.id);
  if (idx >= 0) {
    list[idx] = field;
    return { fields: list };
  }
  if (list.length >= MAX_CUSTOM_FIELDS_PER_LIST) {
    return {
      fields: list,
      error: `الحد الأقصى ${MAX_CUSTOM_FIELDS_PER_LIST} حقول مخصصة لكل قائمة.`,
    };
  }
  list.push(field);
  return { fields: list };
}

export function removeProjectCustomField(
  existing: WorkCustomFieldDef[] | undefined,
  fieldId: string
): WorkCustomFieldDef[] {
  if (!Array.isArray(existing)) return [];
  return existing.filter((item) => item.id !== fieldId);
}
