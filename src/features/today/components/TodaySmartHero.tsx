import React, { useEffect, useState } from 'react';
import {
  BatteryLow,
  Check,
  ChevronDown,
  Clock3,
  Coffee,
  Compass,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Timer,
  Undo2,
  X,
} from 'lucide-react';
import { decisionExplanation, type DayDecision } from '../todayDecisionEngine';
import type {
  AttentionActionKind,
  TodayAttentionItem,
  TodayExecutiveBrief,
} from '../todayBriefEngine';
import type { DayRhythmWindowMeta, PacingGuardNotice } from '../todayRhythmEngine';
import type { TodayItem } from '../todayTypes';
import type { ActiveFocusState } from '../../work/public';
import type { LifeTask } from '../../../types';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { TodayAttentionPulse } from './TodayAttentionPulse';
import { cn } from '../../../lib/utils';
import { TODAY_SPACE_META } from '../todaySpaceMeta';

export interface TodayLiveFeedback {
  message: string;
  tone?: 'success' | 'info';
  undoLabel?: string;
  onUndo?: () => void;
}

export interface TodaySmartHeroProps {
  ar: boolean;
  windowMeta: DayRhythmWindowMeta;
  isWeekend: boolean;
  lowEnergy: boolean;
  free20Min: boolean;
  busy: boolean;
  isEmptyDay: boolean;
  isAllDone: boolean;
  completedCount: number;
  totalCount: number;
  brief: TodayExecutiveBrief;
  attentionOpen: boolean;
  onToggleAttention: () => void;
  onAttentionAction: (item: TodayAttentionItem, kind: AttentionActionKind) => void;
  liveFeedback: TodayLiveFeedback | null;
  onDismissFeedback: () => void;
  candidates: DayDecision[];
  candidateIndex: number;
  onCycleCandidate: () => void;
  pacingGuard: PacingGuardNotice | null;
  onDismissPacing: () => void;
  focus: ActiveFocusState;
  tasks: LifeTask[];
  onStartFocus: (taskId: string) => void;
  onPauseFocus: () => void;
  onInterruptFocus: (title: string) => Promise<void>;
  onExecute: (item: TodayItem) => void;
  onToggleFree20: () => void;
  onToggleLowEnergy: () => void;
  onOpenRestBreak: () => void;
  onOpenQuickAdd: () => void;
  onOpenSpacePicker: () => void;
  onOpenShutdown: () => void;
}

function getWindowGreeting(
  ar: boolean,
  windowId: DayRhythmWindowMeta['id'],
  isWeekend: boolean,
  lowEnergy: boolean
): string {
  if (lowEnergy) {
    return ar
      ? 'وضع الحد الأدنى نشط — خطوة صغيرة واحدة تكفي اليوم.'
      : 'Low-energy mode active — one small step is enough today.';
  }
  if (isWeekend) {
    return ar
      ? 'يوم إجازة هادئ — اختر ما يريحك ويحافظ على إيقاعك.'
      : 'Calm weekend — choose what restores you and keeps your rhythm.';
  }
  if (!ar) {
    switch (windowId) {
      case 'dawn':
        return 'A clear morning start before the day gets busy.';
      case 'work':
        return 'Calm focus on what matters most right now.';
      case 'afternoon':
        return 'Unwind calmly and take one light meaningful step.';
      default:
        return 'A quiet evening to wrap up and prepare for rest.';
    }
  }
  switch (windowId) {
    case 'dawn':
      return 'بداية صافية قبل زحمة اليوم — خطوة واحدة بهدوء.';
    case 'work':
      return 'تركيز هادئ على الأهم الآن مع الحفاظ على طاقتك.';
    case 'afternoon':
      return 'وقت مناسب للاستراحة والتعلّم أو خطوة خفيفة.';
    default:
      return 'مساء هادئ لإتمام الباقي والاستعداد للراحة.';
  }
}

export const TodaySmartHero: React.FC<TodaySmartHeroProps> = React.memo(({
  ar,
  windowMeta,
  isWeekend,
  lowEnergy,
  free20Min,
  busy,
  isEmptyDay,
  isAllDone,
  completedCount,
  totalCount,
  brief,
  attentionOpen,
  onToggleAttention,
  onAttentionAction,
  liveFeedback,
  onDismissFeedback,
  candidates,
  candidateIndex,
  onCycleCandidate,
  pacingGuard,
  onDismissPacing,
  focus,
  tasks,
  onStartFocus,
  onPauseFocus,
  onInterruptFocus,
  onExecute,
  onToggleFree20,
  onToggleLowEnergy,
  onOpenRestBreak,
  onOpenQuickAdd,
  onOpenSpacePicker,
  onOpenShutdown,
}) => {
  const [clock, setClock] = useState(Date.now());
  const [interruptOpen, setInterruptOpen] = useState(false);
  const [interruptTitle, setInterruptTitle] = useState('');
  const [interruptSaving, setInterruptSaving] = useState(false);

  useEffect(() => {
    if (!focus.activeSession) return;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [focus.activeSession]);

  const activeFocusTask = focus.activeSession
    ? tasks.find((t) => t.id === focus.focusedTaskId)
    : undefined;
  const elapsedSec = focus.activeSession
    ? Math.max(0, Math.floor((clock - new Date(focus.activeSession.startedAt).getTime()) / 1000))
    : 0;
  const elapsedLabel = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(elapsedSec % 60).padStart(2, '0')}`;

  const current =
    candidates.length > 0 ? candidates[candidateIndex % candidates.length] : null;
  const spaceMeta = current ? TODAY_SPACE_META[current.item.space] : null;
  const canStartFocus =
    Boolean(current && !current.blocked && current.task && !current.task.isRecurring) &&
    current?.task?.spaceId === 'work' &&
    focus.focusedTaskId !== current?.task?.id;

  const handlePrimaryAction = () => {
    if (!current) return;
    if (canStartFocus && current.task) {
      onStartFocus(current.task.id);
      return;
    }
    onExecute(current.item);
  };

  const handleInterruptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = interruptTitle.trim();
    if (!clean || interruptSaving) return;
    setInterruptSaving(true);
    try {
      await onInterruptFocus(clean);
      setInterruptTitle('');
      setInterruptOpen(false);
    } finally {
      setInterruptSaving(false);
    }
  };

  const primaryLabel = canStartFocus
    ? ar
      ? 'ابدأ تركيز'
      : 'Start focus'
    : current?.item.actionType === 'toggle_task' || current?.item.actionType === 'log_prayer'
      ? ar
        ? 'تم'
        : 'Done'
      : ar
        ? 'ابدأ الآن'
        : 'Start now';

  return (
    <section
      aria-label={ar ? 'بوصلة اللحظة' : 'Moment compass'}
      className={cn(
        'relative overflow-hidden rounded-3xl border p-5 sm:p-6 shadow-[var(--shadow-card)] font-["Tajawal"] space-y-4 transition-colors motion-reduce:transition-none',
        isAllDone && !isEmptyDay
          ? 'border-emerald-500/35 bg-bg-surface'
          : 'border-border-default bg-bg-surface'
      )}
    >
      {/* Subtle Adaptive Ambient Glow (dark + light safe) */}
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-0 transition-opacity duration-700 motion-reduce:transition-none opacity-[0.45] dark:opacity-[0.65]',
          isAllDone && !isEmptyDay
            ? 'bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,0.28),transparent_70%)]'
            : windowMeta.glowClass
        )}
      />

      <div className="relative z-10 space-y-4">
        {/* Top Meta Row + Absorbed Live Focus Pill */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-space-soft border border-space-border/60 px-3 py-1 text-[11px] font-black text-space-text">
              <Compass className="size-3.5 shrink-0" strokeWidth={2} />
              <span>
                {ar ? `بوصلة اللحظة · ${windowMeta.labelAr}` : `Compass · ${windowMeta.labelEn}`}
              </span>
            </span>

            {isWeekend && (
              <span className="inline-flex items-center rounded-full bg-bg-subtle border border-border-default px-2.5 py-0.5 text-[11px] font-bold text-text-secondary">
                {ar ? 'يوم إجازة' : 'Weekend'}
              </span>
            )}

            {lowEnergy && (
              <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft border border-warning-border px-2.5 py-0.5 text-[11px] font-bold text-warning-text">
                <BatteryLow className="size-3.5" />
                <span>{ar ? 'يوم خفيف' : 'Light day'}</span>
              </span>
            )}

            {spaceMeta && current && (
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
                  spaceMeta.badgeClass
                )}
              >
                <span className={cn('size-1.5 rounded-full', spaceMeta.dotClass)} />
                <span>{ar ? spaceMeta.labelAr : spaceMeta.labelEn}</span>
              </span>
            )}
          </div>

          {activeFocusTask && focus.activeSession && (
            <div
              role="status"
              className="inline-flex flex-wrap items-center gap-2 rounded-2xl border border-success-border bg-success-soft px-3 py-1.5 text-xs font-bold text-text-primary"
            >
              <span className="size-2 rounded-full bg-success-base animate-pulse shrink-0" />
              <span className="max-w-[140px] truncate">{activeFocusTask.title}</span>
              <span dir="ltr" className="font-mono tabular-nums font-black text-success-text">
                {elapsedLabel}
              </span>
              <button
                type="button"
                onClick={onPauseFocus}
                disabled={busy}
                aria-label={ar ? 'إيقاف التركيز' : 'Pause focus'}
                className="min-h-8 px-2 rounded-lg bg-bg-surface border border-border-default text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Pause className="size-3" />
                <span>{ar ? 'إيقاف' : 'Pause'}</span>
              </button>
              <button
                type="button"
                onClick={() => setInterruptOpen(true)}
                className="min-h-8 px-2 rounded-lg bg-bg-surface border border-border-default text-[11px] font-bold cursor-pointer"
              >
                {ar ? 'مقاطعة' : 'Interrupt'}
              </button>
            </div>
          )}
        </div>

        {/* Conditional Pacing Guard Banner (Anti-Burnout or Return Without Guilt) */}
        {pacingGuard && (
          <div
            className={cn(
              'rounded-2xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs',
              pacingGuard.kind === 'consolidate'
                ? 'border-warning-border bg-warning-soft/70 text-warning-text'
                : 'border-info-border bg-info-soft/70 text-info-text'
            )}
          >
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <Sparkles className="size-4 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <strong className="font-black me-1">{pacingGuard.headlineAr}:</strong>
                <span className="font-medium">{pacingGuard.messageAr}</span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {pacingGuard.kind === 'consolidate' && !lowEnergy && (
                <button
                  type="button"
                  onClick={onToggleLowEnergy}
                  className="min-h-8 px-2.5 rounded-lg bg-bg-surface border border-border-default text-text-primary text-[11px] font-bold cursor-pointer"
                >
                  {ar ? 'تفعيل يوم خفيف' : 'Light day'}
                </button>
              )}
              <button
                type="button"
                aria-label={ar ? 'إخفاء التنبيه' : 'Dismiss'}
                onClick={onDismissPacing}
                className="grid size-8 place-items-center rounded-lg hover:bg-bg-surface/60 cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Live Conversational Feedback Bar ("ترد عليا") */}
        {liveFeedback && (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              'rounded-2xl border px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold',
              liveFeedback.tone === 'info'
                ? 'border-info-border bg-info-soft/80 text-info-text'
                : 'border-emerald-500/35 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
            )}
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Check className="size-4 shrink-0 stroke-[2.5]" />
              <span className="truncate sm:whitespace-normal">{liveFeedback.message}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {liveFeedback.onUndo && (
                <button
                  type="button"
                  onClick={liveFeedback.onUndo}
                  className="min-h-8 px-2.5 rounded-lg bg-bg-surface border border-border-default text-text-primary text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Undo2 className="size-3" />
                  <span>{liveFeedback.undoLabel || (ar ? 'تراجع' : 'Undo')}</span>
                </button>
              )}
              <button
                type="button"
                aria-label={ar ? 'إخفاء الرسالة' : 'Dismiss message'}
                onClick={onDismissFeedback}
                className="grid size-8 place-items-center rounded-lg hover:bg-bg-surface/60 cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Executive Brief Strip (Q1 Remaining + Q2 Needs Attention) */}
        {!isEmptyDay && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-bg-subtle border border-border-default px-3 py-1.5 text-[11.5px] font-bold text-text-primary">
                <Clock3 className="size-3.5 text-text-muted shrink-0" />
                <span>{ar ? brief.remaining.headlineAr : brief.remaining.headlineEn}</span>
              </span>

              {brief.attention.count > 0 ? (
                <button
                  type="button"
                  aria-expanded={attentionOpen}
                  onClick={onToggleAttention}
                  className="min-h-9 inline-flex items-center gap-1.5 rounded-full bg-warning-soft border border-warning-border px-3 py-1 text-[11.5px] font-bold text-warning-text cursor-pointer hover:opacity-90 transition-opacity"
                >
                  <span className="font-mono tabular-nums">{brief.attention.count}</span>
                  <span>{ar ? 'تحتاج انتباهك' : 'need attention'}</span>
                  <ChevronDown
                    className={cn(
                      'size-3.5 transition-transform shrink-0',
                      attentionOpen && 'rotate-180'
                    )}
                  />
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 border border-emerald-500/25 px-3 py-1.5 text-[11.5px] font-bold text-emerald-700 dark:text-emerald-300">
                  <Check className="size-3.5 stroke-[2.5]" />
                  <span>{ar ? 'لا تأخيرات' : 'No delays'}</span>
                </span>
              )}
            </div>

            {attentionOpen && (
              <TodayAttentionPulse
                ar={ar}
                attention={brief.attention}
                busy={busy}
                onAction={onAttentionAction}
              />
            )}
          </div>
        )}

        {/* Core Message & Single Clear Action */}
        {isEmptyDay ? (
          <div className="space-y-3">
            <div className="space-y-1">
              <h2 className="text-lg sm:text-2xl font-black text-text-primary m-0">
                {ar ? 'يومك هادئ وجاهز لبداية خفيفة' : 'Your day is calm and ready for a light start'}
              </h2>
              <p className="text-xs sm:text-sm text-text-muted m-0">
                {ar
                  ? 'أضف مهمة واحدة أو اختر خطوة جاهزة من مساحاتك.'
                  : 'Add one task or pick a ready step from your spaces.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenQuickAdd}
                className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs sm:text-sm font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="size-4" />
                <span>{ar ? 'إضافة مهمة' : 'Add task'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenSpacePicker}
                className="min-h-11 px-4 rounded-xl border border-border-default bg-bg-subtle hover:bg-bg-surface-elevated text-text-primary text-xs sm:text-sm font-bold cursor-pointer"
              >
                {ar ? 'اختيار من المساحات' : 'Pick from spaces'}
              </button>
            </div>
          </div>
        ) : isAllDone ? (
          <div className="space-y-3">
            <div className="space-y-1">
              <h2 className="text-lg sm:text-2xl font-black text-emerald-700 dark:text-emerald-300 m-0">
                {ar ? 'أنجزت يومك بتوازن' : 'You completed your day with balance'}
              </h2>
              <p className="text-xs sm:text-sm text-text-muted m-0">
                {ar
                  ? `تم إنجاز ${completedCount} من ${totalCount} خطوات اليوم — خذ استراحة هادئة أو أغلق يومك بسلام.`
                  : `${completedCount} of ${totalCount} steps done today — take a calm break or close your day.`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenRestBreak}
                className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs sm:text-sm font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Coffee className="size-4" />
                <span>{ar ? 'فصلة ١٥ د' : '15 min break'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenShutdown}
                className="min-h-11 px-4 rounded-xl border border-border-default bg-bg-subtle text-text-primary text-xs sm:text-sm font-bold cursor-pointer"
              >
                {ar ? 'إغلاق اليوم' : 'Close day'}
              </button>
            </div>
          </div>
        ) : current ? (
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <p className="text-xs sm:text-sm text-text-muted m-0">
                {getWindowGreeting(ar, windowMeta.id, isWeekend, lowEnergy)}
              </p>
              <h2 className="text-lg sm:text-2xl font-black leading-snug text-text-primary line-clamp-2 m-0">
                {current.item.title}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
                <span>{ar ? brief.nowSummary.answerAr : brief.nowSummary.answerEn || decisionExplanation(current, ar)}</span>
                {typeof current.minutes === 'number' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-bg-subtle border border-border-default px-2 py-0.5 font-mono tabular-nums text-[11px] font-bold text-text-muted">
                    <Clock3 className="size-3" />
                    <span>{current.minutes} د</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={handlePrimaryAction}
                className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs sm:text-sm font-black inline-flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
              >
                {canStartFocus ? (
                  <Play className="size-4 fill-current" />
                ) : (
                  <Check className="size-4 stroke-[2.5]" />
                )}
                <span>{primaryLabel}</span>
              </button>

              {candidates.length > 1 && (
                <button
                  type="button"
                  onClick={onCycleCandidate}
                  className="min-h-11 px-4 rounded-xl border border-border-default bg-bg-subtle hover:bg-bg-surface-elevated text-text-primary text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RefreshCw className="size-3.5" />
                  <span>{ar ? 'بدّل' : 'Swap'}</span>
                </button>
              )}
            </div>
          </div>
        ) : null}

        {/* STRICTLY 3 Quick-Reply Chips */}
        <div className="border-t border-border-subtle pt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={free20Min}
            onClick={onToggleFree20}
            className={cn(
              'min-h-11 px-3.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
              free20Min
                ? 'border-space-border bg-space-soft text-space-text'
                : 'border-border-default bg-bg-subtle/70 text-text-secondary hover:text-text-primary'
            )}
          >
            <Timer className="size-3.5 shrink-0" />
            <span>{ar ? 'فاضي ٢٠ د' : 'Free 20m'}</span>
          </button>

          <button
            type="button"
            aria-pressed={lowEnergy}
            onClick={onToggleLowEnergy}
            className={cn(
              'min-h-11 px-3.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
              lowEnergy
                ? 'border-warning-border bg-warning-soft text-warning-text'
                : 'border-border-default bg-bg-subtle/70 text-text-secondary hover:text-text-primary'
            )}
          >
            <BatteryLow className="size-3.5 shrink-0" />
            <span>{ar ? 'طاقتي قليلة' : 'Low energy'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenRestBreak}
            className="min-h-11 px-3.5 rounded-full border border-border-default bg-bg-subtle/70 text-text-secondary hover:text-text-primary hover:border-space-border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Coffee className="size-3.5 shrink-0" />
            <span>{ar ? 'فصلة ١٥ د' : '15m rest'}</span>
          </button>
        </div>
      </div>

      {/* Interruption capture dialog */}
      <ResponsiveOverlay
        open={interruptOpen}
        onOpenChange={(next) => {
          if (!next && !interruptSaving) setInterruptOpen(false);
        }}
        kind="form"
        desktopVariant="modal"
        title={ar ? 'تسجيل مقاطعة سريعة' : 'Capture interruption'}
        description={
          ar
            ? 'سنوقف الجلسة الحالية ونحفظ وقتها ثم نبدأ التركيز على المهمة الجديدة.'
            : 'We will pause and log the current session, then focus on the new task.'
        }
        dir={ar ? 'rtl' : 'ltr'}
      >
        <form onSubmit={(e) => void handleInterruptSubmit(e)} className="space-y-4 font-['Tajawal']">
          <input
            type="text"
            autoFocus
            required
            value={interruptTitle}
            onChange={(e) => setInterruptTitle(e.target.value)}
            placeholder={ar ? 'ما المهمة الجديدة؟' : 'New task title…'}
            className="w-full min-h-11 px-3.5 rounded-xl bg-bg-subtle border border-border-default text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
          />
          <button
            type="submit"
            disabled={interruptSaving || !interruptTitle.trim()}
            className="w-full min-h-11 rounded-xl bg-space-primary text-space-primary-fg text-xs font-black cursor-pointer disabled:opacity-50"
          >
            {ar ? 'حفظ وتبديل التركيز' : 'Capture & switch focus'}
          </button>
        </form>
      </ResponsiveOverlay>
    </section>
  );
});
TodaySmartHero.displayName = 'TodaySmartHero';
