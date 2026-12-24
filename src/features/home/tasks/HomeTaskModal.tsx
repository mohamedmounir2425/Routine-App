import { HomePanel } from '../components/HomeLayouts';
import { HomeButton } from '../components/HomeButton';
import { Checkbox as HomeCheckbox } from 'antd';
import { HomeInput as HomeTextField, HomeTextArea } from '../components/HomeInputs';
import { HomeSelect } from '../HomeSelect';
import React, { useState, useEffect } from 'react';
import { Calendar, ChevronDown, Clock, Sparkles, Folder, ShoppingCart, Bookmark } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { LifeTask, TaskPriority, HomeProject } from '../../../types';
import { saveTask } from '../../../db/taskQueries';
import { parseShoppingTitle } from './HomeTasksView';
import { HomeWorkflowDialog } from '../HomeWorkflowDialog';

interface HomeTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTaskSaved: () => void;
  initialTask?: LifeTask | null;
  homeProjects?: HomeProject[];
  defaultCategory?: 'general' | 'shopping' | 'maintenance';
}

export const HomeTaskModal: React.FC<HomeTaskModalProps> = ({
  isOpen,
  onClose,
  onTaskSaved,
  initialTask,
  homeProjects = [],
  defaultCategory,
}) => {
  const [title, setTitle] = useState('');
  const [shoppingQty, setShoppingQty] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState<number | ''>(15);
  const [projectId, setProjectId] = useState<string>('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceRule, setRecurrenceRule] = useState<'daily' | 'weekdays' | 'weekly'>('daily');
  const [isShopping, setIsShopping] = useState(false);
  const [isSomeday, setIsSomeday] = useState(false);
  const [reviewDate, setReviewDate] = useState('');
  const [taskCategory, setTaskCategory] = useState<'general' | 'maintenance'>('general');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showExtra, setShowExtra] = useState(false);

  useEffect(() => {
    setError('');
    setShowExtra(false);
    if (initialTask) {
      if (initialTask.title.startsWith('🛒') || (initialTask.description || '').includes('مشتريات') || defaultCategory === 'shopping') {
        const parsed = parseShoppingTitle(initialTask.title);
        setTitle(parsed.name);
        setShoppingQty(parsed.quantity);
        setIsShopping(true);
      } else {
        setTitle(initialTask.title);
        setShoppingQty('');
        setIsShopping(false);
      }
      setDescription(initialTask.description || '');
      setPriority(initialTask.priority);
      setDueDate(initialTask.dueDate || '');
      setScheduledTime(initialTask.scheduledTime || '');
      setEstimatedMinutes(initialTask.estimatedMinutes ?? 15);
      setProjectId(initialTask.projectId || '');
      setIsRecurring(!!initialTask.isRecurring);
      setRecurrenceRule(initialTask.recurrenceRule || 'daily');
      setIsSomeday(Boolean(initialTask.isSomeday));
      setReviewDate(initialTask.reviewDate || '');
      setTaskCategory(initialTask.taskCategory === 'maintenance' ? 'maintenance' : 'general');
    } else {
      setTitle('');
      setShoppingQty('');
      setDescription('');
      setPriority('medium');
      setDueDate('');
      setScheduledTime('');
      setEstimatedMinutes(15);
      setProjectId('');
      setIsRecurring(false);
      setRecurrenceRule('daily');
      setIsShopping(defaultCategory === 'shopping');
      setIsSomeday(false);
      setReviewDate('');
      setTaskCategory(defaultCategory === 'maintenance' ? 'maintenance' : 'general');
    }
  }, [initialTask, isOpen, defaultCategory]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;

    let finalTitle = title.trim();
    if (isShopping) {
      const cleanTitle = finalTitle.replace(/^🛒\s*/, '').trim();
      const qtyPart = shoppingQty.trim() ? ` · ${shoppingQty.trim()}` : '';
      finalTitle = `🛒 ${cleanTitle}${qtyPart}`;
    }

    const taskToSave: LifeTask = {
      ...(initialTask ?? {}),
      id: initialTask?.id || `task_home_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      spaceId: 'home',
      title: finalTitle,
      description: description.trim() || undefined,
      priority,
      dueDate: isSomeday ? undefined : (dueDate || undefined),
      scheduledTime: isSomeday ? undefined : (scheduledTime || undefined),
      estimatedMinutes: typeof estimatedMinutes === 'number' && estimatedMinutes > 0 ? estimatedMinutes : undefined,
      projectId: projectId || undefined,
      sourceType: projectId ? 'project' : (isRecurring ? 'routine' : 'manual'),
      isRecurring: isSomeday ? false : isRecurring,
      recurrenceRule: !isSomeday && isRecurring ? recurrenceRule : undefined,
      isSomeday: isShopping ? false : isSomeday,
      reviewDate: !isShopping && reviewDate ? reviewDate : undefined,
      taskCategory: isShopping ? undefined : taskCategory,
      isCompleted: initialTask ? initialTask.isCompleted : false,
      completedAt: initialTask?.completedAt,
      recurringCompletionDates: initialTask?.recurringCompletionDates,
      createdAt: initialTask?.createdAt || new Date().toISOString(),
    };

    setSaving(true); setError('');
    try { await saveTask(taskToSave); onTaskSaved(); onClose(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذر الحفظ. حاول مرة أخرى.'); }
    finally { setSaving(false); }
  };

  const optionalFilledCount = [
    description.trim(),
    projectId,
    reviewDate,
    isSomeday ? '1' : '',
    isRecurring ? '1' : '',
    !isShopping && taskCategory === 'maintenance' ? '1' : '',
  ].filter(Boolean).length;

  const modalTitle = (
    <div className="flex items-center gap-2">
      <span className="text-xl">🏠</span>
      <span className="font-home font-black">
        {initialTask ? 'تعديل مهمة منزلية' : 'إضافة مهمة منزلية جديدة'}
      </span>
    </div>
  );

  return (
    <HomeWorkflowDialog open={isOpen} onClose={() => { if (!saving) onClose(); }} title={initialTask ? "تعديل العنصر" : isShopping ? "إضافة مشتريات" : "إضافة مهمة"}>
      <HomePanel className="home-form-surface p-5 sm:p-6 [.home-modal-content>&]:overflow-y-auto w-full border-0 bg-home-panel font-home text-home-text shadow-none">
        <header className="home-panel-heading !flex !items-start !justify-between !gap-3.5 !mb-3 !w-full [&>div]:flex-1 [&>div]:min-w-0 [&_h2]:!text-[19px] [&_h2]:!font-extrabold [&_h2]:!m-[2px_0_0] [&_h2]:!leading-[1.4] [&_p]:!text-[12px] [&_p]:!text-home-muted [&_p]:!m-[3px_0_0] [&_p]:!leading-[1.5] max-[600.01px]:[&_h2]:text-[21px] [.home-space_&]:!bg-transparent [.home-space_&]:!shadow-none [.home-space_&_h2]:text-[20px]">
          <div>{modalTitle}</div>
          <HomeButton variant="secondary" type="button" className="home-secondary-button inline-flex items-center justify-center gap-2 min-h-11.5 p-[10px_17px] rounded-home-control text-[14px] font-bold no-underline whitespace-nowrap bg-home-raised border border-solid border-home-border text-home-text max-[600.01px]:[.home-list-toolbar_&]:text-[13px]" disabled={saving} onClick={onClose}>إغلاق</HomeButton>
        </header>
        {error && <p className="home-error p-[12px_16px] border border-solid border-home-border rounded-home-control bg-home-error-bg text-home-error-text text-[14px]" role="alert">{error}</p>}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Essential Top: Title (+ Qty when shopping) */}
          {isShopping ? (
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary mb-1.5 font-home">
                  <span>اسم الصنف</span>
                  <span className="font-bold text-danger-base" aria-hidden="true">*</span>
                  <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
                </label>
                <HomeTextField
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="حليب، بيض، أرز…"
                  required
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-text-primary mb-1.5 font-home">
                  الكمية
                </label>
                <HomeTextField
                  type="text"
                  value={shoppingQty}
                  onChange={(e) => setShoppingQty(e.target.value)}
                  placeholder="٢ كيلو"
                  className="w-full"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary mb-1.5 font-home">
                <span>عنوان المهمة</span>
                <span className="font-bold text-danger-base" aria-hidden="true">*</span>
                <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
              </label>
              <HomeTextField
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: كي القميص، تنظيف فلاتر التكييف..."
                required
                className="w-full"
              />
            </div>
          )}

          {/* Compact Single-Row Segmented Priority Selection */}
          <div>
            <label className="block text-xs font-bold text-text-primary mb-1.5 font-home">
              درجة الأهمية
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-border-default bg-bg-subtle p-1">
              <button
                type="button"
                onClick={() => setPriority('high')}
                className={cn(
                  'min-h-[40px] rounded-lg px-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap',
                  priority === 'high'
                    ? 'bg-danger-soft text-danger-text border border-danger-border shadow-2xs'
                    : 'text-text-muted hover:text-text-primary border border-transparent'
                )}
              >
                🔴 عاجلة
              </button>
              <button
                type="button"
                onClick={() => setPriority('medium')}
                className={cn(
                  'min-h-[40px] rounded-lg px-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap',
                  priority === 'medium'
                    ? 'bg-warning-soft text-warning-text border border-warning-border shadow-2xs'
                    : 'text-text-muted hover:text-text-primary border border-transparent'
                )}
              >
                🟡 متوسطة
              </button>
              <button
                type="button"
                onClick={() => setPriority('low')}
                className={cn(
                  'min-h-[40px] rounded-lg px-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap',
                  priority === 'low'
                    ? 'bg-space-soft text-space-text border border-space-border shadow-2xs'
                    : 'text-text-muted hover:text-text-primary border border-transparent'
                )}
              >
                🟢 مرنة
              </button>
            </div>
          </div>

          {/* Compact 2-Column Due Date & Duration */}
          {!isSomeday && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="flex items-center gap-1 text-xs font-bold text-text-primary mb-1.5 font-home">
                  <Calendar className="w-3.5 h-3.5 text-space-text" />
                  <span>تاريخ التنفيذ</span>
                </label>
                <HomeTextField
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full"
                />
              </div>

              <div>
                <label className="flex items-center gap-1 text-xs font-bold text-text-primary mb-1.5 font-home">
                  <Clock className="w-3.5 h-3.5 text-space-text" />
                  <span>المدة (د)</span>
                </label>
                <HomeTextField
                  type="number"
                  min={1}
                  max={1440}
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(e.target.value ? Number(e.target.value) : '')}
                  placeholder="15"
                  className="w-full"
                />
              </div>
            </div>
          )}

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
                  <label className="block text-xs font-bold text-text-primary mb-1.5 font-home">
                    ملاحظات
                  </label>
                  <HomeTextArea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="أضف تفاصيل الماركة، الحجم، أو خطوات إضافية..."
                    rows={2}
                    className="w-full"
                  />
                </div>

                {/* Quick Tag: Shopping */}
                <div className="flex items-center justify-between p-3 rounded-xl bg-bg-surface border border-border-default">
                  <div className="flex items-center gap-2 text-xs text-text-primary font-bold">
                    <ShoppingCart className="w-4 h-4 text-space-text" />
                    <span>تصنيف كمشتريات / مقاضي منزلية</span>
                  </div>
                  <HomeCheckbox
                    aria-label="تصنيف كمشتريات"
                    checked={isShopping}
                    onChange={(e) => setIsShopping(e.target.checked)}
                  />
                </div>

                {!isShopping && (
                  <div className="p-3.5 rounded-xl bg-bg-surface border border-border-default space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs text-text-primary font-bold">
                        <Bookmark className="w-4 h-4 text-space-text" />
                        <span>فكرة مؤجلة / لاحقًا</span>
                      </div>
                      <HomeCheckbox
                        aria-label="فكرة مؤجلة / لاحقًا"
                        checked={isSomeday}
                        onChange={(e) => setIsSomeday(e.target.checked)}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-text-primary mb-1.5 font-home">
                          تصنيف المهمة
                        </label>
                        <HomeSelect
                          value={taskCategory}
                          onChange={(e) => setTaskCategory(e.target.value as 'general' | 'maintenance')}
                          className="w-full"
                        >
                          <option value="general">مهمة عامة</option>
                          <option value="maintenance">صيانة وفحص</option>
                        </HomeSelect>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-text-primary mb-1.5 font-home">
                          تاريخ المراجعة
                        </label>
                        <HomeTextField
                          type="date"
                          value={reviewDate}
                          onChange={(e) => setReviewDate(e.target.value)}
                          className="w-full"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Project Association */}
                {homeProjects.length > 0 && !isShopping && (
                  <div>
                    <label className="flex items-center gap-1 text-xs font-bold text-text-primary mb-1.5 font-home">
                      <Folder className="w-3.5 h-3.5 text-space-text" />
                      <span>ربط بمشروع منزلي</span>
                    </label>
                    <HomeSelect
                      value={projectId}
                      onChange={(e) => setProjectId(e.target.value)}
                      className="w-full"
                    >
                      <option value="">-- بدون مشروع مستقل --</option>
                      {homeProjects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </HomeSelect>
                  </div>
                )}

                {/* Recurring Routine Toggle */}
                {!isShopping && !isSomeday && (
                  <div className="p-3.5 rounded-xl bg-bg-surface border border-border-default space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-space-text" />
                        <span>روتين منزلي متكرر؟</span>
                      </span>
                      <HomeCheckbox
                        aria-label="روتين منزلي متكرر"
                        checked={isRecurring}
                        onChange={(e) => setIsRecurring(e.target.checked)}
                      />
                    </div>

                    {isRecurring && (
                      <div className="grid grid-cols-3 gap-1 rounded-xl border border-border-default bg-bg-subtle p-1">
                        {(
                          [
                            { id: 'daily', label: 'يومياً' },
                            { id: 'weekdays', label: 'أيام العمل' },
                            { id: 'weekly', label: 'أسبوعياً' },
                          ] as const
                        ).map(rule => (
                          <button
                            key={rule.id}
                            type="button"
                            onClick={() => setRecurrenceRule(rule.id)}
                            className={cn(
                              'min-h-[36px] rounded-lg px-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap',
                              recurrenceRule === rule.id
                                ? 'bg-space-soft text-space-text border border-space-border shadow-2xs'
                                : 'text-text-muted hover:text-text-primary border border-transparent'
                            )}
                          >
                            {rule.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-home-border">
            <HomeButton
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-home-muted hover:text-home-text hover:bg-home-raised transition-colors cursor-pointer"
            >
              إلغاء
            </HomeButton>
            <HomeButton variant="primary" type="submit" disabled={saving} className="shrink-0">
              {initialTask ? 'حفظ التعديلات' : 'إضافة المهمة'}
            </HomeButton>
          </div>
        </form>
      </HomePanel>
    </HomeWorkflowDialog>
  );
};
