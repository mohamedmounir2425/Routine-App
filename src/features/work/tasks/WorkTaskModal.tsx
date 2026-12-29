import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronDown, Clock, Folder, Layers, Plus, Sparkles, Star, Tag, X } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { HomeProject, LifeTask, TaskPriority, TaskStatus, Workstream } from '../../../types';
import { saveTask } from '../../../db/taskQueries';
import { Modal } from '../../../components/common/Modal';
import { DatePicker } from '../../../components/ui/date-picker';
import { FormSegmentedControl, FormSelectPicker } from '../../../components/ui/form-primitives';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import { CLICKUP_STATUSES } from '../design/clickupTokens';

interface WorkTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTaskSaved: () => void;
  initialTask?: LifeTask | null;
  workProjects?: HomeProject[];
  workstreams?: Workstream[];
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

const PRIORITY_OPTIONS: Array<{ value: TaskPriority; label: string; activeClass: string }> = [
  {
    value: 'high',
    label: 'عالية 🔴',
    activeClass: 'bg-danger-soft text-danger-text border-danger-border shadow-2xs',
  },
  {
    value: 'medium',
    label: 'متوسطة 🟡',
    activeClass: 'bg-warning-soft text-warning-text border-warning-border shadow-2xs',
  },
  {
    value: 'low',
    label: 'منخفضة ⚪',
    activeClass: 'bg-bg-surface text-text-primary border-border-strong shadow-2xs',
  },
];

const RECURRENCE_OPTIONS: Array<{ value: 'daily' | 'weekdays' | 'weekly'; label: string }> = [
  { value: 'daily', label: 'يومياً' },
  { value: 'weekdays', label: 'أيام العمل' },
  { value: 'weekly', label: 'أسبوعياً' },
];

export const WorkTaskModal: React.FC<WorkTaskModalProps> = ({
  isOpen,
  onClose,
  onTaskSaved,
  initialTask,
  workProjects = [],
  workstreams = [],
  defaultWorkstreamId,
  defaultProjectId,
  defaultStatus,
  defaultDueDate,
  defaultIsFavorite,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('TODO');
  const [dueDate, setDueDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState<number | ''>(25);
  const [workstreamId, setWorkstreamId] = useState<string>('');
  const [projectId, setProjectId] = useState<string>('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceRule, setRecurrenceRule] = useState<'daily' | 'weekdays' | 'weekly'>('daily');
  const [showExtra, setShowExtra] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setShowExtra(false);
    setTagDraft('');
    if (initialTask) {
      const initialProject = initialTask.projectId
        ? workProjects.find((p) => p.id === initialTask.projectId)
        : undefined;
      setTitle(initialTask.title);
      setDescription(initialTask.description || '');
      setPriority(initialTask.priority);
      setStatus(initialTask.status || (initialTask.isCompleted ? 'DONE' : 'TODO'));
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

  const workstreamOptions = useMemo(
    () =>
      workstreams.map((ws) => ({
        value: ws.id,
        label: ws.icon ? `${ws.icon} ${ws.name}` : ws.name,
      })),
    [workstreams]
  );

  const filteredProjectOptions = useMemo(() => {
    const candidates = workstreamId
      ? workProjects.filter((p) => p.workstreamId === workstreamId || !p.workstreamId)
      : workProjects;
    return candidates.map((proj) => ({
      value: proj.id,
      label: proj.title,
    }));
  }, [workProjects, workstreamId]);

  const statusOptions = useMemo(
    () =>
      CLICKUP_STATUSES.map((s) => ({
        value: s.key,
        label: s.labelAr,
      })),
    []
  );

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

  const handleAddTag = () => {
    const trimmed = tagDraft.trim().replace(/^#/, '');
    if (!trimmed) return;
    if (!tags.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      setTags((prev) => [...prev, trimmed]);
    }
    setTagDraft('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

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

    await saveTask(taskToSave);
    onTaskSaved();
    onClose();
  };

  const optionalFilledCount = [
    description.trim(),
    scheduledTime,
    isRecurring ? '1' : '',
  ].filter(Boolean).length;

  const modalTitle = (
    <div className="flex items-center justify-between gap-2 w-full">
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-xl">💼</span>
        <span className="font-['Tajawal'] font-black truncate">
          {initialTask ? 'تعديل مهمة عمل' : 'إضافة مهمة عمل جديدة'}
        </span>
      </div>
      <button
        type="button"
        onClick={() => setIsFavorite((prev) => !prev)}
        aria-label={isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
        aria-pressed={isFavorite}
        className={cn(
          'min-w-9 min-h-9 rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0',
          isFavorite
            ? 'border-amber-500/40 bg-amber-500/15 text-amber-500'
            : 'border-border-default bg-bg-subtle text-text-muted hover:text-amber-500'
        )}
        title={isFavorite ? 'في المفضلة' : 'تمييز كمفضلة'}
      >
        <Star className={cn('w-4 h-4', isFavorite && 'fill-current')} />
      </button>
    </div>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={modalTitle} maxWidth="max-w-lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Title */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
            <span>عنوان المهمة</span>
            <span className="font-bold text-danger-base" aria-hidden="true">*</span>
            <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
          </label>
          <Input
            required
            autoFocus
            dir="auto"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="مثال: مراجعة العرض التقديمي للعميل"
            className="bg-bg-subtle"
          />
        </div>

        {/* Context: Workstream & Project */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {workstreams.length > 0 && (
            <div>
              <label className="text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal'] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-space-text" />
                <span>المساحة (Workstream)</span>
              </label>
              <FormSelectPicker
                value={workstreamId}
                onChange={handleWorkstreamChange}
                options={workstreamOptions}
                emptyLabel="بدون مساحة"
                title="اختر المساحة"
                ariaLabel="اختر المساحة"
              />
            </div>
          )}

          <div className={workstreams.length === 0 ? 'sm:col-span-2' : ''}>
            <label className="text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal'] flex items-center gap-1.5">
              <Folder className="w-3.5 h-3.5 text-space-text" />
              <span>المشروع (List)</span>
            </label>
            <FormSelectPicker
              value={projectId}
              onChange={handleProjectChange}
              options={filteredProjectOptions}
              emptyLabel="بدون مشروع"
              title="اختر المشروع"
              ariaLabel="اختر المشروع"
            />
          </div>
        </div>

        {/* Status & Priority */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div className="sm:col-span-1">
            <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
              الحالة
            </label>
            <FormSelectPicker
              value={status}
              onChange={(val) => setStatus(val as TaskStatus)}
              options={statusOptions}
              title="حالة المهمة"
              ariaLabel="حالة المهمة"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
              الأولوية
            </label>
            <FormSegmentedControl
              options={PRIORITY_OPTIONS}
              value={priority}
              onChange={setPriority}
              columns={3}
            />
          </div>
        </div>

        {/* Due Date & Duration */}
        <div className="space-y-3">
          <div>
            <label className="text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal'] flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-space-text" />
              <span>تاريخ الاستحقاق</span>
            </label>
            <DatePicker
              value={dueDate || null}
              onChange={(next) => setDueDate(next ?? '')}
              placeholder="بدون تاريخ محدد"
              presetContext="schedule"
              ariaLabel="تاريخ الاستحقاق"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
              المدة المتوقعة (دقائق)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="number"
                min={5}
                step={5}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value ? Number(e.target.value) : '')}
                placeholder="25"
                className="w-24 bg-bg-subtle font-mono"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {ESTIMATE_PRESETS.map((preset) => {
                  const active = estimatedMinutes === preset.value;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => setEstimatedMinutes(preset.value)}
                      className={cn(
                        'h-9 px-2.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors',
                        active
                          ? 'border-space-border bg-space-soft text-space-text'
                          : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Tags */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-text-secondary font-['Tajawal'] flex items-center gap-1.5">
            <Tag className="w-3.5 h-3.5 text-space-text" />
            <span>الوسوم (Tags)</span>
          </label>
          <div className="flex items-center gap-2">
            <Input
              dir="auto"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  handleAddTag();
                }
              }}
              placeholder="أضف وسم مثل: frontend, bug..."
              className="flex-1 bg-bg-subtle h-10 text-xs"
            />
            <button
              type="button"
              onClick={handleAddTag}
              className="min-w-10 h-10 px-3 rounded-xl bg-space-soft text-space-text border border-space-border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer hover:opacity-90 shrink-0"
              aria-label="إضافة وسم"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  dir="auto"
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-space-soft border border-space-border text-space-text text-[11px] font-bold"
                >
                  <span>#{tag}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    className="hover:text-danger-text cursor-pointer"
                    aria-label={`إزالة الوسم ${tag}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Collapsible Optional Details */}
        <div className="overflow-hidden rounded-2xl border border-border-default bg-bg-subtle/50">
          <button
            type="button"
            onClick={() => setShowExtra((v) => !v)}
            aria-expanded={showExtra}
            className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-start text-xs font-bold text-text-primary transition-colors hover:bg-bg-subtle cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <span>تفاصيل إضافية (اختياري)</span>
              {optionalFilledCount > 0 && (
                <span className="rounded-full bg-space-soft px-2 py-0.5 text-[10px] font-bold text-space-text tabular-nums">
                  {optionalFilledCount}
                </span>
              )}
            </span>
            <ChevronDown
              className={cn(
                'size-4 text-text-muted transition-transform duration-200',
                showExtra && 'rotate-180'
              )}
            />
          </button>

          {showExtra && (
            <div className="space-y-3.5 border-t border-border-default p-4">
              {/* Description */}
              <div>
                <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
                  تفاصيل أو ملاحظات
                </label>
                <Textarea
                  rows={2}
                  dir="auto"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="نقاط إضافية للمهمة..."
                  className="text-xs min-h-[72px] resize-none"
                />
              </div>

              {/* Scheduled Time */}
              <div>
                <label className="text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal'] flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-space-text" />
                  <span>وقت التنفيذ</span>
                </label>
                <FormSelectPicker
                  value={scheduledTime}
                  onChange={setScheduledTime}
                  options={TIME_SLOTS}
                  emptyLabel="بدون وقت محدد"
                  title="اختر وقت التنفيذ"
                  ariaLabel="وقت التنفيذ"
                />
              </div>

              {/* Recurring Option */}
              <div className="p-3.5 rounded-xl bg-bg-surface border border-border-default space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-text-primary font-['Tajawal'] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-warning-text" />
                    <span>مهمة عمل متكررة دورياً</span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isRecurring}
                    aria-label="تفعيل تكرار المهمة"
                    onClick={() => setIsRecurring((prev) => !prev)}
                    className={cn(
                      'w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center',
                      isRecurring ? 'bg-space-primary justify-end' : 'bg-border-strong justify-start'
                    )}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                  </button>
                </div>

                {isRecurring && (
                  <div className="pt-2 border-t border-border-subtle space-y-1.5">
                    <span className="text-[11px] text-text-muted font-medium block">نمط التكرار:</span>
                    <FormSegmentedControl
                      options={RECURRENCE_OPTIONS}
                      value={recurrenceRule}
                      onChange={setRecurrenceRule}
                      columns={3}
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Actions (Sticky Footer) */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border-default sticky bottom-0 bg-bg-surface-elevated/95 backdrop-blur-md -mx-4 sm:-mx-6 -mb-4 sm:-mb-6 p-4 sm:p-5 shrink-0 z-[var(--z-sticky)]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-4 py-2 rounded-xl text-xs font-bold text-text-secondary hover:text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            className="min-h-11 px-5 py-2.5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black shadow-lg hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
          >
            {initialTask ? 'حفظ التعديلات' : 'إضافة المهمة'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
