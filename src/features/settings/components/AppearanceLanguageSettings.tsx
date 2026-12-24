import React from 'react';
import { Palette, Moon, Sun, Smartphone, Globe, Tv, Download, CheckCircle2 } from 'lucide-react';
import { LanguageToggle } from '../../../components/common/LanguageToggle';
import { PWA_SPACES, getSpaceLogoUrl, type PwaSpaceId } from '../../../config/pwaSpaces';

interface AppearanceLanguageSettingsProps {
  theme?: 'dark' | 'light';
  onSetTheme?: (theme: 'dark' | 'light') => void;
  isTvMode?: boolean;
  onToggleTvMode?: () => void;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
  enabledSpaces?: string[];
  onInstallSpacePwa?: (spaceId: PwaSpaceId) => Promise<string>;
  promptSpaceId?: PwaSpaceId;
  activePwaSpace?: PwaSpaceId;
}

export const AppearanceLanguageSettings: React.FC<AppearanceLanguageSettingsProps> = ({
  theme = 'dark',
  onSetTheme,
  isTvMode = false,
  onToggleTvMode,
  canInstallPwa,
  onInstallPwa,
  enabledSpaces,
  onInstallSpacePwa,
  promptSpaceId,
  activePwaSpace,
}) => {
  const coreSpaces = PWA_SPACES.filter((space) => !space.optional);
  const visibleCoreSpaces =
    Array.isArray(enabledSpaces) && enabledSpaces.length > 0
      ? coreSpaces.filter((space) => enabledSpaces.includes(space.id))
      : coreSpaces;
  const todayHubSpace = PWA_SPACES.find((space) => space.id === 'today');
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

      {/* Per-Space PWA Apps Grid */}
      <div className="space-y-3 pt-3 border-t border-border-subtle">
        <div className="flex items-center gap-2.5">
          <Smartphone className="w-5 h-5 text-space-text shrink-0" />
          <div>
            <div className="text-xs sm:text-sm font-bold text-text-primary">تثبيت تطبيقات المساحات (PWA)</div>
            <div className="text-[11px] text-text-muted">
              ثبّت كل مساحة كتطبيق مستقل بأيقونتها الخاصة مع مشاركة نفس البيانات والحساب
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {visibleCoreSpaces.map((space) => {
            const isActiveApp = activePwaSpace === space.id;
            const isPromptReady = canInstallPwa && promptSpaceId === space.id;
            return (
              <div
                key={space.id}
                className="flex items-center justify-between gap-2.5 p-3 rounded-2xl bg-bg-subtle border border-border-default"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={getSpaceLogoUrl(space.id)}
                    alt={space.shortNameAr}
                    className="w-9 h-9 object-contain shrink-0 drop-shadow-sm"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-text-primary truncate">{space.shortNameAr}</div>
                    <div className="text-[10px] text-text-muted truncate">{space.descAr}</div>
                  </div>
                </div>
                {isActiveApp ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-success-soft border border-success-border text-success-text text-[11px] font-bold shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>مثبّت</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (onInstallSpacePwa) void onInstallSpacePwa(space.id);
                      else if (onInstallPwa) onInstallPwa();
                    }}
                    className={`min-h-9 inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold transition-colors shrink-0 cursor-pointer ${
                      isPromptReady
                        ? 'bg-space-primary text-space-primary-fg hover:bg-space-primary-hover'
                        : 'bg-bg-surface border border-border-default text-text-primary hover:border-space-border'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تثبيت</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Optional 6th Hub App */}
        {todayHubSpace && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-space-soft border border-space-border">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={getSpaceLogoUrl(todayHubSpace.id)}
                alt={todayHubSpace.nameAr}
                className="w-10 h-10 object-contain shrink-0 drop-shadow-sm"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-text-primary">اليوم — أفق الشامل</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-bg-surface border border-space-border text-space-text">
                    اختياري
                  </span>
                </div>
                <div className="text-[11px] text-text-muted mt-0.5">{todayHubSpace.descAr}</div>
              </div>
            </div>
            {activePwaSpace === todayHubSpace.id ? (
              <span className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-success-soft border border-success-border text-success-text text-xs font-bold shrink-0">
                <CheckCircle2 className="w-4 h-4" />
                <span>مثبّت</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (onInstallSpacePwa) void onInstallSpacePwa(todayHubSpace.id);
                  else if (onInstallPwa) onInstallPwa();
                }}
                className="min-h-10 inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-space-primary text-space-primary-fg font-bold text-xs hover:bg-space-primary-hover transition-colors shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تثبيت</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
