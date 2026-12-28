import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import * as Tabs from '@radix-ui/react-tabs';
import { Clock, Plus, Tag, X } from 'lucide-react';
import {
  buildAllDayDatePatch,
  buildTimedSlotPatch,
  toLocalDateStr,
} from '../../shared/calendar/calendarMath';
import type { GoalPlan, LifeProject, PlanMilestone, Workstream } from '../../types/lifeOs';
import type { LifeSpaceId } from '../../types/spaces';
import type {
  CalendarItemType,
  TaskPriority,
  TaskStatus,
} from '../../types/tasks';
import {
  CAL_ITEM_TYPE_LIST,
  SPACE_META,
  SPACE_ORDER,
  formatEstimateCompact,
  type CreateCalendarTaskInput,
} from './calendarAdapter';
import {
  CalendarDatePickerControl,
  CalendarPriorityDropdown,
  CalendarSelectDropdown,
  CalendarStatusDropdown,
  CalendarTimePickerControl,
  SmartTimeEstimateInput,
} from './CalendarFormControls';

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
  defaultHomeKind?: 'general' | 'maintenance' | 'routine';
  defaultProjectId?: string;
  defaultWorkstreamId?: string;
  projects: LifeProject[];
  workstreams: Workstream[];
  plans: GoalPlan[];
  milestones: PlanMilestone[];
  onClose: () => void;
  onCreate: (input: CreateCalendarTaskInput) => void;
}

const HOME_KIND_OPTIONS: Array<{ key: 'general' | 'maintenance' | 'routine'; label: string }> = [
  { key: 'general', label: 'عامة' },
  { key: 'maintenance', label: 'صيانة' },
  { key: 'routine', label: 'روتين' },
];

const RECURRENCE_OPTIONS: Array<{ value: 'daily' | 'weekdays' | 'weekly'; label: string }> = [
  { value: 'daily', label: 'يومياً' },
  { value: 'weekdays', label: 'أيام العمل' },
  { value: 'weekly', label: 'أسبوعياً' },
];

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
  defaultHomeKind = 'general',
  defaultProjectId,
  defaultWorkstreamId,
  projects,
  workstreams,
  plans,
  milestones,
  onClose,
  onCreate,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });

  const [itemType, setItemType] = useState<CalendarItemType>('task');
  const [spaceId, setSpaceId] = useState<LifeSpaceId>(defaultSpaceId);
  const [homeKind, setHomeKind] = useState<'general' | 'maintenance' | 'routine'>('general');
  const [recurrenceRule, setRecurrenceRule] = useState<'daily' | 'weekdays' | 'weekly'>('daily');
  const [projectId, setProjectId] = useState<string>(defaultProjectId ?? '');
  const [workstreamId, setWorkstreamId] = useState<string>(defaultWorkstreamId ?? '');
  const [planId, setPlanId] = useState<string>('');
  const [milestoneId, setMilestoneId] = useState<string>('');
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
  const [estimateMinutes, setEstimateMinutes] = useState<number | undefined>(undefined);
  const [description, setDescription] = useState('');
  const [showDesc, setShowDesc] = useState(false);

  useEffect(() => {
    if (!anchor) return;
    setItemType(anchor.itemType ?? 'task');
    setSpaceId(defaultSpaceId);
    setHomeKind(defaultHomeKind);
    setRecurrenceRule('daily');
    setProjectId(defaultProjectId ?? '');
    setWorkstreamId(defaultWorkstreamId ?? '');
    setPlanId('');
    setMilestoneId('');
    setTitle('');
    setStartDate(anchor.startDate);
    setDueDate(anchor.dueDate ?? anchor.startDate);
    setIsAllDay(anchor.isAllDay);
    if (!anchor.isAllDay && typeof anchor.startMinutes === 'number') {
      const s = anchor.startMinutes;
      const e = Math.max(s + 15, anchor.endMinutes ?? s + 60);
      setStartTime(minutesToTimeInput(s));
      setEndTime(minutesToTimeInput(Math.min(1439, e)));
      setEstimateMinutes(e - s);
    } else {
      setStartTime('09:00');
      setEndTime('10:00');
      setEstimateMinutes(undefined);
    }
    setStatus('TODO');
    setPriority('medium');
    setTagDraft('');
    setTags([]);
    setDescription('');
    setShowDesc(false);
  }, [anchor, defaultSpaceId, defaultHomeKind, defaultProjectId, defaultWorkstreamId]);

  const homeProjects = useMemo(
    () => projects.filter((p) => (!p.spaceId || p.spaceId === 'home') && p.status !== 'completed'),
    [projects]
  );

  const activeWorkstreams = useMemo(
    () => workstreams.filter((w) => !w.isArchived),
    [workstreams]
  );

  const allWorkProjects = useMemo(
    () => projects.filter((p) => p.spaceId === 'work' && p.status !== 'completed'),
    [projects]
  );

  const filteredWorkProjects = useMemo(
    () =>
      allWorkProjects.filter((p) => !workstreamId || p.workstreamId === workstreamId),
    [allWorkProjects, workstreamId]
  );

  const activePlans = useMemo(
    () => plans.filter((p) => p.status !== 'completed'),
    [plans]
  );

  const selectedPlanMilestones = useMemo(
    () =>
      planId
        ? milestones
            .filter((m) => m.planId === planId)
            .sort((a, b) => a.order - b.order)
        : [],
    [milestones, planId]
  );

  const handleSelectSpace = (nextSpace: LifeSpaceId) => {
    setSpaceId(nextSpace);
    setHomeKind('general');
    setRecurrenceRule('daily');
    setProjectId('');
    setWorkstreamId('');
    setPlanId('');
    setMilestoneId('');
  };

  useLayoutEffect(() => {
    if (!anchor) return;
    const el = containerRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = el?.offsetWidth ?? 392;
    const height = el?.offsetHeight ?? 430;
    const pad = 12;

    let left = anchor.x;
    let top = anchor.y;
    if (left + width + pad > vw) left = Math.max(pad, vw - width - pad);
    if (top + height + pad > vh) top = Math.max(pad, vh - height - pad);
    if (left < pad) left = pad;
    if (top < pad) top = pad;
    setPos({ left, top });
  }, [anchor, showDesc, isAllDay, tags.length, spaceId, homeKind, planId]);

  useEffect(() => {
    if (!anchor) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [anchor, onClose]);

  const computedDuration = useMemo(() => {
    if (isAllDay) return null;
    const s = timeInputToMinutes(startTime);
    const e = timeInputToMinutes(endTime);
    if (s === null || e === null || e <= s) return null;
    return e - s;
  }, [isAllDay, startTime, endTime]);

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

    let dateFields: Partial<CreateCalendarTaskInput>;
    if (isAllDay) {
      const p = buildAllDayDatePatch(startDate, safeEnd);
      dateFields = {
        isAllDay: true,
        startDate: p.startDate,
        dueDate: p.dueDate,
        estimatedMinutes: estimateMinutes,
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
        estimatedMinutes: estimateMinutes ?? p.estimatedMinutes,
      };
    }

    const spaceFields: Partial<CreateCalendarTaskInput> =
      spaceId === 'home'
        ? {
            taskCategory: homeKind === 'maintenance' ? 'maintenance' : 'general',
            isRecurring: homeKind === 'routine',
            recurrenceRule: homeKind === 'routine' ? recurrenceRule : undefined,
            projectId: homeKind === 'routine' ? undefined : projectId || undefined,
          }
        : spaceId === 'work'
        ? {
            workstreamId: workstreamId || undefined,
            projectId: projectId || undefined,
          }
        : spaceId === 'plans'
        ? {
            planId: planId || undefined,
            milestoneId: planId && milestoneId ? milestoneId : undefined,
          }
        : {};

    onCreate({
      title: trimmed,
      spaceId,
      itemType,
      status,
      priority,
      description: description.trim() || undefined,
      tags,
      ...spaceFields,
      ...dateFields,
    });
    onClose();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      {/* Instant-unmount dismiss backdrop: guarantees zero click-through to the grid
          and zero lingering invisible layer after closing. */}
      {anchor && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[209] bg-transparent"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }}
        />
      )}

      <AnimatePresence>
        {anchor && (
          <motion.div
            key="quick-create-popover"
            ref={containerRef}
            dir="rtl"
            style={{ left: pos.left, top: pos.top }}
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -4, pointerEvents: 'none' }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="fixed z-[210] w-[min(400px,calc(100vw-24px))] max-h-[88vh] overflow-visible rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] font-['Tajawal']"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleSubmit} className="max-h-[88vh] flex flex-col">
              {/* Header with Item Type Tabs */}
              <Tabs.Root
                value={itemType}
                onValueChange={(v) => {
                  const next = v as CalendarItemType;
                  setItemType(next);
                  if (next === 'focus_time' || next === 'event') {
                    setIsAllDay(false);
                  }
                }}
              >
                <div className="flex items-center justify-between gap-1 px-2.5 pt-2 pb-1.5 border-b border-[var(--cu-border)] shrink-0">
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

              <div className="p-3 space-y-2.5 overflow-y-auto">
                {/* Title */}
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    itemType === 'event'
                      ? 'عنوان الموعد أو الاجتماع...'
                      : itemType === 'focus_time'
                      ? 'بلوك تركيز على...'
                      : itemType === 'reminder'
                      ? 'تذكير سريع أو متابعة...'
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
                          onClick={() => handleSelectSpace(spId)}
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
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: meta.color }}
                          />
                          {meta.labelAr}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Dynamic Space Fields (max 2 controls; 0 for Health & Worship) */}
                {spaceId === 'home' && (
                  <div className="flex items-center gap-1.5">
                    <div className="inline-flex shrink-0 items-center rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] p-0.5">
                      {HOME_KIND_OPTIONS.map((opt) => {
                        const active = homeKind === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => {
                              setHomeKind(opt.key);
                              if (opt.key === 'routine') setProjectId('');
                            }}
                            className={`h-6 px-2 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                              active
                                ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                                : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                    {homeKind === 'routine' ? (
                      <CalendarSelectDropdown<'daily' | 'weekdays' | 'weekly'>
                        value={recurrenceRule}
                        onChange={setRecurrenceRule}
                        options={RECURRENCE_OPTIONS}
                        className="flex-1 h-7 text-[10px]"
                      />
                    ) : (
                      <CalendarSelectDropdown<string>
                        value={projectId}
                        onChange={setProjectId}
                        options={[
                          { value: '', label: 'بدون مشروع' },
                          ...homeProjects.map((p) => ({ value: p.id, label: p.title })),
                        ]}
                        placeholder="مشروع منزلي"
                        emptyHint="لا توجد مشاريع منزلية بعد — يمكنك إضافتها من صفحة مشاريع المنزل."
                        className="flex-1 h-7 text-[10px]"
                      />
                    )}
                  </div>
                )}

                {spaceId === 'work' && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <CalendarSelectDropdown<string>
                      value={workstreamId}
                      onChange={(nextWs) => {
                        setWorkstreamId(nextWs);
                        if (nextWs && projectId) {
                          const proj = allWorkProjects.find((p) => p.id === projectId);
                          if (proj && proj.workstreamId !== nextWs) setProjectId('');
                        }
                      }}
                      options={[
                        { value: '', label: 'بدون مسار' },
                        ...activeWorkstreams.map((w) => ({
                          value: w.id,
                          label: w.name,
                          emoji: w.icon,
                          dotColor: w.color,
                        })),
                      ]}
                      placeholder="المسار"
                      emptyHint="لا توجد جهات عمل بعد — اضغط (+ الشركة الأساسية / + جهة) في القائمة الجانبية لإضافتها."
                      className="w-full h-7 text-[10px]"
                    />
                    <CalendarSelectDropdown<string>
                      value={projectId}
                      onChange={(nextProjId) => {
                        setProjectId(nextProjId);
                        if (nextProjId) {
                          const proj = allWorkProjects.find((p) => p.id === nextProjId);
                          if (proj?.workstreamId) setWorkstreamId(proj.workstreamId);
                        }
                      }}
                      options={[
                        { value: '', label: 'بدون مشروع' },
                        ...filteredWorkProjects.map((p) => ({ value: p.id, label: p.title })),
                      ]}
                      placeholder="المشروع"
                      emptyHint="لا توجد مشاريع عمل بعد — أضف مشروعاً من القائمة الجانبية أو صفحة المشاريع."
                      className="w-full h-7 text-[10px]"
                    />
                  </div>
                )}

                {spaceId === 'plans' && (
                  <div className={`grid gap-1.5 ${planId && selectedPlanMilestones.length > 0 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    <CalendarSelectDropdown<string>
                      value={planId}
                      onChange={(nextPlanId) => {
                        setPlanId(nextPlanId);
                        setMilestoneId('');
                      }}
                      options={[
                        { value: '', label: 'بدون خطة' },
                        ...activePlans.map((p) => ({
                          value: p.id,
                          label: p.title,
                          dotColor: p.color,
                          emoji: p.icon,
                        })),
                      ]}
                      placeholder="الخطة"
                      emptyHint="لا توجد خطط نشطة بعد — أضف خطة من مساحة الخطط."
                      className="w-full h-7 text-[10px]"
                    />
                    {planId && selectedPlanMilestones.length > 0 && (
                      <CalendarSelectDropdown<string>
                        value={milestoneId}
                        onChange={setMilestoneId}
                        options={[
                          { value: '', label: 'بدون معلم' },
                          ...selectedPlanMilestones.map((m) => ({
                            value: m.id,
                            label: m.title,
                          })),
                        ]}
                        placeholder="المعلم"
                        className="w-full h-7 text-[10px]"
                      />
                    )}
                  </div>
                )}

                {/* Dates & All-day Toggle (Custom Pickers) */}
                <div className="space-y-1.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] p-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--cu-text-secondary)]">
                      <Clock className="w-3.5 h-3.5" />
                      <span>التاريخ والوقت</span>
                    </div>
                    <label className="flex items-center gap-1.5 text-[10px] font-bold text-[var(--cu-text-secondary)] cursor-pointer select-none">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isAllDay}
                        onClick={() => setIsAllDay((v) => !v)}
                        className={`w-7 h-4 rounded-full p-0.5 transition-colors cursor-pointer flex items-center ${
                          isAllDay
                            ? 'bg-[var(--cu-accent)] justify-end'
                            : 'bg-[var(--cu-border-strong)] justify-start'
                        }`}
                      >
                        <span className="w-3 h-3 rounded-full bg-white shadow-sm block" />
                      </button>
                      <span>طوال اليوم</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <CalendarDatePickerControl
                      value={startDate}
                      onChange={(val) => {
                        setStartDate(val);
                        if (dueDate < val) setDueDate(val);
                      }}
                      placeholder="تاريخ البداية"
                      className="w-full"
                    />
                    <CalendarDatePickerControl
                      value={dueDate}
                      minDate={startDate}
                      onChange={setDueDate}
                      placeholder="تاريخ النهاية"
                      className="w-full"
                    />
                  </div>

                  {!isAllDay && (
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <CalendarTimePickerControl
                        value={startTime}
                        onChange={setStartTime}
                        className="flex-1"
                      />
                      <span className="text-[11px] text-[var(--cu-text-muted)]">–</span>
                      <CalendarTimePickerControl
                        value={endTime}
                        onChange={setEndTime}
                        className="flex-1"
                      />
                      {computedDuration !== null && (
                        <span className="px-1.5 py-1 rounded-md bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-bold shrink-0">
                          {formatEstimateCompact(computedDuration)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Status & Priority & Smart Estimate */}
                <div className="grid grid-cols-2 gap-1.5">
                  <CalendarStatusDropdown
                    value={status}
                    onChange={setStatus}
                    className="w-full"
                  />
                  <CalendarPriorityDropdown
                    value={priority}
                    onChange={setPriority}
                    className="w-full"
                  />
                </div>

                <SmartTimeEstimateInput
                  value={estimateMinutes}
                  onChange={setEstimateMinutes}
                  placeholder="تقدير الوقت (مثلاً: 23 أو 2h أو 30m)..."
                  className="w-full"
                />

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
              <div className="flex items-center justify-end gap-2 px-3 py-2 border-t border-[var(--cu-border)] bg-[var(--cu-bg-surface)] rounded-b-xl shrink-0">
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
                  className="h-7 px-3.5 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] disabled:opacity-45 text-white text-on-accent text-[11px] font-bold cursor-pointer transition-colors"
                >
                  حفظ
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>,
    document.body
  );
};
