import React from 'react';
import { useTranslation } from '../../i18n';
import { GLOBAL_GOTO_ROUTES, isRouteEnabled } from '../../shared/shortcuts/shortcutsRegistry';

interface ChordIndicatorPillProps {
  active: boolean;
  enabledSpaces?: string[];
}

export const ChordIndicatorPill: React.FC<ChordIndicatorPillProps> = ({
  active,
  enabledSpaces,
}) => {
  const { language } = useTranslation();
  const ar = language === 'ar';

  if (!active) return null;

  const visible = GLOBAL_GOTO_ROUTES.filter((r) => isRouteEnabled(r, enabledSpaces)).slice(0, 7);

  return (
    <div
      role="status"
      aria-live="polite"
      dir={ar ? 'rtl' : 'ltr'}
      className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-[140] pointer-events-none px-3.5 py-2 rounded-2xl border border-space-border bg-bg-surface-elevated/95 backdrop-blur-md shadow-[var(--shadow-elevated)] font-['Tajawal'] flex items-center gap-2.5 max-w-[94vw] overflow-hidden"
    >
      <span className="inline-flex items-center gap-1.5 text-xs font-black text-space-text shrink-0">
        <kbd dir="ltr" className="min-w-6 h-6 px-1.5 rounded-md bg-space-primary text-space-primary-fg font-mono text-[11px] inline-flex items-center justify-center">
          G
        </kbd>
        <span>{ar ? 'انتقال إلى…' : 'Go to…'}</span>
      </span>
      <span className="hidden sm:flex items-center gap-2 text-[11px] text-text-secondary">
        {visible.map((r) => (
          <span key={r.code} className="inline-flex items-center gap-1">
            <kbd dir="ltr" className="min-w-4.5 h-4.5 px-1 rounded border border-border-default bg-bg-subtle font-mono text-[10px] font-bold text-text-primary inline-flex items-center justify-center">
              {r.key}
            </kbd>
            <span>{ar ? r.labelAr.split(' ')[0] : r.labelEn.split(' ')[0]}</span>
          </span>
        ))}
      </span>
    </div>
  );
};
