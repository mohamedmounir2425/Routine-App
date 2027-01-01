import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { liveQuery } from 'dexie';
import { toast } from 'sonner';
import {
  BatteryLow,
  Bell,
  CircleX,
  Cloud,
  Compass,
  GraduationCap,
  LayoutGrid,
  ListChecks,
  Moon,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { db } from '../../db/database';
import { migrateLegacyPlanMetaToDexie } from '../../db/goalTargetsQueries';
import {
  PLAN_META_CHANGED_EVENT,
  getLastWeeklyReviewDate,
  isLowEnergyModeToday,
  setLowEnergyModeToday,
} from '../../db/planMetaStore';
import { useAuth, useSyncStatus } from '../../context/AuthContext';
import { BottomNavBar, type BottomNavTab } from '../../components/ui/BottomNavBar';
import { ResponsiveOverlay } from '../../components/ui/ResponsiveOverlay';
import { useBackClose } from '../../hooks/useBackClose';
import { addDaysToLocalDate, getLocalDateString } from '../../utils/dateUtils';
import { cn } from '../../lib/utils';
import { PlansWorkspaceShell } from './PlansWorkspaceShell';
import { usePlansPrefs } from './plansPrefs';
const PlanModal = lazy(() =>
  import('./list/PlanModal').then((m) => ({ default: m.PlanModal }))
);
import { PlansSharingProvider, usePlansSharing } from './sharing/PlansSharingContext';
const PartnersManageSheet = lazy(() =>
  import('./sharing/PartnersManageSheet').then((m) => ({ default: m.PartnersManageSheet }))
);
import { WorkspaceBootSkeleton } from '../../components/layout/WorkspaceBootSkeleton';

const PlansOverview = lazy(() => import('./PlansOverview').then((m) => ({ default: m.PlansOverview })));
const PlansListView = lazy(() => import('./list/PlansListView').then((m) => ({ default: m.PlansListView })));
const PlansAmbitionsView = lazy(() => import('./ambitions/PlansAmbitionsView').then((m) => ({ default: m.PlansAmbitionsView })));
const PlansRewardsView = lazy(() => import('./rewards/PlansRewardsView').then((m) => ({ default: m.PlansRewardsView })));
const PlansLearningView = lazy(() => import('./learning/PlansLearningView').then((m) => ({ default: m.PlansLearningView })));
const PlansMasterTasksView = lazy(() => import('./tasks/PlansMasterTasksView').then((m) => ({ default: m.PlansMasterTasksView })));
const PlanRoadmapView = lazy(() => import('./roadmap/PlanRoadmapView').then((m) => ({ default: m.PlanRoadmapView })));

export interface PlansSpaceProps {
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

const PLAN_LIST_SPACE_CHIPS = [
  { value: 'all', label: 'الكل' },
  { value: 'work', label: 'العمل' },
  { value: 'home', label: 'المنزل' },
  { value: 'worship', label: 'العبادات' },
  { value: 'health', label: 'الصحة' },
  { value: 'finance', label: 'الماليات' },
  { value: 'plans', label: 'خطط خاصة' },
] as const;

const PLAN_CATEGORY_CHIPS = [
  { value: 'all', label: 'الكل' },
  { value: 'faith', label: 'إيماني' },
  { value: 'career', label: 'مهني' },
  { value: 'finance', label: 'مالي' },
  { value: 'health', label: 'صحي' },
  { value: 'personal', label: 'شخصي' },
] as const;

const LEARNING_SPACE_CHIPS = [
  { value: 'all', label: 'الكل' },
  { value: 'worship', label: 'العبادات' },
  { value: 'work', label: 'العمل' },
  { value: 'personal', label: 'شخصي' },
] as const;

const TASK_SPACE_CHIPS = [
  { value: 'all', label: 'الكل' },
  { value: 'plans', label: 'الخطط' },
  { value: 'work', label: 'العمل' },
  { value: 'worship', label: 'العبادات' },
  { value: 'home', label: 'المنزل' },
  { value: 'health', label: 'الصحة' },
] as const;

function getActiveTabId(pathname: string): string {
  if (pathname === '/plans' || pathname === '/plans/') return '/plans';
  if (
    pathname.startsWith('/plans/list') ||
    pathname.startsWith('/plans/ambitions') ||
    pathname.startsWith('/plans/roadmap')
  ) {
    return '/plans/list';
  }
  if (pathname.startsWith('/plans/rewards')) return '/plans/rewards';
  if (pathname.startsWith('/plans/tasks')) return '/plans/tasks';
  if (pathname.startsWith('/plans/learning')) return '/plans/list';
  return '/plans';
}

const PlansSpaceInner: React.FC<PlansSpaceProps> = ({ theme = 'dark', onToggleTheme }) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, openAuthModal, triggerSync } = useAuth();
  const { syncStatus } = useSyncStatus();
  const [prefs, updatePrefs] = usePlansPrefs();
  const {
    unreadCount,
    pendingIncomingInvites,
    partnersSheetOpen,
    setNotifOpen,
    setPartnersSheetOpen,
  } = usePlansSharing();
  const todayStr = useMemo(() => getLocalDateString(), []);

  // Run one-time idempotent migration from legacy localStorage planMetaStore to Dexie
  useEffect(() => {
    void migrateLegacyPlanMetaToDexie();
  }, []);

  const isOnList = pathname === '/plans/list' || pathname === '/plans/ambitions';
  const isOnLearning = pathname === '/plans/learning';
  const isOnTasks = pathname === '/plans/tasks';
  const isSearchableRoute = isOnList || isOnLearning || isOnTasks;
  const urlQuery = searchParams.get('q') ?? '';

  const activeStripConfig = useMemo(() => {
    if (pathname === '/plans/list') {
      return {
        paramKey: 'space',
        activeValue: searchParams.get('space') ?? 'all',
        chips: PLAN_LIST_SPACE_CHIPS,
      };
    }
    if (pathname === '/plans/ambitions') {
      return {
        paramKey: 'cat',
        activeValue: searchParams.get('cat') ?? 'all',
        chips: PLAN_CATEGORY_CHIPS,
      };
    }
    if (isOnLearning) {
      return {
        paramKey: 'space',
        activeValue: searchParams.get('space') ?? 'all',
        chips: LEARNING_SPACE_CHIPS,
      };
    }
    if (isOnTasks) {
      return {
        paramKey: 'space',
        activeValue: searchParams.get('space') ?? 'all',
        chips: TASK_SPACE_CHIPS,
      };
    }
    return null;
  }, [pathname, isOnLearning, isOnTasks, searchParams]);

  const [navHidden, setNavHidden] = useState(false);
  const [searchPillExpanded, setSearchPillExpanded] = useState(false);
  const [pillInput, setPillInput] = useState(urlQuery);
  const [routeFilterCount, setRouteFilterCount] = useState(0);
  const [hubOpen, setHubOpen] = useState(false);
  const [quickPlanModalOpen, setQuickPlanModalOpen] = useState(false);
  const [openTodayTasksCount, setOpenTodayTasksCount] = useState(0);
  const [lowEnergy, setLowEnergy] = useState<boolean>(() => isLowEnergyModeToday(todayStr));
  const [lastReviewDate, setLastReviewDate] = useState<string | null>(() => getLastWeeklyReviewDate());

  const lastScrollYRef = useRef(0);
  const pillInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPillInput(urlQuery);
  }, [urlQuery]);

  // Listen to live filter count dispatched by PlansListView / PlansLearningView / PlansMasterTasksView
  useEffect(() => {
    if (!isSearchableRoute) {
      setRouteFilterCount(0);
      return;
    }
    setRouteFilterCount(0);
    const onFilterCount = (event: Event) => {
      const detail = (event as CustomEvent<{ count: number }>).detail;
      if (typeof detail?.count === 'number') {
        setRouteFilterCount(detail.count);
      }
    };
    window.addEventListener('plans:filter-count', onFilterCount);
    return () => window.removeEventListener('plans:filter-count', onFilterCount);
  }, [isSearchableRoute, pathname]);

  // Live badge count for open goal-linked tasks (matches PlansWorkspaceShell sidebar count)
  useEffect(() => {
    const sub = liveQuery(async () => {
      const tasks = await db.tasks.toArray();
      return tasks.filter(
        (t) =>
          !t.isRecurring &&
          !t.isCompleted &&
          (Boolean(t.planId) || t.spaceId === 'plans')
      ).length;
    }).subscribe({
      next: setOpenTodayTasksCount,
    });
    return () => sub.unsubscribe();
  }, [todayStr]);

  // Keep low-energy mode and weekly review status synced across views & midnight / tabs
  useEffect(() => {
    const onMeta = () => {
      setLowEnergy(isLowEnergyModeToday(getLocalDateString()));
      setLastReviewDate(getLastWeeklyReviewDate());
    };
    window.addEventListener(PLAN_META_CHANGED_EVENT, onMeta);
    window.addEventListener('storage', onMeta);
    return () => {
      window.removeEventListener(PLAN_META_CHANGED_EVENT, onMeta);
      window.removeEventListener('storage', onMeta);
    };
  }, [todayStr]);

  const totalNotifBadge = unreadCount + pendingIncomingInvites.length;

  const showHubDot = useMemo(() => {
    const afterEightPm = new Date().getHours() >= 20;
    const reviewThreshold = addDaysToLocalDate(todayStr, -6);
    const reviewDue = !lastReviewDate || lastReviewDate < reviewThreshold;
    return afterEightPm || reviewDue || totalNotifBadge > 0;
  }, [lastReviewDate, todayStr, totalNotifBadge]);

  // Reset mobile nav visibility on route change
  useEffect(() => {
    setNavHidden(false);
    setSearchPillExpanded(false);
    lastScrollYRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
  }, [pathname]);

  // Scroll-aware mobile bottom nav
  useEffect(() => {
    const THRESHOLD = 12;
    const onScroll = () => {
      if (hubOpen || searchPillExpanded || quickPlanModalOpen) return;
      const y = window.scrollY;
      if (y < 56) {
        setNavHidden(false);
        lastScrollYRef.current = y;
        return;
      }
      const delta = y - lastScrollYRef.current;
      if (Math.abs(delta) < THRESHOLD) return;
      setNavHidden(delta > 0);
      lastScrollYRef.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [hubOpen, searchPillExpanded, quickPlanModalOpen]);

  const closeSearchPill = () => {
    setSearchPillExpanded(false);
    if (typeof window !== 'undefined' && window.scrollY < 56) {
      setNavHidden(false);
    }
  };

  const scrollListToTop = () => {
    if (typeof window !== 'undefined' && window.scrollY > 40) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useBackClose(searchPillExpanded, closeSearchPill);

  useEffect(() => {
    if (searchPillExpanded) {
      const id = requestAnimationFrame(() => pillInputRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [searchPillExpanded]);

  const updateUrlParam = (key: string, value: string) => {
    setSearchParams(
      (curr) => {
        const next = new URLSearchParams(curr);
        if (value && value !== 'all') next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true }
    );
  };

  const triggerOverviewAction = (action: 'vault' | 'shutdown' | 'review') => {
    setHubOpen(false);
    if (pathname === '/plans' || pathname === '/plans/') {
      window.dispatchEvent(new CustomEvent(`plans:open-${action}`));
    } else {
      navigate(`/plans?action=${action}`);
    }
  };

  const handleToggleLowEnergy = () => {
    const next = !lowEnergy;
    setLowEnergyModeToday(next, todayStr);
    setLowEnergy(next);
    toast(next ? 'تم تفعيل وضع الحد الأدنى لليوم' : 'تمت العودة للمعدل الطبيعي لليوم');
  };

  const activeTabId = getActiveTabId(pathname);

  const handleTabChange = (to: string) => {
    if (to === activeTabId) {
      if (to === '/plans/list' && (pathname.startsWith('/plans/roadmap') || pathname.startsWith('/plans/ambitions'))) {
        navigate('/plans/list');
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    navigate(to);
  };

  const navTabs: BottomNavTab[] = [
    { id: '/plans', label: 'الرئيسية', icon: Compass },
    { id: '/plans/list', label: 'الخطط', icon: Target },
    { id: '/plans/rewards', label: 'المكافآت', icon: Trophy },
    {
      id: '/plans/tasks',
      label: 'المهام',
      icon: ListChecks,
      badge: openTodayTasksCount,
    },
  ];

  const barHidden = (navHidden || searchPillExpanded) && !hubOpen && !quickPlanModalOpen;

  return (
    <PlansWorkspaceShell
      theme={theme}
      onToggleTheme={onToggleTheme}
      prefs={prefs}
      onUpdatePrefs={updatePrefs}
      lowEnergy={lowEnergy}
      onToggleLowEnergy={handleToggleLowEnergy}
      onNewPlan={() => setQuickPlanModalOpen(true)}
      onOpenReview={() => triggerOverviewAction('review')}
      onOpenShutdown={() => triggerOverviewAction('shutdown')}
      onOpenVault={() => navigate('/plans/rewards')}
      onOpenPartners={() => setPartnersSheetOpen(true)}
    >
      <Suspense fallback={<WorkspaceBootSkeleton variant="app" compact />}>
        <Routes>
          <Route index element={<PlansOverview />} />
          <Route path="list" element={<PlansListView />} />
          <Route path="ambitions" element={<PlansAmbitionsView />} />
          <Route path="rewards" element={<PlansRewardsView />} />
          <Route path="roadmap/:planId" element={<PlanRoadmapView />} />
          <Route path="learning" element={<PlansLearningView />} />
          <Route path="tasks" element={<PlansMasterTasksView />} />
          <Route path="goals" element={<Navigate to="/plans/list" replace />} />
          <Route path="progress" element={<Navigate to="/plans" replace />} />
          <Route path="*" element={<Navigate to="/plans" replace />} />
        </Routes>
      </Suspense>

      {/* ================= 1-TAP THUMB-ZONE FILTER STRIP (Above BottomNavBar on Mobile) ================= */}
      <AnimatePresence>
        {activeStripConfig && !barHidden && (
          <motion.div
            key={`thumb-strip-${pathname}`}
            initial={{ y: 18, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 18, opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            dir="rtl"
            className="fixed inset-x-3 bottom-[calc(88px+env(safe-area-inset-bottom))] z-[35] flex justify-center md:hidden pointer-events-none"
          >
            <div className="pointer-events-auto flex max-w-full items-center gap-1 rounded-full border border-border-default bg-bg-surface/94 px-1.5 py-1 shadow-[var(--shadow-card)] backdrop-blur-xl">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {activeStripConfig.chips.map((chip) => {
                  const active = activeStripConfig.activeValue === chip.value;
                  return (
                    <button
                      key={chip.value}
                      type="button"
                      onClick={() => {
                        updateUrlParam(activeStripConfig.paramKey, chip.value);
                        scrollListToTop();
                      }}
                      className={cn(
                        'shrink-0 whitespace-nowrap rounded-full px-3 h-8 text-[11.5px] font-bold transition-colors cursor-pointer',
                        active
                          ? 'bg-space-primary text-space-primary-fg shadow-xs'
                          : 'text-text-secondary hover:text-text-primary'
                      )}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              <span aria-hidden="true" className="h-4 w-px bg-border-default shrink-0 mx-0.5" />

              <button
                type="button"
                aria-label="خيارات تصفية إضافية"
                onClick={() => window.dispatchEvent(new CustomEvent('plans:open-filters'))}
                className={cn(
                  'relative grid size-8 shrink-0 place-items-center rounded-full transition-colors cursor-pointer',
                  routeFilterCount > 0
                    ? 'bg-space-soft text-space-text'
                    : 'text-text-muted hover:text-text-primary'
                )}
              >
                <SlidersHorizontal className="size-3.5" />
                {routeFilterCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -start-0.5 grid size-3.5 place-items-center rounded-full bg-space-primary text-[8px] font-black tabular-nums text-space-primary-fg"
                  >
                    {routeFilterCount}
                  </span>
                )}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= MOBILE SCROLL-AWARE BOTTOM NAVIGATION WITH CENTER + ================= */}
      <BottomNavBar
        ariaLabel="التنقل السريع للخطط والأهداف"
        dir="rtl"
        tabs={navTabs}
        activeTab={activeTabId}
        onTabChange={handleTabChange}
        onAddTask={() => setHubOpen(true)}
        addButtonLabel="مركز الخطط والإضافة السريعة"
        addButtonHasDot={showHubDot}
        hidden={barHidden}
      />

      {/* ================= FLOATING THUMB-ZONE SEARCH & FILTER PILL ================= */}
      <AnimatePresence>
        {(navHidden || searchPillExpanded) && !hubOpen && !quickPlanModalOpen && isSearchableRoute && (
          <motion.div
            key="plans-floating-search-pill"
            initial={{ y: 24, opacity: 0, scale: 0.92 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            dir="rtl"
            className="pointer-events-none fixed inset-x-4 bottom-[max(14px,env(safe-area-inset-bottom))] z-[var(--z-nav)] flex justify-center md:hidden"
          >
            {searchPillExpanded ? (
              <div className="pointer-events-auto flex w-full max-w-md items-center gap-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    pillInputRef.current?.blur();
                    scrollListToTop();
                  }}
                  className="flex h-12 min-w-0 flex-1 items-center gap-1.5 rounded-full border border-border bg-card/95 px-3 shadow-[var(--shadow-elevated)] backdrop-blur-xl"
                >
                  <Search className="size-4 shrink-0 text-primary" />
                  <input
                    ref={pillInputRef}
                    type="text"
                    enterKeyHint="search"
                    value={pillInput}
                    onChange={(e) => {
                      const next = e.target.value;
                      setPillInput(next);
                      updateUrlParam('q', next);
                      if (next.length > 0) scrollListToTop();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        closeSearchPill();
                      }
                    }}
                    placeholder="ابحث سريعاً…"
                    aria-label="بحث سريع"
                    className="min-w-0 flex-1 bg-transparent text-sm font-medium text-foreground placeholder:text-muted-foreground focus:outline-none"
                  />
                  {pillInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setPillInput('');
                        updateUrlParam('q', '');
                        pillInputRef.current?.focus();
                      }}
                      aria-label="مسح نص البحث"
                      title="مسح النص"
                      className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                    >
                      <CircleX className="size-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('plans:open-filters'))}
                    aria-label="خيارات التصفية"
                    title="خيارات التصفية"
                    className={cn(
                      'relative grid size-8.5 shrink-0 place-items-center rounded-full border transition-colors active:scale-95 cursor-pointer',
                      routeFilterCount > 0
                        ? 'border-space-border bg-space-soft text-space-text'
                        : 'border-border bg-muted/70 text-foreground'
                    )}
                  >
                    <SlidersHorizontal className="size-4" />
                    {routeFilterCount > 0 && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-1 -start-1 grid size-4 place-items-center rounded-full bg-space-primary text-[9px] font-black tabular-nums text-space-primary-fg"
                      >
                        {routeFilterCount}
                      </span>
                    )}
                  </button>
                </form>
                <button
                  type="button"
                  onClick={closeSearchPill}
                  aria-label="إغلاق شريط البحث"
                  title="إغلاق البحث"
                  className="grid size-12 shrink-0 place-items-center rounded-full border border-border bg-card/95 text-foreground shadow-[var(--shadow-elevated)] backdrop-blur-xl transition-transform active:scale-95 cursor-pointer"
                >
                  <X className="size-5" />
                </button>
              </div>
            ) : (
              <div className="pointer-events-auto inline-flex h-11 items-center gap-1 rounded-full border border-border bg-card/95 ps-4 pe-1.5 shadow-[var(--shadow-elevated)] backdrop-blur-xl">
                <button
                  type="button"
                  onClick={() => setSearchPillExpanded(true)}
                  aria-label="فتح البحث السريع"
                  className="inline-flex h-full items-center gap-2 pe-1.5 text-xs font-bold text-foreground transition-transform active:scale-95 cursor-pointer"
                >
                  <Search className="size-4 text-primary" />
                  <span className="max-w-[160px] truncate">{urlQuery || 'بحث سريع…'}</span>
                  {urlQuery && (
                    <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                  )}
                </button>
                <span aria-hidden="true" className="h-5 w-px bg-border" />
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('plans:open-filters'))}
                  aria-label="خيارات التصفية"
                  title="خيارات التصفية"
                  className={cn(
                    'relative grid size-8 shrink-0 place-items-center rounded-full transition-colors active:scale-95 cursor-pointer',
                    routeFilterCount > 0
                      ? 'bg-space-soft text-space-text'
                      : 'text-foreground hover:bg-muted/70'
                  )}
                >
                  <SlidersHorizontal className="size-4" />
                  {routeFilterCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-0.5 -start-0.5 grid size-4 place-items-center rounded-full bg-space-primary text-[9px] font-black tabular-nums text-space-primary-fg"
                    >
                      {routeFilterCount}
                    </span>
                  )}
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= MOBILE PLANS HUB BOTTOM SHEET (+) ================= */}
      <ResponsiveOverlay
        open={hubOpen}
        onOpenChange={setHubOpen}
        kind="details"
        title="مركز الخطط والإضافة السريعة"
        dir="rtl"
        desktopClassName="max-w-md"
      >
        <div className="flex flex-col gap-4 pb-1 font-tajawal">
          {/* 1. 2x2 Quick Add Grid */}
          <div>
            <div className="mb-2 text-[11px] font-bold text-text-muted">إضافة سريعة</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setHubOpen(false);
                  setQuickPlanModalOpen(true);
                }}
                className="flex min-h-[58px] items-center gap-2.5 rounded-2xl border border-border-default bg-bg-subtle/70 p-3 text-start transition-all active:scale-[0.98] cursor-pointer hover:border-space-border"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-space-soft text-space-text">
                  <Target size={18} strokeWidth={2} />
                </span>
                <span className="truncate text-xs font-extrabold text-text-primary">خطة أو هدف</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setHubOpen(false);
                  navigate('/plans/tasks?new=1');
                }}
                className="flex min-h-[58px] items-center gap-2.5 rounded-2xl border border-border-default bg-bg-subtle/70 p-3 text-start transition-all active:scale-[0.98] cursor-pointer hover:border-space-border"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-info-soft text-info-text">
                  <ListChecks size={18} strokeWidth={2} />
                </span>
                <span className="truncate text-xs font-extrabold text-text-primary">مهمة سريعة</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setHubOpen(false);
                  navigate('/plans/learning?new=1');
                }}
                className="flex min-h-[58px] items-center gap-2.5 rounded-2xl border border-border-default bg-bg-subtle/70 p-3 text-start transition-all active:scale-[0.98] cursor-pointer hover:border-space-border"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-success-soft text-success-text">
                  <GraduationCap size={18} strokeWidth={2} />
                </span>
                <span className="truncate text-xs font-extrabold text-text-primary">دورة أو كتاب</span>
              </button>

              <button
                type="button"
                onClick={() => triggerOverviewAction('shutdown')}
                className="flex min-h-[58px] items-center gap-2.5 rounded-2xl border border-border-default bg-bg-subtle/70 p-3 text-start transition-all active:scale-[0.98] cursor-pointer hover:border-space-border"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-warning-soft text-warning-text">
                  <Moon size={18} strokeWidth={2} />
                </span>
                <span className="truncate text-xs font-extrabold text-text-primary">إغلاق اليوم</span>
              </button>
            </div>
          </div>

          {/* 2. Space Tools */}
          <div>
            <div className="mb-2 text-[11px] font-bold text-text-muted">أدوات المساحة والشراكة</div>
            <div className="grid grid-cols-1 divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border-default bg-bg-subtle/40">
              <button
                type="button"
                onClick={() => {
                  setHubOpen(false);
                  setNotifOpen(true);
                }}
                className="flex h-12 items-center gap-3 px-3.5 text-start text-text-primary transition-colors hover:bg-bg-subtle cursor-pointer"
              >
                <Bell size={18} className="shrink-0 text-space-text" strokeWidth={2} />
                <span className="min-w-0 flex-1 truncate text-[13px] font-bold">إشعارات الخطط</span>
                {totalNotifBadge > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-danger-base px-1.5 text-[10.5px] font-extrabold tabular-nums text-on-accent">
                    {totalNotifBadge > 99 ? '99+' : totalNotifBadge}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setHubOpen(false);
                  setPartnersSheetOpen(true);
                }}
                className="flex h-12 items-center gap-3 px-3.5 text-start text-text-primary transition-colors hover:bg-bg-subtle cursor-pointer"
              >
                <Users size={18} className="shrink-0 text-success-text" strokeWidth={2} />
                <span className="min-w-0 flex-1 truncate text-[13px] font-bold">شركاء الأهداف</span>
              </button>
              {prefs.showRewardVault && (
                <button
                  type="button"
                  onClick={() => {
                    setHubOpen(false);
                    navigate('/plans/rewards');
                  }}
                  className="flex h-12 items-center gap-3 px-3.5 text-start text-text-primary transition-colors hover:bg-bg-subtle cursor-pointer"
                >
                  <Trophy size={18} className="shrink-0 text-warning-text" strokeWidth={2} />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-bold">خزنة المكافآت</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => triggerOverviewAction('review')}
                className="flex h-12 items-center gap-3 px-3.5 text-start text-text-primary transition-colors hover:bg-bg-subtle cursor-pointer"
              >
                <Sparkles size={18} className="shrink-0 text-space-text" strokeWidth={2} />
                <span className="min-w-0 flex-1 truncate text-[13px] font-bold">المراجعة الأسبوعية</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setHubOpen(false);
                  navigate('/spaces');
                }}
                className="flex h-12 items-center gap-3 px-3.5 text-start text-text-primary transition-colors hover:bg-bg-subtle cursor-pointer"
              >
                <LayoutGrid size={18} className="shrink-0 text-text-muted" strokeWidth={2} />
                <span className="min-w-0 flex-1 truncate text-[13px] font-bold">كل المساحات</span>
              </button>
            </div>
          </div>

          {/* 3. Utility Footer */}
          <div className={cn('grid gap-2 pt-0.5', onToggleTheme ? 'grid-cols-3' : 'grid-cols-2')}>
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border-default bg-bg-subtle/70 px-2 text-xs font-bold text-text-primary cursor-pointer transition-colors hover:border-space-border"
              >
                {theme === 'dark' ? (
                  <Sun size={15} className="text-warning-text" />
                ) : (
                  <Moon size={15} className="text-space-text" />
                )}
                <span>{theme === 'dark' ? 'نهاري' : 'ليلي'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleLowEnergy}
              aria-pressed={lowEnergy}
              className={cn(
                'flex h-10 items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-bold cursor-pointer transition-colors',
                lowEnergy
                  ? 'border-warning-border bg-warning-soft text-warning-text'
                  : 'border-border-default bg-bg-subtle/70 text-text-primary hover:border-space-border'
              )}
            >
              <BatteryLow size={15} />
              <span className="truncate">حد أدنى</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setHubOpen(false);
                if (user) void triggerSync();
                else openAuthModal('signin');
              }}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border-default bg-bg-subtle/70 px-2 text-xs font-bold text-text-primary cursor-pointer transition-colors hover:border-space-border"
            >
              {user ? (
                <>
                  <RefreshCw
                    size={14}
                    className={cn('text-success-text', syncStatus === 'syncing' && 'animate-spin')}
                  />
                  <span>مزامنة</span>
                </>
              ) : (
                <>
                  <Cloud size={14} className="text-success-text" />
                  <span>دخول</span>
                </>
              )}
            </button>
          </div>
        </div>
      </ResponsiveOverlay>

      {/* Partners & Accountability Management Sheet */}
      {partnersSheetOpen && (
        <Suspense fallback={null}>
          <PartnersManageSheet />
        </Suspense>
      )}

      {/* Global Quick Plan Creation Modal */}
      {quickPlanModalOpen && (
        <Suspense fallback={null}>
          <PlanModal
            isOpen={quickPlanModalOpen}
            onClose={() => setQuickPlanModalOpen(false)}
            onPlanSaved={() => {
              toast.success('تمت إضافة الهدف بنجاح');
              if (pathname.startsWith('/plans/roadmap')) navigate('/plans/list');
            }}
          />
        </Suspense>
      )}
    </PlansWorkspaceShell>
  );
};

export const PlansSpace: React.FC<PlansSpaceProps> = (props) => {
  return (
    <PlansSharingProvider>
      <PlansSpaceInner {...props} />
    </PlansSharingProvider>
  );
};
