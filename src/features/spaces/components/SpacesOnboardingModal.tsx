import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { LIFE_SPACES_CONFIG } from '../../../config/spacesConfig';
import { LifeSpaceId } from '../../../types/spaces';
import { Check, Sparkles } from 'lucide-react';
import { useTranslation } from '../../../i18n';

interface Props {
  isOpen: boolean;
  onSave: (enabledSpaces: LifeSpaceId[]) => void;
}

export const SpacesOnboardingModal: React.FC<Props> = ({ isOpen, onSave }) => {
  const { t } = useTranslation();
  const [selectedSpaces, setSelectedSpaces] = useState<LifeSpaceId[]>([
    'worship',
    'health',
    'work',
    'home',
    'plans',
  ]);

  if (!isOpen || typeof document === 'undefined') return null;

  const toggleSpace = (id: LifeSpaceId) => {
    setSelectedSpaces((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const handleFinish = () => {
    // Ensure at least one space is selected
    const fallback: LifeSpaceId[] = ['worship', 'health'];
    const finalSelection: LifeSpaceId[] = selectedSpaces.length > 0 ? selectedSpaces : fallback;
    onSave(finalSelection);
  };

  return createPortal(
    <div className="fixed inset-0 z-[var(--z-overlay)] flex items-end md:items-center justify-center p-0 md:p-4 bg-[var(--bg-overlay)] backdrop-blur-md animate-in fade-in duration-200">
      <div
        dir="rtl"
        className="relative z-[var(--z-modal)] w-full max-w-lg bg-bg-surface-elevated rounded-t-3xl rounded-b-none md:rounded-3xl border border-border-default shadow-[var(--shadow-elevated)] text-right font-['Tajawal'] max-h-[90dvh] flex flex-col overflow-hidden"
      >
        <div className="flex-1 overflow-y-auto p-6 sm:p-8">
          {/* Header Icon */}
          <div className="w-14 h-14 rounded-2xl bg-space-soft border border-space-border mx-auto mb-5 shadow-sm flex items-center justify-center text-2xl">
            🌟
          </div>

          <h2 className="text-2xl font-black text-text-primary text-center">
            مرحباً بك في روتين لايف OS
          </h2>
          <p className="text-sm text-text-secondary text-center mt-2 mb-6 leading-relaxed">
            جهّز مساحاتك اليومية. اختر المجالات التي ترغب بإدارتها ويمكنك تعديلها في أي وقت من الإعدادات.
          </p>

          {/* Spaces Selection List */}
          <div className="space-y-3">
            {LIFE_SPACES_CONFIG.map((space) => {
              const isSelected = selectedSpaces.includes(space.id);
              return (
                <div
                  key={space.id}
                  onClick={() => toggleSpace(space.id)}
                  className={`flex items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer select-none ${
                    isSelected
                      ? 'bg-space-soft border-space-border shadow-sm'
                      : 'bg-bg-subtle border-border-default hover:border-border-strong opacity-80'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="text-2xl sm:text-3xl shrink-0 p-1.5 rounded-xl bg-bg-surface border border-border-subtle">
                      {space.icon}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-text-primary truncate">
                        {t(space.titleKey as any)}
                      </h3>
                      <p className="text-xs text-text-muted line-clamp-1 mt-0.5">
                        {t(space.descriptionKey as any)}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-all ${
                      isSelected
                        ? 'bg-space-primary border-space-primary text-space-primary-fg'
                        : 'border-border-strong bg-bg-surface'
                    }`}
                  >
                    {isSelected && <Check className="w-4 h-4 stroke-[3]" />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sticky Footer Submit Button */}
        <div className="p-4 sm:p-6 border-t border-border-default bg-bg-surface shrink-0">
          <button
            onClick={handleFinish}
            className="w-full min-h-11 py-3.5 px-6 rounded-2xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg font-black text-base shadow-lg active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-5 h-5" />
            <span>ابدأ يومك الآن</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
