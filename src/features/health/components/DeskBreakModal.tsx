import React, { useEffect, useState } from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { sounds } from '../../../utils/audio';
import { triggerHaptic } from '../../../utils/haptics';

interface DeskBreakModalProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete: () => void;
}

export const DeskBreakModal: React.FC<DeskBreakModalProps> = ({ isOpen, onClose, onComplete }) => {
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [isActive, setIsActive] = useState(true);
  const [repCount, setRepCount] = useState(1);

  useEffect(() => {
    if (!isOpen) {
      setSecondsLeft(60);
      setRepCount(1);
      setIsActive(true);
      return;
    }

    if (!isActive || secondsLeft <= 0) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          sounds.playGoChime();
          triggerHaptic([24, 40, 24]);
          return 0;
        }
        if (prev % 20 === 0 && prev > 0) {
          sounds.playCountdownTick();
          triggerHaptic(18);
          setRepCount((r) => Math.min(3, r + 1));
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isOpen, isActive, secondsLeft]);

  const handleFinish = () => {
    sounds.playGoChime();
    triggerHaptic([24, 40, 24]);
    onComplete();
    onClose();
  };

  return (
    <ResponsiveOverlay
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      kind="details"
      title="وقفة فك الظهر (60 ثانية)"
      description="قف الآن، وضع يديك خلف أسفل ظهرك ومِل للخلف بلطف."
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-warning-soft text-warning-text">
          <Sparkles className="size-5" />
        </span>
      }
      desktopClassName="max-w-md"
      footer={
        <button
          type="button"
          onClick={handleFinish}
          className="bg-[var(--h-primary,var(--space-primary))] text-[var(--h-on-primary,var(--space-primary-fg))] transition-all hover:bg-[var(--h-primary-hover,var(--space-primary-hover))] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 text-sm font-black shadow-sm"
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>تمت الوقفة والعودة للعمل</span>
        </button>
      }
    >
      <div className="space-y-5 pb-2 text-center">
        <div className="flex flex-col items-center justify-center">
          <div className="relative flex h-32 w-32 items-center justify-center rounded-full border-2 border-space-border bg-bg-subtle shadow-inner">
            <svg className="absolute inset-0 h-full w-full -rotate-90">
              <circle
                cx="64"
                cy="64"
                r="56"
                className="fill-none stroke-border-default stroke-[6]"
              />
              <circle
                cx="64"
                cy="64"
                r="56"
                className="fill-none stroke-space-primary stroke-[6] transition-all duration-1000"
                strokeDasharray="351.85"
                strokeDashoffset={351.85 * (1 - secondsLeft / 60)}
                strokeLinecap="round"
              />
            </svg>

            <div className="z-10 text-center">
              <div className="font-mono text-3xl font-black text-space-text">
                {secondsLeft}s
              </div>
              <div className="text-[11px] font-semibold text-text-muted">
                العدة {repCount} من 3
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-1.5 rounded-2xl border border-border-subtle bg-bg-subtle p-3.5 text-start text-xs text-text-secondary">
          <div className="font-bold text-space-text">تمرين مد الظهر أثناء الوقوف</div>
          <p className="leading-relaxed text-text-muted">
            1. ضع يديك على منطقة الحزام كدعامة لأسفل الظهر.
            <br />
            2. ارجع بجذعك للخلف بنعومة لثانية واحدة مع الزفير.
            <br />
            3. عد لوضع الاستقامة ببطء، وكرر 3 مرات.
          </p>
        </div>
      </div>
    </ResponsiveOverlay>
  );
};
