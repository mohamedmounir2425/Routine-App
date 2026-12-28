import { HomePanel } from '../components/HomeLayouts';
import { HomeButton } from '../components/HomeButton';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import { HomeWorkflowDialog } from '../HomeWorkflowDialog';
import { ConfirmOverlay } from '../../../components/ui/ResponsiveOverlay';
import React, { useState, useEffect } from 'react';
import { X, Sparkles, Clock, Sun, Moon, StickyNote } from 'lucide-react';
import {
  HomeFocusSection,
  HomeSectionLauncher,
  HomeSegmentedControl,
  HomeSummaryPill,
  SmartTimeField,
  useFormFocusSection,
} from '../components/HomeFormPrimitives';
import { LifeTask } from '../../../types';
import { saveTask } from '../../../db/taskQueries';

interface HomeRoutineModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRoutineSaved: () => void;
  initialRoutine?: LifeTask | null;
  onSaveTaskOverride?: (task: LifeTask) => Promise<void>;
}

export const HomeRoutineModal: React.FC<HomeRoutineModalProps> = ({
  isOpen,
  onClose,
  onRoutineSaved,
  initialRoutine,
  onSaveTaskOverride,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [timeOfDay, setTimeOfDay] = useState<'morning' | 'evening' | 'any'>('morning');
  const [scheduledTime, setScheduledTime] = useState('');
  const [recurrenceRule, setRecurrenceRule] = useState<'daily' | 'weekdays' | 'weekly'>('daily');
  const focus = useFormFocusSection<'schedule' | 'time' | 'notes'>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    setConfirmDiscard(false);
    focus.resetFocus(null);
    if (initialRoutine) {
      setTitle(initialRoutine.title);
      setDescription(initialRoutine.description || '');
      setScheduledTime(initialRoutine.scheduledTime || '');
      setRecurrenceRule(initialRoutine.recurrenceRule || 'daily');
      if (initialRoutine.title.includes('صباح') || initialRoutine.scheduledTime && initialRoutine.scheduledTime < '12:00') {
        setTimeOfDay('morning');
      } else if (initialRoutine.title.includes('مساء') || initialRoutine.title.includes('نوم') || initialRoutine.scheduledTime && initialRoutine.scheduledTime >= '18:00') {
        setTimeOfDay('evening');
      } else {
        setTimeOfDay('any');
      }
    } else {
      setTitle('');
      setDescription('');
      setTimeOfDay('morning');
      setScheduledTime('');
      setRecurrenceRule('daily');
    }
  }, [initialRoutine, isOpen]);

  if (!isOpen) return null;

  const dirty = initialRoutine
    ? (
        title !== initialRoutine.title ||
        description !== (initialRoutine.description || '') ||
        scheduledTime !== (initialRoutine.scheduledTime || '') ||
        recurrenceRule !== (initialRoutine.recurrenceRule || 'daily')
      )
    : Boolean(title.trim() || description.trim() || scheduledTime);

  const requestClose = () => {
    if (dirty) setConfirmDiscard(true);
    else onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const routineToSave: LifeTask = {
      ...(initialRoutine ?? {}),
      id: initialRoutine?.id || `routine_home_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      spaceId: 'home',
      title: title.trim(),
      description: description.trim() || undefined,
      priority: initialRoutine?.priority ?? 'medium',
      scheduledTime: scheduledTime || undefined,
      isCompleted: initialRoutine ? initialRoutine.isCompleted : false,
      isRecurring: true,
      recurrenceRule,
      sourceType: 'routine',
      recurringCompletionDates: initialRoutine?.recurringCompletionDates || [],
      createdAt: initialRoutine?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (onSaveTaskOverride) await onSaveTaskOverride(routineToSave);
    else await saveTask(routineToSave);
    onRoutineSaved();
    onClose();
  };

  return (
    <>
    <HomeWorkflowDialog open={isOpen} onClose={requestClose} title="روتين منزلي">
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
            <span className="text-xl">✨</span>
            <h2 className="text-lg font-black text-home-text">
              {initialRoutine ? 'تعديل الروتين المنزلي' : 'إضافة روتين منزلي جديد'}
            </h2>
          </div>
        </div>

        {/* Form */}
        <form id="home-routine-form" onSubmit={handleSubmit} className="flex flex-col gap-4 [&>*]:shrink-0">
          {/* Title */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary mb-1.5">
              <span>عنوان الروتين المنزلي</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
            </label>
            <Input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: تهوية البيت، سقي النباتات، جرد الثلاجة..."
              required
              className="w-full"
            />
          </div>

          {(() => {
            const hasTime = Boolean(scheduledTime);
            const hasNotes = Boolean(description.trim());
            const showTime = hasTime || focus.activeSection === 'time';
            const showNotes = hasNotes || focus.activeSection === 'notes';
            const periodLabel =
              timeOfDay === 'morning' ? 'صباحي' : timeOfDay === 'evening' ? 'مسائي' : 'مرن';
            const recLabel =
              recurrenceRule === 'daily'
                ? 'يومياً'
                : recurrenceRule === 'weekdays'
                  ? 'أيام العمل'
                  : 'أسبوعياً';

            return (
              <>
                <HomeFocusSection
                  title="الفترة والتكرار"
                  icon={<Sparkles />}
                  desktopMaxWidth="max-w-lg"
                  open={focus.isOpen('schedule')}
                  onOpen={() => focus.openSection('schedule')}
                  onDone={() => focus.closeSection('schedule')}
                  summary={
                    <>
                      <HomeSummaryPill
                        tone={
                          timeOfDay === 'morning'
                            ? 'warning'
                            : timeOfDay === 'evening'
                              ? 'primary'
                              : 'success'
                        }
                      >
                        {periodLabel}
                      </HomeSummaryPill>
                      <HomeSummaryPill>{recLabel}</HomeSummaryPill>
                    </>
                  }
                >
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <HomeSegmentedControl
                      label="فترة الروتين"
                      value={timeOfDay}
                      onChange={setTimeOfDay}
                      options={[
                        { value: 'morning', label: 'صباحي', icon: <Sun />, tone: 'warning' },
                        { value: 'evening', label: 'مسائي', icon: <Moon />, tone: 'info' },
                        { value: 'any', label: 'مرن', icon: <Sparkles />, tone: 'success' },
                      ]}
                    />

                    <HomeSegmentedControl
                      label="تكرار الروتين"
                      value={recurrenceRule}
                      onChange={setRecurrenceRule}
                      options={[
                        { value: 'daily', label: 'يومياً', tone: 'primary' },
                        { value: 'weekdays', label: 'أيام العمل', tone: 'primary' },
                        { value: 'weekly', label: 'أسبوعياً', tone: 'primary' },
                      ]}
                    />
                  </div>
                </HomeFocusSection>

                {showTime && (
                  <HomeFocusSection
                    title="وقت التذكير"
                    icon={<Clock />}
                    open={focus.isOpen('time')}
                    onOpen={() => focus.openSection('time')}
                    onDone={() => focus.closeSection('time')}
                    onClear={() => setScheduledTime('')}
                    isEmptyOptional={!hasTime}
                    summary={
                      scheduledTime ? (
                        <HomeSummaryPill tone="primary">{scheduledTime}</HomeSummaryPill>
                      ) : undefined
                    }
                  >
                    <SmartTimeField
                      label="وقت التذكير"
                      icon={<Clock />}
                      value={scheduledTime}
                      onChange={setScheduledTime}
                    />
                  </HomeFocusSection>
                )}

                {showNotes && (
                  <HomeFocusSection
                    title="إرشادات وملاحظات"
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
                      placeholder="أي تفاصيل خاصة بتنفيذ هذا الروتين..."
                      rows={2}
                      className="w-full"
                    />
                  </HomeFocusSection>
                )}

                <HomeSectionLauncher
                  title="إضافة تفاصيل للروتين:"
                  items={[
                    ...(!showTime
                      ? [{ key: 'time', label: 'وقت التذكير', onOpen: () => focus.openSection('time') }]
                      : []),
                    ...(!showNotes
                      ? [{ key: 'notes', label: 'إرشادات وملاحظات', onOpen: () => focus.openSection('notes') }]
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
          form="home-routine-form"
          className="shrink-0"
        >
          {initialRoutine ? 'حفظ التعديلات' : 'إضافة الروتين'}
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
