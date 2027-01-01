import React, { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { Routes, Route, Navigate, Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Dropdown, Tooltip, type MenuProps } from 'antd';
import {
  ArrowRight,
  BarChart3,
  BellRing,
  BookOpen,
  Clock,
  GraduationCap,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Sparkles,
  Sun,
  Vibrate,
  VibrateOff,
} from 'lucide-react';
import { triggerHaptic, useHapticsEnabled } from '../../utils/haptics';
import { IslamicPatternBg, MihrabIcon, TasbeehIcon } from './components/WorshipIcons';
import { WorshipUIProvider, useWorshipData } from './WorshipUIProvider';
const AzkarHubView = lazy(() => import('./azkar/AzkarHubView').then((m) => ({ default: m.AzkarHubView })));
const WorshipProgress = lazy(() => import('./progress/WorshipProgress').then((m) => ({ default: m.WorshipProgress })));
const TodayWirdTimelineTab = lazy(() => import('./components/TodayWirdTimelineTab').then((m) => ({ default: m.TodayWirdTimelineTab })));
const ZenTasbeehTab = lazy(() => import('./components/ZenTasbeehTab').then((m) => ({ default: m.ZenTasbeehTab })));
const QuranHifzTab = lazy(() => import('./components/QuranHifzTab').then((m) => ({ default: m.QuranHifzTab })));
const UnifiedLearningHub = lazy(() => import('../../components/learning/UnifiedLearningHub').then((m) => ({ default: m.UnifiedLearningHub })));
import { WorshipSmartNudgeBanner } from './components/WorshipSmartNudgeBanner';
import {
  computeWorshipSmartNudges,
  loadAllLearningPacingPlans,
  loadHalaqahPlan,
} from './data/worshipCompanionStore';
const PrayerTimesDrawer = lazy(() =>
  import('./components/PrayerTimesDrawer').then((m) => ({ default: m.PrayerTimesDrawer }))
);
import {
  addBulkMemorizedSurahs,
  addQuranHifzSegment,
  batchRateQuranReview,
  createWirdTarget,
  deleteWirdTarget,
  jumpQuranBookmarkToPage,
  logLearningProgress,
  logWirdCompletion,
  rateQuranHifzReview,
  recordQuranTilawah,
  toggleAllSunnah12,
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
    return { title: 'يومي المرتب', subtitle: 'إدارة السنن والأوراد والقرآن والعلم في شاشة واحدة' };
  }
  if (pathname.startsWith('/worship/tasbeeh')) {
    return { title: 'السبحة الذكية', subtitle: 'وضع الخرز المتحرك والسبحة الرقمية بملء الشاشة' };
  }
  if (pathname.startsWith('/worship/quran')) {
    return { title: 'القرآن وحلقة الحفظ', subtitle: 'واجب حلقة الشيخ، رادار المراجعة، وفاصل المصحف' };
  }
  if (pathname.startsWith('/worship/learning')) {
    return { title: 'الدورات والكتب', subtitle: 'المحطات الأسبوعية الذكية وفاصل القراءة والفوائد' };
  }
  if (pathname.startsWith('/worship/progress')) {
    return { title: 'التقدم والإحصائيات', subtitle: 'تقويم الالتزام والرسوم البيانية لكل عبادة' };
  }
  if (pathname.startsWith('/worship/azkar')) {
    return { title: 'مجمع الأذكار وحصن المسلم', subtitle: 'أذكار الصباح والمساء واليوم والليلة' };
  }
  return { title: 'مساحة العبادة', subtitle: '' };
}

function WorshipTodayRoute({
  demoPreview,
  onExitDemoPreview,
}: {
  demoPreview: boolean;
  onExitDemoPreview: () => void;
}) {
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
      hifzTrackers={snapshot.hifzTrackers}
      quranLogs={snapshot.quranLogs}
      demoPreview={demoPreview}
      onExitDemoPreview={onExitDemoPreview}
      onTogglePrayer={async (code) => {
        await togglePrayerLog(code, snapshot.todayStr);
        await refresh();
      }}
      onToggleAllSunnah12={async (markComplete) => {
        await toggleAllSunnah12(snapshot.todayStr, markComplete);
        await refresh();
      }}
      onOpenAzkarSession={(cat) => navigate(`/worship/azkar?session=${cat}`)}
      onOpenTasbeehForWird={(wirdId) => navigate(`/worship/tasbeeh?wird=${wirdId}`)}
      onOpenTasbeehHub={() => navigate('/worship/tasbeeh')}
      onOpenQuran={() => navigate('/worship/quran')}
      onOpenLearning={() => navigate('/worship/learning')}
      onRecordTilawah={async (pagesCount) => {
        await recordQuranTilawah({
          pagesCount,
          seasonId: snapshot.activeSeason?.id ?? null,
          logDate: snapshot.todayStr,
        });
        await refresh();
      }}
      onLogLearningProgress={async (learningItemId, unitsCompleted) => {
        await logLearningProgress({
          learningItemId,
          unitsCompleted,
          logDate: snapshot.todayStr,
        });
        await refresh();
      }}
      onRateQuranReview={async (trackerId) => {
        await rateQuranHifzReview(trackerId, 'good', snapshot.todayStr);
        await refresh();
      }}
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
      onExitToToday={() => navigate('/worship')}
    />
  );
}

function WorshipQuranRoute({
  demoPreview,
  onExitDemoPreview,
}: {
  demoPreview: boolean;
  onExitDemoPreview: () => void;
}) {
  const { snapshot, refresh } = useWorshipData();
  if (!snapshot) return null;

  return (
    <QuranHifzTab
      todayStr={snapshot.todayStr}
      settings={snapshot.settings}
      activeSeason={snapshot.activeSeason}
      hifzTrackers={snapshot.hifzTrackers}
      quranLogs={snapshot.quranLogs}
      demoPreview={demoPreview}
      onExitDemoPreview={onExitDemoPreview}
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
      onBulkAddSurahs={async (surahNumbers) => {
        const count = await addBulkMemorizedSurahs(surahNumbers, snapshot.todayStr);
        await refresh();
        return count;
      }}
      onRecordTilawah={async (pagesCount) => {
        await recordQuranTilawah({
          pagesCount,
          seasonId: snapshot.activeSeason?.id ?? null,
          logDate: snapshot.todayStr,
        });
        await refresh();
      }}
      onJumpBookmarkToPage={async (input) => {
        const res = await jumpQuranBookmarkToPage({
          targetPage: input.targetPage,
          logDifferenceAsTilawah: input.logDifferenceAsTilawah,
          seasonId: snapshot.activeSeason?.id ?? null,
          logDate: snapshot.todayStr,
        });
        await refresh();
        return res;
      }}
      onUpdateDailyGoal={async (pages) => {
        await updateWorshipSettings({ quranDailyGoalPages: pages });
        await refresh();
      }}
    />
  );
}

function WorshipLearningRoute({
  demoPreview,
  onExitDemoPreview,
}: {
  demoPreview: boolean;
  onExitDemoPreview: () => void;
}) {
  const { snapshot, refresh } = useWorshipData();

  const learningNudges = useMemo(() => {
    if (!snapshot) return [];
    return computeWorshipSmartNudges({
      todayStr: snapshot.todayStr,
      settings: snapshot.settings,
      halaqahPlan: loadHalaqahPlan(),
      hifzTrackers: [],
      quranLogs: [],
      learningItems: snapshot.learningItems,
      pacingPlans: loadAllLearningPacingPlans(),
      demoPreview,
    }).filter((n) => n.category === 'learning');
  }, [snapshot, demoPreview]);

  if (!snapshot) return null;

  return (
    <UnifiedLearningHub
      lockedSpaceId="worship"
      todayStr={snapshot.todayStr}
      onChanged={() => void refresh()}
      headerSlot={
        <WorshipSmartNudgeBanner
          nudges={learningNudges}
          isDemoMode={demoPreview}
          onExitDemoMode={onExitDemoPreview}
          onExecuteNudge={(nudge) => {
            const target = nudge.learningItemId
              ? snapshot.learningItems.find((i) => i.id === nudge.learningItemId)
              : snapshot.learningItems[0];
            if (!target) return;
            const step =
              target.itemType === 'book' || target.unitLabel === 'page'
                ? Math.max(5, Math.min(10, target.targetDailyUnits || 10))
                : 1;
            void logLearningProgress({
              learningItemId: target.id,
              unitsCompleted: step,
              logDate: snapshot.todayStr,
            }).then(() => refresh());
          }}
        />
      }
    />
  );
}

function WorshipSpaceShell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { snapshot, palette, togglePalette } = useWorshipData();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [prayerDrawerOpen, setPrayerDrawerOpen] = useState(false);
  const [demoAlertsPreview, setDemoAlertsPreview] = useState(false);
  const [hapticsEnabled, setHapticsEnabled] = useHapticsEnabled();

  const toggleHaptics = () => {
    const next = !hapticsEnabled;
    setHapticsEnabled(next);
    if (next) triggerHaptic(18);
  };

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
        icon: <Sparkles size={15} className="text-amber-500" />,
        label: 'بدء التسبيح الآن',
        onClick: () => navigate('/worship/tasbeeh'),
      },
      {
        key: 'quran',
        icon: <BookOpen size={15} className="text-emerald-500" />,
        label: 'تسجيل حفظ أو تلاوة قرآن',
        onClick: () => navigate('/worship/quran'),
      },
      {
        key: 'learning',
        icon: <GraduationCap size={15} className="text-indigo-500" />,
        label: 'إضافة دورة أو كتاب',
        onClick: () => navigate('/worship/learning'),
      },
      { type: 'divider' },
      {
        key: 'azkar',
        icon: <Sun size={15} className="text-amber-400" />,
        label: 'أذكار الصباح والمساء',
        onClick: () => navigate('/worship/azkar'),
      },
      {
        key: 'progress',
        icon: <BarChart3 size={15} className="text-teal-500" />,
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
          color: active ? 'var(--w-text)' : 'var(--w-text-secondary)',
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
      className="min-w-0 overflow-clip rounded-none border-0 shadow-none md:rounded-[24px] md:border md:shadow-sm"
      style={{
        background: 'var(--w-bg)',
        borderColor: 'var(--w-border)',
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
                  className="worship-btn-primary grid size-9 shrink-0 place-items-center rounded-xl no-underline shadow-xs"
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
              className={`worship-btn-primary mb-4 flex h-10 items-center justify-center gap-2 rounded-xl font-bold shadow-xs cursor-pointer transition-all ${
                collapsed ? 'mx-auto w-10 px-0' : 'w-full px-3 text-sm'
              }`}
            >
              <Plus size={18} strokeWidth={2} />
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

          {/* Palette & Haptics Footer */}
          <div className="mt-auto pt-3 border-t space-y-1" style={{ borderColor: 'var(--w-border)' }}>
            <Tooltip
              title={hapticsEnabled ? 'الاهتزاز مُفعّل — اضغط للإيقاف' : 'الاهتزاز مُغلق — اضغط للتفعيل'}
              placement="left"
            >
              <button
                type="button"
                onClick={toggleHaptics}
                aria-label={hapticsEnabled ? 'إيقاف الاهتزاز' : 'تفعيل الاهتزاز'}
                className={`flex h-9 w-full items-center gap-2.5 rounded-xl px-2.5 text-xs font-bold cursor-pointer transition-colors ${
                  collapsed ? 'justify-center px-0' : ''
                }`}
                style={{ color: hapticsEnabled ? 'var(--w-emerald-ink)' : 'var(--w-text-muted)' }}
              >
                {hapticsEnabled ? (
                  <Vibrate size={16} style={{ color: 'var(--w-emerald)' }} className="shrink-0" />
                ) : (
                  <VibrateOff size={16} style={{ color: 'var(--w-text-muted)' }} className="shrink-0" />
                )}
                {!collapsed && (
                  <span className="truncate">
                    {hapticsEnabled ? 'الاهتزاز: مُفعّل' : 'الاهتزاز: مُغلق'}
                  </span>
                )}
              </button>
            </Tooltip>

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
          {/* Clean Single-Row Sticky Top Bar with subtle Islamic lattice watermark */}
          <header
            className="sticky top-0 z-20 relative overflow-hidden flex items-center justify-between gap-2 px-3.5 py-2.5 backdrop-blur-md sm:px-5 sm:py-3"
            style={{
              background: 'var(--w-panel)',
              borderBottom: '1px solid var(--w-border)',
            }}
          >
            <IslamicPatternBg patternId="worship-header-geo" className="opacity-[0.045]" />
            <div className="relative z-10 flex min-w-0 items-center gap-2.5">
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

            <div className="relative z-10 flex shrink-0 items-center gap-1.5 sm:gap-2">
              {/* Live Smart Alerts Preview Button (تجربة شكل التنبيهات الذكية) */}
              {(pathname === '/worship' ||
                pathname === '/worship/' ||
                pathname.startsWith('/worship/quran') ||
                pathname.startsWith('/worship/learning')) && (
                <Tooltip
                  title={
                    demoAlertsPreview
                      ? 'إغلاق معاينة التنبيهات'
                      : 'معاينة شكل التنبيهات الذكية عند التأخر عن الحلقة أو الورد أو الدورات'
                  }
                >
                  <button
                    type="button"
                    onClick={() => setDemoAlertsPreview((v) => !v)}
                    aria-label="تجربة التنبيهات الذكية"
                    className="h-9 px-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
                    style={{
                      background: demoAlertsPreview ? 'var(--w-gold)' : 'var(--w-gold-soft)',
                      border: `1px solid ${demoAlertsPreview ? 'var(--w-gold)' : 'var(--w-gold-border)'}`,
                      color: demoAlertsPreview ? '#ffffff' : 'var(--w-gold-ink)',
                    }}
                  >
                    <BellRing size={14} strokeWidth={1.85} />
                    <span className="hidden sm:inline">
                      {demoAlertsPreview ? 'إغلاق المعاينة' : 'تجربة التنبيهات'}
                    </span>
                  </button>
                </Tooltip>
              )}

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

              {/* Global Haptics / Vibration Quick Toggle */}
              <Tooltip title={hapticsEnabled ? 'الاهتزاز مُفعّل — اضغط للإيقاف' : 'الاهتزاز مُغلق — اضغط للتفعيل'}>
                <button
                  type="button"
                  onClick={toggleHaptics}
                  aria-label={hapticsEnabled ? 'إيقاف الاهتزاز' : 'تفعيل الاهتزاز'}
                  className="grid size-9 place-items-center rounded-xl cursor-pointer transition-colors"
                  style={{
                    background: hapticsEnabled ? 'var(--w-emerald-soft)' : 'var(--w-surface-inset)',
                    border: `1px solid ${hapticsEnabled ? 'var(--w-emerald-border)' : 'var(--w-border)'}`,
                    color: hapticsEnabled ? 'var(--w-emerald-ink)' : 'var(--w-text-muted)',
                  }}
                >
                  {hapticsEnabled ? <Vibrate size={16} /> : <VibrateOff size={16} />}
                </button>
              </Tooltip>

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
                ? 'flex-1 px-3 pt-2 pb-[70px] sm:px-5 sm:pt-3 md:pb-4 max-w-4xl w-full mx-auto overflow-hidden'
                : 'flex-1 px-3.5 pt-3.5 pb-24 sm:px-5 md:px-6 md:pt-4 md:pb-8 max-w-4xl w-full mx-auto'
            }
          >
            <Suspense fallback={<div className="p-8 text-center text-sm opacity-70">جارٍ تحميل مساحة العبادة…</div>}>
            <Routes>
              <Route
                index
                element={
                  <WorshipTodayRoute
                    demoPreview={demoAlertsPreview}
                    onExitDemoPreview={() => setDemoAlertsPreview(false)}
                  />
                }
              />
              <Route path="tasbeeh" element={<WorshipTasbeehRoute />} />
              <Route
                path="quran"
                element={
                  <WorshipQuranRoute
                    demoPreview={demoAlertsPreview}
                    onExitDemoPreview={() => setDemoAlertsPreview(false)}
                  />
                }
              />
              <Route
                path="learning"
                element={
                  <WorshipLearningRoute
                    demoPreview={demoAlertsPreview}
                    onExitDemoPreview={() => setDemoAlertsPreview(false)}
                  />
                }
              />
              <Route path="progress" element={<WorshipProgress />} />
              <Route path="azkar" element={<AzkarHubView />} />
              <Route path="prayers" element={<Navigate to="/worship" replace />} />
              <Route path="*" element={<Navigate to="/worship" replace />} />
            </Routes>
            </Suspense>
          </div>
        </div>
      </div>

      {/* ================= DEDICATED MOBILE BOTTOM NAVIGATION BAR (WITH CENTER +) ================= */}
      <nav
        aria-label="التنقل السريع للعبادة"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-center px-2 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
        style={{
          background: 'var(--w-panel)',
          borderTop: '1px solid var(--w-border)',
          boxShadow: '0 -4px 20px rgba(0,0,0,0.12)',
        }}
      >
        {PRIMARY_NAV.slice(0, 2).map((item) => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.to}
              to={item.to}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-bold no-underline"
              style={{ color: active ? 'var(--w-text)' : 'var(--w-text-muted)' }}
            >
              <span
                className="grid h-7 w-11 place-items-center rounded-full"
                style={{ background: active ? 'var(--w-emerald-soft)' : 'transparent' }}
              >
                {item.icon}
              </span>
              <span>{item.short}</span>
            </Link>
          );
        })}

        <div className="flex justify-center">
          <Dropdown menu={quickAddMenu} trigger={['click']} placement="top">
            <button
              type="button"
              aria-label="إضافة سريعة"
              className="worship-btn-primary grid size-12 -translate-y-2 place-items-center rounded-2xl shadow-md cursor-pointer transition-transform active:scale-95"
            >
              <Plus size={22} strokeWidth={2} />
            </button>
          </Dropdown>
        </div>

        {PRIMARY_NAV.slice(2, 4).map((item) => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.to}
              to={item.to}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-bold no-underline"
              style={{ color: active ? 'var(--w-text)' : 'var(--w-text-muted)' }}
            >
              <span
                className="grid h-7 w-11 place-items-center rounded-full"
                style={{ background: active ? 'var(--w-emerald-soft)' : 'transparent' }}
              >
                {item.icon}
              </span>
              <span>{item.short}</span>
            </Link>
          );
        })}
      </nav>

      {prayerDrawerOpen && (
        <Suspense fallback={null}>
          <PrayerTimesDrawer open={prayerDrawerOpen} onClose={() => setPrayerDrawerOpen(false)} />
        </Suspense>
      )}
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
