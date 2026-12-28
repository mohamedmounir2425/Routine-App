import { db } from '../../db/database';
import { exportCompleteBackup, importCompleteBackup } from '../../db/backup';
import {
  computeCycleSnapshot,
  computeReconciliationDiff,
  evaluateWishlistItem,
  getCycleInfo,
} from './financeEngine';
import { parseQuickExpenseInput, type FinanceCommitment, type FinanceProfile, type FinanceTransaction, type FinanceVault } from './financeModel';
import { clearAllFinanceData, seedFinanceDemoData } from './financeDemoData';
import { distributeGameyaPayout } from './financeRepository';

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

export async function runFinanceEngineTests(): Promise<TestResult[]> {
  const results: TestResult[] = [];
  const check = (name: string, ok: boolean, detail?: string) => {
    results.push({ name, passed: ok, error: ok ? undefined : detail ?? 'Assertion failed' });
  };

  // 1. Cycle info — normal date after payday
  const c1 = getCycleInfo('2026-12-27', 25);
  check(
    'Finance cycle after payday starts on this month payday',
    c1.cycleKey === '2026-12' && c1.startDate === '2026-12-25' && c1.endDate === '2027-01-24' && c1.daysElapsed === 3,
    JSON.stringify(c1)
  );

  // 2. Cycle info — before payday rolls back to previous month
  const c2 = getCycleInfo('2026-12-10', 25);
  check(
    'Finance cycle before payday starts on previous month payday',
    c2.cycleKey === '2026-11' && c2.startDate === '2026-11-25' && c2.endDate === '2026-12-24',
    JSON.stringify(c2)
  );

  // 3. Cycle info — paydayDay=31 clamped cleanly in February (non-leap year 2026)
  const c3 = getCycleInfo('2026-02-28', 31);
  check(
    'Finance cycle clamps paydayDay 31 to Feb 28 in non-leap year',
    c3.cycleKey === '2026-02' && c3.startDate === '2026-02-28' && c3.totalDays === 31,
    JSON.stringify(c3)
  );

  // 4. Snapshot math — Safe-to-Spend, no double deduction on paid commitment or vault deposit
  const profile: FinanceProfile = {
    id: 'default',
    currency: 'ج.م',
    paydayDay: 1,
    monthlyIncome: 20000,
    incomeType: 'fixed',
    hideBalances: false,
    lastPaydaySplitCycle: '2026-12',
    isDemoMode: false,
    categoryLimits: { dining: 1500 },
    updatedAt: '2026-12-15T00:00:00.000Z',
  };
  const commitments: FinanceCommitment[] = [
    {
      id: 'cm1',
      title: 'إيجار',
      kind: 'bill',
      amount: 5000,
      dueDay: 1,
      isActive: true,
      paidCycles: ['2026-12'],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'cm2',
      title: 'جمعية',
      kind: 'gameya',
      amount: 2000,
      dueDay: 5,
      isActive: true,
      paidCycles: [],
      totalMonths: 10,
      paidMonthsCount: 3,
      myTurnMonth: 7,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ];
  const vaults: FinanceVault[] = [
    {
      id: 'v1',
      title: 'طوارئ',
      icon: '🛡️',
      currentAmount: 10000,
      targetAmount: 30000,
      monthlyTarget: 2000,
      isEmergency: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ];
  const transactions: FinanceTransaction[] = [
    {
      id: 'tx1',
      cycleKey: '2026-12',
      kind: 'expense',
      amount: 1000,
      title: 'سوبرماركت',
      categoryId: 'groceries',
      date: '2026-12-05',
      createdAt: '2026-12-05T10:00:00.000Z',
      updatedAt: '2026-12-05T10:00:00.000Z',
    },
    {
      id: 'tx2',
      cycleKey: '2026-12',
      kind: 'expense',
      amount: 1200,
      title: 'مطاعم',
      categoryId: 'dining',
      date: '2026-12-10',
      isImpulse: true,
      createdAt: '2026-12-10T10:00:00.000Z',
      updatedAt: '2026-12-10T10:00:00.000Z',
    },
    {
      id: 'tx3',
      cycleKey: '2026-12',
      kind: 'vault_deposit',
      amount: 1500,
      title: 'إيداع طوارئ',
      categoryId: 'other',
      date: '2026-12-02',
      vaultId: 'v1',
      createdAt: '2026-12-02T10:00:00.000Z',
      updatedAt: '2026-12-02T10:00:00.000Z',
    },
  ];

  const snap = computeCycleSnapshot(profile, commitments, transactions, vaults, '2026-12-15');
  // Income 20000 - commitments 7000 - reservedSavings max(2000, 1500)=2000 - variable 2200 = 8800
  check(
    'Safe-to-spend avoids double-deducting paid commitments and vault deposits',
    snap.safeToSpend === 8800 && snap.reservedSavingsTotal === 2000 && snap.variableSpent === 2200,
    `safeToSpend=${snap.safeToSpend} reserved=${snap.reservedSavingsTotal} variable=${snap.variableSpent}`
  );
  check(
    'Impulse total, daily & weekly allowance, and true savings rate are computed accurately',
    snap.impulseTotal === 1200 &&
      snap.impulseCount === 1 &&
      snap.dailyAllowance === Math.floor(8800 / snap.cycle.daysRemaining) &&
      snap.weeklyAllowance === Math.min(8800, Math.floor(8800 / Math.max(1, snap.cycle.daysRemaining / 7))) &&
      snap.gameyaSavingsMonthly === 2000 &&
      snap.trueMonthlySavings === 4000 &&
      snap.trueSavingsRatePct === 20,
    `impulse=${snap.impulseTotal} daily=${snap.dailyAllowance} weekly=${snap.weeklyAllowance} gameya=${snap.gameyaSavingsMonthly} trueRate=${snap.trueSavingsRatePct}`
  );
  check(
    'Expected total cash in hand subtracts only paid commitments + vault deposits + variable spent',
    snap.expectedTotalCashInHand === 20000 - 5000 - 1500 - 2200,
    `expectedCash=${snap.expectedTotalCashInHand}`
  );

  // 5. Reconciliation diff — both modes
  const recSpend = computeReconciliationDiff(snap, 8300, 'spendable_only');
  check(
    'Reconciliation detects missing unlogged spend in spendable_only mode',
    recSpend.adjustmentKind === 'reconcile_adjustment' && recSpend.diff === 500 && recSpend.projectedSafeToSpend === 8300,
    JSON.stringify(recSpend)
  );
  const recTotal = computeReconciliationDiff(snap, 11800, 'total_in_hand');
  check(
    'Reconciliation detects surplus in total_in_hand mode',
    recTotal.adjustmentKind === 'income' && recTotal.diff === -500 && recTotal.projectedSafeToSpend === 9300,
    JSON.stringify(recTotal)
  );
  const recExact = computeReconciliationDiff(snap, 8800, 'spendable_only');
  check('Reconciliation returns exact when balances match', recExact.adjustmentKind === 'exact', JSON.stringify(recExact));

  // 6. Quick expense Arabic parser
  const p1 = parseQuickExpenseInput('أوبر 120');
  const p2 = parseQuickExpenseInput('بلايستيشن 200');
  const p3 = parseQuickExpenseInput('زيارة والدتي 400');
  const p4 = parseQuickExpenseInput('سوبرماركت ٦٥٠ ج.م');
  check(
    'Quick expense parser extracts amount, title, and category for real-life Arabic phrases',
    p1.amount === 120 && p1.suggestedCategoryId === 'transport' &&
      p2.amount === 200 && p2.suggestedCategoryId === 'entertainment' &&
      p3.amount === 400 && p3.suggestedCategoryId === 'family' &&
      p4.amount === 650 && p4.suggestedCategoryId === 'groceries',
    JSON.stringify({ p1, p2, p3, p4 })
  );

  // 7. Wishlist affordability, cooling-off, Gam'eya backing & reward lock
  const evalSafe = evaluateWishlistItem(
    { id: 'w1', title: 'كتاب', estimatedPrice: 500, priority: 'soon', status: 'waiting', createdAt: '', updatedAt: '' },
    8000
  );
  const evalCooling = evaluateWishlistItem(
    {
      id: 'w2',
      title: 'سماعة',
      estimatedPrice: 6000,
      priority: 'soon',
      status: 'cooling',
      coolingUntil: new Date(Date.now() + 10 * 3600_000).toISOString(),
      createdAt: '',
      updatedAt: '',
    },
    8000
  );
  const evalBacked = evaluateWishlistItem(
    {
      id: 'w3',
      title: 'كيبورد ميكانيكال',
      estimatedPrice: 3000,
      priority: 'soon',
      status: 'waiting',
      rewardTrigger: 'إنهاء كورس',
      rewardUnlocked: false,
      createdAt: '',
      updatedAt: '',
    },
    1000,
    Date.now(),
    [{ commitmentId: 'g1', commitmentTitle: 'جمعية الشغل', amount: 3000, myTurnMonth: 7 }]
  );
  check(
    'Wishlist evaluation detects safe buy, cooling-off, Gam\'eya backing, and reward lock',
    evalSafe.verdict === 'safe' &&
      evalCooling.isCoolingActive &&
      evalCooling.verdict === 'tight' &&
      evalBacked.verdict === 'backed_by_gameya' &&
      evalBacked.isRewardLocked === true,
    JSON.stringify({ evalSafe, evalCooling, evalBacked })
  );

  // 8. Demo seed idempotency & Gam'eya payout backing
  await seedFinanceDemoData('2026-12-27');
  await seedFinanceDemoData('2026-12-27');
  const [seededProfile, seededCommitments, seededTx, seededVaults, seededWish] = await Promise.all([
    db.financeProfile.get('default'),
    db.financeCommitments.toArray(),
    db.financeTransactions.toArray(),
    db.financeVaults.toArray(),
    db.financeWishlist.toArray(),
  ]);
  const demoSnap = computeCycleSnapshot(seededProfile!, seededCommitments, seededTx, seededVaults, '2026-12-27');
  check(
    'Finance demo seed is idempotent with realistic user profile, Gam\'eya forced savings & backing',
    seededProfile?.isDemoMode === true &&
      seededProfile.monthlyIncome === 16000 &&
      seededCommitments.length === 5 &&
      seededTx.length === 8 &&
      seededVaults.length === 2 &&
      seededWish.length === 4 &&
      demoSnap.gameyaSavingsMonthly === 8000 &&
      demoSnap.upcomingGameyaPayoutTotal === 80000 &&
      Object.keys(demoSnap.vaultPayoutBacking).length === 2 &&
      Object.keys(demoSnap.wishlistPayoutBacking).length === 3,
    `counts: c=${seededCommitments.length} t=${seededTx.length} v=${seededVaults.length} w=${seededWish.length} gameya=${demoSnap.gameyaSavingsMonthly} payout=${demoSnap.upcomingGameyaPayoutTotal}`
  );

  // 9. Gam'eya payout distribution applies atomically to vaults and wishlist
  const distResult = await distributeGameyaPayout('fin_demo_gameya_work');
  const carVaultAfter = await db.financeVaults.get('fin_demo_vault_car');
  const bikeWishAfter = await db.financeWishlist.get('fin_demo_wish_bike');
  const gameyaAfter = await db.financeCommitments.get('fin_demo_gameya_work');
  const distAgain = await distributeGameyaPayout('fin_demo_gameya_work');
  check(
    'Gam\'eya payout distribution updates vaults & wishlist once and prevents double distribution',
    distResult.distributedCount === 5 &&
      distResult.totalDistributed === 80000 &&
      carVaultAfter?.currentAmount === 95000 &&
      bikeWishAfter?.savedAmount === 8500 &&
      gameyaAfter?.payoutReceived === true &&
      distAgain.totalDistributed === 0,
    JSON.stringify({ distResult, carAfter: carVaultAfter?.currentAmount, bikeAfter: bikeWishAfter?.savedAmount, distAgain })
  );

  // 10. Backup round-trip preserves finance tables
  const exported = await exportCompleteBackup();
  await clearAllFinanceData();
  const afterClear = await db.financeCommitments.count();
  await importCompleteBackup(exported, 'use-file');
  const afterRestore = await db.financeCommitments.count();
  check(
    'Backup export/import round-trip preserves finance tables and clear resets cleanly',
    afterClear === 0 && afterRestore === 5,
    `afterClear=${afterClear} afterRestore=${afterRestore}`
  );

  // Clean up test DB state
  await clearAllFinanceData();

  return results;
}
