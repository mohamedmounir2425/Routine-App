import React from 'react';
import { Palette, Moon, Sun, Smartphone, Globe, Tv } from 'lucide-react';
import { LanguageToggle } from '../../../components/common/LanguageToggle';

interface AppearanceLanguageSettingsProps {
  theme?: 'dark' | 'light';
  onSetTheme?: (theme: 'dark' | 'light') => void;
  isTvMode?: boolean;
  onToggleTvMode?: () => void;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
}

export const AppearanceLanguageSettings: React.FC<AppearanceLanguageSettingsProps> = ({
  theme = 'dark',
  onSetTheme,
  isTvMode = false,
  onToggleTvMode,
  canInstallPwa,
  onInstallPwa,
}) => {
  return (
    <div className="bg-bg-surface border border-border-default rounded-3xl p-5 sm:p-6 space-y-4 shadow-[var(--shadow-card)]">
      <div className="flex items-center gap-3 pb-3 border-b border-border-default">
        <div className="w-10 h-10 rounded-2xl bg-warning-soft border border-warning-border flex items-center justify-center text-warning-text shrink-0">
          <Palette className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-sm sm:text-base font-bold text-text-primary font-['Tajawal']">
            المظهر واللغة وتثبيت التطبيق
          </h3>
          <p className="text-xs text-text-muted mt-0.5">
            تغيير المظهر، التبديل بين العربية والإنجليزية، وتثبيت التطبيق
          </p>
        </div>
      </div>

      {/* Language Switcher Row */}
      <div className="flex items-center justify-between gap-3 py-2 border-b border-border-subtle">
        <div className="flex items-center gap-2 min-w-0">
          <Globe className="w-4 h-4 text-space-text shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-text-primary">لغة التطبيق (Language)</div>
            <div className="text-[11px] text-text-muted">التبديل بين العربية والإنجليزية مع دعم RTL/LTR</div>
          </div>
        </div>
        <LanguageToggle />
      </div>

      {/* Dark / Light Theme Row */}
      {onSetTheme && (
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-text-primary">نمط العرض (الوضع الداكن / الفاتح)</span>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-space-soft text-space-text border border-space-border shrink-0">
              {theme === 'dark' ? 'الوضع الليلي 🌙' : 'الوضع النهاري ☀️'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onSetTheme('dark')}
              className={`min-h-11 p-3.5 rounded-2xl border flex items-center justify-center gap-2.5 font-bold text-xs transition-all active:scale-95 cursor-pointer select-none group ${
                theme === 'dark'
                  ? 'bg-space-soft border-space-border text-space-text shadow-sm'
                  : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary hover:border-border-strong'
              }`}
            >
              <Moon className={`w-4 h-4 ${theme === 'dark' ? 'text-space-text' : 'text-text-muted group-hover:text-text-primary'}`} />
              <span>الوضع الداكن (Dark)</span>
            </button>

            <button
              type="button"
              onClick={() => onSetTheme('light')}
              className={`min-h-11 p-3.5 rounded-2xl border flex items-center justify-center gap-2.5 font-bold text-xs transition-all active:scale-95 cursor-pointer select-none group ${
                theme === 'light'
                  ? 'bg-warning-soft border-warning-border text-warning-text shadow-sm'
                  : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary hover:border-border-strong'
              }`}
            >
              <Sun className={`w-4 h-4 ${theme === 'light' ? 'text-warning-text' : 'text-text-muted group-hover:text-warning-text'}`} />
              <span>الوضع الفاتح (Light)</span>
            </button>
          </div>
        </div>
      )}

      {/* TV / Large Screen Mode Row */}
      {onToggleTvMode && (
        <div className="flex items-center justify-between gap-3 py-2 border-b border-border-subtle">
          <div className="flex items-center gap-2 min-w-0">
            <Tv className="w-4 h-4 text-info-text shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-text-primary">وضع الشاشات الكبيرة والتلفاز (TV Mode)</div>
              <div className="text-[11px] text-text-muted">تكبير العناصر ومواءمة الخطوط للمشاهدة عن بعد</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleTvMode}
            className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
              isTvMode ? 'bg-info-base' : 'bg-border-strong'
            }`}
            aria-label="تبديل وضع التلفاز"
          >
            <span
              className={`w-4 h-4 rounded-full bg-bg-surface shadow-sm absolute top-1 transition-transform ${
                isTvMode ? 'right-1' : 'right-6'
              }`}
            />
          </button>
        </div>
      )}

      {/* PWA Section */}
      <div className="p-3.5 rounded-2xl bg-bg-subtle border border-border-default flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-3">
        <div className="flex items-center gap-3">
          <Smartphone className="w-5 h-5 text-space-text shrink-0" />
          <div>
            <div className="text-xs font-bold text-text-primary">تطبيق الهاتف الخفيف (PWA)</div>
            <div className="text-[11px] text-text-muted">يعمل بدون إنترنت كتطبيق هاتف حقيقي وخفيف</div>
          </div>
        </div>
        {canInstallPwa && onInstallPwa ? (
          <button
            type="button"
            onClick={onInstallPwa}
            className="min-h-11 px-3.5 py-1.5 rounded-xl bg-space-primary text-space-primary-fg font-bold text-xs hover:bg-space-primary-hover transition-colors shrink-0 cursor-pointer"
          >
            تثبيت التطبيق الآن
          </button>
        ) : (
          <span className="text-[11px] text-success-text bg-success-soft px-2.5 py-1 rounded-xl border border-success-border shrink-0 text-center">
            جاهز للتثبيت عبر المتصفح
          </span>
        )}
      </div>
    </div>
  );
};
