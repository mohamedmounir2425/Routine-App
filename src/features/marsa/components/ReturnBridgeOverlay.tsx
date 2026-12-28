import { useEffect, useState } from 'react';
import { Check, Edit3, Pause, Play, RotateCcw, X } from 'lucide-react';
import type { GoalPlan, LifeTask } from '../../../types';
import { MarsaPoeticText } from './MarsaPoeticText';

const TEN_MINUTES_SECONDS = 600;
const RING_RADIUS = 44;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export interface ReturnBridgeOverlayProps {
  open: boolean;
  whyIStarted: string;
  customStepTitle: string;
  suggestedTask: LifeTask | null;
  activePlanHint: GoalPlan | null;
  todayStr: string;
  onClose: () => void;
  onSaveWhyIStarted: (text: string) => Promise<void>;
  onSaveCustomStep: (title: string) => Promise<void>;
  onCompleteStep: (task: LifeTask | null) => Promise<void>;
  onDeferRestToTomorrow: (excludeTaskId?: string | null) => Promise<void>;
}

/**
 * «جسر الرجوع» (Return Bridge + Backdrop-Blur Focus Fog):
 * One illuminated card floating over heavy blurred focus fog.
 * Shows "ليه بدأت؟" (Poetic serif), a single 10-minute gentle step,
 * and a conscious "أجّل الباقي لبكرة بوعي" action.
 */
export function ReturnBridgeOverlay({
  open,
  whyIStarted,
  customStepTitle,
  suggestedTask,
  activePlanHint,
  onClose,
  onSaveWhyIStarted,
  onSaveCustomStep,
  onCompleteStep,
  onDeferRestToTomorrow,
}: ReturnBridgeOverlayProps) {
  const [editingWhy, setEditingWhy] = useState(false);
  const [whyDraft, setWhyDraft] = useState(whyIStarted);
  const [editingStep, setEditingStep] = useState(false);
  const [stepDraft, setStepDraft] = useState(customStepTitle);

  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [stepDone, setStepDone] = useState(false);

  useEffect(() => {
    setWhyDraft(whyIStarted);
  }, [whyIStarted]);

  useEffect(() => {
    setStepDraft(customStepTitle);
  }, [customStepTitle]);

  useEffect(() => {
    if (!open || !running || stepDone) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => {
        if (prev + 1 >= TEN_MINUTES_SECONDS) {
          setRunning(false);
          return TEN_MINUTES_SECONDS;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, running, stepDone]);

  useEffect(() => {
    if (!open) {
      setRunning(false);
      setEditingWhy(false);
      setEditingStep(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const progress = Math.min(1, elapsedSec / TEN_MINUTES_SECONDS);
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progress);
  const displayWhy =
    whyIStarted.trim() ||
    activePlanHint?.description?.trim() ||
    activePlanHint?.title?.trim() ||
    'علشان أعيش يومي بهدوء ووضوح، مش تحت ضغط متواصل.';

  const displayStep =
    customStepTitle.trim() ||
    suggestedTask?.title?.trim() ||
    'افتح الحاجة الواحدة اللي قدامك واشتغل عليها ١٠ دقايق بس.';

  const minutesLeftApprox = Math.max(
    1,
    Math.ceil((TEN_MINUTES_SECONDS - elapsedSec) / 60)
  );
  const timerStatus = stepDone
    ? 'تمام كده… اتحركت خطوة صادقة'
    : elapsedSec >= TEN_MINUTES_SECONDS
      ? 'خلّصت الـ ١٠ دقايق بهدوء'
      : running
        ? `حوالي ${minutesLeftApprox} دقايق باقية`
        : elapsedSec > 0
          ? 'متوقف مؤقتاً — كمّل وقت ما تحب'
          : 'خطوة ١٠ دقايق هادية';

  const handleSaveWhy = async () => {
    await onSaveWhyIStarted(whyDraft.trim());
    setEditingWhy(false);
  };

  const handleSaveStep = async () => {
    await onSaveCustomStep(stepDraft.trim());
    setEditingStep(false);
  };

  const handleMarkDone = async () => {
    setRunning(false);
    setStepDone(true);
    await onCompleteStep(customStepTitle.trim() ? null : suggestedTask);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="جسر الرجوع"
      className="fixed inset-0 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      style={{
        zIndex: 'var(--z-modal)',
        backgroundColor: 'rgba(11, 15, 24, 0.72)',
        backdropFilter: 'blur(26px)',
      }}
    >
      <div
        className="relative w-full max-w-lg rounded-[32px] p-6 sm:p-8 space-y-6 shadow-2xl my-auto"
        style={{
          backgroundColor: 'var(--marsa-surface-elevated)',
          border: '1px solid var(--marsa-border-strong)',
          color: 'var(--marsa-ink)',
          boxShadow: '0 0 60px -20px var(--marsa-orb-core)',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق جسر الرجوع"
          className="absolute top-4 end-4 min-w-10 min-h-10 rounded-full flex items-center justify-center cursor-pointer"
          style={{
            backgroundColor: 'var(--marsa-surface-soft)',
            color: 'var(--marsa-ink-secondary)',
          }}
        >
          <X className="w-4 h-4" />
        </button>

        {/* Title */}
        <div className="text-center pt-1">
          <span
            className="inline-flex items-center rounded-full px-3 py-1 text-[11px] font-medium"
            style={{
              backgroundColor: 'var(--marsa-accent-soft)',
              color: 'var(--marsa-ink)',
            }}
          >
            جسر الرجوع
          </span>
        </div>

        {/* Poetic "Why I Started" (Moment #3) */}
        <div
          className="rounded-2xl p-5 text-center space-y-2.5"
          style={{
            backgroundColor: 'var(--marsa-surface-soft)',
            border: '1px solid var(--marsa-border)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium" style={{ color: 'var(--marsa-ink-muted)' }}>
              ليه بدأت؟
            </span>
            <button
              type="button"
              onClick={() => setEditingWhy((prev) => !prev)}
              aria-label="تعديل سطر ليه بدأت"
              className="text-[11px] inline-flex items-center gap-1 cursor-pointer opacity-75 hover:opacity-100"
              style={{ color: 'var(--marsa-ink-muted)' }}
            >
              <Edit3 className="w-3 h-3" />
              <span>{editingWhy ? 'إلغاء' : 'عدّل'}</span>
            </button>
          </div>

          {!editingWhy ? (
            <MarsaPoeticText className="text-lg sm:text-xl">
              <span style={{ color: 'var(--marsa-ink)' }}>{displayWhy}</span>
            </MarsaPoeticText>
          ) : (
            <div className="space-y-2 text-start">
              <textarea
                rows={2}
                value={whyDraft}
                onChange={(e) => setWhyDraft(e.target.value)}
                placeholder="اكتب جملة صغيرة تفكّرك ليه بدأت…"
                className="w-full rounded-xl p-3 text-base sm:text-sm focus:outline-none resize-none"
                style={{
                  backgroundColor: 'var(--marsa-surface)',
                  border: '1px solid var(--marsa-border-strong)',
                  color: 'var(--marsa-ink)',
                }}
              />
              <button
                type="button"
                onClick={() => void handleSaveWhy()}
                className="min-h-10 rounded-full px-4 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--marsa-accent)',
                  color: '#fffdf9',
                }}
              >
                احفظ
              </button>
            </div>
          )}
        </div>

        {/* Single 10-Minute Step */}
        <div className="text-center space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-center gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--marsa-ink-muted)' }}>
                {suggestedTask && !customStepTitle.trim()
                  ? 'أصغر خطوة مفتوحة من مهامك:'
                  : 'خطوة ١٠ دقايق بس:'}
              </span>
              <button
                type="button"
                onClick={() => setEditingStep((prev) => !prev)}
                className="text-[11px] underline underline-offset-4 cursor-pointer"
                style={{ color: 'var(--marsa-ink-muted)' }}
              >
                {editingStep ? 'إلغاء' : 'غيّرها'}
              </button>
            </div>

            {!editingStep ? (
              <h2 className="text-lg font-bold leading-snug">{displayStep}</h2>
            ) : (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={stepDraft}
                  onChange={(e) => setStepDraft(e.target.value)}
                  placeholder="اكتب خطوة صغيرة ١٠ دقايق…"
                  className="flex-1 min-h-10 rounded-xl px-3 text-base sm:text-sm focus:outline-none"
                  style={{
                    backgroundColor: 'var(--marsa-surface-soft)',
                    border: '1px solid var(--marsa-border-strong)',
                    color: 'var(--marsa-ink)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleSaveStep()}
                  className="min-h-10 rounded-xl px-3.5 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--marsa-accent)',
                    color: '#fffdf9',
                  }}
                >
                  حفظ
                </button>
              </div>
            )}
          </div>

          {/* Gentle 10-minute Ring */}
          <div className="flex flex-col items-center gap-2">
            <div className="relative w-28 h-28 flex items-center justify-center">
              <svg
                viewBox="0 0 104 104"
                aria-hidden="true"
                className="w-full h-full -rotate-90"
              >
                <circle
                  cx="52"
                  cy="52"
                  r={RING_RADIUS}
                  fill="none"
                  strokeWidth="2.5"
                  style={{ stroke: 'var(--marsa-border)' }}
                />
                <circle
                  cx="52"
                  cy="52"
                  r={RING_RADIUS}
                  fill="none"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-[stroke-dashoffset] duration-700"
                  style={{ stroke: 'var(--marsa-orb-ring)' }}
                />
              </svg>
              <button
                type="button"
                disabled={stepDone}
                onClick={() => setRunning((prev) => !prev)}
                aria-label={running ? 'إيقاف مؤقت' : 'ابدأ ١٠ دقايق'}
                className="absolute w-16 h-16 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95 disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  border: '1px solid var(--marsa-border-strong)',
                  color: 'var(--marsa-ink)',
                }}
              >
                {stepDone ? (
                  <Check className="w-6 h-6" />
                ) : running ? (
                  <Pause className="w-5 h-5" />
                ) : (
                  <Play className="w-5 h-5 fill-current" />
                )}
              </button>
            </div>

            <span className="text-xs font-medium" style={{ color: 'var(--marsa-ink-secondary)' }}>
              {timerStatus}
            </span>
          </div>

          {/* Exact reassuring sentence */}
          <p
            className="text-xs leading-relaxed max-w-sm mx-auto"
            style={{ color: 'var(--marsa-ink-muted)' }}
          >
            مش مطلوب تلحق اللي فات النهاردة؛ ١٠ دقايق بس، وحتى لو وقفت فإنت كده اتحركت.
          </p>

          {/* Actions */}
          <div className="flex flex-col gap-2.5 pt-1">
            {!stepDone ? (
              <button
                type="button"
                onClick={() => void handleMarkDone()}
                className="min-h-12 w-full inline-flex items-center justify-center gap-2 rounded-2xl text-sm font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--marsa-accent)',
                  color: '#fffdf9',
                }}
              >
                <Check className="w-4 h-4" />
                <span>خلصتها</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setStepDone(false);
                  setElapsedSec(0);
                }}
                className="min-h-11 w-full inline-flex items-center justify-center gap-1.5 rounded-2xl text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  border: '1px solid var(--marsa-border)',
                  color: 'var(--marsa-ink)',
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>١٠ دقايق كمان بهدوء</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                void onDeferRestToTomorrow(
                  customStepTitle.trim() ? null : suggestedTask?.id ?? null
                )
              }
              className="min-h-11 w-full rounded-2xl px-4 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--marsa-surface-soft)',
                border: '1px solid var(--marsa-border-strong)',
                color: 'var(--marsa-ink-secondary)',
              }}
            >
              أجّل الباقي لبكرة بوعي
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
