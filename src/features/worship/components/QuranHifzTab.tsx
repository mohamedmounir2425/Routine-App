import React, { useMemo, useState } from 'react';
import { Button, Progress, Segmented, Select, Tag, message } from 'antd';
import {
  AlertTriangle,
  Award,
  BookMarked,
  BookOpen,
  CheckCircle2,
  Compass,
  Plus,
  RotateCcw,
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
import { QURAN_JUZ_LIST, getJuzForPage, getRubsForJuz, type QuranJuzInfo, type QuranRubInfo } from '../data/quranJuzMeta';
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

export const QuranHifzTab: React.FC<QuranHifzTabProps> = ({
  todayStr,
  settings,
  activeSeason,
  hifzTrackers,
  quranLogs,
  onRateReview,
  onAddHifz,
  onRecordTilawah,
  onUpdateDailyGoal,
}) => {
  const [mapMode, setMapMode] = useState<'juz' | 'surah'>('juz');
  const [selectedJuz, setSelectedJuz] = useState<QuranJuzInfo | null>(null);
  const [mapSurahNum, setMapSurahNum] = useState<number>(hifzTrackers[0]?.surahNumber ?? 2);

  // Custom Add Hifz Bottom Sheet
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [newSurah, setNewSurah] = useState<number>(2);
  const [fromAyah, setFromAyah] = useState<number>(1);
  const [toAyah, setToAyah] = useState<number>(16);
  const [fromPage, setFromPage] = useState<number>(2);
  const [toPage, setToPage] = useState<number>(3);

  const selectedAddSurah = useMemo(() => getSurahByNumber(newSurah), [newSurah]);
  const currentBookmarkJuz = useMemo(() => getJuzForPage(settings.quranCurrentPage), [settings.quranCurrentPage]);
  const currentBookmarkSurah = useMemo(() => getSurahByNumber(settings.quranCurrentSurah), [settings.quranCurrentSurah]);

  // Overall Mushaf memorized pages set (1..604)
  const { masteredPages, duePages, totalMemorizedCount } = useMemo(() => {
    const mastered = new Set<number>();
    const due = new Set<number>();
    for (const t of hifzTrackers) {
      const isDue = t.nextReviewDate <= todayStr || t.strengthLevel <= 2;
      for (let p = t.fromPage; p <= t.toPage; p++) {
        if (isDue) {
          due.add(p);
        } else {
          mastered.add(p);
        }
      }
    }
    const all = new Set([...mastered, ...due]);
    return { masteredPages: mastered, duePages: due, totalMemorizedCount: all.size };
  }, [hifzTrackers, todayStr]);

  const overallMushafPct = Math.round((totalMemorizedCount / 604) * 100);

  // Due reviews sorted oldest first
  const dueTrackers = useMemo(() => {
    return [...hifzTrackers]
      .filter((t) => t.nextReviewDate <= todayStr)
      .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));
  }, [hifzTrackers, todayStr]);

  const featuredReview = dueTrackers[0] ?? hifzTrackers[0] ?? null;

  // Find authentic Quranic opening for featuredReview if it matches a Rub
  const featuredOpening = useMemo(() => {
    if (!featuredReview) return null;
    const juz = getJuzForPage(featuredReview.fromPage);
    const rubs = getRubsForJuz(juz);
    const match = rubs.find(
      (r) => featuredReview.fromPage >= r.fromPage && featuredReview.fromPage <= r.toPage
    );
    return match?.opening ?? juz.opening;
  }, [featuredReview]);

  // Strength & Weakness radar
  const strengthRadar = useMemo(() => {
    const strong: string[] = [];
    const weak: QuranHifzTracker[] = [];
    for (const juz of QURAN_JUZ_LIST) {
      const total = juz.endPage - juz.startPage + 1;
      let count = 0;
      for (let p = juz.startPage; p <= juz.endPage; p++) {
        if (masteredPages.has(p)) count++;
      }
      if (count >= Math.ceil(total * 0.5)) {
        strong.push(`الجزء ${juz.number} (${juz.name})`);
      }
    }
    for (const t of hifzTrackers) {
      if (t.strengthLevel <= 2 || t.nextReviewDate <= todayStr) {
        weak.push(t);
      }
    }
    return { strong: strong.slice(0, 3), weak: weak.slice(0, 3) };
  }, [hifzTrackers, masteredPages, todayStr]);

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

  const handleQuickSaveRub = async (rub: QuranRubInfo) => {
    await onAddHifz({
      surahNumber: rub.surahNumber,
      fromAyah: rub.fromAyah,
      toAyah: rub.toAyah,
      fromPage: rub.fromPage,
      toPage: rub.toPage,
    });
    message.success(`تم تسجيل حفظ الربع ${rub.index} (سورة ${getSurahByNumber(rub.surahNumber).name}) وإضافته لخطة المراجعة`);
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
    setMapSurahNum(newSurah);
    setAddSheetOpen(false);
    message.success(`تم تسجيل حفظ جديد في سورة ${getSurahByNumber(newSurah).name}`);
  };

  const dailyGoal = seasonalPace ? Math.max(1, seasonalPace.pagesPerDayNeeded) : settings.quranDailyGoalPages;
  const tilawahDoneToday = todayTilawahPages >= dailyGoal;

  return (
    <div className="space-y-4">
      {/* 1. YOUR STEP RIGHT NOW — Crystal Clear Daily Quran Flow */}
      <div
        className="worship-card relative overflow-hidden rounded-3xl p-4 sm:p-5 space-y-4"
        style={{ borderColor: 'var(--w-emerald-border)' }}
      >
        <IslamicCornerOrnament className="w-20 h-20 absolute -top-2 -left-2 pointer-events-none opacity-25" />

        <div className="flex items-center justify-between gap-2 relative z-10">
          <div className="flex items-center gap-2">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: 'var(--w-emerald-soft)', color: 'var(--w-emerald)' }}
            >
              <Compass size={18} />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black m-0" style={{ color: 'var(--w-text)' }}>
                خطوتك مع القرآن اليوم
              </h2>
              <p className="text-[11px] m-0" style={{ color: 'var(--w-text-muted)' }}>
                الجزء {currentBookmarkJuz.number} ({currentBookmarkJuz.name}) · سورة {currentBookmarkSurah.name} · ص {settings.quranCurrentPage}
              </p>
            </div>
          </div>

          <Tag color={tilawahDoneToday ? 'success' : 'gold'} className="m-0 font-mono font-bold">
            {todayTilawahPages} / {dailyGoal} ص
          </Tag>
        </div>

        {/* Action 1: Daily Tilawah */}
        <div className="worship-inset rounded-2xl p-3.5 space-y-2.5 relative z-10">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold" style={{ color: 'var(--w-text)' }}>
              <BookMarked size={15} style={{ color: 'var(--w-gold)' }} />
              <span>
                {seasonalPace
                  ? `ورد ختمة ${seasonalPace.seasonName}`
                  : 'ورد التلاوة اليومي'}
              </span>
            </div>
            {!seasonalPace && (
              <Select
                size="small"
                value={settings.quranDailyGoalPages}
                onChange={onUpdateDailyGoal}
                options={[2, 4, 5, 10, 20, 40].map((n) => ({ value: n, label: `هدف ${n} ص` }))}
              />
            )}
          </div>

          <p className="dhikr-text text-sm sm:text-base font-bold text-right m-0 opacity-90" style={{ color: 'var(--w-emerald-ink)' }}>
            ﴿{currentBookmarkJuz.opening}﴾
          </p>

          <div className="flex items-center gap-2">
            <Button type="primary" className="flex-1" onClick={() => onRecordTilawah(Math.max(1, Math.min(4, dailyGoal)))}>
              + أتممت {Math.max(1, Math.min(4, dailyGoal))} صفحات
            </Button>
            <Button onClick={() => onRecordTilawah(1)}>+1 صفحة</Button>
          </div>
        </div>

        {/* Action 2: Due Spaced Repetition Review */}
        {featuredReview ? (
          <div
            className="rounded-2xl p-3.5 space-y-2.5 relative z-10"
            style={{ background: 'var(--w-gold-soft)', border: '1px solid var(--w-gold-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black flex items-center gap-1.5" style={{ color: 'var(--w-gold-ink)' }}>
                <Sparkles size={14} />
                <span>المراجعة المطلوبة الآن</span>
              </span>
              <span className="text-[11px] font-mono" style={{ color: 'var(--w-text-muted)' }}>
                ص {featuredReview.fromPage}–{featuredReview.toPage}
              </span>
            </div>

            <div>
              <div className="text-sm font-black" style={{ color: 'var(--w-text)' }}>
                سورة {getSurahByNumber(featuredReview.surahNumber).name} (الآيات {featuredReview.fromAyah}–{featuredReview.toAyah})
              </div>
              {featuredOpening && (
                <div className="dhikr-text text-sm text-right mt-1 opacity-90" style={{ color: 'var(--w-text-secondary)' }}>
                  ﴿{featuredOpening}﴾
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleRate(featuredReview, 'needs_review')}
                className="min-h-[48px] p-2 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-95"
                style={{ background: 'var(--w-surface)', border: '1px solid var(--w-border-strong)', color: 'var(--w-text)' }}
              >
                <RotateCcw size={13} />
                <span className="text-[11px] font-black">ضعيف (غداً)</span>
              </button>
              <button
                type="button"
                onClick={() => handleRate(featuredReview, 'good')}
                className="min-h-[48px] p-2 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-95"
                style={{ background: 'var(--w-surface)', border: '1px solid var(--w-gold-border)', color: 'var(--w-gold-ink)' }}
              >
                <ThumbsUp size={13} />
                <span className="text-[11px] font-black">جيد (5 أيام)</span>
              </button>
              <button
                type="button"
                onClick={() => handleRate(featuredReview, 'solid')}
                className="min-h-[48px] p-2 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-95"
                style={{ background: 'var(--w-emerald)', color: '#ffffff' }}
              >
                <Award size={13} />
                <span className="text-[11px] font-black">متقن (14 يوماً)</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="worship-inset rounded-2xl p-3.5 text-xs flex items-center justify-between gap-2">
            <span style={{ color: 'var(--w-text-secondary)' }}>
              اضغط على أي جزء بالأسفل لتختار الربع الذي تحفظه وتبدأ المراجعة الذكية.
            </span>
          </div>
        )}
      </div>

      {/* 2. 30-JUZ & RUB' MUSHAF MAP (Real Quranic names & openings!) */}
      <div className="worship-card rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black m-0" style={{ color: 'var(--w-text)' }}>
              خريطة المصحف والحفظ ({overallMushafPct}%)
            </h3>
            <p className="text-[11px] m-0" style={{ color: 'var(--w-text-muted)' }}>
              اضغط على أي جزء لعرض أرباعه الـ 8 ببدايات الآيات وتسجيل حفظك بضغطة واحدة
            </p>
          </div>

          <Segmented
            size="small"
            value={mapMode}
            onChange={(v) => setMapMode(v as 'juz' | 'surah')}
            options={[
              { value: 'juz', label: 'الأجزاء (30)' },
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

        {mapMode === 'juz' ? (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {QURAN_JUZ_LIST.map((juz) => {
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
                  onClick={() => setSelectedJuz(juz)}
                  className="rounded-2xl p-2.5 text-start flex flex-col justify-between gap-1 cursor-pointer transition-all active:scale-95"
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
                      ج {juz.number}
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
                </button>
              );
            })}
          </div>
        ) : (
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
                    ? { background: 'var(--w-emerald)', color: '#ffffff', border: '1px solid var(--w-emerald)' }
                    : cell.state === 'due'
                      ? { background: 'var(--w-gold)', color: '#ffffff', border: '1px solid var(--w-gold)' }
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

        {/* Strength & Weakness Summary Strip */}
        {(strengthRadar.strong.length > 0 || strengthRadar.weak.length > 0) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <div className="worship-inset rounded-2xl p-3 space-y-1">
              <div className="text-[11px] font-black flex items-center gap-1.5" style={{ color: 'var(--w-emerald-ink)' }}>
                <CheckCircle2 size={13} />
                <span>نقاط قوتك في الحفظ</span>
              </div>
              <div className="text-xs" style={{ color: 'var(--w-text-secondary)' }}>
                {strengthRadar.strong.length > 0
                  ? strengthRadar.strong.join(' · ')
                  : 'استمر في تثبيت أول أرباعك لتظهر هنا'}
              </div>
            </div>

            <div className="worship-inset rounded-2xl p-3 space-y-1">
              <div className="text-[11px] font-black flex items-center gap-1.5" style={{ color: 'var(--w-gold-ink)' }}>
                <AlertTriangle size={13} />
                <span>يحتاج مراجعة وتثبيت</span>
              </div>
              <div className="text-xs" style={{ color: 'var(--w-text-secondary)' }}>
                {strengthRadar.weak.length > 0
                  ? strengthRadar.weak
                      .map((w) => `سورة ${getSurahByNumber(w.surahNumber).name} (${w.fromAyah}–${w.toAyah})`)
                      .join(' · ')
                  : 'لا توجد مقاطع متأخرة — ممتاز!'}
              </div>
            </div>
          </div>
        )}

        {/* Thumb-zone Custom Add Hifz CTA */}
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

      {/* Juz 8-Rub' Detail Bottom Sheet */}
      <WorshipBottomSheet
        open={Boolean(selectedJuz)}
        onClose={() => setSelectedJuz(null)}
        title={
          selectedJuz ? (
            <span className="flex items-center gap-2">
              <BookOpen size={16} style={{ color: 'var(--w-emerald)' }} />
              <span>
                الجزء {selectedJuz.number} — {selectedJuz.name} (ص {selectedJuz.startPage}–{selectedJuz.endPage})
              </span>
            </span>
          ) : null
        }
      >
        {selectedJuz && (
          <div className="space-y-2.5">
            {getRubsForJuz(selectedJuz).map((rub) => {
              const isMastered = masteredPages.has(rub.fromPage) && !duePages.has(rub.fromPage);
              const isDue = duePages.has(rub.fromPage);
              return (
                <div
                  key={rub.index}
                  className="worship-inset rounded-2xl p-3.5 space-y-2"
                  style={{
                    borderColor: isMastered
                      ? 'var(--w-emerald-border)'
                      : isDue
                        ? 'var(--w-gold-border)'
                        : 'var(--w-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-black" style={{ color: 'var(--w-text)' }}>
                      الربع {rub.index} · سورة {getSurahByNumber(rub.surahNumber).name}
                    </div>
                    <Tag
                      color={isMastered ? 'success' : isDue ? 'gold' : 'default'}
                      className="m-0 text-[10px] font-bold"
                    >
                      {isMastered ? 'متقن' : isDue ? 'يحتاج مراجعة' : `ص ${rub.fromPage}–${rub.toPage}`}
                    </Tag>
                  </div>

                  <p className="dhikr-text text-sm text-right m-0" style={{ color: 'var(--w-text-secondary)' }}>
                    ﴿{rub.opening}﴾
                  </p>

                  {!isMastered && (
                    <Button
                      size="small"
                      type="primary"
                      ghost
                      onClick={() => void handleQuickSaveRub(rub)}
                    >
                      + سجّل أنني حفظت هذا الربع
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </WorshipBottomSheet>

      {/* Custom Add Hifz Bottom Sheet with RangePickerSheet */}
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
