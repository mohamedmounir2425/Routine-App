import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Sparkles } from 'lucide-react';
import { LIFE_SPACES_CONFIG } from '../../../config/spacesConfig';
import { LifeSpaceId } from '../../../types/spaces';
import { DEFAULT_TODAY_PREFERENCES, type TodayRhythmOptions } from '../../../types';
import { useTranslation } from '../../../i18n';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { RhythmPreferencesFields } from '../../../components/rhythm/RhythmPreferencesFields';

interface Props {
  isOpen: boolean;
  onSave: (enabledSpaces: LifeSpaceId[], rhythmOptions?: TodayRhythmOptions) => void;
}

export const SpacesOnboardingModal: React.FC<Props> = ({ isOpen, onSave }) => {
  const { t } = useTranslation();
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedSpaces, setSelectedSpaces] = useState<LifeSpaceId[]>(
    LIFE_SPACES_CONFIG.map((s) => s.id)
  );
  const [rhythm, setRhythm] = useState<TodayRhythmOptions>(
    () => ({ ...DEFAULT_TODAY_PREFERENCES.rhythmOptions })
  );

  if (!isOpen) return null;

  const toggleSpace = (id: LifeSpaceId) => {
    setSelectedSpaces((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const handleFinish = () => {
    const fallback: LifeSpaceId[] = ['worship', 'health'];
    const finalSelection: LifeSpaceId[] = selectedSpaces.length > 0 ? selectedSpaces : fallback;
    onSave(finalSelection, rhythm);
  };

  return (
    <ResponsiveOverlay
      open={isOpen}
      onOpenChange={() => {}}
      kind="form"
      dir="rtl"
      title={step === 1 ? 'مرحباً بك في أفق' : 'اضبط إيقاع يومك (30 ثانية)'}
      description={
        step === 1
          ? 'اختر مساحات الحياة التي تريد إدارتها يومياً. يمكنك تعديلها في أي وقت.'
          : 'تساعدنا هذه الإعدادات في تخصيص صفحة اليوم وتذكيرات الحركة بهدوء.'
      }
      desktopClassName="max-w-lg"
    >
      <div className="space-y-4 font-['Tajawal']">
        <div className="flex items-center justify-center gap-2">
          <span className={`h-1.5 w-10 rounded-full transition-colors ${step === 1 ? 'bg-space-primary' : 'bg-space-border'}`} />
          <span className={`h-1.5 w-10 rounded-full transition-colors ${step === 2 ? 'bg-space-primary' : 'bg-border-default'}`} />
        </div>

        {step === 1 ? (
          <div className="space-y-2.5">
            {LIFE_SPACES_CONFIG.map((space) => {
              const isSelected = selectedSpaces.includes(space.id);
              return (
                <button
                  type="button"
                  key={space.id}
                  onClick={() => toggleSpace(space.id)}
                  className={`w-full min-h-11 flex items-center justify-between gap-3 p-3 rounded-2xl border text-start transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-space-soft border-space-border shadow-xs'
                      : 'bg-bg-subtle border-border-default hover:border-border-strong opacity-80'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="text-xl shrink-0 size-10 grid place-items-center rounded-xl bg-bg-surface border border-border-subtle">
                      {space.icon}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-text-primary truncate m-0">
                        {t(space.titleKey)}
                      </h3>
                      <p className="text-xs text-text-muted line-clamp-1 mt-0.5 m-0">
                        {t(space.descriptionKey)}
                      </p>
                    </div>
                  </div>
                  <div
                    className={`size-6 rounded-lg border flex items-center justify-center shrink-0 transition-all ${
                      isSelected
                        ? 'bg-space-primary border-space-primary text-space-primary-fg'
                        : 'border-border-strong bg-bg-surface'
                    }`}
                  >
                    {isSelected && <Check className="size-4 stroke-[3]" />}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <RhythmPreferencesFields value={rhythm} onChange={setRhythm} />
        )}

        <div className="flex items-center gap-2.5 pt-2 border-t border-border-default">
          {step === 2 && (
            <button
              type="button"
              onClick={() => setStep(1)}
              className="min-h-11 px-4 rounded-xl border border-border-default bg-bg-subtle text-text-secondary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="size-4" />
              <span>السابق</span>
            </button>
          )}
          {step === 1 ? (
            <button
              type="button"
              onClick={() => setStep(2)}
              className="flex-1 min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg font-black text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>التالي: إيقاع اليوم</span>
              <ArrowLeft className="size-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="flex-1 min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg font-black text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles className="size-4" />
              <span>ابدأ يومك الآن</span>
            </button>
          )}
        </div>
      </div>
    </ResponsiveOverlay>
  );
};
