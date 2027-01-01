import React, { useMemo, useState } from 'react';
import { Button, Input, InputNumber, Select, Tooltip, message } from 'antd';
import {
  BookMarked,
  BookOpen,
  Calendar,
  Check,
  CheckCheck,
  Clock,
  Eye,
  EyeOff,
  Flame,
  GraduationCap,
  Heart,
  Moon,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
} from 'lucide-react';
import type { Options as ConfettiOptions } from 'canvas-confetti';
const fireConfetti = (opts?: ConfettiOptions) => { void import('canvas-confetti').then((m) => m.default(opts)).catch(() => {}); };
import type {
  AzkarLog,
  LearningItem,
  LearningLog,
  PrayerCode,
  PrayerDailyLog,
  QuranHifzTracker,
  QuranLog,
  WirdKind,
  WirdLog,
  WirdTarget,
  WirdTimeSlot,
  WorshipSeason,
  WorshipSettings,
} from '../types';
import {
  SUNNAH_12_SLOTS,
  calcSunnah12Progress,
  computeWorshipNowHero,
  getActiveWirdsForSeason,
  getCurrentWorshipTimeSlot,
  getSlotTemporalState,
  getTimeSlotDisplayPriority,
  getUnitLabelAr,
  getWirdTimeSlotMeta,
  type WorshipThreeRingsResult,
} from '../data/worshipCalc';
import { getSurahForPage } from '../data/surahMeta';
import { getCoursesShownInToday } from '../data/worshipRepository';
import {
  computeLearningWeeklyMilestones,
  computeNextHalaqahSession,
  computeWorshipSmartNudges,
  formatNewHifzLabel,
  loadAllLearningPacingPlans,
  loadHalaqahPlan,
  saveHalaqahPlan,
  type WorshipHalaqahPlan,
  type WorshipSmartNudge,
} from '../data/worshipCompanionStore';
import { calculatePrayerTimes } from '../prayers/prayerTimesEngine';
import {
  IslamicArchOrnament,
  IslamicPatternBg,
  TasbeehIcon,
} from './WorshipIcons';
import { WorshipBottomSheet } from './WorshipBottomSheet';
import { WorshipSmartNudgeBanner } from './WorshipSmartNudgeBanner';
import { WirdFocusStackCard } from './WirdFocusStackCard';

const KIND_STACK_TITLES: Record<WirdKind, string> = {
  tasbeeh: 'أوراد الذكر والتسبيح',
  azkar_pack: 'أذكار اليوم',
  charity: 'أعمال الخير والصدقة',
  fasting: 'صيام التطوع',
  good_deed: 'أعمال صالحة',
};

interface TodayWirdTimelineTabProps {
  todayStr: string;
  settings: WorshipSettings;
  activeSeason: WorshipSeason | null;
  rings: WorshipThreeRingsResult;
  streakDays: number;
  prayerLogs: PrayerDailyLog[];
  azkarLogs: AzkarLog[];
  wirdTargets: WirdTarget[];
  wirdLogs: WirdLog[];
  learningItems: LearningItem[];
  learningLogs: LearningLog[];
  hifzTrackers?: QuranHifzTracker[];
  quranLogs?: QuranLog[];
  onTogglePrayer: (code: PrayerCode) => Promise<void>;
  onToggleAllSunnah12: (markComplete: boolean) => Promise<void>;
  onOpenAzkarSession: (categoryKey: string) => void;
  onOpenTasbeehForWird: (wirdId: string) => void;
  onOpenTasbeehHub: () => void;
  onOpenQuran: () => void;
  onOpenLearning?: () => void;
  onRecordTilawah?: (pagesCount: number) => Promise<void>;
  onLogLearningProgress?: (learningItemId: string, unitsCompleted: number) => Promise<void>;
  onRateQuranReview?: (trackerId: string) => Promise<void>;
  demoPreview?: boolean;
  onExitDemoPreview?: () => void;
  onToggleWird: (target: WirdTarget, extra?: { charityAmount?: number | null; note?: string | null }) => Promise<void>;
  onToggleHideCharity: () => Promise<void>;
  onAddWird: (input: {
    title: string;
    kind: WirdKind;
    timeSlot: WirdTimeSlot;
    targetCount: number;
    minTarget: number;
    seasonId?: string | null;
  }) => Promise<void>;
  onDeleteWird: (id: string) => Promise<void>;
}

const SUNNAH_PILL_LABELS: Record<string, string> = {
  sunnah_fajr: 'الفجر 2',
  sunnah_dhuhr: 'قبل الظهر 4',
  sunnah_dhuhr_after: 'بعد الظهر 2',
  sunnah_maghrib: 'المغرب 2',
  sunnah_isha: 'العشاء 2',
};

function renderSlotIcon(slot: WirdTimeSlot) {
  switch (slot) {
    case 'fajr_morning':
      return <Sunrise size={14} strokeWidth={1.75} />;
    case 'daytime':
      return <Sun size={14} strokeWidth={1.75} />;
    case 'before_maghrib':
      return <Sunset size={14} strokeWidth={1.75} />;
    case 'evening_night':
      return <Moon size={14} strokeWidth={1.75} />;
    default:
      return <Clock size={14} strokeWidth={1.75} />;
  }
}

export const TodayWirdTimelineTab: React.FC<TodayWirdTimelineTabProps> = ({
  todayStr,
  settings,
  activeSeason,
  rings,
  streakDays,
  prayerLogs,
  azkarLogs,
  wirdTargets,
  wirdLogs,
  learningItems,
  hifzTrackers = [],
  quranLogs = [],
  onTogglePrayer,
  onToggleAllSunnah12,
  onOpenAzkarSession,
  onOpenTasbeehForWird,
  onOpenTasbeehHub,
  onOpenQuran,
  onOpenLearning,
  onRecordTilawah,
  onLogLearningProgress,
  onRateQuranReview,
  demoPreview = false,
  onExitDemoPreview,
  onToggleWird,
  onToggleHideCharity,
  onAddWird,
  onDeleteWird,
}) => {
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newKind, setNewKind] = useState<WirdKind>('tasbeeh');
  const [newSlot, setNewSlot] = useState<WirdTimeSlot>('fajr_morning');
  const [newTarget, setNewTarget] = useState(100);
  const [newSeasonalOnly, setNewSeasonalOnly] = useState(false);

  const [charitySheetWird, setCharitySheetWird] = useState<WirdTarget | null>(null);
  const [charityAmountInput, setCharityAmountInput] = useState<number | null>(null);
  const [charityNoteInput, setCharityNoteInput] = useState('');
  const [halaqahPlan, setHalaqahPlan] = useState<WorshipHalaqahPlan>(() => loadHalaqahPlan());

  const pacingPlans = useMemo(() => loadAllLearningPacingPlans(), [learningItems, todayStr]);
  const halaqahSession = useMemo(
    () => computeNextHalaqahSession(halaqahPlan.sessionDays, todayStr),
    [halaqahPlan.sessionDays, todayStr]
  );

  const todayManagedCourses = useMemo(() => {
    const pinnedIds = new Set(getCoursesShownInToday());
    const activeList = learningItems.filter(
      (item) => item.status === 'active' && item.completedUnits < item.totalUnits
    );
    const pinned = activeList.filter((item) => pinnedIds.has(item.id));
    return pinned.length > 0 ? pinned : activeList.slice(0, 2);
  }, [learningItems]);

  const smartNudges = useMemo(
    () =>
      computeWorshipSmartNudges({
        todayStr,
        settings,
        halaqahPlan,
        hifzTrackers,
        quranLogs,
        learningItems,
        pacingPlans,
        demoPreview,
      }),
    [todayStr, settings, halaqahPlan, hifzTrackers, quranLogs, learningItems, pacingPlans, demoPreview]
  );

  const handleQuickHalaqahRep = () => {
    if (!halaqahPlan.newHifz) {
      onOpenQuran();
      return;
    }
    const nextReps = halaqahPlan.newHifz.completedReps + 1;
    const isReady = nextReps >= halaqahPlan.newHifz.targetReps;
    const saved = saveHalaqahPlan({
      ...halaqahPlan,
      newHifz: {
        ...halaqahPlan.newHifz,
        completedReps: nextReps,
        lastRepDate: todayStr,
        isReady,
      },
    });
    setHalaqahPlan(saved);
    message.success(
      isReady
        ? 'ما شاء الله! اكتمل تثبيت الحفظ الجديد للحلقة'
        : `تم تسجيل تسميع الحفظ الجديد (${nextReps}/${halaqahPlan.newHifz.targetReps})`
    );
  };

  const handleExecuteTodayNudge = (nudge: WorshipSmartNudge) => {
    if (nudge.category === 'halaqah') {
      if (halaqahPlan.newHifz && !halaqahPlan.newHifz.isReady) {
        handleQuickHalaqahRep();
      } else {
        onOpenQuran();
      }
      return;
    }
    if (nudge.category === 'quran_tilawah') {
      if (onRecordTilawah) {
        void onRecordTilawah(1);
        message.success('تقبّل الله! تم تسجيل تلاوة صفحة وتحريك الفاصل');
      } else {
        onOpenQuran();
      }
      return;
    }
    if (nudge.category === 'stale_surah') {
      if (nudge.trackerId && onRateQuranReview) {
        void onRateQuranReview(nudge.trackerId);
        message.success('تم تسجيل مراجعة السورة وتحديث موعدها');
      } else {
        onOpenQuran();
      }
      return;
    }
    if (nudge.category === 'learning') {
      const target =
        learningItems.find((i) => i.id === nudge.learningItemId) ?? todayManagedCourses[0];
      if (target && onLogLearningProgress) {
        const step = target.itemType === 'book' || target.unitLabel === 'page' ? 10 : 1;
        void onLogLearningProgress(target.id, step);
        message.success(`تقبّل الله! تم تسجيل +${step} ${getUnitLabelAr(target.unitLabel)}`);
      } else {
        onOpenLearning?.();
      }
    }
  };

  const sunnah12 = useMemo(
    () => calcSunnah12Progress(prayerLogs, todayStr),
    [prayerLogs, todayStr]
  );

  const visibleWirds = useMemo(
    () => getActiveWirdsForSeason(wirdTargets, activeSeason),
    [wirdTargets, activeSeason]
  );

  const prayerTimes = useMemo(
    () =>
      calculatePrayerTimes(
        {
          latitude: settings.prayerLatitude,
          longitude: settings.prayerLongitude,
        },
        new Date(),
        settings.calculationMethod
      ),
    [settings.prayerLatitude, settings.prayerLongitude, settings.calculationMethod, todayStr]
  );

  const currentSlot = useMemo(
    () => getCurrentWorshipTimeSlot(prayerTimes, new Date()),
    [prayerTimes]
  );

  const progressByWirdId = useMemo(() => {
    const map = new Map<
      string,
      { completed: number; done: boolean; minDone: boolean; charityTotal: number }
    >();
    for (const target of visibleWirds) {
      const todayWirdLogs = wirdLogs.filter((l) => l.logDate === todayStr && l.wirdId === target.id);
      const totalCount = todayWirdLogs.reduce((sum, l) => sum + l.completedCount, 0);
      const charityTotal = todayWirdLogs.reduce((sum, l) => sum + (l.charityAmount ?? 0), 0);

      if (target.kind === 'azkar_pack') {
        const azkarDone = azkarLogs.some(
          (a) => a.date === todayStr && a.categoryKey === target.codeOrKey && a.isFullyCompleted
        );
        map.set(target.id, {
          completed: azkarDone || totalCount >= 1 ? 1 : 0,
          done: azkarDone || totalCount >= 1,
          minDone: false,
          charityTotal: 0,
        });
      } else {
        map.set(target.id, {
          completed: totalCount,
          done: totalCount >= target.targetCount,
          minDone: totalCount >= target.minTarget && totalCount < target.targetCount,
          charityTotal,
        });
      }
    }
    return map;
  }, [visibleWirds, wirdLogs, azkarLogs, todayStr]);

  const getWirdTodayProgress = (target: WirdTarget) =>
    progressByWirdId.get(target.id) ?? { completed: 0, done: false, minDone: false, charityTotal: 0 };

  const nowHero = useMemo(
    () =>
      computeWorshipNowHero({
        currentSlot,
        visibleWirds,
        isWirdDone: (w) => getWirdTodayProgress(w).done,
        azkarLogs,
        todayStr,
        completedPrayerCodes: sunnah12.completedCodes,
        quranPagesToday: rings.quranPagesToday,
        quranTargetToday: rings.quranTargetToday,
      }),
    [
      currentSlot,
      visibleWirds,
      progressByWirdId,
      azkarLogs,
      todayStr,
      sunnah12.completedCodes,
      rings.quranPagesToday,
      rings.quranTargetToday,
    ]
  );

  // Split into:
  // 1) Unified Smart Focus Stack for tasbeeh/dhikr when total tasbeeh >= 3 (sorted by current time window)
  // 2) Remaining time-sorted PENDING groups (any kind >= 3 within a slot also stacks cleanly)
  // 3) COMPLETED items at bottom
  const {
    pendingSlotGroups,
    completedWirds,
    pendingTasbeehStack,
    doneTasbeehCount,
    totalTasbeehCount,
    useUnifiedTasbeehStack,
  } = useMemo(() => {
    const groups = new Map<WirdTimeSlot, WirdTarget[]>();
    const doneList: WirdTarget[] = [];
    const allTasbeeh: WirdTarget[] = [];
    const pendingTasbeeh: WirdTarget[] = [];

    for (const w of visibleWirds) {
      if (w.kind === 'tasbeeh') {
        allTasbeeh.push(w);
      }
      const prog = progressByWirdId.get(w.id);
      if (prog?.done) {
        doneList.push(w);
        continue;
      }
      if (w.kind === 'tasbeeh') {
        pendingTasbeeh.push(w);
      } else {
        const list = groups.get(w.timeSlot) ?? [];
        list.push(w);
        groups.set(w.timeSlot, list);
      }
    }

    const unifiedTasbeeh = allTasbeeh.length >= 3 && pendingTasbeeh.length >= 1;

    if (unifiedTasbeeh) {
      pendingTasbeeh.sort(
        (a, b) =>
          getTimeSlotDisplayPriority(a.timeSlot, currentSlot) -
          getTimeSlotDisplayPriority(b.timeSlot, currentSlot)
      );
    } else {
      for (const w of pendingTasbeeh) {
        const list = groups.get(w.timeSlot) ?? [];
        list.push(w);
        groups.set(w.timeSlot, list);
      }
    }

    const sortedGroups = Array.from(groups.entries()).sort(
      ([slotA], [slotB]) =>
        getTimeSlotDisplayPriority(slotA, currentSlot) -
        getTimeSlotDisplayPriority(slotB, currentSlot)
    );

    return {
      pendingSlotGroups: sortedGroups,
      completedWirds: doneList,
      pendingTasbeehStack: pendingTasbeeh,
      doneTasbeehCount: allTasbeeh.length - pendingTasbeeh.length,
      totalTasbeehCount: allTasbeeh.length,
      useUnifiedTasbeehStack: unifiedTasbeeh,
    };
  }, [visibleWirds, progressByWirdId, currentSlot]);

  const quickAzkarCategory =
    currentSlot === 'fajr_morning'
      ? 'morning'
      : currentSlot === 'evening_night'
        ? 'sleeping'
        : 'evening';

  const quickAzkarLabel =
    quickAzkarCategory === 'morning'
      ? 'أذكار الصباح'
      : quickAzkarCategory === 'sleeping'
        ? 'أذكار النوم'
        : 'أذكار المساء';

  const handleHeroAction = () => {
    const act = nowHero.action;
    switch (act.type) {
      case 'azkar':
        onOpenAzkarSession(act.categoryKey);
        break;
      case 'tasbeeh':
        onOpenTasbeehForWird(act.wirdId);
        break;
      case 'tasbeeh_hub':
        onOpenTasbeehHub();
        break;
      case 'quran':
        onOpenQuran();
        break;
      case 'prayer':
        void onTogglePrayer(act.code);
        break;
      case 'wird':
        if (act.wird.kind === 'charity') {
          setCharitySheetWird(act.wird);
        } else {
          void onToggleWird(act.wird);
        }
        break;
    }
  };

  const handleToggleSunnah = async (code: PrayerCode, rakaat: number) => {
    const wasComplete = sunnah12.isComplete;
    const wasDone = sunnah12.completedCodes.has(code);
    await onTogglePrayer(code);
    if (!wasDone && !wasComplete && sunnah12.completedRakaat + rakaat >= 12) {
      try {
        fireConfetti({ particleCount: 50, spread: 55, origin: { y: 0.65 } });
      } catch {
        // ignore
      }
      message.success('أتممت الـ 12 ركعة السنة اليوم — بُني لك بيت في الجنة بإذن الله');
    }
  };

  const handleToggleAllSunnah = async () => {
    const markComplete = !sunnah12.isComplete;
    await onToggleAllSunnah12(markComplete);
    if (markComplete) {
      try {
        fireConfetti({ particleCount: 55, spread: 60, origin: { y: 0.65 } });
      } catch {
        // ignore
      }
      message.success('أتممت السنن الرواتب الـ 12 ركعة — تقبّل الله منك');
    }
  };

  const handleCreateWird = async () => {
    if (!newTitle.trim()) return;
    const count = newKind === 'tasbeeh' ? Math.max(1, newTarget) : 1;
    await onAddWird({
      title: newTitle.trim(),
      kind: newKind,
      timeSlot: newSlot,
      targetCount: count,
      minTarget: newKind === 'tasbeeh' ? Math.min(count, 33) : 1,
      seasonId: newSeasonalOnly && activeSeason ? activeSeason.id : null,
    });
    setNewTitle('');
    setAddSheetOpen(false);
    message.success('تمت إضافة الورد بنجاح');
  };

  const handleConfirmCharity = async () => {
    if (!charitySheetWird) return;
    await onToggleWird(charitySheetWird, {
      charityAmount: charityAmountInput && charityAmountInput > 0 ? charityAmountInput : null,
      note: charityNoteInput.trim() || null,
    });
    setCharitySheetWird(null);
    setCharityAmountInput(null);
    setCharityNoteInput('');
    message.success('تقبّل الله منك صدقتك وعملك الصالح');
  };

  const outerC = 2 * Math.PI * 26;
  const midC = 2 * Math.PI * 19;
  const innerC = 2 * Math.PI * 12;
  const sunnahAndWirdPct = Math.min(
    100,
    Math.round(
      (sunnah12.completedRakaat / 12) * 50 +
        (rings.wirdsTotal > 0 ? (rings.wirdsDone / rings.wirdsTotal) * 50 : 50)
    )
  );
  const overallPct = Math.round((sunnahAndWirdPct + rings.quranPct + rings.learningAndCharityPct) / 3);

  const renderWirdRow = (
    w: WirdTarget,
    options: { isCurrentWindow: boolean; isPastWindow: boolean; isCompletedSection: boolean }
  ) => {
    const prog = getWirdTodayProgress(w);
    const isCustom = !w.id.startsWith('wird_morning') && !w.id.startsWith('wird_evening');

    return (
      <div
        key={w.id}
        className={`rounded-2xl p-3 sm:p-3.5 flex items-center justify-between gap-3 transition-all ${
          options.isCompletedSection
            ? 'opacity-75'
            : options.isPastWindow
              ? 'opacity-80'
              : ''
        }`}
        style={{
          background: options.isCurrentWindow
            ? 'var(--w-surface-elevated)'
            : 'var(--w-surface-inset)',
          border: `1px solid ${
            prog.done
              ? 'var(--w-gold-border)'
              : options.isCurrentWindow
                ? 'var(--w-emerald-border)'
                : prog.minDone
                  ? 'var(--w-gold-border)'
                  : 'var(--w-border)'
          }`,
        }}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <Tooltip title={prog.done ? 'إلغاء التعليم' : 'تحديد كمُنجز'}>
            <button
              type="button"
              onClick={() => {
                if (w.kind === 'charity' && !prog.done) {
                  setCharitySheetWird(w);
                } else {
                  void onToggleWird(w);
                }
              }}
              className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-90"
              style={{
                background: prog.done
                  ? 'var(--w-gold)'
                  : prog.minDone
                    ? 'var(--w-gold-soft)'
                    : 'transparent',
                border: `1.75px solid ${
                  prog.done
                    ? 'var(--w-gold)'
                    : prog.minDone
                      ? 'var(--w-gold-border)'
                      : options.isCurrentWindow
                        ? 'var(--w-emerald)'
                        : 'var(--w-border-strong)'
                }`,
                color: prog.done ? '#ffffff' : 'var(--w-gold)',
              }}
              aria-label={`تعليم ${w.title}`}
            >
              {(prog.done || prog.minDone) && <Check size={14} strokeWidth={2.25} />}
            </button>
          </Tooltip>

          <div
            className="min-w-0 flex-1 cursor-pointer"
            onClick={() => {
              if (w.kind === 'azkar_pack') {
                onOpenAzkarSession(w.codeOrKey);
              } else if (w.kind === 'tasbeeh') {
                onOpenTasbeehForWird(w.id);
              } else if (w.kind === 'charity' && !prog.done) {
                setCharitySheetWird(w);
              } else {
                void onToggleWird(w);
              }
            }}
          >
            <div
              className={`text-xs sm:text-sm font-bold truncate ${prog.done ? 'line-through opacity-75' : ''}`}
              style={{ color: 'var(--w-text)' }}
            >
              {w.title}
            </div>
            <div
              className="text-[11px] flex items-center gap-2 flex-wrap mt-0.5"
              style={{ color: 'var(--w-text-muted)' }}
            >
              {w.kind === 'tasbeeh' && (
                <span className="font-mono">
                  {prog.completed}/{w.targetCount}
                  {prog.minDone ? ' · الحد الأدنى' : ''}
                </span>
              )}
              {w.kind === 'azkar_pack' && <span>جلسة قراءة بوضع التركيز</span>}
              {w.kind === 'charity' && <span>صدقة أو عمل خير</span>}
              {w.kind === 'fasting' && <span>صيام تطوع</span>}
              {w.kind === 'good_deed' && <span>عمل صالح</span>}
              {w.seasonId && (
                <span
                  className="px-1.5 py-0.5 rounded-md text-[10px] font-bold"
                  style={{
                    background: 'var(--w-gold-soft)',
                    color: 'var(--w-gold-ink)',
                  }}
                >
                  موسمي
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {w.kind === 'charity' && prog.charityTotal > 0 && (
            <span
              className="px-2 py-0.5 rounded-lg font-mono text-[11px] font-bold"
              style={{
                background: 'var(--w-surface-inset)',
                border: '1px solid var(--w-border)',
                color: 'var(--w-text-secondary)',
              }}
            >
              {settings.hideCharityAmounts ? '••• مخفي' : `${prog.charityTotal} ج.م`}
            </span>
          )}

          {prog.done ? (
            <span
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold"
              style={{
                background: 'var(--w-gold-soft)',
                border: '1px solid var(--w-gold-border)',
                color: 'var(--w-gold-ink)',
              }}
            >
              <Check size={12} strokeWidth={2.25} />
              <span>مُنجز</span>
            </span>
          ) : w.kind === 'azkar_pack' ? (
            <button
              type="button"
              onClick={() => onOpenAzkarSession(w.codeOrKey)}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 ${
                options.isCurrentWindow ? 'worship-btn-primary' : ''
              }`}
              style={
                options.isCurrentWindow
                  ? undefined
                  : {
                      background: 'var(--w-emerald-soft)',
                      color: 'var(--w-emerald-ink)',
                      border: '1px solid var(--w-emerald-border)',
                    }
              }
            >
              <Play size={12} strokeWidth={1.75} />
              <span>ابدأ</span>
            </button>
          ) : w.kind === 'tasbeeh' ? (
            <button
              type="button"
              onClick={() => onOpenTasbeehForWird(w.id)}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 ${
                options.isCurrentWindow ? 'worship-btn-primary' : ''
              }`}
              style={
                options.isCurrentWindow
                  ? undefined
                  : {
                      background: 'var(--w-emerald-soft)',
                      color: 'var(--w-emerald-ink)',
                      border: '1px solid var(--w-emerald-border)',
                    }
              }
            >
              <TasbeehIcon size={13} />
              <span>سبّح</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (w.kind === 'charity') {
                  setCharitySheetWird(w);
                } else {
                  void onToggleWird(w);
                }
              }}
              className="inline-flex items-center gap-1 h-8 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95"
              style={{
                background: 'var(--w-emerald-soft)',
                color: 'var(--w-emerald-ink)',
                border: '1px solid var(--w-emerald-border)',
              }}
            >
              <Check size={13} strokeWidth={1.75} />
              <span>تم</span>
            </button>
          )}

          {isCustom && (
            <button
              type="button"
              onClick={() => void onDeleteWird(w.id)}
              aria-label={`حذف ${w.title}`}
              className="grid size-8 place-items-center rounded-xl transition-colors cursor-pointer opacity-60 hover:opacity-100"
              style={{ color: 'var(--w-text-muted)' }}
            >
              <Trash2 size={14} strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* 0. UNIFIED SMART NUDGES & LIVE DEMO PREVIEW */}
      <WorshipSmartNudgeBanner
        nudges={smartNudges}
        isDemoMode={demoPreview}
        onExitDemoMode={onExitDemoPreview}
        onExecuteNudge={handleExecuteTodayNudge}
      />

      {/* 1. COMPACT DAILY RINGS & PROTECTED STREAK SUMMARY (AT TOP) */}
      <section
        aria-label="ملخص إنجاز اليوم والاستمرارية"
        className="worship-card rounded-3xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3.5">
          <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
            <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
              <circle cx="32" cy="32" r="26" fill="none" stroke="var(--w-ring-track)" strokeWidth="4.5" />
              <circle
                cx="32"
                cy="32"
                r="26"
                fill="none"
                stroke="var(--w-emerald)"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={outerC}
                strokeDashoffset={outerC * (1 - sunnahAndWirdPct / 100)}
                className="transition-all duration-500"
              />
              <circle cx="32" cy="32" r="19" fill="none" stroke="var(--w-ring-track)" strokeWidth="4.5" />
              <circle
                cx="32"
                cy="32"
                r="19"
                fill="none"
                stroke="var(--w-gold)"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={midC}
                strokeDashoffset={midC * (1 - rings.quranPct / 100)}
                className="transition-all duration-500"
              />
              <circle cx="32" cy="32" r="12" fill="none" stroke="var(--w-ring-track)" strokeWidth="4.5" />
              <circle
                cx="32"
                cy="32"
                r="12"
                fill="none"
                stroke="var(--w-indigo)"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={innerC}
                strokeDashoffset={innerC * (1 - rings.learningAndCharityPct / 100)}
                className="transition-all duration-500"
              />
            </svg>
            <span className="absolute text-[11px] font-black font-mono" style={{ color: 'var(--w-text)' }}>
              {overallPct}%
            </span>
          </div>

          <div className="space-y-0.5 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--w-emerald)' }} />
              <span style={{ color: 'var(--w-text-secondary)' }}>
                السنن والأوراد:{' '}
                <strong style={{ color: 'var(--w-text)' }}>
                  {sunnah12.completedRakaat}/12 · {rings.wirdsDone}/{rings.wirdsTotal}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--w-gold)' }} />
              <span style={{ color: 'var(--w-text-secondary)' }}>
                القرآن:{' '}
                <strong style={{ color: 'var(--w-text)' }}>
                  {rings.quranPagesToday}/{rings.quranTargetToday} صفحة
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--w-indigo)' }} />
              <span style={{ color: 'var(--w-text-secondary)' }}>
                العلم والخير:{' '}
                <strong style={{ color: 'var(--w-text)' }}>
                  {rings.learningLoggedToday ? 'علم تم' : 'علم'} · {rings.charityDoneToday ? 'صدقة تمت' : 'صدقة'}
                </strong>
              </span>
            </div>
          </div>
        </div>

        <div className="worship-inset rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shrink-0">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'var(--w-gold-soft)', color: 'var(--w-gold)' }}
          >
            <Flame size={17} strokeWidth={1.75} />
          </div>
          <div className="text-xs">
            <div className="font-black text-sm leading-tight" style={{ color: 'var(--w-text)' }}>
              {streakDays} {streakDays === 1 ? 'يوم' : 'أيام'} استمرارية
            </div>
            <div className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
              <ShieldCheck size={12} strokeWidth={1.75} style={{ color: 'var(--w-emerald)' }} />
              <span>محمية بالحد الأدنى</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ACTION-FIRST "NOW HERO" CARD + SINGLE-ROW QUICK LAUNCH BAR */}
      <section
        aria-label="العبادة الأهم في الوقت الحالي"
        className="worship-hero-card relative overflow-hidden rounded-3xl p-4 sm:p-5 space-y-3.5"
      >
        {/* Subtle Islamic geometric lattice + pointed arch watermark (stroke=currentColor, ~6% opacity) */}
        <IslamicPatternBg patternId="worship-hero-geo" className="opacity-[0.06]" />
        <IslamicArchOrnament className="w-28 h-32 absolute -bottom-4 -left-3 pointer-events-none opacity-[0.14]" />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-md mt-0.5"
              style={{
                background:
                  currentSlot === 'fajr_morning'
                    ? 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 52%, #f97316 100%)'
                    : currentSlot === 'daytime'
                      ? 'linear-gradient(135deg, #eab308 0%, #f59e0b 100%)'
                      : currentSlot === 'before_maghrib'
                        ? 'linear-gradient(135deg, #f97316 0%, #db2777 52%, #6366f1 100%)'
                        : 'linear-gradient(135deg, #312e81 0%, #4f46e5 55%, #7c3aed 100%)',
                color: '#ffffff',
                boxShadow: '0 6px 16px rgba(0, 0, 0, 0.25)',
              }}
            >
              {currentSlot === 'fajr_morning' ? (
                <Sunrise size={22} strokeWidth={1.9} />
              ) : currentSlot === 'daytime' ? (
                <Sun size={22} strokeWidth={1.9} />
              ) : currentSlot === 'before_maghrib' ? (
                <Sunset size={22} strokeWidth={1.9} />
              ) : (
                <Moon size={22} strokeWidth={1.9} />
              )}
            </div>

            <div className="space-y-1.5 min-w-0">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold"
                style={{
                  background: nowHero.isAllWindowDone ? 'var(--w-gold)' : 'var(--w-hero-pill-bg)',
                  border: `1px solid ${nowHero.isAllWindowDone ? 'var(--w-gold)' : 'var(--w-hero-pill-border)'}`,
                  color: nowHero.isAllWindowDone ? 'var(--w-on-accent)' : 'var(--w-hero-text)',
                }}
              >
                {nowHero.isAllWindowDone ? (
                  <Check size={12} strokeWidth={2.25} />
                ) : (
                  renderSlotIcon(currentSlot)
                )}
                <span>{nowHero.badge}</span>
              </span>

              <h2
                className="text-lg sm:text-xl font-black m-0 leading-snug"
                style={{ color: 'var(--w-hero-text)' }}
              >
                {nowHero.title}
              </h2>
              <p
                className="text-xs sm:text-[13px] m-0 leading-relaxed"
                style={{ color: 'var(--w-hero-muted)' }}
              >
                {nowHero.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleHeroAction}
            className="worship-hero-cta inline-flex items-center justify-center gap-2 h-11 px-5 rounded-2xl text-sm font-black cursor-pointer transition-all active:scale-[0.98] shrink-0"
          >
            <Play size={15} strokeWidth={2} />
            <span>{nowHero.ctaLabel}</span>
          </button>
        </div>

        {/* 1-Tap Quick Shortcuts Row — STRICTLY 1 SINGLE ROW */}
        <div
          className="relative z-10 pt-3 border-t flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          style={{ borderColor: 'var(--w-hero-pill-border)' }}
        >
          <button
            type="button"
            onClick={() => onOpenAzkarSession(quickAzkarCategory)}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl text-[11px] font-bold cursor-pointer transition-colors shrink-0 whitespace-nowrap"
            style={{
              background: 'var(--w-hero-pill-bg)',
              border: '1px solid var(--w-hero-pill-border)',
              color: 'var(--w-hero-text)',
            }}
          >
            <Sparkles size={12} strokeWidth={1.75} style={{ color: 'var(--w-gold)' }} />
            <span>{quickAzkarLabel}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenAzkarSession('after_prayer')}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl text-[11px] font-bold cursor-pointer transition-colors shrink-0 whitespace-nowrap"
            style={{
              background: 'var(--w-hero-pill-bg)',
              border: '1px solid var(--w-hero-pill-border)',
              color: 'var(--w-hero-text)',
            }}
          >
            <Clock size={12} strokeWidth={1.75} style={{ color: 'var(--w-gold)' }} />
            <span>أذكار الصلاة</span>
          </button>

          <button
            type="button"
            onClick={onOpenTasbeehHub}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl text-[11px] font-bold cursor-pointer transition-colors shrink-0 whitespace-nowrap"
            style={{
              background: 'var(--w-hero-pill-bg)',
              border: '1px solid var(--w-hero-pill-border)',
              color: 'var(--w-hero-text)',
            }}
          >
            <TasbeehIcon size={12} />
            <span>السبحة</span>
          </button>

          <button
            type="button"
            onClick={onOpenQuran}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl text-[11px] font-bold cursor-pointer transition-colors shrink-0 whitespace-nowrap"
            style={{
              background: 'var(--w-hero-pill-bg)',
              border: '1px solid var(--w-hero-pill-border)',
              color: 'var(--w-hero-text)',
            }}
          >
            <BookOpen size={12} strokeWidth={1.75} style={{ color: 'var(--w-gold)' }} />
            <span>
              القرآن ({rings.quranPagesToday}/{rings.quranTargetToday})
            </span>
          </button>
        </div>
      </section>

      {/* 2. COMPACT SINGLE-ROW SUNNAH 12 (NO EXPAND/COLLAPSE, WITH ✓ الكل) */}
      <section
        aria-label="السنن الرواتب الاثنتا عشرة ركعة"
        className="worship-card rounded-3xl p-3.5 sm:p-4 space-y-2.5"
        style={{
          borderColor: sunnah12.isComplete ? 'var(--w-gold-border)' : 'var(--w-border)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-xs sm:text-sm font-black m-0 truncate" style={{ color: 'var(--w-text)' }}>
              السنن الرواتب
            </h2>
            <span
              className="px-2 py-0.5 rounded-lg font-mono text-[11px] font-bold shrink-0"
              style={{
                background: sunnah12.isComplete ? 'var(--w-gold-soft)' : 'var(--w-surface-inset)',
                border: `1px solid ${sunnah12.isComplete ? 'var(--w-gold-border)' : 'var(--w-border)'}`,
                color: sunnah12.isComplete ? 'var(--w-gold-ink)' : 'var(--w-text-secondary)',
              }}
            >
              {sunnah12.completedRakaat}/12 ركعة
            </span>
          </div>

          <button
            type="button"
            onClick={() => void handleToggleAllSunnah()}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-xl text-[11px] font-bold cursor-pointer transition-all active:scale-95 shrink-0"
            style={{
              background: sunnah12.isComplete ? 'var(--w-gold-soft)' : 'var(--w-emerald-soft)',
              border: `1px solid ${sunnah12.isComplete ? 'var(--w-gold-border)' : 'var(--w-emerald-border)'}`,
              color: sunnah12.isComplete ? 'var(--w-gold-ink)' : 'var(--w-emerald-ink)',
            }}
          >
            <CheckCheck size={13} strokeWidth={1.75} />
            <span>{sunnah12.isComplete ? 'مكتمل' : 'الكل'}</span>
          </button>
        </div>

        {/* 5 Compact Horizontal Pills — Always Visible */}
        <div className="grid grid-cols-5 gap-1.5">
          {SUNNAH_12_SLOTS.map((slot) => {
            const done = sunnah12.completedCodes.has(slot.code);
            const label = SUNNAH_PILL_LABELS[slot.code] ?? `${slot.label} ${slot.rakaat}`;
            return (
              <button
                key={slot.code}
                type="button"
                onClick={() => void handleToggleSunnah(slot.code, slot.rakaat)}
                className="h-9 rounded-xl px-1 flex items-center justify-center gap-1 text-[10px] sm:text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap"
                style={{
                  background: done ? 'var(--w-emerald-soft)' : 'var(--w-surface-inset)',
                  border: `1px solid ${done ? 'var(--w-emerald-border)' : 'var(--w-border)'}`,
                  color: done ? 'var(--w-emerald-ink)' : 'var(--w-text-secondary)',
                }}
              >
                {done && <Check size={11} strokeWidth={2.5} className="shrink-0" />}
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2.5. QURAN HALAQAH & LEARNING HUB IN TODAY («قرآني وعلمي اليوم») */}
      <section
        aria-label="متابعة القرآن والحلقة ودروس العلم اليوم"
        className="worship-card rounded-3xl p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black m-0" style={{ color: 'var(--w-text)' }}>
              قرآني وعلمي اليوم
            </h2>
            <p className="text-[11px] m-0" style={{ color: 'var(--w-text-muted)' }}>
              إدارة واجب حلقة الشيخ، ورد التلاوة، ومحطة الأسبوع في الدورات والكتب
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenQuran}
              className="h-7 px-2.5 rounded-xl text-[11px] font-bold cursor-pointer"
              style={{
                background: 'var(--w-surface-inset)',
                border: '1px solid var(--w-border)',
                color: 'var(--w-text-secondary)',
              }}
            >
              القرآن
            </button>
            {onOpenLearning && (
              <button
                type="button"
                onClick={onOpenLearning}
                className="h-7 px-2.5 rounded-xl text-[11px] font-bold cursor-pointer"
                style={{
                  background: 'var(--w-surface-inset)',
                  border: '1px solid var(--w-border)',
                  color: 'var(--w-text-secondary)',
                }}
              >
                العلم
              </button>
            )}
          </div>
        </div>

        <div className="space-y-2">
          {/* Row A: Sheikh Halaqah Weekly Task */}
          <div
            className="rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5"
            style={{
              background: halaqahPlan.newHifz?.isReady
                ? 'var(--w-gold-soft)'
                : 'var(--w-surface-inset)',
              border: `1px solid ${
                halaqahPlan.newHifz?.isReady
                  ? 'var(--w-gold-border)'
                  : halaqahSession.isUrgent
                    ? 'var(--w-gold-border)'
                    : 'var(--w-border)'
              }`,
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer" onClick={onOpenQuran}>
              <div
                className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center"
                style={{
                  background: halaqahSession.isUrgent ? 'var(--w-gold-soft)' : 'var(--w-emerald-soft)',
                  color: halaqahSession.isUrgent ? 'var(--w-gold-ink)' : 'var(--w-emerald)',
                }}
              >
                <Calendar size={16} strokeWidth={1.75} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-black truncate" style={{ color: 'var(--w-text)' }}>
                    {halaqahPlan.newHifz
                      ? `الحفظ الجديد: ${formatNewHifzLabel(halaqahPlan.newHifz)}`
                      : halaqahPlan.revision
                        ? `مراجعة الحلقة: ${halaqahPlan.revision.label}`
                        : 'حلقة القرآن الأسبوعية'}
                  </span>
                </div>
                <div className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                  {halaqahPlan.newHifz
                    ? `${halaqahSession.countdownLabel} · تثبيت ${halaqahPlan.newHifz.completedReps}/${halaqahPlan.newHifz.targetReps}`
                    : `${halaqahSession.countdownLabel} — اضغط لتسجيل واجب الشيخ`}
                </div>
              </div>
            </div>

            {halaqahPlan.newHifz ? (
              halaqahPlan.newHifz.isReady ? (
                <span
                  className="px-2.5 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1"
                  style={{
                    background: 'var(--w-gold)',
                    color: '#ffffff',
                  }}
                >
                  <Check size={12} strokeWidth={2.25} />
                  <span>جاهز للحلقة</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleQuickHalaqahRep}
                  className="worship-btn-primary h-8 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 shrink-0"
                >
                  <Plus size={13} strokeWidth={2} />
                  <span>سمّعته</span>
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={onOpenQuran}
                className="h-8 px-3 rounded-xl text-xs font-bold cursor-pointer shrink-0"
                style={{
                  background: 'var(--w-emerald-soft)',
                  border: '1px solid var(--w-emerald-border)',
                  color: 'var(--w-emerald-ink)',
                }}
              >
                ضبط الواجب
              </button>
            )}
          </div>

          {/* Row B: Daily Tilawah Bookmark */}
          <div
            className="rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5"
            style={{
              background:
                rings.quranPagesToday >= rings.quranTargetToday
                  ? 'var(--w-gold-soft)'
                  : 'var(--w-surface-inset)',
              border: `1px solid ${
                rings.quranPagesToday >= rings.quranTargetToday
                  ? 'var(--w-gold-border)'
                  : 'var(--w-border)'
              }`,
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer" onClick={onOpenQuran}>
              <div
                className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center"
                style={{ background: 'var(--w-emerald-soft)', color: 'var(--w-emerald)' }}
              >
                <BookMarked size={16} strokeWidth={1.75} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black truncate" style={{ color: 'var(--w-text)' }}>
                  ورد التلاوة · صفحة {settings.quranCurrentPage || 1} (سورة{' '}
                  {getSurahForPage(settings.quranCurrentPage || 1).name})
                </div>
                <div className="text-[11px] font-mono" style={{ color: 'var(--w-text-muted)' }}>
                  اليوم: {rings.quranPagesToday} / {rings.quranTargetToday} صفحات
                </div>
              </div>
            </div>

            {onRecordTilawah ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void onRecordTilawah(1);
                    message.success('تقبّل الله! +1 صفحة تلاوة');
                  }}
                  className="h-8 px-2.5 rounded-xl text-xs font-bold cursor-pointer"
                  style={{
                    background: 'var(--w-surface)',
                    border: '1px solid var(--w-border)',
                    color: 'var(--w-emerald-ink)',
                  }}
                >
                  +1 ص
                </button>
                {rings.quranPagesToday < rings.quranTargetToday && (
                  <button
                    type="button"
                    onClick={() => {
                      const rem = Math.max(1, rings.quranTargetToday - rings.quranPagesToday);
                      void onRecordTilawah(rem);
                      message.success(`تقبّل الله! أتممت ورد اليوم (${rem} ص)`);
                    }}
                    className="worship-btn-primary h-8 px-3 rounded-xl text-xs font-bold cursor-pointer active:scale-95"
                  >
                    أتممت الورد
                  </button>
                )}
              </div>
            ) : null}
          </div>

          {/* Row C: Active Learning Courses & Books (with Weekly Milestones) */}
          {todayManagedCourses.map((course) => {
            const ms = computeLearningWeeklyMilestones(course, pacingPlans[course.id] ?? null, todayStr);
            const unitAr = getUnitLabelAr(course.unitLabel);
            const isBook = course.itemType === 'book' || course.unitLabel === 'page';
            const step = isBook ? Math.max(5, Math.min(10, course.targetDailyUnits || 10)) : 1;

            return (
              <div
                key={course.id}
                className="rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5"
                style={{
                  background:
                    ms.isBehindSchedule || ms.isEarlyMidWeekWarning
                      ? 'var(--w-gold-soft)'
                      : 'var(--w-surface-inset)',
                  border: `1px solid ${
                    ms.isBehindSchedule || ms.isEarlyMidWeekWarning
                      ? 'var(--w-gold-border)'
                      : 'var(--w-border)'
                  }`,
                }}
              >
                <div
                  className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                  onClick={() => onOpenLearning?.()}
                >
                  <div
                    className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center"
                    style={{ background: 'var(--w-emerald-soft)', color: 'var(--w-emerald)' }}
                  >
                    {isBook ? (
                      <BookOpen size={16} strokeWidth={1.75} />
                    ) : (
                      <GraduationCap size={16} strokeWidth={1.75} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black truncate" style={{ color: 'var(--w-text)' }}>
                      {course.title}
                    </div>
                    <div
                      className="text-[11px] truncate"
                      style={{
                        color:
                          ms.isBehindSchedule || ms.isEarlyMidWeekWarning
                            ? 'var(--w-gold-ink)'
                            : 'var(--w-text-muted)',
                      }}
                    >
                      {ms.hasDuration
                        ? ms.statusHeadline
                        : isBook
                          ? `صفحة ${course.completedUnits} من ${course.totalUnits}`
                          : `القادم: ${unitAr} #${course.completedUnits + 1} من ${course.totalUnits}`}
                    </div>
                  </div>
                </div>

                {onLogLearningProgress && (
                  <button
                    type="button"
                    onClick={() => {
                      void onLogLearningProgress(course.id, step);
                      message.success(`تقبّل الله! +${step} ${unitAr} في «${course.title}»`);
                    }}
                    className="worship-btn-primary h-8 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 shrink-0"
                  >
                    <Check size={13} strokeWidth={2} />
                    <span>{isBook ? `+${step} ص` : `${unitAr} #${course.completedUnits + 1}`}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. TIME-SORTED OPEN DAILY WIRDS (NO ACCORDIONS / NO HIDDEN ITEMS) */}
      <section className="worship-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black m-0" style={{ color: 'var(--w-text)' }}>
              أوراد وأعمال اليوم
            </h2>
            <p className="text-[11px] m-0" style={{ color: 'var(--w-text-muted)' }}>
              مرتّبة تلقائياً حسب وقتك الحالي — المفتوح فوق والمُنجز أسفل القائمة
            </p>
          </div>

          <Button
            size="small"
            icon={
              settings.hideCharityAmounts ? (
                <EyeOff size={14} strokeWidth={1.75} />
              ) : (
                <Eye size={14} strokeWidth={1.75} />
              )
            }
            onClick={onToggleHideCharity}
          >
            {settings.hideCharityAmounts ? 'المبالغ مخفية' : 'المبالغ ظاهرة'}
          </Button>
        </div>

        <div className="space-y-4">
          {useUnifiedTasbeehStack && (
            <WirdFocusStackCard
              title="أوراد الذكر والتسبيح"
              subtitle="مرتّبة تلقائياً حسب وقتك الحالي — اسحب للتبديل"
              items={pendingTasbeehStack}
              completedCount={doneTasbeehCount}
              totalCount={totalTasbeehCount}
              currentSlot={currentSlot}
              getProgress={getWirdTodayProgress}
              onOpenTasbeeh={onOpenTasbeehForWird}
              onOpenAzkar={onOpenAzkarSession}
              onToggleWird={(target) => onToggleWird(target)}
              onRequestCharity={(target) => setCharitySheetWird(target)}
              onDeleteWird={onDeleteWird}
            />
          )}

          {pendingSlotGroups.map(([slot, items]) => {
            const slotMeta = getWirdTimeSlotMeta(slot);
            const temporal = getSlotTemporalState(slot, currentSlot);
            const isNow = temporal === 'now';
            const isPast = temporal === 'past';

            // Group 3+ pending items of the same kind within a slot into a Smart Focus Stack
            const byKind = new Map<WirdKind, WirdTarget[]>();
            for (const item of items) {
              const bucket = byKind.get(item.kind) ?? [];
              bucket.push(item);
              byKind.set(item.kind, bucket);
            }
            const renderedKinds = new Set<WirdKind>();

            return (
              <div key={slot} className="space-y-2">
                <div className="flex items-center justify-between gap-2 px-1">
                  <div
                    className="flex items-center gap-1.5 text-xs font-bold"
                    style={{
                      color: isNow ? 'var(--w-emerald-ink)' : 'var(--w-text-muted)',
                    }}
                  >
                    {renderSlotIcon(slot)}
                    <span>{slotMeta.label}</span>
                    {isNow && (
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-black"
                        style={{
                          background: 'var(--w-emerald-soft)',
                          border: '1px solid var(--w-emerald-border)',
                          color: 'var(--w-emerald-ink)',
                        }}
                      >
                        الآن
                      </span>
                    )}
                    {isPast && (
                      <span className="text-[10px] font-semibold opacity-75">
                        (وقت سابق اليوم)
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  {items.map((w) => {
                    const kindItems = byKind.get(w.kind) ?? [];
                    if (kindItems.length >= 3) {
                      if (renderedKinds.has(w.kind)) return null;
                      renderedKinds.add(w.kind);
                      return (
                        <WirdFocusStackCard
                          key={`stack-${slot}-${w.kind}`}
                          title={KIND_STACK_TITLES[w.kind]}
                          items={kindItems}
                          completedCount={0}
                          totalCount={kindItems.length}
                          currentSlot={currentSlot}
                          getProgress={getWirdTodayProgress}
                          onOpenTasbeeh={onOpenTasbeehForWird}
                          onOpenAzkar={onOpenAzkarSession}
                          onToggleWird={(target) => onToggleWird(target)}
                          onRequestCharity={(target) => setCharitySheetWird(target)}
                          onDeleteWird={onDeleteWird}
                        />
                      );
                    }
                    return renderWirdRow(w, {
                      isCurrentWindow: isNow,
                      isPastWindow: isPast,
                      isCompletedSection: false,
                    });
                  })}
                </div>
              </div>
            );
          })}

          {completedWirds.length > 0 && (
            <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--w-border)' }}>
              <div
                className="flex items-center gap-1.5 text-xs font-bold px-1"
                style={{ color: 'var(--w-gold-ink)' }}
              >
                <Check size={14} strokeWidth={2} />
                <span>المُنجز اليوم ({completedWirds.length})</span>
              </div>
              <div className="space-y-2">
                {completedWirds.map((w) =>
                  renderWirdRow(w, {
                    isCurrentWindow: false,
                    isPastWindow: false,
                    isCompletedSection: true,
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Thumb-zone bottom action button */}
        <Button
          type="dashed"
          block
          size="large"
          icon={<Plus size={16} strokeWidth={1.75} />}
          onClick={() => setAddSheetOpen(true)}
          className="rounded-2xl font-bold"
        >
          إضافة ورد يومي جديد
        </Button>
      </section>

      {/* Add Wird Bottom Sheet */}
      <WorshipBottomSheet
        open={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        title="إضافة ورد يومي جديد"
        footer={
          <>
            <Button onClick={() => setAddSheetOpen(false)}>إلغاء</Button>
            <Button type="primary" onClick={handleCreateWird}>
              حفظ الورد
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
              اسم الورد أو الذكر
            </label>
            <Input
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onPressEnter={handleCreateWird}
              placeholder="مثال: لا حول ولا قوة إلا بالله، صلة رحم..."
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
                النوع
              </label>
              <Select
                className="w-full"
                value={newKind}
                onChange={setNewKind}
                options={[
                  { value: 'tasbeeh', label: 'ذكر / سبحة' },
                  { value: 'charity', label: 'صدقة' },
                  { value: 'good_deed', label: 'عمل خير' },
                  { value: 'fasting', label: 'صيام تطوع' },
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
                الوقت المناسب
              </label>
              <Select
                className="w-full"
                value={newSlot}
                onChange={setNewSlot}
                options={[
                  { value: 'fajr_morning', label: 'الصباح والفجر' },
                  { value: 'daytime', label: 'النهار' },
                  { value: 'before_maghrib', label: 'قبل المغرب' },
                  { value: 'evening_night', label: 'الليل والقيام' },
                  { value: 'anytime', label: 'في أي وقت' },
                ]}
              />
            </div>
          </div>

          {newKind === 'tasbeeh' && (
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
                الهدف اليومي
              </label>
              <InputNumber
                className="w-full"
                min={1}
                max={10000}
                value={newTarget}
                onChange={(v) => setNewTarget(v || 100)}
                onPressEnter={handleCreateWird}
              />
            </div>
          )}

          {activeSeason && (
            <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={newSeasonalOnly}
                onChange={(e) => setNewSeasonalOnly(e.target.checked)}
              />
              <span>إظهار هذا الورد خلال «{activeSeason.name}» فقط</span>
            </label>
          )}
        </div>
      </WorshipBottomSheet>

      {/* Charity Bottom Sheet */}
      <WorshipBottomSheet
        open={Boolean(charitySheetWird)}
        onClose={() => setCharitySheetWird(null)}
        title={
          <span className="flex items-center gap-2">
            <Heart size={16} strokeWidth={1.75} style={{ color: 'var(--w-emerald)' }} />
            <span>تسجيل {charitySheetWird?.title}</span>
          </span>
        }
        footer={
          <>
            <Button onClick={() => setCharitySheetWird(null)}>إلغاء</Button>
            <Button type="primary" onClick={handleConfirmCharity}>
              تسجيل الصدقة
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
              عمل الخير أو ملاحظة (اختياري)
            </label>
            <Input
              autoFocus
              value={charityNoteInput}
              onChange={(e) => setCharityNoteInput(e.target.value)}
              onPressEnter={handleConfirmCharity}
              placeholder="مثال: صدقة إلكترونية، إطعام، جبر خاطر..."
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
              المبلغ (اختياري — يُخفى تلقائياً)
            </label>
            <InputNumber
              className="w-full"
              min={0}
              value={charityAmountInput}
              onChange={setCharityAmountInput}
              onPressEnter={handleConfirmCharity}
              placeholder="0"
            />
          </div>
        </div>
      </WorshipBottomSheet>
    </div>
  );
};
