import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, Progress, Segmented, Tag, Tooltip } from 'antd';
import {
  Award,
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Flame,
  GraduationCap,
  Home,
  Infinity as InfinityIcon,
  Layers,
  TrendingUp,
} from 'lucide-react';
import { useWorshipData } from '../WorshipUIProvider';
import { SUNNAH_12_SLOTS } from '../data/worshipCalc';
import { IslamicCornerOrnament, TasbeehIcon } from '../components/WorshipIcons';

type AnalyticsFilter = 'all' | 'tasbeeh' | 'sunnah' | 'quran' | 'learning';
type AnalyticsView = 'calendar' | 'period';
type PeriodRange = '7d' | '30d' | '90d';

// Week starts on Saturday and ends on Friday (Full Arabic day names)
const WEEKDAYS_SAT_TO_FRI = [
  'السبت',
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
];

const JS_DAY_TO_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

const FILTER_META: Record<AnalyticsFilter, { label: string; unit: string; defaultGoal: number }> = {
  all: { label: 'الإنجاز الشامل', unit: 'عبادة', defaultGoal: 5 },
  tasbeeh: { label: 'التسبيح والذكر', unit: 'تسبيحة', defaultGoal: 100 },
  sunnah: { label: 'السنن الرواتب (12 ركعة)', unit: 'ركعة', defaultGoal: 12 },
  quran: { label: 'القرآن (حفظ وتلاوة)', unit: 'صفحة', defaultGoal: 4 },
  learning: { label: 'الدورات والكتب', unit: 'وحدة', defaultGoal: 1 },
};

function formatDateYMD(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Convert JS getDay() (0=Sun..6=Sat) to Sat-first index (0=Sat..6=Fri) */
function satFirstIndex(jsDay: number): number {
  return (jsDay + 1) % 7;
}

function getConsistencyTier(streak: number, weekActiveDays: number): {
  title: string;
  message: string;
} {
  if (streak >= 14 || weekActiveDays >= 6) {
    return {
      title: 'صاحب ورد دائم',
      message: 'ثبات رائع ما شاء الله — «أحب الأعمال إلى الله أدومها وإن قل». استمر على هذا النهج المبارك.',
    };
  }
  if (streak >= 5 || weekActiveDays >= 4) {
    return {
      title: 'همّة عالية',
      message: 'إيقاعك هذا الأسبوع متصاعد ومشجّع — خطوة واحدة صغيرة اليوم تثبّت عادتك للأبد.',
    };
  }
  if (streak >= 1 || weekActiveDays >= 1) {
    return {
      title: 'خطوات ثابتة',
      message: 'بداية طيبة! حافظ على الحد الأدنى في الأيام المزدحمة حتى لا تنقطع سلسلتك.',
    };
  }
  return {
    title: 'بداية مباركة',
    message: 'سجّل أول ذكر أو ركعتين سنة اليوم لتشعل سلسلتك الإيمانية وتبدأ أسبوعك بقوة.',
  };
}

export const WorshipProgress: React.FC = () => {
  const { snapshot } = useWorshipData();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialFilter = (searchParams.get('filter') as AnalyticsFilter) || 'all';
  const [filter, setFilter] = useState<AnalyticsFilter>(
    initialFilter in FILTER_META ? initialFilter : 'all'
  );
  const [viewMode, setViewMode] = useState<AnalyticsView>('calendar');
  const [periodRange, setPeriodRange] = useState<PeriodRange>('7d');

  const today = new Date();
  const [monthCursor, setMonthCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));

  const todayStr = snapshot?.todayStr ?? formatDateYMD(today);

  // Per-pillar today summary (for motivating overview breakdown)
  const pillarToday = useMemo(() => {
    if (!snapshot) return { tasbeeh: 0, sunnah: 0, quran: 0, learning: 0 };
    const tasbeehIds = new Set(snapshot.wirdTargets.filter((w) => w.kind === 'tasbeeh').map((w) => w.id));
    const tasbeeh = snapshot.wirdLogs
      .filter((w) => w.logDate === todayStr && (!w.wirdId || tasbeehIds.has(w.wirdId)))
      .reduce((s, w) => s + w.completedCount, 0);

    const sunnahMap = new Map<string, number>(SUNNAH_12_SLOTS.map((s) => [s.code, s.rakaat]));
    const sunnah = snapshot.prayerLogs
      .filter((p) => p.logDate === todayStr && p.status !== 'missed')
      .reduce((s, p) => s + (sunnahMap.get(p.prayerCode) ?? 0), 0);

    const quran = snapshot.quranLogs
      .filter((q) => q.logDate === todayStr)
      .reduce((s, q) => s + Math.max(1, q.pagesCount || 0), 0);

    const learning = snapshot.learningLogs
      .filter((l) => l.logDate === todayStr)
      .reduce((s, l) => s + l.unitsCompleted, 0);

    return { tasbeeh, sunnah, quran, learning };
  }, [snapshot, todayStr]);

  // Build daily totals map for active filter
  const { dailyMap, totalLifetime, totalDurationSeconds } = useMemo(() => {
    const map = new Map<string, number>();
    if (!snapshot) return { dailyMap: map, totalLifetime: 0, totalDurationSeconds: 0 };

    const add = (date: string, amount: number) => {
      if (!date || amount <= 0) return;
      map.set(date, (map.get(date) ?? 0) + amount);
    };

    let durationSec = 0;

    if (filter === 'tasbeeh' || filter === 'all') {
      const tasbeehIds = new Set(
        snapshot.wirdTargets.filter((w) => w.kind === 'tasbeeh').map((w) => w.id)
      );
      for (const w of snapshot.wirdLogs) {
        if (filter === 'tasbeeh') {
          if (!w.wirdId || tasbeehIds.has(w.wirdId)) {
            add(w.logDate, w.completedCount);
            durationSec += w.durationSeconds || 0;
          }
        } else if (w.completedCount > 0) {
          add(w.logDate, 1);
          durationSec += w.durationSeconds || 0;
        }
      }
    }

    if (filter === 'sunnah' || filter === 'all') {
      const sunnahMap = new Map<string, number>(SUNNAH_12_SLOTS.map((s) => [s.code, s.rakaat]));
      for (const p of snapshot.prayerLogs) {
        if (p.status === 'missed') continue;
        const rakaat = sunnahMap.get(p.prayerCode);
        if (rakaat) {
          add(p.logDate, filter === 'sunnah' ? rakaat : 1);
        }
      }
    }

    if (filter === 'quran' || filter === 'all') {
      for (const q of snapshot.quranLogs) {
        const val = Math.max(1, q.pagesCount || 0);
        add(q.logDate, filter === 'quran' ? val : 1);
      }
    }

    if (filter === 'learning' || filter === 'all') {
      for (const l of snapshot.learningLogs) {
        add(l.logDate, filter === 'learning' ? l.unitsCompleted : 1);
      }
    }

    if (filter === 'all') {
      for (const a of snapshot.azkarLogs) {
        if (a.isFullyCompleted) {
          add(a.date, 1);
          durationSec += a.durationSeconds || 0;
        }
      }
    }

    let lifetime = 0;
    for (const v of map.values()) lifetime += v;
    return { dailyMap: map, totalLifetime: lifetime, totalDurationSeconds: durationSec };
  }, [snapshot, filter]);

  const todayValue = dailyMap.get(todayStr) ?? 0;
  const meta = FILTER_META[filter];
  const dailyGoal =
    filter === 'quran'
      ? Math.max(1, snapshot?.settings.quranDailyGoalPages ?? 4)
      : meta.defaultGoal;

  // Streaks
  const { currentStreak, bestStreak } = useMemo(() => {
    const activeDates = Array.from(dailyMap.entries())
      .filter(([, v]) => v > 0)
      .map(([d]) => d)
      .sort();

    if (activeDates.length === 0) return { currentStreak: 0, bestStreak: 0 };

    let best = 1;
    let run = 1;
    for (let i = 1; i < activeDates.length; i++) {
      const prev = new Date(`${activeDates[i - 1]}T00:00:00`);
      const curr = new Date(`${activeDates[i]}T00:00:00`);
      const diffDays = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays === 1) {
        run++;
        if (run > best) best = run;
      } else if (diffDays > 1) {
        run = 1;
      }
    }

    const set = new Set(activeDates);
    const cursor = new Date(`${todayStr}T00:00:00`);
    if (!set.has(formatDateYMD(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    let current = 0;
    while (set.has(formatDateYMD(cursor))) {
      current++;
      cursor.setDate(cursor.getDate() - 1);
    }

    return { currentStreak: current, bestStreak: best };
  }, [dailyMap, todayStr]);

  // Calendar grid (Saturday -> Friday!)
  const calendarData = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startOffset = satFirstIndex(firstDay.getDay()); // 0=Sat .. 6=Fri

    const cells: Array<{ dateStr: string; day: number; value: number } | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);

    let monthTotal = 0;
    let activeDays = 0;
    let maxVal = 1;

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const value = dailyMap.get(dateStr) ?? 0;
      monthTotal += value;
      if (value > 0) activeDays++;
      if (value > maxVal) maxVal = value;
      cells.push({ dateStr, day, value });
    }

    const monthLabel = firstDay.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
    return { cells, monthTotal, activeDays, daysInMonth, maxVal, monthLabel };
  }, [monthCursor, dailyMap]);

  // Period chart bars: For '7d', show current Saturday -> Friday week!
  const periodData = useMemo(() => {
    const base = new Date(`${todayStr}T00:00:00`);
    const bars: Array<{ dateStr: string; label: string; value: number }> = [];
    let total = 0;
    let activeDays = 0;
    let maxVal = 1;

    if (periodRange === '7d') {
      const offsetFromSat = satFirstIndex(base.getDay());
      const saturday = new Date(base);
      saturday.setDate(base.getDate() - offsetFromSat);

      for (let i = 0; i < 7; i++) {
        const d = new Date(saturday);
        d.setDate(saturday.getDate() + i);
        const ds = formatDateYMD(d);
        const val = dailyMap.get(ds) ?? 0;
        total += val;
        if (val > 0) activeDays++;
        if (val > maxVal) maxVal = val;
        bars.push({
          dateStr: ds,
          label: WEEKDAYS_SAT_TO_FRI[i],
          value: val,
        });
      }
      return {
        bars,
        total,
        activeDays,
        maxVal,
        avgPerDay: Number((total / 7).toFixed(1)),
      };
    }

    const count = periodRange === '30d' ? 30 : 90;
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(base);
      d.setDate(d.getDate() - i);
      const ds = formatDateYMD(d);
      const val = dailyMap.get(ds) ?? 0;
      total += val;
      if (val > 0) activeDays++;
      if (val > maxVal) maxVal = val;
      bars.push({
        dateStr: ds,
        label: `${JS_DAY_TO_AR[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`,
        value: val,
      });
    }

    return {
      bars,
      total,
      activeDays,
      maxVal,
      avgPerDay: Number((total / count).toFixed(1)),
    };
  }, [periodRange, dailyMap, todayStr]);

  // Current Sat->Fri week active count for Motivation Hero
  const currentWeekActiveDays = useMemo(() => {
    const base = new Date(`${todayStr}T00:00:00`);
    const offsetFromSat = satFirstIndex(base.getDay());
    const sat = new Date(base);
    sat.setDate(base.getDate() - offsetFromSat);
    let active = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(sat);
      d.setDate(sat.getDate() + i);
      if ((dailyMap.get(formatDateYMD(d)) ?? 0) > 0) active++;
    }
    return active;
  }, [dailyMap, todayStr]);

  const tier = getConsistencyTier(currentStreak, currentWeekActiveDays);

  const handleFilterChange = (next: AnalyticsFilter) => {
    setFilter(next);
    setSearchParams(next === 'all' ? {} : { filter: next }, { replace: true });
  };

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
      {/* 1. Motivating Consistency Hero Banner */}
      <div
        className="worship-card relative overflow-hidden rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        style={{ borderColor: 'var(--w-emerald-border)' }}
      >
        <IslamicCornerOrnament className="w-20 h-20 absolute -bottom-3 -left-3 pointer-events-none opacity-25" />

        <div className="space-y-1.5 relative z-10 max-w-lg">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold"
              style={{ background: 'var(--w-gold-soft)', color: 'var(--w-gold-ink)' }}
            >
              <Award size={13} />
              <span>{tier.title}</span>
            </span>
            <span className="text-xs font-semibold" style={{ color: 'var(--w-text-muted)' }}>
              {meta.label}
            </span>
          </div>
          <p className="text-xs sm:text-sm font-semibold leading-relaxed m-0" style={{ color: 'var(--w-text)' }}>
            {tier.message}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 relative z-10 worship-inset rounded-2xl px-4 py-3">
          <Progress
            type="circle"
            size={54}
            percent={Math.round((currentWeekActiveDays / 7) * 100)}
            strokeColor="var(--w-emerald)"
            railColor="var(--w-ring-track)"
            format={() => (
              <span className="text-xs font-black font-mono" style={{ color: 'var(--w-text)' }}>
                {currentWeekActiveDays}/7
              </span>
            )}
          />
          <div className="text-xs">
            <div className="font-black" style={{ color: 'var(--w-text)' }}>
              هذا الأسبوع
            </div>
            <div style={{ color: 'var(--w-text-muted)' }}>السبت ← الجمعة</div>
          </div>
        </div>
      </div>

      {/* 2. Multi-Pillar Filter Bar */}
      <div className="worship-card rounded-3xl p-3.5 overflow-x-auto no-scrollbar">
        <Segmented
          block
          value={filter}
          onChange={(v) => handleFilterChange(v as AnalyticsFilter)}
          options={[
            {
              value: 'all',
              label: (
                <span className="inline-flex items-center gap-1">
                  <Layers size={13} />
                  <span>الكل</span>
                </span>
              ),
            },
            {
              value: 'tasbeeh',
              label: (
                <span className="inline-flex items-center gap-1">
                  <TasbeehIcon size={13} />
                  <span>التسبيح</span>
                </span>
              ),
            },
            {
              value: 'sunnah',
              label: (
                <span className="inline-flex items-center gap-1">
                  <Home size={13} />
                  <span>السنن</span>
                </span>
              ),
            },
            {
              value: 'quran',
              label: (
                <span className="inline-flex items-center gap-1">
                  <BookOpen size={13} />
                  <span>القرآن</span>
                </span>
              ),
            },
            {
              value: 'learning',
              label: (
                <span className="inline-flex items-center gap-1">
                  <GraduationCap size={13} />
                  <span>الدورات</span>
                </span>
              ),
            },
          ]}
        />
      </div>

      {/* 3. Interactive 4-Pillar Today Breakdown (visible on 'all') */}
      {filter === 'all' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { id: 'tasbeeh' as const, label: 'التسبيح', value: `${pillarToday.tasbeeh}`, sub: 'تسبيحة اليوم', icon: <TasbeehIcon size={15} /> },
            { id: 'sunnah' as const, label: 'السنن الـ 12', value: `${pillarToday.sunnah}/12`, sub: 'ركعة اليوم', icon: <Home size={15} /> },
            { id: 'quran' as const, label: 'القرآن', value: `${pillarToday.quran}`, sub: 'صفحة اليوم', icon: <BookOpen size={15} /> },
            { id: 'learning' as const, label: 'الدورات والكتب', value: `${pillarToday.learning}`, sub: 'وحدة اليوم', icon: <GraduationCap size={15} /> },
          ].map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => handleFilterChange(card.id)}
              className="worship-card rounded-2xl p-3.5 text-start space-y-1.5 cursor-pointer transition-transform hover:-translate-y-0.5"
            >
              <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--w-emerald-ink)' }}>
                <span>{card.label}</span>
                {card.icon}
              </div>
              <div className="text-xl font-black font-mono" style={{ color: 'var(--w-text)' }}>
                {card.value}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                {card.sub}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* 4. 3 KPI Summary Cards */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <div className="worship-card rounded-3xl p-4 text-center space-y-1.5">
          <div
            className="w-9 h-9 mx-auto rounded-xl flex items-center justify-center"
            style={{ background: 'var(--w-gold-soft)', color: 'var(--w-gold)' }}
          >
            <CalendarDays size={17} />
          </div>
          <div className="text-2xl sm:text-3xl font-black font-mono" style={{ color: 'var(--w-text)' }}>
            {todayValue}
          </div>
          <div className="text-[11px] font-bold" style={{ color: 'var(--w-text-muted)' }}>
            اليوم (هدف {dailyGoal})
          </div>
          <Progress
            percent={Math.min(100, Math.round((todayValue / dailyGoal) * 100))}
            showInfo={false}
            strokeColor="var(--w-emerald)"
            railColor="var(--w-ring-track)"
            size="small"
          />
        </div>

        <div className="worship-card rounded-3xl p-4 text-center space-y-1.5">
          <div
            className="w-9 h-9 mx-auto rounded-xl flex items-center justify-center"
            style={{ background: 'var(--w-gold-soft)', color: 'var(--w-gold)' }}
          >
            <Flame size={17} />
          </div>
          <div className="text-2xl sm:text-3xl font-black font-mono" style={{ color: 'var(--w-text)' }}>
            {currentStreak}
          </div>
          <div className="text-[11px] font-bold" style={{ color: 'var(--w-text-muted)' }}>
            أيام متتالية
          </div>
          <div className="text-[11px] font-semibold" style={{ color: 'var(--w-emerald-ink)' }}>
            الأفضل: {bestStreak} يوم
          </div>
        </div>

        <div className="worship-card rounded-3xl p-4 text-center space-y-1.5">
          <div
            className="w-9 h-9 mx-auto rounded-xl flex items-center justify-center"
            style={{ background: 'var(--w-emerald-soft)', color: 'var(--w-emerald)' }}
          >
            <InfinityIcon size={17} />
          </div>
          <div className="text-2xl sm:text-3xl font-black font-mono" style={{ color: 'var(--w-text)' }}>
            {totalLifetime}
          </div>
          <div className="text-[11px] font-bold" style={{ color: 'var(--w-text-muted)' }}>
            الإجمالي الكلي
          </div>
          <div className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
            {meta.unit}
          </div>
        </div>
      </div>

      {/* 5. Calendar vs Period Switcher */}
      <Segmented
        block
        size="large"
        value={viewMode}
        onChange={(v) => setViewMode(v as AnalyticsView)}
        options={[
          {
            value: 'calendar',
            label: (
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays size={14} />
                <span>التقويم الشهري</span>
              </span>
            ),
          },
          {
            value: 'period',
            label: (
              <span className="inline-flex items-center gap-1.5">
                <BarChart3 size={14} />
                <span>الفترة والرسوم</span>
              </span>
            ),
          },
        ]}
      />

      {viewMode === 'calendar' ? (
        /* MONTHLY HEATMAP CALENDAR (Saturday -> Friday with FULL day names!) */
        <div className="worship-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <Button
              type="text"
              icon={<ChevronRight size={17} />}
              onClick={() =>
                setMonthCursor((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))
              }
            />
            <h3 className="text-sm sm:text-base font-black m-0" style={{ color: 'var(--w-text)' }}>
              {calendarData.monthLabel}
            </h3>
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
              if (!cell) return <div key={`empty-${idx}`} className="h-10" />;
              const isToday = cell.dateStr === todayStr;
              return (
                <Tooltip key={cell.dateStr} title={`${cell.dateStr}: ${cell.value} ${meta.unit}`}>
                  <div
                    className="h-10 rounded-xl flex items-center justify-center text-xs font-mono font-bold transition-transform hover:scale-105"
                    style={{
                      background: getHeatBg(cell.value, calendarData.maxVal),
                      color: cell.value > 0 ? '#ffffff' : 'var(--w-text-muted)',
                      border: isToday ? '2px solid var(--w-gold)' : '1px solid var(--w-border)',
                    }}
                  >
                    {cell.day}
                  </div>
                </Tooltip>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-1.5 text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
            <span>أقل</span>
            {[0, 0.25, 0.5, 0.75, 1].map((lvl, i) => (
              <span
                key={i}
                className="w-3.5 h-3.5 rounded"
                style={{ background: getHeatBg(lvl * 10, 10) }}
              />
            ))}
            <span>أكثر</span>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t text-center" style={{ borderColor: 'var(--w-border)' }}>
            <div>
              <div className="text-base font-black font-mono" style={{ color: 'var(--w-text)' }}>
                {calendarData.monthTotal}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                إجمالي الشهر
              </div>
            </div>
            <div>
              <div className="text-base font-black font-mono" style={{ color: 'var(--w-text)' }}>
                {calendarData.activeDays}/{calendarData.daysInMonth}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                أيام نشطة
              </div>
            </div>
            <div>
              <div className="text-base font-black font-mono" style={{ color: 'var(--w-text)' }}>
                {bestStreak} يوم
              </div>
              <div className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                أفضل سلسلة
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* PERIOD BAR CHART (Sat -> Fri for weekly view!) */
        <div className="worship-card rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Segmented
              size="small"
              value={periodRange}
              onChange={(v) => setPeriodRange(v as PeriodRange)}
              options={[
                { value: '7d', label: 'الأسبوع (السبت-الجمعة)' },
                { value: '30d', label: 'شهر' },
                { value: '90d', label: '3 أشهر' },
              ]}
            />
            <Tag color="gold" className="m-0 font-mono font-bold inline-flex items-center gap-1">
              <TrendingUp size={12} />
              <span>
                المجموع: {periodData.total} {meta.unit}
              </span>
            </Tag>
          </div>

          <div className="h-48 flex items-end justify-between gap-1.5 pt-6 pb-2 px-1">
            {periodData.bars.map((bar) => {
              const pct = bar.value > 0 ? Math.max(8, Math.round((bar.value / periodData.maxVal) * 100)) : 4;
              return (
                <Tooltip key={bar.dateStr} title={`${bar.label} (${bar.dateStr}): ${bar.value} ${meta.unit}`}>
                  <div className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end min-w-0">
                    {periodRange === '7d' && bar.value > 0 && (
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
                    {periodRange === '7d' && (
                      <span
                        className="text-[10px] sm:text-[11px] font-bold truncate max-w-full"
                        style={{
                          color: bar.dateStr === todayStr ? 'var(--w-emerald-ink)' : 'var(--w-text-muted)',
                        }}
                      >
                        {bar.label}
                      </span>
                    )}
                  </div>
                </Tooltip>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t text-center" style={{ borderColor: 'var(--w-border)' }}>
            <div>
              <div className="text-base font-black font-mono" style={{ color: 'var(--w-text)' }}>
                {periodData.avgPerDay}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                المتوسط / يوم
              </div>
            </div>
            <div>
              <div className="text-base font-black font-mono" style={{ color: 'var(--w-text)' }}>
                {periodData.activeDays}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                أيام نشطة
              </div>
            </div>
            <div>
              <div className="text-base font-black font-mono" style={{ color: 'var(--w-text)' }}>
                {Math.max(0, Math.round(totalDurationSeconds / 60))} د
              </div>
              <div className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                وقت الذكر المسجل
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
