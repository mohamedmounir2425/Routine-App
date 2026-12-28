import { HomePanel } from '../components/HomeLayouts';
import { HomeButton } from '../components/HomeButton';
import { HomeSelect } from '../HomeSelect';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import React, { useState, useEffect } from 'react';
import { Calendar, Clock, Flag, Sparkles, Folder, ShoppingCart, Bookmark, StickyNote, Tag } from 'lucide-react';
import { DatePicker } from '../../../components/ui/date-picker';
import {
  DurationPickerField,
  HomeFocusSection,
  HomeSectionLauncher,
  HomeSegmentedControl,
  HomeSummaryPill,
  HomeToggleCard,
  formatDurationLabel,
  useFormFocusSection,
} from '../components/HomeFormPrimitives';
import { LifeTask, TaskPriority, HomeProject } from '../../../types';
import { saveTask } from '../../../db/taskQueries';
import { parseShoppingTitle } from './HomeTasksView';
import { HomeWorkflowDialog } from '../HomeWorkflowDialog';
import { ConfirmOverlay } from '../../../components/ui/ResponsiveOverlay';

interface HomeTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTaskSaved: () => void;
  initialTask?: LifeTask | null;
  homeProjects?: HomeProject[];
  defaultCategory?: 'general' | 'shopping' | 'maintenance';
  onSaveTaskOverride?: (task: LifeTask) => Promise<void>;
}

export const HomeTaskModal: React.FC<HomeTaskModalProps> = ({
  isOpen,
  onClose,
  onTaskSaved,
  initialTask,
  homeProjects = [],
  defaultCategory,
  onSaveTaskOverride,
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
  const focus = useFormFocusSection<'priority' | 'schedule' | 'repeat' | 'class' | 'notes'>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    setError('');
    setConfirmDiscard(false);
    focus.resetFocus(null);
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

    const nextDue = isSomeday ? undefined : (dueDate || undefined);
    const prevDue = initialTask?.dueDate;
    const dueChanged = prevDue !== nextDue;

    const taskToSave: LifeTask = {
      ...(initialTask ?? {}),
      id: initialTask?.id || `task_home_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      spaceId: 'home',
      title: finalTitle,
      description: description.trim() || undefined,
      priority,
      dueDate: nextDue,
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
      updatedAt: new Date().toISOString(),
    };

    if (isSomeday) {
      taskToSave.startDate = undefined;
      taskToSave.dueDate = undefined;
      taskToSave.startAt = undefined;
      taskToSave.endAt = undefined;
    } else if (dueChanged) {
      if (!initialTask?.startDate || initialTask.startDate === prevDue) {
        taskToSave.startDate = nextDue;
      } else if (nextDue && initialTask.startDate > nextDue) {
        taskToSave.startDate = nextDue;
      }
      if (initialTask && initialTask.isAllDay === false) {
        taskToSave.isAllDay = true;
        taskToSave.startAt = undefined;
        taskToSave.endAt = undefined;
        taskToSave.scheduledTime = undefined;
      }
    }

    setSaving(true); setError('');
    try {
      if (onSaveTaskOverride) await onSaveTaskOverride(taskToSave);
      else await saveTask(taskToSave);
      onTaskSaved();
      onClose();
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذر الحفظ. حاول مرة أخرى.'); }
    finally { setSaving(false); }
  };

  const modalTitle = (
    <div className="flex items-center gap-2">
      <span className="text-xl">🏠</span>
      <span className="font-home font-black">
        {initialTask ? 'تعديل مهمة منزلية' : 'إضافة مهمة منزلية جديدة'}
      </span>
    </div>
  );

  const initialParsed = initialTask
    ? parseShoppingTitle(initialTask.title)
    : { name: '', quantity: '' };
  const initialIsShopping = initialTask
    ? initialTask.title.startsWith('🛒') || (initialTask.description || '').includes('مشتريات') || defaultCategory === 'shopping'
    : defaultCategory === 'shopping';
  const dirty = initialTask
    ? (
        title !== (initialIsShopping ? initialParsed.name : initialTask.title) ||
        shoppingQty !== (initialIsShopping ? initialParsed.quantity : '') ||
        description !== (initialTask.description || '') ||
        priority !== initialTask.priority ||
        dueDate !== (initialTask.dueDate || '') ||
        projectId !== (initialTask.projectId || '') ||
        isRecurring !== Boolean(initialTask.isRecurring) ||
        isSomeday !== Boolean(initialTask.isSomeday)
      )
    : Boolean(title.trim() || shoppingQty.trim() || description.trim() || dueDate || projectId);

  const requestClose = () => {
    if (saving) return;
    if (dirty) setConfirmDiscard(true);
    else onClose();
  };

  return (
    <>
    <HomeWorkflowDialog open={isOpen} onClose={requestClose} title={initialTask ? "تعديل العنصر" : isShopping ? "إضافة مشتريات" : "إضافة مهمة"}>
      <HomePanel className="home-form-surface min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain p-4 sm:p-6 w-full border-0 bg-home-panel font-home text-home-text shadow-none">
        <header className="home-panel-heading !flex !items-start !justify-between !gap-3.5 !mb-3 !w-full [&>div]:flex-1 [&>div]:min-w-0 [&_h2]:!text-[19px] [&_h2]:!font-extrabold [&_h2]:!m-[2px_0_0] [&_h2]:!leading-[1.4] [&_p]:!text-[12px] [&_p]:!text-home-muted [&_p]:!m-[3px_0_0] [&_p]:!leading-[1.5] max-[600.01px]:[&_h2]:text-[21px] [.home-space_&]:!bg-transparent [.home-space_&]:!shadow-none [.home-space_&_h2]:text-[20px]">
          <div>{modalTitle}</div>
          <HomeButton variant="secondary" type="button" className="home-secondary-button inline-flex items-center justify-center gap-2 min-h-11.5 p-[10px_17px] rounded-home-control text-[14px] font-bold no-underline whitespace-nowrap bg-home-raised border border-solid border-home-border text-home-text max-[600.01px]:[.home-list-toolbar_&]:text-[13px]" disabled={saving} onClick={requestClose}>إغلاق</HomeButton>
        </header>
        {error && <p className="home-error p-[12px_16px] border border-solid border-home-border rounded-home-control bg-home-error-bg text-home-error-text text-[14px]" role="alert">{error}</p>}
        <form id="home-task-form" onSubmit={handleSubmit} className="flex flex-col gap-4 [&>*]:shrink-0">
          {/* Essential Top: Title (+ Qty when shopping) */}
          {isShopping ? (
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary mb-1.5 font-home">
                  <span>اسم الصنف</span>
                  <span className="font-bold text-danger-base" aria-hidden="true">*</span>
                  <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
                </label>
                <Input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="حليب، بيض، أرز…"
                  required
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-text-secondary mb-1.5 font-home">
                  الكمية
                </label>
                <Input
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
              <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary mb-1.5 font-home">
                <span>عنوان المهمة</span>
                <span className="font-bold text-danger-base" aria-hidden="true">*</span>
                <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
              </label>
              <Input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: كي القميص، تنظيف فلاتر التكييف..."
                required
                className="w-full"
              />
            </div>
          )}

          {(() => {
            const hasSchedule = Boolean(
              dueDate || (typeof estimatedMinutes === 'number' && estimatedMinutes !== 15)
            );
            const hasRepeat = Boolean(isRecurring || projectId);
            const hasClass = Boolean(isSomeday || reviewDate || taskCategory === 'maintenance');
            const hasNotes = Boolean(description.trim());

            const showSchedule = !isSomeday && (hasSchedule || focus.activeSection === 'schedule');
            const showRepeat = !isShopping && (hasRepeat || focus.activeSection === 'repeat');
            const showClass = hasClass || focus.activeSection === 'class';
            const showNotes = hasNotes || focus.activeSection === 'notes';

            const selectedProject = homeProjects.find(p => p.id === projectId);
            const recLabel =
              recurrenceRule === 'daily'
                ? 'يومياً'
                : recurrenceRule === 'weekdays'
                  ? 'أيام العمل'
                  : 'أسبوعياً';

            return (
              <>
                {/* Primary Card: Priority */}
                <HomeFocusSection
                  title="درجة الأهمية"
                  icon={<Flag />}
                  open={focus.isOpen('priority')}
                  onOpen={() => focus.openSection('priority')}
                  onDone={() => focus.closeSection('priority')}
                  summary={
                    <HomeSummaryPill
                      tone={
                        priority === 'high'
                          ? 'danger'
                          : priority === 'medium'
                            ? 'warning'
                            : 'primary'
                      }
                    >
                      {priority === 'high' ? 'عاجلة' : priority === 'medium' ? 'متوسطة' : 'مرنة'}
                    </HomeSummaryPill>
                  }
                >
                  <HomeSegmentedControl
                    label="درجة الأهمية"
                    value={priority}
                    onChange={setPriority}
                    options={[
                      { value: 'high', label: 'عاجلة', tone: 'danger' },
                      { value: 'medium', label: 'متوسطة', tone: 'warning' },
                      { value: 'low', label: 'مرنة', tone: 'primary' },
                    ]}
                  />
                </HomeFocusSection>

                {showSchedule && (
                  <HomeFocusSection
                    title="الموعد والمدة"
                    icon={<Calendar />}
                    desktopMaxWidth="max-w-lg"
                    open={focus.isOpen('schedule')}
                    onOpen={() => focus.openSection('schedule')}
                    onDone={() => focus.closeSection('schedule')}
                    onClear={() => {
                      setDueDate('');
                      setEstimatedMinutes(15);
                    }}
                    isEmptyOptional={!hasSchedule}
                    summary={
                      <>
                        {dueDate && <HomeSummaryPill tone="primary">{dueDate}</HomeSummaryPill>}
                        {typeof estimatedMinutes === 'number' && estimatedMinutes !== 15 && (
                          <HomeSummaryPill>{formatDurationLabel(estimatedMinutes)}</HomeSummaryPill>
                        )}
                      </>
                    }
                  >
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="flex flex-col gap-1.5">
                        <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary font-home">
                          <Calendar className="w-3.5 h-3.5 text-space-text" />
                          <span>تاريخ التنفيذ</span>
                        </label>
                        <DatePicker
                          ariaLabel="تاريخ التنفيذ"
                          presetContext="schedule"
                          value={dueDate || null}
                          onChange={val => setDueDate(val ?? '')}
                          placeholder="اختر تاريخ التنفيذ…"
                        />
                      </div>

                      <DurationPickerField
                        label="المدة التقديرية"
                        variant="task"
                        icon={<Clock />}
                        value={typeof estimatedMinutes === 'number' ? estimatedMinutes : null}
                        onChange={val => setEstimatedMinutes(val ?? '')}
                      />
                    </div>
                  </HomeFocusSection>
                )}

                {showRepeat && (
                  <HomeFocusSection
                    title="التكرار والمشروع"
                    icon={<Sparkles />}
                    open={focus.isOpen('repeat')}
                    onOpen={() => focus.openSection('repeat')}
                    onDone={() => focus.closeSection('repeat')}
                    onClear={() => {
                      setIsRecurring(false);
                      setProjectId('');
                    }}
                    isEmptyOptional={!hasRepeat}
                    summary={
                      <>
                        {isRecurring && <HomeSummaryPill tone="primary">{recLabel}</HomeSummaryPill>}
                        {selectedProject && (
                          <HomeSummaryPill>{selectedProject.title}</HomeSummaryPill>
                        )}
                      </>
                    }
                  >
                    {homeProjects.length > 0 && (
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

                    {!isSomeday && (
                      <div className="flex flex-col gap-3 rounded-xl border border-border-default bg-bg-surface p-3.5">
                        <HomeToggleCard
                          checked={isRecurring}
                          onChange={setIsRecurring}
                          label="روتين منزلي متكرر؟"
                          icon={<Sparkles />}
                        />

                        {isRecurring && (
                          <HomeSegmentedControl
                            label="التكرار"
                            value={recurrenceRule}
                            onChange={setRecurrenceRule}
                            options={[
                              { value: 'daily', label: 'يومياً', tone: 'primary' },
                              { value: 'weekdays', label: 'أيام العمل', tone: 'primary' },
                              { value: 'weekly', label: 'أسبوعياً', tone: 'primary' },
                            ]}
                          />
                        )}
                      </div>
                    )}
                  </HomeFocusSection>
                )}

                {showClass && (
                  <HomeFocusSection
                    title="التصنيف والتأجيل"
                    icon={<Tag />}
                    open={focus.isOpen('class')}
                    onOpen={() => focus.openSection('class')}
                    onDone={() => focus.closeSection('class')}
                    onClear={() => {
                      setIsSomeday(false);
                      setReviewDate('');
                      setTaskCategory('general');
                    }}
                    isEmptyOptional={!hasClass}
                    summary={
                      <>
                        {isSomeday && <HomeSummaryPill tone="warning">مؤجلة</HomeSummaryPill>}
                        {taskCategory === 'maintenance' && (
                          <HomeSummaryPill tone="warning">صيانة</HomeSummaryPill>
                        )}
                        {reviewDate && (
                          <HomeSummaryPill>مراجعة: {reviewDate}</HomeSummaryPill>
                        )}
                      </>
                    }
                  >
                    <HomeToggleCard
                      checked={isShopping}
                      onChange={setIsShopping}
                      label="تصنيف كمشتريات / مقاضي منزلية"
                      icon={<ShoppingCart />}
                    />

                    {!isShopping && (
                      <div className="flex flex-col gap-3 rounded-xl border border-border-default bg-bg-surface p-3.5">
                        <HomeToggleCard
                          checked={isSomeday}
                          onChange={setIsSomeday}
                          label="فكرة مؤجلة / لاحقًا"
                          icon={<Bookmark />}
                        />

                        <HomeSegmentedControl
                          label="تصنيف المهمة"
                          value={taskCategory}
                          onChange={setTaskCategory}
                          options={[
                            { value: 'general', label: 'مهمة عامة', tone: 'primary' },
                            { value: 'maintenance', label: 'صيانة وفحص', tone: 'warning' },
                          ]}
                        />

                        <div className="flex flex-col gap-1.5">
                          <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary font-home">
                            <Calendar className="w-3.5 h-3.5 text-space-text" />
                            <span>تاريخ المراجعة</span>
                          </label>
                          <DatePicker
                            ariaLabel="تاريخ المراجعة"
                            presetContext="schedule"
                            value={reviewDate || null}
                            onChange={val => setReviewDate(val ?? '')}
                            placeholder="اختر تاريخ المراجعة…"
                          />
                        </div>
                      </div>
                    )}
                  </HomeFocusSection>
                )}

                {showNotes && (
                  <HomeFocusSection
                    title="ملاحظات"
                    icon={<StickyNote />}
                    open={focus.isOpen('notes')}
                    onOpen={() => focus.openSection('notes')}
                    onDone={() => focus.closeSection('notes')}
                    onClear={() => setDescription('')}
                    isEmptyOptional={!hasNotes}
                    summary={
                      <HomeSummaryPill className="max-w-[220px]">
                        {description.trim()}
                      </HomeSummaryPill>
                    }
                  >
                    <Textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="أضف تفاصيل الماركة، الحجم، أو خطوات إضافية..."
                      rows={2}
                      className="w-full"
                    />
                  </HomeFocusSection>
                )}

                <HomeSectionLauncher
                  title="إضافة تفاصيل للمهمة:"
                  items={[
                    ...(!isSomeday && !showSchedule
                      ? [{ key: 'schedule', label: 'الموعد والمدة', onOpen: () => focus.openSection('schedule') }]
                      : []),
                    ...(!isShopping && !showRepeat
                      ? [{ key: 'repeat', label: 'التكرار والمشروع', onOpen: () => focus.openSection('repeat') }]
                      : []),
                    ...(!showClass
                      ? [{ key: 'class', label: 'التصنيف والتأجيل', onOpen: () => focus.openSection('class') }]
                      : []),
                    ...(!showNotes
                      ? [{ key: 'notes', label: 'ملاحظات', onOpen: () => focus.openSection('notes') }]
                      : []),
                  ]}
                />
              </>
            );
          })()}

        </form>
      </HomePanel>
      <footer className="flex shrink-0 items-center justify-end gap-2.5 border-t border-home-border bg-home-panel px-4 py-3 sm:px-6">
        <HomeButton
          type="button"
          onClick={requestClose}
          className="px-4 py-2 rounded-xl text-xs font-bold text-home-muted hover:text-home-text hover:bg-home-raised transition-colors cursor-pointer"
        >
          إلغاء
        </HomeButton>
        <HomeButton
          variant="primary"
          type="submit"
          form="home-task-form"
          disabled={saving}
          className="shrink-0"
        >
          {initialTask ? 'حفظ التعديلات' : 'إضافة المهمة'}
        </HomeButton>
      </footer>
    </HomeWorkflowDialog>
    <ConfirmOverlay
      open={confirmDiscard}
      title="تغييرات غير محفوظة"
      description="لديك تعديلات لم تُحفظ بعد. هل تريد تجاهلها وإغلاق النافذة؟"
      confirmLabel="تجاهل وإغلاق"
      cancelLabel="متابعة التعديل"
      tone="warning"
      onCancel={() => setConfirmDiscard(false)}
      onConfirm={() => {
        setConfirmDiscard(false);
        onClose();
      }}
    />
    </>
  );
};
