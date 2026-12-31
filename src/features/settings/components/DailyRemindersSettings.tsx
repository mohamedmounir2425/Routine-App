import React from 'react';
import { Bell, Send, Clock, Armchair } from 'lucide-react';
import { UserSettings } from '../../../types';

interface DailyRemindersSettingsProps {
  settings: UserSettings;
  onToggle: <K extends keyof UserSettings>(key: K, val: UserSettings[K]) => void;
  notificationStatus: string;
  onRequestNotification: () => void;
  onSendTestNotification: () => void;
}

export const DailyRemindersSettings: React.FC<DailyRemindersSettingsProps> = ({
  settings,
  onToggle,
  notificationStatus,
  onRequestNotification,
  onSendTestNotification,
}) => {
  return (
    <div className="bg-bg-surface border border-border-default rounded-3xl p-5 sm:p-6 space-y-4 shadow-[var(--shadow-card)]">
      {/* Section Header */}
      <div className="flex items-center gap-3 pb-3 border-b border-border-default">
        <div className="w-10 h-10 rounded-2xl bg-info-soft border border-info-border flex items-center justify-center text-info-text shrink-0">
          <Bell className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-sm sm:text-base font-bold text-text-primary font-['Tajawal']">
            تذكيرات التمرين والاستراحة
          </h3>
          <p className="text-xs text-text-muted mt-0.5">
            إشعارات المتصفح الذكية لتثبيت الاستمرارية وحماية عمودك الفقري
          </p>
        </div>
      </div>

      {/* Permission Status */}
      <div className="flex items-center justify-between gap-3 py-2 border-b border-border-subtle">
        <div>
          <div className="text-xs font-bold text-text-primary">إشعارات النظام والمتصفح</div>
          <div className="text-[11px] text-text-muted">
            الحالة: {notificationStatus === 'granted' ? 'مفعلة ومسموح بها ✓' : notificationStatus === 'denied' ? 'محظورة في إعدادات المتصفح' : 'تحتاج إذن تفعيل'}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {notificationStatus !== 'granted' ? (
            <button
              type="button"
              onClick={onRequestNotification}
              className="min-h-11 px-3 py-1.5 rounded-xl bg-info-soft text-info-text border border-info-border text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
            >
              تفعيل الإشعارات
            </button>
          ) : (
            <button
              type="button"
              onClick={onSendTestNotification}
              className="min-h-11 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-success-soft text-success-text border border-success-border text-xs font-bold hover:bg-success-base hover:text-on-accent transition-all cursor-pointer select-none"
              title="إرسال إشعار تجريبي فوري"
            >
              <Send className="w-3 h-3" />
              <span>إشعار تجريبي 🔔</span>
            </button>
          )}
        </div>
      </div>

      {/* Daily Workout Reminder Toggle */}
      <div className="flex items-center justify-between gap-3 py-2 border-b border-border-subtle">
        <div>
          <div className="text-xs font-bold text-text-primary flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-success-text" />
            <span>تذكير التمرين اليومي</span>
          </div>
          <div className="text-[11px] text-text-muted">
            تنبيهك إذا لم تكن قد تمرنت بعد بحلول الوقت المحدد
          </div>
        </div>
        <button
          type="button"
          onClick={() => onToggle('reminderEnabled', !settings.reminderEnabled)}
          className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
            settings.reminderEnabled ? 'bg-success-base' : 'bg-border-strong'
          }`}
          aria-label="تبديل تذكير التمرين اليومي"
        >
          <span
            className={`w-4 h-4 rounded-full bg-bg-surface shadow-sm absolute top-1 transition-transform ${
              settings.reminderEnabled ? 'right-1' : 'right-6'
            }`}
          />
        </button>
      </div>

      {/* Preferred Workout Time */}
      {settings.reminderEnabled && (
        <div className="flex items-center justify-between gap-3 py-2 border-b border-border-subtle animate-in fade-in">
          <div>
            <div className="text-xs font-bold text-text-primary">وقت التذكير المفضل</div>
            <div className="text-[11px] text-text-muted">الوقت الأنسب لك في اليوم (مثلاً: 18:30)</div>
          </div>
          <input
            type="time"
            value={settings.reminderTime || '18:30'}
            onChange={(e) => onToggle('reminderTime', e.target.value)}
            className="min-h-11 bg-bg-subtle border border-border-default rounded-xl px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-space-primary font-['Inter']"
          />
        </div>
      )}

      {/* Work Break Reminder Toggle */}
      <div className="flex items-center justify-between gap-3 py-2 border-b border-border-subtle">
        <div>
          <div className="text-xs font-bold text-text-primary flex items-center gap-1.5">
            <Armchair className="w-3.5 h-3.5 text-info-text" />
            <span>تذكير استراحة المكتب والتمدد</span>
          </div>
          <div className="text-[11px] text-text-muted">
            تذكيرك كل فترة للوقوف والتمدد لمدة 60 ثانية لحماية فقرات ظهرك
          </div>
        </div>
        <button
          type="button"
          onClick={() => onToggle('workBreakReminderEnabled', !settings.workBreakReminderEnabled)}
          className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
            settings.workBreakReminderEnabled ? 'bg-info-base' : 'bg-border-strong'
          }`}
          aria-label="تبديل تذكير استراحة المكتب"
        >
          <span
            className={`w-4 h-4 rounded-full bg-bg-surface shadow-sm absolute top-1 transition-transform ${
              settings.workBreakReminderEnabled ? 'right-1' : 'right-6'
            }`}
          />
        </button>
      </div>

      {/* Work Break Interval */}
      {settings.workBreakReminderEnabled && (
        <div className="flex items-center justify-between gap-3 py-2 animate-in fade-in">
          <div>
            <div className="text-xs font-bold text-text-primary">تكرار استراحة العمل</div>
            <div className="text-[11px] text-text-muted">المدة بين كل استراحة تمدد والأخرى</div>
          </div>
          <select
            value={settings.workBreakIntervalMinutes || 45}
            onChange={(e) => onToggle('workBreakIntervalMinutes', Number(e.target.value))}
            className="min-h-11 bg-bg-subtle border border-border-default rounded-xl px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-space-primary cursor-pointer"
          >
            <option value={30}>كل 30 دقيقة</option>
            <option value={45}>كل 45 دقيقة (موصى به)</option>
            <option value={60}>كل 60 دقيقة</option>
          </select>
        </div>
      )}
    </div>
  );
};
