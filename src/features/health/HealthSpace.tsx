import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Routes, Route, Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Activity,
  Apple,
  ArrowRight,
  BarChart3,
  Calendar,
  CheckSquare,
  ClipboardList,
  Dumbbell,
  Moon,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  PersonStanding,
  Plus,
  Sun,
  Utensils,
  Vibrate,
  VibrateOff,
} from 'lucide-react';
import { BottomNavBar, type BottomNavTab } from '../../components/ui/BottomNavBar';
import { ResponsiveOverlay } from '../../components/ui/ResponsiveOverlay';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';
import { triggerHaptic, useHapticsEnabled } from '../../utils/haptics';
import { HealthUIProvider, useHealthPalette } from './HealthUIProvider';
import { useHealthControllerContext } from './HealthContext';
import { HealthToday } from './dashboard/HealthToday';

const TrainingPlansPage = lazy(() =>
  import('./planner/TrainingPlansPage').then((m) => ({ default: m.TrainingPlansPage }))
);
const NutritionPage = lazy(() =>
  import('./nutrition/NutritionPage').then((m) => ({ default: m.NutritionPage }))
);
const ExerciseLibrary = lazy(() =>
  import('./exercises/ExerciseLibrary').then((m) => ({ default: m.ExerciseLibrary }))
);
const ProgressStats = lazy(() =>
  import('./stats/ProgressStats').then((m) => ({ default: m.ProgressStats }))
);
const SpaceTasksView = lazy(() =>
  import('../spaces/ui').then((m) => ({ default: m.SpaceTasksView }))
);
const DeskBreakModal = lazy(() =>
  import('./components/DeskBreakModal').then((m) => ({ default: m.DeskBreakModal }))
);

const COLLAPSE_KEY = 'health_sidebar_collapsed_v1';

interface NavEntry {
  to: string;
  label: string;
  short: string;
  icon: ReactNode;
  match: (pathname: string) => boolean;
}

const PRIMARY_NAV: NavEntry[] = [
  {
    to: '/health',
    label: 'اليوم',
    short: 'اليوم',
    icon: <Activity size={18} strokeWidth={2.1} />,
    match: (p) => p === '/health' || p === '/health/',
  },
  {
    to: '/health/plans',
    label: 'خططي',
    short: 'خططي',
    icon: <ClipboardList size={18} strokeWidth={2.1} />,
    match: (p) => p.startsWith('/health/plans'),
  },
  {
    to: '/health/exercises',
    label: 'التمارين',
    short: 'التمارين',
    icon: <Dumbbell size={18} strokeWidth={2.1} />,
    match: (p) => p.startsWith('/health/exercises'),
  },
  {
    to: '/health/nutrition',
    label: 'التغذية',
    short: 'التغذية',
    icon: <Utensils size={18} strokeWidth={2.1} />,
    match: (p) => p.startsWith('/health/nutrition'),
  },
];

const SECONDARY_NAV: NavEntry[] = [
  {
    to: '/health/progress',
    label: 'السجل والمتابعة',
    short: 'السجل',
    icon: <BarChart3 size={17} strokeWidth={2.1} />,
    match: (p) => p.startsWith('/health/progress'),
  },
  {
    to: '/health/tasks',
    label: 'مهام الصحة',
    short: 'المهام',
    icon: <CheckSquare size={17} strokeWidth={2.1} />,
    match: (p) => p.startsWith('/health/tasks'),
  },
];

const BOTTOM_TABS: readonly BottomNavTab[] = [
  { id: '/health', label: 'اليوم', icon: Activity },
  { id: '/health/plans', label: 'خططي', icon: Calendar },
  { id: '/health/exercises', label: 'التمارين', icon: Dumbbell },
  { id: '/health/nutrition', label: 'التغذية', icon: Apple },
];

function getActiveTabId(pathname: string): string {
  if (pathname.startsWith('/health/plans')) return '/health/plans';
  if (pathname.startsWith('/health/exercises')) return '/health/exercises';
  if (pathname.startsWith('/health/nutrition')) return '/health/nutrition';
  return '/health';
}

function getPageMeta(pathname: string): { title: string; subtitle: string; icon: ReactNode } {
  if (pathname === '/health' || pathname === '/health/') {
    const dateStr = new Date().toLocaleDateString('ar-EG', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    return { title: 'صحتي اليوم', subtitle: dateStr, icon: <Activity size={18} /> };
  }
  if (pathname.startsWith('/health/plans')) {
    return {
      title: 'خططي التدريبية',
      subtitle: 'برامجك وجلساتك وجدولك الأسبوعي',
      icon: <ClipboardList size={18} />,
    };
  }
  if (pathname.startsWith('/health/exercises')) {
    return {
      title: 'التمارين',
      subtitle: 'مكتبتك الخاصة واستكشاف تمارين جديدة',
      icon: <Dumbbell size={18} />,
    };
  }
  if (pathname.startsWith('/health/nutrition')) {
    return {
      title: 'التغذية',
      subtitle: 'نظامك الشخصي ووجباتك اليومية',
      icon: <Utensils size={18} />,
    };
  }
  if (pathname.startsWith('/health/progress')) {
    return {
      title: 'السجل والمتابعة',
      subtitle: 'تاريخ جلساتك ومعدل الالتزام',
      icon: <BarChart3 size={18} />,
    };
  }
  if (pathname.startsWith('/health/tasks')) {
    return {
      title: 'مهام الصحة',
      subtitle: 'مواعيدك ومتابعاتك الصحية',
      icon: <CheckSquare size={18} />,
    };
  }
  return { title: 'مساحة الصحة', subtitle: '', icon: <Activity size={18} /> };
}

export interface HealthSpaceProps {
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

function HealthSpaceShell({ theme = 'dark', onToggleTheme }: HealthSpaceProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const health = useHealthControllerContext();
  const { palette, togglePalette } = useHealthPalette();
  const [hapticsEnabled, setHapticsEnabled] = useHapticsEnabled();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [quickOpen, setQuickOpen] = useState(false);
  const [deskBreakOpen, setDeskBreakOpen] = useState(false);
  const [navHidden, setNavHidden] = useState(false);
  const lastScrollYRef = useRef(0);

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [collapsed]);

  useEffect(() => {
    setNavHidden(false);
    setQuickOpen(false);
    lastScrollYRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
  }, [pathname]);

  useEffect(() => {
    const THRESHOLD = 12;
    const onScroll = () => {
      if (quickOpen || deskBreakOpen) return;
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
  }, [quickOpen, deskBreakOpen]);

  const toggleHaptics = () => {
    const next = !hapticsEnabled;
    setHapticsEnabled(next);
    if (next) triggerHaptic(18);
  };

  const pageMeta = getPageMeta(pathname);

  const quickActions = [
    {
      key: 'plan',
      title: 'خطة جديدة',
      subtitle: 'اسم وتمارين فقط',
      icon: ClipboardList,
      tone: 'bg-[var(--h-primary-soft)] text-[var(--h-primary-ink)]',
      onClick: () => navigate('/health/plans?new=1'),
    },
    {
      key: 'exercise',
      title: 'تمرين جديد',
      subtitle: 'أضف تمرينًا لمكتبتك',
      icon: Dumbbell,
      tone: 'bg-info-soft text-info-text',
      onClick: () => navigate('/health/exercises?new=1'),
    },
    {
      key: 'desk-break',
      title: 'وقفة 60 ثانية',
      subtitle: 'فك الظهر أثناء الجلوس',
      icon: PersonStanding,
      tone: 'bg-[var(--h-warning-soft)] text-[var(--h-warning-ink)]',
      onClick: () => setDeskBreakOpen(true),
    },
    {
      key: 'nutrition',
      title: 'نظام غذائي',
      subtitle: 'مكتوب أو وجبات يومية',
      icon: Utensils,
      tone: 'bg-[var(--h-success-soft)] text-[var(--h-success-ink)]',
      onClick: () => navigate('/health/nutrition?new=1'),
    },
    {
      key: 'progress',
      title: 'السجل والمتابعة',
      subtitle: 'تاريخ جلساتك والتزامك',
      icon: BarChart3,
      tone: 'bg-bg-subtle text-text-secondary',
      onClick: () => navigate('/health/progress'),
    },
    {
      key: 'tasks',
      title: 'مهام الصحة',
      subtitle: 'مواعيد ومتابعات',
      icon: CheckSquare,
      tone: 'bg-bg-subtle text-text-secondary',
      onClick: () => navigate('/health/tasks'),
    },
  ];

  const renderSideLink = (item: NavEntry) => {
    const active = item.match(pathname);
    return (
      <Link
        key={item.to}
        to={item.to}
        title={collapsed ? item.label : undefined}
        aria-current={active ? 'page' : undefined}
        className={`relative flex h-10 items-center gap-2.5 rounded-xl px-2.5 text-[13.5px] no-underline transition-all duration-150 ${
          collapsed ? 'justify-center px-0' : ''
        }`}
        style={{
          background: active ? 'var(--h-primary-soft)' : 'transparent',
          color: active ? 'var(--h-primary-ink)' : 'var(--h-text-muted)',
          border: `1px solid ${active ? 'var(--h-primary-border)' : 'transparent'}`,
          fontWeight: active ? 800 : 600,
        }}
      >
        <span className="shrink-0">{item.icon}</span>
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
    );
  };

  return (
    <div
      className="min-w-0 overflow-clip rounded-none border-0 shadow-none md:rounded-[24px] md:border md:shadow-sm"
      style={{
        background: 'var(--h-bg)',
        borderColor: 'var(--h-border)',
        color: 'var(--h-text)',
      }}
      dir="rtl"
    >
      <div
        className={`grid min-h-[78vh] transition-[grid-template-columns] duration-200 ${
          collapsed
            ? 'md:grid-cols-[72px_minmax(0,1fr)]'
            : 'md:grid-cols-[236px_minmax(0,1fr)]'
        } grid-cols-1`}
      >
        {/* ================= DESKTOP COLLAPSIBLE SIDEBAR ================= */}
        <aside
          aria-label="التنقل داخل مساحة الصحة"
          className="hidden flex-col p-3.5 md:flex"
          style={{
            background: 'var(--h-panel)',
            borderInlineEnd: '1px solid var(--h-border)',
          }}
        >
          <div className={`mb-3 flex items-center gap-2 ${collapsed ? 'flex-col' : 'justify-between'}`}>
            <div className="flex min-w-0 items-center gap-2.5">
              <Link
                to="/spaces"
                aria-label="العودة إلى المساحات"
                title="العودة إلى المساحات"
                className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed grid size-9 shrink-0 place-items-center rounded-xl no-underline shadow-xs"
              >
                <Activity size={18} strokeWidth={2.2} />
              </Link>
              {!collapsed && (
                <div className="min-w-0">
                  <div className="truncate text-[15px] font-black leading-tight" style={{ color: 'var(--h-text)' }}>
                    مساحة الصحة
                  </div>
                  <Link
                    to="/spaces"
                    className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold no-underline hover:underline"
                    style={{ color: 'var(--h-text-muted)' }}
                  >
                    <ArrowRight size={11} />
                    <span>كل المساحات</span>
                  </Link>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? 'توسيع القائمة' : 'طي القائمة'}
              title={collapsed ? 'توسيع القائمة' : 'طي القائمة'}
              className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg transition-colors hover:bg-bg-subtle"
              style={{ color: 'var(--h-text-muted)' }}
            >
              {collapsed ? <PanelRightOpen size={17} /> : <PanelRightClose size={17} />}
            </button>
          </div>

          <DropdownMenu dir="rtl">
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="إضافة سريعة"
                className={`bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed mb-4 flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl font-bold shadow-xs ${
                  collapsed ? 'mx-auto w-10 px-0' : 'w-full px-3 text-sm'
                }`}
              >
                <Plus size={18} strokeWidth={2.3} />
                {!collapsed && <span>إضافة سريعة</span>}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56 rounded-2xl p-1.5">
              <DropdownMenuItem onClick={() => navigate('/health/plans?new=1')} className="min-h-10 gap-2.5 rounded-xl cursor-pointer">
                <ClipboardList className="size-4 text-space-text" />
                <span className="font-semibold">خطة جديدة</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/health/exercises?new=1')} className="min-h-10 gap-2.5 rounded-xl cursor-pointer">
                <Dumbbell className="size-4 text-info-text" />
                <span className="font-semibold">تمرين جديد</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/health/nutrition?new=1')} className="min-h-10 gap-2.5 rounded-xl cursor-pointer">
                <Utensils className="size-4 text-success-text" />
                <span className="font-semibold">نظام غذائي</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setDeskBreakOpen(true)} className="min-h-10 gap-2.5 rounded-xl cursor-pointer">
                <PersonStanding className="size-4 text-warning-text" />
                <span className="font-semibold">وقفة فك الظهر (60ث)</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {!collapsed && (
            <div className="mb-1.5 px-2 text-[11px] font-bold" style={{ color: 'var(--h-text-muted)' }}>
              الأقسام الرئيسية
            </div>
          )}
          <nav className="flex flex-col gap-1" aria-label="الأقسام الرئيسية">
            {PRIMARY_NAV.map(renderSideLink)}
          </nav>

          <div className="my-3 border-t" style={{ borderColor: 'var(--h-border)' }} />
          {!collapsed && (
            <div className="mb-1.5 px-2 text-[11px] font-bold" style={{ color: 'var(--h-text-muted)' }}>
              المتابعة والمهام
            </div>
          )}
          <nav className="flex flex-col gap-1" aria-label="أقسام المتابعة">
            {SECONDARY_NAV.map(renderSideLink)}
          </nav>

          {/* Footer: Haptics & Palette */}
          <div className="mt-auto space-y-1 border-t pt-3" style={{ borderColor: 'var(--h-border)' }}>
            <button
              type="button"
              onClick={toggleHaptics}
              title={hapticsEnabled ? 'الاهتزاز مُفعّل — اضغط للإيقاف' : 'الاهتزاز مُغلق — اضغط للتفعيل'}
              aria-label={hapticsEnabled ? 'إيقاف الاهتزاز' : 'تفعيل الاهتزاز'}
              className={`flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 text-xs font-bold transition-colors hover:bg-bg-subtle ${
                collapsed ? 'justify-center px-0' : ''
              }`}
              style={{ color: hapticsEnabled ? 'var(--h-primary-ink)' : 'var(--h-text-muted)' }}
            >
              {hapticsEnabled ? (
                <Vibrate size={16} className="shrink-0" style={{ color: 'var(--h-primary)' }} />
              ) : (
                <VibrateOff size={16} className="shrink-0" />
              )}
              {!collapsed && (
                <span className="truncate">{hapticsEnabled ? 'الاهتزاز: مُفعّل' : 'الاهتزاز: مُغلق'}</span>
              )}
            </button>

            <button
              type="button"
              onClick={togglePalette}
              title={palette === 'vitality' ? 'التبديل لثيم التعافي الهادئ' : 'التبديل لثيم النشاط'}
              aria-label="تبديل ألوان مساحة الصحة"
              className={`flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 text-xs font-bold transition-colors hover:bg-bg-subtle ${
                collapsed ? 'justify-center px-0' : ''
              }`}
              style={{ color: 'var(--h-text-muted)' }}
            >
              <Palette size={16} className="shrink-0" style={{ color: 'var(--h-primary)' }} />
              {!collapsed && (
                <span className="truncate">
                  {palette === 'vitality' ? 'الثيم: نشيط' : 'الثيم: تعافٍ هادئ'}
                </span>
              )}
            </button>
          </div>
        </aside>

        {/* ================= MAIN CONTENT AREA ================= */}
        <div className="flex min-w-0 flex-col" style={{ background: 'var(--h-bg)' }}>
          {/* Clean Single-Row Sticky Topbar */}
          <header
            className="sticky top-0 z-[var(--z-sticky)] flex items-center justify-between gap-2 px-3.5 py-2.5 backdrop-blur-md md:top-16 md:px-6 md:py-3"
            style={{
              background: 'color-mix(in srgb, var(--h-panel) 92%, transparent)',
              borderBottom: '1px solid var(--h-border)',
            }}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/spaces')}
                aria-label="العودة إلى المساحات"
                className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl transition-colors md:hidden"
                style={{
                  background: 'var(--h-surface-inset)',
                  border: '1px solid var(--h-border)',
                  color: 'var(--h-text)',
                }}
              >
                <ArrowRight size={17} />
              </button>

              <span
                className="hidden size-9 shrink-0 place-items-center rounded-xl sm:grid"
                style={{
                  background: 'var(--h-primary-soft)',
                  color: 'var(--h-primary-ink)',
                }}
              >
                {pageMeta.icon}
              </span>

              <div className="min-w-0">
                <h1 className="m-0 truncate text-base font-black leading-tight sm:text-lg" style={{ color: 'var(--h-text)' }}>
                  {pageMeta.title}
                </h1>
                {pageMeta.subtitle && (
                  <p className="m-0 truncate text-[11px] font-medium" style={{ color: 'var(--h-text-muted)' }}>
                    {pageMeta.subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setDeskBreakOpen(true)}
                title="وقفة فك الظهر السريعة (60 ثانية)"
                aria-label="وقفة فك الظهر"
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition-colors hover:opacity-90"
                style={{
                  background: 'var(--h-surface-inset)',
                  border: '1px solid var(--h-border)',
                  color: 'var(--h-text-secondary)',
                }}
              >
                <PersonStanding size={16} style={{ color: 'var(--h-warning)' }} />
                <span className="hidden sm:inline">وقفة 60ث</span>
              </button>

              <button
                type="button"
                onClick={toggleHaptics}
                title={hapticsEnabled ? 'إيقاف الاهتزاز' : 'تفعيل الاهتزاز'}
                aria-label={hapticsEnabled ? 'إيقاف الاهتزاز' : 'تفعيل الاهتزاز'}
                className="grid size-9 cursor-pointer place-items-center rounded-xl transition-colors"
                style={{
                  background: hapticsEnabled ? 'var(--h-primary-soft)' : 'var(--h-surface-inset)',
                  border: `1px solid ${hapticsEnabled ? 'var(--h-primary-border)' : 'var(--h-border)'}`,
                  color: hapticsEnabled ? 'var(--h-primary-ink)' : 'var(--h-text-muted)',
                }}
              >
                {hapticsEnabled ? <Vibrate size={16} /> : <VibrateOff size={16} />}
              </button>

              <button
                type="button"
                onClick={togglePalette}
                title="تبديل ألوان مساحة الصحة"
                aria-label="تبديل ألوان مساحة الصحة"
                className="grid size-9 cursor-pointer place-items-center rounded-xl md:hidden"
                style={{
                  background: 'var(--h-surface-inset)',
                  border: '1px solid var(--h-border)',
                  color: 'var(--h-primary)',
                }}
              >
                <Palette size={16} />
              </button>

              {onToggleTheme && (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={theme === 'dark' ? 'التبديل للوضع الفاتح' : 'التبديل للوضع الداكن'}
                  className="grid size-9 cursor-pointer place-items-center rounded-xl md:hidden"
                  style={{
                    background: 'var(--h-surface-inset)',
                    border: '1px solid var(--h-border)',
                    color: 'var(--h-text-secondary)',
                  }}
                >
                  {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                </button>
              )}
            </div>
          </header>

          {/* Routed Body */}
          <div className="min-w-0 flex-1 px-3.5 py-4 pb-28 sm:px-5 sm:py-5 md:px-6 md:pb-8">
            {health.loadError ? (
              <section
                role="alert"
                className="space-y-4 rounded-2xl border border-danger-border bg-danger-soft p-6 text-center text-text-primary"
              >
                <p className="font-bold">{health.loadError}</p>
                <button
                  type="button"
                  className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed min-h-11 cursor-pointer rounded-xl px-5 py-3 text-sm font-bold"
                  onClick={() => void health.loadHealthData()}
                >
                  إعادة المحاولة
                </button>
              </section>
            ) : health.isLoading ? (
              <div role="status" className="space-y-4 py-2" aria-label="جارٍ تحميل مساحة الصحة">
                <div className="h-36 w-full animate-pulse rounded-2xl bg-bg-subtle" />
                <div className="h-24 w-full animate-pulse rounded-2xl bg-bg-subtle" />
                <div className="h-20 w-full animate-pulse rounded-2xl bg-bg-subtle" />
              </div>
            ) : (
              <Suspense fallback={<div className="min-h-[40vh]" />}>
                <Routes>
                  <Route index element={<HealthToday />} />
                  <Route
                    path="exercises"
                    element={
                      <ExerciseLibrary
                        exercises={health.exercises}
                        onToggleFavorite={health.handleToggleFavorite}
                        onAddExercise={health.handleAddExercise}
                        onPreviewExerciseInPlayer={health.handlePreviewSingleExercise}
                      />
                    }
                  />
                  <Route path="plans" element={<TrainingPlansPage />} />
                  <Route path="nutrition" element={<NutritionPage />} />
                  <Route
                    path="progress"
                    element={
                      <ProgressStats
                        streakStats={health.streakStats}
                        workoutLogs={health.workoutLogs}
                      />
                    }
                  />
                  <Route path="tasks" element={<SpaceTasksView spaceId="health" />} />
                  <Route path="*" element={<Navigate to="/health" replace />} />
                </Routes>
              </Suspense>
            )}
          </div>
        </div>
      </div>

      {/* Scroll-Aware Mobile Bottom Navigation */}
      <BottomNavBar
        ariaLabel="التنقل داخل مساحة الصحة"
        dir="rtl"
        tabs={BOTTOM_TABS}
        activeTab={getActiveTabId(pathname)}
        onTabChange={(id) => navigate(id)}
        onAddTask={() => setQuickOpen(true)}
        addButtonLabel="إضافة وإجراءات سريعة"
        hidden={navHidden}
      />

      {/* Mobile Quick Actions Sheet */}
      <ResponsiveOverlay
        open={quickOpen}
        onOpenChange={setQuickOpen}
        kind="details"
        title="إضافة وإجراءات سريعة"
        description="انتقل بسرعة لأهم أدوات التمرين والتغذية"
        dir="rtl"
        desktopClassName="max-w-md"
      >
        <div className="grid grid-cols-2 gap-3 pb-2">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.key}
                type="button"
                onClick={() => {
                  setQuickOpen(false);
                  action.onClick();
                }}
                className="flex min-h-[100px] cursor-pointer flex-col items-start gap-2.5 rounded-2xl border border-border-default bg-bg-subtle/60 p-3.5 text-start transition-all hover:border-space-border hover:bg-bg-subtle active:scale-[0.98]"
              >
                <span className={`grid size-10 place-items-center rounded-xl ${action.tone}`}>
                  <Icon className="size-5" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-text-primary">{action.title}</div>
                  <div className="mt-0.5 line-clamp-1 text-xs text-text-muted">{action.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
      </ResponsiveOverlay>

      {/* Optional Desk Break Modal */}
      {deskBreakOpen && (
        <Suspense fallback={null}>
          <DeskBreakModal
            isOpen={deskBreakOpen}
            onClose={() => setDeskBreakOpen(false)}
            onComplete={() => {
              setDeskBreakOpen(false);
              toast.success('أحسنت! تمت وقفة فك الظهر بنجاح ✓');
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

export function HealthSpace(props: HealthSpaceProps) {
  return (
    <HealthUIProvider>
      <HealthSpaceShell {...props} />
    </HealthUIProvider>
  );
}
