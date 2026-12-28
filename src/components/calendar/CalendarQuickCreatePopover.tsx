import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as Tabs from '@radix-ui/react-tabs';
import { Clock, Flag, Plus, Tag, X } from 'lucide-react';
import {
  buildAllDayDatePatch,
  buildTimedSlotPatch,
  toLocalDateStr,
} from '../../shared/calendar/calendarMath';
import type { LifeSpaceId } from '../../types/spaces';
import type {
  CalendarItemType,
  TaskPriority,
  TaskStatus,
} from '../../types/tasks';
import {
  CAL_ITEM_TYPE_LIST,
  CAL_PRIORITY_LIST,
  CAL_STATUS_LIST,
  SPACE_META,
  SPACE_ORDER,
  formatEstimateCompact,
  type CreateCalendarTaskInput,
} from './calendarAdapter';

export interface QuickCreateAnchor {
  x: number;
  y: number;
  startDate: string;
  dueDate?: string;
  isAllDay: boolean;
  startMinutes?: number;
  endMinutes?: number;
  itemType?: CalendarItemType;
}

interface CalendarQuickCreatePopoverProps {
  anchor: QuickCreateAnchor | null;
  mode: 'space' | 'global';
  defaultSpaceId: LifeSpaceId;
  defaultProjectId?: string;
  defaultWorkstreamId?: string;
  onClose: () => void;
  onCreate: (input: CreateCalendarTaskInput) => void;
}

function minutesToTimeInput(minutes: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(minutes)));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function timeInputToMinutes(val: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(val.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export const CalendarQuickCreatePopover: React.FC<CalendarQuickCreatePopoverProps> = ({
  anchor,
  mode,
  defaultSpaceId,
  defaultProjectId,
  defaultWorkstreamId,
  onClose,
  onCreate,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });

  const [itemType, setItemType] = useState<CalendarItemType>('task');
  const [spaceId, setSpaceId] = useState<LifeSpaceId>(defaultSpaceId);
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(toLocalDateStr(new Date()));
  const [dueDate, setDueDate] = useState(toLocalDateStr(new Date()));
  const [isAllDay, setIsAllDay] = useState(true);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [status, setStatus] = useState<TaskStatus>('TODO');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [tagDraft, setTagDraft] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [estimateMinutes, setEstimateMinutes] = useState<string>('');
  const [description, setDescription] = useState('');
  const [showDesc, setShowDesc] = useState(false);

  useEffect(() => {
    if (!anchor) return;
    setItemType(anchor.itemType ?? 'task');
    setSpaceId(defaultSpaceId);
    setTitle('');
    setStartDate(anchor.startDate);
    setDueDate(anchor.dueDate ?? anchor.startDate);
    setIsAllDay(anchor.isAllDay);
    if (!anchor.isAllDay && typeof anchor.startMinutes === 'number') {
      const s = anchor.startMinutes;
      const e = Math.max(s + 15, anchor.endMinutes ?? s + 60);
      setStartTime(minutesToTimeInput(s));
      setEndTime(minutesToTimeInput(Math.min(1439, e)));
      setEstimateMinutes(String(e - s));
    } else {
      setStartTime('09:00');
      setEndTime('10:00');
      setEstimateMinutes('');
    }
    setStatus('TODO');
    setPriority('medium');
    setTagDraft('');
    setTags([]);
    setDescription('');
    setShowDesc(false);
  }, [anchor, defaultSpaceId]);

  useLayoutEffect(() => {
    if (!anchor) return;
    const el = containerRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = el?.offsetWidth ?? 370;
    const height = el?.offsetHeight ?? 420;
    const pad = 12;

    let left = anchor.x;
    let top = anchor.y;
    if (left + width + pad > vw) left = Math.max(pad, vw - width - pad);
    if (top + height + pad > vh) top = Math.max(pad, vh - height - pad);
    if (left < pad) left = pad;
    if (top < pad) top = pad;
    setPos({ left, top });
  }, [anchor, showDesc, isAllDay, tags.length]);

  useEffect(() => {
    if (!anchor) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handleClickOutside, true);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handleClickOutside, true);
    };
  }, [anchor, onClose]);

  const computedDuration = useMemo(() => {
    if (isAllDay) return null;
    const s = timeInputToMinutes(startTime);
    const e = timeInputToMinutes(endTime);
    if (s === null || e === null || e <= s) return null;
    return e - s;
  }, [isAllDay, startTime, endTime]);

  if (!anchor) return null;

  const handleAddTag = () => {
    const cleaned = tagDraft.trim().replace(/^#/, '');
    if (cleaned && !tags.includes(cleaned)) {
      setTags((prev) => [...prev, cleaned]);
    }
    setTagDraft('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;

    const safeEnd = dueDate >= startDate ? dueDate : startDate;
    const parsedEst = Number(estimateMinutes);
    const est = Number.isFinite(parsedEst) && parsedEst > 0 ? Math.round(parsedEst) : undefined;

    let dateFields: Partial<CreateCalendarTaskInput>;
    if (isAllDay) {
      const p = buildAllDayDatePatch(startDate, safeEnd);
      dateFields = {
        isAllDay: true,
        startDate: p.startDate,
        dueDate: p.dueDate,
        estimatedMinutes: est,
      };
    } else {
      const sMin = timeInputToMinutes(startTime) ?? 9 * 60;
      const eMin = Math.max(sMin + 15, timeInputToMinutes(endTime) ?? sMin + 60);
      const p = buildTimedSlotPatch(startDate, sMin, eMin);
      dateFields = {
        isAllDay: false,
        startDate: p.startDate,
        dueDate: p.dueDate,
        startAt: p.startAt,
        endAt: p.endAt,
        scheduledTime: p.scheduledTime,
        estimatedMinutes: est ?? p.estimatedMinutes,
      };
    }

    onCreate({
      title: trimmed,
      spaceId,
      itemType,
      status,
      priority,
      description: description.trim() || undefined,
      tags,
      projectId: defaultProjectId,
      workstreamId: defaultWorkstreamId,
      ...dateFields,
    });
    onClose();
  };

  return createPortal(
    <div
      ref={containerRef}
      dir="rtl"
      style={{ left: pos.left, top: pos.top }}
      className="fixed z-[210] w-[min(376px,calc(100vw-24px))] max-h-[88vh] overflow-y-auto rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] font-['Tajawal']"
    >
      <form onSubmit={handleSubmit}>
        {/* Header with Item Type Tabs */}
        <Tabs.Root value={itemType} onValueChange={(v) => setItemType(v as CalendarItemType)}>
          <div className="flex items-center justify-between gap-1 px-2.5 pt-2 pb-1.5 border-b border-[var(--cu-border)]">
            <Tabs.List className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
              {CAL_ITEM_TYPE_LIST.map((it) => {
                const Icon = it.icon;
                const active = itemType === it.key;
                return (
                  <Tabs.Trigger
                    key={it.key}
                    value={it.key}
                    className={`h-6 px-2 rounded-md text-[10px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                        : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)]'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{it.labelAr}</span>
                  </Tabs.Trigger>
                );
              })}
            </Tabs.List>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </Tabs.Root>

        <div className="p-3 space-y-2.5">
          {/* Title */}
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              itemType === 'event'
                ? 'عنوان الحدث أو الاجتماع...'
                : itemType === 'focus_time'
                ? 'جلسة تركيز على...'
                : itemType === 'ooo'
                ? 'خارج المكتب...'
                : itemType === 'time_off'
                ? 'إجازة / راحة...'
                : 'اسم المهمة الجديدة...'
            }
            autoFocus
            className="w-full h-9 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-sm font-bold text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
          />

          {/* Space Selector in Global Mode */}
          {mode === 'global' && (
            <div className="flex items-center gap-1 flex-wrap">
              {SPACE_ORDER.map((spId) => {
                const meta = SPACE_META[spId];
                const active = spaceId === spId;
                return (
                  <button
                    key={spId}
                    type="button"
                    onClick={() => setSpaceId(spId)}
                    className={`h-6 px-2 rounded-md border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                      active
                        ? 'text-[var(--cu-text-primary)]'
                        : 'border-[var(--cu-border)] text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
                    }`}
                    style={
                      active
                        ? { backgroundColor: meta.softBg, borderColor: meta.color }
                        : undefined
                    }
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
                    {meta.labelAr}
                  </button>
                );
              })}
            </div>
          )}

          {/* Dates & All-day Toggle */}
          <div className="space-y-1.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] p-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--cu-text-secondary)]">
                <Clock className="w-3.5 h-3.5" />
                <span>التاريخ والوقت</span>
              </div>
              <label className="flex items-center gap-1.5 text-[10px] font-bold text-[var(--cu-text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAllDay}
                  onChange={(e) => setIsAllDay(e.target.checked)}
                  className="accent-[var(--cu-accent)] w-3.5 h-3.5 cursor-pointer"
                />
                <span>طوال اليوم</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (dueDate < val) setDueDate(val);
                }}
                className="h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] font-mono text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)]"
              />
              <input
                type="date"
                value={dueDate}
                min={startDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] font-mono text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)]"
              />
            </div>

            {!isAllDay && (
              <div className="flex items-center gap-1.5 pt-1">
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="flex-1 h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] font-mono text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)]"
                />
                <span className="text-[11px] text-[var(--cu-text-muted)]">–</span>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="flex-1 h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] font-mono text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)]"
                />
                {computedDuration !== null && (
                  <span className="px-1.5 py-0.5 rounded bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-bold shrink-0">
                    {formatEstimateCompact(computedDuration)}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Status & Priority & Estimate */}
          <div className="grid grid-cols-3 gap-1.5">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="h-7 px-1.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] font-bold text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)] cursor-pointer"
            >
              {CAL_STATUS_LIST.map((st) => (
                <option key={st.key} value={st.key}>
                  {st.labelAr}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-0.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] p-0.5">
              {CAL_PRIORITY_LIST.map((pr) => (
                <button
                  key={pr.key}
                  type="button"
                  title={`أولوية ${pr.labelAr}`}
                  onClick={() => setPriority(pr.key)}
                  className={`flex-1 h-full rounded flex items-center justify-center cursor-pointer transition-colors ${
                    priority === pr.key ? '' : 'opacity-45 hover:opacity-80'
                  }`}
                  style={priority === pr.key ? { backgroundColor: pr.softBg } : undefined}
                >
                  <Flag className="w-3.5 h-3.5" style={{ color: pr.color }} />
                </button>
              ))}
            </div>

            <input
              type="number"
              min={5}
              step={5}
              value={estimateMinutes}
              onChange={(e) => setEstimateMinutes(e.target.value)}
              placeholder="دقائق..."
              className="h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
            />
          </div>

          {/* Tags */}
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <div className="relative flex-1">
                <Tag className="w-3 h-3 text-[var(--cu-text-muted)] absolute start-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder="أضف وسماً واضغط Enter..."
                  className="w-full h-7 ps-6 pe-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
                />
              </div>
              <button
                type="button"
                onClick={handleAddTag}
                className="h-7 w-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center justify-center cursor-pointer"
                aria-label="إضافة وسم"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-bold"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                      className="cursor-pointer hover:text-rose-500"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Optional Description */}
          {showDesc ? (
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="وصف أو ملاحظات..."
              className="w-full p-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] resize-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setShowDesc(true)}
              className="text-[10px] font-bold text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] cursor-pointer"
            >
              + إضافة وصف
            </button>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-3 py-2 border-t border-[var(--cu-border)] bg-[var(--cu-bg-surface)] rounded-b-xl">
          <button
            type="button"
            onClick={onClose}
            className="h-7 px-3 rounded-md border border-[var(--cu-border)] text-[11px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={!title.trim()}
            className="h-7 px-3.5 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] disabled:opacity-45 text-white text-[11px] font-bold cursor-pointer transition-colors"
          >
            حفظ
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
};
