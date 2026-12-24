import React, { useMemo, useState } from 'react';
import { Button, Input, InputNumber, Progress, Segmented, Select, Spin, Switch, Tag, message } from 'antd';
import {
  BookMarked,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  Lightbulb,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import type {
  QuranHifzTracker,
  QuranLog,
  QuranQualityRating,
  WorshipSeason,
  WorshipSettings,
} from '../types';
import { SURAHS, getSurahByNumber, getSurahForPage } from '../data/surahMeta';
import {
  QURAN_JUZ_LIST,
  getJuzForPage,
  getRubsForJuz,
  type QuranJuzInfo,
} from '../data/quranJuzMeta';
import {
  fetchMushafPageAyahs,
  pickRandomAyahQuestion,
  type RandomQuizQuestion,
} from '../data/quranAyahService';
import { computeSeasonalKhatmaPace } from '../data/worshipCalc';
import {
  ARABIC_WEEKDAYS,
  buildRevisionLabel,
  computeNextHalaqahSession,
  computeStaleMemorizedSegments,
  computeWorshipSmartNudges,
  formatNewHifzLabel,
  loadAllLearningPacingPlans,
  loadHalaqahPlan,
  saveHalaqahPlan,
  type HalaqahRevisionScope,
  type WorshipHalaqahPlan,
  type WorshipSmartNudge,
} from '../data/worshipCompanionStore';
import { WorshipBottomSheet } from './WorshipBottomSheet';
import { RangePickerSheet } from './RangePickerSheet';
import { IslamicCornerOrnament } from './WorshipIcons';
import { WorshipSmartNudgeBanner } from './WorshipSmartNudgeBanner';

export interface QuranHifzTabProps {
  todayStr: string;
  settings: WorshipSettings;
  activeSeason: WorshipSeason | null;
  hifzTrackers: QuranHifzTracker[];
  quranLogs: QuranLog[];
  onRateReview: (trackerId: string, rating: QuranQualityRating) => Promise<void>;
  onBatchReview?: (input: {
    trackerIds: string[];
    rating: QuranQualityRating;
    label?: string;
    pagesCount?: number;
    surahNumber?: number;
  }) => Promise<void>;
  onAddHifz: (input: {
    surahNumber: number;
    fromAyah: number;
    toAyah: number;
    fromPage: number;
    toPage: number;
  }) => Promise<void>;
  onBulkAddSurahs?: (surahNumbers: number[]) => Promise<number>;
  onRecordTilawah: (pagesCount: number) => Promise<void>;
  onJumpBookmarkToPage?: (input: {
    targetPage: number;
    logDifferenceAsTilawah: boolean;
  }) => Promise<{ loggedPages: number; newBookmarkPage: number }>;
  onUpdateDailyGoal: (pages: number) => Promise<void>;
  demoPreview?: boolean;
  onExitDemoPreview?: () => void;
  onHalaqahPlanChange?: () => void;
}

interface QuizQuestion {
  tracker: QuranHifzTracker;
  page: number;
  surahName: string;
  juzNumber: number;
  fallbackOpening: string;
  realQuestion?: RandomQuizQuestion | null;
  offlineFallback?: boolean;
  answered?: 'solid' | 'good' | 'needs_review';
}

const JUZ_30_SURAHS = Array.from({ length: 37 }, (_, i) => 78 + i); // An-Naba (78) .. An-Nas (114)
const JUZ_29_SURAHS = Array.from({ length: 11 }, (_, i) => 67 + i); // Al-Mulk (67) .. Al-Mursalat (77)
const JUZ_28_SURAHS = Array.from({ length: 9 }, (_, i) => 58 + i); // Al-Mujadila (58) .. At-Tahrim (66)

function formatDaysAgoLabel(days: number): string {
  if (days <= 0) return 'تمت مراجعتها اليوم';
  if (days === 1) return 'آخر مراجعة أمس';
  if (days === 2) return 'لم تُراجع منذ يومين';
  if (days <= 10) return `لم تُراجع منذ ${days} أيام`;
  return `لم تُراجع منذ ${days} يوماً`;
}

export const QuranHifzTab: React.FC<QuranHifzTabProps> = ({
  todayStr,
  settings,
  activeSeason,
  hifzTrackers,
  quranLogs,
  onRateReview,
  onBatchReview,
  onAddHifz,
  onBulkAddSurahs,
  onRecordTilawah,
  onJumpBookmarkToPage,
  onUpdateDailyGoal,
  demoPreview = false,
  onExitDemoPreview,
  onHalaqahPlanChange,
}) => {
  // ================= HALAQAH PLAN STATE =================
  const [halaqahPlan, setHalaqahPlan] = useState<WorshipHalaqahPlan>(() => loadHalaqahPlan());
  const [halaqahSheetOpen, setHalaqahSheetOpen] = useState(false);

  // Halaqah Editor Form State
  const [editDays, setEditDays] = useState<number[]>(halaqahPlan.sessionDays);
  const [enableNewHifz, setEnableNewHifz] = useState<boolean>(Boolean(halaqahPlan.newHifz));
  const [hifzSurah, setHifzSurah] = useState<number>(halaqahPlan.newHifz?.surahNumber ?? 3);
  const [hifzFromAyah, setHifzFromAyah] = useState<number>(halaqahPlan.newHifz?.fromAyah ?? 1);
  const [hifzToAyah, setHifzToAyah] = useState<number>(halaqahPlan.newHifz?.toAyah ?? 15);
  const [hifzFromPage, setHifzFromPage] = useState<number>(halaqahPlan.newHifz?.fromPage ?? 50);
  const [hifzToPage, setHifzToPage] = useState<number>(halaqahPlan.newHifz?.toPage ?? 51);
  const [hifzTargetReps, setHifzTargetReps] = useState<number>(halaqahPlan.newHifz?.targetReps ?? 5);

  const [enableRevTask, setEnableRevTask] = useState<boolean>(Boolean(halaqahPlan.revision));
  const [revScope, setRevScope] = useState<HalaqahRevisionScope>(halaqahPlan.revision?.scope ?? 'surah');
  const [revSurahNum, setRevSurahNum] = useState<number>(halaqahPlan.revision?.surahNumber ?? 18);
  const [revJuzNum, setRevJuzNum] = useState<number>(halaqahPlan.revision?.juzNumber ?? 30);
  const [revRubIdx, setRevRubIdx] = useState<number>(halaqahPlan.revision?.rubIndex ?? 1);
  const [revCustomText, setRevCustomText] = useState<string>(halaqahPlan.revision?.label ?? '');
  const [revTargetReps, setRevTargetReps] = useState<number>(halaqahPlan.revision?.targetReps ?? 2);

  const [enableTajweed, setEnableTajweed] = useState<boolean>(Boolean(halaqahPlan.tajweed));
  const [tajweedTitle, setTajweedTitle] = useState<string>(halaqahPlan.tajweed?.title ?? '');
  const [tajweedNotes, setTajweedNotes] = useState<string>(halaqahPlan.tajweed?.notes ?? '');

  // ================= BOOKMARK / TILAWAH SHEET =================
  const [bookmarkSheetOpen, setBookmarkSheetOpen] = useState(false);
  const [targetBookmarkPage, setTargetBookmarkPage] = useState<number>(settings.quranCurrentPage || 1);
  const [logBookmarkDiff, setLogBookmarkDiff] = useState<boolean>(true);

  // ================= ADD MEMORIZED / MAP VIEW =================
  const [vaultView, setVaultView] = useState<'radar' | 'juz'>('radar');
  const [showAllStale, setShowAllStale] = useState(false);
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [addMode, setAddMode] = useState<'multi_surah' | 'segment'>('multi_surah');
  const [selectedBulkSurahs, setSelectedBulkSurahs] = useState<number[]>([]);
  const [newSurah, setNewSurah] = useState<number>(67);
  const [fromAyah, setFromAyah] = useState<number>(1);
  const [toAyah, setToAyah] = useState<number>(30);
  const [fromPage, setFromPage] = useState<number>(562);
  const [toPage, setToPage] = useState<number>(564);

  // ================= SELF-QUIZ STATE =================
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizDone, setQuizDone] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizShowHint, setQuizShowHint] = useState(false);
  const [quizRevealNext, setQuizRevealNext] = useState(false);
  const [quizHideSurah, setQuizHideSurah] = useState(false);
  const [quizScopeJuz, setQuizScopeJuz] = useState<QuranJuzInfo | undefined>(undefined);

  // ================= DERIVED COMPUTATIONS =================
  const persistPlan = (next: WorshipHalaqahPlan) => {
    const saved = saveHalaqahPlan(next);
    setHalaqahPlan(saved);
    onHalaqahPlanChange?.();
  };

  const sessionInfo = useMemo(
    () => computeNextHalaqahSession(halaqahPlan.sessionDays, todayStr),
    [halaqahPlan.sessionDays, todayStr]
  );

  const staleSegments = useMemo(
    () => computeStaleMemorizedSegments(hifzTrackers, todayStr),
    [hifzTrackers, todayStr]
  );

  const memorizedPagesSet = useMemo(() => {
    const set = new Set<number>();
    for (const t of hifzTrackers) {
      const start = Math.max(1, t.fromPage);
      const end = Math.min(604, Math.max(start, t.toPage));
      for (let p = start; p <= end; p++) set.add(p);
    }
    return set;
  }, [hifzTrackers]);

  const todayPages = useMemo(
    () =>
      quranLogs
        .filter((l) => l.logDate === todayStr && l.activityType === 'tilawah')
        .reduce((sum, l) => sum + (l.pagesCount || 0), 0),
    [quranLogs, todayStr]
  );

  const dailyGoal = Math.max(1, settings.quranDailyGoalPages || 4);
  const currentBookmarkPage = Math.max(1, Math.min(604, settings.quranCurrentPage || 1));
  const currentBookmarkSurah = getSurahForPage(currentBookmarkPage);
  const currentBookmarkJuz = getJuzForPage(currentBookmarkPage);
  const khatmaPercent = Math.min(100, Math.round(((currentBookmarkPage - 1) / 604) * 100));
  const remainingKhatmaDays = Math.max(1, Math.ceil((604 - currentBookmarkPage + 1) / dailyGoal));

  const khatmaPace = useMemo(
    () => (activeSeason ? computeSeasonalKhatmaPace(activeSeason, quranLogs, todayStr) : null),
    [activeSeason, quranLogs, todayStr]
  );

  const quranNudges = useMemo(() => {
    const all = computeWorshipSmartNudges({
      todayStr,
      settings,
      halaqahPlan,
      hifzTrackers,
      quranLogs,
      learningItems: [],
      pacingPlans: loadAllLearningPacingPlans(),
      demoPreview,
    });
    return demoPreview
      ? all.filter((n) => n.category !== 'learning')
      : all.filter((n) => n.category === 'halaqah' || n.category === 'quran_tilawah' || n.category === 'stale_surah');
  }, [todayStr, settings, halaqahPlan, hifzTrackers, quranLogs, demoPreview]);

  // ================= HALAQAH HANDLERS =================
  const openHalaqahEditor = () => {
    setEditDays(halaqahPlan.sessionDays);
    setEnableNewHifz(Boolean(halaqahPlan.newHifz) || (!halaqahPlan.revision && !halaqahPlan.tajweed));
    const initSurah = getSurahByNumber(halaqahPlan.newHifz?.surahNumber ?? 3);
    setHifzSurah(initSurah.number);
    setHifzFromAyah(halaqahPlan.newHifz?.fromAyah ?? 1);
    setHifzToAyah(halaqahPlan.newHifz?.toAyah ?? Math.min(15, initSurah.ayahs));
    setHifzFromPage(halaqahPlan.newHifz?.fromPage ?? initSurah.startPage);
    setHifzToPage(
      halaqahPlan.newHifz?.toPage ?? Math.min(initSurah.endPage, initSurah.startPage + 1)
    );
    setHifzTargetReps(halaqahPlan.newHifz?.targetReps ?? 5);

    setEnableRevTask(Boolean(halaqahPlan.revision));
    setRevScope(halaqahPlan.revision?.scope ?? 'surah');
    setRevSurahNum(halaqahPlan.revision?.surahNumber ?? 18);
    setRevJuzNum(halaqahPlan.revision?.juzNumber ?? 30);
    setRevRubIdx(halaqahPlan.revision?.rubIndex ?? 1);
    setRevCustomText(halaqahPlan.revision?.label ?? '');
    setRevTargetReps(halaqahPlan.revision?.targetReps ?? 2);

    setEnableTajweed(Boolean(halaqahPlan.tajweed));
    setTajweedTitle(halaqahPlan.tajweed?.title ?? '');
    setTajweedNotes(halaqahPlan.tajweed?.notes ?? '');
    setHalaqahSheetOpen(true);
  };

  const handleToggleWeekday = (day: number) => {
    setEditDays((prev) => {
      if (prev.includes(day)) {
        return prev.length > 1 ? prev.filter((d) => d !== day) : prev;
      }
      return [...prev, day];
    });
  };

  const handleQuickToggleWeekdayOnCard = (day: number) => {
    const current = halaqahPlan.sessionDays;
    const nextDays = current.includes(day)
      ? current.length > 1
        ? current.filter((d) => d !== day)
        : current
      : [...current, day];
    persistPlan({ ...halaqahPlan, sessionDays: nextDays });
  };

  const handleHifzSurahChange = (surahNum: number) => {
    const s = getSurahByNumber(surahNum);
    setHifzSurah(surahNum);
    setHifzFromAyah(1);
    setHifzToAyah(Math.min(15, s.ayahs));
    setHifzFromPage(s.startPage);
    setHifzToPage(Math.min(s.endPage, s.startPage + 1));
  };

  const handleSaveHalaqahPlan = () => {
    const revBuilt = buildRevisionLabel({
      scope: revScope,
      surahNumber: revSurahNum,
      juzNumber: revJuzNum,
      rubIndex: revRubIdx,
      customText: revCustomText,
    });

    const isSameHifz =
      halaqahPlan.newHifz &&
      halaqahPlan.newHifz.surahNumber === hifzSurah &&
      halaqahPlan.newHifz.fromAyah === hifzFromAyah &&
      halaqahPlan.newHifz.toAyah === hifzToAyah;

    const nextPlan: WorshipHalaqahPlan = {
      ...halaqahPlan,
      sessionDays: editDays.length > 0 ? editDays : [4],
      newHifz: enableNewHifz
        ? {
            surahNumber: hifzSurah,
            fromAyah: Math.min(hifzFromAyah, hifzToAyah),
            toAyah: Math.max(hifzFromAyah, hifzToAyah),
            fromPage: Math.min(hifzFromPage, hifzToPage),
            toPage: Math.max(hifzFromPage, hifzToPage),
            targetReps: Math.max(1, hifzTargetReps),
            completedReps: isSameHifz ? halaqahPlan.newHifz!.completedReps : 0,
            lastRepDate: isSameHifz ? halaqahPlan.newHifz!.lastRepDate : null,
            isReady: isSameHifz ? halaqahPlan.newHifz!.isReady : false,
          }
        : null,
      revision: enableRevTask
        ? {
            scope: revScope,
            label: revBuilt.label,
            surahNumber: revScope === 'surah' ? revSurahNum : undefined,
            juzNumber: revScope === 'juz' || revScope === 'rub' ? revJuzNum : undefined,
            rubIndex: revScope === 'rub' ? revRubIdx : undefined,
            fromPage: revBuilt.fromPage,
            toPage: revBuilt.toPage,
            targetReps: Math.max(1, revTargetReps),
            completedReps:
              halaqahPlan.revision?.label === revBuilt.label
                ? halaqahPlan.revision.completedReps
                : 0,
            lastRevDate:
              halaqahPlan.revision?.label === revBuilt.label
                ? halaqahPlan.revision.lastRevDate
                : null,
            isDone:
              halaqahPlan.revision?.label === revBuilt.label ? halaqahPlan.revision.isDone : false,
          }
        : null,
      tajweed:
        enableTajweed && tajweedTitle.trim()
          ? {
              title: tajweedTitle.trim(),
              notes: tajweedNotes.trim(),
              isDone:
                halaqahPlan.tajweed?.title === tajweedTitle.trim()
                  ? halaqahPlan.tajweed.isDone
                  : false,
            }
          : null,
    };

    persistPlan(nextPlan);
    setHalaqahSheetOpen(false);
    message.success('تم تحديث خطة الحلقة الأسبوعية');
  };

  const handleLogNewHifzRep = async () => {
    if (!halaqahPlan.newHifz) return;
    const nextReps = halaqahPlan.newHifz.completedReps + 1;
    const isReady = nextReps >= halaqahPlan.newHifz.targetReps;
    persistPlan({
      ...halaqahPlan,
      newHifz: {
        ...halaqahPlan.newHifz,
        completedReps: nextReps,
        lastRepDate: todayStr,
        isReady,
      },
    });
    if (onBatchReview) {
      await onBatchReview({
        trackerIds: [],
        rating: 'good',
        label: `تسميع الحفظ الجديد: ${formatNewHifzLabel(halaqahPlan.newHifz)}`,
        pagesCount: Math.max(1, halaqahPlan.newHifz.toPage - halaqahPlan.newHifz.fromPage + 1),
        surahNumber: halaqahPlan.newHifz.surahNumber,
      });
    }
    message.success(
      isReady
        ? 'ما شاء الله! اكتمل تثبيت الحفظ الجديد وأصبح جاهزاً للحلقة'
        : `تم تسجيل تسميع الحفظ الجديد (${nextReps}/${halaqahPlan.newHifz.targetReps})`
    );
  };

  const handleToggleNewHifzReady = () => {
    if (!halaqahPlan.newHifz) return;
    const nextReady = !halaqahPlan.newHifz.isReady;
    persistPlan({
      ...halaqahPlan,
      newHifz: {
        ...halaqahPlan.newHifz,
        isReady: nextReady,
        completedReps: nextReady
          ? Math.max(halaqahPlan.newHifz.completedReps, halaqahPlan.newHifz.targetReps)
          : halaqahPlan.newHifz.completedReps,
        lastRepDate: nextReady ? todayStr : halaqahPlan.newHifz.lastRepDate,
      },
    });
  };

  const handleLogHalaqahRevision = async () => {
    if (!halaqahPlan.revision) return;
    const rev = halaqahPlan.revision;
    const nextReps = rev.completedReps + 1;
    const isDone = nextReps >= rev.targetReps;

    persistPlan({
      ...halaqahPlan,
      revision: {
        ...rev,
        completedReps: nextReps,
        lastRevDate: todayStr,
        isDone,
      },
    });

    // Also update matching memorized trackers in spaced repetition!
    const matchingIds = hifzTrackers
      .filter((t) => {
        if (rev.surahNumber) return t.surahNumber === rev.surahNumber;
        if (rev.fromPage && rev.toPage) {
          return t.toPage >= rev.fromPage && t.fromPage <= rev.toPage;
        }
        return false;
      })
      .map((t) => t.id);

    if (onBatchReview) {
      await onBatchReview({
        trackerIds: matchingIds,
        rating: 'solid',
        label: `مراجعة واجب الحلقة: ${rev.label}`,
        pagesCount:
          rev.fromPage && rev.toPage ? Math.max(1, rev.toPage - rev.fromPage + 1) : 2,
        surahNumber: rev.surahNumber,
      });
    }
    message.success(isDone ? 'أتممت واجب المراجعة للحلقة!' : 'تم تسجيل مراجعة اليوم');
  };

  const handleToggleTajweedDone = () => {
    if (!halaqahPlan.tajweed) return;
    persistPlan({
      ...halaqahPlan,
      tajweed: {
        ...halaqahPlan.tajweed,
        isDone: !halaqahPlan.tajweed.isDone,
      },
    });
  };

  /**
   * Graduates the current week's New Hifz into permanent memorized trackers (`quranHifzTracker`)
   * and opens the editor for the Sheikh's next session assignment!
   */
  const handleCompleteHalaqahAndStartNew = async () => {
    if (halaqahPlan.newHifz) {
      const h = halaqahPlan.newHifz;
      const alreadyExists = hifzTrackers.some(
        (t) =>
          t.surahNumber === h.surahNumber &&
          t.fromAyah === h.fromAyah &&
          t.toAyah === h.toAyah
      );
      if (!alreadyExists) {
        await onAddHifz({
          surahNumber: h.surahNumber,
          fromAyah: h.fromAyah,
          toAyah: h.toAyah,
          fromPage: h.fromPage,
          toPage: h.toPage,
        });
      }
    }

    // Auto-advance suggested next ayahs in the same Surah for smooth UX
    let suggestedNext: WorshipHalaqahPlan['newHifz'] = null;
    if (halaqahPlan.newHifz) {
      const s = getSurahByNumber(halaqahPlan.newHifz.surahNumber);
      if (halaqahPlan.newHifz.toAyah < s.ayahs) {
        const chunk = Math.max(5, halaqahPlan.newHifz.toAyah - halaqahPlan.newHifz.fromAyah + 1);
        const nextFrom = halaqahPlan.newHifz.toAyah + 1;
        const nextTo = Math.min(s.ayahs, nextFrom + chunk - 1);
        const nextStartPage = Math.min(s.endPage, halaqahPlan.newHifz.toPage);
        suggestedNext = {
          surahNumber: s.number,
          fromAyah: nextFrom,
          toAyah: nextTo,
          fromPage: nextStartPage,
          toPage: Math.min(s.endPage, nextStartPage + 1),
          targetReps: halaqahPlan.newHifz.targetReps,
          completedReps: 0,
          lastRepDate: null,
          isReady: false,
        };
      }
    }

    const clearedPlan: WorshipHalaqahPlan = {
      ...halaqahPlan,
      newHifz: suggestedNext,
      revision: null,
      tajweed: null,
    };
    persistPlan(clearedPlan);
    message.success('تقبّل الله! تم ترحيل حفظك الجديد لسجل محفوظاتك — سجّل واجب الحلقة القادمة');

    // Pre-fill editor with the suggested continuation
    setEditDays(clearedPlan.sessionDays);
    setEnableNewHifz(true);
    if (suggestedNext) {
      setHifzSurah(suggestedNext.surahNumber);
      setHifzFromAyah(suggestedNext.fromAyah);
      setHifzToAyah(suggestedNext.toAyah);
      setHifzFromPage(suggestedNext.fromPage);
      setHifzToPage(suggestedNext.toPage);
      setHifzTargetReps(suggestedNext.targetReps);
    }
    setEnableRevTask(true);
    setEnableTajweed(false);
    setTajweedTitle('');
    setTajweedNotes('');
    setHalaqahSheetOpen(true);
  };

  // ================= BOOKMARK & BULK MEMORIZED HANDLERS =================
  const handleConfirmBookmarkJump = async () => {
    if (onJumpBookmarkToPage) {
      const res = await onJumpBookmarkToPage({
        targetPage: targetBookmarkPage,
        logDifferenceAsTilawah: logBookmarkDiff,
      });
      setBookmarkSheetOpen(false);
      if (res.loggedPages > 0) {
        message.success(
          `تم تحديث الفاصل إلى ص ${res.newBookmarkPage} وتسجيل قراءة ${res.loggedPages} صفحة اليوم`
        );
      } else {
        message.success(`تم نقل فاصل المصحف إلى صفحة ${res.newBookmarkPage}`);
      }
      return;
    }
    const diff = Math.max(1, targetBookmarkPage - currentBookmarkPage);
    await onRecordTilawah(diff);
    setBookmarkSheetOpen(false);
  };

  const handleQuickPresetAdd = async (surahNums: number[], label: string) => {
    if (onBulkAddSurahs) {
      const added = await onBulkAddSurahs(surahNums);
      if (added > 0) {
        message.success(`تمت إضافة ${label} (${added} سورة) إلى جدول مراجعتك`);
      } else {
        message.info(`${label} مضاف بالفعل في محفوظاتك`);
      }
      return;
    }
    for (const num of surahNums) {
      const s = getSurahByNumber(num);
      await onAddHifz({
        surahNumber: s.number,
        fromAyah: 1,
        toAyah: s.ayahs,
        fromPage: s.startPage,
        toPage: s.endPage,
      });
    }
    message.success(`تمت إضافة ${label}`);
  };

  const handleSubmitAddMemorized = async () => {
    if (addMode === 'multi_surah') {
      if (selectedBulkSurahs.length === 0) {
        message.warning('اختر سورة واحدة على الأقل');
        return;
      }
      await handleQuickPresetAdd(selectedBulkSurahs, `${selectedBulkSurahs.length} سورة`);
      setSelectedBulkSurahs([]);
      setAddSheetOpen(false);
      return;
    }
    await onAddHifz({
      surahNumber: newSurah,
      fromAyah: Math.min(fromAyah, toAyah),
      toAyah: Math.max(fromAyah, toAyah),
      fromPage: Math.min(fromPage, toPage),
      toPage: Math.max(fromPage, toPage),
    });
    setAddSheetOpen(false);
    message.success('تمت إضافة المقطع إلى سجل محفوظاتك');
  };

  // ================= SELF-QUIZ ENGINE =================
  const hydrateQuestionWithRealAyahs = async (
    baseQuestion: QuizQuestion,
    excludeAyahKey?: string
  ): Promise<QuizQuestion> => {
    const pageAyahs = await fetchMushafPageAyahs(baseQuestion.page);
    if (!pageAyahs || pageAyahs.length === 0) {
      return { ...baseQuestion, realQuestion: null, offlineFallback: true };
    }
    const picked = pickRandomAyahQuestion(pageAyahs, excludeAyahKey);
    if (!picked) {
      return { ...baseQuestion, realQuestion: null, offlineFallback: true };
    }
    return {
      ...baseQuestion,
      surahName: picked.promptAyah.surahName.replace(/^سُورَةُ\s+|^سورة\s+/, '') || baseQuestion.surahName,
      realQuestion: picked,
      offlineFallback: false,
    };
  };

  const handleStartQuiz = async (scopeJuz?: QuranJuzInfo, specificTracker?: QuranHifzTracker) => {
    const pool = specificTracker
      ? [specificTracker]
      : scopeJuz
        ? hifzTrackers.filter(
            (t) => t.toPage >= scopeJuz.startPage && t.fromPage <= scopeJuz.endPage
          )
        : hifzTrackers;

    if (pool.length === 0) {
      message.info('أضف سورة أو جزءاً لمحفوظاتك أولاً ليتمكن النظام من اختبارك فيها.');
      return;
    }

    setQuizScopeJuz(scopeJuz);
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, specificTracker ? 3 : Math.min(5, pool.length));
    const baseQuestions: QuizQuestion[] = shuffled.map((t) => {
      const minP = Math.max(1, t.fromPage);
      const maxP = Math.max(minP, t.toPage);
      const randomPage = minP + Math.floor(Math.random() * (maxP - minP + 1));
      const juz = getJuzForPage(randomPage);
      const rubs = getRubsForJuz(juz);
      const rub = rubs.find((r) => randomPage >= r.fromPage && randomPage <= r.toPage) ?? rubs[0];
      return {
        tracker: t,
        page: randomPage,
        surahName: getSurahByNumber(t.surahNumber).name,
        juzNumber: juz.number,
        fallbackOpening: rub.opening,
      };
    });

    setQuizQuestions(baseQuestions);
    setQuizIdx(0);
    setQuizDone(false);
    setQuizShowHint(false);
    setQuizRevealNext(false);
    setQuizOpen(true);

    setQuizLoading(true);
    const firstHydrated = await hydrateQuestionWithRealAyahs(baseQuestions[0]);
    setQuizQuestions((prev) => prev.map((q, i) => (i === 0 ? firstHydrated : q)));
    setQuizLoading(false);
  };

  const handleDrawAnotherAyah = async () => {
    const current = quizQuestions[quizIdx];
    if (!current) return;
    setQuizLoading(true);
    setQuizShowHint(false);
    setQuizRevealNext(false);
    const excludeKey = current.realQuestion
      ? `${current.realQuestion.promptAyah.surahNumber}:${current.realQuestion.promptAyah.numberInSurah}`
      : undefined;
    const hydrated = await hydrateQuestionWithRealAyahs(current, excludeKey);
    setQuizQuestions((prev) => prev.map((q, i) => (i === quizIdx ? hydrated : q)));
    setQuizLoading(false);
  };

  const handleAnswerQuiz = async (rating: QuranQualityRating) => {
    const current = quizQuestions[quizIdx];
    if (!current) return;
    await onRateReview(current.tracker.id, rating);

    const updated = [...quizQuestions];
    updated[quizIdx] = { ...current, answered: rating };
    setQuizQuestions(updated);
    setQuizShowHint(false);
    setQuizRevealNext(false);

    if (quizIdx + 1 >= updated.length) {
      setQuizDone(true);
    } else {
      const nextIndex = quizIdx + 1;
      setQuizIdx(nextIndex);
      if (!updated[nextIndex].realQuestion) {
        setQuizLoading(true);
        const hydrated = await hydrateQuestionWithRealAyahs(updated[nextIndex]);
        setQuizQuestions((prev) => prev.map((q, i) => (i === nextIndex ? hydrated : q)));
        setQuizLoading(false);
      }
    }
  };

  const handleExecuteNudge = (nudge: WorshipSmartNudge) => {
    if (nudge.category === 'halaqah') {
      if (!halaqahPlan.newHifz && !halaqahPlan.revision) {
        openHalaqahEditor();
      } else if (halaqahPlan.newHifz && !halaqahPlan.newHifz.isReady) {
        void handleLogNewHifzRep();
      } else if (halaqahPlan.revision && !halaqahPlan.revision.isDone) {
        void handleLogHalaqahRevision();
      }
      return;
    }
    if (nudge.category === 'quran_tilawah') {
      void onRecordTilawah(1);
      message.success('تقبّل الله! تم تسجيل تلاوة صفحة وتحريك الفاصل');
      return;
    }
    if (nudge.category === 'stale_surah') {
      if (nudge.trackerId) {
        void onRateReview(nudge.trackerId, 'good');
        message.success('تم تسجيل مراجعة السورة وتحديث موعدها القادم');
      } else if (staleSegments[0]) {
        void onRateReview(staleSegments[0].tracker.id, 'good');
        message.success(`تم تسجيل مراجعة ${staleSegments[0].rangeLabel}`);
      }
    }
  };

  const hasAnyHalaqahTask = Boolean(
    halaqahPlan.newHifz || halaqahPlan.revision || halaqahPlan.tajweed
  );
  const selectedHifzSurahMeta = getSurahByNumber(hifzSurah);
  const selectedAddSurahMeta = getSurahByNumber(newSurah);
  const visibleStaleList = showAllStale ? staleSegments : staleSegments.slice(0, 5);

  return (
    <div className="space-y-4">
      {/* 0. SMART NUDGE BANNER (+ LIVE PREVIEW MODE) */}
      <WorshipSmartNudgeBanner
        nudges={quranNudges}
        isDemoMode={demoPreview}
        onExitDemoMode={onExitDemoPreview}
        onExecuteNudge={handleExecuteNudge}
      />

      {/* 1. WEEKLY SHEIKH HALAQAH CARD («واجب الحلقة الأسبوعي») */}
      <section className="worship-card relative overflow-hidden rounded-3xl p-4 sm:p-5 space-y-4">
        <IslamicCornerOrnament className="w-16 h-16 absolute top-3 left-3 pointer-events-none opacity-25 text-[var(--w-emerald)]" />

        {/* Header Row */}
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-2.5">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                style={{
                  background: sessionInfo.isUrgent ? 'var(--w-gold-soft)' : 'var(--w-emerald-soft)',
                  border: `1px solid ${sessionInfo.isUrgent ? 'var(--w-gold-border)' : 'var(--w-emerald-border)'}`,
                  color: sessionInfo.isUrgent ? 'var(--w-gold-ink)' : 'var(--w-emerald-ink)',
                }}
              >
                <Calendar size={12} strokeWidth={1.75} />
                <span>حلقة الشيخ · {sessionInfo.countdownLabel}</span>
              </span>
              <span className="text-[11px] font-semibold" style={{ color: 'var(--w-text-muted)' }}>
                ({sessionInfo.scheduleSummaryLabel})
              </span>
            </div>

            <h2 className="text-base sm:text-lg font-black m-0" style={{ color: 'var(--w-text)' }}>
              واجب الحلقة القادمة
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={openHalaqahEditor}
              className="h-9 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all"
              style={{
                background: 'var(--w-surface-inset)',
                border: '1px solid var(--w-border)',
                color: 'var(--w-text)',
              }}
            >
              <Edit3 size={13} strokeWidth={1.75} />
              <span>{hasAnyHalaqahTask ? 'تعديل الواجب والموعد' : 'ضبط الحلقة'}</span>
            </button>

            {hasAnyHalaqahTask && (
              <button
                type="button"
                onClick={() => void handleCompleteHalaqahAndStartNew()}
                className="worship-btn-primary h-9 px-3 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <RotateCcw size={13} strokeWidth={1.75} />
                <span>تم التسميع · حلقة جديدة</span>
              </button>
            )}
          </div>
        </div>

        {/* Flexible Session Days Pills (1-tap day toggle right on the card!) */}
        <div className="relative z-10 flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          <span className="text-[11px] font-bold shrink-0 ml-1" style={{ color: 'var(--w-text-muted)' }}>
            أيام الحلقة:
          </span>
          {ARABIC_WEEKDAYS.map((w) => {
            const active = halaqahPlan.sessionDays.includes(w.day);
            return (
              <button
                key={w.day}
                type="button"
                onClick={() => handleQuickToggleWeekdayOnCard(w.day)}
                className="h-7 px-2.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer transition-all"
                style={{
                  background: active ? 'var(--w-emerald)' : 'var(--w-surface-inset)',
                  color: active ? '#ffffff' : 'var(--w-text-secondary)',
                  border: `1px solid ${active ? 'var(--w-emerald)' : 'var(--w-border)'}`,
                }}
              >
                {w.label}
              </button>
            );
          })}
        </div>

        {/* 3 Weekly Tasks OR Friendly Empty Starter */}
        {!hasAnyHalaqahTask ? (
          <div className="worship-inset rounded-2xl p-4 sm:p-5 text-center space-y-3">
            <p className="text-xs sm:text-sm m-0 leading-relaxed" style={{ color: 'var(--w-text-secondary)' }}>
              سجّل ما طلبه الشيخ في الحلقة (آيات الحفظ الجديد + مراجعة القديم + ملاحظة التجويد) ليدير لك النظام مراجعتها طوال الأسبوع وينبهك قبل موعد الحلقة.
            </p>
            <button
              type="button"
              onClick={openHalaqahEditor}
              className="worship-btn-primary h-10 px-5 rounded-2xl text-xs sm:text-sm font-black inline-flex items-center gap-2 cursor-pointer active:scale-95"
            >
              <Plus size={16} strokeWidth={2} />
              <span>تسجيل واجب الحلقة الآن</span>
            </button>
          </div>
        ) : (
          <div className="relative z-10 space-y-2.5">
            {/* Task 1: New Hifz */}
            {halaqahPlan.newHifz && (
              <div
                className="rounded-2xl p-3.5 space-y-2.5"
                style={{
                  background: halaqahPlan.newHifz.isReady
                    ? 'var(--w-gold-soft)'
                    : 'var(--w-surface-inset)',
                  border: `1px solid ${
                    halaqahPlan.newHifz.isReady ? 'var(--w-gold-border)' : 'var(--w-border)'
                  }`,
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="text-[11px] font-black px-2 py-0.5 rounded-md"
                        style={{
                          background: halaqahPlan.newHifz.isReady
                            ? 'var(--w-gold)'
                            : 'var(--w-emerald-soft)',
                          color: halaqahPlan.newHifz.isReady ? '#ffffff' : 'var(--w-emerald-ink)',
                        }}
                      >
                        ١. الحفظ الجديد
                      </span>
                      <span className="text-[11px] font-mono font-bold" style={{ color: 'var(--w-text-muted)' }}>
                        تثبيت: {halaqahPlan.newHifz.completedReps} / {halaqahPlan.newHifz.targetReps} مرات
                      </span>
                    </div>
                    <div className="text-sm font-black pt-0.5" style={{ color: 'var(--w-text)' }}>
                      {formatNewHifzLabel(halaqahPlan.newHifz)}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleLogNewHifzRep()}
                      className="worship-btn-primary h-8 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                    >
                      <Plus size={13} strokeWidth={2} />
                      <span>سمّعته لنفسي</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleNewHifzReady}
                      className="h-8 px-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      style={{
                        background: halaqahPlan.newHifz.isReady
                          ? 'var(--w-gold)'
                          : 'var(--w-surface)',
                        color: halaqahPlan.newHifz.isReady ? '#ffffff' : 'var(--w-text-secondary)',
                        border: `1px solid ${
                          halaqahPlan.newHifz.isReady ? 'var(--w-gold)' : 'var(--w-border)'
                        }`,
                      }}
                    >
                      <Check size={13} strokeWidth={2} />
                      <span>{halaqahPlan.newHifz.isReady ? 'جاهز' : 'تم الحفظ'}</span>
                    </button>
                  </div>
                </div>

                {/* Repetition progress dots */}
                <div className="flex items-center gap-1.5">
                  {Array.from({ length: halaqahPlan.newHifz.targetReps }).map((_, idx) => {
                    const filled = idx < halaqahPlan.newHifz!.completedReps;
                    return (
                      <div
                        key={idx}
                        className="h-1.5 flex-1 rounded-full transition-all"
                        style={{
                          background: filled
                            ? halaqahPlan.newHifz!.isReady
                              ? 'var(--w-gold)'
                              : 'var(--w-emerald)'
                            : 'var(--w-border-strong)',
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* Task 2: Assigned Old Revision */}
            {halaqahPlan.revision && (
              <div
                className="rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2.5"
                style={{
                  background: halaqahPlan.revision.isDone
                    ? 'var(--w-gold-soft)'
                    : 'var(--w-surface-inset)',
                  border: `1px solid ${
                    halaqahPlan.revision.isDone ? 'var(--w-gold-border)' : 'var(--w-border)'
                  }`,
                }}
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="text-[11px] font-black px-2 py-0.5 rounded-md"
                      style={{
                        background: halaqahPlan.revision.isDone
                          ? 'var(--w-gold)'
                          : 'var(--w-emerald-soft)',
                        color: halaqahPlan.revision.isDone ? '#ffffff' : 'var(--w-emerald-ink)',
                      }}
                    >
                      ٢. مراجعة الحلقة
                    </span>
                    <span className="text-[11px] font-mono font-bold" style={{ color: 'var(--w-text-muted)' }}>
                      {halaqahPlan.revision.completedReps} / {halaqahPlan.revision.targetReps}
                    </span>
                  </div>
                  <div className="text-sm font-black pt-0.5" style={{ color: 'var(--w-text)' }}>
                    {halaqahPlan.revision.label}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleLogHalaqahRevision()}
                  className={`h-8 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 ${
                    halaqahPlan.revision.isDone ? '' : 'worship-btn-primary'
                  }`}
                  style={
                    halaqahPlan.revision.isDone
                      ? {
                          background: 'var(--w-gold)',
                          color: '#ffffff',
                          border: '1px solid var(--w-gold)',
                        }
                      : undefined
                  }
                >
                  <Check size={13} strokeWidth={2} />
                  <span>{halaqahPlan.revision.isDone ? 'تمت المراجعة' : 'راجعته اليوم'}</span>
                </button>
              </div>
            )}

            {/* Task 3: Tajweed & Sheikh Notes */}
            {halaqahPlan.tajweed && (
              <div
                onClick={handleToggleTajweedDone}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') handleToggleTajweedDone();
                }}
                className="rounded-2xl p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-all"
                style={{
                  background: halaqahPlan.tajweed.isDone
                    ? 'var(--w-gold-soft)'
                    : 'var(--w-surface-inset)',
                  border: `1px solid ${
                    halaqahPlan.tajweed.isDone ? 'var(--w-gold-border)' : 'var(--w-border)'
                  }`,
                }}
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="text-[11px] font-black px-2 py-0.5 rounded-md"
                      style={{
                        background: 'var(--w-surface)',
                        border: '1px solid var(--w-border)',
                        color: 'var(--w-text-secondary)',
                      }}
                    >
                      ٣. التجويد وملاحظات الشيخ
                    </span>
                  </div>
                  <div
                    className={`text-sm font-bold pt-0.5 ${halaqahPlan.tajweed.isDone ? 'line-through opacity-75' : ''}`}
                    style={{ color: 'var(--w-text)' }}
                  >
                    {halaqahPlan.tajweed.title}
                  </div>
                  {halaqahPlan.tajweed.notes && (
                    <p className="text-xs m-0" style={{ color: 'var(--w-text-muted)' }}>
                      {halaqahPlan.tajweed.notes}
                    </p>
                  )}
                </div>

                <div
                  className="w-7 h-7 rounded-xl shrink-0 flex items-center justify-center"
                  style={{
                    background: halaqahPlan.tajweed.isDone ? 'var(--w-gold)' : 'var(--w-surface)',
                    border: `1px solid ${
                      halaqahPlan.tajweed.isDone ? 'var(--w-gold)' : 'var(--w-border-strong)'
                    }`,
                    color: '#ffffff',
                  }}
                >
                  {halaqahPlan.tajweed.isDone && <Check size={14} strokeWidth={2.5} />}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. DAILY TILAWAH & MUSHAF BOOKMARK BAR («ورد التلاوة وفاصل المصحف») */}
      <section className="worship-card rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl shrink-0 flex items-center justify-center"
              style={{ background: 'var(--w-emerald-soft)', color: 'var(--w-emerald)' }}
            >
              <BookMarked size={19} strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold" style={{ color: 'var(--w-text-muted)' }}>
                  فاصل التلاوة والختمة
                </span>
                <span
                  className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full"
                  style={{
                    background: todayPages >= dailyGoal ? 'var(--w-gold-soft)' : 'var(--w-surface-inset)',
                    color: todayPages >= dailyGoal ? 'var(--w-gold-ink)' : 'var(--w-emerald-ink)',
                  }}
                >
                  اليوم: {todayPages}/{dailyGoal} ص
                </span>
              </div>
              <div className="text-sm sm:text-base font-black truncate" style={{ color: 'var(--w-text)' }}>
                صفحة {currentBookmarkPage} · سورة {currentBookmarkSurah.name} · الجزء {currentBookmarkJuz.number}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setTargetBookmarkPage(currentBookmarkPage);
                setLogBookmarkDiff(true);
                setBookmarkSheetOpen(true);
              }}
              className="h-8 px-3 rounded-xl text-xs font-bold cursor-pointer"
              style={{
                background: 'var(--w-surface-inset)',
                border: '1px solid var(--w-border)',
                color: 'var(--w-text)',
              }}
            >
              وصِلت لصفحة...
            </button>
            <button
              type="button"
              onClick={() => {
                void onRecordTilawah(1);
                message.success('تقبّل الله! +1 صفحة تلاوة');
              }}
              className="h-8 px-2.5 rounded-xl text-xs font-bold cursor-pointer"
              style={{
                background: 'var(--w-surface-inset)',
                border: '1px solid var(--w-border)',
                color: 'var(--w-emerald-ink)',
              }}
            >
              +1 ص
            </button>
            <button
              type="button"
              onClick={() => {
                const needed = Math.max(1, dailyGoal - todayPages);
                void onRecordTilawah(needed);
                message.success(`تقبّل الله! تم تسجيل ${needed} صفحة`);
              }}
              className="worship-btn-primary h-8 px-3 rounded-xl text-xs font-bold cursor-pointer active:scale-95"
            >
              {todayPages >= dailyGoal ? '+ ورد إضافي' : `أتممت وردي (${dailyGoal} ص)`}
            </button>
          </div>
        </div>

        {/* Khatma Progress Strip */}
        <div className="space-y-1">
          <Progress
            percent={khatmaPace ? khatmaPace.percentComplete : khatmaPercent}
            showInfo={false}
            strokeColor="var(--w-emerald)"
            trailColor="var(--w-surface-inset)"
            size="small"
          />
          <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
            <span>
              {khatmaPace
                ? `ختمة ${khatmaPace.seasonName}: ${khatmaPace.pagesReadInSeason}/${khatmaPace.totalTargetPages} ص`
                : `${khatmaPercent}% من المصحف (تختم خلال ~${remainingKhatmaDays} يوم بمعدل ${dailyGoal} ص/يوم)`}
            </span>
            <Select
              size="small"
              variant="borderless"
              value={dailyGoal}
              onChange={(val) => void onUpdateDailyGoal(val)}
              options={[
                { value: 2, label: 'هدف: صفحتان/يوم' },
                { value: 4, label: 'هدف: 4 صفحات/يوم' },
                { value: 10, label: 'هدف: نصف جزء/يوم' },
                { value: 20, label: 'هدف: جزء/يوم' },
              ]}
            />
          </div>
        </div>
      </section>

      {/* 3. STALE SURAHS RADAR & MEMORIZED VAULT («رادار السور المنسية ومحفوظاتي») */}
      <section className="worship-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-black m-0 flex items-center gap-2" style={{ color: 'var(--w-text)' }}>
              <Sparkles size={17} strokeWidth={1.75} style={{ color: 'var(--w-gold)' }} />
              <span>رادار المراجعة وسجل المحفوظ</span>
            </h3>
            <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--w-text-muted)' }}>
              {hifzTrackers.length > 0
                ? `مرتبة تلقائياً من الأقدم مراجعة حتى لا تتفلت السور (${memorizedPagesSet.size} صفحة محفوظة)`
                : 'علّم السور أو الأجزاء التي تحفظها ليراقب النظام آخر مرة راجعتها'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {hifzTrackers.length > 0 && (
              <button
                type="button"
                onClick={() => void handleStartQuiz(undefined)}
                className="h-8 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  background: 'var(--w-gold-soft)',
                  border: '1px solid var(--w-gold-border)',
                  color: 'var(--w-gold-ink)',
                }}
              >
                <ClipboardCheck size={14} strokeWidth={1.75} />
                <span>اختبر حفظي</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setAddSheetOpen(true)}
              className="h-8 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              style={{
                background: 'var(--w-surface-inset)',
                border: '1px solid var(--w-border)',
                color: 'var(--w-text)',
              }}
            >
              <Plus size={14} strokeWidth={2} />
              <span>إضافة محفوظ</span>
            </button>
          </div>
        </div>

        {/* Empty State: 1-Tap Preset Onboarding (No forced Juz 1!) */}
        {hifzTrackers.length === 0 ? (
          <div className="worship-inset rounded-2xl p-4 space-y-3">
            <div className="text-xs font-bold" style={{ color: 'var(--w-text-secondary)' }}>
              إضافة سريعة لما تحفظه حالياً بضغطة واحدة:
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="small" onClick={() => void handleQuickPresetAdd(JUZ_30_SURAHS, 'جزء عمّ (30)')}>
                + جزء عمّ (30)
              </Button>
              <Button size="small" onClick={() => void handleQuickPresetAdd(JUZ_29_SURAHS, 'جزء تبارك (29)')}>
                + جزء تبارك (29)
              </Button>
              <Button size="small" onClick={() => void handleQuickPresetAdd(JUZ_28_SURAHS, 'جزء قد سمع (28)')}>
                + جزء قد سمع (28)
              </Button>
              <Button size="small" onClick={() => void handleQuickPresetAdd([18], 'سورة الكهف')}>
                + سورة الكهف
              </Button>
              <Button size="small" onClick={() => void handleQuickPresetAdd([67], 'سورة الملك')}>
                + سورة الملك
              </Button>
              <Button size="small" onClick={() => void handleQuickPresetAdd([36], 'سورة يس')}>
                + سورة يس
              </Button>
              <Button type="primary" size="small" onClick={() => setAddSheetOpen(true)}>
                + اختيار سور أو آيات محددة
              </Button>
            </div>
          </div>
        ) : (
          <>
            <Segmented
              block
              value={vaultView}
              onChange={(v) => setVaultView(v as 'radar' | 'juz')}
              options={[
                { value: 'radar', label: `السور الأقدم مراجعة (${staleSegments.length})` },
                { value: 'juz', label: 'خريطة الأجزاء (30)' },
              ]}
            />

            {vaultView === 'radar' ? (
              <div className="space-y-2">
                {visibleStaleList.map((seg) => {
                  const isOld = seg.daysSinceReview >= 7 || seg.statusTone === 'due';
                  return (
                    <div
                      key={seg.tracker.id}
                      className="rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5"
                      style={{
                        background: isOld ? 'var(--w-gold-soft)' : 'var(--w-surface-inset)',
                        border: `1px solid ${isOld ? 'var(--w-gold-border)' : 'var(--w-border)'}`,
                      }}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-black" style={{ color: 'var(--w-text)' }}>
                            {seg.rangeLabel}
                          </span>
                          <span className="text-[11px] font-mono" style={{ color: 'var(--w-text-muted)' }}>
                            الجزء {seg.juzNumber}
                          </span>
                        </div>
                        <div
                          className="text-xs font-semibold inline-flex items-center gap-1"
                          style={{
                            color: isOld ? 'var(--w-gold-ink)' : 'var(--w-emerald-ink)',
                          }}
                        >
                          <Clock size={12} strokeWidth={1.75} />
                          <span>{formatDaysAgoLabel(seg.daysSinceReview)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleStartQuiz(undefined, seg.tracker)}
                          className="h-8 px-2.5 rounded-xl text-xs font-bold cursor-pointer"
                          style={{
                            background: 'var(--w-surface)',
                            border: '1px solid var(--w-border)',
                            color: 'var(--w-text-secondary)',
                          }}
                        >
                          اختبرني
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await onRateReview(seg.tracker.id, 'solid');
                            message.success(`تقبّل الله! تم تحديث مراجعة ${seg.rangeLabel}`);
                          }}
                          className="worship-btn-primary h-8 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                        >
                          <Check size={13} strokeWidth={2} />
                          <span>راجعتها</span>
                        </button>
                      </div>
                    </div>
                  );
                })}

                {staleSegments.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setShowAllStale((v) => !v)}
                    className="w-full py-2 rounded-xl text-xs font-bold cursor-pointer"
                    style={{
                      background: 'var(--w-surface-inset)',
                      border: '1px solid var(--w-border)',
                      color: 'var(--w-text-secondary)',
                    }}
                  >
                    {showAllStale
                      ? 'عرض الأقدم فقط (5)'
                      : `عرض كل المحفوظات (${staleSegments.length})`}
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {QURAN_JUZ_LIST.map((juz) => {
                  const total = juz.endPage - juz.startPage + 1;
                  let saved = 0;
                  for (let p = juz.startPage; p <= juz.endPage; p++) {
                    if (memorizedPagesSet.has(p)) saved++;
                  }
                  const pct = Math.round((saved / total) * 100);
                  const hasAny = saved > 0;

                  return (
                    <button
                      key={juz.number}
                      type="button"
                      onClick={() => {
                        if (hasAny) {
                          void handleStartQuiz(juz);
                        } else {
                          const surahsInJuz = SURAHS.filter(
                            (s) => s.startPage >= juz.startPage && s.endPage <= juz.endPage
                          ).map((s) => s.number);
                          if (surahsInJuz.length > 0) {
                            void handleQuickPresetAdd(surahsInJuz, `الجزء ${juz.number}`);
                          } else {
                            setAddMode('segment');
                            setNewSurah(juz.startSurah);
                            setFromPage(juz.startPage);
                            setToPage(juz.endPage);
                            setAddSheetOpen(true);
                          }
                        }
                      }}
                      className="rounded-2xl p-2.5 text-start flex flex-col justify-between gap-1 cursor-pointer transition-all active:scale-95"
                      style={{
                        background: pct >= 90
                          ? 'var(--w-emerald-soft)'
                          : hasAny
                            ? 'var(--w-gold-soft)'
                            : 'var(--w-surface-inset)',
                        border: `1px solid ${
                          pct >= 90
                            ? 'var(--w-emerald-border)'
                            : hasAny
                              ? 'var(--w-gold-border)'
                              : 'var(--w-border)'
                        }`,
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-mono font-black" style={{ color: 'var(--w-text)' }}>
                          جزء {juz.number}
                        </span>
                        {pct > 0 && (
                          <span
                            className="text-[10px] font-mono font-bold"
                            style={{ color: pct >= 90 ? 'var(--w-emerald-ink)' : 'var(--w-gold-ink)' }}
                          >
                            {pct}%
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--w-text-muted)' }}>
                        {hasAny ? 'اضغط للاختبار' : '+ إضافة'}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>

      {/* ================= SHEET 1: HALAQAH ASSIGNMENT & SCHEDULE EDITOR ================= */}
      <WorshipBottomSheet
        open={halaqahSheetOpen}
        onClose={() => setHalaqahSheetOpen(false)}
        title="ضبط مواعيد وواجب الحلقة"
        footer={
          <>
            <Button onClick={() => setHalaqahSheetOpen(false)}>إلغاء</Button>
            <Button type="primary" onClick={handleSaveHalaqahPlan}>
              حفظ خطة الحلقة
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {/* 1. Flexible Session Days */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold" style={{ color: 'var(--w-text-secondary)' }}>
              مواعيد الحلقة في الأسبوع (يمكنك اختيار يوم أو يومين أو أكثر)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ARABIC_WEEKDAYS.map((w) => {
                const active = editDays.includes(w.day);
                return (
                  <button
                    key={w.day}
                    type="button"
                    onClick={() => handleToggleWeekday(w.day)}
                    className="h-8 px-3 rounded-xl text-xs font-bold cursor-pointer"
                    style={{
                      background: active ? 'var(--w-emerald)' : 'var(--w-surface-inset)',
                      color: active ? '#ffffff' : 'var(--w-text-secondary)',
                      border: `1px solid ${active ? 'var(--w-emerald)' : 'var(--w-border)'}`,
                    }}
                  >
                    {w.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. New Hifz Section */}
          <div className="worship-inset rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black" style={{ color: 'var(--w-text)' }}>
                ١. الحفظ الجديد لهذه الحلقة
              </span>
              <Switch size="small" checked={enableNewHifz} onChange={setEnableNewHifz} />
            </div>

            {enableNewHifz && (
              <div className="space-y-3">
                <Select
                  showSearch
                  optionFilterProp="label"
                  className="w-full"
                  value={hifzSurah}
                  onChange={handleHifzSurahChange}
                  options={SURAHS.map((s) => ({
                    value: s.number,
                    label: `${s.number}. سورة ${s.name} (${s.ayahs} آية · ص ${s.startPage}–${s.endPage})`,
                  }))}
                />

                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--w-text-muted)' }}>
                    نطاق الآيات
                  </label>
                  <RangePickerSheet
                    label="الآية"
                    min={1}
                    max={selectedHifzSurahMeta.ayahs}
                    from={hifzFromAyah}
                    to={hifzToAyah}
                    onChange={(f, t) => {
                      setHifzFromAyah(f);
                      setHifzToAyah(t);
                    }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold" style={{ color: 'var(--w-text-secondary)' }}>
                    هدف مرات التثبيت قبل الحلقة:
                  </span>
                  <Segmented
                    size="small"
                    value={hifzTargetReps}
                    onChange={(v) => setHifzTargetReps(Number(v))}
                    options={[
                      { value: 3, label: '3 مرات' },
                      { value: 5, label: '5 مرات' },
                      { value: 7, label: '7 مرات' },
                    ]}
                  />
                </div>
              </div>
            )}
          </div>

          {/* 3. Old Revision Section */}
          <div className="worship-inset rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black" style={{ color: 'var(--w-text)' }}>
                ٢. واجب المراجعة مع الشيخ
              </span>
              <Switch size="small" checked={enableRevTask} onChange={setEnableRevTask} />
            </div>

            {enableRevTask && (
              <div className="space-y-2.5">
                <Segmented
                  block
                  size="small"
                  value={revScope}
                  onChange={(v) => setRevScope(v as HalaqahRevisionScope)}
                  options={[
                    { value: 'surah', label: 'سورة' },
                    { value: 'rub', label: 'ربع حزب' },
                    { value: 'juz', label: 'جزء كامل' },
                    { value: 'custom', label: 'مخصص' },
                  ]}
                />

                {revScope === 'surah' && (
                  <Select
                    showSearch
                    optionFilterProp="label"
                    className="w-full"
                    value={revSurahNum}
                    onChange={setRevSurahNum}
                    options={SURAHS.map((s) => ({
                      value: s.number,
                      label: `${s.number}. سورة ${s.name}`,
                    }))}
                  />
                )}

                {(revScope === 'juz' || revScope === 'rub') && (
                  <Select
                    showSearch
                    optionFilterProp="label"
                    className="w-full"
                    value={revJuzNum}
                    onChange={setRevJuzNum}
                    options={QURAN_JUZ_LIST.map((j) => ({
                      value: j.number,
                      label: `الجزء ${j.number}: ${j.name}`,
                    }))}
                  />
                )}

                {revScope === 'rub' && (
                  <Select
                    className="w-full"
                    value={revRubIdx}
                    onChange={setRevRubIdx}
                    options={getRubsForJuz(
                      QURAN_JUZ_LIST.find((j) => j.number === revJuzNum) ?? QURAN_JUZ_LIST[29]
                    ).map((r) => ({
                      value: r.index,
                      label: `الربع ${r.index} (ص ${r.fromPage}–${r.toPage})`,
                    }))}
                  />
                )}

                {revScope === 'custom' && (
                  <Input
                    placeholder="مثال: من سورة الملك إلى نوح، أو أول ربعين من البقرة"
                    value={revCustomText}
                    onChange={(e) => setRevCustomText(e.target.value)}
                  />
                )}
              </div>
            )}
          </div>

          {/* 4. Tajweed & Notes Section */}
          <div className="worship-inset rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black" style={{ color: 'var(--w-text)' }}>
                ٣. درس التجويد وملاحظات الشيخ
              </span>
              <Switch size="small" checked={enableTajweed} onChange={setEnableTajweed} />
            </div>

            {enableTajweed && (
              <div className="space-y-2">
                <Input
                  placeholder="مثال: أحكام المد اللازم / ضبط مخارج القلقلة"
                  value={tajweedTitle}
                  onChange={(e) => setTajweedTitle(e.target.value)}
                />
                <Input
                  placeholder="ملاحظة إضافية (اختياري — مثال: الانتباه للآية 14)"
                  value={tajweedNotes}
                  onChange={(e) => setTajweedNotes(e.target.value)}
                />
              </div>
            )}
          </div>
        </div>
      </WorshipBottomSheet>

      {/* ================= SHEET 2: MUSHAF BOOKMARK JUMP («وصلت لصفحة...») ================= */}
      <WorshipBottomSheet
        open={bookmarkSheetOpen}
        onClose={() => setBookmarkSheetOpen(false)}
        title="تحديث فاصل المصحف"
        footer={
          <>
            <Button onClick={() => setBookmarkSheetOpen(false)}>إلغاء</Button>
            <Button type="primary" onClick={() => void handleConfirmBookmarkJump()}>
              تحديث الفاصل
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold" style={{ color: 'var(--w-text-secondary)' }}>
              اختر رقم الصفحة التي وصلت إليها (١ – ٦٠٤)
            </label>
            <div className="flex items-center gap-2">
              <InputNumber
                min={1}
                max={604}
                value={targetBookmarkPage}
                onChange={(v) => setTargetBookmarkPage(Math.max(1, Math.min(604, Number(v) || 1)))}
                className="w-28"
                size="large"
              />
              <Select
                showSearch
                optionFilterProp="label"
                className="flex-1"
                size="large"
                value={getSurahForPage(targetBookmarkPage).number}
                onChange={(surahNum) => {
                  const s = getSurahByNumber(surahNum);
                  setTargetBookmarkPage(s.startPage);
                }}
                options={SURAHS.map((s) => ({
                  value: s.number,
                  label: `${s.number}. سورة ${s.name} (تبدأ ص ${s.startPage})`,
                }))}
              />
            </div>
          </div>

          {targetBookmarkPage > currentBookmarkPage && (
            <div
              className="rounded-2xl p-3 flex items-center justify-between gap-2"
              style={{ background: 'var(--w-emerald-soft)', border: '1px solid var(--w-emerald-border)' }}
            >
              <span className="text-xs font-bold" style={{ color: 'var(--w-emerald-ink)' }}>
                تسجيل الفرق ({targetBookmarkPage - currentBookmarkPage} صفحة) كتلاوة اليوم تلقائياً
              </span>
              <Switch size="small" checked={logBookmarkDiff} onChange={setLogBookmarkDiff} />
            </div>
          )}
        </div>
      </WorshipBottomSheet>

      {/* ================= SHEET 3: ADD MEMORIZED SURAHS / SEGMENT ================= */}
      <WorshipBottomSheet
        open={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        title="إضافة إلى سجل محفوظاتي"
        footer={
          <>
            <Button onClick={() => setAddSheetOpen(false)}>إلغاء</Button>
            <Button type="primary" onClick={() => void handleSubmitAddMemorized()}>
              إضافة للمحفوظ
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Segmented
            block
            value={addMode}
            onChange={(v) => setAddMode(v as 'multi_surah' | 'segment')}
            options={[
              { value: 'multi_surah', label: 'سور كاملة (سريع)' },
              { value: 'segment', label: 'آيات محددة من سورة' },
            ]}
          />

          {addMode === 'multi_surah' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                <Button size="small" onClick={() => setSelectedBulkSurahs(JUZ_30_SURAHS)}>
                  تحديد جزء عمّ (30)
                </Button>
                <Button size="small" onClick={() => setSelectedBulkSurahs(JUZ_29_SURAHS)}>
                  تحديد جزء تبارك (29)
                </Button>
                <Button size="small" onClick={() => setSelectedBulkSurahs(JUZ_28_SURAHS)}>
                  تحديد جزء قد سمع (28)
                </Button>
              </div>
              <Select
                mode="multiple"
                showSearch
                optionFilterProp="label"
                placeholder="ابحث واختر السور التي تحفظها..."
                className="w-full"
                value={selectedBulkSurahs}
                onChange={setSelectedBulkSurahs}
                options={SURAHS.map((s) => ({
                  value: s.number,
                  label: `${s.number}. سورة ${s.name}`,
                }))}
              />
            </div>
          ) : (
            <div className="space-y-3">
              <Select
                showSearch
                optionFilterProp="label"
                className="w-full"
                value={newSurah}
                onChange={(num) => {
                  const s = getSurahByNumber(num);
                  setNewSurah(num);
                  setFromAyah(1);
                  setToAyah(s.ayahs);
                  setFromPage(s.startPage);
                  setToPage(s.endPage);
                }}
                options={SURAHS.map((s) => ({
                  value: s.number,
                  label: `${s.number}. سورة ${s.name} (${s.ayahs} آية)`,
                }))}
              />
              <RangePickerSheet
                label="الآية"
                min={1}
                max={selectedAddSurahMeta.ayahs}
                from={fromAyah}
                to={toAyah}
                onChange={(f, t) => {
                  setFromAyah(f);
                  setToAyah(t);
                }}
              />
              <RangePickerSheet
                label="صفحة"
                min={selectedAddSurahMeta.startPage}
                max={selectedAddSurahMeta.endPage}
                from={fromPage}
                to={toPage}
                onChange={(f, t) => {
                  setFromPage(f);
                  setToPage(t);
                }}
              />
            </div>
          )}
        </div>
      </WorshipBottomSheet>

      {/* ================= SHEET 4: SELF-QUIZ (RANDOM UTHMANI AYAHS) ================= */}
      <WorshipBottomSheet
        open={quizOpen}
        onClose={() => setQuizOpen(false)}
        title={
          <span className="flex items-center gap-2">
            <ClipboardCheck size={16} style={{ color: 'var(--w-emerald)' }} />
            <span>اختبر حفظك (آيات عشوائية)</span>
          </span>
        }
      >
        {quizDone ? (
          <div className="text-center space-y-4 py-3">
            <div
              className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center"
              style={{ background: 'var(--w-emerald-soft)', color: 'var(--w-emerald)' }}
            >
              <CheckCircle2 size={28} />
            </div>
            <div className="space-y-1">
              <div className="text-lg font-black" style={{ color: 'var(--w-text)' }}>
                أحسنت! أتممت الاختبار
              </div>
              <div className="text-sm font-mono font-bold" style={{ color: 'var(--w-emerald-ink)' }}>
                النتيجة:{' '}
                {quizQuestions.filter((q) => q.answered === 'solid' || q.answered === 'good').length} /{' '}
                {quizQuestions.length}
              </div>
              <p className="text-xs m-0" style={{ color: 'var(--w-text-muted)' }}>
                أي آية ترددت فيها تمت جدولتها تلقائياً لمراجعة الغد.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button size="large" icon={<Shuffle size={14} />} onClick={() => void handleStartQuiz(quizScopeJuz)}>
                اختبار جديد
              </Button>
              <Button type="primary" size="large" onClick={() => setQuizOpen(false)}>
                إغلاق
              </Button>
            </div>
          </div>
        ) : quizQuestions[quizIdx] ? (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap text-xs" style={{ color: 'var(--w-text-muted)' }}>
              <span className="font-bold">
                سؤال {quizIdx + 1} من {quizQuestions.length}
              </span>
              <div className="flex items-center gap-1.5">
                {!quizHideSurah && (
                  <Tag color="green" className="m-0 font-bold">
                    الجزء {quizQuestions[quizIdx].juzNumber} · سورة {quizQuestions[quizIdx].surahName}
                  </Tag>
                )}
                <button
                  type="button"
                  onClick={() => setQuizHideSurah((v) => !v)}
                  className="px-2 py-0.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  style={{
                    background: 'var(--w-surface-inset)',
                    border: '1px solid var(--w-border)',
                    color: 'var(--w-text-secondary)',
                  }}
                >
                  {quizHideSurah ? <Eye size={12} /> : <EyeOff size={12} />}
                  <span>{quizHideSurah ? 'إظهار السورة' : 'إخفاء السورة'}</span>
                </button>
              </div>
            </div>

            {quizLoading ? (
              <div className="worship-inset rounded-2xl p-8 flex flex-col items-center justify-center gap-2">
                <Spin />
                <span className="text-xs" style={{ color: 'var(--w-text-muted)' }}>
                  جاري اختيار آية عشوائية من محفوظك...
                </span>
              </div>
            ) : quizQuestions[quizIdx].realQuestion ? (
              <div className="worship-inset rounded-2xl p-4 space-y-3 text-center">
                <div className="text-[11px] font-bold" style={{ color: 'var(--w-text-muted)' }}>
                  أكمل التلاوة غيباً بعد قوله تعالى:
                </div>
                <div className="dhikr-text text-xl sm:text-2xl font-black leading-loose" style={{ color: 'var(--w-text)' }}>
                  ﴿{quizQuestions[quizIdx].realQuestion!.promptAyah.text}﴾
                </div>
                <div className="text-[11px] font-mono" style={{ color: 'var(--w-text-muted)' }}>
                  الآية {quizQuestions[quizIdx].realQuestion!.promptAyah.numberInSurah} · صفحة {quizQuestions[quizIdx].page}
                </div>

                {quizShowHint && !quizRevealNext && (
                  <div
                    className="rounded-xl p-2.5 text-sm dhikr-text"
                    style={{ background: 'var(--w-gold-soft)', border: '1px solid var(--w-gold-border)', color: 'var(--w-gold-ink)' }}
                  >
                    تلميح: {quizQuestions[quizIdx].realQuestion!.hintWords}
                  </div>
                )}

                {quizRevealNext && (
                  <div
                    className="rounded-xl p-3 space-y-2 text-right"
                    style={{ background: 'var(--w-emerald-soft)', border: '1px solid var(--w-emerald-border)' }}
                  >
                    <div className="text-[11px] font-black" style={{ color: 'var(--w-emerald-ink)' }}>
                      الآيات التالية للتصحيح:
                    </div>
                    {quizQuestions[quizIdx].realQuestion!.nextAyahs.length > 0 ? (
                      quizQuestions[quizIdx].realQuestion!.nextAyahs.map((a) => (
                        <div key={`${a.surahNumber}-${a.numberInSurah}`} className="dhikr-text text-base leading-relaxed" style={{ color: 'var(--w-text)' }}>
                          {a.text}{' '}
                          <span className="text-xs font-mono" style={{ color: 'var(--w-emerald-ink)' }}>
                            ({a.numberInSurah})
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="text-xs" style={{ color: 'var(--w-text-secondary)' }}>
                        هذه آخر آية في صفحة {quizQuestions[quizIdx].page}.
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                  {!quizRevealNext && (
                    <Button
                      size="small"
                      icon={<Lightbulb size={13} />}
                      onClick={() => setQuizShowHint(true)}
                      disabled={quizShowHint}
                    >
                      تلميح
                    </Button>
                  )}
                  <Button
                    size="small"
                    type={quizRevealNext ? 'default' : 'primary'}
                    ghost={!quizRevealNext}
                    icon={quizRevealNext ? <EyeOff size={13} /> : <Eye size={13} />}
                    onClick={() => setQuizRevealNext((v) => !v)}
                  >
                    {quizRevealNext ? 'إخفاء الإجابة' : 'اكشف الآيات التالية'}
                  </Button>
                  <Button size="small" icon={<Shuffle size={13} />} onClick={() => void handleDrawAnotherAyah()}>
                    آية أخرى
                  </Button>
                </div>
              </div>
            ) : (
              <div className="worship-inset rounded-2xl p-4 space-y-2 text-center">
                <div className="text-xs font-bold" style={{ color: 'var(--w-text-muted)' }}>
                  سمّع غيباً بدءاً من هذا الموضع:
                </div>
                <div className="dhikr-text text-xl font-black" style={{ color: 'var(--w-text)' }}>
                  ﴿{quizQuestions[quizIdx].fallbackOpening}﴾
                </div>
                <Button size="small" icon={<Shuffle size={13} />} onClick={() => void handleDrawAnotherAyah()}>
                  موضع آخر
                </Button>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <Button size="large" onClick={() => void handleAnswerQuiz('needs_review')}>
                نسيت (غداً)
              </Button>
              <Button size="large" onClick={() => void handleAnswerQuiz('good')}>
                تلجلجت (5 أيام)
              </Button>
              <Button size="large" type="primary" onClick={() => void handleAnswerQuiz('solid')}>
                بإتقان (14 يوم)
              </Button>
            </div>
          </div>
        ) : null}
      </WorshipBottomSheet>
    </div>
  );
};
