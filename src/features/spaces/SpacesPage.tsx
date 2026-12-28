import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpLeft, CheckCircle2, Download, Sparkles } from 'lucide-react';
import { getEnabledSpaceConfigs } from '../../config/spacesConfig';
import { getSpaceLogoUrl, isPwaSpaceId, type PwaSpaceId } from '../../config/pwaSpaces';
import { useTranslation } from '../../i18n';
import { getSpaceTheme } from '../../theme/spaceTheme';

interface SpacesPageProps {
  enabledSpaces?: string[];
  streakCount?: number;
  todayRoutineName?: string;
  onStartRoutine?: () => void;
  activePwaSpace?: PwaSpaceId;
  onInstallSpacePwa?: (spaceId: PwaSpaceId) => Promise<string>;
}

export const SpacesPage: React.FC<SpacesPageProps> = ({
  enabledSpaces,
  activePwaSpace,
  onInstallSpacePwa,
}) => {
  const navigate = useNavigate();
  const { t, language } = useTranslation();
  const ar = language === 'ar';

  const spaces = getEnabledSpaceConfigs(enabledSpaces);

  return (
    <div className="space-y-6 sm:space-y-8 pb-20 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-2xl shrink-0">🧩</span>
            <h1 className="text-xl sm:text-2xl font-black text-text-primary font-['Tajawal'] tracking-tight">
              مساحات الحياة | Life Spaces
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-text-muted">
            أركان يومك المتكاملة: أدر عبادتك وصحتك وعملك وبيتك وخططك في مكان واحد متناغم
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-space-soft border border-space-border text-xs font-bold text-space-text">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{spaces.length} مساحات نشطة</span>
          </div>
        </div>
      </div>

      {/* Spaces Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        {spaces.map((space) => {
          const theme = getSpaceTheme(space.id);
          const isFullWidth = space.id === 'plans' && spaces.length % 2 !== 0;

          return (
            <div
              key={space.id}
              onClick={() => navigate(space.route)}
              className={`bg-bg-surface shadow-[var(--shadow-card)] rounded-3xl p-5 sm:p-6 border ${theme.badgeBorderClass} ${theme.cardBorderHoverClass} transition-all cursor-pointer group relative overflow-hidden flex flex-col justify-between min-w-0 ${
                isFullWidth ? 'md:col-span-2' : ''
              }`}
            >
              {/* Dynamic Subtle Glow */}
              <div
                className={`absolute top-0 right-0 w-36 h-36 ${theme.badgeBgClass} rounded-full blur-2xl pointer-events-none group-hover:scale-125 transition-transform duration-500`}
              />

              {/* Card Header */}
              <div className="relative">
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    {isPwaSpaceId(space.id) ? (
                      <div className="w-12 h-12 flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
                        <img
                          src={getSpaceLogoUrl(space.id)}
                          alt={t(space.titleKey as any)}
                          className="w-11 h-11 object-contain drop-shadow-sm"
                        />
                      </div>
                    ) : (
                      <div className={`w-12 h-12 rounded-2xl ${theme.badgeBgClass} border ${theme.badgeBorderClass} flex items-center justify-center text-2xl group-hover:scale-110 transition-transform shrink-0`}>
                        <span aria-hidden="true">{space.icon}</span>
                      </div>
                    )}
                    <div className="min-w-0">
                      <h2 className="text-lg font-black text-text-primary font-['Tajawal'] flex items-center gap-2 truncate">
                        {t(space.titleKey as any)}
                      </h2>
                      <p className="text-xs text-text-muted mt-0.5 leading-relaxed">
                        {t(space.descriptionKey as any)}
                      </p>
                    </div>
                  </div>

                  <button
                    className="min-w-11 min-h-11 p-2 rounded-xl bg-bg-subtle border border-border-default text-text-secondary group-hover:text-text-primary group-hover:border-border-strong flex items-center justify-center transition-all shrink-0 cursor-pointer"
                    title="دخول المساحة"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(space.route);
                    }}
                  >
                    <ArrowUpLeft className="w-4 h-4 rtl:-scale-x-100" />
                  </button>
                </div>
              </div>

              {/* Sub-Navigation Shortcut Pills */}
              <div className="relative pt-4 mt-2 border-t border-border-subtle flex items-center justify-between gap-2 flex-wrap text-xs">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {space.navigation.slice(0, 4).map((item) => (
                    <button
                      key={item.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(item.path);
                      }}
                      className={`min-h-9 px-2.5 py-1.5 rounded-lg ${theme.badgeBgClass} ${theme.textClass} hover:opacity-85 font-medium text-[11px] transition-all cursor-pointer`}
                    >
                      {t(item.labelKey as any)}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {onInstallSpacePwa && isPwaSpaceId(space.id) && (
                    activePwaSpace === space.id ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-success-soft border border-success-border text-success-text font-bold text-[11px]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{ar ? 'مثبّت' : 'Installed'}</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isPwaSpaceId(space.id)) void onInstallSpacePwa(space.id);
                        }}
                        className={`min-h-9 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border ${theme.badgeBorderClass} ${theme.badgeBgClass} ${theme.textClass} hover:opacity-90 font-bold text-[11px] transition-all cursor-pointer`}
                        title={ar ? 'تثبيت هذه المساحة كتطبيق مستقل' : 'Install this space as a standalone app'}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{ar ? 'تثبيت كتطبيق' : 'Install app'}</span>
                      </button>
                    )
                  )}
                  <span className="text-[11px] text-text-muted group-hover:text-text-secondary transition-colors hidden sm:inline font-bold">
                    دخول المساحة ←
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
