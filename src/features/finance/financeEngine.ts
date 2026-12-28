import {
  getAllFinanceCategories,
  type FinanceCategoryId,
  type FinanceCommitment,
  type FinanceProfile,
  type FinanceTransaction,
  type FinanceVault,
  type FinanceWishlistItem,
} from './financeModel';

export interface CycleInfo {
  cycleKey: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  daysElapsed: number;
  daysRemaining: number;
  timeProgressPct: number;
  isCurrentCycle: boolean;
  isPastCycle: boolean;
}

export type PacingStatus = 'overspent' | 'fast' | 'watch' | 'healthy';

export interface CategoryBreakdownItem {
  categoryId: FinanceCategoryId;
  spent: number;
  limit: number;
  pctOfLimit: number | null;
  pctOfTotal: number;
  count: number;
}

export interface PayoutBackingInfo {
  commitmentId: string;
  commitmentTitle: string;
  amount: number;
  myTurnMonth?: number;
  monthsRemainingToTurn?: number;
}

export interface CycleSnapshot {
  cycle: CycleInfo;
  totalIncome: number;
  extraIncome: number;
  activeCommitments: FinanceCommitment[];
  unpaidCommitments: FinanceCommitment[];
  paidCommitments: FinanceCommitment[];
  totalCommitments: number;
  paidCommitmentsTotal: number;
  unpaidCommitmentsTotal: number;
  plannedVaultSavings: number;
  vaultDepositsTotal: number;
  reservedSavingsTotal: number;
  gameyaSavingsMonthly: number;
  trueMonthlySavings: number;
  trueSavingsRatePct: number;
  upcomingGameyaPayoutTotal: number;
  wishlistPayoutBacking: Record<string, PayoutBackingInfo[]>;
  vaultPayoutBacking: Record<string, PayoutBackingInfo[]>;
  variableSpent: number;
  spendableBudget: number;
  safeToSpend: number;
  dailyAllowance: number;
  weeklyAllowance: number;
  spentPctOfBudget: number;
  pacingStatus: PacingStatus;
  impulseTotal: number;
  impulseCount: number;
  expectedTotalCashInHand: number;
  cycleTransactions: FinanceTransaction[];
  categoryBreakdown: CategoryBreakdownItem[];
}

export interface ReconciliationPreview {
  expected: number;
  actual: number;
  diff: number;
  adjustmentKind: 'reconcile_adjustment' | 'income' | 'exact';
  projectedSafeToSpend: number;
  projectedDailyAllowance: number;
}

export interface WishlistEvaluation {
  remaining: number;
  backedAmount: number;
  backingLabelAr?: string;
  isCoolingActive: boolean;
  coolingHoursLeft: number;
  isRewardLocked: boolean;
  verdict: 'backed_by_gameya' | 'safe' | 'tight' | 'wait';
  verdictLabelAr: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
}

function makeDateStr(year: number, monthIndex0: number, day: number): string {
  const clamped = Math.max(1, Math.min(day, daysInMonth(year, monthIndex0)));
  return `${year}-${pad2(monthIndex0 + 1)}-${pad2(clamped)}`;
}

function parseDateUtcMs(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

function diffDaysUtc(startDateStr: string, endDateStr: string): number {
  const ms = parseDateUtcMs(endDateStr) - parseDateUtcMs(startDateStr);
  return Math.round(ms / 86_400_000);
}

function addDaysDateStr(dateStr: string, days: number): string {
  const dt = new Date(parseDateUtcMs(dateStr) + days * 86_400_000);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function getCycleInfo(todayStr: string, paydayDay: number): CycleInfo {
  const safePayday = Math.max(1, Math.min(31, Math.round(paydayDay || 1)));
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const todayYear = ty || new Date().getFullYear();
  const todayMonth0 = (tm || 1) - 1;
  const todayDay = td || 1;

  const thisMonthStartDay = Math.min(safePayday, daysInMonth(todayYear, todayMonth0));

  let startYear = todayYear;
  let startMonth0 = todayMonth0;
  if (todayDay < thisMonthStartDay) {
    startMonth0 -= 1;
    if (startMonth0 < 0) {
      startMonth0 = 11;
      startYear -= 1;
    }
  }

  let nextYear = startYear;
  let nextMonth0 = startMonth0 + 1;
  if (nextMonth0 > 11) {
    nextMonth0 = 0;
    nextYear += 1;
  }

  const startDate = makeDateStr(startYear, startMonth0, safePayday);
  const nextCycleStartDate = makeDateStr(nextYear, nextMonth0, safePayday);
  const endDate = addDaysDateStr(nextCycleStartDate, -1);

  const totalDays = Math.max(1, diffDaysUtc(startDate, nextCycleStartDate));
  const rawElapsed = diffDaysUtc(startDate, todayStr) + 1;
  const daysElapsed = Math.max(1, Math.min(totalDays, rawElapsed));
  const daysRemaining = Math.max(1, totalDays - daysElapsed + 1);
  const timeProgressPct = Math.min(100, Math.round((daysElapsed / totalDays) * 100));

  return {
    cycleKey: `${startYear}-${pad2(startMonth0 + 1)}`,
    startDate,
    endDate,
    totalDays,
    daysElapsed,
    daysRemaining,
    timeProgressPct,
    isCurrentCycle: true,
    isPastCycle: false,
  };
}

export function shiftCycleKey(cycleKey: string, deltaMonths: number): string {
  const [y, m] = cycleKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1 + deltaMonths, 1));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}`;
}

export function getCycleInfoForKey(
  cycleKey: string,
  paydayDay: number,
  todayStr: string
): CycleInfo {
  const current = getCycleInfo(todayStr, paydayDay);
  if (!cycleKey || cycleKey === current.cycleKey) return current;

  const safePayday = Math.max(1, Math.min(31, Math.round(paydayDay || 1)));
  const [y, m] = cycleKey.split('-').map(Number);
  const startYear = y || new Date().getFullYear();
  const startMonth0 = (m || 1) - 1;
  let nextYear = startYear;
  let nextMonth0 = startMonth0 + 1;
  if (nextMonth0 > 11) {
    nextMonth0 = 0;
    nextYear += 1;
  }

  const startDate = makeDateStr(startYear, startMonth0, safePayday);
  const nextCycleStartDate = makeDateStr(nextYear, nextMonth0, safePayday);
  const endDate = addDaysDateStr(nextCycleStartDate, -1);
  const totalDays = Math.max(1, diffDaysUtc(startDate, nextCycleStartDate));
  const isPastCycle = cycleKey < current.cycleKey;

  return {
    cycleKey: `${startYear}-${pad2(startMonth0 + 1)}`,
    startDate,
    endDate,
    totalDays,
    daysElapsed: isPastCycle ? totalDays : 0,
    daysRemaining: isPastCycle ? 0 : totalDays,
    timeProgressPct: isPastCycle ? 100 : 0,
    isCurrentCycle: false,
    isPastCycle,
  };
}

export function getCommitmentDueDateInCycle(cycle: CycleInfo, dueDay: number): string {
  const [sy, sm] = cycle.startDate.split('-').map(Number);
  const startCandidate = makeDateStr(sy, (sm || 1) - 1, dueDay);
  if (startCandidate >= cycle.startDate && startCandidate <= cycle.endDate) {
    return startCandidate;
  }
  const [ey, em] = cycle.endDate.split('-').map(Number);
  return makeDateStr(ey, (em || 1) - 1, dueDay);
}

export function computeCycleSnapshot(
  profile: FinanceProfile,
  commitments: FinanceCommitment[],
  transactions: FinanceTransaction[],
  vaults: FinanceVault[],
  todayStr: string,
  targetCycleKey?: string
): CycleSnapshot {
  const cycle = targetCycleKey
    ? getCycleInfoForKey(targetCycleKey, profile.paydayDay, todayStr)
    : getCycleInfo(todayStr, profile.paydayDay);
  const cycleTransactions = transactions
    .filter((t) => t.cycleKey === cycle.cycleKey)
    .sort((a, b) => (b.date === a.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)));

  let extraIncome = 0;
  let vaultDepositsTotal = 0;
  let variableSpent = 0;
  let impulseTotal = 0;
  let impulseCount = 0;

  const catTotals = new Map<FinanceCategoryId, { spent: number; count: number }>();

  for (const tx of cycleTransactions) {
    if (tx.kind === 'income') {
      extraIncome += tx.amount;
    } else if (tx.kind === 'vault_deposit') {
      vaultDepositsTotal += tx.amount;
    } else if (tx.kind === 'expense' || tx.kind === 'reconcile_adjustment') {
      variableSpent += tx.amount;
      if (tx.isImpulse) {
        impulseTotal += tx.amount;
        impulseCount += 1;
      }
      const prev = catTotals.get(tx.categoryId) ?? { spent: 0, count: 0 };
      catTotals.set(tx.categoryId, { spent: prev.spent + tx.amount, count: prev.count + 1 });
    }
  }

  const baseIncome = profile.cycleIncomes?.[cycle.cycleKey] ?? profile.monthlyIncome;
  const totalIncome = baseIncome + extraIncome;
  const activeCommitments = commitments
    .filter((c) => c.isActive && (!c.startCycleKey || c.startCycleKey <= cycle.cycleKey))
    .sort((a, b) => a.dueDay - b.dueDay);

  const paidCommitments = activeCommitments.filter((c) => c.paidCycles.includes(cycle.cycleKey));
  const unpaidCommitments = activeCommitments.filter((c) => !c.paidCycles.includes(cycle.cycleKey));

  const totalCommitments = activeCommitments.reduce((sum, c) => sum + c.amount, 0);
  const paidCommitmentsTotal = paidCommitments.reduce((sum, c) => sum + c.amount, 0);
  const unpaidCommitmentsTotal = totalCommitments - paidCommitmentsTotal;

  const plannedVaultSavings = vaults
    .filter((v) => !v.isArchived)
    .reduce((sum, v) => sum + v.monthlyTarget, 0);
  // Prevent double-deducting when a user actually deposits toward their monthly vault target.
  const reservedSavingsTotal = Math.max(plannedVaultSavings, vaultDepositsTotal);

  let gameyaSavingsMonthly = 0;
  let upcomingGameyaPayoutTotal = 0;
  const wishlistPayoutBacking: Record<string, PayoutBackingInfo[]> = {};
  const vaultPayoutBacking: Record<string, PayoutBackingInfo[]> = {};

  for (const c of activeCommitments) {
    if (c.kind !== 'gameya') continue;
    if (c.countsAsSavings !== false) {
      gameyaSavingsMonthly += c.amount;
    }
    if (!c.payoutReceived && (c.totalMonths ?? 0) > 0) {
      upcomingGameyaPayoutTotal += c.amount * (c.totalMonths ?? 0);
      const monthsRemainingToTurn =
        typeof c.myTurnMonth === 'number'
          ? Math.max(0, c.myTurnMonth - (c.paidMonthsCount ?? 0))
          : undefined;
      for (const alloc of c.payoutAllocations ?? []) {
        if (!alloc.targetId || alloc.amount <= 0) continue;
        const info: PayoutBackingInfo = {
          commitmentId: c.id,
          commitmentTitle: c.title,
          amount: alloc.amount,
          myTurnMonth: c.myTurnMonth,
          monthsRemainingToTurn,
        };
        if (alloc.targetType === 'wishlist') {
          (wishlistPayoutBacking[alloc.targetId] ??= []).push(info);
        } else if (alloc.targetType === 'vault') {
          (vaultPayoutBacking[alloc.targetId] ??= []).push(info);
        }
      }
    }
  }

  const trueMonthlySavings = gameyaSavingsMonthly + reservedSavingsTotal;
  const trueSavingsRatePct =
    totalIncome > 0 ? Math.min(100, Math.round((trueMonthlySavings / totalIncome) * 100)) : 0;

  const spendableBudget = Math.max(0, totalIncome - totalCommitments - reservedSavingsTotal);
  const safeToSpend = totalIncome - totalCommitments - reservedSavingsTotal - variableSpent;
  const dailyAllowance =
    !cycle.isPastCycle && safeToSpend > 0
      ? Math.floor(safeToSpend / Math.max(1, cycle.daysRemaining))
      : 0;
  const weeklyAllowance =
    !cycle.isPastCycle && safeToSpend > 0
      ? Math.min(Math.round(safeToSpend), Math.floor(safeToSpend / Math.max(1, cycle.daysRemaining / 7)))
      : 0;

  const spentPctOfBudget =
    spendableBudget > 0
      ? Math.round((variableSpent / spendableBudget) * 100)
      : variableSpent > 0
        ? 100
        : 0;

  let pacingStatus: PacingStatus = 'healthy';
  if (safeToSpend < 0 || spentPctOfBudget >= 100) {
    pacingStatus = 'overspent';
  } else if (spentPctOfBudget > cycle.timeProgressPct + 12) {
    pacingStatus = 'fast';
  } else if (spentPctOfBudget > cycle.timeProgressPct + 3) {
    pacingStatus = 'watch';
  }

  const expectedTotalCashInHand = Math.max(
    0,
    totalIncome - paidCommitmentsTotal - vaultDepositsTotal - variableSpent
  );

  const knownCategories = getAllFinanceCategories(profile.customCategories);
  const knownIds = new Set<string>(knownCategories.map((c) => c.id));
  const extraIds = Array.from(catTotals.keys()).filter((id) => !knownIds.has(id));
  const breakdownIds: FinanceCategoryId[] = [
    ...knownCategories.map((c) => c.id),
    ...extraIds,
  ];

  const categoryBreakdown: CategoryBreakdownItem[] = breakdownIds.map((categoryId) => {
    const entry = catTotals.get(categoryId) ?? { spent: 0, count: 0 };
    const limit = profile.categoryLimits[categoryId] ?? 0;
    const pctOfLimit = limit > 0 ? Math.round((entry.spent / limit) * 100) : null;
    const pctOfTotal = variableSpent > 0 ? Math.round((entry.spent / variableSpent) * 100) : 0;
    return {
      categoryId,
      spent: entry.spent,
      limit,
      pctOfLimit,
      pctOfTotal,
      count: entry.count,
    };
  })
    .filter((item) => item.spent > 0 || item.limit > 0)
    .sort((a, b) => b.spent - a.spent || b.limit - a.limit);

  return {
    cycle,
    totalIncome,
    extraIncome,
    activeCommitments,
    unpaidCommitments,
    paidCommitments,
    totalCommitments,
    paidCommitmentsTotal,
    unpaidCommitmentsTotal,
    plannedVaultSavings,
    vaultDepositsTotal,
    reservedSavingsTotal,
    gameyaSavingsMonthly,
    trueMonthlySavings,
    trueSavingsRatePct,
    upcomingGameyaPayoutTotal,
    wishlistPayoutBacking,
    vaultPayoutBacking,
    variableSpent,
    spendableBudget,
    safeToSpend,
    dailyAllowance,
    weeklyAllowance,
    spentPctOfBudget,
    pacingStatus,
    impulseTotal,
    impulseCount,
    expectedTotalCashInHand,
    cycleTransactions,
    categoryBreakdown,
  };
}

export function computeReconciliationDiff(
  snapshot: CycleSnapshot,
  actualAmount: number,
  mode: 'total_in_hand' | 'spendable_only'
): ReconciliationPreview {
  const safeActual = Number.isFinite(actualAmount) ? Math.max(0, actualAmount) : 0;
  const expected = mode === 'total_in_hand' ? snapshot.expectedTotalCashInHand : Math.max(0, snapshot.safeToSpend);
  const diff = Math.round((expected - safeActual) * 100) / 100;

  let adjustmentKind: ReconciliationPreview['adjustmentKind'] = 'exact';
  let projectedSafeToSpend = snapshot.safeToSpend;
  if (diff > 0.01) {
    adjustmentKind = 'reconcile_adjustment';
    projectedSafeToSpend = snapshot.safeToSpend - diff;
  } else if (diff < -0.01) {
    adjustmentKind = 'income';
    projectedSafeToSpend = snapshot.safeToSpend + Math.abs(diff);
  }

  const projectedDailyAllowance =
    projectedSafeToSpend > 0 ? Math.floor(projectedSafeToSpend / Math.max(1, snapshot.cycle.daysRemaining)) : 0;

  return {
    expected,
    actual: safeActual,
    diff,
    adjustmentKind,
    projectedSafeToSpend,
    projectedDailyAllowance,
  };
}

export function evaluateWishlistItem(
  item: FinanceWishlistItem,
  safeToSpend: number,
  nowMs: number = Date.now(),
  payoutBacking?: PayoutBackingInfo[]
): WishlistEvaluation {
  const remaining = Math.max(0, item.estimatedPrice - (item.savedAmount ?? 0));
  const coolingEndMs = item.coolingUntil ? new Date(item.coolingUntil).getTime() : 0;
  const isCoolingActive = item.status === 'cooling' && Number.isFinite(coolingEndMs) && coolingEndMs > nowMs;
  const coolingHoursLeft = isCoolingActive ? Math.max(1, Math.ceil((coolingEndMs - nowMs) / 3_600_000)) : 0;
  const isRewardLocked = Boolean(item.rewardTrigger?.trim() && !item.rewardUnlocked);

  const backedAmount = (payoutBacking ?? []).reduce((sum, b) => sum + b.amount, 0);
  const firstBacking = payoutBacking?.[0];
  const backingLabelAr =
    backedAmount > 0 && firstBacking
      ? `متغطي ${backedAmount.toLocaleString('en-US')} من قبض ${firstBacking.commitmentTitle}${firstBacking.myTurnMonth ? ` (دورك شهر ${firstBacking.myTurnMonth})` : ''}`
      : undefined;

  if (backedAmount >= remaining && remaining > 0) {
    return {
      remaining,
      backedAmount,
      backingLabelAr,
      isCoolingActive,
      coolingHoursLeft,
      isRewardLocked,
      verdict: 'backed_by_gameya',
      verdictLabelAr: 'متغطية بالكامل من قبض الجمعية',
    };
  }
  if (safeToSpend >= remaining && remaining <= safeToSpend * 0.45 && safeToSpend > 0) {
    return {
      remaining,
      backedAmount,
      backingLabelAr,
      isCoolingActive,
      coolingHoursLeft,
      isRewardLocked,
      verdict: 'safe',
      verdictLabelAr: 'متاح تجيبها بأمان الشهر ده',
    };
  }
  if (safeToSpend >= remaining && remaining > 0) {
    return {
      remaining,
      backedAmount,
      backingLabelAr,
      isCoolingActive,
      coolingHoursLeft,
      isRewardLocked,
      verdict: 'tight',
      verdictLabelAr: 'تقدر تجيبها بس هتضغط باقي الشهر',
    };
  }
  return {
    remaining,
    backedAmount,
    backingLabelAr,
    isCoolingActive,
    coolingHoursLeft,
    isRewardLocked,
    verdict: 'wait',
    verdictLabelAr: 'استنى الشهر الجاي أو حوّشلها في حصالة',
  };
}

export function formatMoney(amount: number, currency: string = 'ج.م', hidden: boolean = false): string {
  if (hidden) return '•••••';
  const rounded = Math.round(amount);
  const formatted = rounded.toLocaleString('en-US');
  return `${formatted} ${currency}`;
}

export interface DailyBurnupPoint {
  dayIndex: number;
  date: string;
  daySpent: number;
  cumulativeSpent: number;
  idealSpent: number;
  isFuture: boolean;
}

export function computeCycleBurnup(snapshot: CycleSnapshot): DailyBurnupPoint[] {
  const spentByDate = new Map<string, number>();
  for (const tx of snapshot.cycleTransactions) {
    if (tx.kind === 'expense' || tx.kind === 'reconcile_adjustment') {
      spentByDate.set(tx.date, (spentByDate.get(tx.date) ?? 0) + tx.amount);
    }
  }

  const totalDays = Math.max(1, snapshot.cycle.totalDays);
  const elapsed = snapshot.cycle.isPastCycle ? totalDays : snapshot.cycle.daysElapsed;
  const points: DailyBurnupPoint[] = [];
  let running = 0;

  for (let dayIndex = 1; dayIndex <= totalDays; dayIndex += 1) {
    const date = addDaysDateStr(snapshot.cycle.startDate, dayIndex - 1);
    const daySpent = spentByDate.get(date) ?? 0;
    const isFuture = dayIndex > elapsed;
    if (!isFuture) {
      running += daySpent;
    }
    const idealSpent = Math.round((snapshot.spendableBudget * dayIndex) / totalDays);
    points.push({
      dayIndex,
      date,
      daySpent: Math.round(daySpent),
      cumulativeSpent: Math.round(running),
      idealSpent,
      isFuture,
    });
  }

  return points;
}

const ARABIC_MONTH_SHORT = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
] as const;

export interface CycleHistoryPoint {
  cycleKey: string;
  labelShort: string;
  totalIncome: number;
  variableSpent: number;
  spendableBudget: number;
  trueMonthlySavings: number;
  safeToSpend: number;
  hasData: boolean;
}

export function computeCycleHistory(
  profile: FinanceProfile,
  commitments: FinanceCommitment[],
  transactions: FinanceTransaction[],
  vaults: FinanceVault[],
  todayStr: string,
  count: number = 6
): CycleHistoryPoint[] {
  const safeCount = Math.max(1, Math.min(12, Math.round(count)));
  const currentCycleKey = getCycleInfo(todayStr, profile.paydayDay).cycleKey;
  const points: CycleHistoryPoint[] = [];

  for (let i = 0; i < safeCount; i += 1) {
    const ck = shiftCycleKey(currentCycleKey, -(safeCount - 1 - i));
    const snap = computeCycleSnapshot(profile, commitments, transactions, vaults, todayStr, ck);
    const monthNum = Number(ck.split('-')[1] || 1);
    const labelShort = ARABIC_MONTH_SHORT[Math.max(0, Math.min(11, monthNum - 1))];
    const hasData =
      ck === currentCycleKey ||
      snap.cycleTransactions.length > 0 ||
      Boolean(profile.cycleIncomes?.[ck]) ||
      commitments.some((c) => c.paidCycles.includes(ck));
    points.push({
      cycleKey: ck,
      labelShort,
      totalIncome: Math.round(snap.totalIncome),
      variableSpent: Math.round(snap.variableSpent),
      spendableBudget: Math.round(snap.spendableBudget),
      trueMonthlySavings: Math.round(snap.trueMonthlySavings),
      safeToSpend: Math.round(snap.safeToSpend),
      hasData,
    });
  }

  const firstWithData = points.findIndex((p) => p.hasData);
  return firstWithData > 0 ? points.slice(firstWithData) : points;
}
