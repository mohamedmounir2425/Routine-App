import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  FolderKanban,
  GraduationCap,
  Hash,
  Trash2,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import type { GoalHabitSignalSource, GoalTarget, GoalTargetKind } from '../../../types';
import {
  listLinkableCrossSpaceEntities,
  type LinkableCrossSpaceEntities,
} from '../../../db/goalCrossSpaceBridge';
import {
  deleteGoalTarget,
  saveGoalTarget,
  upsertPlanCurrencyTarget,
} from '../../../db/goalTargetsQueries';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { FormSelectPicker } from '../../../components/ui/form-primitives';
import { blurActiveElement } from '../../../hooks/useVisualViewport';
import { cn } from '../../../lib/utils';

export interface GoalTargetModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  planId: string;
  planTitle?: string;
  initialTarget?: GoalTarget | null;
  sharedMode?: boolean;
  onCustomSave?: (
    input: Omit<GoalTarget, 'id' | 'createdAt' | 'updatedAt' | 'sortOrder'> & {
      id?: string;
      sortOrder?: number;
    }
  ) => Promise<boolean>;
  onCustomDelete?: (targetId: string) => Promise<boolean>;
  onSaved?: () => void;
}

const KIND_OPTIONS: Array<{
  kind: GoalTargetKind;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { kind: 'number', label: 'رقم', icon: Hash },
  { kind: 'currency', label: 'مالي', icon: Wallet },
  { kind: 'linked_project', label: 'مشروع', icon: FolderKanban },
  { kind: 'linked_learning', label: 'تعلم', icon: GraduationCap },
  { kind: 'habit_signal', label: 'عادة', icon: Activity },
];

const HABIT_SOURCES: Array<{ id: GoalHabitSignalSource; label: string; defaultTarget: number }> = [
  { id: 'worship_prayers', label: 'الصلوات اليومية', defaultTarget: 7 },
  { id: 'worship_quran', label: 'الورد القرآني', defaultTarget: 7 },
  { id: 'worship_wird', label: 'الأذكار والأوراد', defaultTarget: 7 },
  { id: 'health_workouts', label: 'التمارين الرياضية', defaultTarget: 4 },
  { id: 'focus_minutes', label: 'دقائق التركيز', defaultTarget: 180 },
];

const UNIT_PRESETS = ['صفحة', 'كتاب', 'جلسة', 'ساعة', 'مهمة'];
const CURRENCY_PRESETS = ['ج.م', 'ر.س', '$', 'د.إ'];
const WINDOW_PRESETS = [7, 14, 30];

const EMPTY_ENTITIES: LinkableCrossSpaceEntities = {
  workProjects: [],
  homeProjects: [],
  financeVaults: [],
  learningItems: [],
};

export const GoalTargetModal: React.FC<GoalTargetModalProps> = ({
  open,
  onOpenChange,
  planId,
  planTitle,
  initialTarget,
  sharedMode = false,
  onCustomSave,
  onCustomDelete,
  onSaved,
}) => {
  const [entities, setEntities] = useState<LinkableCrossSpaceEntities>(EMPTY_ENTITIES);
  const [kind, setKind] = useState<GoalTargetKind>('number');
  const [title, setTitle] = useState('');
  const [currentValue, setCurrentValue] = useState('0');
  const [targetValue, setTargetValue] = useState('10');
  const [unit, setUnit] = useState('صفحة');
  const [currency, setCurrency] = useState('ج.م');
  const [linkedVaultId, setLinkedVaultId] = useState('');
  const [linkedProjectId, setLinkedProjectId] = useState('');
  const [linkedLearningId, setLinkedLearningId] = useState('');
  const [habitSignalSource, setHabitSignalSource] = useState<GoalHabitSignalSource>('worship_quran');
  const [habitWindowDays, setHabitWindowDays] = useState<number>(7);
  const [initialSnap, setInitialSnap] = useState('');
  const [discardOpen, setDiscardOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDiscardOpen(false);
    setDeleteOpen(false);

    if (!sharedMode) {
      void listLinkableCrossSpaceEntities().then(setEntities).catch(() => setEntities(EMPTY_ENTITIES));
    } else {
      setEntities(EMPTY_ENTITIES);
    }

    const rawKind: GoalTargetKind = initialTarget?.kind ?? 'number';
    const k: GoalTargetKind =
      sharedMode && rawKind !== 'number' && rawKind !== 'currency' ? 'number' : rawKind;
    const t = initialTarget?.title ?? '';
    const cur = String(initialTarget?.currentValue ?? 0);
    const tgt = String(initialTarget?.targetValue ?? (k === 'number' ? 10 : k === 'currency' ? 5000 : k === 'habit_signal' ? 7 : 1));
    const u = initialTarget?.unit ?? 'صفحة';
    const curr = initialTarget?.currency ?? 'ج.م';
    const vId = initialTarget?.linkedVaultId ?? '';
    const pId = initialTarget?.linkedProjectId ?? '';
    const lId = initialTarget?.linkedLearningId ?? '';
    const hSrc: GoalHabitSignalSource = initialTarget?.habitSignalSource ?? 'worship_quran';
    const hWin = initialTarget?.habitWindowDays ?? 7;

    setKind(k);
    setTitle(t);
    setCurrentValue(cur);
    setTargetValue(tgt);
    setUnit(u);
    setCurrency(curr);
    setLinkedVaultId(vId);
    setLinkedProjectId(pId);
    setLinkedLearningId(lId);
    setHabitSignalSource(hSrc);
    setHabitWindowDays(hWin);
    setInitialSnap(JSON.stringify({ k, t, cur, tgt, u, curr, vId, pId, lId, hSrc, hWin }));
  }, [open, initialTarget, sharedMode]);

  const currentSnap = useMemo(
    () =>
      JSON.stringify({
        k: kind,
        t: title,
        cur: currentValue,
        tgt: targetValue,
        u: unit,
        curr: currency,
        vId: linkedVaultId,
        pId: linkedProjectId,
        lId: linkedLearningId,
        hSrc: habitSignalSource,
        hWin: habitWindowDays,
      }),
    [kind, title, currentValue, targetValue, unit, currency, linkedVaultId, linkedProjectId, linkedLearningId, habitSignalSource, habitWindowDays]
  );

  const isDirty = Boolean(initialSnap) && currentSnap !== initialSnap;

  const projectOptions = useMemo(
    () => [
      ...entities.workProjects.map((p) => ({ value: p.id, label: `العمل · ${p.title}` })),
      ...entities.homeProjects.map((p) => ({ value: p.id, label: `المنزل · ${p.title}` })),
    ],
    [entities.workProjects, entities.homeProjects]
  );

  const vaultOptions = useMemo(
    () => entities.financeVaults.map((v) => ({ value: v.id, label: `${v.title} (${Math.round(v.currentAmount).toLocaleString('en-US')} / ${Math.round(v.targetAmount).toLocaleString('en-US')})` })),
    [entities.financeVaults]
  );

  const learningOptions = useMemo(
    () => entities.learningItems.map((l) => ({ value: l.id, label: `${l.title} (${l.completedUnits}/${l.totalUnits})` })),
    [entities.learningItems]
  );

  const forceClose = () => {
    blurActiveElement();
    setDiscardOpen(false);
    setDeleteOpen(false);
    onOpenChange(false);
  };

  const requestClose = () => {
    if (isDirty) {
      blurActiveElement();
      setDiscardOpen(true);
      return;
    }
    forceClose();
  };

  const handleSelectVault = (vaultId: string) => {
    setLinkedVaultId(vaultId);
    const vault = entities.financeVaults.find((v) => v.id === vaultId);
    if (!vault) return;
    if (!title.trim()) setTitle(vault.title);
    setCurrentValue(String(Math.max(0, vault.currentAmount || 0)));
    setTargetValue(String(Math.max(1, vault.targetAmount || 1000)));
  };

  const handleSelectProject = (projectId: string) => {
    setLinkedProjectId(projectId);
    const proj =
      entities.workProjects.find((p) => p.id === projectId) ??
      entities.homeProjects.find((p) => p.id === projectId);
    if (proj && !title.trim()) {
      setTitle(proj.title);
    }
  };

  const handleSelectLearning = (learningId: string) => {
    setLinkedLearningId(learningId);
    const item = entities.learningItems.find((l) => l.id === learningId);
    if (item) {
      if (!title.trim()) setTitle(item.title);
      setTargetValue(String(Math.max(1, item.totalUnits || 1)));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      toast.error('اكتب عنوان المقياس أولاً');
      return;
    }
    if (kind === 'linked_project' && !linkedProjectId) {
      toast.error('اختر المشروع المرتبط');
      return;
    }
    if (kind === 'linked_learning' && !linkedLearningId) {
      toast.error('اختر الدورة أو الكتاب المرتبط');
      return;
    }

    setSaving(true);
    try {
      const safeCurrent = Math.max(0, Number(currentValue) || 0);
      const safeTarget = Math.max(1, Number(targetValue) || 1);

      if (onCustomSave) {
        const ok = await onCustomSave({
          id: initialTarget?.id,
          planId,
          title: cleanTitle,
          kind,
          startValue: initialTarget?.startValue ?? 0,
          currentValue: kind === 'number' || kind === 'currency' ? safeCurrent : 0,
          targetValue: kind === 'linked_project' ? 1 : safeTarget,
          unit: kind === 'number' ? unit.trim() || undefined : undefined,
          currency: kind === 'currency' ? currency.trim() || 'ج.م' : undefined,
          sortOrder: initialTarget?.sortOrder,
        });
        if (!ok) return;
        toast.success(initialTarget ? 'تم تحديث المقياس المشترك' : 'تمت إضافة المقياس المشترك');
        onSaved?.();
        forceClose();
        return;
      }

      if (kind === 'currency') {
        if (!initialTarget) {
          await upsertPlanCurrencyTarget(planId, {
            title: cleanTitle,
            currentAmount: safeCurrent,
            targetAmount: safeTarget,
            currency: currency.trim() || 'ج.م',
            linkedVaultId: linkedVaultId || undefined,
          });
        } else {
          await saveGoalTarget({
            id: initialTarget.id,
            planId,
            title: cleanTitle,
            kind: 'currency',
            startValue: initialTarget.startValue ?? 0,
            currentValue: safeCurrent,
            targetValue: safeTarget,
            currency: currency.trim() || 'ج.م',
            linkedVaultId: linkedVaultId || undefined,
            sortOrder: initialTarget.sortOrder,
          });
        }
      } else {
        await saveGoalTarget({
          id: initialTarget?.id,
          planId,
          title: cleanTitle,
          kind,
          startValue: initialTarget?.startValue ?? 0,
          currentValue: kind === 'number' ? safeCurrent : 0,
          targetValue: kind === 'linked_project' ? 1 : safeTarget,
          unit: kind === 'number' ? unit.trim() || undefined : undefined,
          linkedProjectId: kind === 'linked_project' ? linkedProjectId : undefined,
          linkedLearningId: kind === 'linked_learning' ? linkedLearningId : undefined,
          habitSignalSource: kind === 'habit_signal' ? habitSignalSource : undefined,
          habitWindowDays: kind === 'habit_signal' ? habitWindowDays : undefined,
          sortOrder: initialTarget?.sortOrder,
        });
      }

      toast.success(initialTarget ? 'تم تحديث المقياس' : 'تمت إضافة المقياس بنجاح');
      onSaved?.();
      forceClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initialTarget) return;
    if (onCustomDelete) {
      const ok = await onCustomDelete(initialTarget.id);
      if (!ok) return;
      toast.success('تم حذف المقياس المشترك');
      onSaved?.();
      forceClose();
      return;
    }
    await deleteGoalTarget(initialTarget.id);
    toast.success('تم حذف المقياس');
    onSaved?.();
    forceClose();
  };

  const visibleKindOptions = useMemo(
    () => (sharedMode ? KIND_OPTIONS.filter((opt) => opt.kind === 'number' || opt.kind === 'currency') : KIND_OPTIONS),
    [sharedMode]
  );

  return (
    <>
      <ResponsiveOverlay
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) requestClose();
        }}
        kind="form"
        title={initialTarget ? 'تعديل المقياس' : 'إضافة مقياس نجاح'}
        description={planTitle ? `مرتبط بهدف: ${planTitle}` : 'اختر طريقة قياس التقدم نحو الهدف'}
        icon={
          <div className="size-10 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
            <Hash className="size-5" />
          </div>
        }
        footer={
          <div className="flex items-center justify-between gap-2 w-full">
            <div>
              {initialTarget && (
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="min-h-11 px-3 rounded-xl text-xs font-bold text-danger-text hover:bg-danger-soft inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="size-4" />
                  <span>حذف</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={requestClose}
                className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary hover:bg-bg-subtle cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                form="goal-target-form"
                disabled={saving}
                className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black cursor-pointer disabled:opacity-60"
              >
                {initialTarget ? 'حفظ التعديل' : 'إضافة المقياس'}
              </button>
            </div>
          </div>
        }
      >
        <form id="goal-target-form" onSubmit={handleSubmit} className="flex flex-col gap-4 [&>*]:shrink-0 font-['Tajawal']">
          {/* Kind Selector */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">نوع المقياس</label>
            <div className={cn('grid gap-1.5', sharedMode ? 'grid-cols-2' : 'grid-cols-5')}>
              {visibleKindOptions.map((opt) => {
                const Icon = opt.icon;
                const active = kind === opt.kind;
                return (
                  <button
                    key={opt.kind}
                    type="button"
                    onClick={() => {
                      setKind(opt.kind);
                      if (opt.kind === 'currency' && Number(targetValue) < 100) setTargetValue('5000');
                      if (opt.kind === 'habit_signal') setTargetValue(String(HABIT_SOURCES.find((s) => s.id === habitSignalSource)?.defaultTarget ?? 7));
                    }}
                    className={cn(
                      'min-h-11 rounded-xl border flex flex-col items-center justify-center gap-1 px-1 text-[10.5px] font-bold cursor-pointer transition-colors',
                      active
                        ? 'border-space-border bg-space-soft text-space-text'
                        : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">اسم المقياس</label>
            <input
              type="text"
              required
              autoFocus={!initialTarget}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === 'number'
                  ? 'مثال: صفحات الحفظ المتقن'
                  : kind === 'currency'
                    ? 'مثال: رصيد صندوق الطوارئ'
                    : kind === 'linked_project'
                      ? 'مثال: إنجاز مهام لوحة التحكم'
                      : kind === 'linked_learning'
                        ? 'مثال: إتمام محاضرات الدورة'
                        : 'مثال: أيام الالتزام بالورد القرآني'
              }
              className="w-full min-h-11 px-3.5 rounded-xl bg-bg-subtle border border-border-default text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
            />
          </div>

          {/* Number Target Fields */}
          {kind === 'number' && (
            <div className="space-y-3 rounded-2xl border border-border-default bg-bg-subtle/60 p-3.5">
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-text-secondary mb-1">القيمة الحالية</label>
                  <input
                    type="number"
                    min={0}
                    value={currentValue}
                    onChange={(e) => setCurrentValue(e.target.value)}
                    className="w-full min-h-10 px-2.5 rounded-xl bg-bg-surface border border-border-default text-xs font-mono tabular-nums text-text-primary focus:outline-none focus:border-space-primary"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-text-secondary mb-1">المستهدف</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={targetValue}
                    onChange={(e) => setTargetValue(e.target.value)}
                    className="w-full min-h-10 px-2.5 rounded-xl bg-bg-surface border border-border-default text-xs font-mono tabular-nums text-text-primary focus:outline-none focus:border-space-primary"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-text-secondary mb-1">الوحدة</label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="صفحة"
                    className="w-full min-h-10 px-2.5 rounded-xl bg-bg-surface border border-border-default text-xs text-text-primary focus:outline-none focus:border-space-primary"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {UNIT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setUnit(preset)}
                    className={cn(
                      'min-h-8 rounded-full border px-2.5 text-[11px] font-bold cursor-pointer transition-colors',
                      unit === preset
                        ? 'border-space-border bg-space-soft text-space-text'
                        : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary'
                    )}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Currency Target Fields */}
          {kind === 'currency' && (
            <div className="space-y-3 rounded-2xl border border-border-default bg-bg-subtle/60 p-3.5">
              {!sharedMode && vaultOptions.length > 0 && (
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-text-secondary">
                    ربط بخزنة ادخار (اختياري)
                  </label>
                  <FormSelectPicker
                    title="اختر خزنة ادخار"
                    value={linkedVaultId}
                    onChange={handleSelectVault}
                    emptyLabel="إدخال يدوي بدون ربط بخزنة"
                    placeholder="اختر خزنة…"
                    options={vaultOptions}
                  />
                </div>
              )}

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-text-secondary mb-1">الرصيد الحالي</label>
                  <input
                    type="number"
                    min={0}
                    value={currentValue}
                    onChange={(e) => setCurrentValue(e.target.value)}
                    className="w-full min-h-10 px-2.5 rounded-xl bg-bg-surface border border-border-default text-xs font-mono tabular-nums text-text-primary focus:outline-none focus:border-space-primary"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-text-secondary mb-1">المبلغ المستهدف</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={targetValue}
                    onChange={(e) => setTargetValue(e.target.value)}
                    className="w-full min-h-10 px-2.5 rounded-xl bg-bg-surface border border-border-default text-xs font-mono tabular-nums text-text-primary focus:outline-none focus:border-space-primary"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-text-secondary mb-1">العملة</label>
                  <input
                    type="text"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full min-h-10 px-2.5 rounded-xl bg-bg-surface border border-border-default text-xs text-text-primary focus:outline-none focus:border-space-primary"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CURRENCY_PRESETS.map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setCurrency(cur)}
                    className={cn(
                      'min-h-8 rounded-full border px-2.5 text-[11px] font-bold cursor-pointer transition-colors',
                      currency.trim() === cur
                        ? 'border-space-border bg-space-soft text-space-text'
                        : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary'
                    )}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Linked Project */}
          {kind === 'linked_project' && (
            <div className="space-y-2 rounded-2xl border border-border-default bg-bg-subtle/60 p-3.5">
              <label className="block text-[11px] font-bold text-text-secondary">
                المشروع المرتبط (يتحدث تلقائياً عند إتمام المهام)
              </label>
              {projectOptions.length === 0 ? (
                <p className="text-xs text-text-muted">لا توجد مشاريع نشطة في العمل أو المنزل حالياً.</p>
              ) : (
                <FormSelectPicker
                  title="اختر مشروعاً"
                  value={linkedProjectId}
                  onChange={handleSelectProject}
                  placeholder="اختر مشروعاً من العمل أو المنزل…"
                  options={projectOptions}
                />
              )}
            </div>
          )}

          {/* Linked Learning */}
          {kind === 'linked_learning' && (
            <div className="space-y-2 rounded-2xl border border-border-default bg-bg-subtle/60 p-3.5">
              <label className="block text-[11px] font-bold text-text-secondary">
                الدورة أو الكتاب المرتبط (يتحدث تلقائياً مع تقدم الدراسة)
              </label>
              {learningOptions.length === 0 ? (
                <p className="text-xs text-text-muted">لا توجد دورات أو كتب مضافة حالياً.</p>
              ) : (
                <FormSelectPicker
                  title="اختر دورة أو كتاباً"
                  value={linkedLearningId}
                  onChange={handleSelectLearning}
                  placeholder="اختر من مكتبة التعلم…"
                  options={learningOptions}
                />
              )}
            </div>
          )}

          {/* Habit Signal */}
          {kind === 'habit_signal' && (
            <div className="space-y-3 rounded-2xl border border-border-default bg-bg-subtle/60 p-3.5">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-text-secondary">مصدر الإشارة التلقائية</label>
                <div className="flex flex-wrap gap-1.5">
                  {HABIT_SOURCES.map((src) => {
                    const active = habitSignalSource === src.id;
                    return (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => {
                          setHabitSignalSource(src.id);
                          setTargetValue(String(src.defaultTarget));
                        }}
                        className={cn(
                          'min-h-9 rounded-xl border px-3 text-xs font-bold cursor-pointer transition-colors',
                          active
                            ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary'
                        )}
                      >
                        {src.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-text-secondary">النافذة الزمنية</label>
                  <div className="flex gap-1.5">
                    {WINDOW_PRESETS.map((days) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => setHabitWindowDays(days)}
                        className={cn(
                          'flex-1 min-h-10 rounded-xl border text-xs font-mono font-bold cursor-pointer transition-colors',
                          habitWindowDays === days
                            ? 'border-space-border bg-space-soft text-space-text'
                            : 'border-border-default bg-bg-surface text-text-muted hover:text-text-primary'
                        )}
                      >
                        {days}ي
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-text-secondary">
                    العدد المطلوب
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={targetValue}
                    onChange={(e) => setTargetValue(e.target.value)}
                    className="w-full min-h-10 px-3 rounded-xl bg-bg-surface border border-border-default text-xs font-mono tabular-nums text-text-primary focus:outline-none focus:border-space-primary"
                  />
                </div>
              </div>
            </div>
          )}
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discardOpen}
        tone="warning"
        title="تجاهل التعديلات غير المحفوظة؟"
        description="لديك تغييرات لم تُحفظ بعد في هذا المقياس."
        confirmLabel="تجاهل"
        cancelLabel="متابعة التعديل"
        onConfirm={forceClose}
        onCancel={() => setDiscardOpen(false)}
      />

      <ConfirmOverlay
        open={deleteOpen}
        tone="danger"
        title={`حذف مقياس «${initialTarget?.title ?? ''}»؟`}
        description="سيُحذف هذا المقياس من الهدف مع الإبقاء على أي مشروع أو دورة أو خزنة مرتبطة به."
        confirmLabel="حذف"
        cancelLabel="تراجع"
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </>
  );
};
