import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Milestone } from 'lucide-react';
import { GoalPlan, PlanMilestone } from '../../../types';
import { saveMilestone } from '../../../db/goalPlanQueries';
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

interface MilestoneModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMilestoneSaved: () => void;
  plans: GoalPlan[];
  defaultPlanId?: string;
  initialMilestone?: PlanMilestone | null;
}

export const MilestoneModal: React.FC<MilestoneModalProps> = ({
  isOpen,
  onClose,
  onMilestoneSaved,
  plans,
  defaultPlanId,
  initialMilestone,
}) => {
  const focus = useFormFocusSection<'schedule'>(null);
  const [discardOpen, setDiscardOpen] = useState(false);

  const [planId, setPlanId] = useState('');
  const [title, setTitle] = useState('');
  const [order, setOrder] = useState<number>(1);
  const [targetDate, setTargetDate] = useState('');
  const [isCompleted, setIsCompleted] = useState(false);
  const [initialSnap, setInitialSnap] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    focus.closeSection();
    setDiscardOpen(false);
    const nextPlanId = initialMilestone?.planId || defaultPlanId || plans[0]?.id || '';
    const nextTitle = initialMilestone?.title || '';
    const nextOrder = initialMilestone?.order || 1;
    const nextDate = initialMilestone?.targetDate || '';
    const nextDone = initialMilestone?.isCompleted || false;

    setPlanId(nextPlanId);
    setTitle(nextTitle);
    setOrder(nextOrder);
    setTargetDate(nextDate);
    setIsCompleted(nextDone);
    setInitialSnap(JSON.stringify({ nextPlanId, nextTitle, nextOrder, nextDate, nextDone }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMilestone, isOpen, defaultPlanId, plans]);

  const isDirty = useMemo(() => {
    if (!initialSnap) return false;
    return (
      JSON.stringify({
        nextPlanId: planId,
        nextTitle: title,
        nextOrder: order,
        nextDate: targetDate,
        nextDone: isCompleted,
      }) !== initialSnap
    );
  }, [initialSnap, planId, title, order, targetDate, isCompleted]);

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
    if (!title.trim() || !planId) return;

    await saveMilestone({
      id: initialMilestone?.id,
      planId,
      title: title.trim(),
      order,
      startDate: initialMilestone?.startDate,
      targetDate: targetDate || undefined,
      isCompleted,
      completedAt: isCompleted ? (initialMilestone?.completedAt || new Date().toISOString()) : undefined,
      dependsOnMilestoneIds: initialMilestone?.dependsOnMilestoneIds,
    });

    onMilestoneSaved();
    forceClose();
  };

  const showSchedule = Boolean(targetDate) || focus.activeSection === 'schedule';

  return (
    <>
      <ResponsiveOverlay
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) requestClose();
        }}
        kind="form"
        title={initialMilestone ? 'تعديل المرحلة' : 'إضافة مرحلة جديدة'}
        description="حدّد محطة واضحة داخل خارطة خطتك"
        icon={
          <div className="size-10 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
            <Milestone className="size-5" strokeWidth={1.75} />
          </div>
        }
        desktopClassName="max-w-md"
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
              form="milestone-form"
              className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black shadow-sm active:scale-[0.98] transition-all cursor-pointer"
            >
              {initialMilestone ? 'حفظ التعديلات' : 'إضافة المرحلة'}
            </button>
          </div>
        }
      >
        <form
          id="milestone-form"
          onSubmit={handleSubmit}
          className="flex flex-col gap-4 [&>*]:shrink-0 font-['Tajawal']"
        >
          {/* Title */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary mb-1.5">
              <span>عنوان المرحلة</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
            </label>
            <input
              type="text"
              autoFocus={!initialMilestone}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: إتمام بناء الـ API ونظام الصلاحيات…"
              required
              className="w-full min-h-11 px-4 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-space-primary"
            />
          </div>

          {/* Plan Picker (Radix FormSelectPicker) */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">
              الخطة التابعة لها
            </label>
            <FormSelectPicker
              title="اختر الخطة"
              value={planId}
              onChange={setPlanId}
              options={plans.map((p) => ({ value: p.id, label: p.title }))}
            />
          </div>

          {/* Order Stepper Input */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">
              الترتيب في الخارطة
            </label>
            <input
              type="number"
              min={1}
              value={order}
              onChange={(e) => setOrder(Math.max(1, Number(e.target.value) || 1))}
              className="w-full min-h-11 px-4 rounded-xl bg-bg-subtle border border-border-default text-text-primary font-mono tabular-nums text-sm focus:outline-none focus:border-space-primary"
            />
          </div>

          {/* Completion Status */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">
              الحالة
            </label>
            <FormSegmentedControl
              columns={2}
              value={isCompleted ? 'done' : 'open'}
              onChange={(val) => setIsCompleted(val === 'done')}
              options={[
                { value: 'open', label: 'قيد التنفيذ' },
                {
                  value: 'done',
                  label: 'مكتملة',
                  icon: <CheckCircle2 />,
                  activeClass: 'border-success-border bg-success-soft text-success-text',
                },
              ]}
            />
          </div>

          {/* Optional Target Date Sub-Sheet */}
          {showSchedule && (
            <FormFocusSection
              title="الموعد المستهدف"
              icon={<Calendar />}
              open={focus.isOpen('schedule')}
              onOpen={() => focus.openSection('schedule')}
              onDone={focus.closeSection}
              onClear={() => setTargetDate('')}
              isEmptyOptional={!targetDate}
              summary={
                targetDate ? <FormSummaryPill tone="primary">{targetDate}</FormSummaryPill> : undefined
              }
            >
              <DatePicker
                value={targetDate || null}
                onChange={(iso) => setTargetDate(iso || '')}
                presetContext="schedule"
                placeholder="اختر الموعد المستهدف…"
              />
            </FormFocusSection>
          )}

          <FormSectionLauncher
            items={
              showSchedule
                ? []
                : [{ key: 'schedule', label: 'موعد مستهدف', icon: <Calendar />, onClick: () => focus.openSection('schedule') }]
            }
          />
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discardOpen}
        tone="warning"
        title="تجاهل التعديلات غير المحفوظة؟"
        description="لديك بيانات لم تُحفظ بعد في هذه المرحلة."
        confirmLabel="تجاهل"
        cancelLabel="متابعة"
        onConfirm={forceClose}
        onCancel={() => setDiscardOpen(false)}
      />
    </>
  );
};
