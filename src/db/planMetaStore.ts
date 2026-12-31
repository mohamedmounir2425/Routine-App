import { workspaceStorage } from './workspaceScope';
import { getLocalDateString } from '../utils/dateUtils';

export const PLAN_META_CHANGED_EVENT = 'lifeos:plan-meta-changed';

const FINANCIAL_META_KEY = 'lifeos_plan_financial_meta_v1';
const WIP_SNOOZE_KEY = 'lifeos_wip_banner_snooze_v1';
const WEEKLY_REVIEW_KEY = 'lifeos_last_weekly_review_v1';
const LOW_ENERGY_KEY = 'lifeos_plans_low_energy_v1';
const PROOF_LOGS_KEY = 'lifeos_plan_proof_logs_v1';
const REWARD_VAULT_KEY = 'lifeos_plan_rewards_v1';
const DAILY_SHUTDOWN_KEY = 'lifeos_daily_shutdown_logs_v1';
const PLAN_DETAIL_VIEW_KEY = 'lifeos_plan_detail_view_v1';

export type PlanDetailViewMode = 'roadmap' | 'list' | 'board' | 'gantt';

export type RewardIconKey = 'bike' | 'keyboard' | 'outing' | 'book' | 'coffee' | 'gift';

export interface PlanRewardItem {
  id: string;
  title: string;
  costPoints: number;
  iconKey: RewardIconKey;
  claimedAt?: string | null;
  createdAt: string;
}

export interface DailyShutdownLog {
  date: string; // YYYY-MM-DD
  completedAt: string;
  pinnedTomorrowTitle?: string;
  pinnedTomorrowDate?: string;
  rolledOverCount: number;
}

export interface PlanProofLog {
  id: string;
  planId?: string;
  stepTitle: string;
  note: string;
  durationMinutes?: number;
  pointsAwarded: number;
  logDate: string; // YYYY-MM-DD
  createdAt: string;
}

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

export function isLowEnergyModeToday(todayStr: string = getLocalDateString()): boolean {
  const entry = readJson<{ date?: string; enabled?: boolean } | null>(LOW_ENERGY_KEY, null);
  return Boolean(entry && entry.date === todayStr && entry.enabled === true);
}

export function setLowEnergyModeToday(
  enabled: boolean,
  todayStr: string = getLocalDateString()
): void {
  writeJson(LOW_ENERGY_KEY, { date: todayStr, enabled });
  emitPlanMetaChanged();
}

export function loadPlanProofLogs(): PlanProofLog[] {
  const parsed = readJson<PlanProofLog[]>(PROOF_LOGS_KEY, []);
  return Array.isArray(parsed) ? parsed : [];
}

export function addPlanProofLog(
  entry: Omit<PlanProofLog, 'id' | 'createdAt'>
): PlanProofLog {
  const existing = loadPlanProofLogs();
  const created: PlanProofLog = {
    ...entry,
    id: `proof_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  const next = [created, ...existing].slice(0, 200);
  writeJson(PROOF_LOGS_KEY, next);
  emitPlanMetaChanged();
  return created;
}

const DEFAULT_REWARD_ITEMS: Array<Omit<PlanRewardItem, 'createdAt'>> = [
  { id: 'rw_outing', title: 'خروجة ويك إند هادئة', costPoints: 300, iconKey: 'outing', claimedAt: null },
  { id: 'rw_keyboard', title: 'كيبورد ميكانيكال', costPoints: 800, iconKey: 'keyboard', claimedAt: null },
  { id: 'rw_bike', title: 'شراء العجلة', costPoints: 1500, iconKey: 'bike', claimedAt: null },
];

export function loadPlanRewards(): PlanRewardItem[] {
  try {
    const raw = workspaceStorage.getItem(REWARD_VAULT_KEY);
    if (!raw) {
      const now = new Date().toISOString();
      const seeded: PlanRewardItem[] = DEFAULT_REWARD_ITEMS.map((item) => ({
        ...item,
        createdAt: now,
      }));
      writeJson(REWARD_VAULT_KEY, seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PlanRewardItem[]) : [];
  } catch {
    return [];
  }
}

export function addPlanReward(input: {
  title: string;
  costPoints: number;
  iconKey: RewardIconKey;
}): PlanRewardItem {
  const existing = loadPlanRewards();
  const created: PlanRewardItem = {
    id: `rw_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: input.title.trim(),
    costPoints: Math.max(10, Math.round(input.costPoints)),
    iconKey: input.iconKey,
    claimedAt: null,
    createdAt: new Date().toISOString(),
  };
  const next = [created, ...existing];
  writeJson(REWARD_VAULT_KEY, next);
  emitPlanMetaChanged();
  return created;
}

export function claimPlanReward(rewardId: string): PlanRewardItem | null {
  const existing = loadPlanRewards();
  let updated: PlanRewardItem | null = null;
  const next = existing.map((item) => {
    if (item.id !== rewardId || item.claimedAt) return item;
    updated = { ...item, claimedAt: new Date().toISOString() };
    return updated;
  });
  if (!updated) return null;
  writeJson(REWARD_VAULT_KEY, next);
  emitPlanMetaChanged();
  void import('./financeBridge')
    .then((m) => m.unlockWishlistRewardsForReward(rewardId))
    .catch(() => {});
  return updated;
}

export function deletePlanReward(rewardId: string): void {
  const existing = loadPlanRewards();
  const next = existing.filter((item) => item.id !== rewardId);
  writeJson(REWARD_VAULT_KEY, next);
  emitPlanMetaChanged();
}

export function getTotalClaimedRewardPoints(): number {
  return loadPlanRewards().reduce(
    (sum, item) => (item.claimedAt ? sum + Math.max(0, item.costPoints || 0) : sum),
    0
  );
}

export function getDailyShutdownLog(dateStr: string = getLocalDateString()): DailyShutdownLog | null {
  const map = readJson<Record<string, DailyShutdownLog>>(DAILY_SHUTDOWN_KEY, {});
  return map[dateStr] ?? null;
}

export function saveDailyShutdownLog(log: DailyShutdownLog): DailyShutdownLog {
  const map = readJson<Record<string, DailyShutdownLog>>(DAILY_SHUTDOWN_KEY, {});
  map[log.date] = log;
  writeJson(DAILY_SHUTDOWN_KEY, map);
  emitPlanMetaChanged();
  return log;
}

export function getPlanDetailViewMode(): PlanDetailViewMode {
  try {
    const raw = workspaceStorage.getItem(PLAN_DETAIL_VIEW_KEY);
    if (raw === 'roadmap' || raw === 'list' || raw === 'board' || raw === 'gantt') return raw;
  } catch {
    // ignore
  }
  return 'roadmap';
}

export function setPlanDetailViewMode(mode: PlanDetailViewMode): void {
  try {
    workspaceStorage.setItem(PLAN_DETAIL_VIEW_KEY, mode);
  } catch {
    // ignore
  }
  emitPlanMetaChanged();
}

const PLAN_NUDGE_SNOOZE_KEY = 'lifeos_plan_nudge_snooze_v1';

export function isPlanNudgeSnoozed(planId: string, nowMs: number = Date.now()): boolean {
  const map = readJson<Record<string, number>>(PLAN_NUDGE_SNOOZE_KEY, {});
  const until = map[planId];
  return typeof until === 'number' && until > nowMs;
}

export function snoozePlanNudge(planId: string, days = 2): void {
  const map = readJson<Record<string, number>>(PLAN_NUDGE_SNOOZE_KEY, {});
  map[planId] = Date.now() + Math.max(0.5, days) * 86_400_000;
  writeJson(PLAN_NUDGE_SNOOZE_KEY, map);
  emitPlanMetaChanged();
}
