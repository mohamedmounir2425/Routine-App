import type {
  LifeProject,
  LifeTask,
  WorkCustomFieldDef,
  WorkCustomFieldType,
  WorkFormulaConfig,
  WorkFormulaFormat,
  WorkFormulaOp,
  WorkFormulaOperand,
} from '../../../types';
import { formatMinutesCompact } from '../design/clickupTokens';

export const MAX_CUSTOM_FIELDS_PER_LIST = 8;

export const FORMULA_BUILTIN_ESTIMATE_HOURS = '__estimate_hours__';
export const FORMULA_BUILTIN_TRACKED_HOURS = '__tracked_hours__';
export const FORMULA_CONSTANT_KEY = '__constant__';
export const MAX_FORMULA_DEPTH = 3;

export const FORMULA_BUILTIN_OPERANDS = [
  {
    id: FORMULA_BUILTIN_ESTIMATE_HOURS,
    labelAr: 'الوقت المتوقع (ساعات)',
    labelEn: 'Estimate (hours)',
  },
  {
    id: FORMULA_BUILTIN_TRACKED_HOURS,
    labelAr: 'الوقت المسجّل (ساعات)',
    labelEn: 'Tracked (hours)',
  },
] as const;

export const FORMULA_OP_OPTIONS: Array<{
  op: WorkFormulaOp;
  symbol: string;
  labelAr: string;
  labelEn: string;
}> = [
  { op: 'multiply', symbol: '×', labelAr: 'ضرب', labelEn: 'Multiply' },
  { op: 'divide', symbol: '÷', labelAr: 'قسمة', labelEn: 'Divide' },
  { op: 'add', symbol: '+', labelAr: 'جمع', labelEn: 'Add' },
  { op: 'subtract', symbol: '−', labelAr: 'طرح', labelEn: 'Subtract' },
];

export const FORMULA_FORMAT_OPTIONS: Array<{
  format: WorkFormulaFormat;
  labelAr: string;
  labelEn: string;
}> = [
  { format: 'money', labelAr: 'مبلغ مالي', labelEn: 'Money' },
  { format: 'number', labelAr: 'رقم', labelEn: 'Number' },
  { format: 'percent', labelAr: 'نسبة %', labelEn: 'Percent %' },
];

export type WorkNumericKind = 'money' | 'number' | 'minutes' | 'percent';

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
  {
    type: 'formula',
    labelAr: 'صيغة حسابية (fx)',
    labelEn: 'Formula (fx)',
    hintAr: 'حساب تلقائي مثل: الكمية × السعر أو الإجمالي − المدفوع',
    hintEn: 'Auto-calc e.g. Qty × Price or Total − Paid',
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
  fieldType?: WorkCustomFieldType,
  formulaFormat?: WorkFormulaFormat
): WorkColumnSummaryOp {
  if (fieldType === 'money') return 'sum';
  if (fieldType === 'formula') {
    if (formulaFormat === 'money') return 'sum';
    if (formulaFormat === 'percent') return 'avg';
    return 'none';
  }
  if (colKey === 'estimate' || colKey === 'tracked') return 'none';
  return 'none';
}

export function getCustomFieldNumericKind(
  field: WorkCustomFieldDef
): 'money' | 'number' | 'percent' | null {
  if (field.type === 'money') return 'money';
  if (field.type === 'number') return 'number';
  if (field.type === 'formula') return field.formula?.format ?? 'number';
  return null;
}

export function getCustomFieldCurrency(field: WorkCustomFieldDef): string | undefined {
  if (field.type === 'formula') return field.formula?.currency || field.currency;
  return field.currency;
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

export function formatPercentValue(ratio: number): string {
  if (!Number.isFinite(ratio)) return '0%';
  const pct = ratio * 100;
  const isWhole = Math.abs(pct - Math.round(pct)) < 1e-6;
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: isWhole ? 0 : 1,
  }).format(pct)}%`;
}

export function formatSummaryResult(
  value: number | null,
  op: WorkColumnSummaryOp,
  kind: WorkNumericKind,
  currency = 'ج.م',
  dir: 'ltr' | 'rtl' = 'rtl'
): string {
  if (op === 'none' || value === null) return '';
  if (op === 'count') return formatNumberValue(value);
  if (kind === 'money') return formatMoneyValue(value, currency, dir);
  if (kind === 'minutes') return formatMinutesCompact(Math.round(value));
  if (kind === 'percent') return formatPercentValue(value);
  return formatNumberValue(value);
}

export function evaluateCustomFieldNumericValue(
  field: WorkCustomFieldDef,
  task: Pick<LifeTask, 'customFieldValues' | 'estimatedMinutes' | 'actualMinutes'>,
  allFields: WorkCustomFieldDef[],
  visited: Set<string> = new Set(),
  depth = 0
): number | null {
  if (field.type === 'money' || field.type === 'number') {
    const raw = task.customFieldValues?.[field.id];
    return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
  }
  if (field.type !== 'formula' || !field.formula) return null;
  if (depth > MAX_FORMULA_DEPTH || visited.has(field.id)) return null;

  const nextVisited = new Set(visited);
  nextVisited.add(field.id);

  const resolveOperand = (operand: WorkFormulaOperand): number | null => {
    if (operand.kind === 'constant') {
      return Number.isFinite(operand.value) ? operand.value : null;
    }
    if (operand.fieldId === FORMULA_BUILTIN_ESTIMATE_HOURS) {
      return typeof task.estimatedMinutes === 'number' && Number.isFinite(task.estimatedMinutes)
        ? task.estimatedMinutes / 60
        : null;
    }
    if (operand.fieldId === FORMULA_BUILTIN_TRACKED_HOURS) {
      return typeof task.actualMinutes === 'number' && Number.isFinite(task.actualMinutes)
        ? task.actualMinutes / 60
        : null;
    }
    const refField = allFields.find((f) => f.id === operand.fieldId);
    if (!refField) return null;
    return evaluateCustomFieldNumericValue(refField, task, allFields, nextVisited, depth + 1);
  };

  const leftVal = resolveOperand(field.formula.left);
  const rightVal = resolveOperand(field.formula.right);
  if (leftVal === null || rightVal === null) return null;

  let result: number;
  switch (field.formula.op) {
    case 'multiply':
      result = leftVal * rightVal;
      break;
    case 'add':
      result = leftVal + rightVal;
      break;
    case 'subtract':
      result = leftVal - rightVal;
      break;
    case 'divide':
      if (rightVal === 0) return null;
      result = leftVal / rightVal;
      break;
    default:
      return null;
  }
  return Number.isFinite(result) ? result : null;
}

export function detectFormulaCycle(
  fieldId: string,
  formula: WorkFormulaConfig,
  allFields: WorkCustomFieldDef[]
): boolean {
  const visit = (operand: WorkFormulaOperand, stack: Set<string>, depth: number): boolean => {
    if (operand.kind !== 'field') return false;
    if (
      operand.fieldId === FORMULA_BUILTIN_ESTIMATE_HOURS ||
      operand.fieldId === FORMULA_BUILTIN_TRACKED_HOURS
    ) {
      return false;
    }
    if (operand.fieldId === fieldId || stack.has(operand.fieldId)) return true;
    if (depth >= MAX_FORMULA_DEPTH) return true;
    const target = allFields.find((f) => f.id === operand.fieldId);
    if (!target || target.type !== 'formula' || !target.formula) return false;
    const nextStack = new Set(stack);
    nextStack.add(operand.fieldId);
    return (
      visit(target.formula.left, nextStack, depth + 1) ||
      visit(target.formula.right, nextStack, depth + 1)
    );
  };
  const root = new Set<string>([fieldId]);
  return visit(formula.left, root, 0) || visit(formula.right, root, 0);
}

export function describeFormulaOperand(
  operand: WorkFormulaOperand,
  allFields: WorkCustomFieldDef[],
  dir: 'ltr' | 'rtl' = 'rtl'
): string {
  const isRtl = dir === 'rtl';
  if (operand.kind === 'constant') {
    return formatNumberValue(operand.value);
  }
  const builtin = FORMULA_BUILTIN_OPERANDS.find((b) => b.id === operand.fieldId);
  if (builtin) return isRtl ? builtin.labelAr : builtin.labelEn;
  const field = allFields.find((f) => f.id === operand.fieldId);
  return field?.name || (isRtl ? 'حقل محذوف' : 'Missing field');
}

export function describeFormulaExpression(
  formula: WorkFormulaConfig,
  allFields: WorkCustomFieldDef[],
  dir: 'ltr' | 'rtl' = 'rtl'
): string {
  const opMeta = FORMULA_OP_OPTIONS.find((o) => o.op === formula.op);
  const symbol = opMeta?.symbol ?? '×';
  const left = describeFormulaOperand(formula.left, allFields, dir);
  const right = describeFormulaOperand(formula.right, allFields, dir);
  return `${left} ${symbol} ${right}`;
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

export type WorkCustomFieldPresetId =
  | 'renovation_budget'
  | 'client_billing'
  | 'procurement';

export interface WorkCustomFieldPreset {
  id: WorkCustomFieldPresetId;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  fieldsCount: number;
  buildFields: (currency: string, dir: 'ltr' | 'rtl', idPrefix?: string) => WorkCustomFieldDef[];
}

export const CUSTOM_FIELD_PRESETS: WorkCustomFieldPreset[] = [
  {
    id: 'renovation_budget',
    titleAr: 'تشطيبات وميزانية',
    titleEn: 'Renovation & Budget',
    descAr: 'الكمية × السعر = الإجمالي، المدفوع، المتبقي (fx)، الغرفة، المقاول، التسليم',
    descEn: 'Qty × Price = Total, Paid, Remaining (fx), Room, Contractor, Delivered',
    fieldsCount: 8,
    buildFields: (currency, dir, idPrefix = `cf_reno_${Date.now()}`) => {
      const isRtl = dir === 'rtl';
      const qtyId = `${idPrefix}_qty`;
      const unitId = `${idPrefix}_unit`;
      const totalId = `${idPrefix}_total`;
      const paidId = `${idPrefix}_paid`;
      return [
        { id: qtyId, name: isRtl ? 'الكمية' : 'Qty', type: 'number' },
        { id: unitId, name: isRtl ? 'سعر الوحدة' : 'Unit Price', type: 'money', currency },
        {
          id: totalId,
          name: isRtl ? 'الإجمالي' : 'Total',
          type: 'formula',
          formula: {
            left: { kind: 'field', fieldId: qtyId },
            op: 'multiply',
            right: { kind: 'field', fieldId: unitId },
            format: 'money',
            currency,
          },
        },
        { id: paidId, name: isRtl ? 'المدفوع' : 'Paid', type: 'money', currency },
        {
          id: `${idPrefix}_rem`,
          name: isRtl ? 'المتبقي' : 'Remaining',
          type: 'formula',
          formula: {
            left: { kind: 'field', fieldId: totalId },
            op: 'subtract',
            right: { kind: 'field', fieldId: paidId },
            format: 'money',
            currency,
          },
        },
        {
          id: `${idPrefix}_room`,
          name: isRtl ? 'الغرفة' : 'Room',
          type: 'dropdown',
          options: [
            { id: 'kitchen', label: isRtl ? 'المطبخ' : 'Kitchen', color: '#10b981' },
            { id: 'bath', label: isRtl ? 'الحمام' : 'Bathroom', color: '#0ea5e9' },
            { id: 'living', label: isRtl ? 'الصالة' : 'Living', color: '#6366f1' },
            { id: 'bedroom', label: isRtl ? 'غرفة النوم' : 'Bedroom', color: '#8b5cf6' },
            { id: 'general', label: isRtl ? 'عام' : 'General', color: '#64748b' },
          ],
        },
        { id: `${idPrefix}_phone`, name: isRtl ? 'رقم المقاول' : 'Contractor Phone', type: 'phone_url' },
        { id: `${idPrefix}_done`, name: isRtl ? 'تم التسليم' : 'Delivered', type: 'checkbox' },
      ];
    },
  },
  {
    id: 'client_billing',
    titleAr: 'تسعير ومشاريع عملاء',
    titleEn: 'Client Billing',
    descAr: 'سعر الساعة، تكلفة الوقت (fx)، الميزانية، المدفوع، المتبقي (fx)، التحصيل',
    descEn: 'Hourly Rate, Time Cost (fx), Budget, Paid, Remaining (fx), Settled',
    fieldsCount: 7,
    buildFields: (currency, dir, idPrefix = `cf_bill_${Date.now()}`) => {
      const isRtl = dir === 'rtl';
      const rateId = `${idPrefix}_rate`;
      const budgetId = `${idPrefix}_budget`;
      const paidId = `${idPrefix}_paid`;
      return [
        { id: rateId, name: isRtl ? 'سعر الساعة' : 'Hourly Rate', type: 'money', currency },
        {
          id: `${idPrefix}_tcost`,
          name: isRtl ? 'تكلفة الوقت' : 'Time Cost',
          type: 'formula',
          formula: {
            left: { kind: 'field', fieldId: FORMULA_BUILTIN_TRACKED_HOURS },
            op: 'multiply',
            right: { kind: 'field', fieldId: rateId },
            format: 'money',
            currency,
          },
        },
        { id: budgetId, name: isRtl ? 'المبلغ المتفق عليه' : 'Agreed Budget', type: 'money', currency },
        { id: paidId, name: isRtl ? 'المدفوع' : 'Paid', type: 'money', currency },
        {
          id: `${idPrefix}_rem`,
          name: isRtl ? 'المتبقي' : 'Remaining',
          type: 'formula',
          formula: {
            left: { kind: 'field', fieldId: budgetId },
            op: 'subtract',
            right: { kind: 'field', fieldId: paidId },
            format: 'money',
            currency,
          },
        },
        { id: `${idPrefix}_paid_ok`, name: isRtl ? 'تم التحصيل' : 'Paid in Full', type: 'checkbox' },
        { id: `${idPrefix}_contact`, name: isRtl ? 'بيانات العميل' : 'Client Contact', type: 'phone_url' },
      ];
    },
  },
  {
    id: 'procurement',
    titleAr: 'مشتريات ومورّدين',
    titleEn: 'Procurement',
    descAr: 'الكمية × سعر القطعة = الإجمالي (fx)، مرحلة الشراء، المورّد، الاستلام',
    descEn: 'Qty × Unit Price = Total (fx), Order Stage, Vendor, Received',
    fieldsCount: 6,
    buildFields: (currency, dir, idPrefix = `cf_proc_${Date.now()}`) => {
      const isRtl = dir === 'rtl';
      const qtyId = `${idPrefix}_qty`;
      const unitId = `${idPrefix}_unit`;
      return [
        { id: qtyId, name: isRtl ? 'الكمية' : 'Qty', type: 'number' },
        { id: unitId, name: isRtl ? 'سعر القطعة' : 'Unit Price', type: 'money', currency },
        {
          id: `${idPrefix}_total`,
          name: isRtl ? 'الإجمالي' : 'Total',
          type: 'formula',
          formula: {
            left: { kind: 'field', fieldId: qtyId },
            op: 'multiply',
            right: { kind: 'field', fieldId: unitId },
            format: 'money',
            currency,
          },
        },
        {
          id: `${idPrefix}_stage`,
          name: isRtl ? 'حالة الشراء' : 'Order Stage',
          type: 'dropdown',
          options: [
            { id: 'req', label: isRtl ? 'مطلوب' : 'Requested', color: '#64748b' },
            { id: 'ordered', label: isRtl ? 'تم الطلب' : 'Ordered', color: '#f59e0b' },
            { id: 'paid', label: isRtl ? 'مدفوع' : 'Paid', color: '#6366f1' },
            { id: 'recv', label: isRtl ? 'مستلم' : 'Received', color: '#10b981' },
          ],
        },
        { id: `${idPrefix}_vendor`, name: isRtl ? 'المورّد / الرابط' : 'Vendor / Link', type: 'phone_url' },
        { id: `${idPrefix}_recv`, name: isRtl ? 'تم الاستلام' : 'Received', type: 'checkbox' },
      ];
    },
  },
];

export interface MergePresetResult {
  fields: WorkCustomFieldDef[];
  addedCount: number;
  skippedCount: number;
  capped: boolean;
}

export function mergePresetCustomFields(
  existing: WorkCustomFieldDef[] | undefined,
  presetFields: WorkCustomFieldDef[]
): MergePresetResult {
  const result = Array.isArray(existing) ? existing.map((f) => ({ ...f })) : [];
  const nameToId = new Map<string, string>();
  for (const f of result) {
    nameToId.set(f.name.trim().toLowerCase(), f.id);
  }

  const idRemap = new Map<string, string>();
  let addedCount = 0;
  let skippedCount = 0;
  let capped = false;

  for (const pf of presetFields) {
    const normName = pf.name.trim().toLowerCase();
    const existingId = nameToId.get(normName);
    if (existingId) {
      idRemap.set(pf.id, existingId);
      skippedCount += 1;
      continue;
    }
    if (result.length >= MAX_CUSTOM_FIELDS_PER_LIST) {
      capped = true;
      skippedCount += 1;
      continue;
    }

    const cloned: WorkCustomFieldDef = {
      ...pf,
      ...(pf.options ? { options: pf.options.map((o) => ({ ...o })) } : {}),
      ...(pf.formula
        ? {
            formula: {
              ...pf.formula,
              left:
                pf.formula.left.kind === 'field'
                  ? {
                      kind: 'field',
                      fieldId: idRemap.get(pf.formula.left.fieldId) ?? pf.formula.left.fieldId,
                    }
                  : pf.formula.left,
              right:
                pf.formula.right.kind === 'field'
                  ? {
                      kind: 'field',
                      fieldId: idRemap.get(pf.formula.right.fieldId) ?? pf.formula.right.fieldId,
                    }
                  : pf.formula.right,
            },
          }
        : {}),
    };
    result.push(cloned);
    nameToId.set(normName, cloned.id);
    idRemap.set(pf.id, cloned.id);
    addedCount += 1;
  }

  return { fields: result, addedCount, skippedCount, capped };
}

export interface WorkCustomFieldBadgeItem {
  fieldId: string;
  fieldName: string;
  type: WorkCustomFieldType;
  display: string;
  title: string;
  color?: string;
  href?: string;
  linkKind?: 'url' | 'phone';
  isFormula?: boolean;
  isNumeric?: boolean;
  isChecked?: boolean;
}

export function getPopulatedCustomFieldBadges(
  task: Pick<LifeTask, 'customFieldValues' | 'estimatedMinutes' | 'actualMinutes'>,
  fields: WorkCustomFieldDef[],
  dir: 'ltr' | 'rtl' = 'rtl'
): WorkCustomFieldBadgeItem[] {
  if (!Array.isArray(fields) || fields.length === 0) return [];
  const items: WorkCustomFieldBadgeItem[] = [];

  for (const field of fields) {
    if (field.type === 'money') {
      const raw = task.customFieldValues?.[field.id];
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        const display = formatMoneyValue(raw, field.currency, dir);
        items.push({
          fieldId: field.id,
          fieldName: field.name,
          type: field.type,
          display,
          title: `${field.name}: ${display}`,
          isNumeric: true,
        });
      }
      continue;
    }

    if (field.type === 'number') {
      const raw = task.customFieldValues?.[field.id];
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        const display = formatNumberValue(raw);
        items.push({
          fieldId: field.id,
          fieldName: field.name,
          type: field.type,
          display,
          title: `${field.name}: ${display}`,
          isNumeric: true,
        });
      }
      continue;
    }

    if (field.type === 'formula') {
      const val = evaluateCustomFieldNumericValue(field, task, fields);
      if (val !== null) {
        const fmt = field.formula?.format ?? 'number';
        const display =
          fmt === 'money'
            ? formatMoneyValue(val, field.formula?.currency || field.currency, dir)
            : fmt === 'percent'
            ? formatPercentValue(val)
            : formatNumberValue(val);
        const expr = field.formula ? describeFormulaExpression(field.formula, fields, dir) : '';
        items.push({
          fieldId: field.id,
          fieldName: field.name,
          type: field.type,
          display,
          title: expr ? `${field.name}: ${display} (fx: ${expr})` : `${field.name}: ${display}`,
          isFormula: true,
          isNumeric: true,
        });
      }
      continue;
    }

    if (field.type === 'dropdown') {
      const raw = task.customFieldValues?.[field.id];
      if (typeof raw === 'string' && raw) {
        const opt = field.options?.find((o) => o.id === raw);
        if (opt) {
          items.push({
            fieldId: field.id,
            fieldName: field.name,
            type: field.type,
            display: opt.label,
            title: `${field.name}: ${opt.label}`,
            color: opt.color,
          });
        }
      }
      continue;
    }

    if (field.type === 'checkbox') {
      if (task.customFieldValues?.[field.id] === true) {
        items.push({
          fieldId: field.id,
          fieldName: field.name,
          type: field.type,
          display: field.name,
          title: field.name,
          isChecked: true,
        });
      }
      continue;
    }

    if (field.type === 'phone_url') {
      const raw = task.customFieldValues?.[field.id];
      if (typeof raw === 'string' && raw.trim()) {
        const parsed = parsePhoneOrUrl(raw);
        items.push({
          fieldId: field.id,
          fieldName: field.name,
          type: field.type,
          display: parsed.display,
          title: `${field.name}: ${raw.trim()}`,
          href: parsed.href,
          linkKind: parsed.kind === 'url' ? 'url' : parsed.kind === 'phone' ? 'phone' : undefined,
        });
      }
      continue;
    }

    // text
    const raw = task.customFieldValues?.[field.id];
    if (typeof raw === 'string' && raw.trim()) {
      const text = raw.trim();
      items.push({
        fieldId: field.id,
        fieldName: field.name,
        type: field.type,
        display: text,
        title: `${field.name}: ${text}`,
      });
    }
  }

  return items;
}
