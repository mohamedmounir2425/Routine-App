import React from 'react';
import { Video, PlayCircle, VolumeX, Repeat, Sparkles } from 'lucide-react';
import { UserSettings } from '../../../types';

interface WorkoutVideoSettingsProps {
  settings: UserSettings;
  onToggle: <K extends keyof UserSettings>(key: K, val: UserSettings[K]) => void;
}

export const WorkoutVideoSettings: React.FC<WorkoutVideoSettingsProps> = ({
  settings,
  onToggle,
}) => {
  return (
    <div className="bg-bg-surface border border-border-default rounded-3xl p-5 sm:p-6 space-y-4 shadow-[var(--shadow-card)]">
      <div className="flex items-center justify-between pb-3 border-b border-border-default">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-danger-soft border border-danger-border flex items-center justify-center text-danger-text shrink-0">
            <Video className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-text-primary font-['Tajawal'] flex flex-wrap items-center gap-2">
              <span>مشغل التمارين وعرض الفيديو</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-danger-soft text-danger-text border border-danger-border">
                YouTube & Video
              </span>
            </h3>
            <p className="text-xs text-text-muted mt-0.5">
              التحكم في تشغيل فيديوهات التمارين، كتم الصوت، وتكرار العرض تلقائياً
            </p>
          </div>
        </div>
      </div>

      {/* 1. Autoplay Video */}
      <div className="flex items-center justify-between gap-3 py-2 border-b border-border-subtle">
        <div className="space-y-0.5 pr-1">
          <div className="text-xs font-bold text-text-primary flex items-center gap-2">
            <PlayCircle className="w-3.5 h-3.5 text-danger-text shrink-0" />
            <span>تشغيل فيديو التمرين تلقائياً (Autoplay)</span>
          </div>
          <div className="text-[11px] text-text-muted">
            بدء تشغيل فيديو YouTube فور فتح المشغل وعند الانتقال التلقائي بين التمارين
          </div>
        </div>
        <input
          type="checkbox"
          checked={settings.workoutVideoAutoplay ?? true}
          onChange={(e) => onToggle('workoutVideoAutoplay', e.target.checked)}
          className="w-5 h-5 accent-space-primary rounded cursor-pointer shrink-0"
        />
      </div>

      {/* 2. Mute Video Audio */}
      <div className="flex items-center justify-between gap-3 py-2 border-b border-border-subtle">
        <div className="space-y-0.5 pr-1">
          <div className="text-xs font-bold text-text-primary flex items-center gap-2">
            <VolumeX className="w-3.5 h-3.5 text-warning-text shrink-0" />
            <span>كتم صوت فيديو اليوتيوب (Mute Video Audio)</span>
          </div>
          <div className="text-[11px] text-text-muted">
            كتم صوت الفيديو لمنع تداخله مع التوجيه الصوتي والعد التنازلي، وضمان التشغيل التلقائي المباشر في المتصفحات
          </div>
        </div>
        <input
          type="checkbox"
          checked={settings.workoutVideoMuted ?? true}
          onChange={(e) => onToggle('workoutVideoMuted', e.target.checked)}
          className="w-5 h-5 accent-space-primary rounded cursor-pointer shrink-0"
        />
      </div>

      {/* 3. Loop / Repeat Video */}
      <div className="flex items-center justify-between gap-3 py-2 border-b border-border-subtle">
        <div className="space-y-0.5 pr-1">
          <div className="text-xs font-bold text-text-primary flex items-center gap-2">
            <Repeat className="w-3.5 h-3.5 text-info-text shrink-0" />
            <span>تكرار تشغيل الفيديو تلقائياً (Loop / Repeat)</span>
          </div>
          <div className="text-[11px] text-text-muted">
            إعادة تشغيل الفيديو بشكل متكرر فور انتهائه حتى ينتهي وقت أداء التمرين
          </div>
        </div>
        <input
          type="checkbox"
          checked={settings.workoutVideoLoop ?? true}
          onChange={(e) => onToggle('workoutVideoLoop', e.target.checked)}
          className="w-5 h-5 accent-space-primary rounded cursor-pointer shrink-0"
        />
      </div>

      {/* 4. Screen Wake Lock */}
      <div className="flex items-center justify-between gap-3 py-2 border-b border-border-subtle">
        <div className="space-y-0.5 pr-1">
          <div className="text-xs font-bold text-text-primary flex items-center gap-2">
            <span>منع قفل الشاشة أثناء التمرين (Keep Screen Awake)</span>
          </div>
          <div className="text-[11px] text-text-muted">
            إبقاء إضاءة الشاشة مستمرة طوال فترة أداء التمارين وعدم الدخول في وضع السكون
          </div>
        </div>
        <input
          type="checkbox"
          checked={settings.screenWakeLock ?? true}
          onChange={(e) => onToggle('screenWakeLock', e.target.checked)}
          className="w-5 h-5 accent-space-primary rounded cursor-pointer shrink-0"
        />
      </div>

      {/* 5. Default View Mode in Player */}
      <div className="py-2">
        <div className="text-xs font-bold text-text-primary mb-1">
          طريقة العرض الافتراضية للتمرين في المشغل
        </div>
        <div className="text-[11px] text-text-muted mb-2.5">
          اختر العرض الذي يبدأ به مشغل التمارين أولاً عند تشغيل أي روتين
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onToggle('workoutDefaultViewMode', 'video')}
            className={`min-h-11 p-2.5 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer select-none active:scale-95 ${
              (settings.workoutDefaultViewMode ?? 'video') === 'video'
                ? 'bg-danger-soft border-danger-border text-danger-text shadow-sm'
                : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary hover:bg-bg-surface-elevated'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>فيديو يوتيوب الشارح 🎥</span>
          </button>
          <button
            type="button"
            onClick={() => onToggle('workoutDefaultViewMode', 'animation')}
            className={`min-h-11 p-2.5 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer select-none active:scale-95 ${
              settings.workoutDefaultViewMode === 'animation'
                ? 'bg-info-soft border-info-border text-info-text shadow-sm'
                : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary hover:bg-bg-surface-elevated'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>رسم الحركة التوضيحي 🏃</span>
          </button>
        </div>
      </div>
    </div>
  );
};
