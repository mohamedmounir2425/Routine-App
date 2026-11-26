import type {
  NutritionAdherenceStatus,
  NutritionDailyLog,
  NutritionDisplayMode,
  NutritionMealItem,
  NutritionMealSlot,
  NutritionPlan,
  WeightLog,
  WeightUnit,
} from '../../../types/nutrition';
import { getLocalDateString, parseLocalDate } from '../../../utils/dateUtils';

export type {
  NutritionAdherenceStatus,
  NutritionDailyLog,
  NutritionDisplayMode,
  NutritionMealItem,
  NutritionMealSlot,
  NutritionPlan,
  WeightLog,
  WeightUnit,
};

export const SUGGESTED_MEAL_LABELS = ['فطار', 'غداء', 'عشاء', 'سناك'] as const;

export type NutritionPlanDraft = Omit<NutritionPlan, 'id' | 'createdAt' | 'updatedAt'>;

export function createDefaultMealSlots(): NutritionMealSlot[] {
  return SUGGESTED_MEAL_LABELS.map((label, idx) => ({
    id: `slot-${idx + 1}`,
    label,
    items: [],
  }));
}

export function emptyNutritionPlan(): NutritionPlanDraft {
  return {
    name: '',
    description: '',
    durationText: '',
    startDate: undefined,
    endDate: undefined,
    displayMode: 'meals',
    writtenContent: '',
    rulesAndNotes: '',
    meals: createDefaultMealSlots(),
    trackingEnabled: true,
    weightTrackingEnabled: false,
    isActive: true,
    isArchived: false,
    dailyLogs: [],
    weightLogs: [],
  };
}

export function isMealItemMeaningful(item: NutritionMealItem): boolean {
  return Boolean(
    item.text?.trim() ||
    item.recipeId?.trim() ||
    item.recipeTitleSnapshot?.trim()
  );
}

/** Validate new edits separately from reading/importing legacy records. */
export function assertNutritionPlanContent(draft: Pick<NutritionPlanDraft, 'displayMode' | 'writtenContent' | 'meals'>): void {
  if (draft.displayMode === 'written') {
    if (!draft.writtenContent?.trim()) throw new Error('اكتب نص النظام الغذائي قبل الحفظ.');
  } else if (!draft.meals?.some(slot => slot.items?.some(isMealItemMeaningful))) {
    throw new Error('أضف وجبة تحتوي نصًا أو وصفة قبل الحفظ.');
  }
}

export function cleanNutritionPlanDraft(draft: NutritionPlanDraft): NutritionPlanDraft {
  const name = (draft.name || '').trim();
  if (!name || name.length > 160) {
    throw new Error('اسم النظام الغذائي مطلوب، بحد أقصى ١٦٠ حرفاً.');
  }
  const displayMode: NutritionDisplayMode = draft.displayMode === 'written' ? 'written' : 'meals';
  const startDate = draft.startDate?.trim() || undefined;
  const endDate = draft.endDate?.trim() || undefined;

  if (startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    throw new Error('تاريخ البداية غير صحيح.');
  }
  if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    throw new Error('تاريخ النهاية غير صحيح.');
  }
  if (startDate && endDate && endDate < startDate) {
    throw new Error('تاريخ النهاية يجب أن يكون بعد أو مساوياً لتاريخ البداية.');
  }

  const meals: NutritionMealSlot[] = (draft.meals || [])
    .map((slot, idx) => {
      const label = (slot.label || '').trim() || `وجبة ${idx + 1}`;
      const items: NutritionMealItem[] = (slot.items || [])
        .filter(isMealItemMeaningful)
        .map((item, itemIdx) => ({
          id: item.id?.trim() || `item-${idx + 1}-${itemIdx + 1}`,
          text: (item.text || '').trim(),
          personalQuantity: item.personalQuantity?.trim() || undefined,
          alternatives: item.alternatives?.trim() || undefined,
          recipeId: item.recipeId?.trim() || null,
          recipeTitleSnapshot: item.recipeTitleSnapshot?.trim() || undefined,
        }));
      return {
        id: slot.id?.trim() || `slot-${idx + 1}`,
        label,
        items,
      };
    });

  // Deduplicate dailyLogs by local date (retaining latest updatedAt)
  const logByDate = new Map<string, NutritionDailyLog>();
  for (const log of draft.dailyLogs || []) {
    if (!log || typeof log.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(log.date)) continue;
    if (!['adhered', 'partial', 'not_adhered'].includes(log.status)) continue;
    logByDate.set(log.date, {
      id: log.id || `nlog-${log.date}`,
      planId: log.planId || '',
      date: log.date,
      status: log.status,
      note: log.note?.trim() || undefined,
      updatedAt: log.updatedAt || new Date().toISOString(),
    });
  }

  const weightLogs: WeightLog[] = (draft.weightLogs || [])
    .filter((w) => w && typeof w.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(w.date) && Number.isFinite(w.weight) && w.weight > 0 && w.weight <= 500)
    .map((w, idx) => ({
      id: w.id || `wlog-${w.date}-${idx}`,
      planId: w.planId || '',
      date: w.date,
      weight: Number(w.weight),
      unit: (w.unit === 'lb' ? 'lb' : 'kg') as WeightUnit,
      note: w.note?.trim() || undefined,
      updatedAt: w.updatedAt || new Date().toISOString(),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));

  return {
    name,
    description: draft.description?.trim() || undefined,
    durationText: draft.durationText?.trim() || undefined,
    startDate,
    endDate,
    displayMode,
    writtenContent: (draft.writtenContent || '').trim(),
    rulesAndNotes: (draft.rulesAndNotes || '').trim(),
    meals,
    trackingEnabled: Boolean(draft.trackingEnabled),
    weightTrackingEnabled: Boolean(draft.weightTrackingEnabled),
    isActive: Boolean(draft.isActive),
    isArchived: Boolean(draft.isArchived),
    dailyLogs: [...logByDate.values()].sort((a, b) => b.date.localeCompare(a.date)),
    weightLogs,
  };
}

export function validateNutritionPlanRecord(value: unknown): asserts value is NutritionPlan {
  if (!value || typeof value !== 'object') throw new Error('بيانات النظام الغذائي غير صحيحة.');
  const row = value as Record<string, unknown>;
  if (
    typeof row.id !== 'string' ||
    !row.id.trim() ||
    row.id.length > 512 ||
    typeof row.name !== 'string' ||
    !['written', 'meals'].includes(String(row.displayMode)) ||
    typeof row.writtenContent !== 'string' ||
    typeof row.rulesAndNotes !== 'string' ||
    !Array.isArray(row.meals) ||
    typeof row.trackingEnabled !== 'boolean' ||
    typeof row.weightTrackingEnabled !== 'boolean' ||
    typeof row.isActive !== 'boolean' ||
    !Array.isArray(row.dailyLogs) ||
    !Array.isArray(row.weightLogs) ||
    !['createdAt', 'updatedAt'].every((k) => typeof row[k] === 'string' && Number.isFinite(Date.parse(row[k] as string)))
  ) {
    throw new Error('بيانات النظام الغذائي غير مكتملة أو غير صحيحة.');
  }
  cleanNutritionPlanDraft(value as NutritionPlan);
}

export interface NutritionDaySummary {
  date: string;
  status: NutritionAdherenceStatus | 'unrecorded';
  note?: string;
}

export interface NutritionWeeklySummary {
  days: NutritionDaySummary[];
  adheredCount: number;
  partialCount: number;
  notAdheredCount: number;
  unrecordedCount: number;
  recordedCount: number;
}

/**
 * Computes a 7-day adherence summary ending at `referenceDateStr` (local date).
 * Unrecorded days remain `'unrecorded'` and are NEVER counted as `'not_adhered'`.
 */
export function computeNutritionWeeklySummary(
  plan: NutritionPlan,
  referenceDateStr: string = getLocalDateString()
): NutritionWeeklySummary {
  const refDate = parseLocalDate(referenceDateStr);
  const logsByDate = new Map<string, NutritionDailyLog>();
  for (const log of plan.dailyLogs || []) {
    logsByDate.set(log.date, log);
  }

  const days: NutritionDaySummary[] = [];
  let adheredCount = 0;
  let partialCount = 0;
  let notAdheredCount = 0;
  let unrecordedCount = 0;

  for (let i = 6; i >= 0; i--) {
    const d = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate() - i);
    const dateStr = getLocalDateString(d);
    const log = logsByDate.get(dateStr);
    if (!log) {
      days.push({ date: dateStr, status: 'unrecorded' });
      unrecordedCount++;
    } else {
      days.push({ date: dateStr, status: log.status, note: log.note });
      if (log.status === 'adhered') adheredCount++;
      else if (log.status === 'partial') partialCount++;
      else if (log.status === 'not_adhered') notAdheredCount++;
    }
  }

  return {
    days,
    adheredCount,
    partialCount,
    notAdheredCount,
    unrecordedCount,
    recordedCount: adheredCount + partialCount + notAdheredCount,
  };
}
