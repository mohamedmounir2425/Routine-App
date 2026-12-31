import { db } from './database';
import { loadPlanRewards, savePlanFinancialMeta, type PlanRewardItem } from './planMetaStore';
import { getLocalDateString } from '../utils/dateUtils';
import {
  computeCycleSnapshot,
  createEmptyFinanceProfile,
  getCycleInfo,
  type FinanceTransaction,
  type FinanceVault,
  type FinanceWishlistItem,
} from '../features/finance/public';
import { summarizeShoppingBudget } from '../features/home/public';
import type { GoalPlan, PlanMilestone } from '../types';

export type { FinanceWishlistItem };

function dispatchFinanceWishlistSync(item: FinanceWishlistItem): void {
  void import('../lib/supabase')
    .then(async ({ isSupabaseConfigured, supabase }) => {
      if (!isSupabaseConfigured()) return;
      const { syncSingleFinanceWishlist } = await import('./syncEngine');
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        await syncSingleFinanceWishlist(session.user.id, item);
      }
    })
    .catch(() => {});
}

function genId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function readFinanceProfile() {
  return (await db.financeProfile.get('default')) ?? createEmptyFinanceProfile();
}

export async function recordHomeShoppingExpense(input: {
  receiptOperationId: string;
  receiptId: string;
  itemTitle: string;
  totalCost: number;
  date?: string;
}): Promise<FinanceTransaction | null> {
  if (!Number.isFinite(input.totalCost) || input.totalCost <= 0) return null;
  const profile = await readFinanceProfile();
  if (profile.autoImportHomeShopping === false) return null;

  const opId = `home_receipt:${input.receiptOperationId}`;
  const existing = await db.financeTransactions.where('operationId').equals(opId).first();
  const date = input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : getLocalDateString();
  const cycle = getCycleInfo(date, profile.paydayDay);
  const nowIso = new Date().toISOString();

  const tx: FinanceTransaction = {
    id: existing?.id ?? genId('ftx'),
    cycleKey: cycle.cycleKey,
    kind: 'expense',
    amount: Math.round(input.totalCost * 100) / 100,
    title: input.itemTitle.trim() ? `مشتريات: ${input.itemTitle.trim()}` : 'مشتريات البيت',
    categoryId: 'groceries',
    date,
    sourceType: 'home_shopping',
    sourceId: input.receiptId,
    operationId: opId,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.financeTransactions.put(tx);
  return tx;
}

export async function recordHomeShoppingItemExpense(input: {
  shoppingItemId: string;
  itemTitle: string;
  totalCost: number;
  date?: string;
}): Promise<FinanceTransaction | null> {
  if (!Number.isFinite(input.totalCost) || input.totalCost <= 0) return null;
  const profile = await readFinanceProfile();
  if (profile.autoImportHomeShopping === false) return null;

  const opId = `home_shopping_item:${input.shoppingItemId}`;
  const existing = await db.financeTransactions.where('operationId').equals(opId).first();
  const date = input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : getLocalDateString();
  const cycle = getCycleInfo(date, profile.paydayDay);
  const nowIso = new Date().toISOString();

  const tx: FinanceTransaction = {
    id: existing?.id ?? genId('ftx'),
    cycleKey: cycle.cycleKey,
    kind: 'expense',
    amount: Math.round(input.totalCost * 100) / 100,
    title: input.itemTitle.trim() ? `مشتريات: ${input.itemTitle.trim()}` : 'مشتريات البيت',
    categoryId: 'groceries',
    date,
    sourceType: 'home_shopping',
    sourceId: input.shoppingItemId,
    operationId: opId,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.financeTransactions.put(tx);
  return tx;
}

export async function removeHomeShoppingItemExpense(shoppingItemId: string): Promise<boolean> {
  return removeFinanceTransactionByOperationId(`home_shopping_item:${shoppingItemId}`);
}

export async function recordWorshipCharityExpense(input: {
  wirdOperationId: string;
  wirdLogId: string;
  title?: string;
  charityAmount: number;
  date: string;
  note?: string | null;
}): Promise<FinanceTransaction | null> {
  if (!Number.isFinite(input.charityAmount) || input.charityAmount <= 0) return null;
  const profile = await readFinanceProfile();
  if (profile.autoImportWorshipCharity === false) return null;

  const opId = `worship_wird:${input.wirdOperationId}`;
  const existing = await db.financeTransactions.where('operationId').equals(opId).first();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : getLocalDateString();
  const cycle = getCycleInfo(date, profile.paydayDay);
  const nowIso = new Date().toISOString();

  const tx: FinanceTransaction = {
    id: existing?.id ?? genId('ftx'),
    cycleKey: cycle.cycleKey,
    kind: 'expense',
    amount: Math.round(input.charityAmount * 100) / 100,
    title: input.title?.trim() || 'صدقة',
    categoryId: 'charity',
    date,
    sourceType: 'worship_charity',
    sourceId: input.wirdLogId,
    operationId: opId,
    notes: input.note?.trim() || undefined,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.financeTransactions.put(tx);
  return tx;
}

export async function removeFinanceTransactionByOperationId(operationId: string): Promise<boolean> {
  const existing = await db.financeTransactions.where('operationId').equals(operationId).first();
  if (!existing) return false;
  await db.financeTransactions.delete(existing.id);
  return true;
}

export async function syncVaultToLinkedPlan(
  vault: FinanceVault,
  currency?: string
): Promise<void> {
  if (!vault.linkedPlanId) return;
  const planExists = await db.plans.get(vault.linkedPlanId);
  if (!planExists) return;
  const cleanCurrency = (currency ?? 'ج.م').trim() || 'ج.م';
  // Keep synchronous compatibility cache updated immediately for legacy readers/tests
  try {
    savePlanFinancialMeta(vault.linkedPlanId, {
      targetAmount: vault.targetAmount,
      currentAmount: vault.currentAmount,
      currency: cleanCurrency,
    });
  } catch {
    // ignore storage errors
  }

  // Persist primary currency GoalTarget in Dexie (and sync queue)
  try {
    const planTargets = await db.goalTargets.where('planId').equals(vault.linkedPlanId).toArray();
    const existing =
      planTargets.find((t) => t.kind === 'currency' && t.linkedVaultId === vault.id) ??
      planTargets.find((t) => t.kind === 'currency' && !t.linkedVaultId);
    const now = new Date().toISOString();
    const targetRow = {
      id: existing?.id ?? `gt_vault_${vault.id}`,
      planId: vault.linkedPlanId,
      title: vault.title || existing?.title || 'الهدف المالي',
      kind: 'currency' as const,
      startValue: existing?.startValue ?? 0,
      currentValue: Math.max(0, Number(vault.currentAmount || 0)),
      targetValue: Math.max(0, Number(vault.targetAmount || 0)),
      currency: cleanCurrency,
      linkedVaultId: vault.id,
      sortOrder: existing?.sortOrder ?? 0,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await db.goalTargets.put(targetRow);
    const { isSupabaseConfigured, supabase } = await import('../lib/supabase');
    if (isSupabaseConfigured()) {
      const { syncSingleGoalTarget } = await import('./syncEngine');
      void supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) void syncSingleGoalTarget(session.user.id, targetRow);
      });
    }
  } catch {
    // non-fatal
  }
}

export async function unlockWishlistRewardsForMilestone(milestoneId: string): Promise<number> {
  if (!milestoneId) return 0;
  const matches = await db.financeWishlist.where('linkedMilestoneId').equals(milestoneId).toArray();
  const nowIso = new Date().toISOString();
  let updatedCount = 0;
  for (const item of matches) {
    if (!item.rewardUnlocked) {
      const updated = { ...item, rewardUnlocked: true, updatedAt: nowIso };
      await db.financeWishlist.put(updated);
      dispatchFinanceWishlistSync(updated);
      updatedCount += 1;
    }
  }
  return updatedCount;
}

export async function unlockWishlistRewardsForReward(rewardId: string): Promise<number> {
  if (!rewardId) return 0;
  const matches = await db.financeWishlist.where('linkedRewardId').equals(rewardId).toArray();
  const nowIso = new Date().toISOString();
  let updatedCount = 0;
  for (const item of matches) {
    if (!item.rewardUnlocked) {
      const updated = { ...item, rewardUnlocked: true, updatedAt: nowIso };
      await db.financeWishlist.put(updated);
      dispatchFinanceWishlistSync(updated);
      updatedCount += 1;
    }
  }
  return updatedCount;
}

export async function unlockWishlistRewardsForPlan(planId: string): Promise<number> {
  if (!planId) return 0;
  const matches = await db.financeWishlist.where('linkedPlanId').equals(planId).toArray();
  const nowIso = new Date().toISOString();
  let updatedCount = 0;
  for (const item of matches) {
    if (!item.rewardUnlocked) {
      const updated = { ...item, rewardUnlocked: true, updatedAt: nowIso };
      await db.financeWishlist.put(updated);
      dispatchFinanceWishlistSync(updated);
      updatedCount += 1;
    }
  }
  return updatedCount;
}

export async function listWishlistItemsForRewards(): Promise<FinanceWishlistItem[]> {
  const rows = await db.financeWishlist.toArray();
  return rows
    .filter((item) => item.status !== 'skipped')
    .sort((a, b) => {
      const rank = (i: FinanceWishlistItem) =>
        i.status === 'bought' ? 2 : i.rewardUnlocked ? 0 : 1;
      const diff = rank(a) - rank(b);
      if (diff !== 0) return diff;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export async function linkWishlistItemToPlanOrReward(input: {
  itemId: string;
  linkedPlanId?: string | null;
  linkedMilestoneId?: string | null;
  linkedRewardId?: string | null;
  rewardTrigger?: string;
  rewardUnlocked?: boolean;
}): Promise<FinanceWishlistItem | null> {
  const existing = await db.financeWishlist.get(input.itemId);
  if (!existing) return null;
  const updated: FinanceWishlistItem = {
    ...existing,
    linkedPlanId: input.linkedPlanId !== undefined ? input.linkedPlanId : existing.linkedPlanId,
    linkedMilestoneId:
      input.linkedMilestoneId !== undefined ? input.linkedMilestoneId : existing.linkedMilestoneId,
    linkedRewardId:
      input.linkedRewardId !== undefined ? input.linkedRewardId : existing.linkedRewardId,
    rewardTrigger:
      input.rewardTrigger !== undefined ? input.rewardTrigger : existing.rewardTrigger,
    rewardUnlocked:
      input.rewardUnlocked !== undefined ? input.rewardUnlocked : existing.rewardUnlocked,
    updatedAt: new Date().toISOString(),
  };
  await db.financeWishlist.put(updated);
  dispatchFinanceWishlistSync(updated);
  return updated;
}

export async function createQuickWishlistItemForPlans(input: {
  title: string;
  estimatedPrice: number;
  linkedPlanId?: string | null;
  linkedRewardId?: string | null;
  rewardTrigger?: string;
}): Promise<FinanceWishlistItem> {
  const nowIso = new Date().toISOString();
  const item: FinanceWishlistItem = {
    id: genId('fwsh'),
    title: input.title.trim(),
    estimatedPrice: Math.max(0, Math.round(input.estimatedPrice || 0)),
    priority: 'soon',
    status: 'waiting',
    tier: 'quick_reward',
    rewardUnlocked: false,
    linkedPlanId: input.linkedPlanId ?? null,
    linkedRewardId: input.linkedRewardId ?? null,
    rewardTrigger: input.rewardTrigger?.trim() || undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await db.financeWishlist.put(item);
  dispatchFinanceWishlistSync(item);
  return item;
}

export async function listLinkablePlansAndMilestones(): Promise<{
  plans: GoalPlan[];
  milestones: PlanMilestone[];
}> {
  const [plans, milestones] = await Promise.all([
    db.plans.toArray(),
    db.planMilestones.toArray(),
  ]);
  return {
    plans: plans.sort((a, b) => a.title.localeCompare(b.title, 'ar')),
    milestones: milestones.sort((a, b) => a.order - b.order),
  };
}

export function listLinkablePlanRewards(): PlanRewardItem[] {
  return loadPlanRewards();
}

export interface FinanceBudgetStatus {
  isConfigured: boolean;
  currency: string;
  safeToSpend: number;
  expectedCashInHand: number;
  groceriesSpent: number;
  groceriesLimit: number;
  autoImportHomeShopping: boolean;
}

export async function readCurrentFinanceBudgetStatus(
  todayStr = getLocalDateString()
): Promise<FinanceBudgetStatus> {
  const [profileRow, commitments, transactions, vaults] = await Promise.all([
    db.financeProfile.get('default'),
    db.financeCommitments.toArray(),
    db.financeTransactions.toArray(),
    db.financeVaults.toArray(),
  ]);
  const profile = profileRow ?? createEmptyFinanceProfile();
  const isConfigured = Boolean(
    profileRow && (profile.monthlyIncome > 0 || transactions.length > 0 || commitments.length > 0)
  );
  const snapshot = computeCycleSnapshot(profile, commitments, transactions, vaults, todayStr);
  const groceriesCat = snapshot.categoryBreakdown.find(c => c.categoryId === 'groceries');
  return {
    isConfigured,
    currency: profile.currency || 'ج.م',
    safeToSpend: snapshot.safeToSpend,
    expectedCashInHand: snapshot.expectedTotalCashInHand,
    groceriesSpent: groceriesCat?.spent ?? 0,
    groceriesLimit: groceriesCat?.limit ?? 0,
    autoImportHomeShopping: profile.autoImportHomeShopping !== false,
  };
}

export interface PlannedHomeShoppingSummary {
  neededTotal: number;
  neededPricedCount: number;
  neededUnpricedCount: number;
  boughtTotal: number;
}

export async function readPlannedHomeShoppingSummary(): Promise<PlannedHomeShoppingSummary> {
  const [shoppingRows, catalogRows] = await Promise.all([
    db.shoppingItems.toArray(),
    db.householdItems.toArray(),
  ]);
  const summary = summarizeShoppingBudget(shoppingRows, catalogRows);
  return {
    neededTotal: summary.neededTotal,
    neededPricedCount: summary.neededPricedCount,
    neededUnpricedCount: summary.neededUnpricedCount,
    boughtTotal: summary.boughtTotal,
  };
}
