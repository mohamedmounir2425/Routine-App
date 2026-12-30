import type { LifeProject, LifeTask, WorkCustomFieldDef } from '../../../types';
import { projectFromCloud, projectToCloud, taskFromCloud, taskToCloud } from '../../../db/cloudMappers';
import {
  MAX_CUSTOM_FIELDS_PER_LIST,
  collectScopedCustomFields,
  computeCellSelectionStats,
  computeNumericSummary,
  formatMoneyValue,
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

  return results;
}
