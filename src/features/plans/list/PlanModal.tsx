import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Clock, Hash, ShieldAlert, StickyNote, Target } from 'lucide-react';
import { loadPlansPrefs } from '../plansPrefs';
import type { GoalPlan, PlanCategory, PlanHorizon } from '../../../types';
import { db } from '../../../db/database';
import { createPlan, updatePlan } from '../../../db/goalPlanQueries';
import {
  saveGoalTarget,
  upsertPlanCurrencyTarget,
} from '../../../db/goalTargetsQueries';
import {
  deletePlanFinancialMeta,
  getPlanFinancialMeta,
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
import { getLocalDateString } from '../../../utils/dateUtils';
import { cn } from '../../../lib/utils';
import { PlanCategoryIcon } from '../components/PlanCategoryIcon';

interface PlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPlanSaved: () => void;
  initialPlan?: GoalPlan | null;
  defaultHorizon?: PlanHorizon;
}

const CATEGORY_OPTIONS: Array<{ key: PlanCategory; label: string }> = [
  { key: 'faith', label: 'إيماني' },
  { key: 'career', label: 'مهني' },
  { key: 'finance', label: 'مالي' },
  { key: 'health', label: 'صحي' },
  { key: 'personal', label: 'شخصي' },
];

const RHYTHM_PRESETS = [60, 120, 180, 300];
const CYCLE_PRESETS = ['الربع الحالي', 'Q1', 'Q2', '2026'];

type InitialTargetMode = 'none' | 'number' | 'currency';

type PlanSnapshot = {
  title: string;
  category: PlanCategory;
  horizon: PlanHorizon;
  whyStatement: string;
  description: string;
  cycleLabel: string;
  weeklyTargetMinutes: string;
  startDate: string;
  targetDate: string;
  status: 'active' | 'paused' | 'completed';
  targetMode: InitialTargetMode;
  targetTitle: string;
  targetValue: string;
  currentValue: string;
  targetUnit: string;
  currency: string;
};

export const PlanModal: React.FC<PlanModalProps> = ({
  isOpen,
  onClose,
  onPlanSaved,
  initialPlan,
  defaultHorizon = 'quarter',
}) => {
  const focus = useFormFocusSection<'why' | 'rhythm' | 'target' | 'status'>(null);
  const [discardOpen, setDiscardOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PlanCategory>('career');
  const [horizon, setHorizon] = useState<PlanHorizon>(defaultHorizon);
  const [whyStatement, setWhyStatement] = useState('');
  const [description, setDescription] = useState('');
  const [cycleLabel, setCycleLabel] = useState('');
  const [weeklyTargetMinutes, setWeeklyTargetMinutes] = useState('');
  const [startDate, setStartDate] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [status, setStatus] = useState<'active' | 'paused' | 'completed'>('active');

  const [targetMode, setTargetMode] = useState<InitialTargetMode>('none');
  const [targetTitle, setTargetTitle] = useState('');
  const [targetValue, setTargetValue] = useState('10');
  const [currentValue, setCurrentValue] = useState('0');
  const [targetUnit, setTargetUnit] = useState('صفحة');
  const [currency, setCurrency] = useState('ج.م');
  const [activePlansList, setActivePlansList] = useState<GoalPlan[]>([]);
  const maxActivePlans = loadPlansPrefs().maxActivePlans;

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    void db.plans.toArray().then((all) => {
      if (!active) return;
      setActivePlansList(
        all.filter(
          (p) =>
            p.status === 'active' &&
            !p.isArchived &&
            p.horizon !== 'ambition' &&
            p.id !== initialPlan?.id
        )
      );
    });
    return () => {
      active = false;
    };
  }, [isOpen, initialPlan?.id]);

  const showFocusShield =
    horizon !== 'ambition' &&
    status === 'active' &&
    activePlansList.length >= maxActivePlans;

  const [initialSnapshot, setInitialSnapshot] = useState<PlanSnapshot | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    focus.closeSection();
    setDiscardOpen(false);

    let cancelled = false;

    const hydrate = async () => {
      if (initialPlan) {
        const existingTargets = await db.goalTargets
          .where('planId')
          .equals(initialPlan.id)
          .toArray();
        const existingCurrency = existingTargets.find((t) => t.kind === 'currency');
        const finMeta = !existingCurrency ? getPlanFinancialMeta(initialPlan.id) : null;

        const inferredHorizon: PlanHorizon =
          initialPlan.horizon ?? (initialPlan.status === 'paused' ? 'ambition' : 'quarter');

        const snap: PlanSnapshot = {
          title: initialPlan.title,
          category: initialPlan.category,
          horizon: inferredHorizon,
          whyStatement: initialPlan.whyStatement || '',
          description: initialPlan.description || '',
          cycleLabel: initialPlan.cycleLabel || '',
          weeklyTargetMinutes:
            typeof initialPlan.weeklyTargetMinutes === 'number' && initialPlan.weeklyTargetMinutes > 0
              ? String(initialPlan.weeklyTargetMinutes)
              : '',
          startDate: initialPlan.startDate || '',
          targetDate: initialPlan.targetDate || '',
          status: initialPlan.status,
          targetMode: existingCurrency || finMeta ? 'currency' : 'none',
          targetTitle: existingCurrency?.title || '',
          targetValue: existingCurrency
            ? String(existingCurrency.targetValue)
            : finMeta
              ? String(finMeta.targetAmount)
              : '5000',
          currentValue: existingCurrency
            ? String(existingCurrency.currentValue)
            : finMeta
              ? String(finMeta.currentAmount)
              : '0',
          targetUnit: 'صفحة',
          currency: existingCurrency?.currency || finMeta?.currency || 'ج.م',
        };
        if (cancelled) return;
        setTitle(snap.title);
        setCategory(snap.category);
        setHorizon(snap.horizon);
        setWhyStatement(snap.whyStatement);
        setDescription(snap.description);
        setCycleLabel(snap.cycleLabel);
        setWeeklyTargetMinutes(snap.weeklyTargetMinutes);
        setStartDate(snap.startDate);
        setTargetDate(snap.targetDate);
        setStatus(snap.status);
        setTargetMode(snap.targetMode);
        setTargetTitle(snap.targetTitle);
        setTargetValue(snap.targetValue);
        setCurrentValue(snap.currentValue);
        setTargetUnit(snap.targetUnit);
        setCurrency(snap.currency);
        setInitialSnapshot(snap);
      } else {
        const initHorizon = defaultHorizon;
        const snap: PlanSnapshot = {
          title: '',
          category: 'career',
          horizon: initHorizon,
          whyStatement: '',
          description: '',
          cycleLabel: initHorizon === 'quarter' ? 'الربع الحالي' : '',
          weeklyTargetMinutes: '',
          startDate: initHorizon === 'ambition' ? '' : getLocalDateString(),
          targetDate: '',
          status: initHorizon === 'ambition' ? 'paused' : 'active',
          targetMode: 'none',
          targetTitle: '',
          targetValue: '10',
          currentValue: '0',
          targetUnit: 'صفحة',
          currency: 'ج.م',
        };
        if (cancelled) return;
        setTitle(snap.title);
        setCategory(snap.category);
        setHorizon(snap.horizon);
        setWhyStatement(snap.whyStatement);
        setDescription(snap.description);
        setCycleLabel(snap.cycleLabel);
        setWeeklyTargetMinutes(snap.weeklyTargetMinutes);
        setStartDate(snap.startDate);
        setTargetDate(snap.targetDate);
        setStatus(snap.status);
        setTargetMode(snap.targetMode);
        setTargetTitle(snap.targetTitle);
        setTargetValue(snap.targetValue);
        setCurrentValue(snap.currentValue);
        setTargetUnit(snap.targetUnit);
        setCurrency(snap.currency);
        setInitialSnapshot(snap);
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPlan, isOpen, defaultHorizon]);

  const isDirty = useMemo(() => {
    if (!initialSnapshot) return false;
    return (
      initialSnapshot.title !== title ||
      initialSnapshot.category !== category ||
      initialSnapshot.horizon !== horizon ||
      initialSnapshot.whyStatement !== whyStatement ||
      initialSnapshot.description !== description ||
      initialSnapshot.cycleLabel !== cycleLabel ||
      initialSnapshot.weeklyTargetMinutes !== weeklyTargetMinutes ||
      initialSnapshot.startDate !== startDate ||
      initialSnapshot.targetDate !== targetDate ||
      initialSnapshot.status !== status ||
      initialSnapshot.targetMode !== targetMode ||
      initialSnapshot.targetTitle !== targetTitle ||
      initialSnapshot.targetValue !== targetValue ||
      initialSnapshot.currentValue !== currentValue ||
      initialSnapshot.targetUnit !== targetUnit ||
      initialSnapshot.currency !== currency
    );
  }, [
    initialSnapshot,
    title,
    category,
    horizon,
    whyStatement,
    description,
    cycleLabel,
    weeklyTargetMinutes,
    startDate,
    targetDate,
    status,
    targetMode,
    targetTitle,
    targetValue,
    currentValue,
    targetUnit,
    currency,
  ]);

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

  const handleHorizonChange = (nextHorizon: PlanHorizon) => {
    setHorizon(nextHorizon);
    if (!initialPlan) {
      setStatus(nextHorizon === 'ambition' ? 'paused' : 'active');
      if (nextHorizon === 'quarter' && !cycleLabel) setCycleLabel('الربع الحالي');
      if (nextHorizon !== 'ambition' && !startDate) setStartDate(getLocalDateString());
    }
  };

  const handleApplyTemplate = async (tpl: PlanStarterTemplate) => {
    const startStr = getLocalDateString();
    const target = new Date();
    target.setMonth(target.getMonth() + 3);
    await createPlan(
      {
        title: tpl.title,
        category: tpl.category,
        description: tpl.description,
        horizon: 'quarter',
        cycleLabel: 'الربع الحالي',
        startDate: startStr,
        targetDate: getLocalDateString(target),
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

    const parsedWeeklyMins = Number(weeklyTargetMinutes);
    const weeklyMins =
      weeklyTargetMinutes.trim() && Number.isFinite(parsedWeeklyMins) && parsedWeeklyMins > 0
        ? Math.round(parsedWeeklyMins)
        : undefined;

    const payload = {
      title: title.trim(),
      category,
      horizon,
      whyStatement: whyStatement.trim() || undefined,
      description: description.trim() || undefined,
      cycleLabel: cycleLabel.trim() || undefined,
      weeklyTargetMinutes: weeklyMins,
      startDate: startDate || undefined,
      targetDate: targetDate || undefined,
      status,
    };

    const safeTargetVal = Math.max(1, Number(targetValue) || 1);
    const safeCurrentVal = Math.max(0, Number(currentValue) || 0);

    if (initialPlan) {
      await updatePlan(initialPlan.id, payload);
      if (targetMode === 'currency' && Number(targetValue) > 0) {
        await upsertPlanCurrencyTarget(initialPlan.id, {
          title: targetTitle.trim() || 'الهدف المالي',
          targetAmount: safeTargetVal,
          currentAmount: safeCurrentVal,
          currency: currency.trim() || 'ج.م',
        });
      } else if (targetMode === 'number' && Number(targetValue) > 0) {
        await saveGoalTarget({
          planId: initialPlan.id,
          title: targetTitle.trim() || `${title.trim()} (${targetUnit.trim() || 'وحدة'})`,
          kind: 'number',
          startValue: 0,
          currentValue: safeCurrentVal,
          targetValue: safeTargetVal,
          unit: targetUnit.trim() || undefined,
        });
      } else if (initialSnapshot?.targetMode === 'currency' && targetMode === 'none') {
        deletePlanFinancialMeta(initialPlan.id);
      }
    } else {
      const created = await createPlan(payload);
      if (targetMode === 'currency' && Number(targetValue) > 0) {
        await upsertPlanCurrencyTarget(created.id, {
          title: targetTitle.trim() || 'الهدف المالي',
          targetAmount: safeTargetVal,
          currentAmount: safeCurrentVal,
          currency: currency.trim() || 'ج.م',
        });
      } else if (targetMode === 'number' && Number(targetValue) > 0) {
        await saveGoalTarget({
          planId: created.id,
          title: targetTitle.trim() || `مقياس ${title.trim()}`,
          kind: 'number',
          startValue: 0,
          currentValue: safeCurrentVal,
          targetValue: safeTargetVal,
          unit: targetUnit.trim() || undefined,
        });
      }
    }

    onPlanSaved();
    forceClose();
  };

  const hasWhy = Boolean(whyStatement.trim() || description.trim());
  const showWhy = hasWhy || focus.activeSection === 'why';
  const hasRhythm = Boolean(weeklyTargetMinutes.trim() || targetDate || (initialPlan && (startDate || cycleLabel)));
  const showRhythm = hasRhythm || focus.activeSection === 'rhythm';
  const hasTarget = targetMode !== 'none';
  const showTarget = hasTarget || focus.activeSection === 'target';
  const showStatus = Boolean(initialPlan) || focus.activeSection === 'status';

  const launcherItems = [
    ...(!showWhy
      ? [{ key: 'why', label: 'الدافع والوصف', icon: <StickyNote />, onClick: () => focus.openSection('why') }]
      : []),
    ...(!showRhythm
      ? [{ key: 'rhythm', label: 'الإيقاع والمواعيد', icon: <Clock />, onClick: () => focus.openSection('rhythm') }]
      : []),
    ...(!showTarget
      ? [{ key: 'target', label: 'مقياس مبدئي', icon: <Hash />, onClick: () => focus.openSection('target') }]
      : []),
    ...(!showStatus
      ? [{ key: 'status', label: 'الحالة', icon: <Calendar />, onClick: () => focus.openSection('status') }]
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
        title={initialPlan ? 'تعديل الهدف' : 'هدف أو طموح جديد'}
        description="أضف هدفك في ثوانٍ — ووسّع التفاصيل الاختيارية وقتما تحب"
        icon={
          <div className="size-10 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
            <Target className="size-5" />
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
              {initialPlan ? 'حفظ التعديلات' : 'إنشاء الهدف'}
            </button>
          </div>
        }
      >
        <form id="plan-form" onSubmit={handleSubmit} className="flex flex-col gap-4 [&>*]:shrink-0 font-['Tajawal']">
          {/* Proactive Focus Shield WIP Gate */}
          {showFocusShield && (
            <div className="rounded-2xl border border-warning-border bg-warning-soft/75 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-start gap-2 text-warning-text font-bold">
                <ShieldAlert className="size-4 shrink-0 mt-0.5" />
                <span>
                  درع التركيز: لديك حالياً {activePlansList.length} من {maxActivePlans} أهداف نشطة. إضافة هدف جديد قد يشتت تركيزك.
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setHorizon('ambition');
                    setStatus('paused');
                  }}
                  className="min-h-10 px-3 rounded-xl bg-space-primary text-space-primary-fg font-black text-[11px] cursor-pointer"
                >
                  اركنها في بنك الطموحات
                </button>
                {activePlansList[0] && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetToPause = activePlansList[activePlansList.length - 1];
                      void updatePlan(targetToPause.id, { status: 'paused' }).then(() => {
                        setActivePlansList((prev) => prev.filter((p) => p.id !== targetToPause.id));
                      });
                    }}
                    className="min-h-10 px-3 rounded-xl border border-border-default bg-bg-surface text-text-primary font-bold text-[11px] cursor-pointer"
                  >
                    إيقاف «{activePlansList[activePlansList.length - 1].title.slice(0, 20)}» وتفعيل هذا
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 1. Title (Fast 10-second capture) */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary mb-1.5">
              <span>عنوان الهدف</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
            </label>
            <input
              type="text"
              autoFocus={!initialPlan}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: تعلّم مهارة جديدة، ختم كتاب، صندوق الطوارئ…"
              required
              className="w-full min-h-11 px-4 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-space-primary"
            />
          </div>

          {/* 2. Horizon */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">الأفق الزمني</label>
            <FormSegmentedControl
              columns={3}
              value={horizon}
              onChange={handleHorizonChange}
              options={[
                { value: 'quarter', label: 'الدورة الحالية' },
                {
                  value: 'year',
                  label: 'هدف سنوي',
                  activeClass: 'border-info-border bg-info-soft text-info-text',
                },
                {
                  value: 'ambition',
                  label: 'بنك الطموحات',
                  activeClass: 'border-warning-border bg-warning-soft text-warning-text',
                },
              ]}
            />
          </div>

          {/* 3. Category Chips */}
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

          {/* 4. Optional Collapsible Sections */}
          {showWhy && (
            <FormFocusSection
              title="الدافع والوصف"
              icon={<StickyNote />}
              open={focus.isOpen('why')}
              onOpen={() => focus.openSection('why')}
              onDone={focus.closeSection}
              onClear={() => {
                setWhyStatement('');
                setDescription('');
              }}
              isEmptyOptional={!hasWhy}
              summary={
                whyStatement.trim() ? (
                  <FormSummaryPill>{whyStatement.trim()}</FormSummaryPill>
                ) : description.trim() ? (
                  <FormSummaryPill>{description.trim()}</FormSummaryPill>
                ) : undefined
              }
            >
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-text-secondary mb-1">
                    لماذا هذا الهدف مهم لك الآن؟
                  </label>
                  <input
                    type="text"
                    value={whyStatement}
                    onChange={(e) => setWhyStatement(e.target.value)}
                    placeholder="جملة واحدة تذكّرك بالمعنى والسبب…"
                    className="w-full min-h-10 px-3 rounded-xl bg-bg-subtle border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-text-secondary mb-1">
                    تفاصيل أو ملاحظات إضافية
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="سياق مختصر أو معايير النجاح…"
                    rows={3}
                    className="w-full p-3 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-xs focus:outline-none focus:border-space-primary resize-none"
                  />
                </div>
              </div>
            </FormFocusSection>
          )}

          {showRhythm && (
            <FormFocusSection
              title="الإيقاع والمواعيد"
              icon={<Clock />}
              open={focus.isOpen('rhythm')}
              onOpen={() => focus.openSection('rhythm')}
              onDone={focus.closeSection}
              onClear={() => {
                setWeeklyTargetMinutes('');
                setStartDate('');
                setTargetDate('');
                setCycleLabel('');
              }}
              isEmptyOptional={!hasRhythm}
              summary={
                <>
                  {weeklyTargetMinutes.trim() && (
                    <FormSummaryPill tone="primary">{weeklyTargetMinutes} د/أسبوع</FormSummaryPill>
                  )}
                  {targetDate && <FormSummaryPill>{targetDate}</FormSummaryPill>}
                </>
              }
            >
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-text-secondary">
                    الالتزام الأسبوعي المستهدف (بالدقائق)
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {RHYTHM_PRESETS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setWeeklyTargetMinutes(String(mins))}
                        className={cn(
                          'min-h-8 rounded-full border px-2.5 text-[11px] font-mono font-bold cursor-pointer transition-colors',
                          weeklyTargetMinutes === String(mins)
                            ? 'border-space-border bg-space-soft text-space-text'
                            : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary'
                        )}
                      >
                        {mins >= 60 ? `${mins / 60} س` : `${mins} د`}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={0}
                      value={weeklyTargetMinutes}
                      onChange={(e) => setWeeklyTargetMinutes(e.target.value)}
                      placeholder="دقائق"
                      className="w-24 min-h-8 px-2.5 rounded-full bg-bg-surface border border-border-default text-[11px] font-mono tabular-nums text-text-primary focus:outline-none focus:border-space-primary"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-text-secondary">تاريخ البداية</label>
                    <DatePicker
                      value={startDate || null}
                      onChange={(iso) => setStartDate(iso || '')}
                      presetContext="schedule"
                      placeholder="البداية…"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-text-secondary">الموعد المستهدف</label>
                    <DatePicker
                      value={targetDate || null}
                      onChange={(iso) => setTargetDate(iso || '')}
                      presetContext="schedule"
                      placeholder="الموعد المستهدف…"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-text-secondary">وسم الدورة (اختياري)</label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CYCLE_PRESETS.map((lbl) => (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => setCycleLabel(lbl)}
                        className={cn(
                          'min-h-8 rounded-full border px-2.5 text-[11px] font-bold cursor-pointer transition-colors',
                          cycleLabel === lbl
                            ? 'border-space-border bg-space-soft text-space-text'
                            : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary'
                        )}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </FormFocusSection>
          )}

          {showTarget && (
            <FormFocusSection
              title="مقياس مبدئي"
              icon={<Hash />}
              open={focus.isOpen('target')}
              onOpen={() => focus.openSection('target')}
              onDone={focus.closeSection}
              onClear={() => setTargetMode('none')}
              isEmptyOptional={targetMode === 'none'}
              summary={
                targetMode === 'currency' ? (
                  <FormSummaryPill tone="success">
                    {Number(targetValue || 0).toLocaleString('en-US')} {currency}
                  </FormSummaryPill>
                ) : targetMode === 'number' ? (
                  <FormSummaryPill tone="primary">
                    {currentValue}/{targetValue} {targetUnit}
                  </FormSummaryPill>
                ) : undefined
              }
            >
              <div className="space-y-3">
                <FormSegmentedControl
                  columns={3}
                  value={targetMode}
                  onChange={(m) => {
                    setTargetMode(m);
                    if (m === 'currency' && Number(targetValue) < 100) setTargetValue('5000');
                    if (m === 'number' && Number(targetValue) > 1000) setTargetValue('10');
                  }}
                  options={[
                    { value: 'none', label: 'بدون مقياس' },
                    { value: 'number', label: 'مقياس رقمي' },
                    {
                      value: 'currency',
                      label: 'هدف مالي',
                      activeClass: 'border-success-border bg-success-soft text-success-text',
                    },
                  ]}
                />

                {targetMode !== 'none' && (
                  <div className="space-y-2.5 rounded-xl bg-bg-surface border border-border-default p-3">
                    <input
                      type="text"
                      value={targetTitle}
                      onChange={(e) => setTargetTitle(e.target.value)}
                      placeholder={
                        targetMode === 'currency'
                          ? 'اسم المقياس (مثال: رصيد الادخار)'
                          : 'اسم المقياس (مثال: صفحات الحفظ)'
                      }
                      className="w-full min-h-9 px-3 rounded-lg bg-bg-subtle border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10.5px] font-bold text-text-muted mb-1">الحالي</label>
                        <input
                          type="number"
                          min={0}
                          value={currentValue}
                          onChange={(e) => setCurrentValue(e.target.value)}
                          className="w-full min-h-9 px-2 rounded-lg bg-bg-subtle border border-border-default text-xs font-mono tabular-nums text-text-primary focus:outline-none focus:border-space-primary"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-bold text-text-muted mb-1">المستهدف</label>
                        <input
                          type="number"
                          min={1}
                          value={targetValue}
                          onChange={(e) => setTargetValue(e.target.value)}
                          className="w-full min-h-9 px-2 rounded-lg bg-bg-subtle border border-border-default text-xs font-mono tabular-nums text-text-primary focus:outline-none focus:border-space-primary"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-bold text-text-muted mb-1">
                          {targetMode === 'currency' ? 'العملة' : 'الوحدة'}
                        </label>
                        <input
                          type="text"
                          value={targetMode === 'currency' ? currency : targetUnit}
                          onChange={(e) =>
                            targetMode === 'currency'
                              ? setCurrency(e.target.value)
                              : setTargetUnit(e.target.value)
                          }
                          className="w-full min-h-9 px-2 rounded-lg bg-bg-subtle border border-border-default text-xs text-text-primary focus:outline-none focus:border-space-primary"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </FormFocusSection>
          )}

          {showStatus && (
            <div>
              <label className="block text-xs font-bold text-text-secondary mb-1.5">الحالة</label>
              <FormSegmentedControl
                columns={3}
                value={status}
                onChange={setStatus}
                options={[
                  { value: 'active', label: 'نشط الآن' },
                  {
                    value: 'paused',
                    label: 'في الانتظار',
                    activeClass: 'border-warning-border bg-warning-soft text-warning-text',
                  },
                  {
                    value: 'completed',
                    label: 'مكتمل',
                    activeClass: 'border-success-border bg-success-soft text-success-text',
                  },
                ]}
              />
            </div>
          )}

          <FormSectionLauncher items={launcherItems} />

          {/* Optional Starter Templates on Create */}
          {!initialPlan && horizon !== 'ambition' && (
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
        description="لديك تغييرات لم تُحفظ بعد في هذا الهدف."
        confirmLabel="تجاهل"
        cancelLabel="متابعة التعديل"
        onConfirm={forceClose}
        onCancel={() => setDiscardOpen(false)}
      />
    </>
  );
};
