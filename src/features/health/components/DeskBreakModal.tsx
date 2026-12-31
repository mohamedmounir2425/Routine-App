import React, { useState, useEffect } from 'react';
import { Activity, CheckCircle2, Pause, Play, RotateCcw } from 'lucide-react';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { sounds } from '../../../utils/audio';

interface DeskBreakModalProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete: () => void;
}

const STRETCH_STEPS = [
  { step: 1, title: 'الوقوف وإراحة الكتفين', tip: 'قف منتصباً وخذ نفساً عميقاً مع تدوير الكتفين للخلف ببطء.' },
  { step: 2, title: 'تمدد الظهر والعمود الفقري', tip: 'ضع يديك أسفل الظهر ومِل للخلف بلطف بدون أي ألم أو ضغط.' },
  { step: 3, title: 'إراحة العين والرقبة', tip: 'انظر لنقطة بعيدة وأمِل الرأس يميناً ويساراً بهدوء ثم اشرب كوب ماء.' },
] as const;

export const DeskBreakModal: React.FC<DeskBreakModalProps> = ({ isOpen, onClose, onComplete }) => {
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (!isOpen) {
      setSecondsLeft(60);
      setIsActive(true);
      return;
    }

    if (!isActive || secondsLeft <= 0) return;

    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          sounds.playGoChime();
          return 0;
        }
        if (prev % 20 === 1 && prev > 1) {
          sounds.playCountdownTick();
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isOpen, isActive, secondsLeft]);

  const currentStepIndex = secondsLeft > 40 ? 0 : secondsLeft > 20 ? 1 : 2;
  const currentStep = STRETCH_STEPS[currentStepIndex];
  const pct = Math.round(((60 - secondsLeft) / 60) * 100);

  return (
    <ResponsiveOverlay
      open={isOpen}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      kind="details"
      dir="rtl"
      title="فاصل حركة وتمدد (60 ثانية)"
      description="دقيقة سريعة لكسر الجلوس الطويل وتنشيط الدورة الدموية"
      desktopClassName="max-w-md"
    >
      <div className="space-y-5 font-['Tajawal'] text-center">
        <div className="relative mx-auto size-36 grid place-items-center">
          <svg className="size-full -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="52" fill="none" stroke="currentColor" strokeWidth="8" className="text-border-default" />
            <circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 52}
              strokeDashoffset={(2 * Math.PI * 52) * (1 - pct / 100)}
              className="text-space-primary transition-all duration-700"
            />
          </svg>
          <div className="absolute inset-0 grid place-items-center">
            <div>
              <div dir="ltr" className="text-4xl font-black font-mono tabular-nums text-text-primary">
                {secondsLeft}
              </div>
              <div className="text-[11px] font-bold text-text-muted">ثانية</div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-space-border bg-space-soft/60 p-4 text-start space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-black text-space-text">
            <Activity className="size-4 shrink-0" />
            <span>الخطوة {currentStep.step} من 3 · {currentStep.title}</span>
          </div>
          <p className="text-xs text-text-secondary leading-relaxed m-0">{currentStep.tip}</p>
        </div>

        <div className="flex items-center gap-2.5">
          {secondsLeft > 0 ? (
            <>
              <button
                type="button"
                onClick={() => setIsActive((v) => !v)}
                className="flex-1 min-h-11 rounded-xl border border-border-default bg-bg-subtle text-text-primary text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isActive ? <Pause className="size-4" /> : <Play className="size-4" />}
                <span>{isActive ? 'إيقاف مؤقت' : 'استئناف'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSecondsLeft(60);
                  setIsActive(true);
                }}
                aria-label="إعادة ضبط العداد"
                className="min-w-11 min-h-11 rounded-xl border border-border-default bg-bg-subtle text-text-secondary inline-flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="size-4" />
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={() => {
              onComplete();
              onClose();
            }}
            className="flex-1 min-h-11 px-4 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="size-4" />
            <span>{secondsLeft === 0 ? 'أتممت التمدد' : 'تسجيل الآن'}</span>
          </button>
        </div>
      </div>
    </ResponsiveOverlay>
  );
};
