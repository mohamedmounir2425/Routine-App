import React, { useState, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { db } from '../../../db/database';
import { LifeTask, LifeSpaceId, TaskPriority, GoalPlan, LifeProject } from '../../../types';
import { saveSpaceTask } from '../spaceTaskService';
import { LIFE_SPACES_CONFIG } from '../../../config/spacesConfig';
import { useTranslation } from '../../../i18n';
import { getLocalDateString } from '../../../utils/dateUtils';
import { PlanningDialog } from '../../../components/common/PlanningDialog';
import { getLocalTimeString } from '../../../utils/dateUtils';

interface TodayQuickAddModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTaskCreated: (task: LifeTask) => void | Promise<void>;
  initialTask?: LifeTask | null;
  initialSpace?: LifeSpaceId;
}

export const TodayQuickAddModal: React.FC<TodayQuickAddModalProps> = ({
  isOpen,
  onClose,
  onTaskCreated,
  initialTask,
  initialSpace = 'work',
}) => {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [spaceId, setSpaceId] = useState<LifeSpaceId>('work');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [scheduledTime, setScheduledTime] = useState('');
  const [planId, setPlanId] = useState<string>('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [activePlans, setActivePlans] = useState<GoalPlan[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [dueDate, setDueDate] = useState(getLocalDateString);
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [commitment, setCommitment] = useState<NonNullable<LifeTask['commitment']>>('should');
  const [deadline, setDeadline] = useState('');
  const [goalImpact, setGoalImpact] = useState<NonNullable<LifeTask['goalImpact']>>('medium');
  const [dependencyIds, setDependencyIds] = useState<string[]>([]);
  const [otherTasks, setOtherTasks] = useState<LifeTask[]>([]);
  const [unblocked, setUnblocked] = useState(false);
  const [waitingOn, setWaitingOn] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [projectId, setProjectId] = useState('');
  const [projects, setProjects] = useState<LifeProject[]>([]);
  const [recurrenceRule, setRecurrenceRule] = useState<NonNullable<LifeTask['recurrenceRule']>>('daily');
  const [revealInToday, setRevealInToday] = useState(true);
  const [showExtra, setShowExtra] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setShowExtra(false);
      setTitle(initialTask?.title || '');
      setSpaceId(initialTask?.spaceId || initialSpace);
      setPriority(initialTask?.priority || 'medium');
      setScheduledTime(initialTask?.scheduledTime || '');
      setPlanId(initialTask?.planId || '');
      setIsRecurring(initialTask?.isRecurring || false);
      setDueDate(initialTask?.dueDate || getLocalDateString());
      setEstimatedMinutes(initialTask?.estimatedMinutes?.toString() || '');
      setError('');
      setCommitment(initialTask?.commitment || 'should');
      const delivery = initialTask?.deadlineAt ? new Date(initialTask.deadlineAt) : undefined;
      setDeadline(delivery && Number.isFinite(delivery.getTime()) ? `${getLocalDateString(delivery)}T${getLocalTimeString(delivery)}` : '');
      setGoalImpact(initialTask?.goalImpact || 'medium');
      setDependencyIds(initialTask?.dependsOnTaskIds || []);
      setUnblocked(false);
      setWaitingOn(initialTask?.waitingContext?.waitingOn || '');
      setFollowUpDate(initialTask?.waitingContext?.followUpDate || '');
      setProjectId(initialTask?.projectId || '');
      setRecurrenceRule(initialTask?.recurrenceRule || 'daily');
      setRevealInToday(true);
      db.projects.toArray().then(setProjects).catch(() => setError('تعذر تحميل المشروعات.'));
      db.tasks.toArray().then(tasks => setOtherTasks(tasks.filter(task => task.id !== initialTask?.id && !task.isCompleted))).catch(() => setError('تعذر تحميل المهام المرتبطة.'));
      db.plans.toArray().then((plans) => {
        setActivePlans(plans.filter((p) => p.status === 'active' || p.id === initialTask?.planId));
      }).catch(() => setError('تعذر تحميل الخطط. أعد فتح النافذة.'));
    }
  }, [isOpen, initialTask, initialSpace]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setError('');
    try {
      const current = initialTask ? await db.tasks.get(initialTask.id) : undefined;
      if (initialTask && !current) throw new Error('Task no longer exists');
      const newTask: LifeTask = {
        ...current,
        id: initialTask?.id || `task-${crypto.randomUUID()}`,
        title: title.trim(),
        spaceId,
        priority,
        scheduledTime: scheduledTime ? scheduledTime : undefined,
        planId: planId || undefined,
        projectId: projectId || undefined,
        milestoneId: current?.planId === planId ? current?.milestoneId : undefined,
        commitment,
        deadlineAt: deadline ? new Date(deadline).toISOString() : undefined,
        goalImpact,
        dependsOnTaskIds: dependencyIds,
        status: current?.status === 'WAITING' && unblocked ? 'TODO' : current?.status,
        waitingContext: current?.status === 'WAITING' ? (unblocked ? undefined : { ...current.waitingContext, waitingOn, followUpDate: followUpDate || undefined }) : current?.waitingContext,
        isRecurring,
        recurrenceRule: isRecurring ? recurrenceRule : undefined,
        dueDate: dueDate || getLocalDateString(),
        estimatedMinutes: estimatedMinutes ? Number(estimatedMinutes) : undefined,
        isCompleted: current?.isCompleted || false,
        createdAt: current?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const savedTask = await saveSpaceTask(newTask, { revealInToday });
      await onTaskCreated(savedTask);
      onClose();
      // Reset form
      setTitle('');
      setScheduledTime('');
      setPlanId('');
      setIsRecurring(false);
    } catch (err) {
      console.error('Failed to create quick task:', err);
      setError(err instanceof Error ? err.message : 'تعذر حفظ المهمة. حاول مرة أخرى.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const optionalFilledCount = [
    planId,
    projectId,
    scheduledTime,
    deadline,
    isRecurring ? '1' : '',
    dependencyIds.length > 0 ? String(dependencyIds.length) : '',
    goalImpact !== 'medium' ? goalImpact : '',
  ].filter(Boolean).length;

  return (
    <PlanningDialog open={isOpen} onOpenChange={open => { if (!open && !isSubmitting) onClose(); }} title={initialTask ? 'تعديل المهمة وتنظيم موعدها' : 'إضافة مهمة ليومك'} description="حدد المهمة وموعدها. لو مينفعش تتأجل، اختارها كالتزام أساسي أو حدد موعد تسليم ثابت.">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <p role="alert" className="text-sm text-danger-text font-bold">{error}</p>}
        <fieldset disabled={isSubmitting} className="space-y-4 min-w-0">
          {/* Task Title (Essential Top) */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary">
              <span>عنوان المهمة</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
            </label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="ما الذي تريد إنجازه اليوم؟"
              className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-bg-subtle border border-border-default text-xs font-bold text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
            />
          </div>

          {/* Compact Space Selector Strip */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-text-secondary block">المساحة</label>
            <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5" role="group" aria-label="مساحة المهمة">
              {LIFE_SPACES_CONFIG.map(space => (
                <button
                  key={space.id}
                  type="button"
                  aria-pressed={spaceId === space.id}
                  onClick={() => { setSpaceId(space.id); setProjectId(''); }}
                  className={cn(
                    'snap-start shrink-0 min-h-10 px-3 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap',
                    spaceId === space.id
                      ? 'border-space-border text-space-text bg-space-soft shadow-2xs'
                      : 'border-border-default text-text-muted bg-bg-subtle hover:text-text-primary'
                  )}
                >
                  <span className="text-sm">{space.icon}</span>
                  <span>{t(space.titleKey as Parameters<typeof t>[0])}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Compact 2-Column Date & Duration */}
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-bold text-text-secondary space-y-1.5 block">
              <span>التاريخ</span>
              <input type="date" required value={dueDate} onChange={e => setDueDate(e.target.value)} className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-subtle border border-border-default text-xs font-medium text-text-primary focus:outline-none focus:border-space-primary" />
            </label>
            <label className="text-xs font-bold text-text-secondary space-y-1.5 block">
              <span>المدة (د)</span>
              <input type="number" min="1" max="1440" step="1" value={estimatedMinutes} onChange={e => setEstimatedMinutes(e.target.value)} placeholder="30" className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-subtle border border-border-default text-xs font-medium text-text-primary focus:outline-none focus:border-space-primary" />
            </label>
          </div>

          {/* Compact 2-Column Priority & Commitment */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-text-secondary block">الأولوية</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-subtle border border-border-default text-xs font-bold text-text-primary focus:outline-none focus:border-space-primary"
              >
                <option value="high">🔥 عالية</option>
                <option value="medium">⚡ متوسطة</option>
                <option value="low">🌱 منخفضة</option>
              </select>
            </div>
            <label className="planning-field">
              <span>الالتزام</span>
              <select value={commitment} onChange={e => setCommitment(e.target.value as NonNullable<LifeTask['commitment']>)}>
                <option value="must">ضروري النهارده</option>
                <option value="should">مهم وقابل للتعديل</option>
                <option value="could">مرن حسب وقتي</option>
              </select>
            </label>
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
                {/* Plan & Project */}
                {((spaceId === 'plans' || activePlans.length > 0) || (spaceId === 'work' || spaceId === 'home')) && (
                  <div className={cn('grid gap-3', (spaceId === 'plans' || activePlans.length > 0) && (spaceId === 'work' || spaceId === 'home') ? 'grid-cols-2' : 'grid-cols-1')}>
                    {(spaceId === 'plans' || activePlans.length > 0) && (
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-text-secondary block">الخطة</label>
                        <select
                          value={planId}
                          onChange={(e) => setPlanId(e.target.value)}
                          className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-surface border border-border-default text-xs font-bold text-text-primary focus:outline-none focus:border-space-primary"
                        >
                          <option value="">بدون ربط بهدف</option>
                          {activePlans.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    {(spaceId === 'work' || spaceId === 'home') && (
                      <label className="planning-field">
                        <span>المشروع</span>
                        <select value={projectId} onChange={e => setProjectId(e.target.value)}>
                          <option value="">بدون مشروع</option>
                          {projects.filter(project => (project.spaceId || 'home') === spaceId && (project.status !== 'completed' || project.id === projectId)).map(project => (
                            <option key={project.id} value={project.id}>{project.title}</option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                )}

                {/* Specific Time & Fixed Deadline */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-secondary block">وقت محدد</label>
                    <input
                      type="time"
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-surface border border-border-default text-xs font-mono font-bold text-text-primary focus:outline-none focus:border-space-primary"
                    />
                  </div>
                  <label className="planning-field">
                    <span>موعد تسليم ثابت</span>
                    <input type="datetime-local" value={deadline} onChange={e => setDeadline(e.target.value)} />
                  </label>
                </div>

                {/* Waiting / Impact / Dependencies */}
                <div className="space-y-3 rounded-xl border border-border-default bg-bg-surface p-3">
                  {initialTask?.status === 'WAITING' && (
                    <div className="space-y-3">
                      <label className="flex items-center gap-2 min-h-9 text-xs font-bold text-text-primary">
                        <input type="checkbox" className="w-4 h-4 accent-space-primary" checked={unblocked} onChange={e => setUnblocked(e.target.checked)} />
                        الرد وصل والمهمة جاهزة للعمل
                      </label>
                      {!unblocked && (
                        <div className="grid grid-cols-2 gap-3">
                          <label className="planning-field"><span>مستني رد من مين؟</span><input value={waitingOn} onChange={e => setWaitingOn(e.target.value)} /></label>
                          <label className="planning-field"><span>موعد المتابعة</span><input type="date" value={followUpDate} onChange={e => setFollowUpDate(e.target.value)} /></label>
                        </div>
                      )}
                    </div>
                  )}
                  <label className="planning-field">
                    <span>تأثيرها على هدفك</span>
                    <select value={goalImpact} onChange={e => setGoalImpact(e.target.value as NonNullable<LifeTask['goalImpact']>)}>
                      <option value="high">خطوة مؤثرة</option>
                      <option value="medium">تقدم عادي</option>
                      <option value="low">مهمة بسيطة</option>
                    </select>
                  </label>
                  <label className="planning-field">
                    <span>مهام لازم تخلص قبلها</span>
                    <select multiple value={dependencyIds} onChange={e => setDependencyIds(Array.from(e.target.selectedOptions).map(option => option.value))}>
                      {otherTasks.map(task => <option key={task.id} value={task.id}>{task.title}</option>)}
                    </select>
                    <small>استخدم Ctrl أو Cmd للاختيار المتعدد.</small>
                  </label>
                  {!!dependencyIds.length && <button type="button" className="today-secondary" onClick={() => setDependencyIds([])}>مسح المهام السابقة</button>}
                </div>

                {/* Recurring Toggle */}
                <div className="space-y-2.5 rounded-xl border border-border-default bg-bg-surface p-3">
                  <label className="flex items-center justify-between gap-2.5 cursor-pointer min-h-9">
                    <span className="text-xs text-text-primary font-bold">مهمة متكررة</span>
                    <input
                      type="checkbox"
                      checked={isRecurring}
                      onChange={(e) => setIsRecurring(e.target.checked)}
                      className="w-5 h-5 rounded accent-space-primary cursor-pointer"
                    />
                  </label>
                  {isRecurring && (
                    <label className="planning-field">
                      <span>التكرار</span>
                      <select value={recurrenceRule} onChange={e => setRecurrenceRule(e.target.value as NonNullable<LifeTask['recurrenceRule']>)}>
                        <option value="daily">كل يوم</option>
                        <option value="weekdays">الاثنين إلى الجمعة</option>
                        <option value="weekly">أسبوعيًا في نفس يوم تاريخ البداية</option>
                      </select>
                    </label>
                  )}
                </div>

                <label className="flex items-start gap-2.5 text-xs text-text-secondary cursor-pointer">
                  <input type="checkbox" className="w-5 h-5 mt-0.5 rounded accent-space-primary shrink-0 cursor-pointer" checked={revealInToday} onChange={e => setRevealInToday(e.target.checked)} />
                  <span>فعّل المساحة واظهر مهامها في Today بعد الحفظ. المهمة المستقبلية هتظهر في يومها.</span>
                </label>
              </div>
            )}
          </div>

          {/* Submit Button */}
          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 px-4 py-2 rounded-xl bg-bg-subtle hover:bg-bg-surface-elevated border border-border-default text-text-secondary font-bold text-xs cursor-pointer transition-colors"
            >
              إلغاء
            </button>

            <button
              type="submit"
              disabled={isSubmitting || !title.trim()}
              className="min-h-11 px-5 py-2 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg font-black text-xs cursor-pointer transition-all shadow-lg disabled:opacity-50"
            >
              {isSubmitting ? 'جاري الحفظ...' : initialTask ? 'حفظ التعديلات' : 'إضافة المهمة'}
            </button>
          </div>
        </fieldset>
        </form>
    </PlanningDialog>
  );
};
