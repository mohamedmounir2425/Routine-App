import React, { useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Tabs from '@radix-ui/react-tabs';
import { Clock, ListChecks, Plus, Tag, Trash2, X } from 'lucide-react';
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

interface CalendarFullCreateModalProps {
  open: boolean;
  initialItemType?: CalendarItemType;
  initialDate?: string;
  mode: 'space' | 'global';
  defaultSpaceId: LifeSpaceId;
  defaultHomeKind?: 'general' | 'maintenance' | 'routine';
  defaultProjectId?: string;
  defaultWorkstreamId?: string;
  projects: LifeProject[];
  workstreams?: Workstream[];
  plans?: GoalPlan[];
  milestones?: PlanMilestone[];
  onClose: () => void;
  onCreate: (input: CreateCalendarTaskInput) => void;
}

const MODAL_TABS: CalendarItemType[] = ['task', 'focus_time', 'event', 'reminder'];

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
  defaultHomeKind = 'general',
  defaultProjectId,
  defaultWorkstreamId,
  projects,
  workstreams = [],
  plans = [],
  milestones = [],
  onClose,
  onCreate,
}) => {
  const today = useMemo(() => toLocalDateStr(new Date()), []);
  const [itemType, setItemType] = useState<CalendarItemType>(initialItemType);
  const [spaceId, setSpaceId] = useState<LifeSpaceId>(defaultSpaceId);
  const [homeKind, setHomeKind] = useState<'general' | 'maintenance' | 'routine'>('general');
  const [recurrenceRule, setRecurrenceRule] = useState<'daily' | 'weekdays' | 'weekly'>('daily');
  const [workstreamId, setWorkstreamId] = useState<string>(defaultWorkstreamId ?? '');
  const [projectId, setProjectId] = useState<string>(defaultProjectId ?? '');
  const [planId, setPlanId] = useState<string>('');
  const [milestoneId, setMilestoneId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('TODO');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [startDate, setStartDate] = useState(initialDate ?? today);
  const [dueDate, setDueDate] = useState(initialDate ?? today);
  const [isAllDay, setIsAllDay] = useState(true);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [estimateMinutes, setEstimateMinutes] = useState<number | undefined>(undefined);
  const [tagDraft, setTagDraft] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [subtaskDraft, setSubtaskDraft] = useState('');
  const [subtasks, setSubtasks] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setItemType(initialItemType);
    setSpaceId(defaultSpaceId);
    setHomeKind(defaultHomeKind);
    setRecurrenceRule('daily');
    setWorkstreamId(defaultWorkstreamId ?? '');
    setProjectId(defaultProjectId ?? '');
    setPlanId('');
    setMilestoneId('');
    setTitle('');
    setDescription('');
    setStatus('TODO');
    setPriority('medium');
    const base = initialDate ?? today;
    setStartDate(base);
    setDueDate(base);
    setIsAllDay(initialItemType === 'task' || initialItemType === 'reminder');
    setStartTime('09:00');
    setEndTime('10:00');
    setEstimateMinutes(undefined);
    setTagDraft('');
    setTags([]);
    setSubtaskDraft('');
    setSubtasks([]);
  }, [open, initialItemType, initialDate, defaultSpaceId, defaultHomeKind, defaultProjectId, defaultWorkstreamId, today]);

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
    () => allWorkProjects.filter((p) => !workstreamId || p.workstreamId === workstreamId),
    [allWorkProjects, workstreamId]
  );

  const activePlans = useMemo(
    () => plans.filter((p) => p.status !== 'completed'),
    [plans]
  );

  const selectedPlanMilestones = useMemo(
    () =>
      planId
        ? milestones.filter((m) => m.planId === planId).sort((a, b) => a.order - b.order)
        : [],
    [milestones, planId]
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
    const selectedProj = projects.find((p) => p.id === projectId);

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
            workstreamId: workstreamId || selectedProj?.workstreamId || undefined,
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
      subtasks: subtasks.map((s) => ({ title: s })),
      ...spaceFields,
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
                            ? 'bg-[var(--cu-accent)] text-white text-on-accent shadow-sm'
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

              {/* Space & Dynamic Space Fields */}
              <div className="space-y-2.5">
                {mode === 'global' && (
                  <div className="space-y-1">
                    <span className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">المساحة</span>
                    <CalendarSelectDropdown<LifeSpaceId>
                      value={spaceId}
                      onChange={(nextSpace) => {
                        setSpaceId(nextSpace);
                        setHomeKind('general');
                        setRecurrenceRule('daily');
                        setWorkstreamId('');
                        setProjectId('');
                        setPlanId('');
                        setMilestoneId('');
                      }}
                      options={SPACE_ORDER.map((id) => ({
                        value: id,
                        label: SPACE_META[id].labelAr,
                        emoji: SPACE_META[id].emoji,
                        dotColor: SPACE_META[id].color,
                      }))}
                      className="w-full"
                    />
                  </div>
                )}

                {spaceId === 'home' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <span className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">نوع المهمة</span>
                      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)]">
                        {HOME_KIND_OPTIONS.map((opt) => (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => {
                              setHomeKind(opt.key);
                              if (opt.key === 'routine') setProjectId('');
                            }}
                            className={`h-7 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                              homeKind === opt.key
                                ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                                : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    {homeKind === 'routine' ? (
                      <div className="space-y-1">
                        <span className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">التكرار</span>
                        <CalendarSelectDropdown<'daily' | 'weekdays' | 'weekly'>
                          value={recurrenceRule}
                          onChange={setRecurrenceRule}
                          options={RECURRENCE_OPTIONS}
                          className="w-full"
                        />
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <span className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">المشروع المنزلي</span>
                        <CalendarSelectDropdown<string>
                          value={projectId}
                          onChange={setProjectId}
                          options={[
                            { value: '', label: 'بدون مشروع' },
                            ...homeProjects.map((p) => ({ value: p.id, label: p.title })),
                          ]}
                          emptyHint="لا توجد مشاريع منزلية بعد — يمكنك إضافتها من صفحة مشاريع المنزل."
                          className="w-full"
                        />
                      </div>
                    )}
                  </div>
                )}

                {spaceId === 'work' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <span className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">المسار (Workstream)</span>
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
                        className="w-full"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">مشروع العمل</span>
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
                        className="w-full"
                      />
                    </div>
                  </div>
                )}

                {spaceId === 'plans' && (
                  <div className={`grid grid-cols-1 gap-2.5 ${planId && selectedPlanMilestones.length > 0 ? 'sm:grid-cols-2' : ''}`}>
                    <div className="space-y-1">
                      <span className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">الخطة</span>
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
                        className="w-full"
                      />
                    </div>
                    {planId && selectedPlanMilestones.length > 0 && (
                      <div className="space-y-1">
                        <span className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">المعلم (Milestone)</span>
                        <CalendarSelectDropdown<string>
                          value={milestoneId}
                          onChange={setMilestoneId}
                          options={[
                            { value: '', label: 'بدون معلم' },
                            ...selectedPlanMilestones.map((m) => ({ value: m.id, label: m.title })),
                          ]}
                          className="w-full"
                        />
                      </div>
                    )}
                  </div>
                )}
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

              {/* Status, Priority, Smart Estimate */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <span className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">الحالة</span>
                  <CalendarStatusDropdown
                    value={status}
                    onChange={setStatus}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <span className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">الأولوية</span>
                  <CalendarPriorityDropdown
                    value={priority}
                    onChange={setPriority}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <span className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">تقدير الوقت</span>
                  <SmartTimeEstimateInput
                    value={estimateMinutes}
                    onChange={setEstimateMinutes}
                    placeholder="23 أو 2h أو 30m"
                    className="w-full"
                  />
                </div>
              </div>

              {/* Dates & Time (Custom Pickers) */}
              <div className="rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--cu-text-secondary)] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    الجدولة الزمنية
                  </span>
                  <label className="flex items-center gap-1.5 text-[11px] font-bold cursor-pointer select-none">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isAllDay}
                      onClick={() => setIsAllDay((v) => !v)}
                      className={`w-8 h-4.5 rounded-full p-0.5 transition-colors cursor-pointer flex items-center ${
                        isAllDay
                          ? 'bg-[var(--cu-accent)] justify-end'
                          : 'bg-[var(--cu-border-strong)] justify-start'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-white shadow-sm block" />
                    </button>
                    طوال اليوم
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <span className="block text-[10px] text-[var(--cu-text-muted)] font-bold">تاريخ البداية</span>
                    <CalendarDatePickerControl
                      value={startDate}
                      onChange={(val) => {
                        setStartDate(val);
                        if (dueDate < val) setDueDate(val);
                      }}
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="block text-[10px] text-[var(--cu-text-muted)] font-bold">تاريخ النهاية</span>
                    <CalendarDatePickerControl
                      value={dueDate}
                      minDate={startDate}
                      onChange={setDueDate}
                      className="w-full"
                    />
                  </div>
                </div>

                {!isAllDay && (
                  <div className="flex items-center gap-2 pt-1">
                    <CalendarTimePickerControl
                      value={startTime}
                      onChange={setStartTime}
                      className="flex-1"
                    />
                    <span className="text-xs text-[var(--cu-text-muted)]">إلى</span>
                    <CalendarTimePickerControl
                      value={endTime}
                      onChange={setEndTime}
                      className="flex-1"
                    />
                    {computedDuration !== null && (
                      <span className="px-2 py-1 rounded-md bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[11px] font-bold shrink-0">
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
                className="h-8 px-4 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] disabled:opacity-45 text-white text-on-accent text-xs font-bold cursor-pointer transition-colors"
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
