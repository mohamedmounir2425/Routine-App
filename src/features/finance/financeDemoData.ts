import { db } from '../../db/database';
import { workspaceStorage } from '../../db/workspaceScope';
import { addDaysToLocalDate, getLocalDateString } from '../../utils/dateUtils';
import { getCycleInfo, getCycleInfoForKey, shiftCycleKey } from './financeEngine';
import {
  DEFAULT_QUICK_PRESETS,
  createEmptyFinanceProfile,
  type FinanceCommitment,
  type FinanceProfile,
  type FinanceTransaction,
  type FinanceVault,
  type FinanceWishlistItem,
} from './financeModel';

export const FINANCE_DEMO_OPT_OUT_KEY = 'lifeos_finance_demo_cleared_v1';
const DEMO_PREFIX = 'fin_demo_';

function dayOfMonthFromDateStr(dateStr: string): number {
  const day = Number(dateStr.split('-')[2] || 1);
  return Math.max(1, Math.min(28, day));
}

export async function seedFinanceDemoData(todayStr: string = getLocalDateString()): Promise<void> {
  const nowIso = new Date().toISOString();
  // Anchor payday 12 days ago so the user always sees ~40% elapsed in the cycle.
  const startRefDate = addDaysToLocalDate(todayStr, -12);
  const paydayDay = dayOfMonthFromDateStr(startRefDate);
  const cycle = getCycleInfo(todayStr, paydayDay);
  const prev1Key = shiftCycleKey(cycle.cycleKey, -1);
  const prev2Key = shiftCycleKey(cycle.cycleKey, -2);
  const prev1Info = getCycleInfoForKey(prev1Key, paydayDay, todayStr);
  const prev2Info = getCycleInfoForKey(prev2Key, paydayDay, todayStr);

  const profile: FinanceProfile = {
    id: 'default',
    currency: 'ج.م',
    paydayDay,
    monthlyIncome: 16000,
    incomeType: 'fixed',
    hideBalances: false,
    lastPaydaySplitCycle: cycle.cycleKey,
    isDemoMode: true,
    quickPresets: DEFAULT_QUICK_PRESETS,
    cycleIncomes: {
      [prev2Key]: 15500,
      [prev1Key]: 16000,
      [cycle.cycleKey]: 16000,
    },
    categoryLimits: {
      groceries: 2800,
      family: 1000,
      transport: 900,
      entertainment: 600,
      dining: 700,
    },
    updatedAt: nowIso,
  };

  const dueSoonDay = dayOfMonthFromDateStr(addDaysToLocalDate(todayStr, 3));
  const dueLaterDay = dayOfMonthFromDateStr(addDaysToLocalDate(todayStr, 6));
  const dueEndDay = dayOfMonthFromDateStr(addDaysToLocalDate(todayStr, 10));

  const carVaultId = `${DEMO_PREFIX}vault_car`;
  const emergencyVaultId = `${DEMO_PREFIX}vault_emergency`;
  const keyboardWishId = `${DEMO_PREFIX}wish_keyboard`;
  const deskWishId = `${DEMO_PREFIX}wish_desk`;
  const bikeWishId = `${DEMO_PREFIX}wish_bike`;
  const headphonesWishId = `${DEMO_PREFIX}wish_headphones`;

  const vaults: FinanceVault[] = [
    {
      id: carVaultId,
      title: 'صندوق شراء العربية',
      icon: '🚗',
      currentAmount: 35000,
      targetAmount: 200000,
      monthlyTarget: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: emergencyVaultId,
      title: 'صندوق الطوارئ والأمان',
      icon: '🛡️',
      currentAmount: 12000,
      targetAmount: 30000,
      monthlyTarget: 500,
      isEmergency: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const coolingUntil = new Date(Date.now() + 36 * 3600_000).toISOString();
  const wishlist: FinanceWishlistItem[] = [
    {
      id: keyboardWishId,
      title: 'كيبورد ميكانيكال للشغل',
      estimatedPrice: 3000,
      tier: 'quick_reward',
      priority: 'soon',
      status: 'waiting',
      rewardTrigger: 'مكافأة لما أخلص ميزة مهمة أو كورس',
      rewardUnlocked: false,
      notes: 'هيسهل الكتابة ويفرق في راحة الشغل اليومي',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: deskWishId,
      title: 'ترابيزة مكتب مريحة',
      estimatedPrice: 3500,
      tier: 'quick_reward',
      priority: 'soon',
      status: 'waiting',
      rewardTrigger: 'مكافأة تنظيم روتين الشغل',
      rewardUnlocked: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: bikeWishId,
      title: 'عجلة للمشاوير والرياضة',
      estimatedPrice: 8500,
      tier: 'medium_goal',
      priority: 'must',
      status: 'waiting',
      savedAmount: 1500,
      rewardTrigger: 'مكافأة الالتزام بالرياضة شهر كامل',
      rewardUnlocked: false,
      notes: 'للمسجد والمشاوير القريبة والرياضة الخفيفة',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: headphonesWishId,
      title: 'سماعة لاسلكية للشغل',
      estimatedPrice: 1600,
      tier: 'quick_reward',
      priority: 'later',
      status: 'cooling',
      coolingUntil,
      notes: 'بفكر فيها 48 ساعة قبل القرار',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  // Total commitments = 9,250 EGP (8,000 forced savings via Gam'eya + 1,250 household utilities)
  const commitments: FinanceCommitment[] = [
    {
      id: `${DEMO_PREFIX}gameya_work`,
      title: 'جمعية الشغل',
      kind: 'gameya',
      amount: 8000,
      dueDay: paydayDay,
      isActive: true,
      paidCycles: [prev2Key, prev1Key, cycle.cycleKey],
      totalMonths: 10,
      paidMonthsCount: 4,
      myTurnMonth: 7,
      organizer: 'أحمد - الشركة',
      countsAsSavings: true,
      payoutReceived: false,
      payoutAllocations: [
        { id: 'ga_1', targetType: 'vault', targetId: carVaultId, label: 'صندوق شراء العربية', amount: 60000 },
        { id: 'ga_2', targetType: 'wishlist', targetId: bikeWishId, label: 'باقي تمن العجلة', amount: 7000 },
        { id: 'ga_3', targetType: 'wishlist', targetId: deskWishId, label: 'ترابيزة مكتب مريحة', amount: 3500 },
        { id: 'ga_4', targetType: 'wishlist', targetId: keyboardWishId, label: 'كيبورد ميكانيكال للشغل', amount: 3000 },
        { id: 'ga_5', targetType: 'vault', targetId: emergencyVaultId, label: 'دعم صندوق الطوارئ', amount: 6500 },
      ],
      notes: 'ادخار إجباري 50% من المرتب — كل قبضها متخطط للأهداف',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_PREFIX}bill_elec`,
      title: 'فاتورة الكهرباء',
      kind: 'bill',
      amount: 450,
      dueDay: Math.min(28, paydayDay + 1),
      isActive: true,
      paidCycles: [prev2Key, prev1Key, cycle.cycleKey],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_PREFIX}bill_internet`,
      title: 'فاتورة الإنترنت المنزلي',
      kind: 'bill',
      amount: 380,
      dueDay: dueSoonDay,
      isActive: true,
      paidCycles: [prev2Key, prev1Key],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_PREFIX}bill_gas`,
      title: 'فاتورة الغاز',
      kind: 'bill',
      amount: 220,
      dueDay: dueLaterDay,
      isActive: true,
      paidCycles: [prev2Key, prev1Key],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `${DEMO_PREFIX}bill_water`,
      title: 'فاتورة المياه',
      kind: 'bill',
      amount: 200,
      dueDay: dueEndDay,
      isActive: true,
      paidCycles: [prev2Key, prev1Key],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  // Total variable spent = 3,180 EGP across groceries, family visits, uber/transport, PlayStation, and dining
  const txDefs: Array<{
    id: string;
    daysAgo: number;
    amount: number;
    title: string;
    categoryId: FinanceTransaction['categoryId'];
    isImpulse?: boolean;
  }> = [
    { id: 't1', daysAgo: 10, amount: 1150, title: 'سوبرماركت وطلبات البيت', categoryId: 'groceries' },
    { id: 't2', daysAgo: 8, amount: 420, title: 'زيارة والدتي (حلويات وفاكهة)', categoryId: 'family' },
    { id: 't3', daysAgo: 7, amount: 310, title: 'أوبر ومشاوير الشغل', categoryId: 'transport' },
    { id: 't4', daysAgo: 6, amount: 220, title: 'بلايستيشن وخروجة مع الصحاب', categoryId: 'entertainment' },
    { id: 't5', daysAgo: 5, amount: 360, title: 'زيارة حماتي ومشوار العيلة', categoryId: 'family' },
    { id: 't6', daysAgo: 3, amount: 440, title: 'خضار وفاكهة ولحوم', categoryId: 'groceries' },
    { id: 't7', daysAgo: 2, amount: 160, title: 'أوبر رايح جاي', categoryId: 'transport' },
    { id: 't8', daysAgo: 1, amount: 120, title: 'قهوة ودليفري سريع', categoryId: 'dining', isImpulse: true },
  ];

  const currentTransactions: FinanceTransaction[] = txDefs.map((item, idx) => ({
    id: `${DEMO_PREFIX}${item.id}`,
    cycleKey: cycle.cycleKey,
    kind: 'expense',
    amount: item.amount,
    title: item.title,
    categoryId: item.categoryId,
    date: addDaysToLocalDate(todayStr, -item.daysAgo),
    isImpulse: item.isImpulse,
    createdAt: new Date(Date.now() - (txDefs.length - idx) * 3600_000).toISOString(),
    updatedAt: nowIso,
  }));

  // 2 historical cycles so cycle comparison chart works immediately out of the box.
  const prev1Defs: Array<{
    id: string;
    dayOffset: number;
    amount: number;
    title: string;
    categoryId: FinanceTransaction['categoryId'];
    isImpulse?: boolean;
  }> = [
    { id: 'p1_1', dayOffset: 2, amount: 1850, title: 'سوبرماركت وطلبات الشهر', categoryId: 'groceries' },
    { id: 'p1_2', dayOffset: 6, amount: 880, title: 'زيارات العيلة وهدايا', categoryId: 'family' },
    { id: 'p1_3', dayOffset: 10, amount: 740, title: 'أوبر ومواصلات الشغل', categoryId: 'transport' },
    { id: 'p1_4', dayOffset: 14, amount: 460, title: 'بلايستيشن وخروجة ويك إند', categoryId: 'entertainment' },
    { id: 'p1_5', dayOffset: 19, amount: 650, title: 'دليفري وكافيهات', categoryId: 'dining', isImpulse: true },
    { id: 'p1_6', dayOffset: 24, amount: 1100, title: 'تيشيرت ومستلزمات شخصية', categoryId: 'shopping' },
  ];

  const prev2Defs: Array<{
    id: string;
    dayOffset: number;
    amount: number;
    title: string;
    categoryId: FinanceTransaction['categoryId'];
    isImpulse?: boolean;
  }> = [
    { id: 'p2_1', dayOffset: 2, amount: 2100, title: 'طلبات البيت والتموين', categoryId: 'groceries' },
    { id: 'p2_2', dayOffset: 7, amount: 950, title: 'زيارة والدتي وحماتي', categoryId: 'family' },
    { id: 'p2_3', dayOffset: 11, amount: 820, title: 'مواصلات وأوبر', categoryId: 'transport' },
    { id: 'p2_4', dayOffset: 15, amount: 520, title: 'ترفيه وبلايستيشن', categoryId: 'entertainment', isImpulse: true },
    { id: 'p2_5', dayOffset: 20, amount: 790, title: 'مطاعم وكافيهات', categoryId: 'dining', isImpulse: true },
    { id: 'p2_6', dayOffset: 25, amount: 1060, title: 'كشف وصيدلية', categoryId: 'health' },
  ];

  const buildHistTx = (
    defs: typeof prev1Defs,
    info: { cycleKey: string; startDate: string },
    baseMsOffset: number
  ): FinanceTransaction[] =>
    defs.map((item, idx) => ({
      id: `${DEMO_PREFIX}${item.id}`,
      cycleKey: info.cycleKey,
      kind: 'expense',
      amount: item.amount,
      title: item.title,
      categoryId: item.categoryId,
      date: addDaysToLocalDate(info.startDate, item.dayOffset),
      isImpulse: item.isImpulse,
      createdAt: new Date(Date.now() - (baseMsOffset + defs.length - idx) * 3600_000).toISOString(),
      updatedAt: nowIso,
    }));

  const transactions: FinanceTransaction[] = [
    ...buildHistTx(prev2Defs, prev2Info, 1400),
    ...buildHistTx(prev1Defs, prev1Info, 700),
    ...currentTransactions,
  ];

  await db.transaction(
    'rw',
    [db.financeProfile, db.financeCommitments, db.financeTransactions, db.financeVaults, db.financeWishlist],
    async () => {
      await db.financeProfile.clear();
      await db.financeCommitments.clear();
      await db.financeTransactions.clear();
      await db.financeVaults.clear();
      await db.financeWishlist.clear();

      await db.financeProfile.put(profile);
      await db.financeCommitments.bulkPut(commitments);
      await db.financeTransactions.bulkPut(transactions);
      await db.financeVaults.bulkPut(vaults);
      await db.financeWishlist.bulkPut(wishlist);
    }
  );

  try {
    workspaceStorage.removeItem(FINANCE_DEMO_OPT_OUT_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function clearAllFinanceData(): Promise<void> {
  const emptyProfile = createEmptyFinanceProfile();
  await db.transaction(
    'rw',
    [db.financeProfile, db.financeCommitments, db.financeTransactions, db.financeVaults, db.financeWishlist],
    async () => {
      await db.financeProfile.clear();
      await db.financeCommitments.clear();
      await db.financeTransactions.clear();
      await db.financeVaults.clear();
      await db.financeWishlist.clear();
      await db.financeProfile.put(emptyProfile);
    }
  );
  try {
    workspaceStorage.setItem(FINANCE_DEMO_OPT_OUT_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export async function ensureFinanceInitialized(todayStr: string = getLocalDateString()): Promise<void> {
  const existing = await db.financeProfile.get('default');
  if (existing) return;
  let optedOut = false;
  try {
    optedOut = workspaceStorage.getItem(FINANCE_DEMO_OPT_OUT_KEY) === '1';
  } catch {
    optedOut = false;
  }
  if (!optedOut) {
    await seedFinanceDemoData(todayStr);
  } else {
    await db.financeProfile.put(createEmptyFinanceProfile());
  }
}
