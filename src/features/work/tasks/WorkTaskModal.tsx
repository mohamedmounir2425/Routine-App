import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  ChevronDown,
  Clock,
  Flag,
  Folder,
  Layers,
  Plus,
  Sparkles,
  Star,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { HomeProject, LifeTask, TaskPriority, TaskStatus, Workstream } from '../../../types';
import { saveTask } from '../../../db/taskQueries';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { Input } from '../../../components/ui/input';
import { FormSegmentedControl } from '../../../components/ui/form-primitives';
import { WorkSmartTextarea } from '../workspace/WorkSmartTextarea';
import { CLICKUP_PRIORITIES, CLICKUP_STATUSES } from '../design/clickupTokens';
import { ClickUpDateRangePicker } from '../workspace/ClickUpDateRangePicker';
import { WorkCompactSelect, type WorkCompactSelectOption } from '../workspace/WorkCompactSelect';
import { WorkTagsPopover } from '../workspace/WorkTagsPopover';
import { useWorkPopoverDismiss } from '../workspace/useWorkPopoverDismiss';

interface WorkTaskModalProps {
  dir?: 'ltr' | 'rtl';
  isOpen: boolean;
  onClose: () => void;
  onTaskSaved: () => void;
  onSaveOverride?: (task: LifeTask) => Promise<boolean>;
  initialTask?: LifeTask | null;
  workProjects?: HomeProject[];
  workstreams?: Workstream[];
  availableTags?: string[];
  defaultWorkstreamId?: string;
  defaultProjectId?: string;
  defaultStatus?: TaskStatus;
  defaultDueDate?: string;
  defaultIsFavorite?: boolean;
}

const ESTIMATE_PRESETS = [
  { label: '15د', value: 15 },
  { label: '30د', value: 30 },
  { label: '45د', value: 45 },
  { label: '1س', value: 60 },
  { label: '2س', value: 120 },
];

const TIME_SLOTS = Array.from({ length: 36 }, (_, idx) => {
  const totalMinutes = 6 * 60 + idx * 30;
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mm = String(totalMinutes % 60).padStart(2, '0');
  return { value: `${hh}:${mm}`, label: `${hh}:${mm}` };
});

const RECURRENCE_OPTIONS: Array<{ value: 'daily' | 'weekdays' | 'weekly'; label: string }> = [
  { value: 'daily', label: 'يومياً' },
  { value: 'weekdays', label: 'أيام العمل' },
  { value: 'weekly', label: 'أسبوعياً' },
];

function statusGroupLabel(key: TaskStatus, isRtl: boolean): string {
  if (key === 'TODO' || key === 'WAITING') return isRtl ? 'لم تبدأ' : 'Not started';
  if (key === 'DONE') return isRtl ? 'مغلقة' : 'Closed';
  return isRtl ? 'نشطة' : 'Active';
}

export const WorkTaskModal: React.FC<WorkTaskModalProps> = ({
  dir = 'ltr',
  isOpen,
  onClose,
  onTaskSaved,
  onSaveOverride,
  initialTask,
  workProjects = [],
  workstreams = [],
  availableTags = [],
  defaultWorkstreamId,
  defaultProjectId,
  defaultStatus,
  defaultDueDate,
  defaultIsFavorite,
}) => {
  const isRtl = dir === 'rtl';
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('TODO');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState<number | ''>(25);
  const [workstreamId, setWorkstreamId] = useState<string>('');
  const [projectId, setProjectId] = useState<string>('');
  const [tags, setTags] = useState<string[]>([]);
  const [isFavorite, setIsFavorite] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceRule, setRecurrenceRule] = useState<'daily' | 'weekdays' | 'weekly'>('daily');
  const [showExtra, setShowExtra] = useState(false);
  const [showCreateMenu, setShowCreateMenu] = useState(false);
  const [saving, setSaving] = useState(false);
  const splitBtnRef = useRef<HTMLDivElement | null>(null);

  useWorkPopoverDismiss(showCreateMenu, () => setShowCreateMenu(false), [splitBtnRef]);

  useEffect(() => {
    if (!isOpen) return;
    setShowExtra(false);
    setShowCreateMenu(false);
    if (initialTask) {
      const initialProject = initialTask.projectId
        ? workProjects.find((p) => p.id === initialTask.projectId)
        : undefined;
      setTitle(initialTask.title);
      setDescription(initialTask.description || '');
      setPriority(initialTask.priority);
      setStatus(initialTask.status || (initialTask.isCompleted ? 'DONE' : 'TODO'));
      setStartDate(initialTask.startDate || '');
      setDueDate(initialTask.dueDate || '');
      setScheduledTime(initialTask.scheduledTime || '');
      setEstimatedMinutes(initialTask.estimatedMinutes ?? '');
      setProjectId(initialTask.projectId || '');
      setWorkstreamId(initialTask.workstreamId || initialProject?.workstreamId || '');
      setTags(initialTask.tags ? [...initialTask.tags] : []);
      setIsFavorite(Boolean(initialTask.isFavorite));
      setIsRecurring(Boolean(initialTask.isRecurring));
      setRecurrenceRule(initialTask.recurrenceRule || 'daily');
    } else {
      const inferredProject = defaultProjectId
        ? workProjects.find((p) => p.id === defaultProjectId)
        : undefined;
      setTitle('');
      setDescription('');
      setPriority('medium');
      setStatus(defaultStatus ?? 'TODO');
      setStartDate('');
      setDueDate(defaultDueDate ?? '');
      setScheduledTime('');
      setEstimatedMinutes(25);
      setProjectId(defaultProjectId || '');
      setWorkstreamId(defaultWorkstreamId || inferredProject?.workstreamId || '');
      setTags([]);
      setIsFavorite(Boolean(defaultIsFavorite));
      setIsRecurring(false);
      setRecurrenceRule('daily');
    }
  }, [
    initialTask,
    isOpen,
    workProjects,
    defaultWorkstreamId,
    defaultProjectId,
    defaultStatus,
    defaultDueDate,
    defaultIsFavorite,
  ]);

  const workstreamOptions = useMemo<WorkCompactSelectOption[]>(
    () =>
      workstreams.map((ws) => ({
        value: ws.id,
        label: ws.icon ? `${ws.icon} ${ws.name}` : ws.name,
        color: ws.color,
      })),
    [workstreams]
  );

  const filteredProjectOptions = useMemo<WorkCompactSelectOption[]>(() => {
    const candidates = workstreamId
      ? workProjects.filter((p) => p.workstreamId === workstreamId || !p.workstreamId)
      : workProjects;
    return candidates.map((proj) => ({
      value: proj.id,
      label: proj.icon ? `${proj.icon} ${proj.title}` : proj.title,
      color: proj.color,
    }));
  }, [workProjects, workstreamId]);

  const statusOptions = useMemo<WorkCompactSelectOption[]>(
    () =>
      CLICKUP_STATUSES.map((s) => ({
        value: s.key,
        label: isRtl ? s.labelAr : s.labelEn,
        color: s.color,
        group: statusGroupLabel(s.key, isRtl),
      })),
    [isRtl]
  );

  const priorityOptions = useMemo<WorkCompactSelectOption[]>(() => {
    const shortcuts: Record<TaskPriority, string> = {
      high: 'Ctrl2',
      medium: 'Ctrl3',
      low: 'Ctrl4',
    };
    return CLICKUP_PRIORITIES.map((p) => ({
      value: p.key,
      label: isRtl ? p.labelAr : p.labelEn,
      icon: <Flag className="w-3.5 h-3.5" style={{ color: p.color, fill: p.color }} />,
      shortcut: shortcuts[p.key],
    }));
  }, [isRtl]);

  const handleWorkstreamChange = (nextWsId: string) => {
    setWorkstreamId(nextWsId);
    if (nextWsId && projectId) {
      const proj = workProjects.find((p) => p.id === projectId);
      if (proj && proj.workstreamId && proj.workstreamId !== nextWsId) {
        setProjectId('');
      }
    }
  };

  const handleProjectChange = (nextProjectId: string) => {
    setProjectId(nextProjectId);
    if (nextProjectId) {
      const proj = workProjects.find((p) => p.id === nextProjectId);
      if (proj?.workstreamId) {
        setWorkstreamId(proj.workstreamId);
      }
    }
  };

  const persistTask = async (keepOpen: boolean) => {
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const isDone = status === 'DONE';
      const taskToSave: LifeTask = {
        ...(initialTask ?? {}),
        id: initialTask?.id || `task_work_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        spaceId: 'work',
        title: title.trim(),
        description: description.trim() || undefined,
        priority,
        status,
        startDate: startDate || undefined,
        dueDate: dueDate || undefined,
        scheduledTime: scheduledTime || undefined,
        estimatedMinutes: typeof estimatedMinutes === 'number' && estimatedMinutes > 0 ? estimatedMinutes : undefined,
        workstreamId: workstreamId || undefined,
        projectId: projectId || undefined,
        sourceType: projectId ? 'project' : initialTask?.sourceType || 'manual',
        tags: tags.length > 0 ? tags : undefined,
        isFavorite,
        isRecurring,
        recurrenceRule: isRecurring ? recurrenceRule : undefined,
        isCompleted: isDone,
        completedAt: isDone ? initialTask?.completedAt || now : undefined,
        recurringCompletionDates: initialTask?.recurringCompletionDates,
        createdAt: initialTask?.createdAt || now,
        updatedAt: now,
      };

      if (onSaveOverride) {
        const ok = await onSaveOverride(taskToSave);
        if (!ok) return;
      } else {
        await saveTask(taskToSave);
      }
      onTaskSaved();
      if (keepOpen && !initialTask) {
        setTitle('');
        setDescription('');
        setShowCreateMenu(false);
      } else {
        onClose();
      }
    } catch (err) {
      console.error('Failed to save work task:', err);
      toast.error(isRtl ? 'تعذر حفظ المهمة' : 'Failed to save task');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void persistTask(false);
  };

  const optionalFilledCount = [
    scheduledTime,
    isRecurring ? '1' : '',
    typeof estimatedMinutes === 'number' && estimatedMinutes !== 25 ? '1' : '',
  ].filter(Boolean).length;

  return (
    <ResponsiveOverlay
      open={isOpen}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      dir={dir}
      kind="form"
      title={
        <span className="flex items-center justify-between gap-2">
          <span className="truncate">
            {initialTask ? (isRtl ? 'تعديل مهمة' : 'Edit Task') : isRtl ? 'مهمة جديدة' : 'Task'}
          </span>
          <button
            type="button"
            onClick={() => setIsFavorite((prev) => !prev)}
            aria-label={isFavorite ? 'Remove favorite' : 'Add to favorites'}
            aria-pressed={isFavorite}
            className={cn(
              'min-w-9 min-h-9 md:min-w-7 md:min-h-7 rounded-md border flex items-center justify-center transition-colors cursor-pointer shrink-0',
              isFavorite
                ? 'border-warning-border bg-warning-soft text-warning-text'
                : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-muted)] hover:text-warning-text'
            )}
          >
            <Star className={cn('w-3.5 h-3.5', isFavorite && 'fill-current')} />
          </button>
        </span>
      }
      desktopClassName="max-w-lg rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-lg"
      bodyClassName="py-4"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 md:min-h-8 md:h-8 px-3 rounded-md border border-[var(--cu-border-strong)] text-xs font-semibold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
          >
            {isRtl ? 'إلغاء' : 'Cancel'}
          </button>

          {initialTask ? (
            <button
              type="submit"
              form="work-task-form"
              disabled={!title.trim() || saving}
              className="min-h-11 md:min-h-8 md:h-8 px-4 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold cursor-pointer disabled:opacity-45 transition-colors"
            >
              {saving ? '...' : isRtl ? 'حفظ التعديلات' : 'Save changes'}
            </button>
          ) : (
            <div ref={splitBtnRef} className="relative flex items-center">
              <button
                type="submit"
                form="work-task-form"
                disabled={!title.trim() || saving}
                className="min-h-11 md:min-h-8 md:h-8 px-3.5 rounded-s-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold cursor-pointer disabled:opacity-45 transition-colors"
              >
                {saving ? '...' : isRtl ? 'إنشاء المهمة' : 'Create Task'}
              </button>
              <button
                type="button"
                disabled={!title.trim() || saving}
                onClick={() => setShowCreateMenu((prev) => !prev)}
                aria-label="More create options"
                className="min-h-11 md:min-h-8 md:h-8 px-2 rounded-e-md border-s border-white/25 bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white flex items-center justify-center cursor-pointer disabled:opacity-45 transition-colors"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {showCreateMenu && (
                <div className="absolute bottom-full end-0 mb-1.5 w-52 p-1 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]">
                  <button
                    type="button"
                    onClick={() => void persistTask(true)}
                    className="w-full min-h-11 md:min-h-8 px-2.5 rounded-md flex items-center gap-2 text-xs font-semibold text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer text-start"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
                    <span>{isRtl ? 'إنشاء وإضافة أخرى' : 'Create & add another'}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      }
    >
      <form id="work-task-form" onSubmit={handleSubmit} className="space-y-3.5">
        {/* Location Context (Space + List) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {workstreams.length > 0 && (
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[var(--cu-text-muted)] flex items-center gap-1">
                <Layers className="w-3 h-3" />
                <span>{isRtl ? 'المساحة' : 'Space'}</span>
              </label>
              <WorkCompactSelect
                dir={dir}
                variant="bordered"
                value={workstreamId}
                onChange={handleWorkstreamChange}
                options={workstreamOptions}
                emptyLabel={isRtl ? 'بدون مساحة' : 'No Space'}
                placeholder={isRtl ? 'اختر المساحة' : 'Select Space'}
                ariaLabel={isRtl ? 'اختر المساحة' : 'Select Space'}
                className="min-h-11 md:min-h-8"
              />
            </div>
          )}
          <div className={cn('space-y-1', workstreams.length === 0 && 'sm:col-span-2')}>
            <label className="text-[11px] font-bold text-[var(--cu-text-muted)] flex items-center gap-1">
              <Folder className="w-3 h-3" />
              <span>{isRtl ? 'القائمة / المشروع' : 'List'}</span>
            </label>
            <WorkCompactSelect
              dir={dir}
              variant="bordered"
              value={projectId}
              onChange={handleProjectChange}
              options={filteredProjectOptions}
              emptyLabel={isRtl ? 'بدون مشروع' : 'No List'}
              placeholder={isRtl ? 'اختر القائمة' : 'Select List'}
              ariaLabel={isRtl ? 'اختر القائمة' : 'Select List'}
              className="min-h-11 md:min-h-8"
            />
          </div>
        </div>

        {/* Title (Task-only modal — no Doc/Reminder/Whiteboard/Dashboard tabs or AI) */}
        <Input
          required
          autoFocus
          dir="auto"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={isRtl ? 'عنوان المهمة...' : 'Task Name...'}
          className="min-h-11 md:min-h-10 px-3 rounded-md border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-sm font-semibold text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)]"
        />

        {/* Description (no AI button) */}
        <WorkSmartTextarea
          variant="bordered"
          dir={dir}
          value={description}
          onChange={setDescription}
          showToolbar
          enableSlashMenu
          minRows={3}
          maxHeight={200}
          placeholder={
            isRtl
              ? 'أضف وصفاً أو ملاحظات... (- لقائمة نقطية، / للأوامر)'
              : "Add description... Type '- ' for bullets or '/' for commands"
          }
        />

        {/* Compact Quick Metadata Grid: Status, Priority, Dates, Tags */}
        <div className="grid grid-cols-2 gap-2">
          <WorkCompactSelect
            dir={dir}
            variant="bordered"
            searchable={false}
            value={status}
            onChange={(val) => setStatus(val as TaskStatus)}
            options={statusOptions}
            placeholder={isRtl ? 'الحالة' : 'Status'}
            ariaLabel={isRtl ? 'الحالة' : 'Status'}
            className="min-h-11 md:min-h-8"
          />

          <WorkCompactSelect
            dir={dir}
            variant="bordered"
            searchable={false}
            value={priority}
            onChange={(val) => setPriority(val as TaskPriority)}
            options={priorityOptions}
            placeholder={isRtl ? 'الأولوية' : 'Priority'}
            ariaLabel={isRtl ? 'الأولوية' : 'Priority'}
            className="min-h-11 md:min-h-8"
          />

          <div className="rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] px-1 flex items-center min-h-11 md:min-h-8">
            <ClickUpDateRangePicker
              startDate={startDate || undefined}
              dueDate={dueDate || undefined}
              onChange={({ startDate: s, dueDate: d }) => {
                setStartDate(s ?? '');
                setDueDate(d ?? '');
              }}
              placeholder={isRtl ? 'التواريخ' : 'Dates'}
              ariaLabel={isRtl ? 'تواريخ المهمة' : 'Task dates'}
              className="w-full max-w-none"
            />
          </div>

          <WorkTagsPopover
            dir={dir}
            value={tags}
            availableTags={availableTags}
            onChange={setTags}
            placeholder={isRtl ? 'الوسوم' : 'Tags'}
            className="min-h-11 md:min-h-8"
          />
        </div>

        {/* Collapsible Optional Built-In Fields (no dynamic Custom Fields engine) */}
        <div className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowExtra((v) => !v)}
            aria-expanded={showExtra}
            className="flex min-h-11 md:min-h-9 w-full items-center justify-between gap-2 px-3 py-2 text-start text-xs font-bold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <span>{isRtl ? 'حقول إضافية (اختياري)' : 'More fields (optional)'}</span>
              {optionalFilledCount > 0 && (
                <span className="rounded-md bg-[var(--cu-accent-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--cu-accent)] tabular-nums">
                  {optionalFilledCount}
                </span>
              )}
            </span>
            <ChevronDown
              className={cn(
                'w-3.5 h-3.5 text-[var(--cu-text-muted)] transition-transform',
                showExtra && 'rotate-180'
              )}
            />
          </button>

          {showExtra && (
            <div className="space-y-3 border-t border-[var(--cu-border)] p-3">
              {/* Estimate */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-[var(--cu-text-muted)]">
                  {isRtl ? 'المدة المتوقعة (دقائق)' : 'Estimate (minutes)'}
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Input
                    type="number"
                    min={5}
                    step={5}
                    value={estimatedMinutes}
                    onChange={(e) => setEstimatedMinutes(e.target.value ? Number(e.target.value) : '')}
                    placeholder="25"
                    className="w-20 min-h-10 md:min-h-8 md:h-8 bg-[var(--cu-bg-input)] font-mono text-xs"
                  />
                  {ESTIMATE_PRESETS.map((preset) => {
                    const active = estimatedMinutes === preset.value;
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => setEstimatedMinutes(preset.value)}
                        className={cn(
                          'min-h-10 md:min-h-8 md:h-8 px-2.5 rounded-md border text-[11px] font-bold cursor-pointer transition-colors',
                          active
                            ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                            : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
                        )}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scheduled Time */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--cu-text-muted)] flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>{isRtl ? 'وقت التنفيذ' : 'Scheduled time'}</span>
                </label>
                <WorkCompactSelect
                  dir={dir}
                  variant="bordered"
                  value={scheduledTime}
                  onChange={setScheduledTime}
                  options={TIME_SLOTS}
                  emptyLabel={isRtl ? 'بدون وقت محدد' : 'No specific time'}
                  placeholder={isRtl ? 'اختر الوقت' : 'Pick time'}
                  ariaLabel={isRtl ? 'وقت التنفيذ' : 'Scheduled time'}
                  className="min-h-11 md:min-h-8"
                />
              </div>

              {/* Recurring */}
              <div className="p-2.5 rounded-lg bg-[var(--cu-bg-app)] border border-[var(--cu-border)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--cu-text-primary)] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-warning-text" />
                    <span>{isRtl ? 'مهمة متكررة دورياً' : 'Recurring task'}</span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isRecurring}
                    aria-label="Toggle recurring task"
                    onClick={() => setIsRecurring((prev) => !prev)}
                    className={cn(
                      'w-11 h-6 md:w-9 md:h-5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center',
                      isRecurring ? 'bg-[var(--cu-accent)] justify-end' : 'bg-[var(--cu-border-strong)] justify-start'
                    )}
                  >
                    <span className="w-5 h-5 md:w-4 md:h-4 rounded-full bg-white shadow-xs block" />
                  </button>
                </div>
                {isRecurring && (
                  <FormSegmentedControl
                    options={RECURRENCE_OPTIONS}
                    value={recurrenceRule}
                    onChange={setRecurrenceRule}
                    columns={3}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </form>
    </ResponsiveOverlay>
  );
};
