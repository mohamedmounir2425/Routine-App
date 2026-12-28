import React, { useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { CalendarRange, Plus, X } from 'lucide-react';
import type { LifeProject, PlanMilestone, Workstream } from '../../types/lifeOs';
import type { TaskPriority, TaskStatus } from '../../types/tasks';
import {
  CalendarDatePickerControl,
  CalendarPriorityDropdown,
  CalendarSelectDropdown,
  CalendarStatusDropdown,
  SmartTimeEstimateInput,
  type CalendarSelectOption,
} from '../calendar/CalendarFormControls';
import type { CreateGanttTaskInput, GanttSpaceId } from './ganttAdapter';

interface GanttQuickCreateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: GanttSpaceId;
  defaultProjectId?: string;
  defaultWorkstreamId?: string;
  defaultPlanId?: string;
  defaultMilestoneId?: string;
  defaultStartDate?: string;
  defaultDueDate?: string;
  defaultStatus?: TaskStatus;
  defaultPriority?: TaskPriority;
  projects: LifeProject[];
  workstreams: Workstream[];
  milestones: PlanMilestone[];
  onSubmit: (input: CreateGanttTaskInput) => Promise<void> | void;
}

export const GanttQuickCreateModal: React.FC<GanttQuickCreateModalProps> = ({
  open,
  onOpenChange,
  spaceId,
  defaultProjectId,
  defaultWorkstreamId,
  defaultPlanId,
  defaultMilestoneId,
  defaultStartDate,
  defaultDueDate,
  defaultStatus = 'TODO',
  defaultPriority = 'medium',
  projects,
  workstreams,
  milestones,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>(defaultStatus);
  const [priority, setPriority] = useState<TaskPriority>(defaultPriority);
  const [startDate, setStartDate] = useState(defaultStartDate ?? '');
  const [dueDate, setDueDate] = useState(defaultDueDate ?? '');
  const [estimatedMinutes, setEstimatedMinutes] = useState<number | undefined>(undefined);
  const [projectId, setProjectId] = useState(defaultProjectId ?? '');
  const [workstreamId, setWorkstreamId] = useState(defaultWorkstreamId ?? '');
  const [milestoneId, setMilestoneId] = useState(defaultMilestoneId ?? '');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setDescription('');
    setStatus(defaultStatus);
    setPriority(defaultPriority);
    setStartDate(defaultStartDate ?? '');
    setDueDate(defaultDueDate ?? '');
    setEstimatedMinutes(undefined);
    setProjectId(defaultProjectId ?? '');
    setWorkstreamId(defaultWorkstreamId ?? '');
    setMilestoneId(defaultMilestoneId ?? '');
    setSubmitting(false);
  }, [
    open,
    defaultStatus,
    defaultPriority,
    defaultStartDate,
    defaultDueDate,
    defaultProjectId,
    defaultWorkstreamId,
    defaultMilestoneId,
  ]);

  const projectOptions = useMemo<CalendarSelectOption<string>[]>(
    () => [
      { value: '', label: 'بدون مشروع' },
      ...projects.map((p) => ({
        value: p.id,
        label: p.title,
        dotColor: p.color || '#3b82f6',
      })),
    ],
    [projects]
  );

  const workstreamOptions = useMemo<CalendarSelectOption<string>[]>(
    () => [
      { value: '', label: 'بدون جهة عمل' },
      ...workstreams.map((w) => ({
        value: w.id,
        label: w.name,
        dotColor: w.color,
        emoji: w.icon,
      })),
    ],
    [workstreams]
  );

  const milestoneOptions = useMemo<CalendarSelectOption<string>[]>(
    () => [
      { value: '', label: 'مهمة عامة للخطة' },
      ...milestones.map((m) => ({
        value: m.id,
        label: m.title,
        dotColor: m.isCompleted ? '#10b981' : '#6366f1',
      })),
    ],
    [milestones]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean || submitting) return;
    setSubmitting(true);
    try {
      const resolvedWs =
        workstreamId ||
        (projectId ? projects.find((p) => p.id === projectId)?.workstreamId : undefined);
      await onSubmit({
        title: clean,
        description: description.trim() || undefined,
        spaceId,
        status,
        priority,
        startDate: startDate || undefined,
        dueDate: dueDate || undefined,
        estimatedMinutes,
        projectId: projectId || undefined,
        workstreamId: resolvedWs || undefined,
        planId: defaultPlanId,
        milestoneId: defaultPlanId ? milestoneId || undefined : undefined,
      });
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[220] bg-black/45 backdrop-blur-[1px]" />
        <Dialog.Content
          dir="rtl"
          className="fixed left-1/2 top-1/2 z-[225] w-[calc(100vw-24px)] max-w-[460px] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-4 font-['Tajawal'] focus:outline-none"
        >
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[var(--cu-border)]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] flex items-center justify-center shrink-0">
                <CalendarRange className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <Dialog.Title className="text-sm font-extrabold leading-tight">
                  إضافة مهمة إلى الجدول الزمني
                </Dialog.Title>
                <Dialog.Description className="text-[11px] text-[var(--cu-text-muted)]">
                  يمكنك ترك التواريخ فارغة وجدولتها لاحقاً بالسحب على المخطط
                </Dialog.Description>
              </div>
            </div>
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

          <form onSubmit={handleSave} className="space-y-3">
            <div>
              <input
                type="text"
                autoFocus
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="اسم المهمة..."
                className="w-full h-9 px-3 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs font-bold text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                  الحالة
                </span>
                <CalendarStatusDropdown
                  value={status}
                  onChange={setStatus}
                  className="w-full"
                />
              </div>
              <div className="space-y-1">
                <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                  الأولوية
                </span>
                <CalendarPriorityDropdown
                  value={priority}
                  onChange={setPriority}
                  className="w-full"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                  تاريخ البدء
                </span>
                <CalendarDatePickerControl
                  value={startDate}
                  onChange={(next) => {
                    setStartDate(next);
                    if (dueDate && dueDate < next) setDueDate(next);
                  }}
                  placeholder="اختر البدء"
                  allowClear
                  onClear={() => setStartDate('')}
                  className="w-full"
                />
              </div>
              <div className="space-y-1">
                <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                  تاريخ الاستحقاق
                </span>
                <CalendarDatePickerControl
                  value={dueDate}
                  onChange={(next) => {
                    setDueDate(next);
                    if (!startDate) setStartDate(next);
                  }}
                  minDate={startDate || undefined}
                  placeholder="اختر الاستحقاق"
                  allowClear
                  onClear={() => setDueDate('')}
                  className="w-full"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {spaceId === 'work' && (
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                    جهة العمل
                  </span>
                  <CalendarSelectDropdown
                    value={workstreamId}
                    options={workstreamOptions}
                    onChange={setWorkstreamId}
                    placeholder="بدون جهة عمل"
                    className="w-full"
                  />
                </div>
              )}

              {(spaceId === 'work' || spaceId === 'home') && (
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                    المشروع
                  </span>
                  <CalendarSelectDropdown
                    value={projectId}
                    options={projectOptions}
                    onChange={setProjectId}
                    placeholder="بدون مشروع"
                    className="w-full"
                  />
                </div>
              )}

              {spaceId === 'plans' && (
                <div className="space-y-1 sm:col-span-2">
                  <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                    المحطة / المرحلة
                  </span>
                  <CalendarSelectDropdown
                    value={milestoneId}
                    options={milestoneOptions}
                    onChange={setMilestoneId}
                    placeholder="مهمة عامة للخطة"
                    className="w-full"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1">
              <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                المدة التقديرية
              </span>
              <SmartTimeEstimateInput
                value={estimatedMinutes}
                onChange={setEstimatedMinutes}
                placeholder="مثال: 30m أو 2h أو 90"
              />
            </div>

            <div className="space-y-1">
              <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                ملاحظات (اختياري)
              </span>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="وصف مختصر للمهمة..."
                className="w-full p-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--cu-border)]">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="h-8 px-3 rounded-lg border border-[var(--cu-border)] text-xs font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                >
                  إلغاء
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={!title.trim() || submitting}
                className="h-8 px-4 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة المهمة</span>
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
