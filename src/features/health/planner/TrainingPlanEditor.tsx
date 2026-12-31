import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ClipboardList,
  Dumbbell,
  Layers,
  Minus,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Star,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import type { SessionExercise, TrainingPlan, TrainingSession } from '../../../types/health';
import type { Exercise, MuscleCategory } from '../../../types';
import { workspaceStorage } from '../../../db/workspaceScope';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import {
  FormFocusSection,
  FormSectionLauncher,
  FormSegmentedControl,
  FormSelectPicker,
  FormSummaryPill,
  useFormFocusSection,
} from '../../../components/ui/form-primitives';
import { newId, putHealth } from '../data/trainingRepository';
import { useHealthControllerContext } from '../HealthContext';
import { ExerciseAnimation } from '../player/components/ExerciseAnimation';

const DRAFT_PREFIX = 'health_training_plan_draft_';

function readPlanDraft(key: string): TrainingPlan | null {
  try {
    const parsed = JSON.parse(workspaceStorage.getItem(key) ?? 'null');
    return parsed?.id && Array.isArray(parsed?.sessions) && typeof parsed.name === 'string'
      ? (parsed as TrainingPlan)
      : null;
  } catch {
    return null;
  }
}

function StepperRow({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (next: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-border-default bg-bg-subtle/60 px-3.5 py-2.5">
      <span className="text-xs font-bold text-text-primary">{label}</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - step))}
          aria-label={`إنقاص ${label}`}
          className="grid size-9 cursor-pointer place-items-center rounded-xl border border-border-default bg-bg-surface text-text-primary hover:border-space-border"
        >
          <Minus className="size-4" />
        </button>
        <input
          type="number"
          min={min}
          max={max}
          value={value}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            if (Number.isFinite(parsed)) {
              onChange(Math.min(max, Math.max(min, Math.round(parsed))));
            }
          }}
          className="min-h-9 w-16 rounded-xl border border-border-default bg-bg-surface px-1 text-center font-mono text-sm font-black text-text-primary focus:border-space-primary focus:outline-none"
        />
        {unit && <span className="text-[11px] font-bold text-text-muted">{unit}</span>}
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + step))}
          aria-label={`زيادة ${label}`}
          className="grid size-9 cursor-pointer place-items-center rounded-xl border border-border-default bg-bg-surface text-text-primary hover:border-space-border"
        >
          <Plus className="size-4" />
        </button>
      </div>
    </div>
  );
}

const CATEGORY_OPTIONS = [
  { value: 'mobility', label: 'مرونة وإطالة' },
  { value: 'core', label: 'جذع وبطن' },
  { value: 'back', label: 'ظهر' },
  { value: 'neck', label: 'رقبة' },
  { value: 'legs', label: 'أرجل' },
];

export function TrainingPlanEditor({
  initial,
  close,
}: {
  initial?: TrainingPlan;
  close: () => void;
}) {
  const health = useHealthControllerContext();
  const draftKey = `${DRAFT_PREFIX}${initial?.id ?? 'new'}`;

  const [plan, setPlan] = useState<TrainingPlan>(() => {
    const saved = readPlanDraft(draftKey);
    if (saved) return saved;
    return initial
      ? structuredClone(initial)
      : {
          id: newId(),
          name: '',
          description: '',
          sessions: [{ id: newId(), name: 'جلستي', items: [] }],
          painTracking: false,
          archived: false,
          updatedAt: new Date().toISOString(),
        };
  });

  const [sessionId, setSessionId] = useState(plan.sessions[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [favorites, setFavorites] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  // Quick inline new exercise creation
  const [showNewExForm, setShowNewExForm] = useState(false);
  const [newExName, setNewExName] = useState('');
  const [newExCategory, setNewExCategory] = useState<MuscleCategory>('mobility');
  const [newExMode, setNewExMode] = useState<'time' | 'reps'>('time');
  const [newExValue, setNewExValue] = useState<number>(45);
  const [newExRest, setNewExRest] = useState<number>(15);
  const [newExError, setNewExError] = useState('');
  const [addingExercise, setAddingExercise] = useState(false);

  const [discardOpen, setDiscardOpen] = useState(false);
  const [deleteSessionOpen, setDeleteSessionOpen] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; sessions?: string }>({});
  const [saving, setSaving] = useState(false);

  const focus = useFormFocusSection<'sessions' | 'details'>(null);

  const current = plan.sessions.find((s) => s.id === sessionId) ?? plan.sessions[0];

  useEffect(() => {
    workspaceStorage.setItem(draftKey, JSON.stringify(plan));
  }, [plan, draftKey]);

  const updateSession = (update: Partial<TrainingSession>) =>
    setPlan((p) => ({
      ...p,
      sessions: p.sessions.map((s) => (s.id === current.id ? { ...s, ...update } : s)),
    }));

  const changeItem = (id: string, update: Partial<SessionExercise>) =>
    updateSession({
      items: current.items.map((i) => (i.id === id ? { ...i, ...update } : i)),
    });

  const add = (e: Exercise) => {
    setFieldErrors((prev) => ({ ...prev, sessions: undefined }));
    updateSession({
      items: [
        ...current.items,
        {
          id: newId(),
          exerciseId: e.id,
          sets: 1,
          durationSeconds: e.reps ? undefined : e.durationSeconds,
          reps: e.reps,
          restSeconds: e.restAfterSeconds ?? 15,
        },
      ],
    });
  };

  const [original] = useState(() =>
    JSON.stringify(
      initial ?? {
        id: plan.id,
        name: '',
        description: '',
        sessions: [{ id: plan.sessions[0]?.id, name: 'جلستي', items: [] }],
        painTracking: false,
        archived: false,
        updatedAt: plan.updatedAt,
      }
    )
  );
  const dirty = JSON.stringify(plan) !== original;

  useEffect(() => {
    const leave = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', leave);
    return () => window.removeEventListener('beforeunload', leave);
  }, [dirty]);

  const requestClose = () => {
    if (!dirty) {
      workspaceStorage.removeItem(draftKey);
      close();
    } else {
      setDiscardOpen(true);
    }
  };

  const handleCreateAndAddExercise = async () => {
    if (addingExercise) return;
    const trimmed = newExName.trim();
    if (!trimmed) {
      setNewExError('أدخل اسم التمرين أولًا');
      return;
    }
    setAddingExercise(true);
    setNewExError('');
    try {
      const created = await health.handleAddExercise({
        name: trimmed,
        arabicName: trimmed,
        category: newExCategory,
        durationSeconds: newExMode === 'time' ? Math.max(1, newExValue) : 45,
        reps: newExMode === 'reps' ? Math.max(1, newExValue) : undefined,
        restAfterSeconds: Math.max(0, newExRest),
        description: '',
        instructions: [],
        targetMuscles: [],
      });
      add(created);
      setNewExName('');
      setShowNewExForm(false);
      toast.success('تم إضافة التمرين للخطة والمكتبة');
    } catch (e) {
      setNewExError(e instanceof Error ? e.message : 'تعذر إضافة التمرين');
    } finally {
      setAddingExercise(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const nextFieldErrors: { name?: string; sessions?: string } = {};
    if (!plan.name.trim()) nextFieldErrors.name = 'أدخل اسم الخطة التدريبية';
    if (plan.sessions.some((s) => !s.items.length)) {
      nextFieldErrors.sessions = 'أضف تمرينًا واحدًا على الأقل لكل جلسة في الخطة';
    }
    setFieldErrors(nextFieldErrors);
    if (nextFieldErrors.name || nextFieldErrors.sessions) {
      setError(nextFieldErrors.name ?? nextFieldErrors.sessions ?? '');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await putHealth('plan', {
        ...plan,
        needsReview: false,
        name: plan.name.trim(),
        sessions: plan.sessions.map((s) => ({
          ...s,
          name: s.name.trim() || 'جلسة',
        })),
        updatedAt: new Date().toISOString(),
      });
      workspaceStorage.removeItem(draftKey);
      toast.success(initial ? 'تم تحديث الخطة ✓' : 'تم حفظ الخطة الجديدة ✓');
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر الحفظ');
    } finally {
      setSaving(false);
    }
  };

  const editingItem = current.items.find((i) => i.id === editingItemId);
  const editingExercise = editingItem
    ? health.exercises.find((e) => e.id === editingItem.exerciseId)
    : undefined;
  const editingIsReps = editingItem ? editingItem.reps !== undefined && editingItem.reps > 0 : false;

  const hasDetails = Boolean(plan.description.trim() || plan.painTracking || current.week);
  const showDetails = hasDetails || focus.activeSection === 'details';
  const showSessionsSection = plan.sessions.length > 1 || focus.activeSection === 'sessions';

  const filteredLibrary = health.exercises.filter(
    (e) =>
      (!favorites || e.isFavorite) &&
      `${e.name} ${e.arabicName}`.toLowerCase().includes(search.toLowerCase())
  );

  const launcherItems = [
    ...(!showSessionsSection
      ? [
          {
            key: 'sessions',
            label: 'إضافة جلسة أخرى',
            icon: <Layers />,
            onClick: () => {
              const s = { id: newId(), name: `جلسة ${plan.sessions.length + 1}`, items: [] };
              setPlan({ ...plan, sessions: [...plan.sessions, s] });
              setSessionId(s.id);
              focus.openSection('sessions');
            },
          },
        ]
      : []),
    ...(!showDetails
      ? [
          {
            key: 'details',
            label: 'الوصف وتقييم الألم',
            icon: <SlidersHorizontal />,
            onClick: () => focus.openSection('details'),
          },
        ]
      : []),
  ];

  return (
    <>
      <ResponsiveOverlay
        open
        onOpenChange={(open) => {
          if (!open) requestClose();
        }}
        kind="form"
        title={initial ? 'تعديل الخطة' : 'خطة جديدة'}
        icon={
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-space-soft text-space-text">
            <ClipboardList className="size-5" />
          </span>
        }
        desktopClassName="max-w-2xl"
        footer={
          <button
            type="submit"
            form="health-plan-editor-form"
            disabled={saving}
            className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed min-h-12 w-full cursor-pointer rounded-xl px-5 text-sm font-black shadow-xs"
          >
            {saving ? 'جارٍ الحفظ…' : 'حفظ الخطة'}
          </button>
        }
      >
        <form
          id="health-plan-editor-form"
          className="flex flex-col gap-4 pb-2 [&>*]:shrink-0"
          onSubmit={handleSubmit}
        >
          {error && (
            <p role="alert" className="rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-xs font-bold text-danger-text">
              {error}
            </p>
          )}

          {/* 1. Plan Name */}
          <div className="space-y-1.5">
            <label htmlFor="plan-name-input" className="block text-xs font-bold text-text-primary">
              اسم الخطة <span className="text-danger-base">*</span>
            </label>
            <input
              id="plan-name-input"
              required
              autoFocus={!initial}
              value={plan.name}
              onChange={(e) => {
                setPlan({ ...plan, name: e.target.value });
                if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="مثال: تقوية الظهر والجذع اليومية"
              className={`min-h-12 w-full rounded-2xl border bg-bg-subtle px-4 text-base font-bold text-text-primary placeholder:text-text-muted focus:outline-none ${
                fieldErrors.name
                  ? 'border-danger-border focus:border-danger-base'
                  : 'border-border-default focus:border-space-primary'
              }`}
            />
            {fieldErrors.name && (
              <p className="text-xs font-bold text-danger-text">{fieldErrors.name}</p>
            )}
          </div>

          {/* Optional Session Switcher when multiple sessions exist */}
          {showSessionsSection && (
            <div className="shrink-0 space-y-2 rounded-2xl border border-border-default bg-bg-subtle/60 p-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {plan.sessions.map((s) => {
                  const active = s.id === current.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSessionId(s.id)}
                      className={`min-h-9 cursor-pointer rounded-xl border px-3 text-xs font-bold transition-colors ${
                        active
                          ? 'border-space-border bg-space-soft text-space-text'
                          : 'border-border-default bg-bg-surface text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      {s.name || 'جلسة'} ({s.items.length})
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    const s = { id: newId(), name: `جلسة ${plan.sessions.length + 1}`, items: [] };
                    setPlan({ ...plan, sessions: [...plan.sessions, s] });
                    setSessionId(s.id);
                  }}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-dashed border-border-strong px-3 text-xs font-bold text-text-muted hover:border-space-border hover:text-space-text"
                >
                  <Plus className="size-3.5" />
                  <span>جلسة</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label="اسم الجلسة الحالية"
                  value={current.name}
                  onChange={(e) => updateSession({ name: e.target.value })}
                  placeholder="اسم الجلسة"
                  className="min-h-10 flex-1 rounded-xl border border-border-default bg-bg-surface px-3 text-xs font-bold text-text-primary focus:border-space-primary focus:outline-none"
                />
                {plan.sessions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setDeleteSessionOpen(true)}
                    aria-label="حذف الجلسة"
                    className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl border border-danger-border/60 bg-danger-soft/60 text-danger-text hover:bg-danger-soft"
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 2. Selected Exercises in Current Session */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-black text-text-primary">
                تمارين الجلسة ({current.items.length})
              </h3>
              {fieldErrors.sessions && (
                <span className="text-[11px] font-bold text-danger-text">{fieldErrors.sessions}</span>
              )}
            </div>

            {current.items.length === 0 ? (
              <div className="shrink-0 rounded-2xl border border-dashed border-border-strong bg-bg-subtle/40 p-4 text-center text-xs text-text-muted">
                اختر التمارين من المكتبة بالأسفل أو أضف تمرينًا جديدًا بالاسم.
              </div>
            ) : (
              <div className="space-y-2">
                {current.items.map((item, index) => {
                  const exercise = health.exercises.find((e) => e.id === item.exerciseId);
                  const isReps = item.reps !== undefined && item.reps > 0;
                  const valueNum = isReps ? item.reps : (item.durationSeconds ?? item.holdSeconds ?? 60);
                  const restNum = item.restSeconds ?? 15;

                  return (
                    <div
                      key={item.id}
                      className="flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-border-default bg-bg-surface p-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => setEditingItemId(item.id)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-start"
                      >
                        <div className="size-11 shrink-0 overflow-hidden rounded-xl border border-border-subtle bg-bg-subtle">
                          <ExerciseAnimation
                            exercise={exercise}
                            thumbnail
                            className="h-full w-full border-0 rounded-none"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-bold text-text-primary sm:text-sm">
                            {index + 1}. {exercise?.arabicName ?? 'تمرين مفقود؛ احذفه أو استبدله'}
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            <FormSummaryPill tone="neutral">{item.sets} مج</FormSummaryPill>
                            <FormSummaryPill tone="primary">
                              {isReps ? `${valueNum} تكرار` : `${valueNum}ث`}
                            </FormSummaryPill>
                            <FormSummaryPill tone="neutral">راحة {restNum}ث</FormSummaryPill>
                            {item.sides === 'each' && (
                              <FormSummaryPill tone="warning">يمين/يسار</FormSummaryPill>
                            )}
                          </div>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingItemId(item.id)}
                          aria-label="تعديل إعدادات التمرين"
                          className="grid size-8 cursor-pointer place-items-center rounded-lg border border-border-default bg-bg-subtle text-text-secondary hover:border-space-border hover:text-space-text"
                        >
                          <Settings2 className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === 0}
                          aria-label="تحريك لأعلى"
                          onClick={() => {
                            const items = [...current.items];
                            [items[index - 1], items[index]] = [items[index], items[index - 1]];
                            updateSession({ items });
                          }}
                          className="grid size-8 cursor-pointer place-items-center rounded-lg border border-border-default bg-bg-subtle text-text-secondary disabled:opacity-30"
                        >
                          <ArrowUp className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === current.items.length - 1}
                          aria-label="تحريك لأسفل"
                          onClick={() => {
                            const items = [...current.items];
                            [items[index + 1], items[index]] = [items[index], items[index + 1]];
                            updateSession({ items });
                          }}
                          className="grid size-8 cursor-pointer place-items-center rounded-lg border border-border-default bg-bg-subtle text-text-secondary disabled:opacity-30"
                        >
                          <ArrowDown className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="إزالة التمرين"
                          onClick={() =>
                            updateSession({ items: current.items.filter((i) => i.id !== item.id) })
                          }
                          className="grid size-8 cursor-pointer place-items-center rounded-lg border border-danger-border/50 bg-danger-soft/60 text-danger-text hover:bg-danger-soft"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Exercise Picker */}
          <section className="shrink-0 space-y-3 rounded-2xl border border-border-default bg-bg-subtle/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-black text-text-primary">
                <Dumbbell className="size-4 text-space-text" />
                <span>إضافة تمارين من مكتبتك</span>
              </h3>
              <button
                type="button"
                onClick={() => setFavorites((v) => !v)}
                className={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-[11px] font-bold transition-colors ${
                  favorites
                    ? 'border-warning-border bg-warning-soft text-warning-text'
                    : 'border-border-default bg-bg-surface text-text-muted'
                }`}
              >
                <Star className={`size-3 ${favorites ? 'fill-warning-base' : ''}`} />
                <span>المفضلة فقط</span>
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                aria-label="بحث التمارين"
                placeholder="ابحث عن تمرين بالاسم..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="min-h-10 w-full rounded-xl border border-border-default bg-bg-surface pr-9 pl-3 text-xs text-text-primary placeholder:text-text-muted focus:border-space-primary focus:outline-none"
              />
            </div>

            <div className="max-h-56 space-y-1.5 overflow-y-auto pe-1">
              {filteredLibrary.map((e) => {
                const count = current.items.filter((i) => i.exerciseId === e.id).length;
                return (
                  <div
                    key={e.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border-subtle bg-bg-surface px-2.5 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="size-9 shrink-0 overflow-hidden rounded-lg bg-bg-subtle">
                        <ExerciseAnimation
                          exercise={e}
                          thumbnail
                          className="h-full w-full border-0 rounded-none"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-text-primary">
                          {e.arabicName || e.name}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-text-muted">
                          <span>{e.reps ? `${e.reps} تكرار` : `${e.durationSeconds}ث`}</span>
                          {count > 0 && (
                            <span className="rounded-full bg-success-soft px-1.5 py-0.2 text-[10px] font-bold text-success-text">
                              مختار ({count})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => add(e)}
                      className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-space-border bg-space-soft px-2.5 text-[11px] font-bold text-space-text transition-colors hover:bg-space-primary hover:text-space-primary-fg"
                    >
                      <Plus className="size-3.5" />
                      <span>إضافة</span>
                    </button>
                  </div>
                );
              })}

              {filteredLibrary.length === 0 && (
                <p className="py-4 text-center text-xs text-text-muted">
                  لا توجد تمارين مطابقة. يمكنك إضافة تمرين جديد بالأسفل.
                </p>
              )}
            </div>

            {/* Inline Quick-Add Exercise */}
            <div className="space-y-2 border-t border-border-default pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  aria-label="اسم تمرين جديد"
                  placeholder="أو اكتب اسم تمرين جديد..."
                  value={newExName}
                  onChange={(e) => {
                    setNewExName(e.target.value);
                    if (newExError) setNewExError('');
                  }}
                  className="min-h-10 min-w-[160px] flex-1 rounded-xl border border-border-default bg-bg-surface px-3 text-xs text-text-primary placeholder:text-text-muted focus:border-space-primary focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!newExName.trim() || addingExercise}
                  onClick={() => void handleCreateAndAddExercise()}
                  className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed min-h-10 shrink-0 cursor-pointer rounded-xl px-3.5 text-xs font-bold"
                >
                  {addingExercise ? 'جارٍ…' : 'حفظ وإضافة'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewExForm((v) => !v)}
                  className="min-h-10 cursor-pointer rounded-xl px-2.5 text-xs font-bold text-text-muted hover:text-text-primary"
                >
                  {showNewExForm ? 'إخفاء' : 'إعدادات'}
                </button>
              </div>
              {newExError && <p className="text-xs font-bold text-danger-text">{newExError}</p>}

              {showNewExForm && (
                <div className="space-y-2.5 rounded-xl border border-border-default bg-bg-surface p-3">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <FormSelectPicker
                      value={newExCategory}
                      onChange={(v) => setNewExCategory(v as MuscleCategory)}
                      options={CATEGORY_OPTIONS}
                      ariaLabel="فئة التمرين"
                      title="اختر الفئة"
                    />
                    <FormSegmentedControl
                      value={newExMode}
                      onChange={setNewExMode}
                      columns={2}
                      options={[
                        { value: 'time', label: 'ثواني' },
                        { value: 'reps', label: 'تكرارات' },
                      ]}
                    />
                  </div>
                  <StepperRow
                    label={newExMode === 'reps' ? 'التكرارات' : 'المدة'}
                    value={newExValue}
                    min={1}
                    max={3600}
                    step={newExMode === 'reps' ? 1 : 5}
                    unit={newExMode === 'reps' ? 'عدة' : 'ث'}
                    onChange={setNewExValue}
                  />
                  <StepperRow
                    label="الراحة بعده"
                    value={newExRest}
                    min={0}
                    max={600}
                    step={5}
                    unit="ث"
                    onChange={setNewExRest}
                  />
                </div>
              )}
            </div>
          </section>

          {/* 4. Optional Details Sub-Sheet */}
          {showDetails && (
            <FormFocusSection
              title="الوصف وتقييم الألم"
              icon={<SlidersHorizontal />}
              open={focus.isOpen('details')}
              onOpen={() => focus.openSection('details')}
              onDone={() => focus.closeSection()}
              onClear={() => {
                setPlan({ ...plan, description: '', painTracking: false });
                updateSession({ week: undefined });
              }}
              isEmptyOptional={!hasDetails}
              summary={
                <div className="flex flex-wrap gap-1">
                  {plan.description.trim() && (
                    <FormSummaryPill tone="neutral">{plan.description.trim()}</FormSummaryPill>
                  )}
                  {plan.painTracking && (
                    <FormSummaryPill tone="warning">تقييم الألم مفعّل</FormSummaryPill>
                  )}
                  {current.week && (
                    <FormSummaryPill tone="primary">أسبوع {current.week}</FormSummaryPill>
                  )}
                </div>
              }
            >
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="plan-desc" className="block text-xs font-bold text-text-primary">
                    وصف أو غرض الخطة (اختياري)
                  </label>
                  <textarea
                    id="plan-desc"
                    rows={3}
                    value={plan.description}
                    onChange={(e) => setPlan({ ...plan, description: e.target.value })}
                    placeholder="مثال: روتين صباحي خفيف لتخفيف تيبّس الظهر..."
                    className="w-full rounded-xl border border-border-default bg-bg-subtle px-3 py-2.5 text-sm text-text-primary focus:border-space-primary focus:outline-none"
                  />
                </div>

                <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border-default bg-bg-subtle px-3.5 py-2.5">
                  <div>
                    <div className="text-xs font-bold text-text-primary">إظهار تقييم الألم بعد الجلسة</div>
                    <div className="text-[11px] text-text-muted">مقياس اختياري (0–10) لتتبع راحتك</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={plan.painTracking}
                    onChange={(e) => setPlan({ ...plan, painTracking: e.target.checked })}
                    className="size-5 accent-[var(--space-primary)]"
                  />
                </label>

                <StepperRow
                  label="أسبوع هذه الجلسة (متقدم)"
                  value={current.week ?? 1}
                  min={1}
                  max={520}
                  onChange={(n) => updateSession({ week: n })}
                />
              </div>
            </FormFocusSection>
          )}

          <FormSectionLauncher items={launcherItems} />
        </form>
      </ResponsiveOverlay>

      {/* Focused Sub-Sheet for Editing an Exercise Item inside the Session */}
      <ResponsiveOverlay
        open={!!editingItem}
        onOpenChange={(open) => {
          if (!open) setEditingItemId(null);
        }}
        kind="form"
        title={editingExercise?.arabicName ?? 'إعدادات التمرين'}
        description="هذه الإعدادات تخص هذه الجلسة فقط ولا تغيّر المكتبة."
        desktopClassName="max-w-md"
        footer={
          <button
            type="button"
            onClick={() => setEditingItemId(null)}
            className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed min-h-11 w-full cursor-pointer rounded-xl text-sm font-black"
          >
            تم
          </button>
        }
      >
        {editingItem && (
          <div className="flex flex-col gap-3 pb-2 [&>*]:shrink-0">
            <StepperRow
              label="المجموعات"
              value={editingItem.sets}
              min={1}
              max={100}
              onChange={(n) => changeItem(editingItem.id, { sets: n })}
            />

            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-text-primary">طريقة التنفيذ</span>
              <FormSegmentedControl
                value={editingIsReps ? 'reps' : 'time'}
                columns={2}
                onChange={(v) =>
                  changeItem(
                    editingItem.id,
                    v === 'reps'
                      ? { reps: editingItem.reps ?? 10, durationSeconds: undefined, holdSeconds: undefined }
                      : { reps: undefined, durationSeconds: editingItem.durationSeconds ?? 45, holdSeconds: undefined }
                  )
                }
                options={[
                  { value: 'time', label: 'مدة (ثواني)' },
                  { value: 'reps', label: 'تكرارات' },
                ]}
              />
            </div>

            <StepperRow
              label={editingIsReps ? 'التكرارات' : 'المدة'}
              value={editingIsReps ? (editingItem.reps ?? 10) : (editingItem.durationSeconds ?? editingItem.holdSeconds ?? 45)}
              min={1}
              max={3600}
              step={editingIsReps ? 1 : 5}
              unit={editingIsReps ? 'عدة' : 'ث'}
              onChange={(n) =>
                changeItem(
                  editingItem.id,
                  editingIsReps
                    ? { reps: n, durationSeconds: undefined, holdSeconds: undefined }
                    : { durationSeconds: n, reps: undefined, holdSeconds: undefined }
                )
              }
            />

            <StepperRow
              label="الراحة"
              value={editingItem.restSeconds ?? 15}
              min={0}
              max={600}
              step={5}
              unit="ث"
              onChange={(n) => changeItem(editingItem.id, { restSeconds: n })}
            />

            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-text-primary">الجانبان</span>
              <FormSegmentedControl
                value={editingItem.sides === 'each' ? 'each' : 'both'}
                columns={2}
                onChange={(v) => changeItem(editingItem.id, { sides: v === 'each' ? 'each' : undefined })}
                options={[
                  { value: 'both', label: 'حركة واحدة' },
                  { value: 'each', label: 'يمين ثم يسار' },
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="item-notes" className="block text-xs font-bold text-text-primary">
                ملاحظات خاصة بهذه الجلسة (اختياري)
              </label>
              <input
                id="item-notes"
                type="text"
                value={editingItem.notes ?? ''}
                onChange={(e) => changeItem(editingItem.id, { notes: e.target.value })}
                placeholder="مثال: تنفس بهدوء عند الثبات"
                className="min-h-11 w-full rounded-xl border border-border-default bg-bg-subtle px-3 text-sm text-text-primary focus:border-space-primary focus:outline-none"
              />
            </div>
          </div>
        )}
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discardOpen}
        onCancel={() => setDiscardOpen(false)}
        tone="warning"
        title="تجاهل التعديلات غير المحفوظة؟"
        description="ستُفقد التغييرات الأخيرة في مسودة هذه الخطة."
        confirmLabel="تجاهل وإغلاق"
        cancelLabel="متابعة التعديل"
        onConfirm={() => {
          workspaceStorage.removeItem(draftKey);
          close();
        }}
      />

      <ConfirmOverlay
        open={deleteSessionOpen}
        onCancel={() => setDeleteSessionOpen(false)}
        tone="danger"
        title="حذف هذه الجلسة؟"
        description="سيتم إزالة الجلسة وتمارينها من مسودة الخطة."
        confirmLabel="حذف الجلسة"
        cancelLabel="إلغاء"
        onConfirm={() => {
          const remaining = plan.sessions.filter((s) => s.id !== current.id);
          setPlan({ ...plan, sessions: remaining });
          setSessionId(remaining[0].id);
        }}
      />
    </>
  );
}
