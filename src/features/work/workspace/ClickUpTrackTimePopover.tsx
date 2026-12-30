import React, { useMemo, useRef, useState } from 'react';
import {
  AlignLeft,
  ChevronDown,
  ChevronRight,
  Clock,
  DollarSign,
  ListTree,
  Play,
  Tag,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { appFeedback } from '../../../shared/ui/appFeedback';
import { CalendarTimePickerControl } from '../../../components/calendar/CalendarFormControls';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useAuth } from '../../../context/AuthContext';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { cn } from '../../../lib/utils';
import type { LifeTask, TaskFocusSession } from '../../../types';
import { formatMinutesCompact } from '../design/clickupTokens';
import { buildDurationSuggestions, formatDurationLabel, parseDurationInput } from './workDuration';
import { useWorkPopoverDismiss } from './useWorkPopoverDismiss';

interface ClickUpTrackTimePopoverProps {
  task: LifeTask;
  dir?: 'ltr' | 'rtl';
  isFocused: boolean;
  elapsedSeconds: number;
  readOnly?: boolean;
  availableTags?: string[];
  onToggleFocus: (taskId: string) => Promise<void>;
  onLogManualSession: (session: TaskFocusSession) => Promise<void>;
  onDeleteSession: (sessionId: string) => Promise<void>;
}

function formatHmsTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ME';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function formatClock12(date: Date): string {
  const h = date.getHours();
  const m = String(date.getMinutes()).padStart(2, '0');
  const h12 = h % 12 || 12;
  const ampm = h >= 12 ? 'pm' : 'am';
  return `${h12}:${m} ${ampm}`;
}

function formatDayShort(date: Date): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function toTimeInputValue(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function formatSessionRowLabel(sess: TaskFocusSession): string {
  const start = new Date(sess.startedAt);
  if (Number.isNaN(start.getTime())) return sess.startedAt;
  const end = sess.endedAt
    ? new Date(sess.endedAt)
    : new Date(start.getTime() + (sess.durationMinutes || 0) * 60000);
  return `${formatDayShort(start)}, ${formatClock12(start)} - ${formatClock12(end)}`;
}

export const ClickUpTrackTimePopover: React.FC<ClickUpTrackTimePopoverProps> = ({
  task,
  dir = 'ltr',
  isFocused,
  elapsedSeconds,
  readOnly = false,
  availableTags = [],
  onToggleFocus,
  onLogManualSession,
  onDeleteSession,
}) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  const displayName = useMemo(() => {
    const meta = user?.user_metadata as { full_name?: string; name?: string } | undefined;
    const raw =
      meta?.full_name ||
      meta?.name ||
      (user?.email ? user.email.split('@')[0] : '') ||
      (isRtl ? 'أنا' : 'Me');
    return raw.trim();
  }, [user, isRtl]);
  const initials = useMemo(() => getInitials(displayName), [displayName]);
  const isGenericSelf = displayName === 'أنا' || displayName === 'Me';

  // Manual time entry draft + smart duration suggestions
  const [timeDraft, setTimeDraft] = useState('');
  const [timeInputFocused, setTimeInputFocused] = useState(false);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const blurTimerRef = useRef<number | null>(null);
  React.useEffect(() => {
    return () => {
      if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
    };
  }, []);
  const [editingRange, setEditingRange] = useState(false);
  const [customStartTime, setCustomStartTime] = useState(() =>
    toTimeInputValue(new Date(Date.now() - 30 * 60000))
  );
  const [customEndTime, setCustomEndTime] = useState(() => toTimeInputValue(new Date()));
  const [noteDraft, setNoteDraft] = useState('');
  const [sessionTags, setSessionTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [billable, setBillable] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [saving, setSaving] = useState(false);

  const triggerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  useWorkPopoverDismiss(!isMobile && open, () => setOpen(false), [triggerRef, contentRef]);

  const sessions = useMemo(
    () =>
      [...(task.focusSessions ?? [])].sort((a, b) =>
        (b.startedAt || '').localeCompare(a.startedAt || '')
      ),
    [task.focusSessions]
  );

  const totalTrackedMins = useMemo(
    () => sessions.reduce((sum, s) => sum + (s.durationMinutes || 0), 0),
    [sessions]
  );
  const liveTotalMins = isFocused
    ? totalTrackedMins + Math.round(elapsedSeconds / 60)
    : totalTrackedMins;
  const hasAnySession = sessions.length > 0;

  const durationSuggestions = useMemo(
    () => buildDurationSuggestions(timeDraft, dir),
    [timeDraft, dir]
  );

  // Compute effective start/end & minutes for preview + saving
  const parsedMinutes = useMemo(() => {
    const fromInput = parseDurationInput(timeDraft);
    if (fromInput !== null) return fromInput;
    if (/^\d+$/.test(timeDraft.trim())) {
      const n = Number.parseInt(timeDraft.trim(), 10);
      if (n > 0) return n;
    }
    if (editingRange) {
      const [sh, sm] = customStartTime.split(':').map(Number);
      const [eh, em] = customEndTime.split(':').map(Number);
      if ([sh, sm, eh, em].every((n) => Number.isFinite(n))) {
        let diff = eh * 60 + em - (sh * 60 + sm);
        if (diff <= 0) diff += 24 * 60;
        return diff > 0 ? diff : null;
      }
    }
    return null;
  }, [timeDraft, editingRange, customStartTime, customEndTime]);

  const previewRange = useMemo(() => {
    const now = new Date();
    if (editingRange) {
      const [sh, sm] = customStartTime.split(':').map(Number);
      const [eh, em] = customEndTime.split(':').map(Number);
      const start = new Date(now);
      const end = new Date(now);
      if ([sh, sm, eh, em].every((n) => Number.isFinite(n))) {
        start.setHours(sh, sm, 0, 0);
        end.setHours(eh, em, 0, 0);
        if (end.getTime() <= start.getTime()) end.setDate(end.getDate() + 1);
      }
      return { start, end };
    }
    const mins = parsedMinutes ?? 0;
    const end = now;
    const start = new Date(now.getTime() - mins * 60000);
    return { start, end };
  }, [editingRange, customStartTime, customEndTime, parsedMinutes]);

  const handleAddTag = (raw: string) => {
    const cleaned = raw.replace(/,/g, '').trim();
    if (!cleaned) return;
    setSessionTags((prev) => (prev.includes(cleaned) ? prev : [...prev, cleaned]));
    setTagDraft('');
  };

  const handleSaveManual = async () => {
    if (readOnly || saving || !parsedMinutes || parsedMinutes <= 0) return;
    setSaving(true);
    try {
      const { start, end } = previewRange;
      const newSession: TaskFocusSession = {
        id: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        taskId: task.id,
        startedAt: start.toISOString(),
        endedAt: end.toISOString(),
        durationMinutes: parsedMinutes,
        note: noteDraft.trim() || undefined,
        tags: sessionTags.length > 0 ? sessionTags : undefined,
        billable: billable || undefined,
        userName: displayName,
        createdAt: new Date().toISOString(),
      };
      await onLogManualSession(newSession);
      setTimeDraft('');
      setNoteDraft('');
      setSessionTags([]);
      setTagDraft('');
      setBillable(false);
      setEditingRange(false);
      appFeedback.success(
        isRtl
          ? `تم تسجيل ${formatMinutesCompact(parsedMinutes)}`
          : `Logged ${formatMinutesCompact(parsedMinutes)}`
      );
    } catch {
      appFeedback.error(isRtl ? 'تعذر حفظ الوقت' : 'Failed to log time');
    } finally {
      setSaving(false);
    }
  };

  const triggerLabel = isFocused
    ? formatHmsTimer(elapsedSeconds)
    : liveTotalMins > 0
    ? formatMinutesCompact(liveTotalMins)
    : hasAnySession
    ? '<1m'
    : isRtl
    ? 'إضافة وقت'
    : 'Add time';

  const triggerEl = (
    <div
      ref={triggerRef}
      role="button"
      tabIndex={0}
      onClick={isMobile ? () => setOpen((v) => !v) : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setOpen((v) => !v);
        }
      }}
      className={cn(
        'h-[28px] px-2 rounded-md inline-flex items-center gap-2 cursor-pointer transition-colors select-none',
        isFocused
          ? 'bg-rose-50 dark:bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-200'
          : 'bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.07] dark:hover:bg-white/[0.1] data-[state=open]:bg-black/[0.08] dark:data-[state=open]:bg-white/[0.12] text-[var(--cu-text-primary)]'
      )}
      aria-label={isRtl ? 'تتبع الوقت' : 'Track time'}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void onToggleFocus(task.id);
        }}
        title={isFocused ? 'Stop & save live timer' : 'Start live timer'}
        aria-label={isFocused ? 'Stop timer' : 'Start timer'}
        className={cn(
          'w-[18px] h-[18px] rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95',
          isFocused
            ? 'bg-rose-500 text-white'
            : 'bg-[#4e5669] dark:bg-white/25 text-white hover:bg-[var(--cu-accent)]'
        )}
      >
        {isFocused ? (
          <span className="w-[6px] h-[6px] rounded-[1.5px] bg-white block" />
        ) : (
          <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
        )}
      </button>
      <span
        className={cn(
          'text-[12.5px] font-semibold tabular-nums',
          isFocused ? 'font-mono text-rose-600 dark:text-rose-300' : ''
        )}
      >
        {triggerLabel}
      </span>
    </div>
  );

  const popoverBody = (
    <div dir={dir} className="space-y-2.5 text-[var(--cu-text-primary)]">
      {/* Top Summary Header */}
      <div className="px-1 space-y-1">
        <div className="flex items-center justify-between gap-2 text-[12.5px]">
          <span className="font-bold text-[var(--cu-text-primary)]">
            {isRtl ? 'الوقت على كل المهام' : 'Time on all tasks'}
          </span>
          <span className="font-bold font-mono tabular-nums text-[var(--cu-text-primary)]">
            {liveTotalMins > 0 ? formatMinutesCompact(liveTotalMins) : hasAnySession ? '<1m' : '0m'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--cu-text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <ListTree className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isRtl ? 'بدون المهام الفرعية' : 'Without Subtasks'}</span>
          </span>
          <span className="font-mono tabular-nums">
            {liveTotalMins > 0 ? formatMinutesCompact(liveTotalMins) : hasAnySession ? '<1m' : '0m'}
          </span>
        </div>
      </div>

      {/* Main Bordered Entry Card (ClickUp anatomy) */}
      {!readOnly && (
        <div className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden">
          {/* User Header */}
          <div className="px-3.5 py-2.5 border-b border-[var(--cu-border)] flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#1d2129] dark:bg-white/20 text-white text-[9.5px] font-bold inline-flex items-center justify-center shrink-0">
              {isGenericSelf ? <UserRound className="w-3.5 h-3.5" strokeWidth={2} /> : initials}
            </span>
            <span dir="auto" className="text-[12.5px] font-semibold text-[var(--cu-text-primary)] truncate">
              {displayName}
            </span>
          </div>

          {/* Large Time Entry Input + Smart Duration Suggestions + Live Play/Stop Button */}
          <div className="relative px-3.5 py-3 border-b border-[var(--cu-border)] space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                dir={timeDraft ? 'auto' : dir}
                value={timeDraft}
                onFocus={() => {
                  if (blurTimerRef.current !== null) {
                    window.clearTimeout(blurTimerRef.current);
                    blurTimerRef.current = null;
                  }
                  setTimeInputFocused(true);
                }}
                onBlur={() => {
                  if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
                  blurTimerRef.current = window.setTimeout(() => {
                    setTimeInputFocused(false);
                    blurTimerRef.current = null;
                  }, 120);
                }}
                onChange={(e) => {
                  setTimeDraft(e.target.value);
                  setSuggestionIndex(0);
                }}
                onKeyDown={(e) => {
                  if (durationSuggestions.length > 0 && timeInputFocused) {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setSuggestionIndex((prev) => (prev + 1) % durationSuggestions.length);
                      return;
                    }
                    if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setSuggestionIndex(
                        (prev) => (prev - 1 + durationSuggestions.length) % durationSuggestions.length
                      );
                      return;
                    }
                  }
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    const picked = timeInputFocused ? durationSuggestions[suggestionIndex] : undefined;
                    if (picked && parseDurationInput(timeDraft) === null && timeDraft.trim()) {
                      setTimeDraft(picked.label);
                      setTimeInputFocused(false);
                    } else if (parsedMinutes) {
                      void handleSaveManual();
                    }
                  }
                }}
                placeholder={
                  isRtl
                    ? 'أدخل المدة (مثال: 9، 30، 1.5h) أو ابدأ المؤقت'
                    : 'Enter time (ex: 9, 30, 1.5h) or start timer'
                }
                className="flex-1 min-w-0 bg-transparent text-[13.5px] font-medium text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
              />
              {isFocused && (
                <span className="text-[11.5px] font-mono font-bold text-rose-600 dark:text-rose-300 tabular-nums shrink-0">
                  {formatHmsTimer(elapsedSeconds)}
                </span>
              )}
              <button
                type="button"
                onClick={() => void onToggleFocus(task.id)}
                title={isFocused ? (isRtl ? 'إيقاف وحفظ المؤقت' : 'Stop & save timer') : (isRtl ? 'بدء المؤقت المباشر' : 'Start live timer')}
                aria-label={isFocused ? (isRtl ? 'إيقاف المؤقت' : 'Stop timer') : (isRtl ? 'بدء المؤقت' : 'Start timer')}
                className={cn(
                  'w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors',
                  isFocused
                    ? 'bg-rose-500 hover:bg-rose-600 text-white'
                    : 'bg-black/[0.18] dark:bg-white/20 hover:bg-[var(--cu-accent)] text-white'
                )}
              >
                {isFocused ? (
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-white block" />
                ) : (
                  <Play className="w-3 h-3 fill-current ms-0.5" />
                )}
              </button>
            </div>

            {(timeInputFocused || timeDraft.trim().length > 0) && durationSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                {durationSuggestions.slice(0, 6).map((sug, idx) => {
                  const active = idx === suggestionIndex && timeDraft.trim().length > 0;
                  return (
                    <button
                      key={sug.minutes}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setTimeDraft(formatDurationLabel(sug.minutes));
                        setTimeInputFocused(false);
                      }}
                      className={cn(
                        'min-h-11 md:min-h-6 px-2.5 md:px-2 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors tabular-nums',
                        active
                          ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                          : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)] hover:border-[var(--cu-accent)] hover:text-[var(--cu-accent)]'
                      )}
                      title={sug.sublabel}
                    >
                      <span dir="ltr" className="font-mono">{sug.label}</span>
                      {timeDraft.trim().length > 0 && (
                        <span className="text-[10px] opacity-75">{sug.sublabel}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Date/Time Range, Notes, Tags */}
          <div className="px-3.5 py-2 space-y-2">
            {/* Date & Time Range Row */}
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setEditingRange((v) => !v)}
                className="w-full min-h-[26px] rounded-md px-1.5 -mx-1.5 flex items-center gap-2.5 text-[12px] text-[var(--cu-text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] hover:text-[var(--cu-text-primary)] cursor-pointer text-start transition-colors"
              >
                <Clock className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
                <span className="tabular-nums">
                  {formatDayShort(previewRange.start)}{' '}
                  <span className="mx-1.5 font-medium text-[var(--cu-text-primary)]">
                    {formatClock12(previewRange.start)}
                  </span>
                  <span className="text-[var(--cu-text-muted)]">–</span>
                  <span className="mx-1.5 font-medium text-[var(--cu-text-primary)]">
                    {formatClock12(previewRange.end)}
                  </span>
                </span>
              </button>
              {editingRange && (
                <div className="ps-6 flex items-center gap-2 flex-wrap">
                  <CalendarTimePickerControl
                    dir={dir}
                    value={customStartTime}
                    onChange={setCustomStartTime}
                    timeFormat="12h"
                    className="h-7 px-2 rounded-md text-[11.5px]"
                  />
                  <span className="text-[var(--cu-text-muted)] text-xs">–</span>
                  <CalendarTimePickerControl
                    dir={dir}
                    value={customEndTime}
                    onChange={setCustomEndTime}
                    timeFormat="12h"
                    className="h-7 px-2 rounded-md text-[11.5px]"
                  />
                </div>
              )}
            </div>

            {/* Notes Row */}
            <div className="min-h-[26px] flex items-center gap-2.5">
              <AlignLeft className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
              <input
                type="text"
                dir={noteDraft ? 'auto' : dir}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder={isRtl ? 'ملاحظات' : 'Notes'}
                className="flex-1 min-w-0 bg-transparent text-[12.5px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
              />
            </div>

            {/* Tags Row */}
            <div className="min-h-[26px] flex items-center gap-2.5 flex-wrap">
              <Tag className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
              <div className="flex-1 min-w-0 flex items-center gap-1 flex-wrap">
                {sessionTags.map((t) => (
                  <span
                    key={t}
                    className="h-5 px-1.5 rounded bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10.5px] font-semibold inline-flex items-center gap-1"
                  >
                    <span dir="auto">#{t}</span>
                    <button
                      type="button"
                      onClick={() => setSessionTags((prev) => prev.filter((x) => x !== t))}
                      className="cursor-pointer hover:opacity-70"
                      aria-label={`Remove ${t}`}
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  dir={tagDraft ? 'auto' : dir}
                  list={availableTags.length > 0 ? `cu-tt-tags-${task.id}` : undefined}
                  value={tagDraft}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.includes(',')) handleAddTag(v);
                    else setTagDraft(v);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && tagDraft.trim()) {
                      e.preventDefault();
                      handleAddTag(tagDraft);
                    }
                  }}
                  placeholder={sessionTags.length === 0 ? (isRtl ? 'إضافة وسوم' : 'Add tags') : '+'}
                  className="flex-1 min-w-[68px] bg-transparent text-[12.5px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
                />
                {availableTags.length > 0 && (
                  <datalist id={`cu-tt-tags-${task.id}`}>
                    {availableTags.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                )}
              </div>
            </div>
          </div>

          {/* Card Footer: Billable Toggle + Save Button */}
          <div className="px-3.5 py-2.5 border-t border-[var(--cu-border)] flex items-center justify-between gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={billable}
              onClick={() => setBillable((v) => !v)}
              title={billable ? (isRtl ? 'قابل للفوترة' : 'Billable') : isRtl ? 'غير قابل للفوترة' : 'Non-billable'}
              className={cn(
                'relative w-9 h-5 rounded-full transition-colors cursor-pointer flex items-center px-0.5',
                billable
                  ? 'bg-emerald-500 justify-end'
                  : 'bg-black/[0.14] dark:bg-white/20 justify-start'
              )}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-xs inline-flex items-center justify-center">
                <DollarSign
                  className={cn(
                    'w-2.5 h-2.5',
                    billable ? 'text-emerald-600' : 'text-slate-400'
                  )}
                  strokeWidth={2.5}
                />
              </span>
            </button>

            <button
              type="button"
              disabled={!parsedMinutes || saving}
              onClick={() => void handleSaveManual()}
              className="h-7 px-3.5 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] disabled:opacity-45 text-white text-[12px] font-bold cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              {saving ? (isRtl ? 'حفظ...' : 'Saving...') : isRtl ? 'حفظ' : 'Save'}
            </button>
          </div>
        </div>
      )}

      {/* Logged Sessions History (Collapsible) */}
      {sessions.length > 0 && (
        <div className="pt-1 space-y-1.5">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className="w-full px-1 py-0.5 flex items-center justify-between gap-2 cursor-pointer"
          >
            <span className="flex items-center gap-2 min-w-0">
              {historyOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" />
              ) : (
                <ChevronRight
                  className={cn(
                    'w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0',
                    isRtl && 'rotate-180'
                  )}
                />
              )}
              <span className="w-6 h-6 rounded-full bg-[#1d2129] dark:bg-white/20 text-white text-[9.5px] font-bold inline-flex items-center justify-center shrink-0">
                {isGenericSelf ? <UserRound className="w-3.5 h-3.5" strokeWidth={2} /> : initials}
              </span>
              <span dir="auto" className="text-[12.5px] font-semibold text-[var(--cu-text-primary)] truncate">
                {displayName}
              </span>
            </span>
            <span className="text-[12px] font-bold font-mono tabular-nums text-[var(--cu-text-secondary)] shrink-0">
              {totalTrackedMins > 0 ? formatMinutesCompact(totalTrackedMins) : '<1m'}
            </span>
          </button>

          {historyOpen && (
            <div className="max-h-[176px] overflow-y-auto space-y-1.5 pe-0.5">
              {sessions.map((sess) => (
                <div
                  key={sess.id}
                  className="px-3 py-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:border-[var(--cu-border-strong)] flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[11.5px] text-[var(--cu-text-secondary)]">
                      <span className="truncate tabular-nums">{formatSessionRowLabel(sess)}</span>
                      <Clock className="w-3 h-3 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
                      {sess.billable && (
                        <DollarSign className="w-3 h-3 text-emerald-500 shrink-0" strokeWidth={2.2} />
                      )}
                    </div>
                    {(sess.note || (sess.tags && sess.tags.length > 0)) && (
                      <div className="flex items-center gap-1.5 flex-wrap text-[10.5px] text-[var(--cu-text-muted)]">
                        {sess.note && (
                          <span dir="auto" className="truncate max-w-[200px]">
                            {sess.note}
                          </span>
                        )}
                        {sess.tags?.map((t) => (
                          <span
                            key={t}
                            dir="auto"
                            className="px-1 rounded bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-semibold"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11.5px] font-bold font-mono tabular-nums text-[var(--cu-text-primary)]">
                      {sess.durationMinutes > 0 ? formatMinutesCompact(sess.durationMinutes) : '<1m'}
                    </span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => void onDeleteSession(sess.id)}
                        className="w-6 h-6 rounded-md flex items-center justify-center text-rose-500 hover:bg-rose-500/10 cursor-pointer transition-colors"
                        aria-label={isRtl ? 'حذف الجلسة' : 'Delete time entry'}
                        title={isRtl ? 'حذف الجلسة' : 'Delete'}
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (isMobile) {
    return (
      <>
        {triggerEl}
        <ResponsiveOverlay
          open={open}
          onOpenChange={setOpen}
          dir={dir}
          kind="details"
          title={isRtl ? 'تتبع الوقت' : 'Track time'}
          bodyClassName="py-3"
        >
          {popoverBody}
        </ResponsiveOverlay>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{triggerEl}</PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        data-work-popover="true"
        dir={dir}
        align="start"
        sideOffset={6}
        collisionPadding={16}
        className="w-[380px] max-w-[calc(100vw-24px)] max-h-[min(540px,calc(100dvh-32px))] overflow-y-auto p-3 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-xl z-[var(--z-popover)]"
      >
        {popoverBody}
      </PopoverContent>
    </Popover>
  );
};
