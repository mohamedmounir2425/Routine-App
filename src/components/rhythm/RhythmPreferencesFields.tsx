import React from 'react';
import type { TodayFocusAnchor, TodayRhythmOptions } from '../../types';

const DAY_CHIPS: Array<{ day: number; label: string }> = [
  { day: 0, label: 'أحد' },
  { day: 1, label: 'إثن' },
  { day: 2, label: 'ثلا' },
  { day: 3, label: 'أرب' },
  { day: 4, label: 'خمي' },
  { day: 5, label: 'جمع' },
  { day: 6, label: 'سبت' },
];

const ANCHOR_OPTIONS: Array<{ value: TodayFocusAnchor; label: string }> = [
  { value: 'balanced', label: 'متوازن بين الكل' },
  { value: 'worship_first', label: 'العبادة أولاً' },
  { value: 'deep_work_first', label: 'التركيز والعمل' },
  { value: 'health_first', label: 'الصحة والحركة' },
];

interface RhythmPreferencesFieldsProps {
  value: TodayRhythmOptions;
  onChange: (next: TodayRhythmOptions) => void;
}

export const RhythmPreferencesFields: React.FC<RhythmPreferencesFieldsProps> = ({
  value,
  onChange,
}) => {
  const workStart = value.workStart || '08:30';
  const workEnd = value.workEnd || '15:00';
  const weekendDays = Array.isArray(value.weekendDays) ? value.weekendDays : [5, 6];
  const postureEnabled = value.postureBreakEnabled !== false;
  const interval = value.postureBreakIntervalMinutes ?? 50;
  const restMinutes = value.restBreakMinutes ?? 15;
  const focusAnchor: TodayFocusAnchor = value.focusAnchor ?? 'balanced';

  const toggleWeekendDay = (day: number) => {
    const next = weekendDays.includes(day)
      ? weekendDays.filter((d) => d !== day)
      : [...weekendDays, day];
    onChange({ ...value, weekendDays: next });
  };

  return (
    <div className="space-y-4 font-['Tajawal']">
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1.5 text-xs font-bold text-text-secondary block">
          <span>بداية الدوام</span>
          <input
            type="time"
            value={workStart}
            onChange={(e) => onChange({ ...value, workStart: e.target.value })}
            className="w-full min-h-11 rounded-xl border border-border-default bg-bg-subtle px-3 text-sm text-text-primary font-mono focus:outline-none focus:border-space-primary"
          />
        </label>
        <label className="space-y-1.5 text-xs font-bold text-text-secondary block">
          <span>نهاية الدوام</span>
          <input
            type="time"
            value={workEnd}
            onChange={(e) => onChange({ ...value, workEnd: e.target.value })}
            className="w-full min-h-11 rounded-xl border border-border-default bg-bg-subtle px-3 text-sm text-text-primary font-mono focus:outline-none focus:border-space-primary"
          />
        </label>
      </div>

      <div className="space-y-2">
        <span className="text-xs font-bold text-text-secondary block">أيام الإجازة الأسبوعية</span>
        <div className="flex flex-wrap gap-1.5">
          {DAY_CHIPS.map(({ day, label }) => {
            const active = weekendDays.includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={active}
                onClick={() => toggleWeekendDay(day)}
                className={`min-h-10 min-w-11 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                  active
                    ? 'border-space-border bg-space-soft text-space-text'
                    : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <span className="text-xs font-bold text-text-secondary block">أولوية التوجيه في صفحة اليوم</span>
        <div className="grid grid-cols-2 gap-2">
          {ANCHOR_OPTIONS.map((opt) => {
            const active = focusAnchor === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ ...value, focusAnchor: opt.value })}
                className={`min-h-10 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                  active
                    ? 'border-space-border bg-space-soft text-space-text'
                    : 'border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-xl border border-border-default bg-bg-subtle px-3.5 py-2.5">
        <div>
          <span className="block text-xs font-bold text-text-primary">تذكير بريك الحركة والتمدد</span>
          <span className="block text-[11px] text-text-muted">تنبيه هادئ أثناء ساعات العمل لحماية الظهر</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={postureEnabled}
          onClick={() => onChange({ ...value, postureBreakEnabled: !postureEnabled })}
          className={`w-11 h-6 rounded-full relative transition-colors cursor-pointer shrink-0 ${
            postureEnabled ? 'bg-space-primary' : 'bg-border-strong'
          }`}
        >
          <span
            className={`size-4 rounded-full bg-bg-surface shadow-sm absolute top-1 transition-all ${
              postureEnabled ? 'end-1' : 'start-1'
            }`}
          />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1.5 text-xs font-bold text-text-secondary block">
          <span>تكرار الحركة (دقيقة)</span>
          <select
            value={interval}
            disabled={!postureEnabled}
            onChange={(e) => onChange({ ...value, postureBreakIntervalMinutes: Number(e.target.value) })}
            className="w-full min-h-11 rounded-xl border border-border-default bg-bg-subtle px-3 text-xs font-bold text-text-primary disabled:opacity-50"
          >
            <option value={30}>كل 30 د</option>
            <option value={45}>كل 45 د</option>
            <option value={50}>كل 50 د</option>
            <option value={60}>كل 60 د</option>
            <option value={90}>كل 90 د</option>
          </select>
        </label>
        <label className="space-y-1.5 text-xs font-bold text-text-secondary block">
          <span>مدة فصلة الراحة</span>
          <select
            value={restMinutes}
            onChange={(e) => onChange({ ...value, restBreakMinutes: Number(e.target.value) })}
            className="w-full min-h-11 rounded-xl border border-border-default bg-bg-subtle px-3 text-xs font-bold text-text-primary"
          >
            <option value={10}>10 دقائق</option>
            <option value={15}>15 دقيقة</option>
            <option value={20}>20 دقيقة</option>
            <option value={30}>30 دقيقة</option>
          </select>
        </label>
      </div>
    </div>
  );
};
