import { db } from '../../db/database';
import { getLocalDateString } from '../../utils/dateUtils';
import { getCycleInfo, type ReconciliationPreview } from './financeEngine';
import {
  createEmptyFinanceProfile,
  type FinanceCategoryId,
  type FinanceCommitment,
  type FinanceProfile,
  type FinanceTransaction,
  type FinanceVault,
  type FinanceWishlistItem,
  type GameyaAllocation,
} from './financeModel';

function genId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function getOrCreateFinanceProfile(): Promise<FinanceProfile> {
  const existing = await db.financeProfile.get('default');
  if (existing) return existing;
  const fresh = createEmptyFinanceProfile();
  await db.financeProfile.put(fresh);
  return fresh;
}

export async function updateFinanceProfile(partial: Partial<Omit<FinanceProfile, 'id'>>): Promise<FinanceProfile> {
  const current = await getOrCreateFinanceProfile();
  const updated: FinanceProfile = {
    ...current,
    ...partial,
    id: 'default',
    updatedAt: new Date().toISOString(),
  };
  await db.financeProfile.put(updated);
  return updated;
}

export async function setCategoryBudgetLimit(categoryId: FinanceCategoryId, limit: number): Promise<void> {
  const current = await getOrCreateFinanceProfile();
  const nextLimits = { ...current.categoryLimits };
  if (limit > 0 && Number.isFinite(limit)) {
    nextLimits[categoryId] = Math.round(limit);
  } else {
    delete nextLimits[categoryId];
  }
  await updateFinanceProfile({ categoryLimits: nextLimits });
}

export async function runPaydaySplit(params: {
  monthlyIncome: number;
  incomeType: 'fixed' | 'variable';
  paydayDay: number;
  todayStr?: string;
}): Promise<FinanceProfile> {
  const todayStr = params.todayStr ?? getLocalDateString();
  const cycle = getCycleInfo(todayStr, params.paydayDay);
  return updateFinanceProfile({
    monthlyIncome: Math.max(0, Math.round(params.monthlyIncome)),
    incomeType: params.incomeType,
    paydayDay: Math.max(1, Math.min(31, Math.round(params.paydayDay))),
    lastPaydaySplitCycle: cycle.cycleKey,
    isDemoMode: false,
  });
}

export async function addFinanceTransaction(input: {
  kind: FinanceTransaction['kind'];
  amount: number;
  title: string;
  categoryId: FinanceCategoryId;
  date?: string;
  isImpulse?: boolean;
  commitmentId?: string | null;
  vaultId?: string | null;
  notes?: string;
}): Promise<FinanceTransaction> {
  const profile = await getOrCreateFinanceProfile();
  const date = input.date || getLocalDateString();
  const cycle = getCycleInfo(date, profile.paydayDay);
  const nowIso = new Date().toISOString();
  const tx: FinanceTransaction = {
    id: genId('ftx'),
    cycleKey: cycle.cycleKey,
    kind: input.kind,
    amount: Math.max(0, Math.round(input.amount * 100) / 100),
    title: input.title.trim(),
    categoryId: input.categoryId,
    date,
    isImpulse: Boolean(input.isImpulse),
    commitmentId: input.commitmentId ?? null,
    vaultId: input.vaultId ?? null,
    notes: input.notes?.trim() || undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await db.financeTransactions.put(tx);
  return tx;
}

export async function deleteFinanceTransaction(id: string): Promise<void> {
  await db.financeTransactions.delete(id);
}

export async function applyBalanceReconciliation(
  preview: ReconciliationPreview,
  todayStr: string = getLocalDateString()
): Promise<FinanceTransaction | null> {
  if (preview.adjustmentKind === 'exact' || Math.abs(preview.diff) < 0.01) {
    return null;
  }
  const absDiff = Math.abs(preview.diff);
  const isSpend = preview.adjustmentKind === 'reconcile_adjustment';
  return addFinanceTransaction({
    kind: preview.adjustmentKind,
    amount: absDiff,
    title: isSpend ? 'تحديث رصيد (مصروف غير مصنف)' : 'تحديث رصيد (فائض / دخل إضافي)',
    categoryId: 'other',
    date: todayStr,
    notes: `المتوقع: ${Math.round(preview.expected)} ← الفعلي: ${Math.round(preview.actual)}`,
  });
}

export async function upsertFinanceCommitment(
  input: Omit<FinanceCommitment, 'id' | 'createdAt' | 'updatedAt' | 'paidCycles'> & {
    id?: string;
    paidCycles?: string[];
  }
): Promise<FinanceCommitment> {
  const nowIso = new Date().toISOString();
  const existing = input.id ? await db.financeCommitments.get(input.id) : undefined;
  const item: FinanceCommitment = {
    ...input,
    id: existing?.id ?? input.id ?? genId('fcm'),
    title: input.title.trim(),
    amount: Math.max(0, Math.round(input.amount)),
    dueDay: Math.max(1, Math.min(31, Math.round(input.dueDay))),
    paidCycles: input.paidCycles ?? existing?.paidCycles ?? [],
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.financeCommitments.put(item);
  return item;
}

export async function toggleCommitmentPaid(id: string, cycleKey: string): Promise<boolean> {
  const item = await db.financeCommitments.get(id);
  if (!item) return false;
  const alreadyPaid = item.paidCycles.includes(cycleKey);
  const nextPaidCycles = alreadyPaid
    ? item.paidCycles.filter((c) => c !== cycleKey)
    : [...item.paidCycles, cycleKey];

  let paidMonthsCount = item.paidMonthsCount;
  let remainingMonths = item.remainingMonths;

  if (item.kind === 'gameya' && typeof paidMonthsCount === 'number') {
    paidMonthsCount = alreadyPaid
      ? Math.max(0, paidMonthsCount - 1)
      : Math.min(item.totalMonths ?? paidMonthsCount + 1, paidMonthsCount + 1);
  }
  if (item.kind === 'installment' && typeof remainingMonths === 'number') {
    remainingMonths = alreadyPaid
      ? Math.min(item.totalInstallments ?? remainingMonths + 1, remainingMonths + 1)
      : Math.max(0, remainingMonths - 1);
  }

  await db.financeCommitments.put({
    ...item,
    paidCycles: nextPaidCycles,
    paidMonthsCount,
    remainingMonths,
    updatedAt: new Date().toISOString(),
  });
  return !alreadyPaid;
}

export async function deleteFinanceCommitment(id: string): Promise<void> {
  await db.financeCommitments.delete(id);
}

export async function updateCommitmentPayoutAllocations(
  commitmentId: string,
  allocations: GameyaAllocation[]
): Promise<void> {
  const item = await db.financeCommitments.get(commitmentId);
  if (!item) return;
  await db.financeCommitments.put({
    ...item,
    payoutAllocations: allocations.map((a) => ({
      ...a,
      amount: Math.max(0, Math.round(a.amount)),
    })),
    updatedAt: new Date().toISOString(),
  });
}

export async function distributeGameyaPayout(
  commitmentId: string
): Promise<{ distributedCount: number; totalDistributed: number }> {
  const nowIso = new Date().toISOString();
  return db.transaction(
    'rw',
    [db.financeCommitments, db.financeVaults, db.financeWishlist],
    async () => {
      const commitment = await db.financeCommitments.get(commitmentId);
      if (!commitment || commitment.payoutReceived) {
        return { distributedCount: 0, totalDistributed: 0 };
      }
      let distributedCount = 0;
      let totalDistributed = 0;

      for (const alloc of commitment.payoutAllocations ?? []) {
        const cleanAmount = Math.max(0, Math.round(alloc.amount));
        if (cleanAmount <= 0) continue;

        if (alloc.targetType === 'vault' && alloc.targetId) {
          const vault = await db.financeVaults.get(alloc.targetId);
          if (vault) {
            await db.financeVaults.put({
              ...vault,
              currentAmount: vault.currentAmount + cleanAmount,
              updatedAt: nowIso,
            });
            distributedCount += 1;
            totalDistributed += cleanAmount;
          }
        } else if (alloc.targetType === 'wishlist' && alloc.targetId) {
          const wish = await db.financeWishlist.get(alloc.targetId);
          if (wish) {
            await db.financeWishlist.put({
              ...wish,
              savedAmount: (wish.savedAmount ?? 0) + cleanAmount,
              updatedAt: nowIso,
            });
            distributedCount += 1;
            totalDistributed += cleanAmount;
          }
        }
      }

      await db.financeCommitments.put({
        ...commitment,
        payoutReceived: true,
        updatedAt: nowIso,
      });

      return { distributedCount, totalDistributed };
    }
  );
}

export async function upsertFinanceVault(
  input: Omit<FinanceVault, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<FinanceVault> {
  const nowIso = new Date().toISOString();
  const existing = input.id ? await db.financeVaults.get(input.id) : undefined;
  const vault: FinanceVault = {
    ...input,
    id: existing?.id ?? input.id ?? genId('fvlt'),
    title: input.title.trim(),
    currentAmount: Math.max(0, Math.round(input.currentAmount)),
    targetAmount: Math.max(0, Math.round(input.targetAmount)),
    monthlyTarget: Math.max(0, Math.round(input.monthlyTarget)),
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.financeVaults.put(vault);
  return vault;
}

export async function depositToVault(vaultId: string, amount: number, todayStr: string = getLocalDateString()): Promise<void> {
  const cleanAmount = Math.max(0, Math.round(amount));
  if (cleanAmount <= 0) return;
  const vault = await db.financeVaults.get(vaultId);
  if (!vault) return;
  const nowIso = new Date().toISOString();
  await db.financeVaults.put({
    ...vault,
    currentAmount: vault.currentAmount + cleanAmount,
    updatedAt: nowIso,
  });
  await addFinanceTransaction({
    kind: 'vault_deposit',
    amount: cleanAmount,
    title: `إيداع في ${vault.title}`,
    categoryId: 'other',
    date: todayStr,
    vaultId: vault.id,
  });
}

export async function deleteFinanceVault(id: string): Promise<void> {
  await db.financeVaults.delete(id);
}

export async function upsertWishlistItem(
  input: Omit<FinanceWishlistItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<FinanceWishlistItem> {
  const nowIso = new Date().toISOString();
  const existing = input.id ? await db.financeWishlist.get(input.id) : undefined;
  const item: FinanceWishlistItem = {
    ...input,
    id: existing?.id ?? input.id ?? genId('fwsh'),
    title: input.title.trim(),
    estimatedPrice: Math.max(0, Math.round(input.estimatedPrice)),
    savedAmount: input.savedAmount !== undefined ? Math.max(0, Math.round(input.savedAmount)) : undefined,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.financeWishlist.put(item);
  return item;
}

export async function markWishlistBought(id: string, logAsExpense: boolean, todayStr: string = getLocalDateString()): Promise<void> {
  const item = await db.financeWishlist.get(id);
  if (!item) return;
  await db.financeWishlist.put({
    ...item,
    status: 'bought',
    coolingUntil: null,
    updatedAt: new Date().toISOString(),
  });
  if (logAsExpense && item.estimatedPrice > 0) {
    await addFinanceTransaction({
      kind: 'expense',
      amount: item.estimatedPrice,
      title: item.title,
      categoryId: 'shopping',
      date: todayStr,
      notes: 'من قائمة "عايز أجيبه"',
    });
  }
}

export async function markWishlistSkipped(id: string): Promise<void> {
  const item = await db.financeWishlist.get(id);
  if (!item) return;
  await db.financeWishlist.put({
    ...item,
    status: 'skipped',
    coolingUntil: null,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteWishlistItem(id: string): Promise<void> {
  await db.financeWishlist.delete(id);
}

export async function toggleWishlistRewardUnlocked(id: string): Promise<boolean> {
  const item = await db.financeWishlist.get(id);
  if (!item) return false;
  const next = !item.rewardUnlocked;
  await db.financeWishlist.put({
    ...item,
    rewardUnlocked: next,
    updatedAt: new Date().toISOString(),
  });
  return next;
}
