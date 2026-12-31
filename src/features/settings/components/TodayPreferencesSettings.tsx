import React from 'react';
import { Calendar } from 'lucide-react';
import { RhythmPreferencesFields } from '../../../components/rhythm/RhythmPreferencesFields';
import { TodayPreferences, DEFAULT_TODAY_PREFERENCES, UserSettings } from '../../../types';

interface TodayPreferencesSettingsProps {
  settings: UserSettings;
  onUpdatePreferences: (prefs: TodayPreferences) => void;
}

export const TodayPreferencesSettings: React.FC<TodayPreferencesSettingsProps> = ({
  settings,
  onUpdatePreferences,
}) => {
  const prefs: TodayPreferences = settings.todayPreferences || DEFAULT_TODAY_PREFERENCES;

  const updateField = <K extends keyof TodayPreferences>(key: K, val: TodayPreferences[K]) => {
    const updated = {
      ...prefs,
      [key]: val,
    };
    onUpdatePreferences(updated);
  };

  const updateSubField = (
    group: 'worshipOptions' | 'workOptions' | 'homeOptions' | 'plansOptions',
    key: string,
    val: boolean
  ) => {
    const updated = {
      ...prefs,
      [group]: {
        ...(prefs[group] || {}),
        [key]: val,
      },
    };
    onUpdatePreferences(updated);
  };

  return (
    <div className="bg-bg-surface border border-border-default rounded-3xl p-5 sm:p-6 space-y-5 shadow-[var(--shadow-card)]">
      <div className="flex items-center gap-3 pb-3 border-b border-border-default">
        <div className="w-10 h-10 rounded-2xl bg-warning-soft border border-warning-border flex items-center justify-center text-warning-text shrink-0">
          <Calendar className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-sm sm:text-base font-bold text-text-primary font-['Tajawal'] flex flex-wrap items-center gap-2">
            <span>تفضيلات مركز التنفيذ اليومي (Today)</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-warning-soft text-warning-text border border-warning-border">
              Single Execution Center
            </span>
          </h3>
          <p className="text-xs text-text-muted mt-0.5">
            تخصيص ما يظهر في صفحة اليوم الرئيسية من أنشطة ومهام ومؤشرات لكل مساحة.
          </p>
        </div>
      </div>

      {/* 1. Worship Section */}
      <div className="p-4 rounded-2xl bg-bg-subtle border border-border-default space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xl shrink-0">🕌</span>
            <div className="min-w-0">
              <h4 className="text-xs sm:text-sm font-bold text-text-primary">مساحة العبادة</h4>
              <p className="text-[11px] text-text-muted">إظهار قسم العبادات في صفحة اليوم</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateField('showWorship', !prefs.showWorship)}
            className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
              prefs.showWorship ? 'bg-success-base' : 'bg-border-strong'
            }`}
            aria-label="تبديل مساحة العبادة في اليوم"
          >
            <span
              className={`w-4 h-4 rounded-full bg-bg-surface shadow-sm absolute top-1 transition-transform ${
                prefs.showWorship ? 'right-1' : 'right-6'
              }`}
            />
          </button>
        </div>

        {prefs.showWorship && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-border-subtle text-xs">
            <label className="min-h-11 flex items-center gap-2 p-2.5 rounded-xl bg-bg-surface border border-border-subtle cursor-pointer hover:border-border-default">
              <input
                type="checkbox"
                checked={prefs.worshipOptions?.prayers ?? true}
                onChange={(e) => updateSubField('worshipOptions', 'prayers', e.target.checked)}
                className="w-4 h-4 accent-space-primary rounded shrink-0"
              />
              <span className="text-text-secondary font-medium">الصلوات الخمس</span>
            </label>
            <label className="min-h-11 flex items-center gap-2 p-2.5 rounded-xl bg-bg-surface border border-border-subtle cursor-pointer hover:border-border-default">
              <input
                type="checkbox"
                checked={prefs.worshipOptions?.azkar ?? true}
                onChange={(e) => updateSubField('worshipOptions', 'azkar', e.target.checked)}
                className="w-4 h-4 accent-space-primary rounded shrink-0"
              />
              <span className="text-text-secondary font-medium">أذكار الصباح والمساء</span>
            </label>
            <label className="min-h-11 flex items-center gap-2 p-2.5 rounded-xl bg-bg-surface border border-border-subtle cursor-pointer hover:border-border-default">
              <input
                type="checkbox"
                checked={prefs.worshipOptions?.quran ?? true}
                onChange={(e) => updateSubField('worshipOptions', 'quran', e.target.checked)}
                className="w-4 h-4 accent-space-primary rounded shrink-0"
              />
              <span className="text-text-secondary font-medium">الورد القرآني</span>
            </label>
          </div>
        )}
      </div>

      {/* 2. Health Section */}
      <div className="p-4 rounded-2xl bg-bg-subtle border border-border-default space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xl shrink-0">🏋️</span>
            <div className="min-w-0">
              <h4 className="text-xs sm:text-sm font-bold text-text-primary">مساحة الصحة والتمارين</h4>
              <p className="text-[11px] text-text-muted">إظهار تمرين اليوم وعداد السلسلة في صفحة اليوم</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateField('showHealth', !prefs.showHealth)}
            className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
              prefs.showHealth ? 'bg-info-base' : 'bg-border-strong'
            }`}
            aria-label="تبديل مساحة الصحة في اليوم"
          >
            <span
              className={`w-4 h-4 rounded-full bg-bg-surface shadow-sm absolute top-1 transition-transform ${
                prefs.showHealth ? 'right-1' : 'right-6'
              }`}
            />
          </button>
        </div>
      </div>

      {/* 3. Work Section */}
      <div className="p-4 rounded-2xl bg-bg-subtle border border-border-default space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xl shrink-0">💼</span>
            <div className="min-w-0">
              <h4 className="text-xs sm:text-sm font-bold text-text-primary">مساحة العمل والمهام</h4>
              <p className="text-[11px] text-text-muted">إظهار مهام العمل ومؤقت التركيز في صفحة اليوم</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateField('showWork', !prefs.showWork)}
            className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
              prefs.showWork ? 'bg-space-primary' : 'bg-border-strong'
            }`}
            aria-label="تبديل مساحة العمل في اليوم"
          >
            <span
              className={`w-4 h-4 rounded-full bg-bg-surface shadow-sm absolute top-1 transition-transform ${
                prefs.showWork ? 'right-1' : 'right-6'
              }`}
            />
          </button>
        </div>

        {prefs.showWork && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-border-subtle text-xs">
            <label className="min-h-11 flex items-center gap-2 p-2.5 rounded-xl bg-bg-surface border border-border-subtle cursor-pointer hover:border-border-default">
              <input
                type="checkbox"
                checked={prefs.workOptions?.top3Only ?? false}
                onChange={(e) => updateSubField('workOptions', 'top3Only', e.target.checked)}
                className="w-4 h-4 accent-space-primary rounded shrink-0"
              />
              <span className="text-text-secondary font-medium">التركيز على أهم 3 مهام ذات أولوية فقط</span>
            </label>
            <label className="min-h-11 flex items-center gap-2 p-2.5 rounded-xl bg-bg-surface border border-border-subtle cursor-pointer hover:border-border-default">
              <input
                type="checkbox"
                checked={prefs.workOptions?.focusTimer ?? true}
                onChange={(e) => updateSubField('workOptions', 'focusTimer', e.target.checked)}
                className="w-4 h-4 accent-space-primary rounded shrink-0"
              />
              <span className="text-text-secondary font-medium">إظهار ويدجت جلسات التركيز السريعة (Pomodoro)</span>
            </label>
          </div>
        )}
      </div>

      {/* 4. Home Section */}
      <div className="p-4 rounded-2xl bg-bg-subtle border border-border-default space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xl shrink-0">🏠</span>
            <div className="min-w-0">
              <h4 className="text-xs sm:text-sm font-bold text-text-primary">مساحة المنزل والصيانة</h4>
              <p className="text-[11px] text-text-muted">إظهار روتين المنزل والإجراءات التالية في اليوم</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateField('showHome', !prefs.showHome)}
            className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
              prefs.showHome ? 'bg-warning-base' : 'bg-border-strong'
            }`}
            aria-label="تبديل مساحة المنزل في اليوم"
          >
            <span
              className={`w-4 h-4 rounded-full bg-bg-surface shadow-sm absolute top-1 transition-transform ${
                prefs.showHome ? 'right-1' : 'right-6'
              }`}
            />
          </button>
        </div>

        {prefs.showHome && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-border-subtle text-xs">
            <label className="min-h-11 flex items-center gap-2 p-2.5 rounded-xl bg-bg-surface border border-border-subtle cursor-pointer hover:border-border-default">
              <input
                type="checkbox"
                checked={prefs.homeOptions?.routines ?? true}
                onChange={(e) => updateSubField('homeOptions', 'routines', e.target.checked)}
                className="w-4 h-4 accent-space-primary rounded shrink-0"
              />
              <span className="text-text-secondary font-medium">إظهار الروتين المنزلي المتكرر</span>
            </label>
            <label className="min-h-11 flex items-center gap-2 p-2.5 rounded-xl bg-bg-surface border border-border-subtle cursor-pointer hover:border-border-default">
              <input
                type="checkbox"
                checked={prefs.homeOptions?.nextActionsOnly ?? true}
                onChange={(e) => updateSubField('homeOptions', 'nextActionsOnly', e.target.checked)}
                className="w-4 h-4 accent-space-primary rounded shrink-0"
              />
              <span className="text-text-secondary font-medium">إظهار الإجراء التالي فقط لكل مشروع</span>
            </label>
          </div>
        )}
      </div>

      {/* 5. Plans Section */}
      <div className="p-4 rounded-2xl bg-bg-subtle border border-border-default space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xl shrink-0">🎯</span>
            <div className="min-w-0">
              <h4 className="text-xs sm:text-sm font-bold text-text-primary">مساحة الخطط والأهداف</h4>
              <p className="text-[11px] text-text-muted">إظهار مؤشرات تقدم الخطط الاستراتيجية ومهامها المرتبطة</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateField('showPlans', !prefs.showPlans)}
            className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
              prefs.showPlans ? 'bg-space-primary' : 'bg-border-strong'
            }`}
            aria-label="تبديل مساحة الخطط في اليوم"
          >
            <span
              className={`w-4 h-4 rounded-full bg-bg-surface shadow-sm absolute top-1 transition-transform ${
                prefs.showPlans ? 'right-1' : 'right-6'
              }`}
            />
          </button>
        </div>

        {prefs.showPlans && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-border-subtle text-xs">
            <label className="min-h-11 flex items-center gap-2 p-2.5 rounded-xl bg-bg-surface border border-border-subtle cursor-pointer hover:border-border-default">
              <input
                type="checkbox"
                checked={prefs.plansOptions?.showActiveProgress ?? true}
                onChange={(e) => updateSubField('plansOptions', 'showActiveProgress', e.target.checked)}
                className="w-4 h-4 accent-space-primary rounded shrink-0"
              />
              <span className="text-text-secondary font-medium">إظهار شريط التقدم للخطط النشطة</span>
            </label>
            <label className="min-h-11 flex items-center gap-2 p-2.5 rounded-xl bg-bg-surface border border-border-subtle cursor-pointer hover:border-border-default">
              <input
                type="checkbox"
                checked={prefs.plansOptions?.showDailyActions ?? true}
                onChange={(e) => updateSubField('plansOptions', 'showDailyActions', e.target.checked)}
                className="w-4 h-4 accent-space-primary rounded shrink-0"
              />
              <span className="text-text-secondary font-medium">إظهار وربط المهام ذات الصلة بالخطط</span>
            </label>
          </div>
        )}
      </div>

      {/* Finance Reminders Toggle */}
      <div className="p-4 rounded-2xl bg-bg-subtle border border-border-default">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-bold text-text-primary">الماليات (الالتزامات والجمعيات)</h4>
            <p className="text-[11px] text-text-muted">إظهار تذكير قبل موعد استحقاق الفواتير والجمعيات بـ 3 أيام</p>
          </div>
          <button
            type="button"
            onClick={() => updateField('showFinance', prefs.showFinance === false)}
            className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
              prefs.showFinance !== false ? 'bg-space-primary' : 'bg-border-strong'
            }`}
            aria-label="تبديل تذكيرات الماليات في اليوم"
          >
            <span
              className={`w-4 h-4 rounded-full bg-bg-surface shadow-sm absolute top-1 transition-transform ${
                prefs.showFinance !== false ? 'right-1' : 'right-6'
              }`}
            />
          </button>
        </div>
      </div>
      {/* Day Rhythm & Work Schedule (Synced with Today preferences modal) */}
      <div className="p-4 rounded-2xl bg-bg-subtle border border-border-default space-y-3">
        <div>
          <h4 className="text-xs sm:text-sm font-bold text-text-primary">إيقاع اليوم وساعات العمل</h4>
          <p className="text-[11px] text-text-muted">نفس الإعدادات المستخدمة في صفحة اليوم وتذكيرات الحركة</p>
        </div>
        <RhythmPreferencesFields
          value={prefs.rhythmOptions || DEFAULT_TODAY_PREFERENCES.rhythmOptions!}
          onChange={(nextRhythm) => onUpdatePreferences({ ...prefs, rhythmOptions: nextRhythm })}
        />
      </div>
    </div>
  );
};
