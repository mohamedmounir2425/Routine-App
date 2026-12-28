import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, SlidersHorizontal, RefreshCw } from 'lucide-react';
import { TodayPreferences, DEFAULT_TODAY_PREFERENCES } from '../../../types';
import { saveTodayPreferences } from '../todayPreferencesService';
import { updateUserSettings } from '../../../db';

interface TodayPreferencesModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentPreferences: TodayPreferences;
  onSavePreferences: (prefs: TodayPreferences) => void;
}

export const TodayPreferencesModal: React.FC<TodayPreferencesModalProps> = ({
  isOpen,
  onClose,
  currentPreferences,
  onSavePreferences,
}) => {
  const [prefs, setPrefs] = useState<TodayPreferences>({ ...currentPreferences });

  if (!isOpen || typeof document === 'undefined') return null;

  const handleToggle = (key: keyof TodayPreferences) => {
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = () => {
    saveTodayPreferences(prefs);
    updateUserSettings({ todayPreferences: prefs }).catch(console.error);
    onSavePreferences(prefs);
    onClose();
  };

  const handleReset = () => {
    setPrefs({ ...DEFAULT_TODAY_PREFERENCES });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[var(--z-overlay)] flex items-end md:items-center justify-center p-0 md:p-4 bg-[var(--bg-overlay)] backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        dir="rtl"
        className="relative z-[var(--z-modal)] w-full max-w-lg bg-bg-surface-elevated rounded-t-3xl rounded-b-none md:rounded-3xl border border-border-default shadow-[var(--shadow-elevated)] max-h-[90dvh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 p-4 sm:p-5 border-b border-border-default bg-bg-surface shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-space-soft border border-space-border flex items-center justify-center text-space-text shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-black text-text-primary font-['Tajawal'] truncate">
                تخصيص شاشة اليوم
              </h3>
              <p className="text-xs text-text-muted truncate">
                تحكم في المساحات والأنواع التي تظهر في جدولك اليومي
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-11 min-h-11 p-2 rounded-xl bg-bg-subtle hover:bg-bg-surface-elevated border border-border-default text-text-muted hover:text-text-primary flex items-center justify-center cursor-pointer transition-colors shrink-0"
            title="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3.5">
          {/* 1. Worship Space */}
          <div className="p-3.5 rounded-2xl bg-bg-subtle border border-border-default space-y-2.5">
            <label className="flex items-center justify-between gap-2 cursor-pointer min-h-11">
              <span className="text-sm font-bold text-text-primary flex items-center gap-2">
                <span>🕌</span>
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
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border-subtle text-xs text-text-secondary">
                <label className="flex items-center gap-1.5 min-h-9 cursor-pointer">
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

                <label className="flex items-center gap-1.5 min-h-9 cursor-pointer">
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

                <label className="flex items-center gap-1.5 min-h-9 cursor-pointer">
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
                  <span>ورد القرآن</span>
                </label>
              </div>
            )}
          </div>

          {/* 2. Health Space */}
          <label className="p-3.5 rounded-2xl bg-bg-subtle border border-border-default flex items-center justify-between gap-2 min-h-11 cursor-pointer">
            <span className="text-sm font-bold text-text-primary flex items-center gap-2">
              <span>🏋️</span>
              <span>مساحة الصحة والتمارين</span>
            </span>
            <input
              type="checkbox"
              checked={prefs.showHealth}
              onChange={() => handleToggle('showHealth')}
              className="w-5 h-5 rounded accent-space-primary cursor-pointer"
            />
          </label>

          {/* 3. Work Space */}
          <div className="p-3.5 rounded-2xl bg-bg-subtle border border-border-default space-y-2.5">
            <label className="flex items-center justify-between gap-2 cursor-pointer min-h-11">
              <span className="text-sm font-bold text-text-primary flex items-center gap-2">
                <span>💼</span>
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
                <label className="flex items-center gap-2 min-h-9 cursor-pointer">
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
                  <span>التركيز على أهم ٣ أولويات فقط (Top 3 Focus)</span>
                </label>
              </div>
            )}
          </div>

          {/* 4. Home Space */}
          <div className="p-3.5 rounded-2xl bg-bg-subtle border border-border-default space-y-2.5">
            <label className="flex items-center justify-between gap-2 cursor-pointer min-h-11">
              <span className="text-sm font-bold text-text-primary flex items-center gap-2">
                <span>🏠</span>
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
              <div className="space-y-1.5 pt-2 border-t border-border-subtle text-xs text-text-secondary">
                <label className="flex items-center gap-2 min-h-9 cursor-pointer">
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
                  <span>الاقتصار على الخطوة القادمة للمشاريع (Next Actions Only)</span>
                </label>

                <label className="flex items-center gap-2 min-h-9 cursor-pointer">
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

          {/* 5. Plans Space */}
          <div className="p-3.5 rounded-2xl bg-bg-subtle border border-border-default space-y-2.5">
            <label className="flex items-center justify-between gap-2 cursor-pointer min-h-11">
              <span className="text-sm font-bold text-text-primary flex items-center gap-2">
                <span>🎯</span>
                <span>مساحة الخطط الاستراتيجية</span>
              </span>
              <input
                type="checkbox"
                checked={prefs.showPlans}
                onChange={() => handleToggle('showPlans')}
                className="w-5 h-5 rounded accent-space-primary cursor-pointer"
              />
            </label>

            {prefs.showPlans && (
              <div className="space-y-1.5 pt-2 border-t border-border-subtle text-xs text-text-secondary">
                <label className="flex items-center gap-2 min-h-9 cursor-pointer">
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
                  <span>إظهار بطاقات تقدم الخطط النشطة</span>
                </label>

                <label className="flex items-center gap-2 min-h-9 cursor-pointer">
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
                  <span>إظهار خطوات الخطط في قائمة اليوم</span>
                </label>
              </div>
            )}
          </div>

          {/* Finance Space Preferences */}
          <div className="p-3.5 rounded-2xl bg-bg-subtle border border-border-default space-y-2.5">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-sm font-bold text-text-primary flex items-center gap-2">
                <span>الماليات (تذكير الالتزامات والجمعيات)</span>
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
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-4 sm:p-5 border-t border-border-default bg-bg-surface shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-11 px-2 flex items-center gap-1.5 text-xs text-text-muted hover:text-text-primary font-medium cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>استعادة الافتراضي</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 px-4 py-2 rounded-xl bg-bg-subtle hover:bg-bg-surface-elevated border border-border-default text-text-secondary font-bold text-xs cursor-pointer transition-colors"
            >
              إلغاء
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="min-h-11 px-5 py-2 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg font-black text-xs cursor-pointer transition-all shadow-lg"
            >
              حفظ التفضيلات
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
