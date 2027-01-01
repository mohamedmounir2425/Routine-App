import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { liveQuery } from 'dexie';
import {
  Archive,
  ArrowRight,
  BatteryLow,
  Check,
  Cloud,
  Compass,
  GraduationCap,
  LayoutGrid,
  ListChecks,
  Menu,
  Moon,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
  Sun,
  Target,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { db } from '../../db/database';
import {
  PLAN_META_CHANGED_EVENT,
  getLastWeeklyReviewDate,
  getTotalClaimedRewardPoints,
  loadPlanProofLogs,
} from '../../db/planMetaStore';
import { addDaysToLocalDate, getLocalDateString } from '../../utils/dateUtils';
import { useAuth, useSyncStatus } from '../../context/AuthContext';
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';
import { ResponsiveOverlay } from '../../components/ui/ResponsiveOverlay';
import { cn } from '../../lib/utils';
import { PlansNotificationBell } from './sharing/PlansNotificationBell';
import { usePlansSharing } from './sharing/PlansSharingContext';
import { computeRewardPoints } from './planCockpitEngine';
import { PLANS_THEMES, type PlansSpacePrefs } from './plansPrefs';
import { PLAN_SPACE_FILTER_CHIPS, mergeCheckinsIntoProofLogs } from './planSpaceMeta';
import './plans.tokens.css';

interface SidebarCounts {
  activePlans: number;
  ambitionsCount: number;
  openPlanTasks: number;
  activeCourses: number;
  availablePoints: number;
}

const EMPTY_COUNTS: SidebarCounts = {
  activePlans: 0,
  ambitionsCount: 0,
  openPlanTasks: 0,
  activeCourses: 0,
  availablePoints: 0,
};

export interface PlansWorkspaceShellProps {
  theme: 'dark' | 'light';
  onToggleTheme?: () => void;
  prefs: PlansSpacePrefs;
  onUpdatePrefs: (partial: Partial<PlansSpacePrefs>) => void;
  lowEnergy: boolean;
  onToggleLowEnergy: () => void;
  onNewPlan: () => void;
  onOpenReview: () => void;
  onOpenShutdown: () => void;
  onOpenVault: () => void;
  onOpenPartners: () => void;
  children: React.ReactNode;
}

const SPACE_TITLES: Record<string, string> = {
  work: 'خطط العمل',
  home: 'خطط المنزل',
  worship: 'خطط العبادات',
  health: 'خطط الصحة',
  finance: 'خطط الماليات',
  plans: 'خطط خاصة',
};

function getHeaderMeta(pathname: string, searchParams: URLSearchParams): { title: string; subtitle: string } {
  if (pathname === '/plans' || pathname === '/plans/') {
    return { title: 'الرئيسية', subtitle: 'البوصلة الذكية لمتابعة كل مساحاتك' };
  }
  if (pathname.startsWith('/plans/rewards')) {
    return { title: 'خزنة المكافآت', subtitle: 'اربط إنجازاتك بنقاط التحفيز وأمنيات الماليات' };
  }
  if (pathname.startsWith('/plans/ambitions')) {
    return { title: 'طموحات لاحقاً', subtitle: 'أفكار وطموحات محفوظة بهدوء للمستقبل' };
  }
  if (pathname.startsWith('/plans/roadmap/')) {
    return { title: 'تفاصيل الهدف', subtitle: 'المقاييس · خارطة التنفيذ · الجدول الزمني' };
  }
  if (pathname.startsWith('/plans/list')) {
    const scope = searchParams.get('scope');
    const space = searchParams.get('space');
    if (scope === 'shared') return { title: 'مشتركة معي', subtitle: 'أهداف الشراكة والالتزام' };
    if (space && SPACE_TITLES[space]) return { title: SPACE_TITLES[space], subtitle: 'كل الخطط المرتبطة بهذه المساحة' };
    return { title: 'كل الخطط', subtitle: 'تحكّم ومتابعة الخطط عبر جميع المساحات' };
  }
  if (pathname.startsWith('/plans/learning')) {
    return { title: 'التعلم والكتب', subtitle: 'الدورات والمسارات المرتبطة بأهدافك' };
  }
  if (pathname.startsWith('/plans/tasks')) {
    return { title: 'المهام', subtitle: 'أي تعديل يسمّع فوراً في المساحة الأصلية' };
  }
  return { title: 'الخطط والأهداف', subtitle: '' };
}

export const PlansWorkspaceShell: React.FC<PlansWorkspaceShellProps> = ({
  theme,
  onToggleTheme,
  prefs,
  onUpdatePrefs,
  lowEnergy,
  onToggleLowEnergy,
  onNewPlan,
  onOpenReview,
  onOpenShutdown,
  onOpenVault,
  onOpenPartners,
  children,
}) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, openAuthModal, triggerSync } = useAuth();
  const { syncStatus } = useSyncStatus();
  const { pendingIncomingInvites, acceptedPartnerPlans } = usePlansSharing();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [counts, setCounts] = useState<SidebarCounts>(EMPTY_COUNTS);
  const [metaVersion, setMetaVersion] = useState(0);
  const [searchInput, setSearchInput] = useState(() => searchParams.get('q') ?? '');
  const todayStr = useMemo(() => getLocalDateString(), []);
  const [lastReviewDate, setLastReviewDate] = useState<string | null>(() => getLastWeeklyReviewDate());

  const reviewDue = useMemo(() => {
    const threshold = addDaysToLocalDate(todayStr, -6);
    return !lastReviewDate || lastReviewDate < threshold;
  }, [lastReviewDate, todayStr]);

  const isOnList = pathname.startsWith('/plans/list') || pathname.startsWith('/plans/ambitions');
  const isOnLearning = pathname.startsWith('/plans/learning');
  const isOnTasks = pathname.startsWith('/plans/tasks');
  const isSearchable = isOnList || isOnLearning || isOnTasks;
  const isRoadmapRoute = pathname.startsWith('/plans/roadmap/');

  useEffect(() => {
    setSearchInput(searchParams.get('q') ?? '');
  }, [searchParams]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.plansTheme = prefs.theme;
    return () => {
      delete root.dataset.plansTheme;
    };
  }, [prefs.theme]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname, searchParams]);

  useEffect(() => {
    const onMeta = () => {
      setMetaVersion((v) => v + 1);
      setLastReviewDate(getLastWeeklyReviewDate());
    };
    window.addEventListener(PLAN_META_CHANGED_EVENT, onMeta);
    return () => window.removeEventListener(PLAN_META_CHANGED_EVENT, onMeta);
  }, []);

  useEffect(() => {
    const sub = liveQuery(async () => {
      const [plans, milestones, tasks, courses, learningLogs, checkins] = await Promise.all([
        db.plans.toArray(),
        db.planMilestones.toArray(),
        db.tasks.toArray(),
        db.learningItems.toArray(),
        db.learningLogs.toArray(),
        db.goalCheckins.toArray(),
      ]);

      let activePlans = 0;
      let ambitionsCount = 0;
      for (const p of plans) {
        if (p.isArchived) continue;
        if (p.horizon === 'ambition' || (p.status === 'paused' && !p.horizon)) {
          ambitionsCount += 1;
        } else if (p.status === 'active') {
          activePlans += 1;
        }
      }

      const openPlanTasks = tasks.filter(
        (t) => !t.isRecurring && !t.isCompleted && (Boolean(t.planId) || t.spaceId === 'plans')
      ).length;
      const activeCourses = courses.filter((c) => c.status === 'active').length;

      const proofLogs = mergeCheckinsIntoProofLogs(checkins, loadPlanProofLogs());
      const points = computeRewardPoints({
        milestones,
        tasks,
        learningLogs,
        proofLogs,
        claimedPoints: getTotalClaimedRewardPoints(),
      });

      return {
        activePlans,
        ambitionsCount,
        openPlanTasks,
        activeCourses,
        availablePoints: points.total,
      };
    }).subscribe({
      next: setCounts,
    });
    return () => sub.unsubscribe();
  }, [metaVersion]);

  const sharedBadgeCount = pendingIncomingInvites.length + acceptedPartnerPlans.length;
  const headerMeta = useMemo(() => getHeaderMeta(pathname, searchParams), [pathname, searchParams]);
  const collapsed = prefs.sidebarCollapsed;
  const currentSpace = searchParams.get('space') ?? 'all';
  const currentScope = searchParams.get('scope');
  const inPlansList = pathname === '/plans/list';

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (!isSearchable) return;
    setSearchParams(
      (curr) => {
        const next = new URLSearchParams(curr);
        if (value.trim()) next.set('q', value);
        else next.delete('q');
        return next;
      },
      { replace: true }
    );
  };

  const navLinkClass = (active: boolean, isCollapsed: boolean) =>
    cn(
      'group relative flex h-9.5 items-center gap-2.5 rounded-lg px-2.5 text-[13px] no-underline transition-colors',
      isCollapsed && 'justify-center px-0',
      active
        ? 'bg-[var(--pl-accent-soft)] font-bold text-[var(--pl-accent)]'
        : 'font-medium text-[var(--pl-text-secondary)] hover:bg-[var(--pl-bg-surface-hover)] hover:text-[var(--pl-text-primary)]'
    );

  const renderSidebarBody = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col gap-3">
      {/* Brand & Back to Spaces */}
      <div className={cn('flex items-center gap-2 px-0.5', isCollapsed ? 'flex-col' : 'justify-between')}>
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            to="/spaces"
            title="العودة إلى المساحات"
            aria-label="العودة إلى المساحات"
            className="grid size-8.5 shrink-0 place-items-center rounded-lg bg-[var(--pl-accent)] text-[var(--pl-accent-fg)] shadow-xs transition-opacity hover:opacity-90"
          >
            <Target className="size-4.5" strokeWidth={2.1} />
          </Link>
          {!isCollapsed && (
            <div className="min-w-0">
              <div className="truncate text-[14px] font-black leading-tight text-[var(--pl-text-primary)]">
                الخطط والأهداف
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] font-medium text-[var(--pl-text-muted)]">
                <Link to="/spaces" className="inline-flex items-center gap-0.5 hover:text-[var(--pl-accent)] no-underline">
                  <ArrowRight className="size-3" />
                  <span>المساحات</span>
                </Link>
                <span>·</span>
                <Link to="/today" className="hover:text-[var(--pl-accent)] no-underline">
                  اليوم
                </Link>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onUpdatePrefs({ sidebarCollapsed: !collapsed })}
          aria-label={collapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
          title={collapsed ? 'توسيع القائمة' : 'طي القائمة'}
          className="hidden md:grid size-7.5 shrink-0 place-items-center rounded-lg text-[var(--pl-text-muted)] hover:bg-[var(--pl-bg-surface-hover)] hover:text-[var(--pl-text-primary)] cursor-pointer transition-colors"
        >
          {collapsed ? <PanelRightOpen className="size-4" /> : <PanelRightClose className="size-4" />}
        </button>
      </div>

      {/* Primary CTA */}
      <button
        type="button"
        onClick={() => {
          setMobileMenuOpen(false);
          onNewPlan();
        }}
        className={cn(
          'flex h-9.5 items-center justify-center gap-1.5 rounded-lg bg-[var(--pl-accent)] text-[var(--pl-accent-fg)] text-xs font-black shadow-xs hover:opacity-92 transition-opacity cursor-pointer shrink-0',
          isCollapsed ? 'px-0 w-9.5 mx-auto' : 'w-full px-3'
        )}
      >
        <Plus className="size-4 shrink-0" strokeWidth={2.2} />
        {!isCollapsed && <span>خطة جديدة</span>}
      </button>

      {/* Clean 6-Item Navigation */}
      <nav aria-label="التنقل داخل الخطط والأهداف" className="flex-1 overflow-y-auto space-y-1 pe-0.5 -me-0.5 no-scrollbar">
        {/* 1. Home */}
        <Link
          to="/plans"
          title="الرئيسية"
          className={navLinkClass(pathname === '/plans' || pathname === '/plans/', isCollapsed)}
        >
          <Compass className="size-4 shrink-0" strokeWidth={1.85} />
          {!isCollapsed && <span className="truncate">الرئيسية</span>}
        </Link>

        {/* 2. All Plans + quick space sub-filters */}
        <div className="space-y-0.5">
          <Link
            to="/plans/list"
            title="كل الخطط"
            className={navLinkClass(inPlansList && currentScope !== 'shared' && currentSpace === 'all', isCollapsed)}
          >
            <Target className="size-4 shrink-0" strokeWidth={1.85} />
            {!isCollapsed && (
              <>
                <span className="min-w-0 flex-1 truncate">كل الخطط</span>
                {counts.activePlans > 0 && (
                  <span className="font-mono tabular-nums text-[11px] font-bold text-[var(--pl-text-muted)]">
                    {counts.activePlans}
                  </span>
                )}
              </>
            )}
          </Link>

          {!isCollapsed && (
            <div className="ms-4 ps-2.5 border-s border-[var(--pl-border)] space-y-0.5 py-0.5">
              {PLAN_SPACE_FILTER_CHIPS.filter((c) => c.key !== 'all').map((chip) => {
                const active = inPlansList && currentSpace === chip.key && currentScope !== 'shared';
                return (
                  <Link
                    key={chip.key}
                    to={`/plans/list?space=${chip.key}`}
                    className={cn(
                      'flex h-7.5 items-center gap-2 rounded-md px-2 text-[12px] no-underline transition-colors',
                      active
                        ? 'bg-[var(--pl-accent-soft)] font-bold text-[var(--pl-accent)]'
                        : 'font-medium text-[var(--pl-text-muted)] hover:bg-[var(--pl-bg-surface-hover)] hover:text-[var(--pl-text-primary)]'
                    )}
                  >
                    <span className={cn('size-2 rounded-full shrink-0', chip.dotClass)} />
                    <span className="truncate">{chip.label}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. Tasks */}
        <Link
          to="/plans/tasks"
          title="المهام"
          className={navLinkClass(pathname.startsWith('/plans/tasks'), isCollapsed)}
        >
          <ListChecks className="size-4 shrink-0" strokeWidth={1.85} />
          {!isCollapsed && (
            <>
              <span className="min-w-0 flex-1 truncate">المهام</span>
              {counts.openPlanTasks > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-bold text-[var(--pl-text-muted)]">
                  {counts.openPlanTasks}
                </span>
              )}
            </>
          )}
        </Link>

        {/* 4. Learning & Books */}
        <Link
          to="/plans/learning"
          title="التعلم والكتب"
          className={navLinkClass(pathname.startsWith('/plans/learning'), isCollapsed)}
        >
          <GraduationCap className="size-4 shrink-0" strokeWidth={1.85} />
          {!isCollapsed && (
            <>
              <span className="min-w-0 flex-1 truncate">التعلم والكتب</span>
              {counts.activeCourses > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-bold text-[var(--pl-text-muted)]">
                  {counts.activeCourses}
                </span>
              )}
            </>
          )}
        </Link>

        {/* 5. Reward Vault (Primary & ON by default) */}
        {prefs.showRewardVault && (
          <Link
            to="/plans/rewards"
            title="خزنة المكافآت"
            className={navLinkClass(pathname.startsWith('/plans/rewards'), isCollapsed)}
          >
            <Trophy className="size-4 shrink-0 text-amber-500" strokeWidth={1.85} />
            {!isCollapsed && (
              <>
                <span className="min-w-0 flex-1 truncate">خزنة المكافآت</span>
                <span className="rounded-full bg-amber-500/14 px-2 py-0.5 font-mono tabular-nums text-[10.5px] font-black text-amber-700 dark:text-amber-300 shrink-0">
                  {counts.availablePoints.toLocaleString('en-US')} ن
                </span>
              </>
            )}
          </Link>
        )}

        {/* 6. Ambitions Later */}
        <Link
          to="/plans/ambitions"
          title="طموحات لاحقاً"
          className={navLinkClass(pathname.startsWith('/plans/ambitions'), isCollapsed)}
        >
          <Archive className="size-4 shrink-0" strokeWidth={1.85} />
          {!isCollapsed && (
            <>
              <span className="min-w-0 flex-1 truncate">طموحات لاحقاً</span>
              {counts.ambitionsCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-bold text-[var(--pl-text-muted)]">
                  {counts.ambitionsCount}
                </span>
              )}
            </>
          )}
        </Link>
      </nav>

      {/* Compact Utility Footer */}
      <div className="space-y-0.5 border-t border-[var(--pl-border)] pt-2.5 shrink-0">
        <Link
          to="/plans/list?scope=shared"
          title="مشتركة معي"
          className={navLinkClass(inPlansList && currentScope === 'shared', isCollapsed)}
        >
          <Users className="size-4 shrink-0" strokeWidth={1.85} />
          {!isCollapsed && (
            <>
              <span className="min-w-0 flex-1 truncate">مشتركة معي</span>
              {sharedBadgeCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-bold text-[var(--pl-accent)]">
                  {sharedBadgeCount}
                </span>
              )}
            </>
          )}
        </Link>
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onOpenReview();
          }}
          title="المراجعة الأسبوعية"
          className={cn(navLinkClass(false, isCollapsed), 'w-full cursor-pointer')}
        >
          <Sparkles className="size-4 shrink-0 text-[var(--pl-at-risk)]" strokeWidth={1.85} />
          {!isCollapsed && (
            <>
              <span className="min-w-0 flex-1 truncate text-start">المراجعة الأسبوعية</span>
              {reviewDue && (
                <span
                  aria-label="المراجعة الأسبوعية مستحقة"
                  className="size-2 rounded-full bg-[var(--pl-at-risk)] shrink-0"
                />
              )}
            </>
          )}
          {isCollapsed && reviewDue && (
            <span
              aria-hidden="true"
              className="absolute top-1.5 end-1.5 size-2 rounded-full bg-[var(--pl-at-risk)]"
            />
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onOpenShutdown();
          }}
          title="إغلاق اليوم"
          className={cn(navLinkClass(false, isCollapsed), 'w-full cursor-pointer')}
        >
          <Moon className="size-4 shrink-0" strokeWidth={1.85} />
          {!isCollapsed && <span className="truncate">إغلاق اليوم</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div
      dir="rtl"
      className="flex min-h-screen w-full bg-[var(--pl-bg-app)] text-[var(--pl-text-primary)] font-['Tajawal']"
    >
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden md:flex flex-col shrink-0 sticky top-0 h-screen border-e border-[var(--pl-border)] bg-[var(--pl-bg-sidebar)] p-3 transition-[width] duration-200 z-[var(--z-sticky)]',
          collapsed ? 'w-[68px]' : 'w-[248px]'
        )}
      >
        {renderSidebarBody(collapsed)}
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-[var(--z-sticky)] flex h-14 shrink-0 items-center justify-between gap-2.5 border-b border-[var(--pl-border)] bg-[var(--pl-bg-surface)]/92 px-3 sm:px-5 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="فتح قائمة الخطط والأهداف"
              className="md:hidden grid size-11 shrink-0 place-items-center rounded-lg border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] text-[var(--pl-text-primary)] cursor-pointer"
            >
              <Menu className="size-4.5" strokeWidth={1.9} />
            </button>

            <div className="min-w-0">
              <h1 className="truncate text-[15px] sm:text-base font-black leading-tight text-[var(--pl-text-primary)] m-0">
                {headerMeta.title}
              </h1>
              {headerMeta.subtitle && (
                <p className="hidden sm:block truncate text-[11px] font-medium text-[var(--pl-text-muted)] m-0">
                  {headerMeta.subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('lifeos:open-command-palette'))}
              aria-label="لوحة الأوامر والبحث العام (Ctrl+K)"
              title="لوحة الأوامر (Ctrl+K)"
              className="grid size-11 md:size-9 md:w-auto md:px-2.5 place-items-center md:inline-flex md:items-center md:gap-1.5 rounded-lg border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] text-[var(--pl-text-secondary)] hover:text-[var(--pl-text-primary)] cursor-pointer transition-colors"
            >
              <Search className="size-4" strokeWidth={1.85} />
              <kbd dir="ltr" className="hidden md:inline text-[10px] font-mono font-bold text-[var(--pl-text-muted)]">
                Ctrl K
              </kbd>
            </button>
            {isSearchable && (
              <div className="hidden lg:flex items-center gap-1.5 h-8.5 w-52 rounded-lg border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] px-2.5 focus-within:border-[var(--pl-accent)]">
                <Search className="size-3.5 text-[var(--pl-text-muted)] shrink-0" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="بحث سريع…"
                  aria-label="بحث سريع في الخطط"
                  className="w-full min-w-0 bg-transparent text-xs text-[var(--pl-text-primary)] placeholder:text-[var(--pl-text-muted)] focus:outline-none"
                />
                {searchInput && (
                  <button
                    type="button"
                    aria-label="مسح البحث"
                    onClick={() => handleSearchChange('')}
                    className="text-[var(--pl-text-muted)] hover:text-[var(--pl-text-primary)] cursor-pointer"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            )}

            {prefs.showRewardVault && (
              <button
                type="button"
                onClick={onOpenVault}
                aria-label="فتح خزنة المكافآت"
                className="h-9 px-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 inline-flex items-center gap-1.5 text-xs font-black hover:bg-amber-500/18 cursor-pointer transition-colors"
              >
                <Trophy className="size-3.5 shrink-0" />
                <span className="font-mono tabular-nums">{counts.availablePoints.toLocaleString('en-US')}</span>
                <span className="hidden sm:inline text-[11px] font-bold">نقطة</span>
              </button>
            )}

            <PlansNotificationBell />

            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="اختيار سمة الألوان"
                  title="سمة المساحة"
                  className="grid size-9 place-items-center rounded-lg border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] text-[var(--pl-text-secondary)] hover:text-[var(--pl-text-primary)] cursor-pointer transition-colors"
                >
                  <Palette className="size-4" strokeWidth={1.85} />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-56 p-2 font-['Tajawal']">
                <div className="px-2 pb-1.5 text-[11px] font-bold text-text-muted">سمة الخطط والأهداف</div>
                <div className="space-y-0.5">
                  {PLANS_THEMES.map((tOpt) => {
                    const selected = prefs.theme === tOpt.id;
                    return (
                      <button
                        key={tOpt.id}
                        type="button"
                        onClick={() => onUpdatePrefs({ theme: tOpt.id })}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-bold cursor-pointer transition-colors',
                          selected ? 'bg-space-soft text-space-text' : 'text-text-secondary hover:bg-bg-subtle hover:text-text-primary'
                        )}
                      >
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="size-3.5 rounded-full border border-border-default shrink-0"
                            style={{ backgroundColor: tOpt.accent }}
                          />
                          <span>{tOpt.labelAr}</span>
                        </span>
                        {selected && <Check className="size-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'التبديل للوضع النهاري' : 'التبديل للوضع الليلي'}
                className="grid size-9 place-items-center rounded-lg border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] text-[var(--pl-text-secondary)] hover:text-[var(--pl-text-primary)] cursor-pointer transition-colors"
              >
                {theme === 'dark' ? <Sun className="size-4" strokeWidth={1.85} /> : <Moon className="size-4" strokeWidth={1.85} />}
              </button>
            )}

            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="إعدادات مساحة الخطط"
                  title="إعدادات المساحة"
                  className="grid size-9 place-items-center rounded-lg border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] text-[var(--pl-text-secondary)] hover:text-[var(--pl-text-primary)] cursor-pointer transition-colors"
                >
                  <Settings2 className="size-4" strokeWidth={1.85} />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 p-3 font-['Tajawal'] space-y-2.5">
                <div className="text-[11px] font-bold text-text-muted">تخصيص المساحة</div>
                <ToggleRow
                  label="وضع الحد الأدنى (طاقة منخفضة)"
                  checked={lowEnergy}
                  onToggle={onToggleLowEnergy}
                />
                <ToggleRow
                  label="خزنة المكافآت والنقاط"
                  checked={prefs.showRewardVault}
                  onToggle={() => onUpdatePrefs({ showRewardVault: !prefs.showRewardVault })}
                />
                <ToggleRow
                  label="الرفيق التفاعلي"
                  checked={prefs.showCompanion}
                  onToggle={() => onUpdatePrefs({ showCompanion: !prefs.showCompanion })}
                />
                <ToggleRow
                  label="أدوات البيانات التجريبية"
                  checked={prefs.showDemoTools}
                  onToggle={() => onUpdatePrefs({ showDemoTools: !prefs.showDemoTools })}
                />
                <div className="border-t border-border-subtle pt-2 space-y-1">
                  <button
                    type="button"
                    onClick={onOpenPartners}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-bold text-text-secondary hover:bg-bg-subtle hover:text-text-primary cursor-pointer"
                  >
                    <Users className="size-3.5" />
                    <span>شركاء الأهداف</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/spaces')}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-bold text-text-secondary hover:bg-bg-subtle hover:text-text-primary cursor-pointer"
                  >
                    <LayoutGrid className="size-3.5" />
                    <span>كل المساحات</span>
                  </button>
                </div>
              </PopoverContent>
            </Popover>

            <button
              type="button"
              onClick={() => {
                if (user) void triggerSync();
                else openAuthModal('signin');
              }}
              aria-label={user ? 'مزامنة سحابية' : 'تسجيل الدخول'}
              title={user ? 'مزامنة الآن' : 'تسجيل الدخول'}
              className="hidden sm:grid size-9 place-items-center rounded-lg border border-[var(--pl-border)] bg-[var(--pl-bg-subtle)] text-[var(--pl-text-secondary)] hover:text-[var(--pl-text-primary)] cursor-pointer transition-colors"
            >
              {user ? (
                <RefreshCw
                  className={cn('size-4 text-emerald-500', syncStatus === 'syncing' && 'animate-spin')}
                  strokeWidth={1.85}
                />
              ) : (
                <Cloud className="size-4 text-emerald-500" strokeWidth={1.85} />
              )}
            </button>
          </div>
        </header>

        <main
          className={cn(
            'flex-1 min-w-0 w-full',
            isRoadmapRoute ? 'px-3 sm:px-5 pt-3 pb-24 md:pb-8' : 'px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 pb-28 md:pb-10'
          )}
        >
          <div className={cn('w-full mx-auto', isRoadmapRoute ? 'max-w-none' : 'max-w-[1280px]')}>
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Full Sidebar Drawer */}
      <ResponsiveOverlay
        open={mobileMenuOpen}
        onOpenChange={setMobileMenuOpen}
        kind="details"
        title="التنقل داخل الخطط والأهداف"
        dir="rtl"
        desktopClassName="max-w-sm"
      >
        <div className="min-h-[60vh]">{renderSidebarBody(false)}</div>
      </ResponsiveOverlay>
    </div>
  );
};

const ToggleRow: React.FC<{ label: string; checked: boolean; onToggle: () => void }> = ({
  label,
  checked,
  onToggle,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={onToggle}
    className="flex w-full items-center justify-between gap-2 rounded-lg px-1 py-1 text-right cursor-pointer hover:bg-bg-subtle"
  >
    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-text-primary">
      {label.includes('الحد الأدنى') && <BatteryLow className="size-3.5 text-amber-500 shrink-0" />}
      <span>{label}</span>
    </span>
    <span
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 rounded-full border transition-colors',
        checked ? 'bg-space-primary border-space-primary' : 'bg-bg-subtle border-border-default'
      )}
    >
      <span
        className={cn(
          'pointer-events-none inline-block size-3.5 rounded-full bg-bg-surface shadow-xs transition-transform my-auto',
          checked ? '-translate-x-4' : '-translate-x-0.5'
        )}
      />
    </span>
  </button>
);
