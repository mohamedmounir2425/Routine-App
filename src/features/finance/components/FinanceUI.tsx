import type { ReactNode } from 'react';
import {
  Bike,
  BookOpen,
  Car,
  CircleEllipsis,
  Coffee,
  CreditCard,
  Dumbbell,
  Gamepad2,
  Gem,
  Gift,
  GraduationCap,
  HandHeart,
  HeartPulse,
  Home,
  Laptop,
  Pencil,
  PiggyBank,
  Plane,
  Receipt,
  ReceiptText,
  Repeat,
  Shield,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  User,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import {
  CUSTOM_FINANCE_CATEGORY_RE,
  getFinanceCategory,
  PAYMENT_METHOD_META,
  type BuiltInFinanceCategoryId,
  type CustomFinanceCategory,
  type CustomFinanceCategoryIconKey,
  type FinanceCategoryId,
  type FinanceCommitmentKind,
  type FinanceTransaction,
  type FinanceTransactionKind,
  type FinanceWishlistTier,
} from '../financeModel';

/* =========================================================================
   1. MoneyValue — Fintech tabular-nums hierarchy with muted smaller currency
   ========================================================================= */

const MONEY_SIZE_CLASSES = {
  xs: 'text-xs font-semibold',
  sm: 'text-sm font-bold',
  md: 'text-base font-bold',
  lg: 'text-xl font-bold tracking-tight',
  hero: 'text-3xl sm:text-[42px] font-extrabold tracking-tight leading-none',
} as const;

const MONEY_TONE_CLASSES = {
  default: 'text-text-primary',
  muted: 'text-text-secondary',
  positive: 'text-success-text',
  negative: 'text-danger-text',
  accent: 'text-space-text',
} as const;

export interface MoneyValueProps {
  amount: number;
  currency: string;
  hidden?: boolean;
  sign?: 'none' | 'plus' | 'minus' | 'auto';
  size?: keyof typeof MONEY_SIZE_CLASSES;
  tone?: keyof typeof MONEY_TONE_CLASSES;
  className?: string;
}

export function MoneyValue({
  amount,
  currency,
  hidden = false,
  sign = 'none',
  size = 'sm',
  tone = 'default',
  className,
}: MoneyValueProps) {
  if (hidden) {
    return (
      <span
        className={cn(
          'inline-flex items-baseline tabular-nums tracking-widest text-text-muted',
          MONEY_SIZE_CLASSES[size],
          className
        )}
      >
        •••••
      </span>
    );
  }

  const rounded = Math.round(amount);
  const absFormatted = Math.abs(rounded).toLocaleString('en-US');
  const resolvedSign =
    sign === 'plus'
      ? '+'
      : sign === 'minus'
        ? '−'
        : sign === 'auto'
          ? rounded < 0
            ? '−'
            : ''
          : rounded < 0
            ? '−'
            : '';

  return (
    <span
      className={cn(
        'inline-flex items-baseline gap-1 tabular-nums whitespace-nowrap',
        MONEY_SIZE_CLASSES[size],
        MONEY_TONE_CLASSES[tone],
        className
      )}
    >
      <span dir="ltr" className="inline-flex items-baseline">
        {resolvedSign && <span className="me-0.5 font-semibold opacity-80">{resolvedSign}</span>}
        <span>{absFormatted}</span>
      </span>
      <span className="text-[0.65em] font-medium text-text-muted">{currency}</span>
    </span>
  );
}

/* =========================================================================
   2. Uniform Lucide Icon Mappers (zero emojis across UI)
   ========================================================================= */

const CATEGORY_ICONS: Record<BuiltInFinanceCategoryId, LucideIcon> = {
  groceries: ShoppingBasket,
  dining: Coffee,
  transport: Car,
  entertainment: Gamepad2,
  personal: User,
  shopping: ShoppingBag,
  health: HeartPulse,
  family: Home,
  charity: HandHeart,
  bills: Receipt,
  other: CircleEllipsis,
};

export interface CustomCategoryIconOption {
  key: CustomFinanceCategoryIconKey;
  label: string;
  Icon: LucideIcon;
}

export const CUSTOM_CATEGORY_ICON_OPTIONS: readonly CustomCategoryIconOption[] = [
  { key: 'tag', label: 'عام', Icon: Tag },
  { key: 'coffee', label: 'قهوة ومشروبات', Icon: Coffee },
  { key: 'car', label: 'سيارة ومواصلات', Icon: Car },
  { key: 'gamepad', label: 'ترفيه وألعاب', Icon: Gamepad2 },
  { key: 'bag', label: 'مشتريات', Icon: ShoppingBag },
  { key: 'heart', label: 'صحة وعناية', Icon: HeartPulse },
  { key: 'home', label: 'بيت وعائلة', Icon: Home },
  { key: 'book', label: 'تعليم ودروس', Icon: BookOpen },
  { key: 'dumbbell', label: 'رياضة وجيم', Icon: Dumbbell },
  { key: 'wrench', label: 'صيانة وإصلاح', Icon: Wrench },
  { key: 'plane', label: 'سفر ومشاوير', Icon: Plane },
  { key: 'sparkles', label: 'أخرى مميزة', Icon: Sparkles },
];

const CUSTOM_CATEGORY_ICON_MAP = new Map<CustomFinanceCategoryIconKey, LucideIcon>(
  CUSTOM_CATEGORY_ICON_OPTIONS.map((o) => [o.key, o.Icon] as const)
);

export function CategoryIcon({
  categoryId,
  txKind,
  iconKey,
  customCategories,
  className = 'size-4',
}: {
  categoryId: FinanceCategoryId;
  txKind?: FinanceTransactionKind;
  iconKey?: CustomFinanceCategoryIconKey;
  customCategories?: readonly CustomFinanceCategory[];
  className?: string;
}) {
  let Icon: LucideIcon;
  if (txKind === 'vault_deposit') {
    Icon = PiggyBank;
  } else if (iconKey && CUSTOM_CATEGORY_ICON_MAP.has(iconKey)) {
    Icon = CUSTOM_CATEGORY_ICON_MAP.get(iconKey)!;
  } else if (categoryId in CATEGORY_ICONS) {
    Icon = CATEGORY_ICONS[categoryId as BuiltInFinanceCategoryId];
  } else {
    const customMatch = customCategories?.find((c) => c.id === categoryId);
    if (customMatch && CUSTOM_CATEGORY_ICON_MAP.has(customMatch.iconKey)) {
      Icon = CUSTOM_CATEGORY_ICON_MAP.get(customMatch.iconKey)!;
    } else if (CUSTOM_FINANCE_CATEGORY_RE.test(categoryId)) {
      Icon = Tag;
    } else {
      Icon = CircleEllipsis;
    }
  }
  return <Icon className={className} strokeWidth={1.85} />;
}

const COMMITMENT_ICONS: Record<FinanceCommitmentKind, LucideIcon> = {
  bill: ReceiptText,
  gameya: Users,
  installment: CreditCard,
  allowance: Home,
  subscription: Repeat,
};

export function CommitmentKindIcon({
  kind,
  className = 'size-4',
}: {
  kind: FinanceCommitmentKind;
  className?: string;
}) {
  const Icon = COMMITMENT_ICONS[kind] ?? ReceiptText;
  return <Icon className={className} strokeWidth={1.85} />;
}

const TIER_ICONS: Record<FinanceWishlistTier, LucideIcon> = {
  quick_reward: Gift,
  medium_goal: Bike,
  big_dream: Car,
};

export function WishlistTierIcon({
  tier,
  className = 'size-3.5',
}: {
  tier: FinanceWishlistTier;
  className?: string;
}) {
  const Icon = TIER_ICONS[tier] ?? Gift;
  return <Icon className={className} strokeWidth={1.85} />;
}

export interface VaultIconOption {
  id: string;
  label: string;
  Icon: LucideIcon;
}

export const VAULT_ICON_OPTIONS: readonly VaultIconOption[] = [
  { id: 'shield', label: 'طوارئ', Icon: Shield },
  { id: 'car', label: 'سيارة', Icon: Car },
  { id: 'laptop', label: 'لابتوب', Icon: Laptop },
  { id: 'home', label: 'منزل', Icon: Home },
  { id: 'plane', label: 'سفر', Icon: Plane },
  { id: 'phone', label: 'موبايل', Icon: Smartphone },
  { id: 'grad', label: 'تعليم', Icon: GraduationCap },
  { id: 'ring', label: 'زواج', Icon: Gem },
  { id: 'health', label: 'صحة', Icon: HeartPulse },
  { id: 'piggy', label: 'ادخار', Icon: PiggyBank },
];

const VAULT_ICON_MAP = new Map<string, LucideIcon>([
  ...VAULT_ICON_OPTIONS.map((o) => [o.id, o.Icon] as const),
  // Backwards-compatible mapping for existing DB/demo emoji strings
  ['🛡️', Shield],
  ['🚗', Car],
  ['💻', Laptop],
  ['🏠', Home],
  ['✈️', Plane],
  ['📱', Smartphone],
  ['🎓', GraduationCap],
  ['💍', Gem],
  ['🩺', HeartPulse],
  ['💰', PiggyBank],
]);

export function VaultIcon({
  icon,
  className = 'size-4',
}: {
  icon?: string | null;
  className?: string;
}) {
  const Icon = (icon && VAULT_ICON_MAP.get(icon)) || PiggyBank;
  return <Icon className={className} strokeWidth={1.85} />;
}

/* =========================================================================
   3. FinanceIconTile — Neutral monochrome frame
   ========================================================================= */

const ICON_TILE_TONES = {
  neutral: 'bg-bg-subtle border-border-subtle text-text-secondary',
  accent: 'bg-space-soft border-space-border text-space-text',
  warning: 'bg-warning-soft border-warning-border text-warning-text',
  success: 'bg-success-soft border-success-border text-success-text',
  danger: 'bg-danger-soft border-danger-border text-danger-text',
} as const;

const ICON_TILE_SIZES = {
  sm: 'size-8 rounded-lg',
  md: 'size-9 rounded-xl',
  lg: 'size-11 rounded-2xl',
} as const;

export function FinanceIconTile({
  children,
  size = 'md',
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  size?: keyof typeof ICON_TILE_SIZES;
  tone?: keyof typeof ICON_TILE_TONES;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center border',
        ICON_TILE_SIZES[size],
        ICON_TILE_TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/* =========================================================================
   4. StatusPill — Muted, crisp semantic pill
   ========================================================================= */

const PILL_TONES = {
  neutral: 'border-border-default bg-bg-subtle text-text-secondary',
  accent: 'border-space-border bg-space-soft text-space-text',
  success: 'border-success-border bg-success-soft text-success-text',
  warning: 'border-warning-border bg-warning-soft text-warning-text',
  danger: 'border-danger-border bg-danger-soft text-danger-text',
  info: 'border-info-border bg-info-soft text-info-text',
} as const;

const PILL_DOTS = {
  neutral: 'bg-text-muted',
  accent: 'bg-space-primary',
  success: 'bg-success-base',
  warning: 'bg-warning-base',
  danger: 'bg-danger-base',
  info: 'bg-info-base',
} as const;

export function StatusPill({
  children,
  tone = 'neutral',
  dot = false,
  icon,
  className,
}: {
  children: ReactNode;
  tone?: keyof typeof PILL_TONES;
  dot?: boolean;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-tight whitespace-nowrap',
        PILL_TONES[tone],
        className
      )}
    >
      {dot && <span className={cn('size-1.5 rounded-full shrink-0', PILL_DOTS[tone])} />}
      {icon && <span className="inline-flex shrink-0 [&_svg]:size-3">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}

/* =========================================================================
   5. SectionHeader — Unified calm section heading
   ========================================================================= */

export function SectionHeader({
  title,
  subtitle,
  icon,
  action,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3', className)}>
      <div className="flex items-center gap-2.5 min-w-0">
        {icon && <FinanceIconTile size="sm">{icon}</FinanceIconTile>}
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-text-primary leading-snug truncate">{title}</h2>
          {subtitle && <p className="text-xs text-text-muted mt-0.5 leading-relaxed">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* =========================================================================
   6. FinanceSwitchRow — Tactile RTL toggle switch (replaces raw checkboxes)
   ========================================================================= */

export function FinanceSwitchRow({
  label,
  description,
  checked,
  onChange,
  icon,
  className,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'w-full min-h-12 flex items-center justify-between gap-3 rounded-xl border border-border-default bg-bg-subtle/50 px-3.5 py-2.5 text-start transition-colors hover:bg-bg-subtle cursor-pointer',
        className
      )}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        {icon && <span className="text-text-secondary shrink-0 [&_svg]:size-4">{icon}</span>}
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-text-primary">{label}</span>
          {description && (
            <span className="block text-[11px] text-text-muted mt-0.5">{description}</span>
          )}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors p-0.5',
          checked
            ? 'border-space-primary bg-space-primary'
            : 'border-border-strong bg-bg-surface'
        )}
      >
        <span
          className={cn(
            'block size-4.5 rounded-full bg-white shadow-xs transition-transform',
            checked ? '-translate-x-4' : 'translate-x-0'
          )}
        />
      </span>
    </button>
  );
}

/* =========================================================================
   7. AmountInput — Calm fintech hairline numeric input
   ========================================================================= */

export function AmountInput({
  value,
  onChange,
  currency,
  placeholder = '0',
  label,
  autoFocus = false,
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  currency: string;
  placeholder?: string;
  label?: string;
  autoFocus?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && <label className="block text-xs font-semibold text-text-secondary">{label}</label>}
      <div className="flex items-center gap-2 rounded-2xl border border-border-default bg-bg-subtle/50 px-4 min-h-14 transition-colors focus-within:border-space-primary focus-within:bg-bg-surface">
        <input
          type="number"
          inputMode="decimal"
          step="any"
          min="0"
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          dir="ltr"
          className="w-full min-w-0 bg-transparent text-center text-2xl font-bold tabular-nums text-text-primary placeholder:text-text-muted/50 focus:outline-none"
        />
        <span className="text-sm font-medium text-text-muted shrink-0 select-none">{currency}</span>
      </div>
    </div>
  );
}

/* =========================================================================
   8. TransactionRow — Shared clean Mercury/Linear ledger row
   ========================================================================= */

export function TransactionRow({
  tx,
  currency,
  hideBalances,
  showCategory = false,
  customCategories,
  onEdit,
  onDelete,
}: {
  tx: FinanceTransaction;
  currency: string;
  hideBalances: boolean;
  showCategory?: boolean;
  customCategories?: readonly CustomFinanceCategory[];
  onEdit?: (tx: FinanceTransaction) => void;
  onDelete: (tx: FinanceTransaction) => void;
}) {
  const cat = getFinanceCategory(tx.categoryId, customCategories);
  const isIncome = tx.kind === 'income';
  const isDeposit = tx.kind === 'vault_deposit';
  const canEdit = Boolean(onEdit && (tx.kind === 'expense' || tx.kind === 'income'));
  const methodLabel = tx.paymentMethod ? PAYMENT_METHOD_META[tx.paymentMethod]?.labelAr : null;
  const sourceLabel =
    tx.sourceType === 'home_shopping'
      ? 'من المشتريات'
      : tx.sourceType === 'worship_charity'
        ? 'من العبادة'
        : tx.sourceType === 'wishlist'
          ? 'من عايز أجيبه'
          : null;

  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-bg-subtle/40">
      <div className="flex items-center gap-3 min-w-0">
        <FinanceIconTile size="md">
          <CategoryIcon
            categoryId={tx.categoryId}
            txKind={tx.kind}
            customCategories={customCategories}
            className="size-4"
          />
        </FinanceIconTile>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[13px] font-semibold text-text-primary truncate">
              {tx.title || cat.labelAr}
            </span>
            {tx.isImpulse && (
              <StatusPill tone="warning" className="px-2 py-0 text-[10px]">
                اندفاعي
              </StatusPill>
            )}
          </div>
          <div className="text-[11px] text-text-muted tabular-nums truncate mt-0.5">
            {tx.date}
            {showCategory && !isDeposit ? ` · ${cat.labelAr}` : ''}
            {isDeposit ? ' · تحويل لحصالة' : ''}
            {methodLabel ? ` · ${methodLabel}` : ''}
            {sourceLabel ? ` · ${sourceLabel}` : ''}
            {tx.notes ? ` · ${tx.notes}` : ''}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <MoneyValue
          amount={tx.amount}
          currency={currency}
          hidden={hideBalances}
          sign={isIncome ? 'plus' : 'minus'}
          tone={isIncome ? 'positive' : 'default'}
          size="sm"
        />
        {canEdit && onEdit && (
          <button
            type="button"
            onClick={() => onEdit(tx)}
            aria-label="تعديل الحركة"
            className="size-8 rounded-lg flex items-center justify-center text-text-muted/70 hover:text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
          >
            <Pencil className="size-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => onDelete(tx)}
          aria-label="حذف الحركة"
          className="size-8 rounded-lg flex items-center justify-center text-text-muted/70 hover:text-danger-text hover:bg-danger-soft transition-colors cursor-pointer"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
