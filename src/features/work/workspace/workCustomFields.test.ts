import type { LifeProject, LifeTask, WorkCustomFieldDef } from '../../../types';
import { projectFromCloud, projectToCloud, taskFromCloud, taskToCloud } from '../../../db/cloudMappers';
import {
  FORMULA_BUILTIN_TRACKED_HOURS,
  MAX_CUSTOM_FIELDS_PER_LIST,
  collectScopedCustomFields,
  computeCellSelectionStats,
  computeNumericSummary,
  describeFormulaExpression,
  detectFormulaCycle,
  evaluateCustomFieldNumericValue,
  formatMoneyValue,
  formatPercentValue,
  getDefaultSummaryOpForField,
  parsePhoneOrUrl,
  removeProjectCustomField,
  upsertProjectCustomField,
} from './workCustomFields';

export function runWorkCustomFieldsTests(): Array<{ name: string; passed: boolean }> {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  // Numeric summaries
  check(
    'workCustomFields: computeNumericSummary calculates sum, avg, min, max, count, none',
    computeNumericSummary([100, 250, null, 50], 'sum') === 400 &&
      computeNumericSummary([100, 200, 300], 'avg') === 200 &&
      computeNumericSummary([100, 20, 300], 'min') === 20 &&
      computeNumericSummary([100, 20, 300], 'max') === 300 &&
      computeNumericSummary([100, null, 300, undefined], 'count') === 2 &&
      computeNumericSummary([100, 200], 'none') === null &&
      computeNumericSummary([null, undefined], 'sum') === null
  );

  // Cell selection stats
  const sel = computeCellSelectionStats([1500, 500, 1000]);
  check(
    'workCustomFields: computeCellSelectionStats returns count, sum, avg, min, max',
    sel !== null && sel.count === 3 && sel.sum === 3000 && sel.avg === 1000 && sel.min === 500 && sel.max === 1500
  );

  // Money formatting
  check(
    'workCustomFields: formatMoneyValue formats EGP and USD cleanly',
    formatMoneyValue(12500, 'ج.م', 'rtl') === '12,500 ج.م' &&
      formatMoneyValue(125.5, '$', 'ltr') === '$125.5'
  );

  // Phone & URL parsing
  const egPhone = parsePhoneOrUrl('01012345678');
  const url = parsePhoneOrUrl('ikea.com/eg');
  check(
    'workCustomFields: parsePhoneOrUrl turns Egyptian phone into tel+WhatsApp and domain into https URL',
    egPhone.kind === 'phone' &&
      egPhone.href === 'tel:01012345678' &&
      egPhone.whatsappHref === 'https://wa.me/201012345678' &&
      url.kind === 'url' &&
      url.href === 'https://ikea.com/eg'
  );

  // Cap of 8 custom fields per list + remove
  let list: WorkCustomFieldDef[] = [];
  for (let i = 0; i < MAX_CUSTOM_FIELDS_PER_LIST; i += 1) {
    const res = upsertProjectCustomField(list, { id: `cf_${i}`, name: `Field ${i}`, type: 'number' });
    list = res.fields;
  }
  const overCap = upsertProjectCustomField(list, { id: 'cf_extra', name: 'Extra', type: 'text' });
  const afterRemove = removeProjectCustomField(list, 'cf_0');
  check(
    'workCustomFields: enforces max 8 fields per list and removes cleanly',
    list.length === 8 &&
      Boolean(overCap.error) &&
      overCap.fields.length === 8 &&
      afterRemove.length === 7 &&
      !afterRemove.some((f) => f.id === 'cf_0')
  );

  // Cloud mapper round-trip (projects.custom_fields & life_tasks.custom_field_values)
  const proj: LifeProject = {
    id: 'p_cf',
    spaceId: 'work',
    title: 'تشطيب الشقة',
    status: 'in_progress',
    steps: [],
    createdAt: '2026-12-30T10:00:00Z',
    customFields: [{ id: 'cf_price', name: 'السعر', type: 'money', currency: 'ج.م' }],
  };
  const mappedProj = projectFromCloud(projectToCloud('u1', proj));
  const task: LifeTask = {
    id: 't_cf',
    spaceId: 'work',
    title: 'سيراميك المطبخ',
    priority: 'high',
    isCompleted: false,
    createdAt: '2026-12-30T10:00:00Z',
    projectId: 'p_cf',
    customFieldValues: { cf_price: 8500 },
  };
  const mappedTask = taskFromCloud(taskToCloud('u1', task));
  const scoped = collectScopedCustomFields([mappedProj], new Set(['p_cf']));
  check(
    'workCustomFields: cloud mappers round-trip customFields and customFieldValues cleanly',
    mappedProj.customFields?.[0]?.name === 'السعر' &&
      mappedProj.customFields?.[0]?.currency === 'ج.م' &&
      mappedTask.customFieldValues?.cf_price === 8500 &&
      scoped.length === 1 &&
      scoped[0].projectId === 'p_cf'
  );

  // Simple Formula evaluation, chaining, built-in hours, divide-by-zero, cycles & round-trip
  const qtyField: WorkCustomFieldDef = { id: 'cf_qty', name: 'الكمية', type: 'number' };
  const unitPriceField: WorkCustomFieldDef = {
    id: 'cf_unit',
    name: 'سعر الوحدة',
    type: 'money',
    currency: 'ج.م',
  };
  const paidField: WorkCustomFieldDef = {
    id: 'cf_paid',
    name: 'المدفوع',
    type: 'money',
    currency: 'ج.م',
  };
  const totalField: WorkCustomFieldDef = {
    id: 'cf_total',
    name: 'الإجمالي',
    type: 'formula',
    formula: {
      left: { kind: 'field', fieldId: 'cf_qty' },
      op: 'multiply',
      right: { kind: 'field', fieldId: 'cf_unit' },
      format: 'money',
      currency: 'ج.م',
    },
  };
  const remainingField: WorkCustomFieldDef = {
    id: 'cf_remaining',
    name: 'المتبقي',
    type: 'formula',
    formula: {
      left: { kind: 'field', fieldId: 'cf_total' },
      op: 'subtract',
      right: { kind: 'field', fieldId: 'cf_paid' },
      format: 'money',
      currency: 'ج.م',
    },
  };
  const paidPctField: WorkCustomFieldDef = {
    id: 'cf_paid_pct',
    name: 'نسبة الدفع',
    type: 'formula',
    formula: {
      left: { kind: 'field', fieldId: 'cf_paid' },
      op: 'divide',
      right: { kind: 'field', fieldId: 'cf_total' },
      format: 'percent',
    },
  };
  const vatField: WorkCustomFieldDef = {
    id: 'cf_vat',
    name: 'شامل الضريبة',
    type: 'formula',
    formula: {
      left: { kind: 'field', fieldId: 'cf_total' },
      op: 'multiply',
      right: { kind: 'constant', value: 1.14 },
      format: 'money',
      currency: 'ج.م',
    },
  };
  const laborField: WorkCustomFieldDef = {
    id: 'cf_labor',
    name: 'تكلفة الوقت',
    type: 'formula',
    formula: {
      left: { kind: 'field', fieldId: FORMULA_BUILTIN_TRACKED_HOURS },
      op: 'multiply',
      right: { kind: 'constant', value: 200 },
      format: 'money',
      currency: 'ج.م',
    },
  };
  const allFormulaFields = [
    qtyField,
    unitPriceField,
    paidField,
    totalField,
    remainingField,
    paidPctField,
    vatField,
    laborField,
  ];
  const formulaTask: Pick<LifeTask, 'customFieldValues' | 'estimatedMinutes' | 'actualMinutes'> = {
    customFieldValues: { cf_qty: 10, cf_unit: 1000, cf_paid: 6500 },
    estimatedMinutes: 120,
    actualMinutes: 90,
  };
  const zeroTask: Pick<LifeTask, 'customFieldValues' | 'estimatedMinutes' | 'actualMinutes'> = {
    customFieldValues: { cf_qty: 0, cf_unit: 1000, cf_paid: 500 },
  };

  check(
    'workCustomFields: evaluates multiply, chained subtract, percent divide, constant, built-in hours, and divide-by-zero',
    evaluateCustomFieldNumericValue(totalField, formulaTask, allFormulaFields) === 10000 &&
      evaluateCustomFieldNumericValue(remainingField, formulaTask, allFormulaFields) === 3500 &&
      evaluateCustomFieldNumericValue(paidPctField, formulaTask, allFormulaFields) === 0.65 &&
      formatPercentValue(0.65) === '65%' &&
      formatPercentValue(1 / 3) === '33.3%' &&
      Math.abs((evaluateCustomFieldNumericValue(vatField, formulaTask, allFormulaFields) ?? 0) - 11400) < 0.001 &&
      evaluateCustomFieldNumericValue(laborField, formulaTask, allFormulaFields) === 300 &&
      evaluateCustomFieldNumericValue(paidPctField, zeroTask, allFormulaFields) === null &&
      describeFormulaExpression(totalField.formula!, allFormulaFields, 'rtl') === 'الكمية × سعر الوحدة'
  );

  // Cycle detection & summary defaults
  const cycA: WorkCustomFieldDef = {
    id: 'cf_a',
    name: 'A',
    type: 'formula',
    formula: {
      left: { kind: 'field', fieldId: 'cf_b' },
      op: 'add',
      right: { kind: 'constant', value: 1 },
      format: 'number',
    },
  };
  const cycB: WorkCustomFieldDef = {
    id: 'cf_b',
    name: 'B',
    type: 'formula',
    formula: {
      left: { kind: 'field', fieldId: 'cf_a' },
      op: 'add',
      right: { kind: 'constant', value: 1 },
      format: 'number',
    },
  };
  check(
    'workCustomFields: detects circular formulas and sets correct default summary ops',
    detectFormulaCycle('cf_a', cycA.formula!, [cycA, cycB]) === true &&
      evaluateCustomFieldNumericValue(cycA, formulaTask, [cycA, cycB]) === null &&
      getDefaultSummaryOpForField('cf:cf_total', 'formula', 'money') === 'sum' &&
      getDefaultSummaryOpForField('cf:cf_paid_pct', 'formula', 'percent') === 'avg' &&
      getDefaultSummaryOpForField('cf:cf_num', 'formula', 'number') === 'none'
  );

  // Formula field cloud round-trip via projects.custom_fields JSONB
  const projWithFormula: LifeProject = {
    ...proj,
    customFields: [qtyField, unitPriceField, totalField],
  };
  const mappedFormulaProj = projectFromCloud(projectToCloud('u1', projWithFormula));
  const roundTrippedTotal = mappedFormulaProj.customFields?.find((f) => f.id === 'cf_total');
  check(
    'workCustomFields: cloud mappers round-trip formula config cleanly',
    roundTrippedTotal?.type === 'formula' &&
      roundTrippedTotal?.formula?.op === 'multiply' &&
      roundTrippedTotal?.formula?.format === 'money' &&
      roundTrippedTotal?.formula?.currency === 'ج.م'
  );

  return results;
}
