import React, { useEffect, useState } from 'react';
import { Clock3, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { TodayPreferences, DEFAULT_TODAY_PREFERENCES } from '../../../types';
import { normalizeTodayPreferences, saveTodayPreferences } from '../todayPreferencesService';
import { TODAY_SPACE_META, WEEKDAY_CHIPS_AR } from '../todaySpaceMeta';
import { updateUserSettings } from '../../../db';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';

interface TodayPreferencesModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentPreferences: TodayPreferences;
  onSavePreferences: (prefs: TodayPreferences) => void;
}

const POSTURE_INTERVALS = [45, 50, 60, 90] as const;
const REST_PRESETS = [10, 15, 20] as const;

export const TodayPreferencesModal: React.FC<TodayPreferencesModalProps> = ({
  isOpen,
  onClose,
  currentPreferences,
  onSavePreferences,
}) => {
  const [prefs, setPrefs] = useState<TodayPreferences>(() =>
    normalizeTodayPreferences(currentPreferences)
  );

  useEffect(() => {
    if (isOpen) {
      setPrefs(normalizeTodayPreferences(currentPreferences));
    }
  }, [isOpen, currentPreferences]);

  const rhythm = prefs.rhythmOptions ?? DEFAULT_TODAY_PREFERENCES.rhythmOptions!;
  const weekendDays = rhythm.weekendDays ?? [5, 6];

  const handleToggle = (key: 'showWorship' | 'showHealth' | 'showWork' | 'showHome' | 'showPlans') => {
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const updateRhythm = (partial: NonNullable<TodayPreferences['rhythmOptions']>) => {
    setPrefs((prev) => ({
      ...prev,
      rhythmOptions: {
        ...DEFAULT_TODAY_PREFERENCES.rhythmOptions,
        ...(prev.rhythmOptions || {}),
        ...partial,
      },
    }));
  };

  const toggleWeekendDay = (day: number) => {
    const next = weekendDays.includes(day)
      ? weekendDays.filter((d) => d !== day)
      : [...weekendDays, day].sort((a, b) => a - b);
    updateRhythm({ weekendDays: next });
  };

  const handleSave = () => {
    const normalized = normalizeTodayPreferences(prefs);
    saveTodayPreferences(normalized);
    updateUserSettings({ todayPreferences: normalized }).catch(console.error);
    onSavePreferences(normalized);
    onClose();
  };

  const handleReset = () => {
    setPrefs(normalizeTodayPreferences(DEFAULT_TODAY_PREFERENCES));
  };

  const WorshipIcon = TODAY_SPACE_META.worship.icon;
  const HealthIcon = TODAY_SPACE_META.health.icon;
  const WorkIcon = TODAY_SPACE_META.work.icon;
  const HomeIcon = TODAY_SPACE_META.home.icon;
  const PlansIcon = TODAY_SPACE_META.plans.icon;
  const FinanceIcon = TODAY_SPACE_META.finance.icon;

  return (
    <ResponsiveOverlay
      open={isOpen}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      kind="form"
      desktopVariant="modal"
      dir="rtl"
      title="تخصيص شاشة اليوم"
      description="اضبط إيقاع يومك وأوقات الدوام والمساحات الظاهرة"
      icon={
        <div className="size-9 rounded-xl bg-space-soft border border-space-border flex items-center justify-center text-space-text shrink-0">
          <SlidersHorizontal className="size-4" />
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-11 px-2 flex items-center gap-1.5 text-xs text-text-muted hover:text-text-primary font-medium cursor-pointer transition-colors"
          >
            <RefreshCw className="size-3.5" />
            <span>استعادة الافتراضي</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 px-4 rounded-xl bg-bg-subtle hover:bg-bg-surface-elevated border border-border-default text-text-secondary font-bold text-xs cursor-pointer transition-colors"
            >
              إلغاء
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg font-black text-xs cursor-pointer transition-all"
            >
              حفظ التفضيلات
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-5 font-['Tajawal']">
        {/* Section 1: Day Rhythm & Work Schedule */}
        <section className="space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-black text-text-secondary">
            <Clock3 className="size-3.5 text-space-text" />
            <span>إيقاع يومك والعمل</span>
          </div>

          <div className="rounded-2xl bg-bg-subtle border border-border-default p-3.5 space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] font-bold text-text-muted block">بداية الدوام</span>
                <input
                  type="time"
                  dir="ltr"
                  value={rhythm.workStart || '08:30'}
                  onChange={(e) => updateRhythm({ workStart: e.target.value })}
                  className="w-full min-h-11 px-3 rounded-xl bg-bg-surface border border-border-default text-xs font-mono text-text-primary focus:outline-none focus:border-space-primary"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-bold text-text-muted block">نهاية الدوام</span>
                <input
                  type="time"
                  dir="ltr"
                  value={rhythm.workEnd || '15:00'}
                  onChange={(e) => updateRhythm({ workEnd: e.target.value })}
                  className="w-full min-h-11 px-3 rounded-xl bg-bg-surface border border-border-default text-xs font-mono text-text-primary focus:outline-none focus:border-space-primary"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-text-muted block">أيام الإجازة الأسبوعية</span>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_CHIPS_AR.map((day) => {
                  const selected = weekendDays.includes(day.day);
                  return (
                    <button
                      key={day.day}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleWeekendDay(day.day)}
                      className={cn(
                        'min-h-11 px-2.5 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors',
                        selected
                          ? 'border-space-border bg-space-soft text-space-text'
                          : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary'
                      )}
                    >
                      {day.short}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-border-subtle pt-3 space-y-2.5">
              <label className="flex items-center justify-between gap-2 min-h-11 cursor-pointer">
                <span className="text-xs font-bold text-text-primary">
                  تذكير بريك الحركة والظهر أثناء الدوام
                </span>
                <input
                  type="checkbox"
                  checked={rhythm.postureBreakEnabled !== false}
                  onChange={(e) => updateRhythm({ postureBreakEnabled: e.target.checked })}
                  className="w-5 h-5 rounded accent-space-primary cursor-pointer"
                />
              </label>

              {rhythm.postureBreakEnabled !== false && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-text-muted block">كل كم دقيقة؟</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {POSTURE_INTERVALS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        aria-pressed={(rhythm.postureBreakIntervalMinutes ?? 50) === mins}
                        onClick={() => updateRhythm({ postureBreakIntervalMinutes: mins })}
                        className={cn(
                          'min-h-11 rounded-xl border text-xs font-mono font-bold cursor-pointer transition-colors',
                          (rhythm.postureBreakIntervalMinutes ?? 50) === mins
                            ? 'border-space-border bg-space-soft text-space-text'
                            : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary'
                        )}
                      >
                        {mins} د
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-bold text-text-muted block">
                  مدة الاستراحة القصيرة الافتراضية
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {REST_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      aria-pressed={(rhythm.restBreakMinutes ?? 15) === mins}
                      onClick={() => updateRhythm({ restBreakMinutes: mins })}
                      className={cn(
                        'min-h-11 rounded-xl border text-xs font-mono font-bold cursor-pointer transition-colors',
                        (rhythm.restBreakMinutes ?? 15) === mins
                          ? 'border-space-border bg-space-soft text-space-text'
                          : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary'
                      )}
                    >
                      {mins} د
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Visible Spaces */}
        <section className="space-y-2.5">
          <div className="text-xs font-black text-text-secondary">المساحات الظاهرة في اليوم</div>

          {/* 1. Worship */}
          <div className="p-3 rounded-2xl bg-bg-subtle border border-border-default space-y-2">
            <label className="flex items-center justify-between gap-2 cursor-pointer min-h-11">
              <span className="text-sm font-bold text-text-primary flex items-center gap-2.5">
                <span className={cn('grid size-8 place-items-center rounded-lg', TODAY_SPACE_META.worship.iconBgClass)}>
                  <WorshipIcon className="size-4" />
                </span>
                <span>مساحة العبادة</span>
              </span>
              <input
                type="checkbox"
                checked={prefs.showWorship}
                onChange={() => handleToggle('showWorship')}
                className="w-5 h-5 rounded accent-space-primary cursor-pointer"
              />
            </label>
            {prefs.showWorship && (
              <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-border-subtle text-xs text-text-secondary">
                <label className="flex items-center gap-1.5 min-h-11 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.worshipOptions?.prayers !== false}
                    onChange={(e) =>
                      setPrefs((prev) => ({
                        ...prev,
                        worshipOptions: { ...(prev.worshipOptions || {}), prayers: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 rounded accent-space-primary"
                  />
                  <span>الصلوات</span>
                </label>
                <label className="flex items-center gap-1.5 min-h-11 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.worshipOptions?.azkar !== false}
                    onChange={(e) =>
                      setPrefs((prev) => ({
                        ...prev,
                        worshipOptions: { ...(prev.worshipOptions || {}), azkar: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 rounded accent-space-primary"
                  />
                  <span>الأذكار</span>
                </label>
                <label className="flex items-center gap-1.5 min-h-11 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.worshipOptions?.quran !== false}
                    onChange={(e) =>
                      setPrefs((prev) => ({
                        ...prev,
                        worshipOptions: { ...(prev.worshipOptions || {}), quran: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 rounded accent-space-primary"
                  />
                  <span>القرآن</span>
                </label>
              </div>
            )}
          </div>

          {/* 2. Health */}
          <label className="p-3 rounded-2xl bg-bg-subtle border border-border-default flex items-center justify-between gap-2 min-h-11 cursor-pointer">
            <span className="text-sm font-bold text-text-primary flex items-center gap-2.5">
              <span className={cn('grid size-8 place-items-center rounded-lg', TODAY_SPACE_META.health.iconBgClass)}>
                <HealthIcon className="size-4" />
              </span>
              <span>مساحة الصحة والتمارين</span>
            </span>
            <input
              type="checkbox"
              checked={prefs.showHealth}
              onChange={() => handleToggle('showHealth')}
              className="w-5 h-5 rounded accent-space-primary cursor-pointer"
            />
          </label>

          {/* 3. Work */}
          <div className="p-3 rounded-2xl bg-bg-subtle border border-border-default space-y-2">
            <label className="flex items-center justify-between gap-2 cursor-pointer min-h-11">
              <span className="text-sm font-bold text-text-primary flex items-center gap-2.5">
                <span className={cn('grid size-8 place-items-center rounded-lg', TODAY_SPACE_META.work.iconBgClass)}>
                  <WorkIcon className="size-4" />
                </span>
                <span>مساحة العمل</span>
              </span>
              <input
                type="checkbox"
                checked={prefs.showWork}
                onChange={() => handleToggle('showWork')}
                className="w-5 h-5 rounded accent-space-primary cursor-pointer"
              />
            </label>
            {prefs.showWork && (
              <div className="pt-2 border-t border-border-subtle text-xs text-text-secondary">
                <label className="flex items-center gap-2 min-h-11 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.workOptions?.top3Only === true}
                    onChange={(e) =>
                      setPrefs((prev) => ({
                        ...prev,
                        workOptions: { ...(prev.workOptions || {}), top3Only: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 rounded accent-space-primary"
                  />
                  <span>التركيز على أهم ٣ أولويات فقط</span>
                </label>
              </div>
            )}
          </div>

          {/* 4. Home */}
          <div className="p-3 rounded-2xl bg-bg-subtle border border-border-default space-y-2">
            <label className="flex items-center justify-between gap-2 cursor-pointer min-h-11">
              <span className="text-sm font-bold text-text-primary flex items-center gap-2.5">
                <span className={cn('grid size-8 place-items-center rounded-lg', TODAY_SPACE_META.home.iconBgClass)}>
                  <HomeIcon className="size-4" />
                </span>
                <span>مساحة المنزل والمشاريع</span>
              </span>
              <input
                type="checkbox"
                checked={prefs.showHome}
                onChange={() => handleToggle('showHome')}
                className="w-5 h-5 rounded accent-space-primary cursor-pointer"
              />
            </label>
            {prefs.showHome && (
              <div className="space-y-1 pt-2 border-t border-border-subtle text-xs text-text-secondary">
                <label className="flex items-center gap-2 min-h-11 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.homeOptions?.nextActionsOnly === true}
                    onChange={(e) =>
                      setPrefs((prev) => ({
                        ...prev,
                        homeOptions: { ...(prev.homeOptions || {}), nextActionsOnly: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 rounded accent-space-primary"
                  />
                  <span>الاقتصار على الخطوة القادمة للمشاريع</span>
                </label>
                <label className="flex items-center gap-2 min-h-11 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.homeOptions?.routines !== false}
                    onChange={(e) =>
                      setPrefs((prev) => ({
                        ...prev,
                        homeOptions: { ...(prev.homeOptions || {}), routines: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 rounded accent-space-primary"
                  />
                  <span>إظهار الروتين المنزلي المتكرر</span>
                </label>
              </div>
            )}
          </div>

          {/* 5. Plans */}
          <div className="p-3 rounded-2xl bg-bg-subtle border border-border-default space-y-2">
            <label className="flex items-center justify-between gap-2 cursor-pointer min-h-11">
              <span className="text-sm font-bold text-text-primary flex items-center gap-2.5">
                <span className={cn('grid size-8 place-items-center rounded-lg', TODAY_SPACE_META.plans.iconBgClass)}>
                  <PlansIcon className="size-4" />
                </span>
                <span>مساحة الخطط والأهداف</span>
              </span>
              <input
                type="checkbox"
                checked={prefs.showPlans}
                onChange={() => handleToggle('showPlans')}
                className="w-5 h-5 rounded accent-space-primary cursor-pointer"
              />
            </label>
            {prefs.showPlans && (
              <div className="space-y-1 pt-2 border-t border-border-subtle text-xs text-text-secondary">
                <label className="flex items-center gap-2 min-h-11 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.plansOptions?.showActiveProgress !== false}
                    onChange={(e) =>
                      setPrefs((prev) => ({
                        ...prev,
                        plansOptions: { ...(prev.plansOptions || {}), showActiveProgress: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 rounded accent-space-primary"
                  />
                  <span>إظهار ملخص تقدم الخطط النشطة</span>
                </label>
                <label className="flex items-center gap-2 min-h-11 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.plansOptions?.showDailyActions !== false}
                    onChange={(e) =>
                      setPrefs((prev) => ({
                        ...prev,
                        plansOptions: { ...(prev.plansOptions || {}), showDailyActions: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 rounded accent-space-primary"
                  />
                  <span>إظهار خطوات الخطط في جدول اليوم</span>
                </label>
              </div>
            )}
          </div>

          {/* 6. Finance */}
          <label className="p-3 rounded-2xl bg-bg-subtle border border-border-default flex items-center justify-between gap-2 min-h-11 cursor-pointer">
            <span className="text-sm font-bold text-text-primary flex items-center gap-2.5">
              <span className={cn('grid size-8 place-items-center rounded-lg', TODAY_SPACE_META.finance.iconBgClass)}>
                <FinanceIcon className="size-4" />
              </span>
              <span>الماليات (الحصالات والالتزامات)</span>
            </span>
            <input
              type="checkbox"
              checked={prefs.showFinance !== false}
              onChange={() =>
                setPrefs((prev) => ({ ...prev, showFinance: prev.showFinance === false }))
              }
              className="w-5 h-5 rounded accent-space-primary cursor-pointer"
            />
          </label>
        </section>
      </div>
    </ResponsiveOverlay>
  );
};
