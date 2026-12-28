import { useEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { liveQuery } from 'dexie';
import {
  CalendarCheck,
  Eye,
  EyeOff,
  LayoutGrid,
  Moon,
  PieChart,
  PiggyBank,
  Plus,
  RefreshCw,
  Sun,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/database';
import { BottomNavBar, type BottomNavTab } from '../../components/ui/BottomNavBar';
import { getLocalDateString } from '../../utils/dateUtils';
import { computeCycleSnapshot } from './financeEngine';
import {
  clearAllFinanceData,
  ensureFinanceInitialized,
  seedFinanceDemoData,
} from './financeDemoData';
import {
  createEmptyFinanceProfile,
  type FinanceCommitment,
  type FinanceProfile,
  type FinanceTransaction,
  type FinanceVault,
  type FinanceWishlistItem,
  type QuickSpendPreset,
} from './financeModel';
import { updateFinanceProfile } from './financeRepository';
import { FinanceIconTile } from './components/FinanceUI';
import { QuickExpenseOverlay } from './components/QuickExpenseOverlay';
import { BalanceReconcileOverlay } from './components/BalanceReconcileOverlay';
import { PaydaySplitOverlay } from './components/PaydaySplitOverlay';
import { FinanceOverviewView } from './views/FinanceOverviewView';
import { FinanceCommitmentsView } from './views/FinanceCommitmentsView';
import { FinanceWishlistView } from './views/FinanceWishlistView';
import { FinanceInsightsView } from './views/FinanceInsightsView';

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

  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<FinanceProfile>(() => createEmptyFinanceProfile());
  const [commitments, setCommitments] = useState<FinanceCommitment[]>([]);
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [vaults, setVaults] = useState<FinanceVault[]>([]);
  const [wishlist, setWishlist] = useState<FinanceWishlistItem[]>([]);

  const [quickExpenseOpen, setQuickExpenseOpen] = useState(false);
  const [quickExpensePreset, setQuickExpensePreset] = useState<QuickSpendPreset | null>(null);
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const [paydayOpen, setPaydayOpen] = useState(false);

  const openQuickExpense = (preset?: QuickSpendPreset) => {
    setQuickExpensePreset(preset ?? null);
    setQuickExpenseOpen(true);
  };

  useEffect(() => {
    let active = true;
    void ensureFinanceInitialized(todayStr)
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
      const [p, c, t, v, w] = await Promise.all([
        db.financeProfile.get('default'),
        db.financeCommitments.toArray(),
        db.financeTransactions.toArray(),
        db.financeVaults.toArray(),
        db.financeWishlist.toArray(),
      ]);
      return { p, c, t, v, w };
    }).subscribe({
      next: ({ p, c, t, v, w }) => {
        if (p) setProfile(p);
        setCommitments(c);
        setTransactions(t);
        setVaults(v);
        setWishlist(w);
      },
      error: (err) => console.error('Finance liveQuery error:', err),
    });
    return () => sub.unsubscribe();
  }, []);

  const snapshot = useMemo(
    () => computeCycleSnapshot(profile, commitments, transactions, vaults, todayStr),
    [profile, commitments, transactions, vaults, todayStr]
  );

  const handleTogglePrivacy = async () => {
    await updateFinanceProfile({ hideBalances: !profile.hideBalances });
  };

  const handleResetDemo = async () => {
    await seedFinanceDemoData(todayStr);
    toast.success('تم إعادة تحميل البيانات التجريبية');
  };

  const handleClearDemo = async () => {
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
            <div className="text-[11px] font-medium text-text-muted tabular-nums leading-tight">
              دورة {snapshot.cycle.cycleKey} · قبض يوم {profile.paydayDay}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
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
            onClick={() => setReconcileOpen(true)}
            aria-label="تحديث الرصيد"
            className="size-9 rounded-xl border border-border-default bg-bg-surface flex items-center justify-center text-text-secondary hover:bg-bg-subtle transition-colors cursor-pointer"
          >
            <RefreshCw className="size-4" />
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
        <div>
          <h1 className="text-xl font-bold tracking-tight text-text-primary">
            الماليات والمصروفات
          </h1>
          <p className="text-xs text-text-muted mt-0.5 tabular-nums">
            الدورة الحالية: {snapshot.cycle.startDate} — {snapshot.cycle.endDate} · باقي {snapshot.cycle.daysRemaining} يوم
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleTogglePrivacy()}
            aria-label={profile.hideBalances ? 'إظهار الأرقام' : 'إخفاء الأرقام'}
            className="min-h-9 inline-flex items-center gap-1.5 rounded-xl border border-border-default bg-bg-surface px-3 text-xs font-semibold text-text-secondary hover:bg-bg-subtle hover:text-text-primary transition-colors cursor-pointer"
          >
            {profile.hideBalances ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
            <span>{profile.hideBalances ? 'إظهار الأرقام' : 'إخفاء الأرقام'}</span>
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
            <span>مصروف جديد</span>
          </button>
        </div>
      </div>

      {/* Routed Tab Views */}
      {!ready ? (
        <div className="py-12 text-center text-xs font-medium text-text-muted">
          جارٍ تجهيز مساحة الماليات…
        </div>
      ) : (
        <Routes>
          <Route
            index
            element={
              <FinanceOverviewView
                profile={profile}
                snapshot={snapshot}
                onOpenQuickExpense={openQuickExpense}
                onOpenReconcile={() => setReconcileOpen(true)}
                onOpenPaydaySplit={() => setPaydayOpen(true)}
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
            element={<FinanceInsightsView profile={profile} snapshot={snapshot} />}
          />
          <Route path="*" element={<Navigate to="/finance" replace />} />
        </Routes>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <div className="md:hidden">
        <BottomNavBar
          tabs={NAV_TABS}
          activeTab={activeTab}
          onTabChange={(tabId) => navigate(tabId)}
          onAddTask={() => openQuickExpense()}
          addButtonLabel="تسجيل مصروف سريع"
          ariaLabel="تنقل مساحة الماليات"
          dir="rtl"
        />
      </div>

      {/* Global Finance Overlays */}
      <QuickExpenseOverlay
        open={quickExpenseOpen}
        onOpenChange={setQuickExpenseOpen}
        currency={profile.currency}
        initialPreset={quickExpensePreset}
      />
      <BalanceReconcileOverlay
        open={reconcileOpen}
        onOpenChange={setReconcileOpen}
        snapshot={snapshot}
        currency={profile.currency}
        hideBalances={profile.hideBalances}
        todayStr={todayStr}
      />
      <PaydaySplitOverlay
        open={paydayOpen}
        onOpenChange={setPaydayOpen}
        profile={profile}
        totalCommitments={snapshot.totalCommitments}
        plannedSavings={snapshot.plannedVaultSavings}
        todayStr={todayStr}
      />
    </div>
  );
}
