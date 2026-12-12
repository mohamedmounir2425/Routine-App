import { normalizeFoodText } from '../recipes/recipeModel';
import { inventoryFlags, type InventoryItem } from './inventoryModel';

export interface HouseholdItem {
  id: string;
  name: string;
  normalizedName: string;
  category: string;
  defaultUnit: string;
  lowThreshold: number | null;
  /** Par Level: desired stock quantity to keep in the home */
  targetQuantity: number | null;
  /** Estimated price per defaultUnit (in EGP or local currency) for pre-shopping cost estimation */
  estimatedUnitPrice: number | null;
  createdAt: string;
  updatedAt: string;
}

export type HouseholdItemDraft = Omit<HouseholdItem, 'id' | 'normalizedName' | 'createdAt' | 'updatedAt'>;

export const emptyHouseholdItem = (): HouseholdItemDraft => ({
  name: '',
  category: '',
  defaultUnit: '',
  lowThreshold: null,
  targetQuantity: null,
  estimatedUnitPrice: null,
});

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const round2 = (n: number) => Math.round(n * 100) / 100;

export function cleanHouseholdItem(draft: HouseholdItemDraft): HouseholdItemDraft & { normalizedName: string } {
  if (typeof draft.name !== 'string' || !draft.name.trim() || draft.name.trim().length > 160) {
    throw new Error('اسم الصنف العام مطلوب، بحد أقصى ١٦٠ حرف.');
  }
  if (typeof draft.category !== 'string' || draft.category.length > 120) {
    throw new Error('تصنيف الصنف غير صالح.');
  }
  if (typeof draft.defaultUnit !== 'string' || draft.defaultUnit.length > 120) {
    throw new Error('الوحدة الافتراضية غير صالحة.');
  }
  for (const [val, label] of [
    [draft.lowThreshold, 'حد التنبيه'],
    [draft.targetQuantity, 'حد الكفاية (Par Level)'],
    [draft.estimatedUnitPrice, 'السعر التقديري'],
  ] as const) {
    if (val !== null && val !== undefined) {
      if (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > 100_000_000) {
        throw new Error(`${label} يجب أن يكون رقماً موجباً أو فارغاً.`);
      }
    }
  }
  const name = draft.name.trim();
  return {
    name,
    normalizedName: normalizeFoodText(name),
    category: draft.category.trim(),
    defaultUnit: draft.defaultUnit.trim(),
    lowThreshold: draft.lowThreshold !== null && draft.lowThreshold !== undefined ? round3(draft.lowThreshold) : null,
    targetQuantity:
      draft.targetQuantity !== null && draft.targetQuantity !== undefined ? round3(draft.targetQuantity) : null,
    estimatedUnitPrice:
      draft.estimatedUnitPrice !== null && draft.estimatedUnitPrice !== undefined
        ? round2(draft.estimatedUnitPrice)
        : null,
  };
}

export function validateHouseholdItemRecord(value: unknown): asserts value is HouseholdItem {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('سجل الصنف العام غير صحيح.');
  }
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || !row.id.trim() || row.id.length > 512) {
    throw new Error('معرّف الصنف العام غير صحيح.');
  }
  if (
    typeof row.createdAt !== 'string' ||
    !Number.isFinite(Date.parse(row.createdAt)) ||
    typeof row.updatedAt !== 'string' ||
    !Number.isFinite(Date.parse(row.updatedAt))
  ) {
    throw new Error('طوابع وقت الصنف العام غير صحيحة.');
  }
  cleanHouseholdItem({
    name: row.name as string,
    category: (row.category ?? '') as string,
    defaultUnit: (row.defaultUnit ?? '') as string,
    lowThreshold: (row.lowThreshold ?? null) as number | null,
    targetQuantity: (row.targetQuantity ?? null) as number | null,
    estimatedUnitPrice: (row.estimatedUnitPrice ?? null) as number | null,
  });
}

export interface HouseholdStockSummary {
  item: HouseholdItem;
  batches: InventoryItem[];
  totalQuantity: number;
  hasKnownQuantity: boolean;
  unit: string;
  /** Needed quantity to reach Par Level: max(0, targetQuantity - totalQuantity) */
  deficit: number;
  /** Estimated restock cost: deficit * estimatedUnitPrice (or null if price/deficit unavailable) */
  estimatedRestockCost: number | null;
  isOut: boolean;
  isLow: boolean;
  isBelowPar: boolean;
  hasExpired: boolean;
  hasExpiring: boolean;
  hasUseFirst: boolean;
}

export interface HouseholdCatalogOverview {
  summaries: HouseholdStockSummary[];
  parShortageCount: number;
  lowOrOutCount: number;
  totalEstimatedShortageCost: number;
  pricedShortageCount: number;
}

export function summarizeHouseholdCatalog(
  catalog: HouseholdItem[],
  batches: InventoryItem[],
  today: string
): HouseholdCatalogOverview {
  const batchesByItemId = new Map<string, InventoryItem[]>();
  const batchesByName = new Map<string, InventoryItem[]>();

  for (const batch of batches) {
    if (batch.householdItemId) {
      const list = batchesByItemId.get(batch.householdItemId) ?? [];
      list.push(batch);
      batchesByItemId.set(batch.householdItemId, list);
    } else {
      const key = normalizeFoodText(batch.name);
      const list = batchesByName.get(key) ?? [];
      list.push(batch);
      batchesByName.set(key, list);
    }
  }

  const summaries: HouseholdStockSummary[] = [];
  let parShortageCount = 0;
  let lowOrOutCount = 0;
  let totalEstimatedShortageCost = 0;
  let pricedShortageCount = 0;

  for (const item of catalog) {
    const linked = [
      ...(batchesByItemId.get(item.id) ?? []),
      ...(batchesByName.get(item.normalizedName) ?? []),
    ];

    let totalQuantity = 0;
    let hasKnownQuantity = false;
    let hasExpired = false;
    let hasExpiring = false;
    let hasUseFirst = false;
    let anyActive = false;
    let anyLowFlag = false;

    for (const batch of linked) {
      const flags = inventoryFlags(batch, today);
      if (!flags.out) anyActive = true;
      if (flags.low) anyLowFlag = true;
      if (flags.expired) hasExpired = true;
      if (flags.expiring) hasExpiring = true;
      if (flags.useFirst) hasUseFirst = true;
      if (batch.quantity !== null) {
        hasKnownQuantity = true;
        if (!flags.expired) {
          totalQuantity += batch.quantity;
        }
      }
    }

    totalQuantity = round3(totalQuantity);
    const effectiveLowThreshold =
      item.lowThreshold ??
      linked.find(b => b.lowThreshold !== null)?.lowThreshold ??
      null;
    const isOut = linked.length === 0 ? (item.targetQuantity !== null && item.targetQuantity > 0) : !anyActive;
    const isBelowPar =
      item.targetQuantity !== null && item.targetQuantity > 0 && totalQuantity < item.targetQuantity;
    const deficit =
      item.targetQuantity !== null && item.targetQuantity > 0
        ? Math.max(0, round3(item.targetQuantity - totalQuantity))
        : effectiveLowThreshold !== null && totalQuantity <= effectiveLowThreshold
          ? Math.max(0, round3(effectiveLowThreshold - totalQuantity)) || effectiveLowThreshold
          : 0;

    const isLow =
      !isOut &&
      (anyLowFlag ||
        isBelowPar ||
        (effectiveLowThreshold !== null && hasKnownQuantity && totalQuantity <= effectiveLowThreshold));

    const estimatedRestockCost =
      item.estimatedUnitPrice !== null && item.estimatedUnitPrice > 0 && deficit > 0
        ? round2(deficit * item.estimatedUnitPrice)
        : null;

    if (isBelowPar) parShortageCount++;
    if (isOut || isLow) lowOrOutCount++;
    if (estimatedRestockCost !== null) {
      totalEstimatedShortageCost = round2(totalEstimatedShortageCost + estimatedRestockCost);
      pricedShortageCount++;
    }

    summaries.push({
      item,
      batches: linked,
      totalQuantity,
      hasKnownQuantity,
      unit: item.defaultUnit || linked.find(b => b.unit)?.unit || '',
      deficit,
      estimatedRestockCost,
      isOut,
      isLow,
      isBelowPar,
      hasExpired,
      hasExpiring,
      hasUseFirst,
    });
  }

  return {
    summaries,
    parShortageCount,
    lowOrOutCount,
    totalEstimatedShortageCost,
    pricedShortageCount,
  };
}
