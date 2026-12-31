import type { LifeProject, LifeTask, WorkCustomFieldDef } from '../../../types';
import { projectFromCloud, projectToCloud, taskFromCloud, taskToCloud } from '../../../db/cloudMappers';
import {
  CUSTOM_FIELD_PRESETS,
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
  getPopulatedCustomFieldBadges,
  mergePresetCustomFields,
  parsePhoneOrUrl,
  removeProjectCustomField,
  upsertProjectCustomField,
} from './workCustomFields';
import {
  buildWorkTableCsv,
  buildWorkTableXlsxBytes,
  colIndexToExcelLetter,
  escapeCsvCell,
  sanitizeCsvFilename,
} from './workTableExport';
import {
  buildFillPatches,
  isFillableColumn,
  shiftIsoDateByDays,
} from './workTableFillHandle';
import {
  filterWorkTasks,
  groupTasks,
  sortTasksByColumn,
} from './workWorkspaceEngine';
import {
  deriveQuickTaskFields,
  isStagedImageFile,
  splitMultiLinePaste,
} from './workQuickCapture';
import { resolveSpaceTreeShareTargets } from '../sharing/workSharingService';
import type { WorkFolder, Workstream } from '../../../types';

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

  // Fill Handle: date copy & series rollover, money/number preserving siblings, formula rejection
  const srcFill: LifeTask = {
    id: 'ft_0',
    spaceId: 'work',
    title: 'Source',
    priority: 'high',
    isCompleted: false,
    createdAt: '2026-12-30T10:00:00Z',
    dueDate: '2026-12-30',
    customFieldValues: { cf_unit: 500, cf_qty: 2 },
  };
  const tgtFill1: LifeTask = {
    id: 'ft_1',
    spaceId: 'work',
    title: 'T1',
    priority: 'low',
    isCompleted: false,
    createdAt: '2026-12-30T10:00:00Z',
    customFieldValues: { cf_qty: 9 },
  };
  const tgtFill2: LifeTask = {
    id: 'ft_2',
    spaceId: 'work',
    title: 'T2',
    priority: 'low',
    isCompleted: false,
    createdAt: '2026-12-30T10:00:00Z',
  };
  const dateCopy = buildFillPatches(srcFill, [tgtFill1, tgtFill2], 'dueDate', {
    customFields: allFormulaFields,
    stepDirection: 1,
    autoIncrement: false,
  });
  const dateSeries = buildFillPatches(srcFill, [tgtFill1, tgtFill2], 'dueDate', {
    customFields: allFormulaFields,
    stepDirection: 1,
    autoIncrement: true,
  });
  const moneyCopy = buildFillPatches(srcFill, [tgtFill1, tgtFill2], 'cf:cf_unit', {
    customFields: allFormulaFields,
    stepDirection: 1,
    autoIncrement: false,
  });
  const moneySeries = buildFillPatches(srcFill, [tgtFill1, tgtFill2], 'cf:cf_unit', {
    customFields: allFormulaFields,
    stepDirection: 1,
    autoIncrement: true,
  });
  check(
    'workTableFillHandle: copies/increments dates & custom fields without wiping siblings and blocks formula fill',
    isFillableColumn('dueDate', allFormulaFields) === true &&
      isFillableColumn('cf:cf_unit', allFormulaFields) === true &&
      isFillableColumn('cf:cf_total', allFormulaFields) === false &&
      shiftIsoDateByDays('2026-12-30', 2) === '2027-01-01' &&
      dateCopy[0]?.patch.dueDate === '2026-12-30' &&
      dateCopy[1]?.patch.dueDate === '2026-12-30' &&
      dateSeries[0]?.patch.dueDate === '2026-12-31' &&
      dateSeries[1]?.patch.dueDate === '2027-01-01' &&
      moneyCopy[0]?.patch.customFieldValues?.cf_unit === 500 &&
      moneyCopy[0]?.patch.customFieldValues?.cf_qty === 9 &&
      moneySeries[1]?.patch.customFieldValues?.cf_unit === 502
  );

  // Sort, Filter & Group by Custom Fields
  const roomField: WorkCustomFieldDef = {
    id: 'cf_room',
    name: 'الغرفة',
    type: 'dropdown',
    options: [
      { id: 'kitchen', label: 'المطبخ', color: '#10b981' },
      { id: 'bath', label: 'الحمام', color: '#3b82f6' },
    ],
  };
  const paidFlagField: WorkCustomFieldDef = {
    id: 'cf_is_paid',
    name: 'تم الدفع',
    type: 'checkbox',
  };
  const cfgFields = [qtyField, unitPriceField, totalField, roomField, paidFlagField];
  const sTaskA: LifeTask = {
    id: 'st_a',
    spaceId: 'work',
    title: 'A',
    priority: 'medium',
    isCompleted: false,
    createdAt: '2026-12-30T10:00:00Z',
    projectId: 'p_cf',
    dueDate: '2026-12-31',
    customFieldValues: { cf_qty: 2, cf_unit: 1000, cf_room: 'kitchen', cf_is_paid: true },
  };
  const sTaskB: LifeTask = {
    id: 'st_b',
    spaceId: 'work',
    title: 'B',
    priority: 'medium',
    isCompleted: false,
    createdAt: '2026-12-30T10:00:00Z',
    projectId: 'p_cf',
    dueDate: '2026-12-20',
    customFieldValues: { cf_qty: 5, cf_unit: 1000, cf_room: 'bath', cf_is_paid: false },
  };
  const sTaskC: LifeTask = {
    id: 'st_c',
    spaceId: 'work',
    title: 'C',
    priority: 'medium',
    isCompleted: false,
    createdAt: '2026-12-30T10:00:00Z',
    projectId: 'p_cf',
  };

  const sortedDesc = sortTasksByColumn([sTaskA, sTaskC, sTaskB], 'cf:cf_total', 'desc', cfgFields);
  const sortedAsc = sortTasksByColumn([sTaskA, sTaskC, sTaskB], 'cf:cf_total', 'asc', cfgFields);
  const filteredGt = filterWorkTasks(
    [sTaskA, sTaskB, sTaskC],
    [proj],
    { type: 'all' },
    {
      searchQuery: '',
      priority: 'all',
      showCompleted: true,
      rules: [{ id: 'r1', field: 'cf:cf_total', operator: 'gt', values: ['3000'] }],
    },
    { customFields: cfgFields }
  );
  const filteredRoom = filterWorkTasks(
    [sTaskA, sTaskB, sTaskC],
    [proj],
    { type: 'all' },
    {
      searchQuery: '',
      priority: 'all',
      showCompleted: true,
      rules: [{ id: 'r2', field: 'cf:cf_room', operator: 'is', values: ['kitchen'] }],
    },
    { customFields: cfgFields }
  );
  const filteredPaid = filterWorkTasks(
    [sTaskA, sTaskB, sTaskC],
    [proj],
    { type: 'all' },
    {
      searchQuery: '',
      priority: 'all',
      showCompleted: true,
      rules: [{ id: 'r3', field: 'cf:cf_is_paid', operator: 'is', values: ['true'] }],
    },
    { customFields: cfgFields }
  );
  const roomGroups = groupTasks([sTaskA, sTaskB, sTaskC], [proj], [], 'cf:cf_room', {
    includeEmptyGroups: false,
    customFields: cfgFields,
    dir: 'rtl',
  });
  const paidGroups = groupTasks([sTaskA, sTaskB, sTaskC], [proj], [], 'cf:cf_is_paid', {
    includeEmptyGroups: false,
    customFields: cfgFields,
    dir: 'rtl',
  });

  check(
    'workCustomFields: sort, filter (gt/dropdown/checkbox), and group by custom fields work accurately with nulls last',
    sortedDesc.map((t) => t.id).join(',') === 'st_b,st_a,st_c' &&
      sortedAsc.map((t) => t.id).join(',') === 'st_a,st_b,st_c' &&
      filteredGt.map((t) => t.id).join(',') === 'st_b' &&
      filteredRoom.map((t) => t.id).join(',') === 'st_a' &&
      filteredPaid.map((t) => t.id).join(',') === 'st_a' &&
      roomGroups.map((g) => `${g.key}:${g.tasks.length}`).join(',') === 'kitchen:1,bath:1,__unset__:1' &&
      paidGroups.map((g) => `${g.key}:${g.tasks.length}`).join(',') === 'true:1,false:2'
  );

  // 1-Click Custom Field Presets & duplicate-safe formula rewiring
  const renoPreset = CUSTOM_FIELD_PRESETS.find((p) => p.id === 'renovation_budget')!;
  const builtReno = renoPreset.buildFields('ج.م', 'rtl', 'tp');
  const mergedFull = mergePresetCustomFields([], builtReno);
  const renoTotal = mergedFull.fields.find((f) => f.name === 'الإجمالي')!;
  const renoRem = mergedFull.fields.find((f) => f.name === 'المتبقي')!;
  const renoTask: Pick<LifeTask, 'customFieldValues' | 'estimatedMinutes' | 'actualMinutes'> = {
    customFieldValues: { tp_qty: 5, tp_unit: 400, tp_paid: 750 },
  };
  const existingQty: WorkCustomFieldDef = { id: 'existing_qty_1', name: 'الكمية', type: 'number' };
  const mergedWithExisting = mergePresetCustomFields([existingQty], builtReno);
  const rewiredTotal = mergedWithExisting.fields.find((f) => f.name === 'الإجمالي')!;
  const mergedCapped = mergePresetCustomFields(
    [{ id: 'extra_1', name: 'ملاحظة خاصة', type: 'text' }],
    builtReno
  );
  check(
    'workCustomFields: renovation preset chains formulas, skips duplicates with ID rewiring, and respects 8-field cap',
    mergedFull.addedCount === 8 &&
      mergedFull.capped === false &&
      evaluateCustomFieldNumericValue(renoTotal, renoTask, mergedFull.fields) === 2000 &&
      evaluateCustomFieldNumericValue(renoRem, renoTask, mergedFull.fields) === 1250 &&
      mergedWithExisting.addedCount === 7 &&
      mergedWithExisting.skippedCount === 1 &&
      rewiredTotal.formula?.left.kind === 'field' &&
      rewiredTotal.formula.left.fieldId === 'existing_qty_1' &&
      mergedCapped.fields.length === 8 &&
      mergedCapped.capped === true
  );

  // Excel / CSV export (UTF-8 BOM, live fx formulas, summary row, CSV formula injection protection)
  const csv = buildWorkTableCsv({
    tasks: [sTaskA, sTaskB],
    visibleColumns: ['priority', 'dueDate'],
    customFields: [qtyField, unitPriceField, totalField, roomField, paidFlagField],
    dir: 'rtl',
    columnSummaries: { 'cf:cf_total': 'sum' },
    includeSummaryRow: true,
  });
  check(
    'workTableExport: emits UTF-8 BOM, live fx totals, summary row, and neutralizes CSV injection safely',
    csv.startsWith('\uFEFF') &&
      csv.includes('الإجمالي (ج.م)') &&
      csv.includes(',2000,') &&
      csv.includes(',5000,') &&
      csv.includes('مجموع: 7,000 ج.م') &&
      escapeCsvCell('=SUM(A1:A2)') === "'=SUM(A1:A2)" &&
      escapeCsvCell(-500, { isNumeric: true }) === '-500' &&
      escapeCsvCell('أ, "ب"') === '"أ, ""ب"""' &&
      sanitizeCsvFilename('تشطيب الشقة / الدور 1') === 'تشطيب-الشقة-الدور-1'
  );

  // Populated custom field badges for Board / List / Mobile cards
  const phoneField: WorkCustomFieldDef = { id: 'cf_phone', name: 'هاتف', type: 'phone_url' };
  const badgeTask: Pick<LifeTask, 'customFieldValues' | 'estimatedMinutes' | 'actualMinutes'> = {
    customFieldValues: {
      cf_qty: 2,
      cf_unit: 1000,
      cf_room: 'kitchen',
      cf_is_paid: true,
      cf_phone: '01012345678',
    },
  };
  const emptyCheckTask: Pick<LifeTask, 'customFieldValues' | 'estimatedMinutes' | 'actualMinutes'> = {
    customFieldValues: { cf_is_paid: false },
  };
  const badges = getPopulatedCustomFieldBadges(
    badgeTask,
    [qtyField, unitPriceField, totalField, roomField, paidFlagField, phoneField],
    'rtl'
  );
  const emptyBadges = getPopulatedCustomFieldBadges(emptyCheckTask, [paidFlagField, phoneField], 'rtl');
  check(
    'workCustomFields: getPopulatedCustomFieldBadges formats money, fx formula, dropdown, checked checkbox, phone link, and hides empty values',
    badges.some((b) => b.fieldId === 'cf_unit' && b.display === '1,000 ج.م' && b.isNumeric) &&
      badges.some((b) => b.fieldId === 'cf_total' && b.display === '2,000 ج.م' && b.isFormula) &&
      badges.some((b) => b.fieldId === 'cf_room' && b.display === 'المطبخ' && b.color === '#10b981') &&
      badges.some((b) => b.fieldId === 'cf_is_paid' && b.isChecked === true) &&
      badges.some((b) => b.fieldId === 'cf_phone' && b.href === 'tel:01012345678') &&
      emptyBadges.length === 0
  );

  // Styled OpenXML (.xlsx) Excel export validation
  const xlsxBytes = buildWorkTableXlsxBytes({
    tasks: [sTaskA, sTaskB],
    visibleColumns: ['priority', 'dueDate'],
    customFields: [qtyField, unitPriceField, totalField, roomField, paidFlagField],
    dir: 'rtl',
    columnSummaries: { 'cf:cf_total': 'sum' },
    includeSummaryRow: true,
    sheetTitle: 'تشطيب الشقة',
  });
  const xlsxText = new TextDecoder('utf-8').decode(xlsxBytes);
  check(
    'workTableExport: buildWorkTableXlsxBytes emits valid styled RTL OpenXML workbook with live Excel formulas',
    xlsxBytes[0] === 0x50 &&
      xlsxBytes[1] === 0x4b &&
      xlsxBytes[2] === 0x03 &&
      xlsxBytes[3] === 0x04 &&
      colIndexToExcelLetter(0) === 'A' &&
      colIndexToExcelLetter(26) === 'AA' &&
      xlsxText.includes('[Content_Types].xml') &&
      xlsxText.includes('xl/styles.xml') &&
      xlsxText.includes('xl/worksheets/sheet1.xml') &&
      xlsxText.includes('rightToLeft="1"') &&
      xlsxText.includes('state="frozen"') &&
      xlsxText.includes('<autoFilter') &&
      xlsxText.includes('=SUM(') === false &&
      xlsxText.includes('<f>SUM(') &&
      xlsxText.includes('تشطيب الشقة') &&
      xlsxText.includes('الإجمالي (ج.م)')
  );

  // Details-First Quick Capture helpers
  const q1 = deriveQuickTaskFields('  شراء سيراميك  ', '  تفاصيل النوع والمقاس  ');
  const q2 = deriveQuickTaskFields('', '- شراء سيراميك المطبخ مقاس 60x60 من المعرض الرئيسي بالمعادي\n- الاتفاق على ميعاد النقل');
  const q3 = deriveQuickTaskFields('   ', '   ');
  const sp1 = splitMultiLinePaste('- عنوان المهمة الأولى\nالسطر الثاني من التفاصيل\nالسطر الثالث');
  const sp2 = splitMultiLinePaste('سطر واحد فقط بدون سطور إضافية');
  check(
    'workQuickCapture: derives concise title from bulleted details, keeps explicit title, and splits multi-line paste',
    q1?.title === 'شراء سيراميك' &&
      q1.description === 'تفاصيل النوع والمقاس' &&
      q2 !== null &&
      !q2.title.startsWith('-') &&
      q2.title.length <= 65 &&
      Boolean(q2.description?.includes('ميعاد النقل')) &&
      q3 === null &&
      sp1?.title === 'عنوان المهمة الأولى' &&
      sp1.description === 'السطر الثاني من التفاصيل\nالسطر الثالث' &&
      sp2 === null
  );

  check(
    'workQuickCapture: isStagedImageFile accepts raster MIME, rejects SVG, falls back to extension',
    isStagedImageFile({ type: 'image/png', name: 'shot.png' }) &&
      !isStagedImageFile({ type: 'image/svg+xml', name: 'vector.svg' }) &&
      isStagedImageFile({ type: '', name: 'photo.WEBP' }) &&
      !isStagedImageFile({ type: '', name: 'doc.pdf' })
  );

  // Space hierarchy tree picker target resolution
  const treeWs: Workstream = {
    id: 'ws_1',
    name: 'التشطيب',
    engagementType: 'personal',
    color: '#3b82f6',
    sortOrder: 0,
    createdAt: '2026-12-30T10:00:00Z',
    updatedAt: '2026-12-30T10:00:00Z',
  };
  const treeFolders: WorkFolder[] = [
    { id: 'f_1', workstreamId: 'ws_1', name: 'السباكة', color: '#0ea5e9', sortOrder: 0, createdAt: '2026-12-30T10:00:00Z', updatedAt: '2026-12-30T10:00:00Z' },
    { id: 'f_2', workstreamId: 'ws_1', name: 'الكهرباء', color: '#f59e0b', sortOrder: 1, createdAt: '2026-12-30T10:00:00Z', updatedAt: '2026-12-30T10:00:00Z' },
  ];
  const treeProjects: LifeProject[] = [
    { id: 'p_direct', spaceId: 'work', workstreamId: 'ws_1', title: 'مشتريات عامة', status: 'in_progress', steps: [], createdAt: '2026-12-30T10:00:00Z' },
    { id: 'p_f1', spaceId: 'work', workstreamId: 'ws_1', folderId: 'f_1', title: 'حمام الماستر', status: 'in_progress', steps: [], createdAt: '2026-12-30T10:00:00Z' },
    { id: 'p_f2', spaceId: 'work', workstreamId: 'ws_1', folderId: 'f_2', title: 'لوحة التوزيع', status: 'in_progress', steps: [], createdAt: '2026-12-30T10:00:00Z' },
  ];
  const resFull = resolveSpaceTreeShareTargets(
    treeWs,
    treeFolders,
    treeProjects,
    new Set(['ws:ws_1', 'fld:f_1', 'fld:f_2', 'proj:p_direct', 'proj:p_f1', 'proj:p_f2'])
  );
  const resDirect = resolveSpaceTreeShareTargets(
    treeWs,
    treeFolders,
    treeProjects,
    new Set(['ws:ws_1', 'proj:p_direct'])
  );
  const resCustom = resolveSpaceTreeShareTargets(
    treeWs,
    treeFolders,
    treeProjects,
    new Set(['fld:f_1', 'proj:p_f1', 'proj:p_direct'])
  );
  const resEmpty = resolveSpaceTreeShareTargets(treeWs, treeFolders, treeProjects, new Set());
  check(
    'workSharingService: resolveSpaceTreeShareTargets classifies full_space, direct_only, custom, and empty selections accurately',
    resFull.mode === 'full_space' &&
      resFull.targets.length === 1 &&
      resFull.targets[0].kind === 'workstream' &&
      resFull.targets[0].includeChildren === true &&
      resDirect.mode === 'direct_only' &&
      resDirect.targets.length === 1 &&
      resDirect.targets[0].includeChildren === false &&
      resCustom.mode === 'custom' &&
      resCustom.targets.length === 2 &&
      resCustom.targets.some((t) => t.kind === 'folder' && t.id === 'f_1') &&
      resCustom.targets.some((t) => t.kind === 'project' && t.id === 'p_direct') &&
      resEmpty.mode === 'empty' &&
      resEmpty.targets.length === 0
  );

  return results;
}
