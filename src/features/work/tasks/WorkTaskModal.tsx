import React, { useState, useEffect } from 'react';
import { Calendar, ChevronDown, Clock, Sparkles, Folder } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { LifeTask, TaskPriority, HomeProject } from '../../../types';
import { saveTask } from '../../../db/taskQueries';
import { Modal } from '../../../components/common/Modal';

interface WorkTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTaskSaved: () => void;
  initialTask?: LifeTask | null;
  workProjects?: HomeProject[];
}

export const WorkTaskModal: React.FC<WorkTaskModalProps> = ({
  isOpen,
  onClose,
  onTaskSaved,
  initialTask,
  workProjects = [],
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState<number | ''>(25);
  const [projectId, setProjectId] = useState<string>('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceRule, setRecurrenceRule] = useState<'daily' | 'weekdays' | 'weekly'>('daily');
  const [showExtra, setShowExtra] = useState(false);

  useEffect(() => {
    setShowExtra(false);
    if (initialTask) {
      setTitle(initialTask.title);
      setDescription(initialTask.description || '');
      setPriority(initialTask.priority);
      setDueDate(initialTask.dueDate || '');
      setScheduledTime(initialTask.scheduledTime || '');
      setEstimatedMinutes(initialTask.estimatedMinutes || 25);
      setProjectId(initialTask.projectId || '');
      setIsRecurring(!!initialTask.isRecurring);
      setRecurrenceRule(initialTask.recurrenceRule || 'daily');
    } else {
      setTitle('');
      setDescription('');
      setPriority('medium');
      setDueDate(new Date().toISOString().split('T')[0]);
      setScheduledTime('');
      setEstimatedMinutes(25);
      setProjectId('');
      setIsRecurring(false);
      setRecurrenceRule('daily');
    }
  }, [initialTask, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const taskToSave: LifeTask = {
      id: initialTask?.id || `task_work_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      spaceId: 'work',
      title: title.trim(),
      description: description.trim() || undefined,
      priority,
      dueDate: dueDate || undefined,
      scheduledTime: scheduledTime || undefined,
      estimatedMinutes: typeof estimatedMinutes === 'number' ? estimatedMinutes : undefined,
      projectId: projectId || undefined,
      sourceType: projectId ? 'project' : 'manual',
      isRecurring,
      recurrenceRule: isRecurring ? recurrenceRule : undefined,
      isCompleted: initialTask ? initialTask.isCompleted : false,
      completedAt: initialTask?.completedAt,
      recurringCompletionDates: initialTask?.recurringCompletionDates,
      createdAt: initialTask?.createdAt || new Date().toISOString(),
    };

    await saveTask(taskToSave);
    onTaskSaved();
    onClose();
  };

  const optionalFilledCount = [
    description.trim(),
    scheduledTime,
    projectId,
    isRecurring ? '1' : '',
  ].filter(Boolean).length;

  const modalTitle = (
    <div className="flex items-center gap-2">
      <span className="text-xl">💼</span>
      <span className="font-['Tajawal'] font-black">
        {initialTask ? 'تعديل مهمة عمل' : 'إضافة مهمة عمل جديدة'}
      </span>
    </div>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={modalTitle} maxWidth="max-w-lg">
      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
          {/* Title */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
              <span>عنوان المهمة</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: مراجعة العرض التقديمي للعميل"
              className="w-full min-h-11 px-4 py-2.5 rounded-xl bg-bg-subtle border border-border-default text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
            />
          </div>

          {/* Compact Single-Row Segmented Priority */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
              الأولوية
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-border-default p-1 bg-bg-subtle text-xs font-bold">
              <button
                type="button"
                onClick={() => setPriority('high')}
                className={cn(
                  'min-h-[40px] rounded-lg px-2 transition-all cursor-pointer border whitespace-nowrap',
                  priority === 'high'
                    ? 'bg-danger-soft text-danger-text border-danger-border shadow-2xs'
                    : 'border-transparent text-text-muted hover:text-text-primary'
                )}
              >
                عالية 🔴
              </button>
              <button
                type="button"
                onClick={() => setPriority('medium')}
                className={cn(
                  'min-h-[40px] rounded-lg px-2 transition-all cursor-pointer border whitespace-nowrap',
                  priority === 'medium'
                    ? 'bg-warning-soft text-warning-text border-warning-border shadow-2xs'
                    : 'border-transparent text-text-muted hover:text-text-primary'
                )}
              >
                متوسطة 🟡
              </button>
              <button
                type="button"
                onClick={() => setPriority('low')}
                className={cn(
                  'min-h-[40px] rounded-lg px-2 transition-all cursor-pointer border whitespace-nowrap',
                  priority === 'low'
                    ? 'bg-bg-surface text-text-primary border-border-strong shadow-2xs'
                    : 'border-transparent text-text-muted hover:text-text-primary'
                )}
              >
                منخفضة ⚪
              </button>
            </div>
          </div>

          {/* Compact 2-Column Due Date & Duration */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal'] flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-space-text" />
                <span>تاريخ الاستحقاق</span>
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-subtle border border-border-default text-xs text-text-primary focus:outline-none focus:border-space-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
                المدة (د)
              </label>
              <input
                type="number"
                min="5"
                step="5"
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(Number(e.target.value) || '')}
                placeholder="25"
                className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-subtle border border-border-default text-xs text-text-primary focus:outline-none focus:border-space-primary"
              />
            </div>
          </div>

          {/* Collapsible Optional Details */}
          <div className="overflow-hidden rounded-2xl border border-border-default bg-bg-subtle/50">
            <button
              type="button"
              onClick={() => setShowExtra(v => !v)}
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
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="نقاط إضافية للمهمة..."
                    className="w-full px-4 py-2.5 rounded-xl bg-bg-surface border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary resize-none"
                  />
                </div>

                {/* Scheduled Time & Project Link */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal'] flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-space-text" />
                      <span>وقت التنفيذ</span>
                    </label>
                    <input
                      type="time"
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      placeholder="10:00"
                      className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-surface border border-border-default text-xs text-text-primary focus:outline-none focus:border-space-primary"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal'] flex items-center gap-1.5">
                      <Folder className="w-3.5 h-3.5 text-space-text" />
                      <span>ربط بمشروع</span>
                    </label>
                    <select
                      value={projectId}
                      onChange={(e) => setProjectId(e.target.value)}
                      className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-surface border border-border-default text-xs text-text-primary focus:outline-none focus:border-space-primary cursor-pointer"
                    >
                      <option value="">بدون مشروع</option>
                      {workProjects.map((proj) => (
                        <option key={proj.id} value={proj.id}>
                          {proj.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Recurring Option */}
                <div className="p-3.5 rounded-xl bg-bg-surface border border-border-default space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-text-primary font-['Tajawal'] flex items-center gap-1.5 cursor-pointer">
                      <Sparkles className="w-3.5 h-3.5 text-warning-text" />
                      <span>مهمة عمل متكررة دورياً</span>
                    </label>
                    <input
                      type="checkbox"
                      checked={isRecurring}
                      onChange={(e) => setIsRecurring(e.target.checked)}
                      className="w-5 h-5 rounded accent-space-primary cursor-pointer"
                    />
                  </div>

                  {isRecurring && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-subtle text-xs">
                      <span className="text-text-muted font-medium">نمط التكرار:</span>
                      <select
                        value={recurrenceRule}
                        onChange={(e) => setRecurrenceRule(e.target.value as any)}
                        className="min-h-11 px-3 py-1.5 rounded-lg bg-bg-subtle border border-border-default text-xs text-space-text focus:outline-none focus:border-space-primary"
                      >
                        <option value="daily">يومياً</option>
                        <option value="weekdays">أيام العمل (الأحد - الخميس)</option>
                        <option value="weekly">أسبوعياً</option>
                      </select>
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
