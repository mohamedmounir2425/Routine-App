import React, { useEffect, useState } from 'react';
import NumberFlow from '@number-flow/react';
import { toast } from 'sonner';
import { CheckCircle2, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { addPlanProofLog } from '../../../db/planMetaStore';
import { blurActiveElement } from '../../../hooks/useVisualViewport';
import { celebrateCalmly } from '../../../utils/celebrate';
import { cn } from '../../../lib/utils';
import type { RewardPointsBreakdown, SmartHeroRecommendation } from '../planCockpitEngine';

const DURATION_PRESETS = [10, 25, 45] as const;

interface HeroFocusTimerOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recommendation: SmartHeroRecommendation | null;
  durationMinutes: number;
  todayStr: string;
  onSessionCompleted: (options: {
    markStepDone: boolean;
    recommendation: SmartHeroRecommendation;
  }) => Promise<void>;
}

export const HeroFocusTimerOverlay: React.FC<HeroFocusTimerOverlayProps> = ({
  open,
  onOpenChange,
  recommendation,
  durationMinutes,
  todayStr,
  onSessionCompleted,
}) => {
  const [mode, setMode] = useState<'focus' | 'log'>('focus');
  const [selectedMinutes, setSelectedMinutes] = useState(durationMinutes);
  const [remainingSeconds, setRemainingSeconds] = useState(Math.max(60, durationMinutes * 60));
  const [isRunning, setIsRunning] = useState(true);
  const [markDone, setMarkDone] = useState(true);
  const [note, setNote] = useState('');
  const [discardOpen, setDiscardOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const initMins = Math.max(1, durationMinutes);
    setMode('focus');
    setSelectedMinutes(initMins);
    setRemainingSeconds(initMins * 60);
    setIsRunning(true);
    setMarkDone(true);
    setNote('');
    setDiscardOpen(false);
  }, [open, durationMinutes, recommendation?.stepTitle]);

  useEffect(() => {
    if (!open || mode !== 'focus' || !isRunning || remainingSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, mode, isRunning, remainingSeconds]);

  const totalSeconds = Math.max(60, selectedMinutes * 60);
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const elapsedSeconds = Math.max(0, totalSeconds - remainingSeconds);
  const progressPct = Math.min(100, Math.round((elapsedSeconds / totalSeconds) * 100));

  const canMarkStepDone = Boolean(
    recommendation &&
      (recommendation.course ||
        (recommendation.plan &&
          recommendation.nextStep &&
          recommendation.nextStep.kind !== 'financial'))
  );

  const isDirty = mode === 'log' && note.trim().length > 0;

  const forceClose = () => {
    blurActiveElement();
    setDiscardOpen(false);
    onOpenChange(false);
  };

  const requestClose = () => {
    if (isDirty) setDiscardOpen(true);
    else forceClose();
  };

  const handleFinishSession = async () => {
    if (!recommendation) return;
    const loggedMinutes = Math.max(1, Math.round(elapsedSeconds / 60) || selectedMinutes);
    const points = Math.max(10, loggedMinutes);
    addPlanProofLog({
      planId: recommendation.plan?.id,
      stepTitle: recommendation.stepTitle,
      note: `جلسة تركيز (${loggedMinutes} د)`,
      durationMinutes: loggedMinutes,
      pointsAwarded: points,
      logDate: todayStr,
    });
    if (markDone && canMarkStepDone) {
      await onSessionCompleted({ markStepDone: true, recommendation });
    }
    celebrateCalmly('milestone');
    toast.success(`تم تسجيل جلسة التركيز (+${points} نقطة)`);
    forceClose();
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recommendation) return;
    const trimmed = note.trim();
    if (!trimmed) {
      toast.error('اكتب سطراً واحداً عما أنجزته أولاً');
      return;
    }
    addPlanProofLog({
      planId: recommendation.plan?.id,
      stepTitle: recommendation.stepTitle,
      note: trimmed,
      pointsAwarded: 20,
      logDate: todayStr,
    });
    if (markDone && canMarkStepDone) {
      await onSessionCompleted({ markStepDone: true, recommendation });
    }
    celebrateCalmly('milestone');
    toast.success('تم توثيق إنجازك (+20 نقطة)');
    forceClose();
  };

  return (
    <>
      <ResponsiveOverlay
        open={open}
        onOpenChange={(next) => {
          if (!next) requestClose();
        }}
        kind="form"
        title="إثبات الإنجاز"
        description={recommendation?.stepTitle}
        icon={
          <div className="size-10 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
            <CheckCircle2 className="size-5" strokeWidth={1.75} />
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={requestClose}
              className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary cursor-pointer"
            >
              إلغاء
            </button>
            {mode === 'focus' ? (
              <button
                type="button"
                onClick={() => void handleFinishSession()}
                className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black cursor-pointer"
              >
                إنهاء وتوثيق
              </button>
            ) : (
              <button
                type="submit"
                form="hero-quick-proof-form"
                className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black cursor-pointer"
              >
                حفظ الإنجاز
              </button>
            )}
          </div>
        }
      >
        <div className="space-y-5 text-right font-['Tajawal']">
          {/* Single clean tab switcher */}
          <div className="inline-flex w-full p-1 rounded-xl bg-bg-subtle border border-border-default">
            <button
              type="button"
              onClick={() => setMode('focus')}
              className={cn(
                'flex-1 min-h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer',
                mode === 'focus'
                  ? 'bg-bg-surface text-text-primary shadow-xs'
                  : 'text-text-muted hover:text-text-primary'
              )}
            >
              جلسة تركيز
            </button>
            <button
              type="button"
              onClick={() => setMode('log')}
              className={cn(
                'flex-1 min-h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer',
                mode === 'log'
                  ? 'bg-bg-surface text-text-primary shadow-xs'
                  : 'text-text-muted hover:text-text-primary'
              )}
            >
              توثيق سريع
            </button>
          </div>

          {mode === 'focus' ? (
            <div className="space-y-4">
              <div className="flex flex-col items-center gap-3 py-2">
                <div
                  dir="ltr"
                  className="font-mono tabular-nums text-5xl sm:text-6xl font-black text-text-primary flex items-center"
                >
                  <NumberFlow value={mins} format={{ minimumIntegerDigits: 2 }} locales="en-US" />
                  <span className="px-1 text-text-muted">:</span>
                  <NumberFlow value={secs} format={{ minimumIntegerDigits: 2 }} locales="en-US" />
                </div>

                {/* 3 compact inline duration pills */}
                <div className="flex items-center justify-center gap-1.5">
                  {DURATION_PRESETS.map((preset) => {
                    const active = selectedMinutes === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setSelectedMinutes(preset);
                          setRemainingSeconds(preset * 60);
                          setIsRunning(false);
                        }}
                        className={cn(
                          'h-8 px-3 rounded-full text-xs font-bold transition-colors cursor-pointer border',
                          active
                            ? 'bg-space-soft border-space-border text-space-text'
                            : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                        )}
                      >
                        <span className="font-mono tabular-nums">{preset}</span> د
                      </button>
                    );
                  })}
                </div>

                <div className="w-full max-w-xs h-1.5 rounded-full bg-bg-subtle overflow-hidden mt-1">
                  <div
                    className="h-full rounded-full bg-space-primary transition-all duration-500"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsRunning((r) => !r)}
                    className="min-h-11 px-5 rounded-xl border border-border-default bg-bg-subtle hover:border-space-border text-text-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {isRunning ? (
                      <>
                        <Pause className="size-4" strokeWidth={1.75} />
                        <span>إيقاف مؤقت</span>
                      </>
                    ) : (
                      <>
                        <Play className="size-4" strokeWidth={1.75} />
                        <span>استئناف</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRemainingSeconds(selectedMinutes * 60);
                      setIsRunning(false);
                    }}
                    className="min-h-11 px-4 rounded-xl border border-border-default bg-bg-surface text-text-secondary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="size-3.5" strokeWidth={1.75} />
                    <span>إعادة</span>
                  </button>
                </div>
              </div>

              {canMarkStepDone && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={markDone}
                  onClick={() => setMarkDone((v) => !v)}
                  className="min-h-11 w-full flex items-center justify-between gap-3 border-t border-border-subtle pt-3 text-right cursor-pointer"
                >
                  <span className="text-xs font-bold text-text-secondary">
                    تعليم هذه الخطوة كمكتملة عند الإنهاء
                  </span>
                  <span
                    className={cn(
                      'relative inline-flex h-5.5 w-10 shrink-0 rounded-full border transition-colors',
                      markDone
                        ? 'bg-space-primary border-space-primary'
                        : 'bg-bg-subtle border-border-default'
                    )}
                  >
                    <span
                      className={cn(
                        'pointer-events-none inline-block size-4 rounded-full bg-bg-surface shadow-xs transition-transform my-auto',
                        markDone ? '-translate-x-4.5' : '-translate-x-0.5'
                      )}
                    />
                  </span>
                </button>
              )}
            </div>
          ) : (
            <form
              id="hero-quick-proof-form"
              onSubmit={(e) => void handleSubmitProof(e)}
              className="flex flex-col gap-3 [&>*]:shrink-0"
            >
              <label className="block text-xs font-bold text-text-secondary">
                اكتب سطراً واحداً عما أنجزته
              </label>
              <textarea
                autoFocus
                rows={4}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="مثال: أنجزت قراءة صفحتين وتلخيص أهم النقاط..."
                className="w-full p-3.5 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-space-primary resize-none"
              />
              <p className="text-[11px] text-text-muted">
                +20 نقطة تُضاف مباشرة لخزنة المكافآت عند الحفظ.
              </p>
            </form>
          )}
        </div>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discardOpen}
        tone="warning"
        title="تجاهل الملاحظة غير المحفوظة؟"
        description="لديك نص لم يتم حفظه بعد."
        confirmLabel="تجاهل"
        cancelLabel="متابعة الكتابة"
        onConfirm={forceClose}
        onCancel={() => setDiscardOpen(false)}
      />
    </>
  );
};

interface HeroProofLogOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recommendation: SmartHeroRecommendation | null;
  todayStr: string;
  onProofSaved: (options: {
    markStepDone: boolean;
    recommendation: SmartHeroRecommendation;
  }) => Promise<void>;
}

export const HeroProofLogOverlay: React.FC<HeroProofLogOverlayProps> = ({
  open,
  onOpenChange,
  recommendation,
  todayStr,
  onProofSaved,
}) => {
  const [note, setNote] = useState('');
  const [markDone, setMarkDone] = useState(true);
  const [discardOpen, setDiscardOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNote('');
    setMarkDone(true);
    setDiscardOpen(false);
  }, [open, recommendation?.stepTitle]);

  const isDirty = note.trim().length > 0;
  const canMarkStepDone = Boolean(
    recommendation &&
      (recommendation.course ||
        (recommendation.plan &&
          recommendation.nextStep &&
          recommendation.nextStep.kind !== 'financial'))
  );

  const forceClose = () => {
    blurActiveElement();
    setDiscardOpen(false);
    onOpenChange(false);
  };

  const requestClose = () => {
    if (isDirty) setDiscardOpen(true);
    else forceClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recommendation) return;
    const trimmed = note.trim();
    if (!trimmed) {
      toast.error('اكتب سطراً واحداً عما أنجزته أولاً');
      return;
    }

    addPlanProofLog({
      planId: recommendation.plan?.id,
      stepTitle: recommendation.stepTitle,
      note: trimmed,
      pointsAwarded: 20,
      logDate: todayStr,
    });

    if (markDone && canMarkStepDone) {
      await onProofSaved({ markStepDone: true, recommendation });
    }

    celebrateCalmly('milestone');
    toast.success('تم توثيق إنجازك (+20 نقطة)');
    forceClose();
  };

  return (
    <>
      <ResponsiveOverlay
        open={open}
        onOpenChange={(next) => {
          if (!next) requestClose();
        }}
        kind="form"
        title="توثيق سريع"
        description={recommendation?.stepTitle}
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={requestClose}
              className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="hero-proof-form"
              className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black cursor-pointer"
            >
              حفظ الإنجاز
            </button>
          </div>
        }
      >
        <form
          id="hero-proof-form"
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-col gap-3 [&>*]:shrink-0 text-right font-['Tajawal']"
        >
          <label className="block text-xs font-bold text-text-secondary">
            اكتب سطراً واحداً عما أنجزته
          </label>
          <textarea
            autoFocus
            rows={4}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="اكتب سطراً واحداً عما أنجزته..."
            className="w-full p-3.5 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-space-primary resize-none"
          />

          {canMarkStepDone && (
            <button
              type="button"
              role="switch"
              aria-checked={markDone}
              onClick={() => setMarkDone((v) => !v)}
              className="min-h-11 w-full flex items-center justify-between gap-3 border-t border-border-subtle pt-3 text-right cursor-pointer"
            >
              <span className="text-xs font-bold text-text-secondary">
                تعليم الخطوة كمكتملة أيضاً
              </span>
              <span
                className={cn(
                  'relative inline-flex h-5.5 w-10 shrink-0 rounded-full border transition-colors',
                  markDone
                    ? 'bg-space-primary border-space-primary'
                    : 'bg-bg-subtle border-border-default'
                )}
              >
                <span
                  className={cn(
                    'pointer-events-none inline-block size-4 rounded-full bg-bg-surface shadow-xs transition-transform my-auto',
                    markDone ? '-translate-x-4.5' : '-translate-x-0.5'
                  )}
                />
              </span>
            </button>
          )}
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discardOpen}
        tone="warning"
        title="تجاهل الملاحظة غير المحفوظة؟"
        description="لديك نص لم يتم حفظه بعد في توثيق الإنجاز."
        confirmLabel="تجاهل"
        cancelLabel="متابعة الكتابة"
        onConfirm={forceClose}
        onCancel={() => setDiscardOpen(false)}
      />
    </>
  );
};

interface RewardPointsSummaryOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  breakdown: RewardPointsBreakdown;
}

export const RewardPointsSummaryOverlay: React.FC<RewardPointsSummaryOverlayProps> = ({
  open,
  onOpenChange,
  breakdown,
}) => {
  const rows = [
    { label: 'المراحل المكتملة', value: breakdown.fromMilestones },
    { label: 'مهام الخطط المنجزة', value: breakdown.fromTasks },
    { label: 'وحدات التعلم المسجلة', value: breakdown.fromLearning },
    { label: 'دقائق جلسات التركيز', value: breakdown.fromFocusMinutes },
    { label: 'توثيقات الإنجاز الفعلي', value: breakdown.fromProofLogs },
  ];

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={(next) => {
        if (!next) blurActiveElement();
        onOpenChange(next);
      }}
      kind="details"
      title="رصيد نقاط الإنجاز"
      description="نقاط مكتسبة من جلسات التركيز وإثبات الإنجاز الفعلي فقط"
      icon={
        <div className="size-10 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
          <Trophy className="size-5" strokeWidth={1.75} />
        </div>
      }
      footer={
        <div className="flex justify-end w-full">
          <button
            type="button"
            onClick={() => {
              blurActiveElement();
              onOpenChange(false);
            }}
            className="min-h-11 px-5 rounded-xl border border-border-default bg-bg-subtle text-text-primary text-xs font-bold cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-right font-['Tajawal']">
        <div className="py-3 flex items-baseline gap-2 border-b border-border-subtle">
          <NumberFlow
            value={breakdown.total}
            locales="en-US"
            className="font-mono tabular-nums text-4xl font-black text-text-primary"
          />
          <span className="text-sm font-bold text-text-muted">نقطة</span>
        </div>

        <div className="divide-y divide-border-subtle">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between py-2.5 text-xs">
              <span className="font-medium text-text-secondary">{row.label}</span>
              <span className="font-mono tabular-nums font-bold text-text-primary">
                <NumberFlow value={row.value} locales="en-US" prefix="+" />
              </span>
            </div>
          ))}
        </div>
      </div>
    </ResponsiveOverlay>
  );
};
