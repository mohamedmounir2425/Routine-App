import React, { useMemo, useState } from 'react';
import { Button, Progress, Segmented, Select, Spin, Tag, message } from 'antd';
import {
  Award,
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Eye,
  EyeOff,
  Lightbulb,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  ThumbsUp,
} from 'lucide-react';
import type {
  QuranHifzTracker,
  QuranLog,
  QuranQualityRating,
  WorshipSeason,
  WorshipSettings,
} from '../types';
import { SURAHS, getSurahByNumber } from '../data/surahMeta';
import {
  QURAN_JUZ_LIST,
  getJuzForPage,
  getRubsForJuz,
  type QuranJuzInfo,
  type QuranRubInfo,
} from '../data/quranJuzMeta';
import {
  fetchMushafPageAyahs,
  pickRandomAyahQuestion,
  type RandomQuizQuestion,
} from '../data/quranAyahService';
import { computeSeasonalKhatmaPace } from '../data/worshipCalc';
import { WorshipBottomSheet } from './WorshipBottomSheet';
import { RangePickerSheet } from './RangePickerSheet';
import { IslamicCornerOrnament } from './WorshipIcons';

interface QuranHifzTabProps {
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
  onRecordTilawah: (pagesCount: number) => Promise<void>;
  onUpdateDailyGoal: (pages: number) => Promise<void>;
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

function formatReviewCountdown(nextReviewDate: string, todayStr: string): string {
  const nextMs = Date.parse(`${nextReviewDate}T00:00:00`);
  const todayMs = Date.parse(`${todayStr}T00:00:00`);
  if (Number.isNaN(nextMs) || Number.isNaN(todayMs)) return '';
  const diffDays = Math.round((nextMs - todayMs) / 86_400_000);
  if (diffDays < 0) {
    const abs = Math.abs(diffDays);
    if (abs === 1) return 'متأخرة منذ يوم';
    if (abs === 2) return 'متأخرة منذ يومين';
    return `متأخرة منذ ${abs} أيام`;
  }
  if (diffDays === 0) return 'موعدها اليوم';
  if (diffDays === 1) return 'المراجعة غداً';
  if (diffDays === 2) return 'المراجعة بعد يومين';
  return `المراجعة بعد ${diffDays} أيام`;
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
  onRecordTilawah,
  onUpdateDailyGoal,
}) => {
  const [mapMode, setMapMode] = useState<'rub' | 'juz' | 'surah'>('rub');
  const [mapFilter, setMapFilter] = useState<'all' | 'due' | 'mastered' | 'unmemorized'>('all');
  const [activeJuzNum, setActiveJuzNum] = useState<number>(() => {
    const firstTracker = hifzTrackers[0];
    return firstTracker ? getJuzForPage(firstTracker.fromPage).number : 1;
  });
  const [mapSurahNum, setMapSurahNum] = useState<number>(hifzTrackers[0]?.surahNumber ?? 2);

  // Flexible Revision Sheet (Rub / Surah / Full Juz)
  const [reviewSheetOpen, setReviewSheetOpen] = useState(false);
  const [reviewScope, setReviewScope] = useState<'juz' | 'surah' | 'rub'>('juz');
  const [reviewJuzNum, setReviewJuzNum] = useState<number>(1);
  const [reviewSurahNum, setReviewSurahNum] = useState<number>(2);
  const [reviewRubIdx, setReviewRubIdx] = useState<number>(1);

  // Self-Quiz Sheet (Real Random Uthmani Ayahs)
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizScopeJuz, setQuizScopeJuz] = useState<QuranJuzInfo | undefined>(undefined);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizDone, setQuizDone] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizShowHint, setQuizShowHint] = useState(false);
  const [quizRevealNext, setQuizRevealNext] = useState(false);
  const [quizHideSurah, setQuizHideSurah] = useState(false);

  // Custom Add Hifz Sheet
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [newSurah, setNewSurah] = useState<number>(2);
  const [fromAyah, setFromAyah] = useState<number>(1);
  const [toAyah, setToAyah] = useState<number>(16);
  const [fromPage, setFromPage] = useState<number>(2);
  const [toPage, setToPage] = useState<number>(3);

  const selectedAddSurah = useMemo(() => getSurahByNumber(newSurah), [newSurah]);
  const currentBookmarkJuz = useMemo(() => getJuzForPage(settings.quranCurrentPage), [settings.quranCurrentPage]);
  const currentBookmarkSurah = useMemo(() => getSurahByNumber(settings.quranCurrentSurah), [settings.quranCurrentSurah]);
  const activeJuz: QuranJuzInfo = useMemo(
    () => QURAN_JUZ_LIST.find((j) => j.number === activeJuzNum) ?? QURAN_JUZ_LIST[0],
    [activeJuzNum]
  );

  // Overall Mushaf memorized pages set (1..604)
  const { masteredPages, duePages, memorizedPagesSet } = useMemo(() => {
    const mastered = new Set<number>();
    const due = new Set<number>();
    for (const t of hifzTrackers) {
      const isDue = t.nextReviewDate <= todayStr || t.strengthLevel <= 2;
      for (let p = t.fromPage; p <= t.toPage; p++) {
        if (isDue) due.add(p);
        else mastered.add(p);
      }
    }
    const all = new Set([...mastered, ...due]);
    return { masteredPages: mastered, duePages: due, memorizedPagesSet: all };
  }, [hifzTrackers, todayStr]);

  const overallMushafPct = Math.round((memorizedPagesSet.size / 604) * 100);

  // Track 1 (Sabaq — New Hifz): Find the first partially memorized or next unmemorized Rub in activeJuz
  const activeRubs = useMemo(() => getRubsForJuz(activeJuz), [activeJuz]);
  const suggestedNextRub = useMemo(() => {
    for (const rub of activeRubs) {
      let count = 0;
      const total = rub.toPage - rub.fromPage + 1;
      for (let p = rub.fromPage; p <= rub.toPage; p++) {
        if (memorizedPagesSet.has(p)) count++;
      }
      if (count < total) return rub;
    }
    return activeRubs[0];
  }, [activeRubs, memorizedPagesSet]);

  // Track 2 (Sabqi — Recent/Due Revision)
  const dueTrackers = useMemo(() => {
    return [...hifzTrackers]
      .filter((t) => t.nextReviewDate <= todayStr)
      .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));
  }, [hifzTrackers, todayStr]);

  const featuredReview = dueTrackers[0] ?? hifzTrackers[0] ?? null;

  const getOpeningForTracker = (tracker: QuranHifzTracker): string => {
    const juz = getJuzForPage(tracker.fromPage);
    const rubs = getRubsForJuz(juz);
    const match = rubs.find((r) => tracker.fromPage >= r.fromPage && tracker.fromPage <= r.toPage);
    return match?.opening ?? juz.opening;
  };

  // Surah mastery cells
  const mapSurah = useMemo(() => getSurahByNumber(mapSurahNum), [mapSurahNum]);
  const surahPageCells = useMemo(() => {
    const cells: Array<{ page: number; state: 'mastered' | 'due' | 'upcoming' }> = [];
    for (let p = mapSurah.startPage; p <= mapSurah.endPage; p++) {
      if (duePages.has(p)) cells.push({ page: p, state: 'due' });
      else if (masteredPages.has(p)) cells.push({ page: p, state: 'mastered' });
      else cells.push({ page: p, state: 'upcoming' });
    }
    return cells;
  }, [mapSurah, masteredPages, duePages]);

  const todayTilawahPages = useMemo(() => {
    return quranLogs
      .filter((q) => q.logDate === todayStr && q.activityType === 'tilawah')
      .reduce((sum, q) => sum + (q.pagesCount || 0), 0);
  }, [quranLogs, todayStr]);

  const seasonalPace = useMemo(() => {
    if (!activeSeason) return null;
    return computeSeasonalKhatmaPace(activeSeason, quranLogs, todayStr);
  }, [activeSeason, quranLogs, todayStr]);

  // Handlers
  const handleRate = async (tracker: QuranHifzTracker, rating: QuranQualityRating) => {
    await onRateReview(tracker.id, rating);
    const label =
      rating === 'needs_review'
        ? 'يحتاج تثبيت — المراجعة القادمة غداً'
        : rating === 'good'
          ? 'جيد — المراجعة القادمة بعد 5 أيام'
          : 'متقن تماماً — المراجعة القادمة بعد 14 يوماً';
    message.success(`تم تسجيل مراجعة سورة ${getSurahByNumber(tracker.surahNumber).name}: ${label}`);
  };

  const handleSaveSinglePage = async (rub: QuranRubInfo, page: number) => {
    if (memorizedPagesSet.has(page)) {
      message.info(`صفحة ${page} مسجلة في حفظك بالفعل`);
      return;
    }
    await onAddHifz({
      surahNumber: rub.surahNumber,
      fromAyah: rub.fromAyah,
      toAyah: rub.toAyah,
      fromPage: page,
      toPage: page,
    });
    message.success(`تم تسجيل حفظ صفحة ${page} (سورة ${getSurahByNumber(rub.surahNumber).name})`);
  };

  const handleSaveFullRub = async (rub: QuranRubInfo) => {
    await onAddHifz({
      surahNumber: rub.surahNumber,
      fromAyah: rub.fromAyah,
      toAyah: rub.toAyah,
      fromPage: rub.fromPage,
      toPage: rub.toPage,
    });
    message.success(`تم تسجيل حفظ الربع ${rub.index} كاملاً (سورة ${getSurahByNumber(rub.surahNumber).name})`);
  };

  const handleConfirmBatchReview = async (rating: QuranQualityRating) => {
    let matchingIds: string[] = [];
    let label = '';
    let pagesCount = 4;
    let surahNumber: number | undefined;

    if (reviewScope === 'juz') {
      const juz = QURAN_JUZ_LIST.find((j) => j.number === reviewJuzNum) ?? QURAN_JUZ_LIST[0];
      matchingIds = hifzTrackers
        .filter((t) => t.fromPage >= juz.startPage && t.fromPage <= juz.endPage)
        .map((t) => t.id);
      label = `مراجعة الجزء ${juz.number} (${juz.name})`;
      pagesCount = 20;
      surahNumber = juz.startSurah;
    } else if (reviewScope === 'surah') {
      const surah = getSurahByNumber(reviewSurahNum);
      matchingIds = hifzTrackers.filter((t) => t.surahNumber === surah.number).map((t) => t.id);
      label = `مراجعة سورة ${surah.name}`;
      pagesCount = Math.max(1, surah.endPage - surah.startPage + 1);
      surahNumber = surah.number;
    } else {
      const juz = QURAN_JUZ_LIST.find((j) => j.number === reviewJuzNum) ?? QURAN_JUZ_LIST[0];
      const rub = getRubsForJuz(juz).find((r) => r.index === reviewRubIdx) ?? getRubsForJuz(juz)[0];
      matchingIds = hifzTrackers
        .filter((t) => t.fromPage >= rub.fromPage && t.fromPage <= rub.toPage)
        .map((t) => t.id);
      label = `مراجعة الربع ${rub.index} من الجزء ${juz.number} (سورة ${getSurahByNumber(rub.surahNumber).name})`;
      pagesCount = Math.max(1, rub.toPage - rub.fromPage + 1);
      surahNumber = rub.surahNumber;
    }

    if (onBatchReview) {
      await onBatchReview({ trackerIds: matchingIds, rating, label, pagesCount, surahNumber });
    }
    setReviewSheetOpen(false);
    message.success(`تم تسجيل ${label} وتحديث جدول المراجعة بنجاح`);
  };

  const loadRealAyahForQuestion = async (
    q: QuizQuestion,
    excludeKey?: string
  ): Promise<QuizQuestion> => {
    const ayahs = await fetchMushafPageAyahs(q.page);
    if (!ayahs) {
      return { ...q, realQuestion: null, offlineFallback: true };
    }
    const picked = pickRandomAyahQuestion(ayahs, excludeKey);
    if (!picked) {
      return { ...q, realQuestion: null, offlineFallback: true };
    }
    return {
      ...q,
      surahName: picked.promptAyah.surahName || q.surahName,
      realQuestion: picked,
      offlineFallback: false,
    };
  };

  // Start Self-Quiz from real random memorized pages (filtered by onlyJuz if provided)
  const handleStartQuiz = async (onlyJuz?: QuranJuzInfo) => {
    let pool = hifzTrackers;
    if (onlyJuz) {
      const inJuz = hifzTrackers.filter(
        (t) => t.fromPage >= onlyJuz.startPage && t.fromPage <= onlyJuz.endPage
      );
      if (inJuz.length > 0) pool = inJuz;
    }
    if (pool.length === 0) {
      message.info('سجّل أول ربع أو صفحة في حفظك أولاً لتبدأ الاختبار الذاتي');
      return;
    }

    // Build all (tracker, page) pairs so even a single Rub' with 2-3 pages gives varied random ayahs
    const pagePairs: Array<{ tracker: QuranHifzTracker; page: number }> = [];
    for (const tracker of pool) {
      for (let p = tracker.fromPage; p <= tracker.toPage; p++) {
        pagePairs.push({ tracker, page: p });
      }
    }

    const pickedPairs: Array<{ tracker: QuranHifzTracker; page: number }> = [];
    const shuffled = [...pagePairs].sort(() => Math.random() - 0.5);
    const targetCount = Math.min(5, Math.max(3, shuffled.length));
    for (let i = 0; i < targetCount; i++) {
      pickedPairs.push(shuffled[i % shuffled.length]);
    }

    const baseQuestions: QuizQuestion[] = pickedPairs.map(({ tracker, page }) => ({
      tracker,
      page,
      surahName: getSurahByNumber(tracker.surahNumber).name,
      juzNumber: getJuzForPage(page).number,
      fallbackOpening: getOpeningForTracker(tracker),
    }));

    setQuizScopeJuz(onlyJuz);
    setQuizQuestions(baseQuestions);
    setQuizIdx(0);
    setQuizDone(false);
    setQuizShowHint(false);
    setQuizRevealNext(false);
    setQuizOpen(true);
    setQuizLoading(true);

    const hydratedFirst = await loadRealAyahForQuestion(baseQuestions[0]);
    setQuizQuestions((prev) => prev.map((item, i) => (i === 0 ? hydratedFirst : item)));
    setQuizLoading(false);
  };

  const handleDrawAnotherAyah = async () => {
    const current = quizQuestions[quizIdx];
    if (!current) return;
    setQuizLoading(true);
    setQuizShowHint(false);
    setQuizRevealNext(false);

    // Pick another random page from the same scope if available
    let pool = hifzTrackers;
    if (quizScopeJuz) {
      const inJuz = hifzTrackers.filter(
        (t) => t.fromPage >= quizScopeJuz.startPage && t.fromPage <= quizScopeJuz.endPage
      );
      if (inJuz.length > 0) pool = inJuz;
    }
    const pagePairs: Array<{ tracker: QuranHifzTracker; page: number }> = [];
    for (const tracker of pool) {
      for (let p = tracker.fromPage; p <= tracker.toPage; p++) {
        pagePairs.push({ tracker, page: p });
      }
    }
    const chosen = pagePairs[Math.floor(Math.random() * pagePairs.length)] ?? {
      tracker: current.tracker,
      page: current.page,
    };
    const prevKey = current.realQuestion
      ? `${current.realQuestion.promptAyah.surahNumber}:${current.realQuestion.promptAyah.numberInSurah}`
      : undefined;

    const freshBase: QuizQuestion = {
      tracker: chosen.tracker,
      page: chosen.page,
      surahName: getSurahByNumber(chosen.tracker.surahNumber).name,
      juzNumber: getJuzForPage(chosen.page).number,
      fallbackOpening: getOpeningForTracker(chosen.tracker),
    };
    const hydrated = await loadRealAyahForQuestion(freshBase, prevKey);
    setQuizQuestions((prev) => prev.map((item, i) => (i === quizIdx ? hydrated : item)));
    setQuizLoading(false);
  };

  const handleAnswerQuiz = async (rating: QuranQualityRating) => {
    const current = quizQuestions[quizIdx];
    if (!current) return;
    await onRateReview(current.tracker.id, rating);

    const nextQuestions = quizQuestions.map((q, i) =>
      i === quizIdx ? { ...q, answered: rating } : q
    );
    setQuizQuestions(nextQuestions);
    setQuizShowHint(false);
    setQuizRevealNext(false);

    if (quizIdx < nextQuestions.length - 1) {
      const nextIndex = quizIdx + 1;
      setQuizIdx(nextIndex);
      const nextItem = nextQuestions[nextIndex];
      if (!nextItem.realQuestion && !nextItem.offlineFallback) {
        setQuizLoading(true);
        const prevKey = current.realQuestion
          ? `${current.realQuestion.promptAyah.surahNumber}:${current.realQuestion.promptAyah.numberInSurah}`
          : undefined;
        const hydrated = await loadRealAyahForQuestion(nextItem, prevKey);
        setQuizQuestions((prev) => prev.map((item, i) => (i === nextIndex ? hydrated : item)));
        setQuizLoading(false);
      }
    } else {
      setQuizDone(true);
    }
  };

  const handleSurahSelectForAdd = (num: number) => {
    setNewSurah(num);
    const info = getSurahByNumber(num);
    setFromAyah(1);
    setToAyah(Math.min(info.ayahs, 15));
    setFromPage(info.startPage);
    setToPage(Math.min(info.endPage, info.startPage + 1));
  };

  const handleSubmitHifz = async () => {
    await onAddHifz({
      surahNumber: newSurah,
      fromAyah,
      toAyah,
      fromPage,
      toPage,
    });
    setActiveJuzNum(getJuzForPage(fromPage).number);
    setAddSheetOpen(false);
    message.success(`تم تسجيل حفظ جديد في سورة ${getSurahByNumber(newSurah).name}`);
  };

  const dailyGoal = seasonalPace ? Math.max(1, seasonalPace.pagesPerDayNeeded) : settings.quranDailyGoalPages;

  const renderRubCard = (rub: QuranRubInfo) => {
    const surahName = getSurahByNumber(rub.surahNumber).name;
    const pages: number[] = [];
    for (let p = rub.fromPage; p <= rub.toPage; p++) pages.push(p);
    const savedCount = pages.filter((p) => memorizedPagesSet.has(p)).length;
    const hasDue = pages.some((p) => duePages.has(p));
    const isComplete = savedCount === pages.length;

    // Find earliest nextReviewDate among trackers overlapping this Rub'
    const overlappingTrackers = hifzTrackers.filter(
      (t) => t.fromPage <= rub.toPage && t.toPage >= rub.fromPage
    );
    const earliestReviewDate = overlappingTrackers
      .map((t) => t.nextReviewDate)
      .sort()[0];
    const reviewCountdown = earliestReviewDate
      ? formatReviewCountdown(earliestReviewDate, todayStr)
      : '';

    return (
      <div
        key={`${activeJuz.number}-${rub.index}`}
        className="worship-inset rounded-2xl p-3.5 space-y-2.5"
        style={{
          borderColor: isComplete && !hasDue
            ? 'var(--w-emerald-border)'
            : hasDue || savedCount > 0
              ? 'var(--w-gold-border)'
              : 'var(--w-border)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-black" style={{ color: 'var(--w-text)' }}>
              الربع {rub.index}
            </span>
            <Tag color="green" className="m-0 text-[11px] font-bold">
              سورة {surahName}
            </Tag>
          </div>
          <Tag
            color={isComplete && !hasDue ? 'success' : hasDue ? 'gold' : savedCount > 0 ? 'orange' : 'default'}
            className="m-0 text-[10px] font-bold"
          >
            {hasDue
              ? `يحتاج مراجعة · ${reviewCountdown || 'اليوم'}`
              : isComplete
                ? `متقن · ${reviewCountdown || 'قريباً'}`
                : savedCount > 0
                  ? `قيد الحفظ (${savedCount}/${pages.length})`
                  : `ص ${rub.fromPage}–${rub.toPage}`}
          </Tag>
        </div>

        <p className="dhikr-text text-sm sm:text-base text-right m-0" style={{ color: 'var(--w-text)' }}>
          ﴿{rub.opening}﴾
        </p>

        {/* Individual Page Pills + Save Full Rub Button */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {pages.map((p) => {
              const saved = memorizedPagesSet.has(p);
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => void handleSaveSinglePage(rub, p)}
                  className="min-h-[32px] px-2.5 py-1 rounded-xl text-[11px] font-mono font-bold flex items-center gap-1 cursor-pointer active:scale-95 transition-all"
                  style={{
                    background: saved ? 'var(--w-emerald-soft)' : 'var(--w-surface)',
                    border: `1px solid ${saved ? 'var(--w-emerald-border)' : 'var(--w-border-strong)'}`,
                    color: saved ? 'var(--w-emerald-ink)' : 'var(--w-text-secondary)',
                  }}
                >
                  {saved && <Check size={11} strokeWidth={3} />}
                  <span>ص {p}</span>
                </button>
              );
            })}
          </div>

          {!isComplete && (
            <Button size="small" type="primary" ghost onClick={() => void handleSaveFullRub(rub)}>
              حفظت الربع كاملاً
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* 1. DAILY 3-TRACK FLOW (Sabaq · Sabqi · Manzil + Tilawah) */}
      <div
        className="worship-card relative overflow-hidden rounded-3xl p-4 sm:p-5 space-y-3.5"
        style={{ borderColor: 'var(--w-emerald-border)' }}
      >
        <IslamicCornerOrnament className="w-20 h-20 absolute -top-2 -left-2 pointer-events-none opacity-25" />

        <div className="flex flex-wrap items-center justify-between gap-2 relative z-10">
          <div className="flex items-center gap-2">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: 'var(--w-emerald-soft)', color: 'var(--w-emerald)' }}
            >
              <Compass size={18} />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black m-0" style={{ color: 'var(--w-text)' }}>
                وردك اليومي (جديد · قريب · بعيد)
              </h2>
              <p className="text-[11px] m-0" style={{ color: 'var(--w-text-muted)' }}>
                الجزء {currentBookmarkJuz.number} ({currentBookmarkJuz.name}) · سورة {currentBookmarkSurah.name} · ص {settings.quranCurrentPage}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button size="small" icon={<ClipboardCheck size={14} />} onClick={() => handleStartQuiz()}>
              اختبر حفظي
            </Button>
            <Button size="small" type="primary" ghost onClick={() => setReviewSheetOpen(true)}>
              سجّل مراجعة
            </Button>
          </div>
        </div>

        {/* Track 1: Sabaq (Current Active Rub with 1-page or full-Rub logging) */}
        <div className="space-y-1.5 relative z-10">
          <div className="text-[11px] font-black px-1 flex items-center justify-between" style={{ color: 'var(--w-emerald-ink)' }}>
            <span>1. الحفظ الجديد (السباق) — الجزء {activeJuz.number} ({activeJuz.name})</span>
          </div>
          {renderRubCard(suggestedNextRub)}
        </div>

        {/* Track 2: Sabqi (Due / Recent Revision) */}
        {featuredReview && (
          <div
            className="rounded-2xl p-3.5 space-y-2.5 relative z-10"
            style={{ background: 'var(--w-gold-soft)', border: '1px solid var(--w-gold-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black flex items-center gap-1.5" style={{ color: 'var(--w-gold-ink)' }}>
                <Sparkles size={14} />
                <span>
                  2. مراجعة اليوم ({dueTrackers.length > 0 ? `${dueTrackers.length} مستحقة الآن` : 'لا توجد متأخرات'})
                </span>
              </span>
              <span className="text-[11px] font-bold" style={{ color: 'var(--w-gold-ink)' }}>
                {formatReviewCountdown(featuredReview.nextReviewDate, todayStr)} · ص {featuredReview.fromPage}–{featuredReview.toPage}
              </span>
            </div>

            <div>
              <div className="text-xs sm:text-sm font-black" style={{ color: 'var(--w-text)' }}>
                سورة {getSurahByNumber(featuredReview.surahNumber).name} (الآيات {featuredReview.fromAyah}–{featuredReview.toAyah})
              </div>
              <div className="dhikr-text text-sm text-right mt-0.5 opacity-90" style={{ color: 'var(--w-text-secondary)' }}>
                ﴿{getOpeningForTracker(featuredReview)}﴾
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleRate(featuredReview, 'needs_review')}
                className="min-h-[46px] p-2 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-95"
                style={{ background: 'var(--w-surface)', border: '1px solid var(--w-border-strong)', color: 'var(--w-text)' }}
              >
                <RotateCcw size={13} />
                <span className="text-[11px] font-black">ضعيف (غداً)</span>
              </button>
              <button
                type="button"
                onClick={() => handleRate(featuredReview, 'good')}
                className="min-h-[46px] p-2 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-95"
                style={{ background: 'var(--w-surface)', border: '1px solid var(--w-gold-border)', color: 'var(--w-gold-ink)' }}
              >
                <ThumbsUp size={13} />
                <span className="text-[11px] font-black">جيد (5 أيام)</span>
              </button>
              <button
                type="button"
                onClick={() => handleRate(featuredReview, 'solid')}
                className="min-h-[46px] p-2 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-95"
                style={{ background: 'var(--w-emerald)', color: 'var(--text-on-accent)' }}
              >
                <Award size={13} />
                <span className="text-[11px] font-black">متقن (14 يوماً)</span>
              </button>
            </div>
          </div>
        )}

        {/* Daily Tilawah Compact Strip */}
        <div className="worship-inset rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 relative z-10">
          <div className="flex items-center gap-2 text-xs">
            <BookMarked size={15} style={{ color: 'var(--w-gold)' }} />
            <span style={{ color: 'var(--w-text-secondary)' }}>
              التلاوة اليوم: <strong className="font-mono" style={{ color: 'var(--w-text)' }}>{todayTilawahPages}/{dailyGoal} ص</strong>
            </span>
            {!seasonalPace && (
              <Select
                size="small"
                value={settings.quranDailyGoalPages}
                onChange={onUpdateDailyGoal}
                options={[2, 4, 5, 10, 20, 40].map((n) => ({ value: n, label: `${n} ص` }))}
              />
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <Button size="small" onClick={() => onRecordTilawah(1)}>+1 ص</Button>
            <Button size="small" type="primary" onClick={() => onRecordTilawah(Math.max(1, Math.min(4, dailyGoal)))}>
              + أتممت وردي
            </Button>
          </div>
        </div>
      </div>

      {/* 2. MUSHAF MAP — 3 VIEWS: بالأرباع | بالأجزاء (30) | بالسورة (All with Surah Names!) */}
      <div className="worship-card rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black m-0" style={{ color: 'var(--w-text)' }}>
              خريطة المصحف والحفظ ({overallMushafPct}%)
            </h3>
            <p className="text-[11px] m-0" style={{ color: 'var(--w-text-muted)' }}>
              حفظت {memorizedPagesSet.size} من 604 صفحة
            </p>
          </div>

          <Segmented
            size="small"
            value={mapMode}
            onChange={(v) => setMapMode(v as 'rub' | 'juz' | 'surah')}
            options={[
              { value: 'rub', label: 'بالأرباع' },
              { value: 'juz', label: 'بالأجزاء (30)' },
              { value: 'surah', label: 'بالسورة' },
            ]}
          />
        </div>

        <Progress
          percent={overallMushafPct}
          showInfo={false}
          strokeColor="var(--w-emerald)"
          railColor="var(--w-ring-track)"
          size="small"
        />

        {/* Clear Filter Bar for Map & Due Reviews */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all' as const, label: 'الكل' },
            { id: 'due' as const, label: `يحتاج مراجعة (${dueTrackers.length})` },
            { id: 'mastered' as const, label: 'متقن' },
            { id: 'unmemorized' as const, label: 'لم يُحفظ بعد' },
          ].map((f) => {
            const active = mapFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setMapFilter(f.id)}
                className="px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer transition-all active:scale-95"
                style={{
                  background: active
                    ? f.id === 'due'
                      ? 'var(--w-gold)'
                      : 'var(--w-emerald)'
                    : 'var(--w-surface-inset)',
                  color: active ? 'var(--text-on-accent)' : 'var(--w-text-secondary)',
                  border: `1px solid ${active ? 'transparent' : 'var(--w-border)'}`,
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* When "يحتاج مراجعة" filter is active, show ALL due items across the whole Mushaf with 1-tap review */}
        {mapFilter === 'due' ? (
          dueTrackers.length === 0 ? (
            <div className="worship-inset rounded-2xl p-6 text-center space-y-1.5">
              <CheckCircle2 size={28} className="mx-auto" style={{ color: 'var(--w-emerald)' }} />
              <div className="text-sm font-black" style={{ color: 'var(--w-text)' }}>
                ما شاء الله! لا توجد مراجعات متأخرة اليوم
              </div>
              <p className="text-xs m-0" style={{ color: 'var(--w-text-muted)' }}>
                كل محفوظك متقن حالياً، وسيظهر هنا تلقائياً عند حلول موعد مراجعته القادم.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {dueTrackers.map((t) => {
                const surahName = getSurahByNumber(t.surahNumber).name;
                const juz = getJuzForPage(t.fromPage);
                return (
                  <div
                    key={t.id}
                    className="worship-inset rounded-2xl p-3.5 space-y-2.5"
                    style={{ borderColor: 'var(--w-gold-border)' }}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black" style={{ color: 'var(--w-text)' }}>
                          سورة {surahName}
                        </span>
                        <Tag color="green" className="m-0 text-[10px] font-bold">
                          الجزء {juz.number}
                        </Tag>
                        <span className="text-[11px] font-mono" style={{ color: 'var(--w-text-muted)' }}>
                          ص {t.fromPage}–{t.toPage}
                        </span>
                      </div>
                      <Tag color="gold" className="m-0 text-[10px] font-bold">
                        {formatReviewCountdown(t.nextReviewDate, todayStr)}
                      </Tag>
                    </div>
                    <div className="dhikr-text text-sm text-right opacity-90" style={{ color: 'var(--w-text-secondary)' }}>
                      ﴿{getOpeningForTracker(t)}﴾
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <Button size="small" onClick={() => void handleRate(t, 'needs_review')}>
                        تثبيت (غداً)
                      </Button>
                      <Button size="small" onClick={() => void handleRate(t, 'good')}>
                        جيد (5 أيام)
                      </Button>
                      <Button size="small" type="primary" onClick={() => void handleRate(t, 'solid')}>
                        متقن (14 يوم)
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : mapMode === 'rub' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Select
                showSearch
                optionFilterProp="label"
                className="flex-1"
                value={activeJuzNum}
                onChange={setActiveJuzNum}
                options={QURAN_JUZ_LIST.map((j) => ({
                  value: j.number,
                  label: `الجزء ${j.number}: ${j.name} — سورة ${getSurahByNumber(j.startSurah).name}`,
                }))}
              />
              <Button icon={<ClipboardCheck size={14} />} onClick={() => void handleStartQuiz(activeJuz)}>
                اختبار الجزء
              </Button>
            </div>

            {(() => {
              const filteredRubs = activeRubs.filter((rub) => {
                if (mapFilter === 'all') return true;
                const pages: number[] = [];
                for (let p = rub.fromPage; p <= rub.toPage; p++) pages.push(p);
                const savedCount = pages.filter((p) => memorizedPagesSet.has(p)).length;
                const hasDue = pages.some((p) => duePages.has(p));
                const isComplete = savedCount === pages.length;
                if (mapFilter === 'mastered') return isComplete && !hasDue;
                if (mapFilter === 'unmemorized') return savedCount === 0;
                return true;
              });
              if (filteredRubs.length === 0) {
                return (
                  <div className="worship-inset rounded-2xl p-5 text-center text-xs" style={{ color: 'var(--w-text-muted)' }}>
                    لا توجد أرباع مطابقة لهذا الفلتر في الجزء {activeJuz.number}.
                  </div>
                );
              }
              return <div className="space-y-2.5">{filteredRubs.map(renderRubCard)}</div>;
            })()}
          </div>
        )}

        {mapFilter !== 'due' && mapMode === 'juz' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {QURAN_JUZ_LIST.filter((juz) => {
              if (mapFilter === 'all') return true;
              const total = juz.endPage - juz.startPage + 1;
              let mastered = 0;
              let due = 0;
              for (let p = juz.startPage; p <= juz.endPage; p++) {
                if (duePages.has(p)) due++;
                else if (masteredPages.has(p)) mastered++;
              }
              const pct = Math.round(((mastered + due) / total) * 100);
              if (mapFilter === 'mastered') return pct >= 90 && due === 0;
              if (mapFilter === 'unmemorized') return pct === 0;
              return true;
            }).map((juz) => {
              const startSurahName = getSurahByNumber(juz.startSurah).name;
              const total = juz.endPage - juz.startPage + 1;
              let mastered = 0;
              let due = 0;
              for (let p = juz.startPage; p <= juz.endPage; p++) {
                if (duePages.has(p)) due++;
                else if (masteredPages.has(p)) mastered++;
              }
              const pct = Math.round(((mastered + due) / total) * 100);
              const isMastered = pct >= 90 && due === 0;
              const hasDue = due > 0;

              return (
                <button
                  key={juz.number}
                  type="button"
                  onClick={() => {
                    setActiveJuzNum(juz.number);
                    setMapMode('rub');
                  }}
                  className="rounded-2xl p-3 text-start flex flex-col justify-between gap-1 cursor-pointer transition-all active:scale-95"
                  style={{
                    background: isMastered
                      ? 'var(--w-emerald-soft)'
                      : hasDue
                        ? 'var(--w-gold-soft)'
                        : 'var(--w-surface-inset)',
                    border: `1px solid ${
                      isMastered
                        ? 'var(--w-emerald-border)'
                        : hasDue
                          ? 'var(--w-gold-border)'
                          : 'var(--w-border)'
                    }`,
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-mono font-black" style={{ color: 'var(--w-text-muted)' }}>
                      الجزء {juz.number}
                    </span>
                    {pct > 0 && (
                      <span
                        className="text-[10px] font-mono font-bold"
                        style={{ color: hasDue ? 'var(--w-gold-ink)' : 'var(--w-emerald-ink)' }}
                      >
                        {pct}%
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-black truncate" style={{ color: 'var(--w-text)' }}>
                    {juz.name}
                  </div>
                  <div className="text-[11px] truncate" style={{ color: 'var(--w-emerald-ink)' }}>
                    سورة {startSurahName}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {mapFilter !== 'due' && mapMode === 'surah' && (
          <div className="space-y-3">
            <Select
              showSearch
              optionFilterProp="label"
              className="w-full"
              value={mapSurahNum}
              onChange={setMapSurahNum}
              options={SURAHS.map((s) => ({
                value: s.number,
                label: `${s.number}. سورة ${s.name} (${s.endPage - s.startPage + 1} صفحة · ${s.ayahs} آية)`,
              }))}
            />
            <div className="grid grid-cols-7 sm:grid-cols-10 gap-1.5">
              {surahPageCells.map((cell) => {
                const style =
                  cell.state === 'mastered'
                    ? { background: 'var(--w-emerald)', color: 'var(--text-on-accent)', border: '1px solid var(--w-emerald)' }
                    : cell.state === 'due'
                      ? { background: 'var(--w-gold)', color: 'var(--text-on-accent)', border: '1px solid var(--w-gold)' }
                      : { background: 'var(--w-surface-inset)', color: 'var(--w-text-muted)', border: '1px solid var(--w-border)' };
                return (
                  <div
                    key={cell.page}
                    className="h-8 rounded-lg flex items-center justify-center text-xs font-mono font-bold"
                    style={style}
                  >
                    {cell.page}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <Button
          type="dashed"
          block
          size="large"
          icon={<Plus size={16} />}
          onClick={() => setAddSheetOpen(true)}
          className="rounded-2xl font-bold"
        >
          تسجيل حفظ مقطع محدد (سورة وآيات)
        </Button>
      </div>

      {/* Flexible Revision Bottom Sheet (Juz / Surah / Rub) */}
      <WorshipBottomSheet
        open={reviewSheetOpen}
        onClose={() => setReviewSheetOpen(false)}
        title={
          <span className="flex items-center gap-2">
            <BookOpen size={16} style={{ color: 'var(--w-emerald)' }} />
            <span>تسجيل مراجعة (البعيد / المنزل)</span>
          </span>
        }
      >
        <div className="space-y-4">
          <Segmented
            block
            value={reviewScope}
            onChange={(v) => setReviewScope(v as 'juz' | 'surah' | 'rub')}
            options={[
              { value: 'juz', label: 'جزء كامل' },
              { value: 'surah', label: 'سورة' },
              { value: 'rub', label: 'ربع محدد' },
            ]}
          />

          {(reviewScope === 'juz' || reviewScope === 'rub') && (
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
                اختر الجزء
              </label>
              <Select
                showSearch
                optionFilterProp="label"
                className="w-full"
                value={reviewJuzNum}
                onChange={setReviewJuzNum}
                options={QURAN_JUZ_LIST.map((j) => ({
                  value: j.number,
                  label: `الجزء ${j.number}: ${j.name} (سورة ${getSurahByNumber(j.startSurah).name})`,
                }))}
              />
            </div>
          )}

          {reviewScope === 'rub' && (
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
                اختر الربع
              </label>
              <Select
                className="w-full"
                value={reviewRubIdx}
                onChange={setReviewRubIdx}
                options={getRubsForJuz(
                  QURAN_JUZ_LIST.find((j) => j.number === reviewJuzNum) ?? QURAN_JUZ_LIST[0]
                ).map((r) => ({
                  value: r.index,
                  label: `الربع ${r.index} · سورة ${getSurahByNumber(r.surahNumber).name}`,
                }))}
              />
            </div>
          )}

          {reviewScope === 'surah' && (
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
                اختر السورة
              </label>
              <Select
                showSearch
                optionFilterProp="label"
                className="w-full"
                value={reviewSurahNum}
                onChange={setReviewSurahNum}
                options={SURAHS.map((s) => ({
                  value: s.number,
                  label: `${s.number}. سورة ${s.name}`,
                }))}
              />
            </div>
          )}

          <div className="space-y-2 pt-1">
            <div className="text-xs font-bold" style={{ color: 'var(--w-text-muted)' }}>
              كيف كان مستواك في هذه المراجعة؟
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Button size="large" onClick={() => void handleConfirmBatchReview('needs_review')}>
                ضعيف
              </Button>
              <Button size="large" onClick={() => void handleConfirmBatchReview('good')}>
                جيد
              </Button>
              <Button size="large" type="primary" onClick={() => void handleConfirmBatchReview('solid')}>
                متقن
              </Button>
            </div>
          </div>
        </div>
      </WorshipBottomSheet>

      {/* Self-Quiz Bottom Sheet — Real Random Uthmani Ayahs */}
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

                {/* Hint Box */}
                {quizShowHint && !quizRevealNext && (
                  <div
                    className="rounded-xl p-2.5 text-sm dhikr-text"
                    style={{ background: 'var(--w-gold-soft)', border: '1px solid var(--w-gold-border)', color: 'var(--w-gold-ink)' }}
                  >
                    تلميح: {quizQuestions[quizIdx].realQuestion!.hintWords}
                  </div>
                )}

                {/* Revealed Next Ayahs for Self-Check */}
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

                {/* Helper Controls: Hint · Reveal · Draw Another Ayah */}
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
                <div className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                  وضع عدم الاتصال — اتصل بالإنترنت لسحب آيات عشوائية من نص الصفحة {quizQuestions[quizIdx].page}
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

      {/* Custom Add Hifz Bottom Sheet */}
      <WorshipBottomSheet
        open={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        title="تسجيل حفظ مقطع محدد"
        footer={
          <>
            <Button onClick={() => setAddSheetOpen(false)}>إلغاء</Button>
            <Button type="primary" onClick={handleSubmitHifz}>
              حفظ المقطع
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
              السورة
            </label>
            <Select
              showSearch
              optionFilterProp="label"
              className="w-full"
              value={newSurah}
              onChange={handleSurahSelectForAdd}
              options={SURAHS.map((s) => ({
                value: s.number,
                label: `${s.number}. سورة ${s.name} (${s.ayahs} آية)`,
              }))}
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
              نطاق الآيات
            </label>
            <RangePickerSheet
              label="الآية"
              min={1}
              max={selectedAddSurah.ayahs}
              from={fromAyah}
              to={toAyah}
              onChange={(f, t) => {
                setFromAyah(f);
                setToAyah(t);
              }}
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
              نطاق الصفحات
            </label>
            <RangePickerSheet
              label="صفحة"
              min={selectedAddSurah.startPage}
              max={selectedAddSurah.endPage}
              from={fromPage}
              to={toPage}
              onChange={(f, t) => {
                setFromPage(f);
                setToPage(t);
              }}
            />
          </div>
        </div>
      </WorshipBottomSheet>
    </div>
  );
};
