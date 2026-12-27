import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Calendar,
  Dumbbell,
  Home,
  Milestone,
  Moon,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import { GoalPlan, LifeSpaceId, LifeTask, PlanMilestone, TaskPriority } from '../../../types';
import { saveTask } from '../../../db/taskQueries';
import { getPlanMilestones } from '../../../db/goalPlanQueries';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { DatePicker } from '../../../components/ui/date-picker';
import {
  FormFocusSection,
  FormSectionLauncher,
  FormSegmentedControl,
  FormSelectPicker,
  FormSummaryPill,
  useFormFocusSection,
} from '../../../components/ui/form-primitives';
import { blurActiveElement } from '../../../hooks/useVisualViewport';
import { getLocalDateString } from '../../../utils/dateUtils';
import { cn } from '../../../lib/utils';

interface PlanTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTaskSaved: () => void;
  plan: GoalPlan;
  defaultMilestoneId?: string;
}

const SPACE_OPTIONS: Array<{ key: LifeSpaceId; label: string; icon: React.ReactNode }> = [
  { key: 'work', label: 'العمل والإنتاجية', icon: <Briefcase className="size-4 shrink-0" strokeWidth={1.75} /> },
  { key: 'health', label: 'الصحة والتمارين', icon: <Dumbbell className="size-4 shrink-0" strokeWidth={1.75} /> },
  { key: 'worship', label: 'العبادات والروحانيات', icon: <Moon className="size-4 shrink-0" strokeWidth={1.75} /> },
  { key: 'home', label: 'المنزل والأسرة', icon: <Home className="size-4 shrink-0" strokeWidth={1.75} /> },
];

export const PlanTaskModal: React.FC<PlanTaskModalProps> = ({
  isOpen,
  onClose,
  onTaskSaved,
  plan,
  defaultMilestoneId,
}) => {
  const focus = useFormFocusSection<'schedule' | 'milestone' | 'notes'>(null);
  const [discardOpen, setDiscardOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [spaceId, setSpaceId] = useState<LifeSpaceId>(
    plan.category === 'health' ? 'health' : plan.category === 'faith' ? 'worship' : 'work'
  );
  const [milestoneId, setMilestoneId] = useState<string>(defaultMilestoneId || '');
  const [priority, setPriority] = useState<TaskPriority>('high');
  const [dueDate, setDueDate] = useState('');
  const [milestones, setMilestones] = useState<PlanMilestone[]>([]);

  useEffect(() => {
    if (!isOpen || !plan) return;
    focus.closeSection();
    setDiscardOpen(false);
    setSpaceId(
      plan.category === 'health' ? 'health' : plan.category === 'faith' ? 'worship' : 'work'
    );
    setTitle('');
    setDescription('');
    setPriority('high');
    setDueDate(getLocalDateString());

    void getPlanMilestones(plan.id).then((list) => {
      setMilestones(list);
      if (defaultMilestoneId) {
        setMilestoneId(defaultMilestoneId);
      } else if (list.length > 0) {
        const firstIncomplete = list.find((m) => !m.isCompleted);
        setMilestoneId(firstIncomplete ? firstIncomplete.id : list[0].id);
      } else {
        setMilestoneId('');
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, plan, defaultMilestoneId]);

  const isDirty = useMemo(
    () => Boolean(title.trim() || description.trim()),
    [title, description]
  );

  const forceClose = () => {
    blurActiveElement();
    focus.closeSection();
    setDiscardOpen(false);
    onClose();
  };

  const requestClose = () => {
    if (isDirty) {
      blurActiveElement();
      setDiscardOpen(true);
      return;
    }
    forceClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const taskToSave: LifeTask = {
      id: `task_plan_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      spaceId,
      planId: plan.id,
      milestoneId: milestoneId || undefined,
      sourceType: 'plan',
      title: title.trim(),
      description: description.trim() || undefined,
      priority,
      dueDate: dueDate || undefined,
      isCompleted: false,
      createdAt: new Date().toISOString(),
    };

    await saveTask(taskToSave);
    onTaskSaved();
    forceClose();
  };

  const selectedMilestone = milestones.find((m) => m.id === milestoneId);
  const showSchedule = Boolean(dueDate) || focus.activeSection === 'schedule';
  const showMilestone =
    milestones.length > 0 && (Boolean(milestoneId) || focus.activeSection === 'milestone');
  const showNotes = Boolean(description.trim()) || focus.activeSection === 'notes';

  const launcherItems = [
    ...(!showSchedule
      ? [{ key: 'schedule', label: 'تاريخ التنفيذ', icon: <Calendar />, onClick: () => focus.openSection('schedule') }]
      : []),
    ...(milestones.length > 0 && !showMilestone
      ? [{ key: 'milestone', label: 'المرحلة المستهدفة', icon: <Milestone />, onClick: () => focus.openSection('milestone') }]
      : []),
    ...(!showNotes
      ? [{ key: 'notes', label: 'ملاحظات إضافية', icon: <StickyNote />, onClick: () => focus.openSection('notes') }]
      : []),
  ];

  return (
    <>
      <ResponsiveOverlay
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) requestClose();
        }}
        kind="form"
        title="إضافة مهمة تنفيذية"
        description={plan.title}
        icon={
          <div className="size-10 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
            <Sparkles className="size-5" strokeWidth={1.75} />
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={requestClose}
              className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="plan-task-form"
              className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black shadow-sm active:scale-[0.98] transition-all cursor-pointer"
            >
              إضافة المهمة
            </button>
          </div>
        }
      >
        <form
          id="plan-task-form"
          onSubmit={handleSubmit}
          className="flex flex-col gap-4 [&>*]:shrink-0 font-['Tajawal']"
        >
          {/* Title */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary mb-1.5">
              <span>عنوان المهمة التنفيذية</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
            </label>
            <input
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: دراسة درس Interfaces وحل التمارين…"
              required
              className="w-full min-h-11 px-4 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-space-primary"
            />
          </div>

          {/* Primary Space selector (Compact 2-Column, Lucide icons) */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">
              مساحة الحياة
            </label>
            <div className="grid grid-cols-2 gap-2">
              {SPACE_OPTIONS.map((sp) => (
                <button
                  key={sp.key}
                  type="button"
                  onClick={() => setSpaceId(sp.key)}
                  className={cn(
                    'min-h-11 py-2 px-3 rounded-xl text-xs font-bold border flex items-center gap-2 transition-all cursor-pointer',
                    spaceId === sp.key
                      ? 'bg-space-soft border-space-border text-space-text shadow-2xs'
                      : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                  )}
                >
                  {sp.icon}
                  <span className="truncate">{sp.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Priority Segmented Control */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">
              الأولوية
            </label>
            <FormSegmentedControl
              columns={3}
              value={priority}
              onChange={setPriority}
              options={[
                {
                  value: 'high',
                  label: 'عالية',
                  activeClass: 'border-danger-border bg-danger-soft text-danger-text',
                },
                {
                  value: 'medium',
                  label: 'متوسطة',
                  activeClass: 'border-warning-border bg-warning-soft text-warning-text',
                },
                { value: 'low', label: 'مرنة' },
              ]}
            />
          </div>

          {/* ClickUp-Style Sub-Sheets */}
          {showSchedule && (
            <FormFocusSection
              title="تاريخ التنفيذ"
              icon={<Calendar />}
              open={focus.isOpen('schedule')}
              onOpen={() => focus.openSection('schedule')}
              onDone={focus.closeSection}
              onClear={() => setDueDate('')}
              isEmptyOptional={!dueDate}
              summary={dueDate ? <FormSummaryPill tone="primary">{dueDate}</FormSummaryPill> : undefined}
            >
              <DatePicker
                value={dueDate || null}
                onChange={(iso) => setDueDate(iso || '')}
                presetContext="schedule"
                placeholder="اختر تاريخ التنفيذ…"
              />
            </FormFocusSection>
          )}

          {showMilestone && (
            <FormFocusSection
              title="المرحلة المستهدفة"
              icon={<Milestone />}
              open={focus.isOpen('milestone')}
              onOpen={() => focus.openSection('milestone')}
              onDone={focus.closeSection}
              onClear={() => setMilestoneId('')}
              isEmptyOptional={!milestoneId}
              summary={
                selectedMilestone ? (
                  <FormSummaryPill tone="primary">
                    المرحلة {selectedMilestone.order}: {selectedMilestone.title}
                  </FormSummaryPill>
                ) : undefined
              }
            >
              <FormSelectPicker
                title="اختر المرحلة المستهدفة"
                value={milestoneId}
                onChange={setMilestoneId}
                emptyLabel="بدون مرحلة محددة"
                options={milestones.map((m) => ({
                  value: m.id,
                  label: `المرحلة ${m.order}: ${m.title}`,
                }))}
              />
            </FormFocusSection>
          )}

          {showNotes && (
            <FormFocusSection
              title="ملاحظات إضافية"
              icon={<StickyNote />}
              open={focus.isOpen('notes')}
              onOpen={() => focus.openSection('notes')}
              onDone={focus.closeSection}
              onClear={() => setDescription('')}
              isEmptyOptional={!description.trim()}
              summary={
                description.trim() ? (
                  <FormSummaryPill>{description.trim()}</FormSummaryPill>
                ) : undefined
              }
            >
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="روابط المراجع أو تفاصيل التنفيذ…"
                rows={4}
                className="w-full p-3.5 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-space-primary resize-none"
              />
            </FormFocusSection>
          )}

          <FormSectionLauncher items={launcherItems} />
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discardOpen}
        tone="warning"
        title="تجاهل المهمة الجديدة؟"
        description="لديك بيانات لم تُحفظ بعد."
        confirmLabel="تجاهل"
        cancelLabel="متابعة"
        onConfirm={forceClose}
        onCancel={() => setDiscardOpen(false)}
      />
    </>
  );
};
