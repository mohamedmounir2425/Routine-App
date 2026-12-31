import { db } from '../../db/database';
import { getLocalDateString } from '../../utils/dateUtils';
import { getCommitmentDueDateInCycle, getCycleInfo, type ReconciliationPreview } from './financeEngine';
import {
  createEmptyFinanceProfile,
  type CustomFinanceCategory,
  type CustomFinanceCategoryIconKey,
  type FinanceCategoryId,
  type FinanceCommitment,
  type FinancePaymentMethod,
  type FinanceProfile,
  type FinanceTransaction,
  type FinanceTransactionSourceType,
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

async function notifyLinkedPlan(vault: FinanceVault, currency?: string): Promise<void> {
  if (!vault.linkedPlanId) return;
  try {
    const { syncVaultToLinkedPlan } = await import('../../db/financeBridge');
    await syncVaultToLinkedPlan(vault, currency);
  } catch {
    // non-fatal
  }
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

export async function addCustomFinanceCategory(input: {
  labelAr: string;
  iconKey: CustomFinanceCategoryIconKey;
}): Promise<CustomFinanceCategory> {
  const labelAr = input.labelAr.trim();
  if (!labelAr) {
    throw new Error('Category label cannot be empty');
  }
  const current = await getOrCreateFinanceProfile();
  const newCategory: CustomFinanceCategory = {
    id: `custom_cat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    labelAr,
    iconKey: input.iconKey,
  };
  await updateFinanceProfile({
    customCategories: [...(current.customCategories ?? []), newCategory],
  });
  return newCategory;
}

export async function deleteCustomFinanceCategory(id: string): Promise<void> {
  const current = await getOrCreateFinanceProfile();
  const nextCategories = (current.customCategories ?? []).filter((c) => c.id !== id);
  const nextLimits = { ...current.categoryLimits };
  if (id in nextLimits) {
    delete nextLimits[id];
  }
  await updateFinanceProfile({
    customCategories: nextCategories,
    categoryLimits: nextLimits,
  });
}

export async function runPaydaySplit(params: {
  monthlyIncome: number;
  incomeType: 'fixed' | 'variable';
  paydayDay: number;
  todayStr?: string;
}): Promise<FinanceProfile> {
  const todayStr = params.todayStr ?? getLocalDateString();
  const cleanIncome = Math.max(0, Math.round(params.monthlyIncome));
  const cleanPayday = Math.max(1, Math.min(31, Math.round(params.paydayDay)));
  const cycle = getCycleInfo(todayStr, cleanPayday);
  const current = await getOrCreateFinanceProfile();
  return updateFinanceProfile({
    monthlyIncome: cleanIncome,
    incomeType: params.incomeType,
    paydayDay: cleanPayday,
    lastPaydaySplitCycle: cycle.cycleKey,
    cycleIncomes: { ...(current.cycleIncomes ?? {}), [cycle.cycleKey]: cleanIncome },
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
  sourceType?: FinanceTransactionSourceType;
  sourceId?: string | null;
  operationId?: string | null;
  paymentMethod?: FinancePaymentMethod | null;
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
    sourceType: input.sourceType ?? 'manual',
    sourceId: input.sourceId ?? null,
    operationId: input.operationId ?? null,
    paymentMethod: input.paymentMethod ?? null,
    notes: input.notes?.trim() || undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await db.financeTransactions.put(tx);
  return tx;
}

export async function updateFinanceTransaction(
  id: string,
  patch: {
    kind?: FinanceTransaction['kind'];
    amount?: number;
    title?: string;
    categoryId?: FinanceCategoryId;
    date?: string;
    isImpulse?: boolean;
    paymentMethod?: FinancePaymentMethod | null;
    notes?: string;
  }
): Promise<FinanceTransaction | null> {
  const existing = await db.financeTransactions.get(id);
  if (!existing) return null;
  const profile = await getOrCreateFinanceProfile();
  const nextDate = patch.date || existing.date;
  const cycle = getCycleInfo(nextDate, profile.paydayDay);
  const updated: FinanceTransaction = {
    ...existing,
    kind: patch.kind ?? existing.kind,
    amount:
      patch.amount !== undefined
        ? Math.max(0, Math.round(patch.amount * 100) / 100)
        : existing.amount,
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    categoryId: patch.categoryId ?? existing.categoryId,
    date: nextDate,
    cycleKey: cycle.cycleKey,
    isImpulse: patch.isImpulse !== undefined ? Boolean(patch.isImpulse) : existing.isImpulse,
    paymentMethod:
      patch.paymentMethod !== undefined ? patch.paymentMethod : (existing.paymentMethod ?? null),
    notes: patch.notes !== undefined ? patch.notes.trim() || undefined : existing.notes,
    updatedAt: new Date().toISOString(),
  };
  await db.financeTransactions.put(updated);
  return updated;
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
    sourceType: 'reconcile',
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
    remindInToday: input.remindInToday ?? existing?.remindInToday ?? true,
    startCycleKey: input.startCycleKey ?? existing?.startCycleKey ?? null,
    payoutCycleKey: input.payoutCycleKey ?? existing?.payoutCycleKey ?? null,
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
  commitmentId: string,
  todayStr: string = getLocalDateString()
): Promise<{ distributedCount: number; totalDistributed: number }> {
  const nowIso = new Date().toISOString();
  const profile = await getOrCreateFinanceProfile();
  const cycle = getCycleInfo(todayStr, profile.paydayDay);
  const updatedVaults: FinanceVault[] = [];

  const result = await db.transaction(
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
            const nextVault: FinanceVault = {
              ...vault,
              currentAmount: vault.currentAmount + cleanAmount,
              updatedAt: nowIso,
            };
            await db.financeVaults.put(nextVault);
            updatedVaults.push(nextVault);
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
        payoutCycleKey: cycle.cycleKey,
        updatedAt: nowIso,
      });

      return { distributedCount, totalDistributed };
    }
  );

  for (const v of updatedVaults) {
    await notifyLinkedPlan(v, profile.currency);
  }
  return result;
}

async function clearLinkedVaultOnGoalTargets(vaultId: string): Promise<void> {
  try {
    const targets = await db.goalTargets.filter((t) => t.linkedVaultId === vaultId).toArray();
    if (targets.length === 0) return;
    const now = new Date().toISOString();
    const updated = targets.map((t) => ({ ...t, linkedVaultId: undefined, updatedAt: now }));
    await db.goalTargets.bulkPut(updated);
    const { isSupabaseConfigured, supabase } = await import('../../lib/supabase');
    if (isSupabaseConfigured()) {
      const { syncSingleGoalTarget } = await import('../../db/syncEngine');
      void supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) updated.forEach((t) => void syncSingleGoalTarget(session.user.id, t));
      });
    }
  } catch {
    // non-fatal
  }
}

export async function upsertFinanceVault(
  input: Omit<FinanceVault, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<FinanceVault> {
  const nowIso = new Date().toISOString();
  const profile = await getOrCreateFinanceProfile();
  const existing = input.id ? await db.financeVaults.get(input.id) : undefined;
  const vault: FinanceVault = {
    ...input,
    id: existing?.id ?? input.id ?? genId('fvlt'),
    title: input.title.trim(),
    currentAmount: Math.max(0, Math.round(input.currentAmount)),
    targetAmount: Math.max(0, Math.round(input.targetAmount)),
    monthlyTarget: Math.max(0, Math.round(input.monthlyTarget)),
    linkedPlanId: input.linkedPlanId !== undefined ? input.linkedPlanId : (existing?.linkedPlanId ?? null),
    isArchived: input.isArchived !== undefined ? input.isArchived : (existing?.isArchived ?? false),
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.financeVaults.put(vault);
  if (existing?.linkedPlanId && existing.linkedPlanId !== vault.linkedPlanId) {
    await clearLinkedVaultOnGoalTargets(vault.id);
  }
  await notifyLinkedPlan(vault, profile.currency);
  return vault;
}

export async function depositToVault(
  vaultId: string,
  amount: number,
  todayStr: string = getLocalDateString()
): Promise<void> {
  const cleanAmount = Math.max(0, Math.round(amount));
  if (cleanAmount <= 0) return;
  const vault = await db.financeVaults.get(vaultId);
  if (!vault) return;
  const profile = await getOrCreateFinanceProfile();
  const nowIso = new Date().toISOString();
  const nextVault: FinanceVault = {
    ...vault,
    currentAmount: vault.currentAmount + cleanAmount,
    updatedAt: nowIso,
  };
  await db.financeVaults.put(nextVault);
  await addFinanceTransaction({
    kind: 'vault_deposit',
    amount: cleanAmount,
    title: `إيداع في ${vault.title}`,
    categoryId: 'other',
    date: todayStr,
    vaultId: vault.id,
    sourceType: 'vault_deposit',
    sourceId: vault.id,
  });
  await notifyLinkedPlan(nextVault, profile.currency);
}

export async function deleteFinanceVault(id: string): Promise<void> {
  await clearLinkedVaultOnGoalTargets(id);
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
    linkedPlanId: input.linkedPlanId !== undefined ? input.linkedPlanId : (existing?.linkedPlanId ?? null),
    linkedMilestoneId:
      input.linkedMilestoneId !== undefined ? input.linkedMilestoneId : (existing?.linkedMilestoneId ?? null),
    linkedRewardId:
      input.linkedRewardId !== undefined ? input.linkedRewardId : (existing?.linkedRewardId ?? null),
    purchasedTransactionId:
      input.purchasedTransactionId !== undefined
        ? input.purchasedTransactionId
        : (existing?.purchasedTransactionId ?? null),
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
  await db.financeWishlist.put(item);
  return item;
}

export async function markWishlistBought(
  id: string,
  logAsExpense: boolean,
  todayStr: string = getLocalDateString()
): Promise<void> {
  const item = await db.financeWishlist.get(id);
  if (!item) return;
  let purchasedTransactionId: string | null = item.purchasedTransactionId ?? null;
  if (logAsExpense && item.estimatedPrice > 0) {
    const tx = await addFinanceTransaction({
      kind: 'expense',
      amount: item.estimatedPrice,
      title: item.title,
      categoryId: 'shopping',
      date: todayStr,
      sourceType: 'wishlist',
      sourceId: item.id,
      notes: 'من قائمة "عايز أجيبه"',
    });
    purchasedTransactionId = tx.id;
  }
  await db.financeWishlist.put({
    ...item,
    status: 'bought',
    coolingUntil: null,
    purchasedTransactionId,
    updatedAt: new Date().toISOString(),
  });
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

export interface DueFinanceCommitment {
  commitment: FinanceCommitment;
  cycleKey: string;
  dueDate: string;
  daysUntilDue: number;
  isPaid: boolean;
  currency: string;
  hideBalances: boolean;
}

function diffDaysUtc(fromDateStr: string, toDateStr: string): number {
  const [fy, fm, fd] = fromDateStr.split('-').map(Number);
  const [ty, tm, td] = toDateStr.split('-').map(Number);
  const fromMs = Date.UTC(fy || 2026, (fm || 1) - 1, fd || 1);
  const toMs = Date.UTC(ty || 2026, (tm || 1) - 1, td || 1);
  return Math.round((toMs - fromMs) / 86_400_000);
}

export async function getDueFinanceCommitmentsForDate(
  dateStr: string = getLocalDateString()
): Promise<DueFinanceCommitment[]> {
  const [profile, commitments] = await Promise.all([
    db.financeProfile.get('default'),
    db.financeCommitments.toArray(),
  ]);
  const activeProfile = profile ?? createEmptyFinanceProfile();
  const cycle = getCycleInfo(dateStr, activeProfile.paydayDay);
  const results: DueFinanceCommitment[] = [];

  for (const commitment of commitments) {
    if (!commitment.isActive) continue;
    if (commitment.remindInToday === false) continue;
    if (commitment.startCycleKey && commitment.startCycleKey > cycle.cycleKey) continue;

    const dueDate = getCommitmentDueDateInCycle(cycle, commitment.dueDay);
    const daysUntilDue = diffDaysUtc(dateStr, dueDate);
    const isPaid = commitment.paidCycles.includes(cycle.cycleKey);

    if ((!isPaid && daysUntilDue <= 3) || (isPaid && daysUntilDue === 0)) {
      results.push({
        commitment,
        cycleKey: cycle.cycleKey,
        dueDate,
        daysUntilDue,
        isPaid,
        currency: activeProfile.currency,
        hideBalances: activeProfile.hideBalances,
      });
    }
  }

  return results.sort((a, b) => Number(a.isPaid) - Number(b.isPaid) || a.daysUntilDue - b.daysUntilDue);
}
