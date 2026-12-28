import { HomePanel } from '../components/HomeLayouts';
import { HomeButton } from '../components/HomeButton';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import { HomeWorkflowDialog } from '../HomeWorkflowDialog';
import { ConfirmOverlay } from '../../../components/ui/ResponsiveOverlay';
import React, { useState, useEffect } from 'react';
import { X, Wrench, Calendar, Repeat, StickyNote } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { DatePicker } from '../../../components/ui/date-picker';
import {
  HomeFocusSection,
  HomeSectionLauncher,
  HomeSegmentedControl,
  HomeSummaryPill,
  HomeToggleCard,
  useFormFocusSection,
} from '../components/HomeFormPrimitives';
import { LifeTask, TaskPriority } from '../../../types';
import { saveTask } from '../../../db/taskQueries';

export type MaintenanceCategory = 'ac' | 'plumbing' | 'electrical' | 'appliances' | 'furniture' | 'general';

interface HomeMaintenanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMaintenanceSaved: () => void;
  initialTask?: LifeTask | null;
  defaultCategory?: MaintenanceCategory;
  onSaveTaskOverride?: (task: LifeTask) => Promise<void>;
}

const CATEGORY_LABELS: Record<MaintenanceCategory, { label: string; icon: string }> = {
  ac: { label: 'تكييف وتهوية', icon: '❄️' },
  plumbing: { label: 'سباكة ومياه', icon: '🚰' },
  electrical: { label: 'كهرباء وإضاءة', icon: '⚡' },
  appliances: { label: 'أجهزة منزلية', icon: '🔌' },
  furniture: { label: 'أثاث وترميمات', icon: '🔨' },
  general: { label: 'فحص دوري عام', icon: '🔍' },
};

export const HomeMaintenanceModal: React.FC<HomeMaintenanceModalProps> = ({
  isOpen,
  onClose,
  onMaintenanceSaved,
  initialTask,
  defaultCategory = 'ac',
  onSaveTaskOverride,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<MaintenanceCategory>(defaultCategory);
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceRule, setRecurrenceRule] = useState<'daily' | 'weekdays' | 'weekly'>('weekly');
  const focus = useFormFocusSection<'type' | 'schedule' | 'recurring' | 'notes'>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    setConfirmDiscard(false);
    focus.resetFocus(null);
    if (initialTask) {
      // Parse category tag from title if present
      let cleanTitle = initialTask.title;
      for (const [catKey, catVal] of Object.entries(CATEGORY_LABELS)) {
        if (cleanTitle.startsWith(`[${catVal.label}]`)) {
          cleanTitle = cleanTitle.replace(`[${catVal.label}]`, '').trim();
          setCategory(catKey as MaintenanceCategory);
          break;
        }
      }
      setTitle(cleanTitle);
      setDescription(initialTask.description || '');
      setPriority(initialTask.priority);
      setDueDate(initialTask.dueDate || '');
      setIsRecurring(!!initialTask.isRecurring);
      setRecurrenceRule(initialTask.recurrenceRule || 'weekly');
    } else {
      setTitle('');
      setCategory(defaultCategory);
      setDescription('');
      setPriority('medium');
      setDueDate('');
      setIsRecurring(false);
      setRecurrenceRule('weekly');
    }
  }, [initialTask, isOpen, defaultCategory]);

  if (!isOpen) return null;

  const dirty = initialTask
    ? (
        title !== initialTask.title.replace(/^\[[^\]]+\]\s*/, '').trim() ||
        description !== (initialTask.description || '') ||
        priority !== initialTask.priority ||
        dueDate !== (initialTask.dueDate || '') ||
        isRecurring !== Boolean(initialTask.isRecurring)
      )
    : Boolean(title.trim() || description.trim() || dueDate || isRecurring);

  const requestClose = () => {
    if (dirty) setConfirmDiscard(true);
    else onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const catInfo = CATEGORY_LABELS[category];
    const formattedTitle = `[${catInfo.label}] ${title.trim()}`;

    const nextDue = dueDate || undefined;
    const prevDue = initialTask?.dueDate;
    const dueChanged = prevDue !== nextDue;

    const taskToSave: LifeTask = {
      ...(initialTask ?? {}),
      id: initialTask?.id || `task_maint_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      spaceId: 'home',
      title: formattedTitle,
      description: description.trim() || undefined,
      priority,
      dueDate: nextDue,
      isRecurring,
      recurrenceRule: isRecurring ? recurrenceRule : undefined,
      taskCategory: 'maintenance',
      sourceType: initialTask?.sourceType ?? 'manual',
      isCompleted: initialTask ? initialTask.isCompleted : false,
      completedAt: initialTask?.completedAt,
      recurringCompletionDates: initialTask?.recurringCompletionDates,
      createdAt: initialTask?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (dueChanged) {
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

    if (onSaveTaskOverride) await onSaveTaskOverride(taskToSave);
    else await saveTask(taskToSave);
    onMaintenanceSaved();
    onClose();
  };

  return (
    <>
    <HomeWorkflowDialog open={isOpen} onClose={requestClose} title="صيانة المنزل">
      <HomePanel className="home-form-surface relative min-h-0 flex-1 max-w-lg touch-pan-y overflow-y-auto overscroll-contain p-4 sm:p-6 text-right w-full border-0 bg-home-panel font-home text-home-text shadow-none">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-home-border mb-5">
          <HomeButton icon={<X className="w-5 h-5" />}
            aria-label="إغلاق النافذة"
            onClick={requestClose}
            className="p-2 rounded-xl text-home-muted hover:text-home-text hover:bg-home-selection transition-colors cursor-pointer"
          >

          </HomeButton>
          <div className="flex items-center gap-2">
            <Wrench className="w-5 h-5 text-home-accent" />
            <h2 className="text-lg font-black text-home-text">
              {initialTask ? 'تعديل مهمة صيانة' : 'إضافة صيانة منزلية'}
            </h2>
          </div>
        </div>

        {/* Form */}
        <form id="home-maintenance-form" onSubmit={handleSubmit} className="flex flex-col gap-4 [&>*]:shrink-0">
          {/* Title */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary mb-1.5">
              <span>موضوع الصيانة أو الإصلاح</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
            </label>
            <Input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: تنظيف فلاتر التكييف، فحص خراطيم الغسالة..."
              required
              className="w-full"
            />
          </div>

          {(() => {
            const hasSchedule = Boolean(dueDate);
            const hasRecurring = isRecurring;
            const hasNotes = Boolean(description.trim());
            const showSchedule = hasSchedule || focus.activeSection === 'schedule';
            const showRecurring = hasRecurring || focus.activeSection === 'recurring';
            const showNotes = hasNotes || focus.activeSection === 'notes';
            const activeCat = CATEGORY_LABELS[category];
            const recLabel =
              recurrenceRule === 'daily'
                ? 'يومياً'
                : recurrenceRule === 'weekdays'
                  ? 'أيام العمل'
                  : 'أسبوعياً';

            return (
              <>
                <HomeFocusSection
                  title="التصنيف والعجلة"
                  icon={<Wrench />}
                  open={focus.isOpen('type')}
                  onOpen={() => focus.openSection('type')}
                  onDone={() => focus.closeSection('type')}
                  summary={
                    <>
                      <HomeSummaryPill tone="primary">
                        {activeCat.icon} {activeCat.label}
                      </HomeSummaryPill>
                      <HomeSummaryPill
                        tone={
                          priority === 'high'
                            ? 'danger'
                            : priority === 'medium'
                              ? 'warning'
                              : 'neutral'
                        }
                      >
                        {priority === 'high' ? 'عاجلة' : priority === 'medium' ? 'وقائية' : 'مرنة'}
                      </HomeSummaryPill>
                    </>
                  }
                >
                  <div>
                    <label className="block text-xs font-bold text-text-primary mb-1.5">
                      تصنيف الصيانة
                    </label>
                    <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5">
                      {(Object.keys(CATEGORY_LABELS) as MaintenanceCategory[]).map((catKey) => {
                        const item = CATEGORY_LABELS[catKey];
                        const active = category === catKey;
                        return (
                          <button
                            key={catKey}
                            type="button"
                            onClick={() => setCategory(catKey)}
                            className={cn(
                              'snap-start shrink-0 min-h-10 px-3 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap',
                              active
                                ? 'bg-space-soft border-space-border text-space-text shadow-2xs'
                                : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                            )}
                          >
                            <span>{item.icon}</span>
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <HomeSegmentedControl
                    label="درجة العجلة"
                    value={priority}
                    onChange={setPriority}
                    options={[
                      { value: 'high', label: 'عاجلة', tone: 'danger' },
                      { value: 'medium', label: 'وقائية', tone: 'warning' },
                      { value: 'low', label: 'مرنة', tone: 'primary' },
                    ]}
                  />
                </HomeFocusSection>

                {showSchedule && (
                  <HomeFocusSection
                    title="موعد الصيانة"
                    icon={<Calendar />}
                    open={focus.isOpen('schedule')}
                    onOpen={() => focus.openSection('schedule')}
                    onDone={() => focus.closeSection('schedule')}
                    onClear={() => setDueDate('')}
                    isEmptyOptional={!hasSchedule}
                    summary={
                      dueDate ? (
                        <HomeSummaryPill tone="primary">{dueDate}</HomeSummaryPill>
                      ) : undefined
                    }
                  >
                    <DatePicker
                      ariaLabel="الموعد المحدد للصيانة"
                      presetContext="schedule"
                      value={dueDate || null}
                      onChange={val => setDueDate(val ?? '')}
                      placeholder="اختر موعد الصيانة…"
                    />
                  </HomeFocusSection>
                )}

                {showRecurring && (
                  <HomeFocusSection
                    title="صيانة دورية متكررة"
                    icon={<Repeat />}
                    open={focus.isOpen('recurring')}
                    onOpen={() => focus.openSection('recurring')}
                    onDone={() => focus.closeSection('recurring')}
                    onClear={() => setIsRecurring(false)}
                    isEmptyOptional={!hasRecurring}
                    summary={
                      isRecurring ? (
                        <HomeSummaryPill tone="primary">{recLabel}</HomeSummaryPill>
                      ) : undefined
                    }
                  >
                    <HomeToggleCard
                      checked={isRecurring}
                      onChange={setIsRecurring}
                      label="صيانة دورية متكررة؟"
                      description="تُعاد تلقائياً للتذكير الوقائي"
                      icon={<Repeat />}
                    />
                    {isRecurring && (
                      <HomeSegmentedControl
                        label="معدل التكرار"
                        value={recurrenceRule}
                        onChange={setRecurrenceRule}
                        options={[
                          { value: 'daily', label: 'يومياً', tone: 'primary' },
                          { value: 'weekdays', label: 'أيام العمل', tone: 'primary' },
                          { value: 'weekly', label: 'أسبوعياً', tone: 'primary' },
                        ]}
                      />
                    )}
                  </HomeFocusSection>
                )}

                {showNotes && (
                  <HomeFocusSection
                    title="ملاحظات ومواصفات الفني"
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
                      placeholder="رقم الفني، قطع الغيار المطلوبة، أو ملاحظات الصيانة السابقة..."
                      rows={2}
                      className="w-full"
                    />
                  </HomeFocusSection>
                )}

                <HomeSectionLauncher
                  title="إضافة تفاصيل للصيانة:"
                  items={[
                    ...(!showSchedule
                      ? [{ key: 'schedule', label: 'موعد الصيانة', onOpen: () => focus.openSection('schedule') }]
                      : []),
                    ...(!showRecurring
                      ? [{ key: 'recurring', label: 'صيانة دورية متكررة', onOpen: () => focus.openSection('recurring') }]
                      : []),
                    ...(!showNotes
                      ? [{ key: 'notes', label: 'ملاحظات ومواصفات الفني', onOpen: () => focus.openSection('notes') }]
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
          form="home-maintenance-form"
          className="shrink-0"
        >
          {initialTask ? 'حفظ التعديلات' : 'تسجيل الصيانة'}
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
