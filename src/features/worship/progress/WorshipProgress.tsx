import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Progress, Segmented, Tag, Tooltip } from 'antd';
import {
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Flame,
  GraduationCap,
  Home,
  Lightbulb,
  TrendingUp,
} from 'lucide-react';
import { useWorshipData } from '../WorshipUIProvider';
import { SUNNAH_12_SLOTS, computeLearningForecast, getUnitLabelAr } from '../data/worshipCalc';
import { IslamicCornerOrnament, TasbeehIcon } from '../components/WorshipIcons';

const WEEKDAYS_SAT_TO_FRI = [
  'السبت',
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
];

function formatDateYMD(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function satFirstIndex(jsDay: number): number {
  return (jsDay + 1) % 7;
}

export const WorshipProgress: React.FC = () => {
  const navigate = useNavigate();
  const { snapshot } = useWorshipData();

  const [tasbeehView, setTasbeehView] = useState<'calendar' | 'week'>('calendar');
  const today = new Date();
  const [monthCursor, setMonthCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const todayStr = snapshot?.todayStr ?? formatDateYMD(today);

  // Current Sat->Fri week dates & previous week dates
  const { thisWeekDates, lastWeekDates, last30DaysSet } = useMemo(() => {
    const base = new Date(`${todayStr}T00:00:00`);
    const offset = satFirstIndex(base.getDay());
    const sat = new Date(base);
    sat.setDate(base.getDate() - offset);

    const tw: string[] = [];
    const lw: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d1 = new Date(sat);
      d1.setDate(sat.getDate() + i);
      tw.push(formatDateYMD(d1));

      const d2 = new Date(sat);
      d2.setDate(sat.getDate() - 7 + i);
      lw.push(formatDateYMD(d2));
    }

    const l30 = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() - i);
      l30.add(formatDateYMD(d));
    }

    return { thisWeekDates: tw, lastWeekDates: lw, last30DaysSet: l30 };
  }, [todayStr]);

  // 1. Sunnah 12 Analytics (Houses built + per-slot adherence in last 7 days)
  const sunnahStats = useMemo(() => {
    if (!snapshot) {
      return {
        housesThisMonth: 0,
        thisWeekDays: 0,
        lastWeekDays: 0,
        slotRates: SUNNAH_12_SLOTS.map((s) => ({ ...s, count: 0, pct: 0 })),
        weakestSlot: { ...SUNNAH_12_SLOTS[1], count: 0, pct: 0 },
      };
    }

    const byDate = new Map<string, Set<string>>();
    for (const p of snapshot.prayerLogs) {
      if (p.status === 'missed') continue;
      const set = byDate.get(p.logDate) ?? new Set<string>();
      set.add(p.prayerCode);
      byDate.set(p.logDate, set);
    }

    let housesThisMonth = 0;
    for (const ds of last30DaysSet) {
      const codes = byDate.get(ds);
      if (codes && SUNNAH_12_SLOTS.every((s) => codes.has(s.code))) {
        housesThisMonth++;
      }
    }

    const thisWeekDays = thisWeekDates.filter((ds) => {
      const codes = byDate.get(ds);
      return codes && SUNNAH_12_SLOTS.some((s) => codes.has(s.code));
    }).length;

    const lastWeekDays = lastWeekDates.filter((ds) => {
      const codes = byDate.get(ds);
      return codes && SUNNAH_12_SLOTS.some((s) => codes.has(s.code));
    }).length;

    const slotRates = SUNNAH_12_SLOTS.map((slot) => {
      const count = thisWeekDates.filter((ds) => byDate.get(ds)?.has(slot.code)).length;
      return { ...slot, count, pct: Math.round((count / 7) * 100) };
    });

    const weakestSlot = [...slotRates].sort((a, b) => a.count - b.count)[0];
    return { housesThisMonth, thisWeekDays, lastWeekDays, slotRates, weakestSlot };
  }, [snapshot, thisWeekDates, lastWeekDates, last30DaysSet]);

  // 2. Quran Analytics (Pages in 30d + Khatma forecast + Memorized segments)
  const quranStats = useMemo(() => {
    if (!snapshot) {
      return {
        pages30d: 0,
        thisWeekPages: 0,
        lastWeekPages: 0,
        avgDailyPages: 0,
        daysToKhatma: null as number | null,
        memorizedSegments: 0,
        dueCount: 0,
      };
    }

    const twSet = new Set(thisWeekDates);
    const lwSet = new Set(lastWeekDates);
    let pages30d = 0;
    let thisWeekPages = 0;
    let lastWeekPages = 0;

    for (const q of snapshot.quranLogs) {
      const p = q.pagesCount || 0;
      if (last30DaysSet.has(q.logDate)) pages30d += p;
      if (twSet.has(q.logDate)) thisWeekPages += p;
      if (lwSet.has(q.logDate)) lastWeekPages += p;
    }

    const avgDailyPages = Number((pages30d / 30).toFixed(1));
    const remainingPages = Math.max(0, 604 - (snapshot.settings.quranCurrentPage || 1));
    const daysToKhatma = avgDailyPages >= 0.5 ? Math.ceil(remainingPages / avgDailyPages) : null;
    const dueCount = snapshot.hifzTrackers.filter((t) => t.nextReviewDate <= todayStr).length;

    return {
      pages30d,
      thisWeekPages,
      lastWeekPages,
      avgDailyPages,
      daysToKhatma,
      memorizedSegments: snapshot.hifzTrackers.length,
      dueCount,
    };
  }, [snapshot, thisWeekDates, lastWeekDates, last30DaysSet, todayStr]);

  // 3. Learning Analytics (Closest to completion + Nudge idle course)
  const learningStats = useMemo(() => {
    if (!snapshot) return { activeCount: 0, completedCount: 0, closest: null, idle: null };
    const active = snapshot.learningItems.filter((i) => i.status === 'active');
    const completedCount = snapshot.learningItems.filter((i) => i.status === 'completed').length;

    const withForecast = active.map((item) => ({
      item,
      forecast: computeLearningForecast(item, todayStr),
    }));

    const closest = [...withForecast].sort(
      (a, b) => a.forecast.remainingUnits - b.forecast.remainingUnits
    )[0] ?? null;

    const idle = withForecast.find((x) => x.forecast.needsGentleNudge) ?? null;
    return { activeCount: active.length, completedCount, closest, idle };
  }, [snapshot, todayStr]);

  // 4. Tasbeeh Analytics (Heatmap + Sat->Fri weekly bar chart + lifetime)
  const tasbeehStats = useMemo(() => {
    const dailyMap = new Map<string, number>();
    if (!snapshot) {
      return { dailyMap, totalLifetime: 0, totalMinutes: 0, thisWeekTotal: 0, lastWeekTotal: 0, streak: 0 };
    }

    const tasbeehIds = new Set(snapshot.wirdTargets.filter((w) => w.kind === 'tasbeeh').map((w) => w.id));
    let totalLifetime = 0;
    let totalSeconds = 0;

    for (const w of snapshot.wirdLogs) {
      if (!w.wirdId || tasbeehIds.has(w.wirdId)) {
        if (w.completedCount > 0) {
          dailyMap.set(w.logDate, (dailyMap.get(w.logDate) ?? 0) + w.completedCount);
          totalLifetime += w.completedCount;
          totalSeconds += w.durationSeconds || 0;
        }
      }
    }

    const thisWeekTotal = thisWeekDates.reduce((s, d) => s + (dailyMap.get(d) ?? 0), 0);
    const lastWeekTotal = lastWeekDates.reduce((s, d) => s + (dailyMap.get(d) ?? 0), 0);

    // Streak
    const cursor = new Date(`${todayStr}T00:00:00`);
    if (!dailyMap.get(formatDateYMD(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    let streak = 0;
    while ((dailyMap.get(formatDateYMD(cursor)) ?? 0) > 0) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }

    return {
      dailyMap,
      totalLifetime,
      totalMinutes: Math.round(totalSeconds / 60),
      thisWeekTotal,
      lastWeekTotal,
      streak,
    };
  }, [snapshot, thisWeekDates, lastWeekDates, todayStr]);

  // Smart Weekly Insight (Strongest Habit + Easiest Actionable Improvement)
  const weeklyInsight = useMemo(() => {
    const tasbeehDays = thisWeekDates.filter((d) => (tasbeehStats.dailyMap.get(d) ?? 0) > 0).length;
    const quranDays = snapshot
      ? thisWeekDates.filter((d) => snapshot.quranLogs.some((q) => q.logDate === d)).length
      : 0;

    const pillars = [
      { name: 'التسبيح والذكر', days: tasbeehDays },
      { name: 'السنن الرواتب', days: sunnahStats.thisWeekDays },
      { name: 'القرآن الكريم', days: quranDays },
    ].sort((a, b) => b.days - a.days);

    const strongest = pillars[0];

    let opportunity: { text: string; ctaLabel: string; route: string };
    if (learningStats.idle) {
      opportunity = {
        text: `«${learningStats.idle.item.title}» متوقفة منذ ${learningStats.idle.forecast.daysSinceLastStudy} أيام — خطوة واحدة اليوم تعيدك للمسار.`,
        ctaLabel: 'أكمل درساً الآن',
        route: '/worship/learning',
      };
    } else if (quranStats.dueCount > 0) {
      opportunity = {
        text: `لديك ${quranStats.dueCount} مقطع قرآن مستحق للمراجعة اليوم قبل أن يبرد حفظه.`,
        ctaLabel: 'راجع الآن',
        route: '/worship/quran',
      };
    } else if (sunnahStats.weakestSlot.count < 4) {
      opportunity = {
        text: `سنة «${sunnahStats.weakestSlot.label}» هي الأكثر فواتاً هذا الأسبوع (${sunnahStats.weakestSlot.count}/7) — ركّز عليها غداً لإتمام الـ 12 ركعة.`,
        ctaLabel: 'افتح يومي',
        route: '/worship',
      };
    } else {
      opportunity = {
        text: 'توازن رائع هذا الأسبوع! حافظ على وردك اليومي وحمِ سلسلتك بالحد الأدنى في الأيام المزدحمة.',
        ctaLabel: 'ابدأ التسبيح',
        route: '/worship/tasbeeh',
      };
    }

    const quranDiff = quranStats.thisWeekPages - quranStats.lastWeekPages;
    const tasbeehDiff = tasbeehStats.thisWeekTotal - tasbeehStats.lastWeekTotal;

    return { strongest, opportunity, quranDiff, tasbeehDiff };
  }, [thisWeekDates, tasbeehStats, sunnahStats, quranStats, learningStats, snapshot]);

  // Monthly Heatmap Calendar for Tasbeeh (Sat -> Fri, full day names)
  const calendarData = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startOffset = satFirstIndex(firstDay.getDay());

    const cells: Array<{ dateStr: string; day: number; value: number } | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);

    let monthTotal = 0;
    let activeDays = 0;
    let maxVal = 1;

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const value = tasbeehStats.dailyMap.get(dateStr) ?? 0;
      monthTotal += value;
      if (value > 0) activeDays++;
      if (value > maxVal) maxVal = value;
      cells.push({ dateStr, day, value });
    }

    const monthLabel = firstDay.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
    return { cells, monthTotal, activeDays, daysInMonth, maxVal, monthLabel };
  }, [monthCursor, tasbeehStats.dailyMap]);

  const weekBars = useMemo(() => {
    let maxVal = 1;
    const bars = thisWeekDates.map((ds, i) => {
      const value = tasbeehStats.dailyMap.get(ds) ?? 0;
      if (value > maxVal) maxVal = value;
      return { dateStr: ds, label: WEEKDAYS_SAT_TO_FRI[i], value };
    });
    return { bars, maxVal };
  }, [thisWeekDates, tasbeehStats.dailyMap]);

  const getHeatBg = (value: number, maxVal: number) => {
    if (value <= 0) return 'var(--w-surface-inset)';
    const ratio = value / Math.max(1, maxVal);
    if (ratio >= 0.75) return 'var(--w-emerald)';
    if (ratio >= 0.45) return 'color-mix(in srgb, var(--w-emerald) 72%, transparent)';
    if (ratio >= 0.2) return 'color-mix(in srgb, var(--w-emerald) 45%, transparent)';
    return 'color-mix(in srgb, var(--w-emerald) 24%, transparent)';
  };

  return (
    <div className="space-y-4">
      {/* 1. SMART WEEKLY MIRROR (Actionable Insight + Week-over-Week Trend) */}
      <div
        className="worship-card relative overflow-hidden rounded-3xl p-4 sm:p-5 space-y-3.5"
        style={{ borderColor: 'var(--w-emerald-border)' }}
      >
        <IslamicCornerOrnament className="w-20 h-20 absolute -bottom-3 -left-3 pointer-events-none opacity-25" />

        <div className="flex flex-wrap items-center justify-between gap-2 relative z-10">
          <div className="flex items-center gap-2">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: 'var(--w-gold-soft)', color: 'var(--w-gold)' }}
            >
              <Lightbulb size={18} />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black m-0" style={{ color: 'var(--w-text)' }}>
                مرآة أسبوعك (السبت ← الجمعة)
              </h2>
              <p className="text-[11px] m-0" style={{ color: 'var(--w-text-muted)' }}>
                أقوى عبادة هذا الأسبوع: <strong style={{ color: 'var(--w-emerald-ink)' }}>{weeklyInsight.strongest.name} ({weeklyInsight.strongest.days}/7 أيام)</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {weeklyInsight.quranDiff > 0 && (
              <Tag color="success" className="m-0 font-mono text-[11px] font-bold">
                +{weeklyInsight.quranDiff} ص قرآن عن الأسبوع الماضي
              </Tag>
            )}
            {weeklyInsight.tasbeehDiff > 0 && (
              <Tag color="gold" className="m-0 font-mono text-[11px] font-bold">
                +{weeklyInsight.tasbeehDiff} تسبيحة
              </Tag>
            )}
          </div>
        </div>

        {/* Actionable Next Step */}
        <div className="worship-inset rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative z-10">
          <p className="text-xs sm:text-sm font-semibold leading-relaxed m-0" style={{ color: 'var(--w-text)' }}>
            {weeklyInsight.opportunity.text}
          </p>
          <Button
            type="primary"
            size="small"
            icon={<ArrowUpRight size={14} />}
            onClick={() => navigate(weeklyInsight.opportunity.route)}
            className="shrink-0"
          >
            {weeklyInsight.opportunity.ctaLabel}
          </Button>
        </div>
      </div>

      {/* 2. MEANINGFUL HARVEST CARDS (Unique natural metric per worship pillar!) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {/* Card A: Sunnah 12 — Houses Built + Weakest Slot */}
        <div className="worship-card rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black flex items-center gap-1.5" style={{ color: 'var(--w-text)' }}>
              <Home size={15} style={{ color: 'var(--w-emerald)' }} />
              <span>السنن الـ 12 (بيت في الجنة)</span>
            </span>
            <Tag color="success" className="m-0 font-mono font-bold">
              {sunnahStats.housesThisMonth} بيت / 30 يوم
            </Tag>
          </div>

          <div className="space-y-1.5">
            {sunnahStats.slotRates.map((slot) => (
              <div key={slot.code} className="flex items-center gap-2 text-[11px]">
                <span className="w-16 shrink-0 font-semibold" style={{ color: 'var(--w-text-secondary)' }}>
                  {slot.label}
                </span>
                <div className="flex-1">
                  <Progress
                    percent={slot.pct}
                    showInfo={false}
                    strokeColor={slot.pct >= 70 ? 'var(--w-emerald)' : 'var(--w-gold)'}
                    railColor="var(--w-ring-track)"
                    size="small"
                  />
                </div>
                <span className="font-mono font-bold w-7 text-left" style={{ color: 'var(--w-text-muted)' }}>
                  {slot.count}/7
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Card B: Quran — Khatma Forecast & Hifz Strength */}
        <div className="worship-card rounded-3xl p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black flex items-center gap-1.5" style={{ color: 'var(--w-text)' }}>
              <BookOpen size={15} style={{ color: 'var(--w-gold)' }} />
              <span>رحلتك مع القرآن</span>
            </span>
            <Tag color="gold" className="m-0 font-mono font-bold">
              {quranStats.pages30d} ص / شهر
            </Tag>
          </div>

          <div className="space-y-2 text-xs">
            <div className="worship-inset rounded-xl p-2.5 flex items-center justify-between">
              <span style={{ color: 'var(--w-text-muted)' }}>توقّع إتمام الختمة</span>
              <strong style={{ color: 'var(--w-text)' }}>
                {quranStats.daysToKhatma ? `خلال ${quranStats.daysToKhatma} يوماً` : 'ابدأ وردك اليوم'}
              </strong>
            </div>
            <div className="worship-inset rounded-xl p-2.5 flex items-center justify-between">
              <span style={{ color: 'var(--w-text-muted)' }}>مقاطع الحفظ المسجلة</span>
              <strong className="font-mono" style={{ color: 'var(--w-emerald-ink)' }}>
                {quranStats.memorizedSegments} مقطع
              </strong>
            </div>
          </div>

          <Button size="small" block onClick={() => navigate('/worship/quran')}>
            فتح خريطة الأجزاء والأرباع
          </Button>
        </div>

        {/* Card C: Courses & Books — Closest to Finish */}
        <div className="worship-card rounded-3xl p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black flex items-center gap-1.5" style={{ color: 'var(--w-text)' }}>
              <GraduationCap size={15} style={{ color: 'var(--w-indigo)' }} />
              <span>الدورات والكتب</span>
            </span>
            <Tag color="geekblue" className="m-0 font-mono font-bold">
              {learningStats.completedCount} مكتمل
            </Tag>
          </div>

          {learningStats.closest ? (
            <div className="worship-inset rounded-xl p-3 space-y-1.5">
              <div className="text-[11px] font-bold flex items-center gap-1" style={{ color: 'var(--w-emerald-ink)' }}>
                <Award size={12} />
                <span>الأقرب للختم الآن</span>
              </div>
              <div className="text-xs font-black truncate" style={{ color: 'var(--w-text)' }}>
                {learningStats.closest.item.title}
              </div>
              <Progress
                percent={learningStats.closest.forecast.percent}
                strokeColor="var(--w-emerald)"
                railColor="var(--w-ring-track)"
                size="small"
              />
              <div className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                باقي {learningStats.closest.forecast.remainingUnits}{' '}
                {getUnitLabelAr(learningStats.closest.item.unitLabel)} فقط!
              </div>
            </div>
          ) : (
            <p className="text-xs m-0" style={{ color: 'var(--w-text-muted)' }}>
              أضف دوراتك وكتبك الشرعية ليتابع النظام قربك من ختمها.
            </p>
          )}

          <Button size="small" block onClick={() => navigate('/worship/learning')}>
            متابعة الدورات والكتب
          </Button>
        </div>
      </div>

      {/* 3. TASBEEH HEATMAP CALENDAR & WEEKLY CHART (Where Calendar & Charts Shine!) */}
      <div className="worship-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: 'var(--w-emerald-soft)', color: 'var(--w-emerald)' }}
            >
              <TasbeehIcon size={18} />
            </div>
            <div>
              <h3 className="text-sm font-black m-0" style={{ color: 'var(--w-text)' }}>
                سجل وتقويم السبحة والذكر
              </h3>
              <p className="text-[11px] m-0 flex items-center gap-2" style={{ color: 'var(--w-text-muted)' }}>
                <span className="inline-flex items-center gap-1">
                  <Flame size={12} style={{ color: 'var(--w-gold)' }} /> سلسلة: {tasbeehStats.streak} يوم
                </span>
                <span>·</span>
                <span>الإجمالي: {tasbeehStats.totalLifetime} تسبيحة</span>
                <span>·</span>
                <span>{tasbeehStats.totalMinutes} دقيقة</span>
              </p>
            </div>
          </div>

          <Segmented
            size="small"
            value={tasbeehView}
            onChange={(v) => setTasbeehView(v as 'calendar' | 'week')}
            options={[
              {
                value: 'calendar',
                label: (
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays size={13} />
                    <span>التقويم</span>
                  </span>
                ),
              },
              {
                value: 'week',
                label: (
                  <span className="inline-flex items-center gap-1">
                    <BarChart3 size={13} />
                    <span>الأسبوع</span>
                  </span>
                ),
              },
            ]}
          />
        </div>

        {tasbeehView === 'calendar' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Button
                type="text"
                icon={<ChevronRight size={17} />}
                onClick={() =>
                  setMonthCursor((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))
                }
              />
              <span className="text-sm font-black" style={{ color: 'var(--w-text)' }}>
                {calendarData.monthLabel}
              </span>
              <Button
                type="text"
                icon={<ChevronLeft size={17} />}
                onClick={() =>
                  setMonthCursor((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))
                }
              />
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
              {WEEKDAYS_SAT_TO_FRI.map((day) => (
                <div
                  key={day}
                  className="text-[10px] sm:text-xs font-bold py-1 truncate"
                  style={{ color: 'var(--w-text-muted)' }}
                >
                  {day}
                </div>
              ))}

              {calendarData.cells.map((cell, idx) => {
                if (!cell) return <div key={`empty-${idx}`} className="h-9" />;
                const isToday = cell.dateStr === todayStr;
                return (
                  <Tooltip key={cell.dateStr} title={`${cell.dateStr}: ${cell.value} تسبيحة`}>
                    <div
                      className="h-9 rounded-xl flex items-center justify-center text-xs font-mono font-bold"
                      style={{
                        background: getHeatBg(cell.value, calendarData.maxVal),
                        color: cell.value > 0 ? 'var(--text-on-accent)' : 'var(--w-text-muted)',
                        border: isToday ? '2px solid var(--w-gold)' : '1px solid var(--w-border)',
                      }}
                    >
                      {cell.day}
                    </div>
                  </Tooltip>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-xs pt-2 border-t" style={{ borderColor: 'var(--w-border)', color: 'var(--w-text-muted)' }}>
              <span>إجمالي الشهر: <strong className="font-mono" style={{ color: 'var(--w-text)' }}>{calendarData.monthTotal}</strong></span>
              <span>أيام نشطة: <strong className="font-mono" style={{ color: 'var(--w-text)' }}>{calendarData.activeDays}/{calendarData.daysInMonth}</strong></span>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: 'var(--w-text-muted)' }}>توزيع التسبيح هذا الأسبوع (السبت ← الجمعة)</span>
              <Tag color="gold" className="m-0 font-mono font-bold inline-flex items-center gap-1">
                <TrendingUp size={12} />
                <span>{tasbeehStats.thisWeekTotal} تسبيحة</span>
              </Tag>
            </div>
            <div className="h-44 flex items-end justify-between gap-1.5 pt-5 pb-1">
              {weekBars.bars.map((bar) => {
                const pct = bar.value > 0 ? Math.max(8, Math.round((bar.value / weekBars.maxVal) * 100)) : 4;
                return (
                  <Tooltip key={bar.dateStr} title={`${bar.label}: ${bar.value} تسبيحة`}>
                    <div className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end min-w-0">
                      {bar.value > 0 && (
                        <span className="text-[10px] font-mono font-bold" style={{ color: 'var(--w-emerald-ink)' }}>
                          {bar.value}
                        </span>
                      )}
                      <div
                        className="w-full max-w-[30px] rounded-t-xl transition-all duration-300"
                        style={{
                          height: `${pct}%`,
                          background: bar.value > 0 ? 'var(--w-emerald)' : 'var(--w-ring-track)',
                        }}
                      />
                      <span
                        className="text-[10px] sm:text-[11px] font-bold truncate max-w-full"
                        style={{ color: bar.dateStr === todayStr ? 'var(--w-emerald-ink)' : 'var(--w-text-muted)' }}
                      >
                        {bar.label}
                      </span>
                    </div>
                  </Tooltip>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
