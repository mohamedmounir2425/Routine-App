import React, { useMemo, useState } from 'react';
import { Button, Select, Tag, message } from 'antd';
import {
  Award,
  BookMarked,
  BookOpen,
  CheckCircle2,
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
  const defaultMapSurah = hifzTrackers[0]?.surahNumber ?? 2;
  const [mapSurahNum, setMapSurahNum] = useState<number>(defaultMapSurah);
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [newSurah, setNewSurah] = useState<number>(2);
  const [fromAyah, setFromAyah] = useState<number>(1);
  const [toAyah, setToAyah] = useState<number>(16);
  const [fromPage, setFromPage] = useState<number>(2);
  const [toPage, setToPage] = useState<number>(3);

  const selectedAddSurah = useMemo(() => getSurahByNumber(newSurah), [newSurah]);

  const dueTrackers = useMemo(() => {
    return [...hifzTrackers]
      .filter((t) => t.nextReviewDate <= todayStr)
      .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));
  }, [hifzTrackers, todayStr]);

  const featuredReview = dueTrackers[0] ?? hifzTrackers[0] ?? null;
  const mapSurah = useMemo(() => getSurahByNumber(mapSurahNum), [mapSurahNum]);

  const surahPageCells = useMemo(() => {
    const pages: Array<{ page: number; state: 'mastered' | 'due' | 'upcoming' }> = [];
    const trackersForSurah = hifzTrackers.filter((t) => t.surahNumber === mapSurah.number);

    for (let p = mapSurah.startPage; p <= mapSurah.endPage; p++) {
      const matching = trackersForSurah.filter((t) => p >= t.fromPage && p <= t.toPage);
      if (matching.length === 0) {
        pages.push({ page: p, state: 'upcoming' });
      } else {
        const isDue = matching.some((t) => t.nextReviewDate <= todayStr || t.strengthLevel <= 2);
        pages.push({ page: p, state: isDue ? 'due' : 'mastered' });
      }
    }
    return pages;
  }, [hifzTrackers, mapSurah, todayStr]);

  const memorizedPagesCount = surahPageCells.filter((c) => c.state !== 'upcoming').length;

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

  const currentBookmarkSurah = getSurahByNumber(settings.quranCurrentSurah);

  return (
    <div className="space-y-4">
      {/* 1. Visual Mastery Map (Moved to TOP so Review & Add Hifz sit in the lower thumb zone!) */}
      <div className="worship-card rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-sm font-black m-0" style={{ color: 'var(--w-text)' }}>
              خريطة إتقان السورة
            </h3>
            <Select
              showSearch
              optionFilterProp="label"
              style={{ minWidth: 185 }}
              value={mapSurahNum}
              onChange={setMapSurahNum}
              options={SURAHS.map((s) => ({
                value: s.number,
                label: `${s.number}. سورة ${s.name} (${s.endPage - s.startPage + 1} ص)`,
              }))}
            />
          </div>
          <Tag color="success" className="m-0 font-mono font-bold">
            {memorizedPagesCount} / {surahPageCells.length} صفحة
          </Tag>
        </div>

        <div className="grid grid-cols-7 sm:grid-cols-10 gap-1.5">
          {surahPageCells.map((cell) => {
            const style =
              cell.state === 'mastered'
                ? { background: 'var(--w-emerald)', color: '#ffffff', border: '1px solid var(--w-emerald)' }
                : cell.state === 'due'
                  ? { background: 'var(--w-gold)', color: '#ffffff', border: '1px solid var(--w-gold)' }
                  : {
                      background: 'var(--w-surface-inset)',
                      color: 'var(--w-text-muted)',
                      border: '1px solid var(--w-border)',
                    };

            return (
              <div
                key={cell.page}
                className="h-8 rounded-lg flex items-center justify-center text-xs font-mono font-bold"
                style={style}
                title={`صفحة ${cell.page}`}
              >
                {cell.page}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-4 text-xs" style={{ color: 'var(--w-text-muted)' }}>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded inline-block" style={{ background: 'var(--w-emerald)' }} />
            متقن
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded inline-block" style={{ background: 'var(--w-gold)' }} />
            حان موعد مراجعته
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className="w-3 h-3 rounded inline-block"
              style={{ background: 'var(--w-surface-inset)', border: '1px solid var(--w-border-strong)' }}
            />
            قادم في الخطة
          </span>
        </div>
      </div>

      {/* 2. Smart Spaced Repetition & Add Hifz Card (Below Mastery Map for easy thumb reach!) */}
      <div
        className="worship-card relative overflow-hidden rounded-3xl p-4 sm:p-5 space-y-3.5"
        style={{ borderColor: 'var(--w-gold-border)' }}
      >
        <IslamicCornerOrnament className="w-16 h-16 absolute -top-2 -left-2 pointer-events-none opacity-25" />

        <div className="space-y-1 relative z-10">
          <Tag color="gold" className="m-0 inline-flex items-center gap-1 font-bold">
            <Sparkles size={12} />
            <span>مرشّح المراجعة الذكي</span>
          </Tag>

          {featuredReview ? (
            <>
              <h2 className="text-sm sm:text-base font-black pt-1 m-0" style={{ color: 'var(--w-text)' }}>
                سورة {getSurahByNumber(featuredReview.surahNumber).name} — الآيات {featuredReview.fromAyah} إلى{' '}
                {featuredReview.toAyah} (ص {featuredReview.fromPage}–{featuredReview.toPage})
              </h2>
              <p className="text-xs m-0" style={{ color: 'var(--w-text-muted)' }}>
                {featuredReview.nextReviewDate <= todayStr
                  ? 'حان موعد مراجعتها اليوم لتثبيتها قبل الحفظ الجديد'
                  : `الموعد المجدول: ${featuredReview.nextReviewDate}`}
              </p>
            </>
          ) : (
            <>
              <h2 className="text-sm sm:text-base font-black pt-1 m-0" style={{ color: 'var(--w-text)' }}>
                ابدأ خطة الحفظ والمراجعة الذكية
              </h2>
              <p className="text-xs m-0" style={{ color: 'var(--w-text-muted)' }}>
                سجّل أول مقطع تحفظه ليقوم النظام بجدولة مراجعته تلقائياً (غداً · 5 أيام · 14 يوماً).
              </p>
            </>
          )}
        </div>

        {featuredReview && (
          <div className="grid grid-cols-3 gap-2 relative z-10">
            <button
              type="button"
              onClick={() => handleRate(featuredReview, 'needs_review')}
              className="min-h-[58px] p-2.5 rounded-2xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer active:scale-95"
              style={{
                background: 'var(--w-surface-inset)',
                border: '1px solid var(--w-border-strong)',
                color: 'var(--w-text)',
              }}
            >
              <RotateCcw size={15} />
              <span className="text-xs font-black">يحتاج تثبيت</span>
              <span className="text-[10px]" style={{ color: 'var(--w-text-muted)' }}>
                مراجعة غداً
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleRate(featuredReview, 'good')}
              className="min-h-[58px] p-2.5 rounded-2xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer active:scale-95"
              style={{
                background: 'var(--w-gold-soft)',
                border: '1px solid var(--w-gold-border)',
                color: 'var(--w-gold-ink)',
              }}
            >
              <ThumbsUp size={15} />
              <span className="text-xs font-black">جيد</span>
              <span className="text-[10px] opacity-85">بعد 5 أيام</span>
            </button>

            <button
              type="button"
              onClick={() => handleRate(featuredReview, 'solid')}
              className="min-h-[58px] p-2.5 rounded-2xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer active:scale-95"
              style={{
                background: 'var(--w-emerald-soft)',
                border: '1px solid var(--w-emerald-border)',
                color: 'var(--w-emerald-ink)',
              }}
            >
              <Award size={15} />
              <span className="text-xs font-black">متقن تماماً</span>
              <span className="text-[10px] opacity-85">بعد 14 يوماً</span>
            </button>
          </div>
        )}

        {/* Thumb-friendly Bottom CTA */}
        <Button
          type="primary"
          block
          size="large"
          icon={<Plus size={16} />}
          onClick={() => setAddSheetOpen(true)}
          className="rounded-2xl font-bold relative z-10"
        >
          تسجيل حفظ جديد
        </Button>
      </div>

      {/* 3. Daily Tilawah + Seasonal Khatma Pace */}
      <div className="worship-card rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{ background: 'var(--w-gold-soft)', color: 'var(--w-gold)' }}
            >
              <BookMarked size={18} />
            </div>
            <div>
              <h3 className="text-sm font-black m-0" style={{ color: 'var(--w-text)' }}>
                ورد التلاوة والختمة
              </h3>
              <p className="text-xs m-0" style={{ color: 'var(--w-text-muted)' }}>
                الفاصل: سورة {currentBookmarkSurah.name} · صفحة{' '}
                <strong className="font-mono" style={{ color: 'var(--w-text)' }}>
                  {settings.quranCurrentPage}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button onClick={() => onRecordTilawah(1)}>+1 صفحة</Button>
            <Button type="primary" onClick={() => onRecordTilawah(5)}>
              +5 صفحات
            </Button>
          </div>
        </div>

        <div className="worship-inset rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          {seasonalPace ? (
            <>
              <span className="flex items-center gap-1.5" style={{ color: 'var(--w-text-secondary)' }}>
                <CheckCircle2 size={14} style={{ color: 'var(--w-gold)' }} />
                <span>
                  <strong style={{ color: 'var(--w-text)' }}>ختمة {seasonalPace.seasonName}:</strong> مطلوب{' '}
                  <strong style={{ color: 'var(--w-gold-ink)' }}>{seasonalPace.pagesPerDayNeeded} صفحة يومياً</strong>{' '}
                  (متبقي {seasonalPace.remainingDays} يوماً · {seasonalPace.percentComplete}%)
                </span>
              </span>
              <span className="font-mono font-bold" style={{ color: 'var(--w-text)' }}>
                اليوم: {todayTilawahPages} ص
              </span>
            </>
          ) : (
            <>
              <span className="flex items-center gap-1.5" style={{ color: 'var(--w-text-secondary)' }}>
                <BookOpen size={14} style={{ color: 'var(--w-emerald)' }} />
                <span>
                  قرأت اليوم <strong style={{ color: 'var(--w-text)' }}>{todayTilawahPages}</strong> من هدفك (
                  {settings.quranDailyGoalPages} صفحات)
                </span>
              </span>
              <div className="flex items-center gap-2">
                <span style={{ color: 'var(--w-text-muted)' }}>الهدف اليومي:</span>
                <Select
                  size="small"
                  value={settings.quranDailyGoalPages}
                  onChange={onUpdateDailyGoal}
                  options={[2, 4, 5, 10, 20, 40].map((n) => ({ value: n, label: `${n} صفحات` }))}
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add Hifz Bottom Sheet with Mobile Dual Range Pickers (Ayahs & Pages!) */}
      <WorshipBottomSheet
        open={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        title="تسجيل حفظ جديد"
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
              نطاق الآيات (اضغط على الرقم للعداد السريع)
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
              نطاق الصفحات في المصحف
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
