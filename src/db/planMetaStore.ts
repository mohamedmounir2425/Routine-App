import { workspaceStorage } from './workspaceScope';
import { getLocalDateString } from '../utils/dateUtils';

export const PLAN_META_CHANGED_EVENT = 'lifeos:plan-meta-changed';

const FINANCIAL_META_KEY = 'lifeos_plan_financial_meta_v1';
const WIP_SNOOZE_KEY = 'lifeos_wip_banner_snooze_v1';
const WEEKLY_REVIEW_KEY = 'lifeos_last_weekly_review_v1';

export interface PlanFinancialMeta {
  targetAmount: number;
  currentAmount: number;
  currency: string;
  updatedAt: string;
}

function emitPlanMetaChanged(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(PLAN_META_CHANGED_EVENT));
  }
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = workspaceStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    workspaceStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota or private browsing errors
  }
}

export function loadAllPlanFinancialMeta(): Record<string, PlanFinancialMeta> {
  const parsed = readJson<Record<string, PlanFinancialMeta>>(FINANCIAL_META_KEY, {});
  return parsed && typeof parsed === 'object' ? parsed : {};
}

export function getPlanFinancialMeta(planId: string): PlanFinancialMeta | null {
  const all = loadAllPlanFinancialMeta();
  const entry = all[planId];
  if (!entry || typeof entry.targetAmount !== 'number' || entry.targetAmount <= 0) {
    return null;
  }
  return entry;
}

export function savePlanFinancialMeta(
  planId: string,
  meta: { targetAmount: number; currentAmount: number; currency?: string }
): PlanFinancialMeta {
  const all = loadAllPlanFinancialMeta();
  const cleanTarget = Math.max(0, Number.isFinite(meta.targetAmount) ? meta.targetAmount : 0);
  const cleanCurrent = Math.max(0, Number.isFinite(meta.currentAmount) ? meta.currentAmount : 0);
  const next: PlanFinancialMeta = {
    targetAmount: cleanTarget,
    currentAmount: cleanCurrent,
    currency: (meta.currency || 'ج.م').trim() || 'ج.م',
    updatedAt: new Date().toISOString(),
  };
  all[planId] = next;
  writeJson(FINANCIAL_META_KEY, all);
  emitPlanMetaChanged();
  return next;
}

export function incrementPlanFinancialAmount(
  planId: string,
  delta: number
): PlanFinancialMeta | null {
  const existing = getPlanFinancialMeta(planId);
  if (!existing) return null;
  const nextCurrent = Math.max(0, existing.currentAmount + delta);
  return savePlanFinancialMeta(planId, {
    targetAmount: existing.targetAmount,
    currentAmount: nextCurrent,
    currency: existing.currency,
  });
}

export function deletePlanFinancialMeta(planId: string): void {
  const all = loadAllPlanFinancialMeta();
  if (!(planId in all)) return;
  delete all[planId];
  writeJson(FINANCIAL_META_KEY, all);
  emitPlanMetaChanged();
}

export function isWipBannerSnoozed(scope: 'plans' | 'learning'): boolean {
  const map = readJson<Record<string, number>>(WIP_SNOOZE_KEY, {});
  const until = map[scope];
  return typeof until === 'number' && until > Date.now();
}

export function snoozeWipBanner(scope: 'plans' | 'learning', hours = 48): void {
  const map = readJson<Record<string, number>>(WIP_SNOOZE_KEY, {});
  map[scope] = Date.now() + hours * 3_600_000;
  writeJson(WIP_SNOOZE_KEY, map);
  emitPlanMetaChanged();
}

export function getLastWeeklyReviewDate(): string | null {
  try {
    return workspaceStorage.getItem(WEEKLY_REVIEW_KEY);
  } catch {
    return null;
  }
}

export function markWeeklyReviewCompleted(dateStr: string = getLocalDateString()): void {
  try {
    workspaceStorage.setItem(WEEKLY_REVIEW_KEY, dateStr);
  } catch {
    // ignore
  }
  emitPlanMetaChanged();
}
