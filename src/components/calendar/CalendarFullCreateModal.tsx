import React, { useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Tabs from '@radix-ui/react-tabs';
import { Clock, Flag, ListChecks, Plus, Tag, Trash2, X } from 'lucide-react';
import {
  buildAllDayDatePatch,
  buildTimedSlotPatch,
  toLocalDateStr,
} from '../../shared/calendar/calendarMath';
import type { LifeProject } from '../../types/lifeOs';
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

interface CalendarFullCreateModalProps {
  open: boolean;
  initialItemType?: CalendarItemType;
  initialDate?: string;
  mode: 'space' | 'global';
  defaultSpaceId: LifeSpaceId;
  defaultProjectId?: string;
  defaultWorkstreamId?: string;
  projects: LifeProject[];
  onClose: () => void;
  onCreate: (input: CreateCalendarTaskInput) => void;
}

const MODAL_TABS: CalendarItemType[] = ['task', 'event', 'focus_time', 'time_off'];

function timeToMinutes(val: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(val.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export const CalendarFullCreateModal: React.FC<CalendarFullCreateModalProps> = ({
  open,
  initialItemType = 'task',
  initialDate,
  mode,
  defaultSpaceId,
  defaultProjectId,
  defaultWorkstreamId,
  projects,
  onClose,
  onCreate,
}) => {
  const today = useMemo(() => toLocalDateStr(new Date()), []);
  const [itemType, setItemType] = useState<CalendarItemType>(initialItemType);
  const [spaceId, setSpaceId] = useState<LifeSpaceId>(defaultSpaceId);
  const [projectId, setProjectId] = useState<string>(defaultProjectId ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('TODO');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [startDate, setStartDate] = useState(initialDate ?? today);
  const [dueDate, setDueDate] = useState(initialDate ?? today);
  const [isAllDay, setIsAllDay] = useState(true);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [estimateMinutes, setEstimateMinutes] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [subtaskDraft, setSubtaskDraft] = useState('');
  const [subtasks, setSubtasks] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setItemType(initialItemType);
    setSpaceId(defaultSpaceId);
    setProjectId(defaultProjectId ?? '');
    setTitle('');
    setDescription('');
    setStatus('TODO');
    setPriority('medium');
    const base = initialDate ?? today;
    setStartDate(base);
    setDueDate(base);
    setIsAllDay(initialItemType === 'task' || initialItemType === 'time_off');
    setStartTime('09:00');
    setEndTime('10:00');
    setEstimateMinutes('');
    setTagDraft('');
    setTags([]);
    setSubtaskDraft('');
    setSubtasks([]);
  }, [open, initialItemType, initialDate, defaultSpaceId, defaultProjectId, today]);

  const filteredProjects = useMemo(
    () =>
      projects.filter((p) => {
        const pSpace = p.spaceId ?? 'home';
        return pSpace === spaceId && p.status !== 'completed';
      }),
    [projects, spaceId]
  );

  const computedDuration = useMemo(() => {
    if (isAllDay) return null;
    const s = timeToMinutes(startTime);
    const e = timeToMinutes(endTime);
    if (s === null || e === null || e <= s) return null;
    return e - s;
  }, [isAllDay, startTime, endTime]);

  const handleAddTag = () => {
    const cleaned = tagDraft.trim().replace(/^#/, '');
    if (cleaned && !tags.includes(cleaned)) setTags((prev) => [...prev, cleaned]);
    setTagDraft('');
  };

  const handleAddSubtask = () => {
    const cleaned = subtaskDraft.trim();
    if (cleaned) setSubtasks((prev) => [...prev, cleaned]);
    setSubtaskDraft('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;

    const safeEnd = dueDate >= startDate ? dueDate : startDate;
    const parsedEst = Number(estimateMinutes);
    const est = Number.isFinite(parsedEst) && parsedEst > 0 ? Math.round(parsedEst) : undefined;
    const selectedProj = projects.find((p) => p.id === projectId);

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
      const sMin = timeToMinutes(startTime) ?? 9 * 60;
      const eMin = Math.max(sMin + 15, timeToMinutes(endTime) ?? sMin + 60);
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
      projectId: projectId || undefined,
      workstreamId: selectedProj?.workstreamId ?? defaultWorkstreamId,
      tags,
      subtasks: subtasks.map((s) => ({ title: s })),
      ...dateFields,
    });
    onClose();
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[200] bg-black/50 backdrop-blur-[2px]" />
        <Dialog.Content
          dir="rtl"
          className="fixed left-1/2 top-1/2 z-[205] w-[min(560px,calc(100vw-24px))] max-h-[90vh] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] font-['Tajawal'] focus:outline-none"
        >
          <form onSubmit={handleSubmit}>
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--cu-border)]">
              <Dialog.Title className="text-sm font-extrabold">
                إضافة عنصر جديد إلى التقويم
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="إغلاق"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </Dialog.Close>
            </div>

            <div className="p-4 space-y-3.5">
              {/* Item Type Tabs */}
              <Tabs.Root value={itemType} onValueChange={(v) => setItemType(v as CalendarItemType)}>
                <Tabs.List className="grid grid-cols-4 gap-1 p-1 rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)]">
                  {MODAL_TABS.map((tabKey) => {
                    const meta = CAL_ITEM_TYPE_LIST.find((t) => t.key === tabKey)!;
                    const Icon = meta.icon;
                    const active = itemType === tabKey;
                    return (
                      <Tabs.Trigger
                        key={tabKey}
                        value={tabKey}
                        className={`h-8 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[var(--cu-accent)] text-white shadow-sm'
                            : 'text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{meta.labelAr}</span>
                      </Tabs.Trigger>
                    );
                  })}
                </Tabs.List>
              </Tabs.Root>

              {/* Space & Project */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {mode === 'global' && (
                  <label className="space-y-1">
                    <span className="text-[11px] font-bold text-[var(--cu-text-secondary)]">المساحة</span>
                    <select
                      value={spaceId}
                      onChange={(e) => {
                        setSpaceId(e.target.value as LifeSpaceId);
                        setProjectId('');
                      }}
                      className="w-full h-8 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs font-bold text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)]"
                    >
                      {SPACE_ORDER.map((id) => (
                        <option key={id} value={id}>
                          {SPACE_META[id].emoji} {SPACE_META[id].labelAr}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className={`space-y-1 ${mode === 'global' ? '' : 'sm:col-span-2'}`}>
                  <span className="text-[11px] font-bold text-[var(--cu-text-secondary)]">المشروع (اختياري)</span>
                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs font-bold text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)]"
                  >
                    <option value="">بدون مشروع</option>
                    {filteredProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Title */}
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[var(--cu-text-secondary)]">العنوان</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="اكتب عنوان المهمة أو الحدث..."
                  autoFocus
                  className="w-full h-10 px-3 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-sm font-bold text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
                />
              </label>

              {/* Description */}
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[var(--cu-text-secondary)]">الوصف</span>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  placeholder="تفاصيل إضافية أو روابط..."
                  className="w-full p-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] resize-none"
                />
              </label>

              {/* Status, Priority, Estimate */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[var(--cu-text-secondary)]">الحالة</span>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    className="w-full h-8 px-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs font-bold text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)]"
                  >
                    {CAL_STATUS_LIST.map((st) => (
                      <option key={st.key} value={st.key}>
                        {st.labelAr}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-[var(--cu-text-secondary)]">الأولوية</span>
                  <div className="grid grid-cols-3 gap-1 h-8 p-0.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)]">
                    {CAL_PRIORITY_LIST.map((pr) => (
                      <button
                        key={pr.key}
                        type="button"
                        onClick={() => setPriority(pr.key)}
                        className={`rounded-md text-[10px] font-bold flex items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                          priority === pr.key ? '' : 'opacity-50 hover:opacity-85'
                        }`}
                        style={priority === pr.key ? { backgroundColor: pr.softBg } : undefined}
                      >
                        <Flag className="w-3 h-3" style={{ color: pr.color }} />
                        <span className="hidden xs:inline">{pr.labelAr}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-[var(--cu-text-secondary)]">التقدير (دقيقة)</span>
                  <input
                    type="number"
                    min={5}
                    step={5}
                    value={estimateMinutes}
                    onChange={(e) => setEstimateMinutes(e.target.value)}
                    placeholder="مثلاً 60"
                    className="w-full h-8 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)]"
                  />
                </label>
              </div>

              {/* Dates & Time */}
              <div className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--cu-text-secondary)] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    الجدولة الزمنية
                  </span>
                  <label className="flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isAllDay}
                      onChange={(e) => setIsAllDay(e.target.checked)}
                      className="accent-[var(--cu-accent)] w-3.5 h-3.5"
                    />
                    طوال اليوم
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] text-[var(--cu-text-muted)] font-bold">تاريخ البداية</span>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (dueDate < e.target.value) setDueDate(e.target.value);
                      }}
                      className="w-full h-8 px-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs font-mono text-[var(--cu-text-primary)]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-[var(--cu-text-muted)] font-bold">تاريخ النهاية</span>
                    <input
                      type="date"
                      value={dueDate}
                      min={startDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full h-8 px-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs font-mono text-[var(--cu-text-primary)]"
                    />
                  </label>
                </div>

                {!isAllDay && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="flex-1 h-8 px-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs font-mono text-[var(--cu-text-primary)]"
                    />
                    <span className="text-xs text-[var(--cu-text-muted)]">إلى</span>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="flex-1 h-8 px-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs font-mono text-[var(--cu-text-primary)]"
                    />
                    {computedDuration !== null && (
                      <span className="px-2 py-1 rounded-md bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[11px] font-bold">
                        {formatEstimateCompact(computedDuration)}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Tags */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-[var(--cu-text-secondary)] flex items-center gap-1">
                  <Tag className="w-3 h-3" />
                  الوسوم (Tags)
                </span>
                <div className="flex items-center gap-1.5">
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
                    placeholder="أضف وسماً واضغط Enter"
                    className="flex-1 h-8 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)]"
                  />
                  <button
                    type="button"
                    onClick={handleAddTag}
                    className="h-8 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-xs font-bold hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                  >
                    إضافة
                  </button>
                </div>
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[11px] font-bold"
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

              {/* Quick Subtasks Builder */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-[var(--cu-text-secondary)] flex items-center gap-1">
                  <ListChecks className="w-3.5 h-3.5" />
                  مهام فرعية سريعة
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={subtaskDraft}
                    onChange={(e) => setSubtaskDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSubtask();
                      }
                    }}
                    placeholder="اكتب مهمة فرعية..."
                    className="flex-1 h-8 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] focus:outline-none focus:border-[var(--cu-accent)]"
                  />
                  <button
                    type="button"
                    onClick={handleAddSubtask}
                    className="h-8 w-8 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                {subtasks.length > 0 && (
                  <ul className="space-y-1 pt-0.5">
                    {subtasks.map((st, idx) => (
                      <li
                        key={`${st}-${idx}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-[var(--cu-bg-surface)] border border-[var(--cu-border)] text-xs"
                      >
                        <span className="truncate">{st}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setSubtasks((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-[var(--cu-text-muted)] hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[var(--cu-border)] bg-[var(--cu-bg-surface)] rounded-b-2xl">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3.5 rounded-lg border border-[var(--cu-border)] text-xs font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={!title.trim()}
                className="h-8 px-4 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] disabled:opacity-45 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                إنشاء
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
