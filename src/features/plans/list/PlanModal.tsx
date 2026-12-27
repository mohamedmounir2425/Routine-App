import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, StickyNote, Target, Wallet } from 'lucide-react';
import { GoalPlan, PlanCategory } from '../../../types';
import { createPlan, updatePlan } from '../../../db/goalPlanQueries';
import {
  deletePlanFinancialMeta,
  getPlanFinancialMeta,
  savePlanFinancialMeta,
} from '../../../db/planMetaStore';
import { PLAN_STARTER_TEMPLATES, type PlanStarterTemplate } from '../planTemplates';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { DatePicker } from '../../../components/ui/date-picker';
import {
  FormFocusSection,
  FormSectionLauncher,
  FormSegmentedControl,
  FormSummaryPill,
  useFormFocusSection,
} from '../../../components/ui/form-primitives';
import { blurActiveElement } from '../../../hooks/useVisualViewport';
import { cn } from '../../../lib/utils';
import { PlanCategoryIcon } from '../components/PlanCategoryIcon';

interface PlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPlanSaved: () => void;
  initialPlan?: GoalPlan | null;
}

const CATEGORY_OPTIONS: Array<{ key: PlanCategory; label: string }> = [
  { key: 'faith', label: 'إيماني' },
  { key: 'career', label: 'مهني' },
  { key: 'finance', label: 'مالي' },
  { key: 'health', label: 'صحي' },
  { key: 'personal', label: 'شخصي' },
];

type PlanSnapshot = {
  planMode: 'roadmap' | 'financial';
  title: string;
  category: PlanCategory;
  description: string;
  targetDate: string;
  status: 'active' | 'paused' | 'completed';
  targetAmount: string;
  currentAmount: string;
  currency: string;
};

export const PlanModal: React.FC<PlanModalProps> = ({
  isOpen,
  onClose,
  onPlanSaved,
  initialPlan,
}) => {
  const focus = useFormFocusSection<'schedule' | 'notes'>(null);
  const [discardOpen, setDiscardOpen] = useState(false);

  const [planMode, setPlanMode] = useState<'roadmap' | 'financial'>('roadmap');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PlanCategory>('career');
  const [description, setDescription] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [status, setStatus] = useState<'active' | 'paused' | 'completed'>('active');
  const [targetAmount, setTargetAmount] = useState<string>('5000');
  const [currentAmount, setCurrentAmount] = useState<string>('0');
  const [currency, setCurrency] = useState<string>('ج.م');
  const [initialSnapshot, setInitialSnapshot] = useState<PlanSnapshot | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    focus.closeSection();
    setDiscardOpen(false);

    if (initialPlan) {
      const finMeta = getPlanFinancialMeta(initialPlan.id);
      const snap: PlanSnapshot = {
        planMode: finMeta ? 'financial' : 'roadmap',
        title: initialPlan.title,
        category: initialPlan.category,
        description: initialPlan.description || '',
        targetDate: initialPlan.targetDate || '',
        status: initialPlan.status,
        targetAmount: finMeta ? String(finMeta.targetAmount) : '5000',
        currentAmount: finMeta ? String(finMeta.currentAmount) : '0',
        currency: finMeta?.currency || 'ج.م',
      };
      setPlanMode(snap.planMode);
      setTitle(snap.title);
      setCategory(snap.category);
      setDescription(snap.description);
      setTargetDate(snap.targetDate);
      setStatus(snap.status);
      setTargetAmount(snap.targetAmount);
      setCurrentAmount(snap.currentAmount);
      setCurrency(snap.currency);
      setInitialSnapshot(snap);
    } else {
      const snap: PlanSnapshot = {
        planMode: 'roadmap',
        title: '',
        category: 'career',
        description: '',
        targetDate: '',
        status: 'active',
        targetAmount: '5000',
        currentAmount: '0',
        currency: 'ج.م',
      };
      setPlanMode(snap.planMode);
      setTitle(snap.title);
      setCategory(snap.category);
      setDescription(snap.description);
      setTargetDate(snap.targetDate);
      setStatus(snap.status);
      setTargetAmount(snap.targetAmount);
      setCurrentAmount(snap.currentAmount);
      setCurrency(snap.currency);
      setInitialSnapshot(snap);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPlan, isOpen]);

  const isDirty = useMemo(() => {
    if (!initialSnapshot) return false;
    return (
      initialSnapshot.planMode !== planMode ||
      initialSnapshot.title !== title ||
      initialSnapshot.category !== category ||
      initialSnapshot.description !== description ||
      initialSnapshot.targetDate !== targetDate ||
      initialSnapshot.status !== status ||
      initialSnapshot.targetAmount !== targetAmount ||
      initialSnapshot.currentAmount !== currentAmount ||
      initialSnapshot.currency !== currency
    );
  }, [initialSnapshot, planMode, title, category, description, targetDate, status, targetAmount, currentAmount, currency]);

  const forceClose = () => {
    blurActiveElement();
    setDiscardOpen(false);
    focus.closeSection();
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

  const handleApplyTemplate = async (tpl: PlanStarterTemplate) => {
    const target = new Date();
    target.setMonth(target.getMonth() + 3);
    await createPlan(
      {
        title: tpl.title,
        category: tpl.category,
        description: tpl.description,
        targetDate: target.toISOString().split('T')[0],
        status: 'active',
        color: tpl.color,
      },
      tpl.milestones
    );
    onPlanSaved();
    forceClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    if (initialPlan) {
      await updatePlan(initialPlan.id, {
        title: title.trim(),
        category,
        description: description.trim() || undefined,
        targetDate: targetDate || undefined,
        status,
      });
      if (planMode === 'financial' && Number(targetAmount) > 0) {
        savePlanFinancialMeta(initialPlan.id, {
          targetAmount: Number(targetAmount),
          currentAmount: Math.max(0, Number(currentAmount) || 0),
          currency: currency.trim() || 'ج.م',
        });
      } else {
        deletePlanFinancialMeta(initialPlan.id);
      }
    } else {
      const created = await createPlan({
        title: title.trim(),
        category,
        description: description.trim() || undefined,
        targetDate: targetDate || undefined,
        status,
      });
      if (planMode === 'financial' && Number(targetAmount) > 0) {
        savePlanFinancialMeta(created.id, {
          targetAmount: Number(targetAmount),
          currentAmount: Math.max(0, Number(currentAmount) || 0),
          currency: currency.trim() || 'ج.م',
        });
      }
    }

    onPlanSaved();
    forceClose();
  };

  const hasSchedule = Boolean(targetDate);
  const showSchedule = hasSchedule || focus.activeSection === 'schedule';
  const hasNotes = Boolean(description.trim());
  const showNotes = hasNotes || focus.activeSection === 'notes';

  const launcherItems = [
    ...(!showSchedule
      ? [{ key: 'schedule', label: 'موعد مستهدف', icon: <Calendar />, onClick: () => focus.openSection('schedule') }]
      : []),
    ...(!showNotes
      ? [{ key: 'notes', label: 'ملاحظة أو دافع', icon: <StickyNote />, onClick: () => focus.openSection('notes') }]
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
        title={initialPlan ? 'تعديل الخطة' : 'خطة أو هدف جديد'}
        description="اختار نوع الهدف: خطة بمراحل أو هدف مالي للادخار"
        icon={
          <div className="size-10 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
            {planMode === 'financial' ? <Wallet className="size-5" /> : <Target className="size-5" />}
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={requestClose}
              className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary hover:bg-bg-subtle cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="plan-form"
              className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black cursor-pointer"
            >
              {initialPlan ? 'حفظ التعديلات' : 'إنشاء الخطة'}
            </button>
          </div>
        }
      >
        <form id="plan-form" onSubmit={handleSubmit} className="flex flex-col gap-4 [&>*]:shrink-0 font-['Tajawal']">
          {/* Plan Mode Switch */}
          <FormSegmentedControl
            columns={2}
            value={planMode}
            onChange={(mode) => {
              setPlanMode(mode);
              if (mode === 'financial') setCategory('finance');
            }}
            options={[
              { value: 'roadmap', label: 'خطة بمراحل', icon: <Target /> },
              {
                value: 'financial',
                label: 'هدف مالي للادخار',
                icon: <Wallet />,
                activeClass: 'border-success-border bg-success-soft text-success-text',
              },
            ]}
          />

          {/* Title */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary mb-1.5">
              <span>عنوان الهدف</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
            </label>
            <input
              type="text"
              autoFocus={!initialPlan}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                planMode === 'financial'
                  ? 'مثال: شراء عجلة، صندوق الطوارئ…'
                  : 'مثال: حفظ سورة البقرة، تعلم ASP.NET Core…'
              }
              required
              className="w-full min-h-11 px-4 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-space-primary"
            />
          </div>

          {/* Financial Amount Inputs + Quick-Pick Chips */}
          {planMode === 'financial' && (
            <div className="space-y-3 rounded-2xl bg-bg-subtle border border-border-default p-3.5 shrink-0">
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-text-secondary mb-1">المستهدف</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    className="w-full min-h-10 px-2.5 rounded-xl bg-bg-surface border border-border-default text-xs font-mono tabular-nums text-text-primary focus:outline-none focus:border-success-base"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-text-secondary mb-1">الرصيد الحالي</label>
                  <input
                    type="number"
                    min={0}
                    value={currentAmount}
                    onChange={(e) => setCurrentAmount(e.target.value)}
                    className="w-full min-h-10 px-2.5 rounded-xl bg-bg-surface border border-border-default text-xs font-mono tabular-nums text-text-primary focus:outline-none focus:border-success-base"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-text-secondary mb-1">العملة</label>
                  <input
                    type="text"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full min-h-10 px-2.5 rounded-xl bg-bg-surface border border-border-default text-xs text-text-primary focus:outline-none focus:border-success-base"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[5000, 10000, 25000, 50000].map((preset) => {
                  const active = String(preset) === targetAmount;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTargetAmount(String(preset))}
                      className={cn(
                        'min-h-8 rounded-full border px-2.5 text-[11px] font-mono font-bold tabular-nums cursor-pointer transition-colors',
                        active
                          ? 'border-success-border bg-success-soft text-success-text'
                          : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary'
                      )}
                    >
                      {preset.toLocaleString('en-US')}
                    </button>
                  );
                })}
                <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border-default" />
                {['ج.م', 'ر.س', '$', 'د.إ'].map((cur) => {
                  const active = cur === currency.trim();
                  return (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => setCurrency(cur)}
                      className={cn(
                        'min-h-8 rounded-full border px-2.5 text-[11px] font-bold cursor-pointer transition-colors',
                        active
                          ? 'border-space-border bg-space-soft text-space-text'
                          : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary'
                      )}
                    >
                      {cur}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Category Chips */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">المجال</label>
            <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible">
              {CATEGORY_OPTIONS.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setCategory(cat.key)}
                  className={cn(
                    'snap-start shrink-0 min-h-10 px-3 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-all cursor-pointer',
                    category === cat.key
                      ? 'bg-space-soft border-space-border text-space-text'
                      : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                  )}
                >
                  <PlanCategoryIcon category={cat.key} className="size-3.5 shrink-0" />
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Status Segmented Control (Replaces raw <select>) */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">الحالة</label>
            <FormSegmentedControl
              columns={3}
              value={status}
              onChange={setStatus}
              options={[
                { value: 'active', label: 'نشطة الآن' },
                {
                  value: 'paused',
                  label: 'في الانتظار',
                  activeClass: 'border-warning-border bg-warning-soft text-warning-text',
                },
                {
                  value: 'completed',
                  label: 'مكتملة',
                  activeClass: 'border-success-border bg-success-soft text-success-text',
                },
              ]}
            />
          </div>

          {/* ClickUp-Style Focused Sub-Sheets for Optional Details */}
          {showSchedule && (
            <FormFocusSection
              title="الموعد المستهدف"
              icon={<Calendar />}
              open={focus.isOpen('schedule')}
              onOpen={() => focus.openSection('schedule')}
              onDone={focus.closeSection}
              onClear={() => setTargetDate('')}
              isEmptyOptional={!hasSchedule}
              summary={targetDate ? <FormSummaryPill tone="primary">{targetDate}</FormSummaryPill> : undefined}
            >
              <DatePicker
                value={targetDate || null}
                onChange={(iso) => setTargetDate(iso || '')}
                presetContext="schedule"
                placeholder="اختر تاريخاً مستهدفاً…"
              />
            </FormFocusSection>
          )}

          {showNotes && (
            <FormFocusSection
              title="ملاحظة أو دافع"
              icon={<StickyNote />}
              open={focus.isOpen('notes')}
              onOpen={() => focus.openSection('notes')}
              onDone={focus.closeSection}
              onClear={() => setDescription('')}
              isEmptyOptional={!hasNotes}
              summary={description.trim() ? <FormSummaryPill>{description.trim()}</FormSummaryPill> : undefined}
            >
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="ليه الهدف ده مهم ليك دلوقتي؟"
                rows={4}
                className="w-full p-3.5 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-space-primary resize-none"
              />
            </FormFocusSection>
          )}

          <FormSectionLauncher items={launcherItems} />

          {/* Optional Templates when creating a new roadmap plan */}
          {!initialPlan && planMode === 'roadmap' && (
            <div className="pt-2 border-t border-border-subtle space-y-2 shrink-0">
              <span className="text-[11px] font-bold text-text-muted block">أو ابدأ من قالب جاهز بضغطة:</span>
              <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-1">
                {PLAN_STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => void handleApplyTemplate(tpl)}
                    className="snap-start shrink-0 min-h-9 px-3 rounded-xl bg-bg-subtle hover:bg-space-soft border border-border-default hover:border-space-border text-[11px] font-bold text-text-secondary cursor-pointer inline-flex items-center gap-1"
                  >
                    <PlanCategoryIcon category={tpl.category} className="size-3.5 shrink-0" />
                    <span>{tpl.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discardOpen}
        tone="warning"
        title="تجاهل التعديلات غير المحفوظة؟"
        description="لديك تغييرات لم تُحفظ بعد في هذه الخطة."
        confirmLabel="تجاهل"
        cancelLabel="متابعة التعديل"
        onConfirm={forceClose}
        onCancel={() => setDiscardOpen(false)}
      />
    </>
  );
};
