import React from 'react';
import { LayoutGrid, AlertCircle } from 'lucide-react';
import { LIFE_SPACES_CONFIG } from '../../../config/spacesConfig';
import { LifeSpaceId } from '../../../types/spaces';
import { UserSettings } from '../../../types';
import { useTranslation } from '../../../i18n';

interface SpacesSettingsProps {
  settings: UserSettings;
  onToggle: <K extends keyof UserSettings>(key: K, val: UserSettings[K]) => void;
}

export const SpacesSettings: React.FC<SpacesSettingsProps> = ({
  settings,
  onToggle,
}) => {
  const { t } = useTranslation();
  const currentEnabled = (settings.enabledSpaces || ['worship', 'health', 'work', 'home', 'plans']) as LifeSpaceId[];

  const handleToggleSpace = (spaceId: LifeSpaceId) => {
    let updated: LifeSpaceId[];
    if (currentEnabled.includes(spaceId)) {
      // Don't allow disabling all spaces - require at least one
      if (currentEnabled.length <= 1) return;
      updated = currentEnabled.filter((id) => id !== spaceId);
    } else {
      updated = [...currentEnabled, spaceId];
    }
    onToggle('enabledSpaces', updated);
  };

  return (
    <div className="bg-bg-surface border border-border-default rounded-3xl p-5 sm:p-6 space-y-4 shadow-[var(--shadow-card)]">
      <div className="flex items-center gap-3 pb-3 border-b border-border-default">
        <div className="w-10 h-10 rounded-2xl bg-space-soft border border-space-border flex items-center justify-center text-space-text shrink-0">
          <LayoutGrid className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-sm sm:text-base font-bold text-text-primary font-['Tajawal'] flex flex-wrap items-center gap-2">
            <span>مساحات الحياة (Life Spaces)</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-space-soft text-space-text border border-space-border">
              {currentEnabled.length} مفعلة
            </span>
          </h3>
          <p className="text-xs text-text-muted mt-0.5">
            تفعيل أو تعطيل مساحات النظام الأساسية. المساحات المعطلة لن تظهر في شريط التنقل أو اليوم.
          </p>
        </div>
      </div>

      <div className="space-y-2.5 pt-1">
        {LIFE_SPACES_CONFIG.map((space) => {
          const isEnabled = currentEnabled.includes(space.id as LifeSpaceId);
          const isLastRemaining = isEnabled && currentEnabled.length === 1;

          return (
            <div
              key={space.id}
              onClick={() => !isLastRemaining && handleToggleSpace(space.id as LifeSpaceId)}
              className={`min-h-11 flex items-center justify-between gap-2 p-3.5 rounded-2xl border transition-all select-none cursor-pointer ${
                isEnabled
                  ? 'bg-bg-subtle border-border-default hover:border-space-border shadow-sm'
                  : 'bg-bg-subtle/50 border-border-subtle opacity-60 hover:opacity-80'
              } ${isLastRemaining ? 'cursor-not-allowed opacity-90' : ''}`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="text-2xl shrink-0 p-2 rounded-xl bg-bg-surface border border-border-subtle">
                  {space.icon}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-bold text-text-primary truncate">
                      {t(space.titleKey)}
                    </span>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border shrink-0 ${
                      isEnabled
                        ? 'bg-success-soft text-success-text border-success-border'
                        : 'bg-bg-surface text-text-muted border-border-default'
                    }`}>
                      {isEnabled ? 'مفعلة' : 'معطلة'}
                    </span>
                  </div>
                  <p className="text-[11px] text-text-muted line-clamp-1 mt-0.5">
                    {t(space.descriptionKey)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 pr-2">
                <button
                  type="button"
                  disabled={isLastRemaining}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isLastRemaining) handleToggleSpace(space.id as LifeSpaceId);
                  }}
                  className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    isEnabled ? 'bg-success-base' : 'bg-border-strong'
                  }`}
                  aria-label={`تبديل ${t(space.titleKey)}`}
                >
                  <span
                    className={`w-4 h-4 rounded-full bg-bg-surface shadow-sm absolute top-1 transition-transform ${
                      isEnabled ? 'right-1' : 'right-6'
                    }`}
                  />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {currentEnabled.length === 1 && (
        <div className="p-3 bg-warning-soft border border-warning-border rounded-2xl flex items-center gap-2 text-[11px] text-warning-text font-medium">
          <AlertCircle className="w-4 h-4 shrink-0 text-warning-text" />
          <span>يجب الإبقاء على مساحة واحدة مفعلة على الأقل لضمان عمل النظام بشكل صحيح.</span>
        </div>
      )}
    </div>
  );
};
