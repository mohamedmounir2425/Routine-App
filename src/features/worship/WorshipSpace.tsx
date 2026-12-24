import React, { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Routes, Route, Navigate, Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Dropdown, Select, Tooltip, type MenuProps } from 'antd';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Clock,
  GraduationCap,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Sparkles,
  Sun,
} from 'lucide-react';
import { MihrabIcon, TasbeehIcon } from './components/WorshipIcons';
import { WorshipUIProvider, useWorshipData } from './WorshipUIProvider';
import { AzkarHubView } from './azkar/AzkarHubView';
import { WorshipProgress } from './progress/WorshipProgress';
import { TodayWirdTimelineTab } from './components/TodayWirdTimelineTab';
import { ZenTasbeehTab } from './components/ZenTasbeehTab';
import { QuranHifzTab } from './components/QuranHifzTab';
import { LearningCoursesTab } from './components/LearningCoursesTab';
import { PrayerTimesDrawer } from './components/PrayerTimesDrawer';
import { WorshipBottomSheet } from './components/WorshipBottomSheet';
import { BottomNavBar, type BottomNavTab } from '../../components/ui/BottomNavBar';
import {
  addQuranHifzSegment,
  batchRateQuranReview,
  createLearningItem,
  createWirdTarget,
  deleteLearningItem,
  deleteWirdTarget,
  logLearningProgress,
  logWirdCompletion,
  rateQuranHifzReview,
  recordQuranTilawah,
  setActiveWorshipSeason,
  togglePrayerLog,
  toggleSimpleWirdToday,
  updateWirdTarget,
  updateWorshipSettings,
} from './data/worshipRepository';
import {
  calcProtectedWorshipStreak,
  calcWorshipThreeRings,
  getActiveWirdsForSeason,
} from './data/worshipCalc';
import { getNextPrayerInfo } from './prayers/prayerTimesEngine';

const COLLAPSE_KEY = 'worship_sidebar_collapsed_v1';

interface NavItem {
  to: string;
  label: string;
  short: string;
  icon: ReactNode;
  match: (pathname: string) => boolean;
}

const PRIMARY_NAV: NavItem[] = [
  {
    to: '/worship',
    label: 'يومي المرتب',
    short: 'يومي',
    icon: <Sun size={18} />,
    match: (p) => p === '/worship' || p === '/worship/',
  },
  {
    to: '/worship/tasbeeh',
    label: 'السبحة الذكية',
    short: 'السبحة',
    icon: <TasbeehIcon size={18} />,
    match: (p) => p.startsWith('/worship/tasbeeh'),
  },
  {
    to: '/worship/quran',
    label: 'القرآن والحفظ',
    short: 'القرآن',
    icon: <BookOpen size={18} />,
    match: (p) => p.startsWith('/worship/quran'),
  },
  {
    to: '/worship/learning',
    label: 'الدورات والكتب',
    short: 'العلم',
    icon: <GraduationCap size={18} />,
    match: (p) => p.startsWith('/worship/learning'),
  },
];

const SECONDARY_NAV: NavItem[] = [
  {
    to: '/worship/progress',
    label: 'التقدم والإحصائيات',
    short: 'التقدم',
    icon: <BarChart3 size={17} />,
    match: (p) => p.startsWith('/worship/progress'),
  },
  {
    to: '/worship/azkar',
    label: 'مجمع الأذكار',
    short: 'الأذكار',
    icon: <Sparkles size={17} />,
    match: (p) => p.startsWith('/worship/azkar'),
  },
];

function getPageMeta(pathname: string): { title: string; subtitle: string } {
  if (pathname === '/worship' || pathname === '/worship/') {
    return { title: 'يومي المرتب', subtitle: 'السنن الـ 12 ركعة وأوراد اليوم بهدوء' };
  }
  if (pathname.startsWith('/worship/tasbeeh')) {
    return { title: 'السبحة الذكية', subtitle: 'وضع الخرز المتحرك والسبحة الرقمية بملء الشاشة' };
  }
  if (pathname.startsWith('/worship/quran')) {
    return { title: 'القرآن والحفظ الذكي', subtitle: 'المراجعة المتباعدة وخريطة الإتقان وختمة الموسم' };
  }
  if (pathname.startsWith('/worship/learning')) {
    return { title: 'الدورات والكتب والفوائد', subtitle: 'متابعة الدورات الشرعية وتثبيت الفوائد' };
  }
  if (pathname.startsWith('/worship/progress')) {
    return { title: 'التقدم والإحصائيات', subtitle: 'تقويم الالتزام والرسوم البيانية لكل عبادة' };
  }
  if (pathname.startsWith('/worship/azkar')) {
    return { title: 'مجمع الأذكار وحصن المسلم', subtitle: 'أذكار الصباح والمساء واليوم والليلة' };
  }
  return { title: 'مساحة العبادة', subtitle: '' };
}

function WorshipTodayRoute() {
  const navigate = useNavigate();
  const { snapshot, refresh } = useWorshipData();

  const rings = useMemo(() => {
    if (!snapshot) return null;
    return calcWorshipThreeRings({
      todayStr: snapshot.todayStr,
      settings: snapshot.settings,
      activeSeason: snapshot.activeSeason,
      prayerLogs: snapshot.prayerLogs,
      azkarLogs: snapshot.azkarLogs,
      wirdTargets: snapshot.wirdTargets,
      wirdLogs: snapshot.wirdLogs,
      quranLogs: snapshot.quranLogs,
      learningLogs: snapshot.learningLogs,
    });
  }, [snapshot]);

  const streakDays = useMemo(() => {
    if (!snapshot) return 0;
    return calcProtectedWorshipStreak({
      todayStr: snapshot.todayStr,
      prayerLogs: snapshot.prayerLogs,
      azkarLogs: snapshot.azkarLogs,
      wirdLogs: snapshot.wirdLogs,
      quranLogs: snapshot.quranLogs,
    });
  }, [snapshot]);

  if (!snapshot || !rings) return null;

  return (
    <TodayWirdTimelineTab
      todayStr={snapshot.todayStr}
      settings={snapshot.settings}
      activeSeason={snapshot.activeSeason}
      rings={rings}
      streakDays={streakDays}
      prayerLogs={snapshot.prayerLogs}
      azkarLogs={snapshot.azkarLogs}
      wirdTargets={snapshot.wirdTargets}
      wirdLogs={snapshot.wirdLogs}
      learningItems={snapshot.learningItems}
      learningLogs={snapshot.learningLogs}
      onTogglePrayer={async (code) => {
        await togglePrayerLog(code, snapshot.todayStr);
        await refresh();
      }}
      onOpenAzkarSession={(cat) => navigate(`/worship/azkar?session=${cat}`)}
      onOpenTasbeehForWird={(wirdId) => navigate(`/worship/tasbeeh?wird=${wirdId}`)}
      onToggleWird={async (target, extra) => {
        await toggleSimpleWirdToday(target, snapshot.todayStr, extra);
        await refresh();
      }}
      onToggleHideCharity={async () => {
        await updateWorshipSettings({ hideCharityAmounts: !snapshot.settings.hideCharityAmounts });
        await refresh();
      }}
      onAddWird={async (input) => {
        await createWirdTarget(input);
        await refresh();
      }}
      onDeleteWird={async (id) => {
        await deleteWirdTarget(id);
        await refresh();
      }}
    />
  );
}

function WorshipTasbeehRoute() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { snapshot, refresh } = useWorshipData();

  const tasbeehTargets = useMemo(() => {
    if (!snapshot) return [];
    return getActiveWirdsForSeason(snapshot.wirdTargets, snapshot.activeSeason).filter(
      (w) => w.kind === 'tasbeeh'
    );
  }, [snapshot]);

  if (!snapshot) return null;

  return (
    <ZenTasbeehTab
      todayStr={snapshot.todayStr}
      settings={snapshot.settings}
      tasbeehTargets={tasbeehTargets}
      wirdLogs={snapshot.wirdLogs}
      initialWirdId={searchParams.get('wird')}
      onLogTasbeeh={async (input) => {
        await logWirdCompletion({
          wirdId: input.wirdId,
          logDate: snapshot.todayStr,
          completedCount: input.completedCount,
          durationSeconds: input.durationSeconds,
          operationId: input.operationId,
        });
        await refresh();
      }}
      onAddTasbeehWird={async (title, targetCount) => {
        await createWirdTarget({
          title,
          kind: 'tasbeeh',
          timeSlot: 'anytime',
          targetCount,
          minTarget: Math.min(targetCount, 33),
        });
        await refresh();
      }}
      onUpdateTasbeehWird={async (wird, title, targetCount) => {
        await updateWirdTarget(wird.id, { title, targetCount });
        await refresh();
      }}
      onToggleFullscreenPreference={async (enabled) => {
        await updateWorshipSettings({ tasbeehFullscreenTap: enabled });
        await refresh();
      }}
      onOpenStats={() => navigate('/worship/progress?filter=tasbeeh')}
    />
  );
}

function WorshipQuranRoute() {
  const { snapshot, refresh } = useWorshipData();
  if (!snapshot) return null;

  return (
    <QuranHifzTab
      todayStr={snapshot.todayStr}
      settings={snapshot.settings}
      activeSeason={snapshot.activeSeason}
      hifzTrackers={snapshot.hifzTrackers}
      quranLogs={snapshot.quranLogs}
      onRateReview={async (trackerId, rating) => {
        await rateQuranHifzReview(trackerId, rating, snapshot.todayStr);
        await refresh();
      }}
      onBatchReview={async (input) => {
        await batchRateQuranReview({ ...input, todayStr: snapshot.todayStr });
        await refresh();
      }}
      onAddHifz={async (input) => {
        await addQuranHifzSegment({ ...input, logDate: snapshot.todayStr });
        await refresh();
      }}
      onRecordTilawah={async (pagesCount) => {
        await recordQuranTilawah({
          pagesCount,
          seasonId: snapshot.activeSeason?.id ?? null,
          logDate: snapshot.todayStr,
        });
        await refresh();
      }}
      onUpdateDailyGoal={async (pages) => {
        await updateWorshipSettings({ quranDailyGoalPages: pages });
        await refresh();
      }}
    />
  );
}

function WorshipLearningRoute() {
  const { snapshot, refresh } = useWorshipData();
  if (!snapshot) return null;

  return (
    <LearningCoursesTab
      todayStr={snapshot.todayStr}
      learningItems={snapshot.learningItems}
      onCreateItem={async (input) => {
        await createLearningItem({ ...input, spaceId: 'worship' });
        await refresh();
      }}
      onLogProgress={async (input) => {
        await logLearningProgress({ ...input, logDate: snapshot.todayStr });
        await refresh();
      }}
      onDeleteItem={async (id) => {
        await deleteLearningItem(id);
        await refresh();
      }}
    />
  );
}

function WorshipSpaceShell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { snapshot, refresh, palette, togglePalette } = useWorshipData();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [prayerDrawerOpen, setPrayerDrawerOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [azkarSessionActive, setAzkarSessionActive] = useState(
    () => typeof document !== 'undefined' && document.body.classList.contains('azkar-session-active')
  );

  useEffect(() => {
    setQuickAddOpen(false);
    setAzkarSessionActive(
      typeof document !== 'undefined' && document.body.classList.contains('azkar-session-active')
    );

    const handleSessionChange = (e: Event) => {
      const detail = (e as CustomEvent<{ active?: boolean }>).detail;
      if (detail?.active !== undefined) {
        setAzkarSessionActive(detail.active);
      } else if (typeof document !== 'undefined') {
        setAzkarSessionActive(document.body.classList.contains('azkar-session-active'));
      }
    };

    window.addEventListener('azkar-session-change', handleSessionChange);
    return () => {
      window.removeEventListener('azkar-session-change', handleSessionChange);
    };
  }, [pathname]);

  const worshipNavStyle = {
    '--background': 'var(--w-bg)',
    '--card': 'var(--w-panel)',
    '--foreground': 'var(--w-text)',
    '--muted-foreground': 'var(--w-text-muted)',
    '--border': 'var(--w-border)',
    '--primary': 'var(--w-emerald)',
    '--primary-foreground': 'var(--space-primary-fg)',
  } as CSSProperties;

  const worshipNavTabs: BottomNavTab[] = [
    { id: '/worship', label: 'يومي', icon: Sun },
    { id: '/worship/tasbeeh', label: 'السبحة', icon: TasbeehIcon },
    { id: '/worship/quran', label: 'القرآن', icon: BookOpen },
    { id: '/worship/learning', label: 'العلم', icon: GraduationCap },
  ];

  const worshipQuickActions = [
    {
      to: '/worship/tasbeeh',
      title: 'بدء التسبيح الآن',
      subtitle: 'السبحة الذكية بملء الشاشة',
      icon: TasbeehIcon,
      bg: 'var(--w-gold-soft)',
      color: 'var(--w-gold-ink)',
    },
    {
      to: '/worship/quran',
      title: 'تسجيل حفظ أو تلاوة قرآن',
      subtitle: 'المراجعة المتباعدة وختمة الموسم',
      icon: BookOpen,
      bg: 'var(--w-emerald-soft)',
      color: 'var(--w-emerald-ink)',
    },
    {
      to: '/worship/learning',
      title: 'إضافة دورة أو كتاب',
      subtitle: 'متابعة الدورات الشرعية والفوائد',
      icon: GraduationCap,
      bg: 'var(--w-indigo-soft)',
      color: 'var(--w-indigo-ink)',
    },
    {
      to: '/worship/azkar',
      title: 'أذكار الصباح والمساء',
      subtitle: 'مجمع الأذكار وحصن المسلم',
      icon: Sun,
      bg: 'var(--w-gold-soft)',
      color: 'var(--w-gold-ink)',
    },
    {
      to: '/worship/progress',
      title: 'التقدم والإحصائيات',
      subtitle: 'تقويم الالتزام والرسوم البيانية',
      icon: BarChart3,
      bg: 'var(--w-emerald-soft)',
      color: 'var(--w-emerald-ink)',
    },
  ];

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const nextPrayer = useMemo(() => {
    if (!snapshot) return null;
    return getNextPrayerInfo(
      {
        latitude: snapshot.settings.prayerLatitude,
        longitude: snapshot.settings.prayerLongitude,
      },
      snapshot.settings.calculationMethod
    );
  }, [snapshot]);

  const quickAddMenu: MenuProps = {
    items: [
      {
        key: 'tasbeeh',
        icon: <Sparkles size={15} className="text-warning-text" />,
        label: 'بدء التسبيح الآن',
        onClick: () => navigate('/worship/tasbeeh'),
      },
      {
        key: 'quran',
        icon: <BookOpen size={15} className="text-space-text" />,
        label: 'تسجيل حفظ أو تلاوة قرآن',
        onClick: () => navigate('/worship/quran'),
      },
      {
        key: 'learning',
        icon: <GraduationCap size={15} className="text-info-text" />,
        label: 'إضافة دورة أو كتاب',
        onClick: () => navigate('/worship/learning'),
      },
      { type: 'divider' },
      {
        key: 'azkar',
        icon: <Sun size={15} className="text-warning-text" />,
        label: 'أذكار الصباح والمساء',
        onClick: () => navigate('/worship/azkar'),
      },
      {
        key: 'progress',
        icon: <BarChart3 size={15} className="text-success-text" />,
        label: 'التقدم والإحصائيات',
        onClick: () => navigate('/worship/progress'),
      },
    ],
  };

  const pageMeta = getPageMeta(pathname);

  const renderSideLink = (item: NavItem) => {
    const active = item.match(pathname);
    const link = (
      <Link
        key={item.to}
        to={item.to}
        aria-current={active ? 'page' : undefined}
        className={`flex h-10 items-center gap-2.5 rounded-xl px-2.5 text-sm font-bold no-underline transition-all ${
          collapsed ? 'justify-center px-0' : ''
        }`}
        style={{
          background: active ? 'var(--w-emerald-soft)' : 'transparent',
          color: active ? 'var(--w-emerald-ink)' : 'var(--w-text-secondary)',
          border: `1px solid ${active ? 'var(--w-emerald-border)' : 'transparent'}`,
        }}
      >
        <span className="shrink-0">{item.icon}</span>
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
    );
    return collapsed ? (
      <Tooltip key={item.to} title={item.label} placement="left">
        {link}
      </Tooltip>
    ) : (
      link
    );
  };

  return (
    <div
      className="min-w-0 overflow-clip rounded-[24px] max-[600px]:rounded-[18px] shadow-sm"
      style={{
        background: 'var(--w-bg)',
        border: '1px solid var(--w-border)',
        color: 'var(--w-text)',
      }}
      dir="rtl"
    >
      <div
        className={`grid min-h-[78vh] transition-[grid-template-columns] duration-200 ${
          collapsed ? 'md:grid-cols-[72px_minmax(0,1fr)]' : 'md:grid-cols-[232px_minmax(0,1fr)]'
        } grid-cols-1`}
      >
        {/* ================= DESKTOP COLLAPSIBLE SIDEBAR ================= */}
        <aside
          aria-label="التنقل داخل مساحة العبادة"
          className="hidden flex-col p-3 md:flex"
          style={{
            background: 'var(--w-panel)',
            borderInlineEnd: '1px solid var(--w-border)',
          }}
        >
          <div className={`mb-3 flex items-center gap-2 ${collapsed ? 'flex-col' : 'justify-between'}`}>
            <div className="flex min-w-0 items-center gap-2.5">
              <Tooltip title="العودة إلى المساحات" placement="left">
                <Link
                  to="/spaces"
                  className="grid size-9 shrink-0 place-items-center rounded-xl text-on-accent no-underline shadow-xs"
                  style={{ background: 'var(--w-emerald)' }}
                >
                  <MihrabIcon size={18} />
                </Link>
              </Tooltip>
              {!collapsed && (
                <div className="min-w-0">
                  <div className="truncate text-[15px] font-black leading-tight" style={{ color: 'var(--w-text)' }}>
                    مساحة العبادة
                  </div>
                  <Link
                    to="/spaces"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold no-underline hover:underline"
                    style={{ color: 'var(--w-text-muted)' }}
                  >
                    <ArrowRight size={11} /> كل المساحات
                  </Link>
                </div>
              )}
            </div>
            <Tooltip title={collapsed ? 'توسيع القائمة' : 'طي القائمة'} placement="left">
              <button
                type="button"
                onClick={toggleCollapsed}
                className="grid size-8 shrink-0 place-items-center rounded-lg cursor-pointer"
                style={{ color: 'var(--w-text-muted)' }}
              >
                {collapsed ? <PanelRightOpen size={17} /> : <PanelRightClose size={17} />}
              </button>
            </Tooltip>
          </div>

          <Dropdown menu={quickAddMenu} trigger={['click']} placement="bottomLeft">
            <button
              type="button"
              className={`mb-4 flex h-10 items-center justify-center gap-2 rounded-xl font-bold text-on-accent shadow-xs cursor-pointer transition-opacity hover:opacity-95 ${
                collapsed ? 'mx-auto w-10 px-0' : 'w-full px-3 text-sm'
              }`}
              style={{ background: 'var(--w-emerald)' }}
            >
              <Plus size={18} />
              {!collapsed && <span>إضافة سريعة</span>}
            </button>
          </Dropdown>

          <nav className="flex flex-col gap-1" aria-label="الأقسام الرئيسية">
            {PRIMARY_NAV.map(renderSideLink)}
          </nav>

          <div className="my-3 border-t" style={{ borderColor: 'var(--w-border)' }} />
          {!collapsed && (
            <div className="mb-1.5 px-2 text-[11px] font-bold" style={{ color: 'var(--w-text-muted)' }}>
              المتابعة والأذكار
            </div>
          )}
          <nav className="flex flex-col gap-1" aria-label="أقسام المتابعة">
            {SECONDARY_NAV.map(renderSideLink)}
          </nav>

          {/* Palette Switcher Footer */}
          <div className="mt-auto pt-3 border-t" style={{ borderColor: 'var(--w-border)' }}>
            <Tooltip
              title={palette === 'olive' ? 'التبديل لثيم السكينة الزمردية' : 'التبديل لثيم ورق المصحف الدافئ'}
              placement="left"
            >
              <button
                type="button"
                onClick={togglePalette}
                className={`flex h-9 w-full items-center gap-2.5 rounded-xl px-2.5 text-xs font-bold cursor-pointer transition-colors ${
                  collapsed ? 'justify-center px-0' : ''
                }`}
                style={{ color: 'var(--w-text-muted)' }}
              >
                <Palette size={16} style={{ color: 'var(--w-emerald)' }} className="shrink-0" />
                {!collapsed && (
                  <span className="truncate">
                    {palette === 'olive' ? 'الثيم: ورق المصحف' : 'الثيم: السكينة الزمردية'}
                  </span>
                )}
              </button>
            </Tooltip>
          </div>
        </aside>

        {/* ================= MAIN CONTENT AREA ================= */}
        <div className="flex min-w-0 flex-col" style={{ background: 'var(--w-bg)' }}>
          {/* Clean Sticky Top Bar */}
          <header
            className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 backdrop-blur-md sm:px-5"
            style={{
              background: 'var(--w-panel)',
              borderBottom: '1px solid var(--w-border)',
            }}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              {/* Mobile Back to Spaces (restores global system bottom bar!) */}
              <Tooltip title="الرجوع لجميع المساحات">
                <button
                  type="button"
                  onClick={() => navigate('/spaces')}
                  aria-label="العودة إلى المساحات"
                  className="grid size-9 shrink-0 place-items-center rounded-xl cursor-pointer md:hidden"
                  style={{
                    background: 'var(--w-surface-inset)',
                    border: '1px solid var(--w-border)',
                    color: 'var(--w-text)',
                  }}
                >
                  <ArrowRight size={17} />
                </button>
              </Tooltip>

              <div className="min-w-0">
                <h1 className="truncate text-base sm:text-lg font-black m-0" style={{ color: 'var(--w-text)' }}>
                  {pageMeta.title}
                </h1>
                {pageMeta.subtitle && (
                  <p className="truncate text-[11px] m-0" style={{ color: 'var(--w-text-muted)' }}>
                    {pageMeta.subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {/* Next Prayer Pill -> Opens Drawer */}
              {nextPrayer && (
                <button
                  type="button"
                  onClick={() => setPrayerDrawerOpen(true)}
                  className="h-9 px-2.5 sm:px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  style={{
                    background: 'var(--w-emerald-soft)',
                    border: '1px solid var(--w-emerald-border)',
                    color: 'var(--w-emerald-ink)',
                  }}
                >
                  <Clock size={14} />
                  <span>{nextPrayer.name}</span>
                  <span className="font-mono hidden sm:inline">
                    {nextPrayer.diffMinutes > 0
                      ? nextPrayer.diffHours > 0
                        ? `(${nextPrayer.diffHours}س ${nextPrayer.diffMinutes % 60}د)`
                        : `(${nextPrayer.diffMinutes}د)`
                      : '(الآن)'}
                  </span>
                </button>
              )}

              {/* Season Switcher */}
              {snapshot && (
                <Select
                  size="small"
                  style={{ minWidth: 126 }}
                  value={snapshot.activeSeason?.id ?? 'normal'}
                  onChange={async (val) => {
                    await setActiveWorshipSeason(val === 'normal' ? null : val);
                    await refresh();
                  }}
                  options={[
                    { value: 'normal', label: 'الأيام العادية' },
                    ...snapshot.seasons.map((s) => ({
                      value: s.id,
                      label: s.name,
                    })),
                  ]}
                />
              )}

              {/* Mobile Palette Switcher */}
              <Tooltip title="تبديل ألوان المساحة">
                <button
                  type="button"
                  onClick={togglePalette}
                  aria-label="تبديل ألوان مساحة العبادة"
                  className="grid size-9 place-items-center rounded-xl cursor-pointer md:hidden"
                  style={{
                    background: 'var(--w-surface-inset)',
                    border: '1px solid var(--w-border)',
                    color: 'var(--w-emerald)',
                  }}
                >
                  <Palette size={16} />
                </button>
              </Tooltip>

              {/* Mobile quick Progress icon */}
              <Link
                to="/worship/progress"
                aria-label="التقدم والإحصائيات"
                className="grid size-9 place-items-center rounded-xl no-underline md:hidden"
                style={{
                  background: pathname.startsWith('/worship/progress')
                    ? 'var(--w-emerald-soft)'
                    : 'var(--w-surface-inset)',
                  border: `1px solid ${
                    pathname.startsWith('/worship/progress') ? 'var(--w-emerald-border)' : 'var(--w-border)'
                  }`,
                  color: pathname.startsWith('/worship/progress')
                    ? 'var(--w-emerald-ink)'
                    : 'var(--w-text-secondary)',
                }}
              >
                <BarChart3 size={17} />
              </Link>
            </div>
          </header>

          {/* Routed Page Content */}
          <div
            className={
              pathname.startsWith('/worship/tasbeeh')
                ? 'flex-1 px-2 pt-2 pb-20 sm:px-5 sm:pt-3 md:pb-4 max-w-4xl w-full mx-auto overflow-hidden'
                : 'flex-1 px-3.5 pt-4 pb-24 sm:px-5 md:px-6 md:pb-8 max-w-4xl w-full mx-auto'
            }
          >
            <Routes>
              <Route index element={<WorshipTodayRoute />} />
              <Route path="tasbeeh" element={<WorshipTasbeehRoute />} />
              <Route path="quran" element={<WorshipQuranRoute />} />
              <Route path="learning" element={<WorshipLearningRoute />} />
              <Route path="progress" element={<WorshipProgress />} />
              <Route path="azkar" element={<AzkarHubView />} />
              <Route path="prayers" element={<Navigate to="/worship" replace />} />
              <Route path="*" element={<Navigate to="/worship" replace />} />
            </Routes>
          </div>
        </div>
      </div>

      {/* ================= DEDICATED MOBILE BOTTOM NAVIGATION BAR (WITH CENTER +) ================= */}
      <BottomNavBar
        ariaLabel="التنقل السريع للعبادة"
        dir="rtl"
        tabs={worshipNavTabs}
        activeTab={PRIMARY_NAV.find((item) => item.match(pathname))?.to ?? ''}
        onTabChange={(to) => navigate(to)}
        onAddTask={() => setQuickAddOpen(true)}
        addButtonLabel="إضافة سريعة للعبادة"
        hidden={azkarSessionActive}
        style={worshipNavStyle}
      />

      <WorshipBottomSheet
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        title="إضافة وانتقال سريع"
      >
        <div className="grid grid-cols-1 gap-2.5">
          {worshipQuickActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.to}
                type="button"
                onClick={() => {
                  setQuickAddOpen(false);
                  navigate(action.to);
                }}
                className="flex min-h-[56px] w-full cursor-pointer items-center gap-3 rounded-2xl px-3.5 py-2.5 text-start transition-transform duration-150 ease-out active:scale-[0.98]"
                style={{
                  background: 'var(--w-surface)',
                  border: '1px solid var(--w-border)',
                  color: 'var(--w-text)',
                }}
              >
                <span
                  className="grid size-10 shrink-0 place-items-center rounded-xl"
                  style={{
                    background: action.bg,
                    color: action.color,
                  }}
                >
                  <Icon size={20} strokeWidth={2} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold" style={{ color: 'var(--w-text)' }}>
                    {action.title}
                  </div>
                  <div className="truncate text-xs" style={{ color: 'var(--w-text-muted)' }}>
                    {action.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </WorshipBottomSheet>

      <PrayerTimesDrawer open={prayerDrawerOpen} onClose={() => setPrayerDrawerOpen(false)} />
    </div>
  );
}

export const WorshipSpace: React.FC = () => {
  return (
    <WorshipUIProvider>
      <WorshipSpaceShell />
    </WorshipUIProvider>
  );
};
