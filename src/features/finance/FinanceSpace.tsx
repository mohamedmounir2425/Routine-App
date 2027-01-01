import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { liveQuery } from 'dexie';
import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Eye,
  EyeOff,
  LayoutGrid,
  LogIn,
  Moon,
  PieChart,
  PiggyBank,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sun,
  Trash2,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/database';
import {
  readPlannedHomeShoppingSummary,
  type PlannedHomeShoppingSummary,
} from '../../db/financeBridge';
import { useAuth, useSyncStatus } from '../../context/AuthContext';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useVisualViewport } from '../../hooks/useVisualViewport';
import { BottomNavBar, type BottomNavTab } from '../../components/ui/BottomNavBar';
import { ConfirmOverlay, ResponsiveOverlay } from '../../components/ui/ResponsiveOverlay';
import { cn } from '../../lib/utils';
import { getLocalDateString } from '../../utils/dateUtils';
import { computeCycleSnapshot, getCycleInfo, shiftCycleKey } from './financeEngine';
import {
  clearAllFinanceData,
  ensureFinanceInitialized,
  seedFinanceDemoData,
} from './financeDemoData';
import {
  createEmptyFinanceProfile,
  type CustomFinanceCategory,
  type CustomFinanceCategoryIconKey,
  type FinanceCommitment,
  type FinanceProfile,
  type FinanceTransaction,
  type FinanceVault,
  type FinanceWishlistItem,
  type QuickSpendPreset,
} from './financeModel';
import {
  addCustomFinanceCategory,
  deleteCustomFinanceCategory,
  updateFinanceProfile,
} from './financeRepository';
import {
  CategoryIcon,
  CUSTOM_CATEGORY_ICON_OPTIONS,
  FinanceIconTile,
  FinanceSwitchRow,
} from './components/FinanceUI';
import { FinanceOverviewView } from './views/FinanceOverviewView';

const QuickExpenseOverlay = lazy(() =>
  import('./components/QuickExpenseOverlay').then((m) => ({ default: m.QuickExpenseOverlay }))
);
const BalanceReconcileOverlay = lazy(() =>
  import('./components/BalanceReconcileOverlay').then((m) => ({ default: m.BalanceReconcileOverlay }))
);
const PaydaySplitOverlay = lazy(() =>
  import('./components/PaydaySplitOverlay').then((m) => ({ default: m.PaydaySplitOverlay }))
);
const FinanceCommitmentsView = lazy(() =>
  import('./views/FinanceCommitmentsView').then((m) => ({ default: m.FinanceCommitmentsView }))
);
const FinanceWishlistView = lazy(() =>
  import('./views/FinanceWishlistView').then((m) => ({ default: m.FinanceWishlistView }))
);
const FinanceInsightsView = lazy(() =>
  import('./views/FinanceInsightsView').then((m) => ({ default: m.FinanceInsightsView }))
);

export interface FinanceSpaceProps {
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

const NAV_TABS: readonly BottomNavTab[] = [
  { id: '/finance', label: 'الخلاصة', icon: Wallet },
  { id: '/finance/commitments', label: 'الالتزامات', icon: CalendarCheck },
  { id: '/finance/wishlist', label: 'الأهداف', icon: PiggyBank },
  { id: '/finance/insights', label: 'صرفي', icon: PieChart },
];

function getActiveTab(pathname: string): string {
  if (pathname.startsWith('/finance/commitments')) return '/finance/commitments';
  if (pathname.startsWith('/finance/wishlist')) return '/finance/wishlist';
  if (pathname.startsWith('/finance/insights')) return '/finance/insights';
  return '/finance';
}

export function FinanceSpace({ theme = 'dark', onToggleTheme }: FinanceSpaceProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const todayStr = useMemo(() => getLocalDateString(), []);
  const { user, openAuthModal, triggerSync } = useAuth();
  const { syncStatus } = useSyncStatus();
  const isMobile = useIsMobile();
  const { isKeyboardOpen } = useVisualViewport(isMobile);

  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<FinanceProfile>(() => createEmptyFinanceProfile());
  const [commitments, setCommitments] = useState<FinanceCommitment[]>([]);
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [vaults, setVaults] = useState<FinanceVault[]>([]);
  const [wishlist, setWishlist] = useState<FinanceWishlistItem[]>([]);
  const [plannedShopping, setPlannedShopping] = useState<PlannedHomeShoppingSummary | null>(null);

  const [selectedCycleKey, setSelectedCycleKey] = useState<string | null>(null);
  const [quickExpenseOpen, setQuickExpenseOpen] = useState(false);
  const [quickExpensePreset, setQuickExpensePreset] = useState<QuickSpendPreset | null>(null);
  const [editingTx, setEditingTx] = useState<FinanceTransaction | null>(null);
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const [paydayOpen, setPaydayOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [addingCatInSettings, setAddingCatInSettings] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState<CustomFinanceCategoryIconKey>('tag');
  const [savingCat, setSavingCat] = useState(false);
  const [deletingCustomCat, setDeletingCustomCat] = useState<CustomFinanceCategory | null>(null);

  const customCategories = profile.customCategories ?? [];

  const handleAddCustomCategory = async () => {
    const trimmed = newCatName.trim();
    if (!trimmed) {
      toast.error('اكتب اسم التصنيف أولاً');
      return;
    }
    setSavingCat(true);
    try {
      await addCustomFinanceCategory({ labelAr: trimmed, iconKey: newCatIcon });
      setNewCatName('');
      setNewCatIcon('tag');
      setAddingCatInSettings(false);
      toast.success(`تم إضافة تصنيف "${trimmed}"`);
    } catch (err) {
      toast.error('تعذر إضافة التصنيف');
      console.error(err);
    } finally {
      setSavingCat(false);
    }
  };

  const openQuickExpense = (preset?: QuickSpendPreset) => {
    setEditingTx(null);
    setQuickExpensePreset(preset ?? null);
    setQuickExpenseOpen(true);
  };

  const openEditTransaction = (tx: FinanceTransaction) => {
    setQuickExpensePreset(null);
    setEditingTx(tx);
    setQuickExpenseOpen(true);
  };

  useEffect(() => {
    let active = true;
    void ensureFinanceInitialized()
      .catch((err) => console.error('Failed to initialize finance space:', err))
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [todayStr]);

  useEffect(() => {
    const sub = liveQuery(async () => {
      const [p, c, t, v, w, shoppingSummary] = await Promise.all([
        db.financeProfile.get('default'),
        db.financeCommitments.toArray(),
        db.financeTransactions.toArray(),
        db.financeVaults.toArray(),
        db.financeWishlist.toArray(),
        readPlannedHomeShoppingSummary(),
      ]);
      return { p, c, t, v, w, shoppingSummary };
    }).subscribe({
      next: ({ p, c, t, v, w, shoppingSummary }) => {
        if (p) setProfile(p);
        setCommitments(c);
        setTransactions(t);
        setVaults(v);
        setWishlist(w);
        setPlannedShopping(shoppingSummary);
      },
      error: (err) => console.error('Finance liveQuery error:', err),
    });
    return () => sub.unsubscribe();
  }, []);

  const currentCycleInfo = useMemo(
    () => getCycleInfo(todayStr, profile.paydayDay),
    [todayStr, profile.paydayDay]
  );

  const activeCycleKey = selectedCycleKey ?? currentCycleInfo.cycleKey;

  const snapshot = useMemo(
    () => computeCycleSnapshot(profile, commitments, transactions, vaults, todayStr, activeCycleKey),
    [profile, commitments, transactions, vaults, todayStr, activeCycleKey]
  );

  const canGoNextCycle = activeCycleKey < currentCycleInfo.cycleKey;

  const goPrevCycle = () => setSelectedCycleKey(shiftCycleKey(activeCycleKey, -1));
  const goNextCycle = () => {
    const next = shiftCycleKey(activeCycleKey, 1);
    setSelectedCycleKey(next >= currentCycleInfo.cycleKey ? null : next);
  };

  const handleTogglePrivacy = async () => {
    await updateFinanceProfile({ hideBalances: !profile.hideBalances });
  };

  const handleResetDemo = async () => {
    setSelectedCycleKey(null);
    await seedFinanceDemoData(todayStr);
    toast.success('تم إعادة تحميل البيانات التجريبية');
  };

  const handleClearDemo = async () => {
    setSelectedCycleKey(null);
    await clearAllFinanceData();
    toast.success('تم مسح البيانات التجريبية — يمكنك البدء ببياناتك الآن');
  };

  const activeTab = getActiveTab(pathname);

  return (
    <div className="space-y-5 pb-24 md:pb-8">
      {/* Mobile Compact Header */}
      <header className="md:hidden sticky top-0 z-[var(--z-sticky)] -mx-4 px-4 h-14 flex items-center justify-between gap-2 bg-bg-surface/95 backdrop-blur-md border-b border-border-default">
        <div className="flex items-center gap-2.5 min-w-0">
          <FinanceIconTile size="sm" tone="accent">
            <Wallet className="size-4" strokeWidth={1.85} />
          </FinanceIconTile>
          <div className="min-w-0">
            <div className="text-sm font-bold text-text-primary truncate leading-tight">
              الماليات
            </div>
            <div className="flex items-center gap-1 text-[11px] font-medium text-text-muted tabular-nums leading-tight">
              <button
                type="button"
                onClick={goPrevCycle}
                aria-label="الدورة السابقة"
                className="inline-flex items-center hover:text-text-primary cursor-pointer"
              >
                <ChevronRight className="size-3.5" />
              </button>
              <span>دورة {snapshot.cycle.cycleKey}</span>
              <button
                type="button"
                disabled={!canGoNextCycle}
                onClick={goNextCycle}
                aria-label="الدورة التالية"
                className="inline-flex items-center hover:text-text-primary disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="size-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => {
                void triggerSync();
                toast.success('جارٍ مزامنة بيانات الماليات لحسابك…');
              }}
              aria-label="حسابك والمزامنة السحابية"
              title={`مسجل دخول: ${user.email ?? 'حسابك'} — اضغط للمزامنة`}
              className="size-9 rounded-xl border border-border-default bg-bg-surface flex items-center justify-center text-emerald-600 dark:text-emerald-400 hover:bg-bg-subtle transition-colors cursor-pointer"
            >
              <Cloud className={cn('size-4', syncStatus === 'syncing' && 'animate-pulse')} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal()}
              aria-label="تسجيل الدخول للمزامنة"
              title="تسجيل الدخول بنفس حسابك"
              className="h-9 px-2.5 rounded-xl border border-space-primary/35 bg-space-primary/10 inline-flex items-center gap-1 text-[11px] font-bold text-space-primary hover:bg-space-primary/15 transition-colors cursor-pointer"
            >
              <LogIn className="size-3.5" />
              <span>دخول</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleTogglePrivacy()}
            aria-label={profile.hideBalances ? 'إظهار الأرقام' : 'إخفاء الأرقام'}
            className="size-9 rounded-xl border border-border-default bg-bg-surface flex items-center justify-center text-text-secondary hover:bg-bg-subtle transition-colors cursor-pointer"
          >
            {profile.hideBalances ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="إعدادات الربط"
            className="size-9 rounded-xl border border-border-default bg-bg-surface flex items-center justify-center text-text-secondary hover:bg-bg-subtle transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="size-4" />
          </button>
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="تبديل المظهر"
              className="size-9 rounded-xl border border-border-default bg-bg-surface flex items-center justify-center text-text-secondary hover:bg-bg-subtle transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/spaces')}
            aria-label="كل المساحات"
            className="size-9 rounded-xl border border-border-default bg-bg-surface flex items-center justify-center text-text-secondary hover:bg-bg-subtle transition-colors cursor-pointer"
          >
            <LayoutGrid className="size-4" />
          </button>
        </div>
      </header>

      {/* Desktop Header */}
      <div className="hidden md:flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-text-primary">
              الماليات والمصروفات
            </h1>
            <p className="text-xs text-text-muted mt-0.5 tabular-nums">
              {snapshot.cycle.startDate} — {snapshot.cycle.endDate}
              {snapshot.cycle.isCurrentCycle ? ` · باقي ${snapshot.cycle.daysRemaining} يوم` : ' · أرشيف'}
            </p>
          </div>

          {/* Cycle Switcher */}
          <div className="inline-flex items-center gap-1 rounded-xl border border-border-default bg-bg-surface px-1 py-1 text-xs font-semibold text-text-secondary tabular-nums">
            <button
              type="button"
              onClick={goPrevCycle}
              aria-label="الدورة السابقة"
              className="size-7 rounded-lg flex items-center justify-center hover:bg-bg-subtle hover:text-text-primary cursor-pointer"
            >
              <ChevronRight className="size-4" />
            </button>
            <span className="px-2">{snapshot.cycle.cycleKey}</span>
            <button
              type="button"
              disabled={!canGoNextCycle}
              onClick={goNextCycle}
              aria-label="الدورة التالية"
              className="size-7 rounded-lg flex items-center justify-center hover:bg-bg-subtle hover:text-text-primary disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="size-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => {
                void triggerSync();
                toast.success('جارٍ مزامنة بيانات الماليات لحسابك…');
              }}
              title={`مسجل دخول: ${user.email ?? 'حسابك'} — اضغط للمزامنة`}
              className="min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 transition-colors cursor-pointer"
            >
              <Cloud className={cn('size-3.5', syncStatus === 'syncing' && 'animate-pulse')} />
              <span className="max-w-[140px] truncate">
                {syncStatus === 'syncing'
                  ? 'جارٍ المزامنة…'
                  : (user.user_metadata?.full_name as string | undefined) ||
                    user.email?.split('@')[0] ||
                    'حسابك متزامن'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-space-primary/35 bg-space-primary/10 px-3 text-xs font-bold text-space-primary hover:bg-space-primary/15 transition-colors cursor-pointer"
            >
              <LogIn className="size-3.5" />
              <span>تسجيل الدخول</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleTogglePrivacy()}
            aria-label={profile.hideBalances ? 'إظهار الأرقام' : 'إخفاء الأرقام'}
            className="min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-border-default bg-bg-surface px-3 text-xs font-semibold text-text-secondary hover:bg-bg-subtle hover:text-text-primary transition-colors cursor-pointer"
          >
            {profile.hideBalances ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
            <span>{profile.hideBalances ? 'إظهار' : 'إخفاء'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="إعدادات الربط التلقائي"
            className="size-9 inline-flex items-center justify-center rounded-xl border border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle hover:text-text-primary transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setReconcileOpen(true)}
            className="min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-border-default bg-bg-surface px-3 text-xs font-semibold text-text-secondary hover:bg-bg-subtle hover:text-text-primary transition-colors cursor-pointer"
          >
            <RefreshCw className="size-3.5" />
            <span>تحديث الرصيد</span>
          </button>
          <button
            type="button"
            onClick={() => openQuickExpense()}
            className="min-h-9 inline-flex items-center gap-1.5 rounded-xl bg-space-primary px-3.5 text-xs font-bold text-space-primary-fg hover:bg-space-primary-hover transition-colors cursor-pointer"
          >
            <Plus className="size-3.5" strokeWidth={2.4} />
            <span>حركة جديدة</span>
          </button>
        </div>
      </div>

      {/* Routed Tab Views */}
      {!ready ? (
        <div className="py-12 text-center text-xs font-medium text-text-muted">
          جارٍ تجهيز مساحة الماليات…
        </div>
      ) : (
        <Suspense fallback={<div className="min-h-[40vh]" />}>
          <Routes>
            <Route
              index
              element={
                <FinanceOverviewView
                  profile={profile}
                  snapshot={snapshot}
                  plannedShopping={plannedShopping}
                  onOpenQuickExpense={openQuickExpense}
                  onEditTransaction={openEditTransaction}
                  onOpenReconcile={() => setReconcileOpen(true)}
                  onOpenPaydaySplit={() => setPaydayOpen(true)}
                  onReturnCurrentCycle={() => setSelectedCycleKey(null)}
                  onResetDemo={() => void handleResetDemo()}
                  onClearDemo={() => void handleClearDemo()}
                />
              }
            />
            <Route
              path="commitments"
              element={
                <FinanceCommitmentsView
                  profile={profile}
                  commitments={commitments}
                  vaults={vaults}
                  wishlist={wishlist}
                  snapshot={snapshot}
                />
              }
            />
            <Route
              path="wishlist"
              element={
                <FinanceWishlistView
                  profile={profile}
                  vaults={vaults}
                  wishlist={wishlist}
                  snapshot={snapshot}
                  todayStr={todayStr}
                />
              }
            />
            <Route
              path="insights"
              element={
                <FinanceInsightsView
                  profile={profile}
                  commitments={commitments}
                  transactions={transactions}
                  vaults={vaults}
                  snapshot={snapshot}
                  todayStr={todayStr}
                  onSelectCycle={(ck) =>
                    setSelectedCycleKey(ck === currentCycleInfo.cycleKey ? null : ck)
                  }
                  onEditTransaction={openEditTransaction}
                />
              }
            />
            <Route path="*" element={<Navigate to="/finance" replace />} />
          </Routes>
        </Suspense>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <div className="md:hidden">
        <BottomNavBar
          tabs={NAV_TABS}
          activeTab={activeTab}
          onTabChange={(tabId) => navigate(tabId)}
          onAddTask={() => openQuickExpense()}
          addButtonLabel="تسجيل مصروف أو دخل"
          ariaLabel="تنقل مساحة الماليات"
          hidden={isKeyboardOpen}
          dir="rtl"
        />
      </div>

      {/* Global Finance Overlays */}
      {(quickExpenseOpen || Boolean(editingTx)) && (
        <Suspense fallback={null}>
          <QuickExpenseOverlay
            open={quickExpenseOpen}
            onOpenChange={(next) => {
              setQuickExpenseOpen(next);
              if (!next) setEditingTx(null);
            }}
            currency={profile.currency}
            customCategories={customCategories}
            initialPreset={quickExpensePreset}
            editing={editingTx}
          />
        </Suspense>
      )}
      {reconcileOpen && (
        <Suspense fallback={null}>
          <BalanceReconcileOverlay
            open={reconcileOpen}
            onOpenChange={setReconcileOpen}
            snapshot={snapshot}
            currency={profile.currency}
            hideBalances={profile.hideBalances}
            todayStr={todayStr}
          />
        </Suspense>
      )}
      {paydayOpen && (
        <Suspense fallback={null}>
          <PaydaySplitOverlay
            open={paydayOpen}
            onOpenChange={setPaydayOpen}
            profile={profile}
            totalCommitments={snapshot.totalCommitments}
            plannedSavings={snapshot.plannedVaultSavings}
            todayStr={todayStr}
          />
        </Suspense>
      )}

      {/* Space Settings & Integrations Overlay */}
      <ResponsiveOverlay
        open={settingsOpen}
        onOpenChange={(next) => {
          setSettingsOpen(next);
          if (!next) {
            setAddingCatInSettings(false);
            setNewCatName('');
            setNewCatIcon('tag');
          }
        }}
        kind="details"
        title="إعدادات المساحة والربط"
        description="تحكم في الربط التلقائي والتصنيفات المخصصة للمصروفات"
      >
        <div className="flex flex-col gap-5 [&>*]:shrink-0 py-1">
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-text-secondary">الربط التلقائي</h3>
            <div className="flex flex-col gap-2.5">
              <FinanceSwitchRow
                label="استلام مشتريات المنزل"
                description="يسجّل إجمالي الفاتورة تلقائياً في بند طلبات البيت عند إدخال التكلفة"
                checked={profile.autoImportHomeShopping !== false}
                onChange={(next) => void updateFinanceProfile({ autoImportHomeShopping: next })}
              />
              <FinanceSwitchRow
                label="الصدقات من مساحة العبادة"
                description="يسجّل مبلغ الصدقة تلقائياً في بند صدقات وخير دون تكرار"
                checked={profile.autoImportWorshipCharity !== false}
                onChange={(next) => void updateFinanceProfile({ autoImportWorshipCharity: next })}
              />
            </div>
          </div>

          <div className="border-t border-border-subtle pt-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-text-secondary">
                التصنيفات المخصصة ({customCategories.length})
              </h3>
              <button
                type="button"
                onClick={() => setAddingCatInSettings((prev) => !prev)}
                className="min-h-8 inline-flex items-center gap-1 rounded-lg border border-border-default bg-bg-surface px-2.5 text-[11px] font-semibold text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
              >
                <Plus className="size-3" />
                <span>إضافة</span>
              </button>
            </div>

            {addingCatInSettings && (
              <div className="rounded-xl border border-border-default bg-bg-subtle/50 p-3 space-y-2.5">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleAddCustomCategory();
                    }
                  }}
                  placeholder="اسم التصنيف، مثال: دروس أو صيانة"
                  className="w-full min-h-10 rounded-xl border border-border-default bg-bg-surface px-3 text-base sm:text-sm text-text-primary placeholder:text-text-muted focus:border-space-primary focus:outline-none"
                />
                <div className="grid grid-cols-6 gap-1.5">
                  {CUSTOM_CATEGORY_ICON_OPTIONS.map(({ key, label, Icon }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setNewCatIcon(key)}
                      aria-label={label}
                      title={label}
                      className={cn(
                        'min-h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer',
                        newCatIcon === key
                          ? 'border-space-border bg-space-soft text-space-text'
                          : 'border-border-default bg-bg-surface text-text-secondary hover:bg-bg-subtle'
                      )}
                    >
                      <Icon className="size-4" strokeWidth={1.85} />
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAddingCatInSettings(false);
                      setNewCatName('');
                      setNewCatIcon('tag');
                    }}
                    className="min-h-8 rounded-lg px-3 text-xs font-semibold text-text-secondary hover:bg-bg-surface cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    disabled={savingCat || !newCatName.trim()}
                    onClick={() => void handleAddCustomCategory()}
                    className="min-h-8 rounded-lg bg-space-primary px-3 text-xs font-bold text-space-primary-fg hover:bg-space-primary-hover disabled:opacity-45 cursor-pointer"
                  >
                    {savingCat ? 'جارٍ الإضافة…' : 'إضافة'}
                  </button>
                </div>
              </div>
            )}

            {customCategories.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border-default p-4 text-center text-xs text-text-muted">
                لم تُضف تصنيفات مخصصة بعد. يمكنك إضافتها من هنا أو أثناء تسجيل أي مصروف.
              </p>
            ) : (
              <div className="rounded-xl border border-border-default bg-bg-surface divide-y divide-border-subtle overflow-hidden">
                {customCategories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FinanceIconTile size="sm">
                        <CategoryIcon categoryId={cat.id} iconKey={cat.iconKey} className="size-4" />
                      </FinanceIconTile>
                      <span className="text-xs font-semibold text-text-primary truncate">
                        {cat.labelAr}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeletingCustomCat(cat)}
                      aria-label={`حذف تصنيف ${cat.labelAr}`}
                      className="size-8 rounded-lg flex items-center justify-center text-text-muted hover:text-danger-text hover:bg-danger-soft transition-colors cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={Boolean(deletingCustomCat)}
        onCancel={() => setDeletingCustomCat(null)}
        tone="danger"
        title="حذف التصنيف المخصص؟"
        description={
          deletingCustomCat
            ? `سيتم حذف "${deletingCustomCat.labelAr}" من قائمة التصنيفات. الحركات السابقة ستبقى محفوظة في السجل.`
            : undefined
        }
        confirmLabel="حذف"
        cancelLabel="إلغاء"
        onConfirm={async () => {
          if (!deletingCustomCat) return;
          await deleteCustomFinanceCategory(deletingCustomCat.id);
          toast.success(`تم حذف تصنيف "${deletingCustomCat.labelAr}"`);
          setDeletingCustomCat(null);
        }}
      />
    </div>
  );
}
