import React from 'react';
import { Volume2 } from 'lucide-react';
import { UserSettings } from '../../../types';

interface AudioVoiceSettingsProps {
  settings: UserSettings;
  onToggle: <K extends keyof UserSettings>(key: K, val: UserSettings[K]) => void;
}

export const AudioVoiceSettings: React.FC<AudioVoiceSettingsProps> = ({
  settings,
  onToggle,
}) => {
  return (
    <div className="bg-bg-surface border border-border-default rounded-3xl p-5 sm:p-6 space-y-4 shadow-[var(--shadow-card)]">
      <div className="flex items-center gap-3 pb-3 border-b border-border-default">
        <div className="w-10 h-10 rounded-2xl bg-success-soft border border-success-border flex items-center justify-center text-success-text shrink-0">
          <Volume2 className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-sm sm:text-base font-bold text-text-primary font-['Tajawal']">
            الصوت والمساعد الصوتي أثناء التمرين
          </h3>
          <p className="text-xs text-text-muted mt-0.5">
            الأصوات التنبيهية، التوجيه الصوتي، وفترة الاستراحة بين التمارين
          </p>
        </div>
      </div>

      {/* Beeps */}
      <div className="flex items-center justify-between gap-3 py-2 border-b border-border-subtle">
        <div>
          <div className="text-xs font-bold text-text-primary">الأصوات التنبيهية (Beeps)</div>
          <div className="text-[11px] text-text-muted">نغمات العد التنازلي ونهاية التمرين</div>
        </div>
        <input
          type="checkbox"
          checked={settings.soundBeepsEnabled}
          onChange={(e) => onToggle('soundBeepsEnabled', e.target.checked)}
          className="w-5 h-5 accent-space-primary rounded cursor-pointer shrink-0"
        />
      </div>

      {/* Voice Coach */}
      <div className="flex items-center justify-between gap-3 py-2 border-b border-border-subtle">
        <div>
          <div className="text-xs font-bold text-text-primary">المساعد الصوتي الذكي (Voice Guidance)</div>
          <div className="text-[11px] text-text-muted">نطق اسم التمرين والعد التنازلي بالـ Web Speech</div>
        </div>
        <input
          type="checkbox"
          checked={settings.voiceCoachEnabled}
          onChange={(e) => onToggle('voiceCoachEnabled', e.target.checked)}
          className="w-5 h-5 accent-space-primary rounded cursor-pointer shrink-0"
        />
      </div>

      {/* Rest Duration */}
      <div className="py-2">
        <div className="flex justify-between items-center mb-1">
          <span className="text-xs font-bold text-text-primary">فترة الاستراحة الافتراضية بين التمارين</span>
          <span className="text-xs font-bold text-space-text font-mono">{settings.defaultRestSeconds} ثانية</span>
        </div>
        <input
          type="range"
          min="10"
          max="45"
          step="5"
          value={settings.defaultRestSeconds}
          onChange={(e) => onToggle('defaultRestSeconds', Number(e.target.value))}
          className="w-full h-2 bg-bg-subtle rounded-lg appearance-none cursor-pointer accent-space-primary"
        />
        <div className="flex justify-between text-[10px] text-text-muted mt-1">
          <span>10 ثوانٍ</span>
          <span>30 ثانية</span>
          <span>45 ثانية</span>
        </div>
      </div>
    </div>
  );
};
