import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  Play,
  Settings2,
  Square,
  Trash2,
} from 'lucide-react';
import { appFeedback } from '../../../shared/ui/appFeedback';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';
import type { LifeTask } from '../../../types';
import { formatMinutesCompact } from '../design/clickupTokens';
import {
  parseDurationInput,
  type FocusGuardSettings,
  type TimerGuardEvaluation,
} from '../focus/focusEngine';
import { buildDurationSuggestions, formatDurationLabel } from './workDuration';

const IDLE_PRESETS = [10, 15, 30, 60] as const;
const LONG_SESSION_PRESETS = [120, 240, 360, 480] as const;

function formatLocalizedDuration(minutes: number, isRtl: boolean): string {
  if (!minutes || !Number.isFinite(minutes) || minutes <= 0) {
    return isRtl ? '0 د' : '0m';
  }
  if (isRtl) return formatMinutesCompact(minutes);
  const rounded = Math.round(minutes);
  const hrs = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export interface WorkTimerGuardModalProps {
  open: boolean;
  dir: 'ltr' | 'rtl';
  task: LifeTask | null;
  evaluation: TimerGuardEvaluation | null;
  mode: 'return' | 'stopping';
  settings: FocusGuardSettings;
  onDiscardIdleAndContinue: () => Promise<void>;
  onSaveActiveAndStop: () => Promise<void>;
  onKeepAllAndContinue: () => void;
  onSaveFullAndStop: () => Promise<void>;
  onSaveCustomAndStop: (minutes: number) => Promise<void>;
  onDiscardSession: () => void;
  onUpdateSettings: (next: FocusGuardSettings) => void;
  onDismiss: () => void;
}

export const WorkTimerGuardModal: React.FC<WorkTimerGuardModalProps> = ({
  open,
  dir,
  task,
  evaluation,
  mode,
  settings,
  onDiscardIdleAndContinue,
  onSaveActiveAndStop,
  onKeepAllAndContinue,
  onSaveFullAndStop,
  onSaveCustomAndStop,
  onDiscardSession,
  onUpdateSettings,
  onDismiss,
}) => {
  const isRtl = dir === 'rtl';
  const [customDraft, setCustomDraft] = useState('');
  const [savingAction, setSavingAction] = useState<string | null>(null);
  const [settingsExpanded, setSettingsExpanded] = useState(false);

  const parsedCustomMinutes = useMemo(
    () => parseDurationInput(customDraft),
    [customDraft]
  );

  useEffect(() => {
    if (!open) {
      setCustomDraft('');
      setSettingsExpanded(false);
    }
  }, [open]);

  if (!task || !evaluation) return null;

  const isIdle = evaluation.reason === 'idle';
  const totalLabel = formatLocalizedDuration(Math.max(1, evaluation.totalElapsedMinutes), isRtl);
  const activeLabel = formatLocalizedDuration(evaluation.activeBeforeIdleMinutes, isRtl);
  const idleLabel = formatLocalizedDuration(Math.max(1, evaluation.idleMinutes), isRtl);

  const runAsync = async (key: string, fn: () => Promise<void>, successMsg?: string) => {
    if (savingAction) return;
    setSavingAction(key);
    try {
      await fn();
      if (successMsg) appFeedback.success(successMsg);
      setCustomDraft('');
    } catch {
      appFeedback.error(isRtl ? 'تعذّر حفظ الجلسة' : 'Could not save timer session');
    } finally {
      setSavingAction(null);
    }
  };

  const titleText = isIdle
    ? isRtl
      ? 'هل نسيت إيقاف المؤقت؟'
      : 'Idle time detected'
    : isRtl
    ? 'المؤقت يعمل منذ وقت طويل'
    : 'Long timer running';

  const subtitleText = isIdle
    ? isRtl
      ? `لم نرصد نشاطاً لمدة ${idleLabel} أثناء تشغيل مؤقت هذه المهمة.`
      : `No activity detected for ${idleLabel} while this timer was running.`
    : isRtl
    ? `مضى ${totalLabel} منذ بدء المؤقت. كيف ترغب في التعامل مع الوقت المسجّل؟`
    : `This timer has been running for ${totalLabel}. How would you like to handle it?`;

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !savingAction) {
          onDismiss();
        }
      }}
      dir={dir}
      kind="form"
      title={titleText}
      description={subtitleText}
      bodyClassName="py-3 space-y-3.5"
    >
      {/* Task & Stats Summary */}
      <div className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] p-3 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2">
            <span
              className={cn(
                'w-7 h-7 rounded-md inline-flex items-center justify-center shrink-0',
                isIdle
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
              )}
            >
              {isIdle ? (
                <AlertTriangle className="w-4 h-4" strokeWidth={1.9} />
              ) : (
                <Clock className="w-4 h-4" strokeWidth={1.9} />
              )}
            </span>
            <div className="min-w-0">
              <p
                dir="auto"
                className="text-[13.5px] font-bold text-[var(--cu-text-primary)] truncate"
                title={task.title}
              >
                {task.title}
              </p>
              <span className="text-[11px] font-medium text-[var(--cu-text-muted)]">
                {isIdle
                  ? isRtl
                    ? 'اكتشاف خمول تلقائي'
                    : 'Idle guard'
                  : isRtl
                  ? 'تنبيه جلسة طويلة'
                  : 'Long session guard'}
              </span>
            </div>
          </div>
          <span
            className={cn(
              'px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0',
              isIdle
                ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
            )}
          >
            {isIdle
              ? isRtl
                ? 'خمول'
                : 'Idle'
              : isRtl
              ? 'جلسة طويلة'
              : 'Long timer'}
          </span>
        </div>

        <div
          className={cn(
            'grid gap-2',
            isIdle ? 'grid-cols-3' : 'grid-cols-2'
          )}
        >
          <div className="rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] px-2.5 py-2">
            <div className="text-[10.5px] font-medium text-[var(--cu-text-muted)]">
              {isRtl ? 'إجمالي الوقت' : 'Total elapsed'}
            </div>
            <div className="text-[13px] font-bold font-mono tabular-nums text-[var(--cu-text-primary)]">
              {totalLabel}
            </div>
          </div>
          <div className="rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] px-2.5 py-2">
            <div className="text-[10.5px] font-medium text-[var(--cu-text-muted)]">
              {isRtl ? 'الوقت الفعلي' : 'Active before idle'}
            </div>
            <div className="text-[13px] font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              {isIdle ? activeLabel : totalLabel}
            </div>
          </div>
          {isIdle && (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/8 px-2.5 py-2">
              <div className="text-[10.5px] font-medium text-amber-700/85 dark:text-amber-300/85">
                {isRtl ? 'وقت الخمول' : 'Idle time'}
              </div>
              <div className="text-[13px] font-bold font-mono tabular-nums text-amber-700 dark:text-amber-300">
                {idleLabel}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Primary Action Choices */}
      <div className="space-y-2">
        {mode === 'return' && isIdle && (
          <>
            <button
              type="button"
              disabled={Boolean(savingAction)}
              onClick={() =>
                void runAsync(
                  'trim-continue',
                  onDiscardIdleAndContinue,
                  evaluation.activeBeforeIdleMinutes > 0
                    ? isRtl
                      ? `تم حفظ ${activeLabel} واستبعاد الخمول`
                      : `Logged ${activeLabel} and restarted timer`
                    : isRtl
                    ? 'تم استبعاد وقت الخمول وإعادة بدء المؤقت'
                    : 'Discarded idle time and restarted timer'
                )
              }
              className="w-full min-h-11 md:min-h-9 px-3.5 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] disabled:opacity-50 text-white text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>
                {isRtl ? 'استبعاد الخمول ومتابعة المؤقت' : 'Discard idle & keep running'}
                {evaluation.activeBeforeIdleMinutes > 0
                  ? isRtl
                    ? ` (يسجّل ${activeLabel})`
                    : ` (logs ${activeLabel})`
                  : ''}
              </span>
            </button>

            {evaluation.activeBeforeIdleMinutes > 0 && (
              <button
                type="button"
                disabled={Boolean(savingAction)}
                onClick={() =>
                  void runAsync(
                    'save-active-stop',
                    onSaveActiveAndStop,
                    isRtl
                      ? `تم حفظ ${activeLabel} وإيقاف المؤقت`
                      : `Saved ${activeLabel} and stopped timer`
                  )
                }
                className="w-full min-h-11 md:min-h-9 px-3.5 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] disabled:opacity-50 text-[var(--cu-text-primary)] text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Square className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isRtl
                    ? `حفظ الوقت الفعلي (${activeLabel}) وإيقاف`
                    : `Save active time (${activeLabel}) & stop`}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={Boolean(savingAction)}
              onClick={() => {
                onKeepAllAndContinue();
                appFeedback.info(isRtl ? 'استمر المؤقت مع الاحتفاظ بكل الوقت' : 'Timer kept running');
              }}
              className="w-full min-h-11 md:min-h-9 px-3.5 rounded-md border border-[var(--cu-border)] bg-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06] disabled:opacity-50 text-[var(--cu-text-secondary)] text-[12.5px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <span>{isRtl ? 'الاحتفاظ بكل الوقت والمتابعة' : 'Keep all time & continue'}</span>
            </button>
          </>
        )}

        {mode === 'return' && !isIdle && (
          <>
            <button
              type="button"
              disabled={Boolean(savingAction)}
              onClick={() => {
                onKeepAllAndContinue();
                appFeedback.info(isRtl ? 'تم تأجيل التنبيه واستمرار المؤقت' : 'Timer kept running');
              }}
              className="w-full min-h-11 md:min-h-9 px-3.5 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] disabled:opacity-50 text-white text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>{isRtl ? 'متابعة المؤقت' : 'Keep running'}</span>
            </button>

            <button
              type="button"
              disabled={Boolean(savingAction)}
              onClick={() =>
                void runAsync(
                  'save-full-stop',
                  onSaveFullAndStop,
                  isRtl
                    ? `تم حفظ ${totalLabel} وإيقاف المؤقت`
                    : `Saved ${totalLabel} and stopped timer`
                )
              }
              className="w-full min-h-11 md:min-h-9 px-3.5 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] disabled:opacity-50 text-[var(--cu-text-primary)] text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Square className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isRtl
                  ? `حفظ كامل المدة (${totalLabel}) وإيقاف`
                  : `Save full time (${totalLabel}) & stop`}
              </span>
            </button>
          </>
        )}

        {mode === 'stopping' && (
          <>
            {isIdle && evaluation.activeBeforeIdleMinutes > 0 && (
              <button
                type="button"
                disabled={Boolean(savingAction)}
                onClick={() =>
                  void runAsync(
                    'save-active-stop',
                    onSaveActiveAndStop,
                    isRtl
                      ? `تم حفظ الوقت الفعلي فقط (${activeLabel})`
                      : `Saved active time only (${activeLabel})`
                  )
                }
                className="w-full min-h-11 md:min-h-9 px-3.5 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] disabled:opacity-50 text-white text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Square className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isRtl
                    ? `حفظ الوقت الفعلي فقط (${activeLabel})`
                    : `Save active time only (${activeLabel})`}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={Boolean(savingAction)}
              onClick={() =>
                void runAsync(
                  'save-full-stop',
                  onSaveFullAndStop,
                  isRtl
                    ? `تم حفظ كامل المدة (${totalLabel})`
                    : `Saved full elapsed (${totalLabel})`
                )
              }
              className={cn(
                'w-full min-h-11 md:min-h-9 px-3.5 rounded-md text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50',
                isIdle && evaluation.activeBeforeIdleMinutes > 0
                  ? 'border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-primary)]'
                  : 'bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white'
              )}
            >
              <Square className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isRtl
                  ? `حفظ كامل المدة (${totalLabel})`
                  : `Save full elapsed (${totalLabel})`}
              </span>
            </button>
          </>
        )}
      </div>

      {/* Custom Duration Override */}
      <div className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] p-2.5 space-y-2">
        <label
          htmlFor="work-timer-guard-custom"
          className="block text-[11.5px] font-semibold text-[var(--cu-text-secondary)]"
        >
          {isRtl ? 'أو حدّد المدة الفعلية يدوياً ثم أوقف:' : 'Or enter custom duration & stop:'}
        </label>
        <div className="flex items-center gap-2">
          <input
            id="work-timer-guard-custom"
            type="text"
            dir={customDraft ? 'auto' : dir}
            value={customDraft}
            onChange={(e) => setCustomDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && parsedCustomMinutes && !savingAction) {
                e.preventDefault();
                void runAsync(
                  'custom',
                  () => onSaveCustomAndStop(parsedCustomMinutes),
                  isRtl
                    ? `تم حفظ ${formatLocalizedDuration(parsedCustomMinutes, true)} وإيقاف المؤقت`
                    : `Saved ${formatLocalizedDuration(parsedCustomMinutes, false)} and stopped timer`
                );
              }
            }}
            placeholder={isRtl ? 'مثال: 9 أو 30 أو 1.5h' : 'e.g. 9, 30, 1.5h'}
            className="flex-1 min-w-0 h-11 md:h-8 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[13px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
          />
          <button
            type="button"
            disabled={!parsedCustomMinutes || Boolean(savingAction)}
            onClick={() => {
              if (!parsedCustomMinutes) return;
              void runAsync(
                'custom',
                () => onSaveCustomAndStop(parsedCustomMinutes),
                isRtl
                  ? `تم حفظ ${formatLocalizedDuration(parsedCustomMinutes, true)} وإيقاف المؤقت`
                  : `Saved ${formatLocalizedDuration(parsedCustomMinutes, false)} and stopped timer`
              );
            }}
            className="h-11 md:h-8 px-3 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white disabled:opacity-40 text-[12px] font-semibold shrink-0 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            {isRtl ? 'حفظ وإيقاف' : 'Save & stop'}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          {buildDurationSuggestions(customDraft, dir).slice(0, 6).map((sug) => (
            <button
              key={sug.minutes}
              type="button"
              onClick={() => setCustomDraft(formatDurationLabel(sug.minutes))}
              className="min-h-11 md:min-h-6 px-2.5 md:px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:border-[var(--cu-accent)] hover:text-[var(--cu-accent)] text-[11px] font-mono font-semibold text-[var(--cu-text-secondary)] cursor-pointer transition-colors"
              title={sug.sublabel}
            >
              {sug.label}
            </button>
          ))}
        </div>
      </div>

      {/* Discard Session Action */}
      <button
        type="button"
        disabled={Boolean(savingAction)}
        onClick={() => {
          onDiscardSession();
          setCustomDraft('');
          appFeedback.success(isRtl ? 'تم إلغاء الجلسة بدون حفظ' : 'Session discarded');
        }}
        className="w-full min-h-11 md:min-h-8 px-3 rounded-md border border-rose-500/25 bg-rose-500/8 hover:bg-rose-500/15 disabled:opacity-50 text-rose-600 dark:text-rose-300 text-[12.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
      >
        <Trash2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} />
        <span>{isRtl ? 'إلغاء الجلسة بدون حفظ' : 'Discard session'}</span>
      </button>

      {/* Collapsible Guard Preferences */}
      <div className="pt-1 border-t border-[var(--cu-border)]">
        <button
          type="button"
          onClick={() => setSettingsExpanded((v) => !v)}
          className="w-full min-h-11 md:min-h-9 px-1 flex items-center justify-between text-[12px] font-medium text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer transition-colors"
        >
          <span className="inline-flex items-center gap-1.5">
            <Settings2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isRtl ? 'إعدادات حماية المؤقت' : 'Timer guard settings'}</span>
          </span>
          {settingsExpanded ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>

        {settingsExpanded && (
          <div className="mt-2 p-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-[var(--cu-text-primary)]">
                {isRtl ? 'تفعيل التنبيه التلقائي' : 'Enable automatic guard'}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={settings.enabled}
                onClick={() =>
                  onUpdateSettings({ ...settings, enabled: !settings.enabled })
                }
                aria-label={isRtl ? 'تفعيل التنبيه التلقائي' : 'Enable automatic guard'}
                className="min-h-11 min-w-11 md:min-h-6 md:min-w-9 inline-flex items-center justify-end cursor-pointer shrink-0"
              >
                <span
                  className={cn(
                    'relative w-9 h-5 rounded-full transition-colors flex items-center px-0.5',
                    settings.enabled
                      ? 'bg-[var(--cu-accent)] justify-end'
                      : 'bg-black/[0.15] dark:bg-white/20 justify-start'
                  )}
                >
                  <span className="w-4 h-4 rounded-full bg-white shadow-xs block" />
                </span>
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-[var(--cu-text-muted)]">
                {isRtl ? 'اعتبار المستخدم خاملاً بعد' : 'Idle threshold'}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {IDLE_PRESETS.map((mins) => {
                  const active = settings.idleThresholdMinutes === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ ...settings, idleThresholdMinutes: mins })
                      }
                      className={cn(
                        'min-h-11 md:min-h-8 rounded-md text-[11.5px] font-semibold border cursor-pointer transition-colors',
                        active
                          ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                          : 'border-[var(--cu-border)] bg-transparent text-[var(--cu-text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                      )}
                    >
                      {isRtl ? `${mins} د` : `${mins}m`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-[var(--cu-text-muted)]">
                {isRtl ? 'تنبيه الجلسة الطويلة بعد' : 'Long session reminder'}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {LONG_SESSION_PRESETS.map((mins) => {
                  const active = settings.longSessionMinutes === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ ...settings, longSessionMinutes: mins })
                      }
                      className={cn(
                        'min-h-11 md:min-h-8 rounded-md text-[11.5px] font-semibold border cursor-pointer transition-colors',
                        active
                          ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                          : 'border-[var(--cu-border)] bg-transparent text-[var(--cu-text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                      )}
                    >
                      {isRtl ? `${mins / 60} س` : `${mins / 60}h`}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </ResponsiveOverlay>
  );
};
