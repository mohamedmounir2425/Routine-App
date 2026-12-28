export type BuiltInFinanceCategoryId =
  | 'groceries'
  | 'dining'
  | 'transport'
  | 'entertainment'
  | 'personal'
  | 'shopping'
  | 'health'
  | 'family'
  | 'charity'
  | 'bills'
  | 'other';

export type FinanceCategoryId = BuiltInFinanceCategoryId | (string & {});

export const CUSTOM_FINANCE_CATEGORY_RE = /^custom_cat_[a-z0-9_-]{2,48}$/;

export const CUSTOM_FINANCE_CATEGORY_ICON_KEYS = [
  'tag',
  'coffee',
  'car',
  'gamepad',
  'bag',
  'heart',
  'home',
  'book',
  'dumbbell',
  'wrench',
  'plane',
  'sparkles',
] as const;

export type CustomFinanceCategoryIconKey = (typeof CUSTOM_FINANCE_CATEGORY_ICON_KEYS)[number];

const CUSTOM_CATEGORY_ICON_KEY_SET = new Set<string>(CUSTOM_FINANCE_CATEGORY_ICON_KEYS);

export interface CustomFinanceCategory {
  id: string;
  labelAr: string;
  iconKey: CustomFinanceCategoryIconKey;
}

export interface FinanceCategoryDef {
  id: FinanceCategoryId;
  labelAr: string;
  labelEn: string;
  icon: string;
  iconKey?: CustomFinanceCategoryIconKey;
  isCustom?: boolean;
  colorClass: string;
  barClass: string;
  keywords: string[];
}

export const FINANCE_CATEGORIES: readonly FinanceCategoryDef[] = [
  {
    id: 'groceries',
    labelAr: 'طلبات البيت والمطبخ',
    labelEn: 'Groceries',
    icon: '🛒',
    colorClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/25',
    barClass: 'bg-emerald-500',
    keywords: ['سوبرماركت', 'ماركت', 'بقالة', 'خضار', 'فاكهة', 'لبن', 'عيش', 'لحمة', 'فراخ', 'بيت', 'مطبخ', 'تموين', 'منظفات', 'طلبات'],
  },
  {
    id: 'dining',
    labelAr: 'مطاعم وكافيهات',
    labelEn: 'Dining & Coffee',
    icon: '☕',
    colorClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/25',
    barClass: 'bg-amber-500',
    keywords: ['كافيه', 'قهوة', 'مطعم', 'أكل', 'اكل', 'دليفري', 'شاي', 'عشا', 'غدا', 'فطار', 'سندوتش', 'بيتزا', 'برجر', 'كشري', 'فول', 'طعمية', 'ديليفري'],
  },
  {
    id: 'transport',
    labelAr: 'مواصلات وأوبر',
    labelEn: 'Transport & Uber',
    icon: '🚗',
    colorClass: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/25',
    barClass: 'bg-sky-500',
    keywords: ['أوبر', 'اوبر', 'إندرايف', 'اندرايف', 'ديدي', 'كريم', 'مواصلات', 'مترو', 'ميكروباص', 'بنزين', 'تاكسي', 'جراج', 'زيت', 'عربية'],
  },
  {
    id: 'entertainment',
    labelAr: 'ترفيه وبلايستيشن',
    labelEn: 'Entertainment & PS',
    icon: '🎮',
    colorClass: 'bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-300 border-fuchsia-500/25',
    barClass: 'bg-fuchsia-500',
    keywords: ['بلايستيشن', 'بيس', 'فيفا', 'بلياردو', 'سينما', 'كورة', 'ترفيه', 'لعب', 'خروجة', 'ps'],
  },
  {
    id: 'personal',
    labelAr: 'شخصي وخروجات',
    labelEn: 'Personal & Outings',
    icon: '🎯',
    colorClass: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/25',
    barClass: 'bg-violet-500',
    keywords: ['حلاقة', 'شخصي', 'جيم'],
  },
  {
    id: 'shopping',
    labelAr: 'ملابس ومشتريات',
    labelEn: 'Shopping',
    icon: '🛍️',
    colorClass: 'bg-pink-500/15 text-pink-600 dark:text-pink-300 border-pink-500/25',
    barClass: 'bg-pink-500',
    keywords: ['لبس', 'هدوم', 'شراء', 'أمازون', 'امازون', 'نون', 'جزمة', 'كوتشي', 'تيشيرت', 'بنطلون', 'سماعة', 'موبايل', 'إكسسوار'],
  },
  {
    id: 'health',
    labelAr: 'صحة وصيدلية',
    labelEn: 'Health & Pharmacy',
    icon: '💊',
    colorClass: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/25',
    barClass: 'bg-cyan-500',
    keywords: ['صيدلية', 'دواء', 'دوا', 'دكتور', 'كشف', 'تحاليل', 'علاج', 'أشعة', 'مستشفى', 'فيتامين'],
  },
  {
    id: 'family',
    labelAr: 'زيارات العيلة وهدايا',
    labelEn: 'Family Visits & Gifts',
    icon: '🏠',
    colorClass: 'bg-orange-500/15 text-orange-600 dark:text-orange-300 border-orange-500/25',
    barClass: 'bg-orange-500',
    keywords: ['والدتي', 'حماتي', 'أمي', 'امي', 'أهلي', 'اهلي', 'زيارة', 'حلويات', 'جاتوه', 'هدية', 'هدايا', 'العيلة', 'أسرة', 'اسرة', 'ماما', 'بابا', 'ولاد', 'مدارس', 'عيدية'],
  },
  {
    id: 'charity',
    labelAr: 'صدقات وخير',
    labelEn: 'Charity & Giving',
    icon: '🌱',
    colorClass: 'bg-teal-500/15 text-teal-600 dark:text-teal-300 border-teal-500/25',
    barClass: 'bg-teal-500',
    keywords: ['صدقة', 'زكاة', 'تبرع', 'خير', 'مسجد', 'فقير', 'كفالة'],
  },
  {
    id: 'bills',
    labelAr: 'فواتير ومرافق',
    labelEn: 'Bills & Utilities',
    icon: '⚡',
    colorClass: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/25',
    barClass: 'bg-indigo-500',
    keywords: ['كهرباء', 'مياه', 'غاز', 'إنترنت', 'انترنت', 'نت', 'باقة', 'شحن', 'فودافون', 'فاتورة', 'إيجار', 'ايجار', 'صيانة'],
  },
  {
    id: 'other',
    labelAr: 'متفرقات',
    labelEn: 'Other',
    icon: '📦',
    colorClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/25',
    barClass: 'bg-slate-500',
    keywords: [],
  },
] as const;

const CATEGORY_MAP = new Map<string, FinanceCategoryDef>(
  FINANCE_CATEGORIES.map((c) => [c.id, c])
);

const CATEGORY_IDS = new Set<string>(FINANCE_CATEGORIES.map((c) => c.id));

function mapCustomCategoryToDef(custom: CustomFinanceCategory): FinanceCategoryDef {
  return {
    id: custom.id,
    labelAr: custom.labelAr,
    labelEn: custom.labelAr,
    icon: '',
    iconKey: custom.iconKey,
    isCustom: true,
    colorClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/25',
    barClass: 'bg-slate-500',
    keywords: [],
  };
}

export function getAllFinanceCategories(
  customCategories?: readonly CustomFinanceCategory[]
): FinanceCategoryDef[] {
  if (!customCategories?.length) return [...FINANCE_CATEGORIES];
  return [...FINANCE_CATEGORIES, ...customCategories.map(mapCustomCategoryToDef)];
}

export function getFinanceCategory(
  id: string | undefined | null,
  customCategories?: readonly CustomFinanceCategory[]
): FinanceCategoryDef {
  if (id && CATEGORY_MAP.has(id)) {
    return CATEGORY_MAP.get(id)!;
  }
  if (id && customCategories?.length) {
    const custom = customCategories.find((c) => c.id === id);
    if (custom) return mapCustomCategoryToDef(custom);
  }
  return CATEGORY_MAP.get('other')!;
}

export interface QuickSpendPreset {
  id: string;
  label: string;
  icon: string;
  categoryId: FinanceCategoryId;
  defaultTitle: string;
  defaultAmount?: number;
  isImpulseDefault?: boolean;
}

export const DEFAULT_QUICK_PRESETS: QuickSpendPreset[] = [
  { id: 'qp_groceries', label: 'طلبات البيت', icon: '🛒', categoryId: 'groceries', defaultTitle: 'طلبات البيت' },
  { id: 'qp_family', label: 'زيارة العيلة', icon: '🏠', categoryId: 'family', defaultTitle: 'زيارة العيلة' },
  { id: 'qp_uber', label: 'أوبر / مواصلات', icon: '🚗', categoryId: 'transport', defaultTitle: 'أوبر ومواصلات' },
  { id: 'qp_ps', label: 'بلايستيشن / ترفيه', icon: '🎮', categoryId: 'entertainment', defaultTitle: 'بلايستيشن وترفيه' },
  { id: 'qp_coffee', label: 'قهوة / مطعم', icon: '☕', categoryId: 'dining', defaultTitle: 'قهوة / أكل بره' },
  { id: 'qp_bill', label: 'شحن فاتورة', icon: '⚡', categoryId: 'bills', defaultTitle: 'شحن فاتورة' },
];

export interface FinanceProfile {
  id: 'default';
  currency: string;
  paydayDay: number;
  monthlyIncome: number;
  incomeType: 'fixed' | 'variable';
  hideBalances: boolean;
  lastPaydaySplitCycle: string | null;
  isDemoMode: boolean;
  categoryLimits: Record<string, number>;
  customCategories?: CustomFinanceCategory[];
  quickPresets?: QuickSpendPreset[];
  cycleIncomes?: Record<string, number>;
  autoImportHomeShopping?: boolean;
  autoImportWorshipCharity?: boolean;
  updatedAt: string;
}

export type FinanceCommitmentKind = 'bill' | 'gameya' | 'installment' | 'allowance' | 'subscription';

export interface GameyaAllocation {
  id: string;
  targetType: 'vault' | 'wishlist' | 'custom';
  targetId?: string | null;
  label: string;
  amount: number;
}

export interface FinanceCommitment {
  id: string;
  title: string;
  kind: FinanceCommitmentKind;
  amount: number;
  dueDay: number;
  isActive: boolean;
  paidCycles: string[];
  remindInToday?: boolean;
  startCycleKey?: string | null;
  totalMonths?: number;
  paidMonthsCount?: number;
  myTurnMonth?: number;
  organizer?: string;
  countsAsSavings?: boolean;
  payoutAllocations?: GameyaAllocation[];
  payoutReceived?: boolean;
  payoutCycleKey?: string | null;
  totalInstallments?: number;
  remainingMonths?: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export const COMMITMENT_KIND_META: Record<
  FinanceCommitmentKind,
  { labelAr: string; labelEn: string; icon: string; badgeClass: string }
> = {
  bill: {
    labelAr: 'فاتورة / إيجار',
    labelEn: 'Bill / Rent',
    icon: '🧾',
    badgeClass: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/25',
  },
  gameya: {
    labelAr: 'جمعية',
    labelEn: 'Gam\'eya',
    icon: '🤝',
    badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/25',
  },
  installment: {
    labelAr: 'قسط',
    labelEn: 'Installment',
    icon: '💳',
    badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/25',
  },
  allowance: {
    labelAr: 'مصروف ثابت',
    labelEn: 'Fixed Allowance',
    icon: '🏠',
    badgeClass: 'bg-orange-500/15 text-orange-600 dark:text-orange-300 border-orange-500/25',
  },
  subscription: {
    labelAr: 'اشتراك',
    labelEn: 'Subscription',
    icon: '🔁',
    badgeClass: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/25',
  },
};

export type FinanceTransactionKind = 'expense' | 'income' | 'reconcile_adjustment' | 'vault_deposit';

export type FinanceTransactionSourceType =
  | 'manual'
  | 'home_shopping'
  | 'worship_charity'
  | 'wishlist'
  | 'gameya_payout'
  | 'reconcile'
  | 'vault_deposit';

export type FinancePaymentMethod = 'cash' | 'bank' | 'instapay' | 'card';

export const PAYMENT_METHOD_META: Record<FinancePaymentMethod, { labelAr: string }> = {
  cash: { labelAr: 'نقدي' },
  bank: { labelAr: 'حساب بنكي' },
  instapay: { labelAr: 'إنستاباي' },
  card: { labelAr: 'بطاقة' },
};

const SOURCE_TYPES = new Set<string>([
  'manual',
  'home_shopping',
  'worship_charity',
  'wishlist',
  'gameya_payout',
  'reconcile',
  'vault_deposit',
]);

const PAYMENT_METHODS = new Set<string>(['cash', 'bank', 'instapay', 'card']);

export interface FinanceTransaction {
  id: string;
  cycleKey: string;
  kind: FinanceTransactionKind;
  amount: number;
  title: string;
  categoryId: FinanceCategoryId;
  date: string;
  isImpulse?: boolean;
  commitmentId?: string | null;
  vaultId?: string | null;
  sourceType?: FinanceTransactionSourceType;
  sourceId?: string | null;
  operationId?: string | null;
  paymentMethod?: FinancePaymentMethod | null;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceVault {
  id: string;
  title: string;
  icon: string;
  currentAmount: number;
  targetAmount: number;
  monthlyTarget: number;
  isEmergency?: boolean;
  linkedPlanId?: string | null;
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type FinanceWishlistPriority = 'must' | 'soon' | 'later';
export type FinanceWishlistStatus = 'waiting' | 'cooling' | 'bought' | 'skipped';
export type FinanceWishlistTier = 'quick_reward' | 'medium_goal' | 'big_dream';

export const WISHLIST_TIER_META: Record<
  FinanceWishlistTier,
  { labelAr: string; icon: string }
> = {
  quick_reward: { labelAr: 'مكافأة قريبة', icon: '🎁' },
  medium_goal: { labelAr: 'هدف متوسط', icon: '🚲' },
  big_dream: { labelAr: 'هدف كبير', icon: '🚗' },
};

export interface FinanceWishlistItem {
  id: string;
  title: string;
  estimatedPrice: number;
  priority: FinanceWishlistPriority;
  status: FinanceWishlistStatus;
  tier?: FinanceWishlistTier;
  rewardTrigger?: string;
  rewardUnlocked?: boolean;
  linkedPlanId?: string | null;
  linkedMilestoneId?: string | null;
  linkedRewardId?: string | null;
  purchasedTransactionId?: string | null;
  coolingUntil?: string | null;
  savedAmount?: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export const WISHLIST_PRIORITY_META: Record<
  FinanceWishlistPriority,
  { labelAr: string; labelEn: string; tone: string }
> = {
  must: {
    labelAr: 'ضروري',
    labelEn: 'Essential',
    tone: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/25',
  },
  soon: {
    labelAr: 'قريب',
    labelEn: 'Soon',
    tone: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/25',
  },
  later: {
    labelAr: 'لما يبقى فيه فائض',
    labelEn: 'When Surplus',
    tone: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/25',
  },
};

export function createEmptyFinanceProfile(nowIso = new Date().toISOString()): FinanceProfile {
  return {
    id: 'default',
    currency: 'ج.م',
    paydayDay: 1,
    monthlyIncome: 0,
    incomeType: 'fixed',
    hideBalances: false,
    lastPaydaySplitCycle: null,
    isDemoMode: false,
    categoryLimits: {},
    customCategories: [],
    cycleIncomes: {},
    autoImportHomeShopping: true,
    autoImportWorshipCharity: true,
    updatedAt: nowIso,
  };
}

export interface QuickExpenseParsed {
  amount: number | null;
  title: string;
  suggestedCategoryId: FinanceCategoryId;
}

function normalizeArabicDigits(text: string): string {
  return text.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export function parseQuickExpenseInput(raw: string): QuickExpenseParsed {
  const cleaned = normalizeArabicDigits(raw).trim();
  if (!cleaned) {
    return { amount: null, title: '', suggestedCategoryId: 'other' };
  }

  const numMatch = cleaned.match(/(\d+(?:[.,]\d+)?)/);
  const amount = numMatch ? Number(numMatch[1].replace(',', '.')) : null;
  const title = cleaned
    .replace(/(\d+(?:[.,]\d+)?)/, '')
    .replace(/\s*(ج\.م|جنيه|ج|egp|le|ريال|ر\.س|دولار)\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const lower = title.toLowerCase();
  let suggestedCategoryId: FinanceCategoryId = 'other';
  for (const cat of FINANCE_CATEGORIES) {
    if (cat.keywords.some((kw) => lower.includes(kw.toLowerCase()))) {
      suggestedCategoryId = cat.id;
      break;
    }
  }

  return {
    amount: amount !== null && Number.isFinite(amount) && amount > 0 ? amount : null,
    title,
    suggestedCategoryId,
  };
}

/* =========================================================================
   Backup Validators (pure, safe for src/db/backup.ts)
   ========================================================================= */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNonNegative = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

export function validateFinanceProfileRecord(record: unknown): asserts record is FinanceProfile {
  if (!isRecord(record)) throw new Error('Invalid finance profile record');
  if (record.id !== 'default') throw new Error('Invalid finance profile ID');
  if (typeof record.currency !== 'string' || !record.currency.trim()) throw new Error('Invalid finance currency');
  if (!Number.isInteger(record.paydayDay) || Number(record.paydayDay) < 1 || Number(record.paydayDay) > 31) {
    throw new Error('Invalid finance paydayDay');
  }
  if (!isFiniteNonNegative(record.monthlyIncome)) throw new Error('Invalid finance monthlyIncome');
  if (record.incomeType !== 'fixed' && record.incomeType !== 'variable') {
    throw new Error('Invalid finance incomeType');
  }
  if (typeof record.hideBalances !== 'boolean') throw new Error('Invalid finance hideBalances');
  if (record.lastPaydaySplitCycle !== null && typeof record.lastPaydaySplitCycle !== 'string') {
    throw new Error('Invalid finance lastPaydaySplitCycle');
  }
  if (typeof record.isDemoMode !== 'boolean') throw new Error('Invalid finance isDemoMode');
  if (!isRecord(record.categoryLimits)) throw new Error('Invalid finance categoryLimits');
  for (const val of Object.values(record.categoryLimits)) {
    if (!isFiniteNonNegative(val)) throw new Error('Invalid finance category limit value');
  }
  if (record.cycleIncomes !== undefined) {
    if (!isRecord(record.cycleIncomes)) throw new Error('Invalid finance cycleIncomes');
    for (const val of Object.values(record.cycleIncomes)) {
      if (!isFiniteNonNegative(val)) throw new Error('Invalid finance cycle income value');
    }
  }
  if (record.customCategories !== undefined) {
    if (!Array.isArray(record.customCategories)) throw new Error('Invalid finance customCategories');
    for (const cat of record.customCategories) {
      if (
        !isRecord(cat) ||
        typeof cat.id !== 'string' ||
        !CUSTOM_FINANCE_CATEGORY_RE.test(cat.id) ||
        typeof cat.labelAr !== 'string' ||
        !cat.labelAr.trim() ||
        typeof cat.iconKey !== 'string' ||
        !CUSTOM_CATEGORY_ICON_KEY_SET.has(cat.iconKey)
      ) {
        throw new Error('Invalid finance customCategory item');
      }
    }
  }
}

export function validateFinanceCommitmentRecord(record: unknown): asserts record is FinanceCommitment {
  if (!isRecord(record)) throw new Error('Invalid finance commitment record');
  if (typeof record.id !== 'string' || !record.id.trim()) throw new Error('Missing finance commitment ID');
  if (typeof record.title !== 'string' || !record.title.trim()) throw new Error('Invalid finance commitment title');
  if (!['bill', 'gameya', 'installment', 'allowance', 'subscription'].includes(String(record.kind))) {
    throw new Error('Invalid finance commitment kind');
  }
  if (!isFiniteNonNegative(record.amount)) throw new Error('Invalid finance commitment amount');
  if (!Number.isInteger(record.dueDay) || Number(record.dueDay) < 1 || Number(record.dueDay) > 31) {
    throw new Error('Invalid finance commitment dueDay');
  }
  if (typeof record.isActive !== 'boolean') throw new Error('Invalid finance commitment isActive');
  if (!Array.isArray(record.paidCycles) || record.paidCycles.some((c) => typeof c !== 'string')) {
    throw new Error('Invalid finance commitment paidCycles');
  }
  if (record.payoutAllocations !== undefined) {
    if (!Array.isArray(record.payoutAllocations)) {
      throw new Error('Invalid finance commitment payoutAllocations');
    }
    for (const alloc of record.payoutAllocations) {
      if (!isRecord(alloc) || !isFiniteNonNegative(alloc.amount)) {
        throw new Error('Invalid finance commitment payoutAllocation item');
      }
    }
  }
}

export function validateFinanceTransactionRecord(record: unknown): asserts record is FinanceTransaction {
  if (!isRecord(record)) throw new Error('Invalid finance transaction record');
  if (typeof record.id !== 'string' || !record.id.trim()) throw new Error('Missing finance transaction ID');
  if (typeof record.cycleKey !== 'string' || !/^\d{4}-\d{2}$/.test(record.cycleKey)) {
    throw new Error('Invalid finance transaction cycleKey');
  }
  if (!['expense', 'income', 'reconcile_adjustment', 'vault_deposit'].includes(String(record.kind))) {
    throw new Error('Invalid finance transaction kind');
  }
  if (!isFiniteNonNegative(record.amount)) throw new Error('Invalid finance transaction amount');
  if (typeof record.title !== 'string') throw new Error('Invalid finance transaction title');
  if (
    typeof record.categoryId !== 'string' ||
    (!CATEGORY_IDS.has(record.categoryId) && !CUSTOM_FINANCE_CATEGORY_RE.test(record.categoryId))
  ) {
    throw new Error('Invalid finance transaction categoryId');
  }
  if (typeof record.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)) {
    throw new Error('Invalid finance transaction date');
  }
  if (record.sourceType !== undefined && !SOURCE_TYPES.has(String(record.sourceType))) {
    throw new Error('Invalid finance transaction sourceType');
  }
  if (
    record.paymentMethod !== undefined &&
    record.paymentMethod !== null &&
    !PAYMENT_METHODS.has(String(record.paymentMethod))
  ) {
    throw new Error('Invalid finance transaction paymentMethod');
  }
}

export function validateFinanceVaultRecord(record: unknown): asserts record is FinanceVault {
  if (!isRecord(record)) throw new Error('Invalid finance vault record');
  if (typeof record.id !== 'string' || !record.id.trim()) throw new Error('Missing finance vault ID');
  if (typeof record.title !== 'string' || !record.title.trim()) throw new Error('Invalid finance vault title');
  if (!isFiniteNonNegative(record.currentAmount)) throw new Error('Invalid finance vault currentAmount');
  if (!isFiniteNonNegative(record.targetAmount)) throw new Error('Invalid finance vault targetAmount');
  if (!isFiniteNonNegative(record.monthlyTarget)) throw new Error('Invalid finance vault monthlyTarget');
}

export function validateFinanceWishlistRecord(record: unknown): asserts record is FinanceWishlistItem {
  if (!isRecord(record)) throw new Error('Invalid finance wishlist record');
  if (typeof record.id !== 'string' || !record.id.trim()) throw new Error('Missing finance wishlist ID');
  if (typeof record.title !== 'string' || !record.title.trim()) throw new Error('Invalid finance wishlist title');
  if (!isFiniteNonNegative(record.estimatedPrice)) throw new Error('Invalid finance wishlist estimatedPrice');
  if (!['must', 'soon', 'later'].includes(String(record.priority))) {
    throw new Error('Invalid finance wishlist priority');
  }
  if (!['waiting', 'cooling', 'bought', 'skipped'].includes(String(record.status))) {
    throw new Error('Invalid finance wishlist status');
  }
}
