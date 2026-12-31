import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowUp,
  Check,
  ChevronDown,
  Edit3,
  ExternalLink,
  Heart,
  Link2,
  Plus,
  Scale,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlink,
  Utensils,
} from 'lucide-react';
import { toast } from 'sonner';
import type { NutritionMeal, NutritionPlan, NutritionRecipe, WeightMeasurement } from '../../../types/health';
import { workspaceStorage } from '../../../db/workspaceScope';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { DatePicker } from '../../../components/ui/date-picker';
import {
  FormFocusSection,
  FormSectionLauncher,
  FormSegmentedControl,
  FormSummaryPill,
  useFormFocusSection,
} from '../../../components/ui/form-primitives';
import { triggerHaptic } from '../../../utils/haptics';
import { useHealthRecords } from '../hooks/useHealthRecords';
import { useNutritionRecipes } from './NutritionContext';
import {
  activateNutrition,
  emptyNutrition,
  logNutrition,
  saveNutrition,
  saveWeight,
} from '../data/nutritionRepository';
import { localToday, newId } from '../data/trainingRepository';
import { getLocalDateString, parseLocalDate } from '../../../utils/dateUtils';

const DRAFT = 'health_nutrition_draft';

function readDraft(): NutritionPlan | null {
  try {
    const value = JSON.parse(workspaceStorage.getItem(DRAFT) ?? 'null');
    return value?.id && value?.meals && typeof value.name === 'string' ? value : null;
  } catch {
    return null;
  }
}

function WeightSparkline({ entries }: { entries: WeightMeasurement[] }) {
  if (entries.length < 2) return null;
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date)).slice(-12);
  const values = sorted.map((e) => e.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(max - min, 1);
  const w = 320;
  const h = 76;
  const pad = 10;
  const pts = sorted.map((entry, idx) => {
    const x = pad + (idx / Math.max(sorted.length - 1, 1)) * (w - pad * 2);
    const y = h - pad - ((entry.value - min) / range) * (h - pad * 2);
    return { x, y, entry };
  });
  const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="rounded-2xl border border-border-subtle bg-bg-subtle/60 p-3">
      <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-text-muted">
        <span>تطور القياسات الأخيرة</span>
        <span>
          {min} — {max} {sorted[sorted.length - 1].unit === 'kg' ? 'كجم' : 'رطل'}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-18 w-full overflow-visible" aria-hidden="true">
        <path
          d={path}
          fill="none"
          className="stroke-space-primary"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {pts.map((p) => (
          <circle key={p.entry.id} cx={p.x} cy={p.y} r="3.5" className="fill-space-primary" />
        ))}
      </svg>
    </div>
  );
}

function RecipePicker({
  select,
  close,
}: {
  select: (recipe: NutritionRecipe) => void;
  close: () => void;
}) {
  const adapter = useNutritionRecipes();
  const [recipes, setRecipes] = useState<NutritionRecipe[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [light, setLight] = useState(false);

  useEffect(() => {
    let current = true;
    void adapter
      .list()
      .then((rows) => {
        if (current) setRecipes(rows);
      })
      .catch(() => {
        if (current) {
          setError('تعذر تحميل مكتبة المنزل. تقدر تكتب الوجبة مباشرة وتحاول الربط لاحقًا.');
        }
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [adapter]);

  const filtered = recipes.filter(
    (r) =>
      (!favorite || r.isFavorite) &&
      (!light || r.isLight) &&
      r.title.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <ResponsiveOverlay
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      kind="details"
      title="اختيار وصفة من المنزل"
      description="«خفيفة» وسم شخصي للمساعدة في الاختيار."
      desktopClassName="max-w-md"
    >
      <div className="space-y-3.5 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            aria-label="بحث الوصفات"
            placeholder="بحث باسم الوصفة..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-border-default bg-bg-subtle pr-10 pl-3 text-sm text-text-primary placeholder:text-text-muted focus:border-space-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setFavorite((v) => !v)}
            className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-bold ${
              favorite
                ? 'border-warning-border bg-warning-soft text-warning-text'
                : 'border-border-default bg-bg-subtle text-text-secondary'
            }`}
          >
            <Heart className={`size-3.5 ${favorite ? 'fill-warning-base' : ''}`} />
            <span>المفضلة</span>
          </button>
          <button
            type="button"
            onClick={() => setLight((v) => !v)}
            className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-bold ${
              light
                ? 'border-success-border bg-success-soft text-success-text'
                : 'border-border-default bg-bg-subtle text-text-secondary'
            }`}
          >
            <Sparkles className="size-3.5" />
            <span>الخفيفة</span>
          </button>
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-xs font-bold text-danger-text">
            {error}
          </p>
        )}

        {loading ? (
          <p role="status" className="py-6 text-center text-xs text-text-muted">
            جارٍ التحميل…
          </p>
        ) : (
          <div className="max-h-80 space-y-2 overflow-y-auto pe-1">
            {filtered.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => select(r)}
                className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-border-default bg-bg-subtle px-3.5 py-2 text-start text-xs font-bold text-text-primary transition-colors hover:border-space-border hover:bg-space-soft/50"
              >
                <span className="truncate">{r.title}</span>
                {r.isLight && (
                  <span className="shrink-0 rounded-full bg-success-soft px-2 py-0.5 text-[10px] font-bold text-success-text">
                    خفيفة
                  </span>
                )}
              </button>
            ))}
            {!recipes.length && !error && (
              <p className="py-6 text-center text-xs text-text-muted">
                لا توجد وصفات محفوظة. اكتب وجبتك أو أضف وصفة في المنزل.
              </p>
            )}
          </div>
        )}
      </div>
    </ResponsiveOverlay>
  );
}

function NutritionEditor({
  initial,
  close,
  activateOnSave,
}: {
  initial: NutritionPlan;
  close: () => void;
  activateOnSave: boolean;
}) {
  const adapter = useNutritionRecipes();
  const [plan, setPlan] = useState(() => structuredClone(initial));
  const [picker, setPicker] = useState<string>();
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; content?: string }>({});
  const [saving, setSaving] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  const focus = useFormFocusSection<'more'>(null);

  const dirty = JSON.stringify(plan) !== JSON.stringify(initial);

  useEffect(() => {
    workspaceStorage.setItem(DRAFT, JSON.stringify(plan));
  }, [plan]);

  useEffect(() => {
    const unload = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', unload);
    return () => window.removeEventListener('beforeunload', unload);
  }, [dirty]);

  const updateMeal = (id: string, change: Partial<NutritionMeal>) => {
    setFieldErrors((prev) => ({ ...prev, content: undefined }));
    setPlan({ ...plan, meals: plan.meals.map((m) => (m.id === id ? { ...m, ...change } : m)) });
  };

  const requestClose = () => {
    if (!dirty) {
      workspaceStorage.removeItem(DRAFT);
      close();
    } else {
      setDiscardOpen(true);
    }
  };

  const addMeal = () => {
    setFieldErrors((prev) => ({ ...prev, content: undefined }));
    setPlan({
      ...plan,
      meals: [
        ...plan.meals,
        {
          id: newId(),
          name: ['الفطار', 'الغداء', 'العشاء', 'سناك'][plan.meals.length] ?? 'وجبة',
          text: '',
          portion: '',
          alternatives: '',
          notes: '',
        },
      ],
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const nextErrors: { name?: string; content?: string } = {};
    if (!plan.name.trim()) nextErrors.name = 'أدخل اسم النظام الغذائي';
    if (plan.mode === 'text' && !plan.text.trim()) {
      nextErrors.content = 'اكتب محتوى النظام الغذائي قبل الحفظ';
    } else if (plan.mode === 'meals') {
      if (!plan.meals.length) {
        nextErrors.content = 'أضف وجبة واحدة على الأقل';
      } else if (plan.meals.some((m) => !m.text.trim() && !m.recipeId)) {
        nextErrors.content = 'أضف وصف الوجبة أو اربطها بوصفة لكل وجبة';
      }
    }
    setFieldErrors(nextErrors);
    if (nextErrors.name || nextErrors.content) {
      setError(nextErrors.name ?? nextErrors.content ?? '');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await saveNutrition(plan);
      if (activateOnSave) await activateNutrition(plan.id);
      workspaceStorage.removeItem(DRAFT);
      toast.success(activateOnSave ? 'تم حفظ وتفعيل النظام ✓' : 'تم حفظ النظام ✓');
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الحفظ');
    } finally {
      setSaving(false);
    }
  };

  const hasMore = Boolean(
    plan.description.trim() ||
      plan.notes.trim() ||
      plan.startDate ||
      plan.endDate ||
      plan.tracking ||
      plan.weightTracking
  );
  const showMore = hasMore || focus.activeSection === 'more';

  return (
    <>
      <ResponsiveOverlay
        open
        onOpenChange={(open) => {
          if (!open) requestClose();
        }}
        kind="form"
        title="نظامي الغذائي"
        icon={
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-success-soft text-success-text">
            <Utensils className="size-5" />
          </span>
        }
        desktopClassName="max-w-2xl"
        footer={
          <button
            type="submit"
            form="health-nutrition-form"
            disabled={saving}
            className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed min-h-12 w-full cursor-pointer rounded-xl text-sm font-black shadow-xs"
          >
            {saving ? 'جارٍ الحفظ…' : activateOnSave ? 'حفظ وتفعيل النظام' : 'حفظ النظام'}
          </button>
        }
      >
        <form
          id="health-nutrition-form"
          className="flex flex-col gap-4 pb-2 [&>*]:shrink-0"
          onSubmit={handleSubmit}
        >
          {error && (
            <p role="alert" className="rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-xs font-bold text-danger-text">
              {error}
            </p>
          )}

          <div className="space-y-1.5">
            <label htmlFor="nut-name" className="block text-xs font-bold text-text-primary">
              اسم النظام <span className="text-danger-base">*</span>
            </label>
            <input
              id="nut-name"
              required
              autoFocus
              value={plan.name}
              onChange={(e) => {
                setPlan({ ...plan, name: e.target.value });
                if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="مثال: نظام يومي متوازن"
              className={`min-h-12 w-full rounded-2xl border bg-bg-subtle px-4 text-base font-bold text-text-primary placeholder:text-text-muted focus:outline-none ${
                fieldErrors.name ? 'border-danger-border' : 'border-border-default focus:border-space-primary'
              }`}
            />
            {fieldErrors.name && <p className="text-xs font-bold text-danger-text">{fieldErrors.name}</p>}
          </div>

          <FormSegmentedControl
            value={plan.mode}
            columns={2}
            onChange={(mode) => {
              setFieldErrors((prev) => ({ ...prev, content: undefined }));
              setPlan({ ...plan, mode });
            }}
            options={[
              { value: 'text', label: 'نظام مكتوب' },
              { value: 'meals', label: 'وجباتي اليومية' },
            ]}
          />

          {plan.mode === 'text' ? (
            <div className="space-y-1.5">
              <label htmlFor="nut-text" className="block text-xs font-bold text-text-primary">
                محتوى نظامي
              </label>
              <textarea
                id="nut-text"
                required
                rows={8}
                value={plan.text}
                onChange={(e) => {
                  setPlan({ ...plan, text: e.target.value });
                  if (fieldErrors.content) setFieldErrors((prev) => ({ ...prev, content: undefined }));
                }}
                placeholder="اكتب أو الصق نظامك الغذائي هنا..."
                className={`w-full rounded-2xl border bg-bg-subtle p-3.5 text-sm leading-relaxed text-text-primary placeholder:text-text-muted focus:outline-none ${
                  fieldErrors.content ? 'border-danger-border' : 'border-border-default focus:border-space-primary'
                }`}
              />
              {fieldErrors.content && (
                <p className="text-xs font-bold text-danger-text">{fieldErrors.content}</p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {fieldErrors.content && (
                <p className="text-xs font-bold text-danger-text">{fieldErrors.content}</p>
              )}

              {plan.meals.map((m, index) => (
                <section
                  key={m.id}
                  className="shrink-0 space-y-2.5 rounded-2xl border border-border-default bg-bg-subtle/60 p-3.5"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      aria-label="اسم الوجبة"
                      value={m.name}
                      placeholder="اسم الوجبة (مثل الفطار)"
                      onChange={(e) => updateMeal(m.id, { name: e.target.value })}
                      className="min-h-10 flex-1 rounded-xl border border-border-default bg-bg-surface px-3 text-sm font-bold text-text-primary focus:border-space-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label="تحريك الوجبة لأعلى"
                      disabled={!index}
                      onClick={() => {
                        const meals = [...plan.meals];
                        [meals[index - 1], meals[index]] = [meals[index], meals[index - 1]];
                        setPlan({ ...plan, meals });
                      }}
                      className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl border border-border-default bg-bg-surface text-text-secondary disabled:opacity-30"
                    >
                      <ArrowUp className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="حذف الوجبة"
                      onClick={() => setPlan({ ...plan, meals: plan.meals.filter((x) => x.id !== m.id) })}
                      className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl border border-danger-border/60 bg-danger-soft/60 text-danger-text"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>

                  <textarea
                    rows={2}
                    value={m.text}
                    onChange={(e) => updateMeal(m.id, { text: e.target.value })}
                    placeholder="وصف ومكونات الوجبة..."
                    className="w-full rounded-xl border border-border-default bg-bg-surface px-3 py-2 text-sm text-text-primary focus:border-space-primary focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    {m.recipeId && (
                      <>
                        <FormSummaryPill tone="primary">{m.recipeTitle || 'وصفة مرتبطة'}</FormSummaryPill>
                        {adapter.enabled && (
                          <button
                            type="button"
                            onClick={() => adapter.open(m.recipeId!)}
                            className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-border-default bg-bg-surface px-2.5 text-[11px] font-bold text-text-primary"
                          >
                            <ExternalLink className="size-3" />
                            <span>عرض الوصفة</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => updateMeal(m.id, { recipeId: undefined, recipeTitle: undefined })}
                          className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-border-default bg-bg-surface px-2.5 text-[11px] font-bold text-text-muted hover:text-danger-text"
                        >
                          <Unlink className="size-3" />
                          <span>فصل</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={!adapter.enabled}
                      onClick={() => setPicker(m.id)}
                      className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-space-border bg-space-soft px-2.5 text-[11px] font-bold text-space-text disabled:opacity-50"
                    >
                      <Link2 className="size-3" />
                      <span>{m.recipeId ? 'استبدال الوصفة' : 'ربط وصفة من المنزل'}</span>
                    </button>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={m.portion}
                      onChange={(e) => updateMeal(m.id, { portion: e.target.value })}
                      placeholder="كميتي الشخصية (اختياري)"
                      className="min-h-10 rounded-xl border border-border-default bg-bg-surface px-3 text-xs text-text-primary focus:border-space-primary focus:outline-none"
                    />
                    <input
                      type="text"
                      value={m.alternatives}
                      onChange={(e) => updateMeal(m.id, { alternatives: e.target.value })}
                      placeholder="البدائل (اختياري)"
                      className="min-h-10 rounded-xl border border-border-default bg-bg-surface px-3 text-xs text-text-primary focus:border-space-primary focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={m.notes}
                    onChange={(e) => updateMeal(m.id, { notes: e.target.value })}
                    placeholder="ملاحظة خاصة بالوجبة (اختياري)"
                    className="min-h-10 w-full rounded-xl border border-border-default bg-bg-surface px-3 text-xs text-text-primary focus:border-space-primary focus:outline-none"
                  />
                </section>
              ))}

              <button
                type="button"
                onClick={addMeal}
                className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-strong bg-transparent text-xs font-bold text-text-secondary hover:border-space-border hover:text-space-text"
              >
                <Plus className="size-4" />
                <span>إضافة وجبة</span>
              </button>

              {!adapter.enabled ? (
                <p className="text-[11px] text-text-muted">
                  فعّل مساحة المنزل لربط وصفاتها. تقدر تحفظ وجبات نصية عادي.
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => adapter.create()}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-border-default bg-bg-subtle px-3 text-xs font-bold text-text-secondary hover:text-text-primary"
                >
                  <Plus className="size-3.5" />
                  <span>إضافة وصفة جديدة في المنزل والعودة للمسودة</span>
                </button>
              )}
            </div>
          )}

          {showMore && (
            <FormFocusSection
              title="المدة والملاحظات والمتابعة"
              icon={<SlidersHorizontal />}
              open={focus.isOpen('more')}
              onOpen={() => focus.openSection('more')}
              onDone={() => focus.closeSection()}
              isEmptyOptional={!hasMore}
              summary={
                <div className="flex flex-wrap gap-1">
                  {plan.tracking && <FormSummaryPill tone="success">متابعة يومية</FormSummaryPill>}
                  {plan.weightTracking && <FormSummaryPill tone="primary">قياسات الوزن</FormSummaryPill>}
                  {(plan.startDate || plan.endDate) && (
                    <FormSummaryPill tone="neutral">
                      {plan.startDate ?? '…'} — {plan.endDate ?? 'مستمر'}
                    </FormSummaryPill>
                  )}
                  {plan.notes.trim() && <FormSummaryPill tone="neutral">قواعد مضافة</FormSummaryPill>}
                </div>
              }
            >
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="nut-desc" className="block text-xs font-bold text-text-primary">
                    وصف أو غرض (اختياري)
                  </label>
                  <input
                    id="nut-desc"
                    type="text"
                    value={plan.description}
                    onChange={(e) => setPlan({ ...plan, description: e.target.value })}
                    className="min-h-11 w-full rounded-xl border border-border-default bg-bg-subtle px-3 text-sm text-text-primary focus:border-space-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="nut-notes" className="block text-xs font-bold text-text-primary">
                    قواعد النظام وملاحظاتي
                  </label>
                  <textarea
                    id="nut-notes"
                    rows={3}
                    value={plan.notes}
                    onChange={(e) => setPlan({ ...plan, notes: e.target.value })}
                    className="w-full rounded-xl border border-border-default bg-bg-subtle px-3 py-2 text-sm text-text-primary focus:border-space-primary focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <span className="block text-xs font-bold text-text-primary">من</span>
                    <DatePicker
                      value={plan.startDate ?? null}
                      onChange={(v) => setPlan({ ...plan, startDate: v ?? undefined })}
                      presetContext="schedule"
                      ariaLabel="بداية النظام"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="block text-xs font-bold text-text-primary">حتى</span>
                    <DatePicker
                      value={plan.endDate ?? null}
                      onChange={(v) => setPlan({ ...plan, endDate: v ?? undefined })}
                      presetContext="schedule"
                      ariaLabel="نهاية النظام"
                    />
                  </div>
                </div>
                <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-xl border border-border-default bg-bg-subtle px-3.5">
                  <span className="text-xs font-bold text-text-primary">متابعة الالتزام يوميًا</span>
                  <input
                    type="checkbox"
                    checked={plan.tracking}
                    onChange={(e) => setPlan({ ...plan, tracking: e.target.checked })}
                    className="size-5 accent-[var(--space-primary)]"
                  />
                </label>
                <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-xl border border-border-default bg-bg-subtle px-3.5">
                  <span className="text-xs font-bold text-text-primary">قياسات الوزن</span>
                  <input
                    type="checkbox"
                    checked={plan.weightTracking}
                    onChange={(e) => setPlan({ ...plan, weightTracking: e.target.checked })}
                    className="size-5 accent-[var(--space-primary)]"
                  />
                </label>
              </div>
            </FormFocusSection>
          )}

          {!showMore && (
            <FormSectionLauncher
              items={[
                {
                  key: 'more',
                  label: 'المدة والملاحظات والمتابعة',
                  icon: <SlidersHorizontal />,
                  onClick: () => focus.openSection('more'),
                },
              ]}
            />
          )}
        </form>
      </ResponsiveOverlay>

      {picker && (
        <RecipePicker
          close={() => setPicker(undefined)}
          select={(r) => {
            updateMeal(picker, { recipeId: r.id, recipeTitle: r.title });
            setPicker(undefined);
          }}
        />
      )}

      <ConfirmOverlay
        open={discardOpen}
        onCancel={() => setDiscardOpen(false)}
        tone="warning"
        title="تجاهل التعديلات غير المحفوظة؟"
        description="ستُفقد التغييرات الأخيرة في مسودة النظام الغذائي."
        confirmLabel="تجاهل وإغلاق"
        cancelLabel="متابعة التعديل"
        onConfirm={() => {
          workspaceStorage.removeItem(DRAFT);
          close();
        }}
      />
    </>
  );
}

export function NutritionPage() {
  const { rows, date, loading, error } = useHealthRecords();
  const adapter = useNutritionRecipes();
  const [searchParams, setSearchParams] = useSearchParams();
  const [editor, setEditor] = useState<NutritionPlan | null>(readDraft);
  const [recipeIndex, setRecipeIndex] = useState<NutritionRecipe[]>([]);
  const [recipeError, setRecipeError] = useState('');
  const [recipeLoaded, setRecipeLoaded] = useState(false);
  const [actionError, setActionError] = useState('');
  const [note, setNote] = useState('');
  const [weight, setWeight] = useState<string>('');
  const [unit, setUnit] = useState<'kg' | 'lb'>('kg');
  const [weightDate, setWeightDate] = useState<string>(localToday());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setEditor(emptyNutrition());
      setSearchParams(
        (curr) => {
          const next = new URLSearchParams(curr);
          next.delete('new');
          return next;
        },
        { replace: true }
      );
    }
  }, [searchParams, setSearchParams]);

  const plans = rows('nutrition');
  const prefs = rows('preferences')[0];
  const plan = plans.find((p) => p.id === prefs?.activeNutritionId);
  const logs = rows('nutritionLog').filter(
    (l) => l.planId === plan?.id && l.trackingId === plan?.trackingId
  );
  const todayLog = logs.find((l) => l.date === date);
  const weightEntries = rows('weight')
    .filter((w) => w.planId === plan?.id)
    .sort((a, b) => b.date.localeCompare(a.date));

  useEffect(() => {
    setNote(todayLog?.note ?? '');
  }, [todayLog?.id, todayLog?.note]);

  useEffect(() => {
    if (!adapter.enabled) return;
    let alive = true;
    void adapter
      .list()
      .then((r) => {
        if (alive) {
          setRecipeIndex(r);
          setRecipeLoaded(true);
        }
      })
      .catch(() => {
        if (alive) setRecipeError('تعذر تحميل الوصفات؛ محتوى نظامك ما زال متاحًا.');
      });
    return () => {
      alive = false;
    };
  }, [adapter, editor]);

  const perform = async (action: () => Promise<unknown>, successMsg?: string) => {
    if (busy) return;
    setBusy(true);
    setActionError('');
    try {
      await action();
      triggerHaptic(12);
      if (successMsg) toast.success(successMsg);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'تعذر الحفظ');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-text-muted sm:text-sm">
          وجباتك أو نظامك المكتوب في مكان واحد، مع متابعة اختيارية هادئة.
        </p>
        <button
          type="button"
          onClick={() => setEditor(emptyNutrition())}
          className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold ${
            plan
              ? 'border border-border-default bg-bg-surface text-text-primary hover:border-space-border'
              : 'bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed font-black'
          }`}
        >
          <Plus className="size-4" />
          <span>نظام آخر</span>
        </button>
      </div>

      {(error || actionError) && (
        <p role="alert" className="rounded-2xl border border-danger-border bg-danger-soft px-4 py-3 text-xs font-bold text-danger-text">
          {error || actionError}
        </p>
      )}
      {recipeError && (
        <p role="alert" className="rounded-2xl border border-warning-border bg-warning-soft px-4 py-3 text-xs font-bold text-warning-text">
          {recipeError}
        </p>
      )}

      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-bg-subtle" role="status" />
      ) : !plan ? (
        <section className="space-y-4 rounded-2xl border border-border-default bg-bg-surface p-6 text-center shadow-[var(--shadow-card)]">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-success-soft text-success-text">
            <Utensils className="size-6" />
          </span>
          <div className="space-y-1">
            <h2 className="text-lg font-black text-text-primary">نظامك في مكان واحد</h2>
            <p className="text-xs text-text-muted sm:text-sm">
              احفظ نظامك الغذائي المكتوب أو قسّمه إلى وجبات يومية للرجوع إليه بسهولة.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditor(emptyNutrition())}
            className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-6 text-sm font-black"
          >
            <Plus className="size-4" />
            <span>إضافة نظامي الغذائي</span>
          </button>
        </section>
      ) : (
        <>
          {/* Active Plan Card */}
          <section className="space-y-4 rounded-2xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-black text-text-primary">{plan.name}</h2>
                  <span className="rounded-full border border-success-border bg-success-soft px-2.5 py-0.5 text-[10.5px] font-bold text-success-text">
                    النظام النشط
                  </span>
                </div>
                {plan.description && <p className="text-xs text-text-secondary">{plan.description}</p>}
                <p className="text-[11px] text-text-muted">
                  المدة: {plan.startDate ?? 'مستمر'}
                  {plan.endDate && ` — ${plan.endDate}`} · نظام يومي متكرر
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditor(plan)}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-border-default bg-bg-subtle px-3 text-xs font-bold text-text-primary hover:border-space-border"
              >
                <Edit3 className="size-3.5" />
                <span>تعديل</span>
              </button>
            </div>

            {plan.mode === 'text' ? (
              <div className="rounded-2xl bg-bg-subtle/70 p-4">
                <p className="whitespace-pre-wrap text-sm leading-8 text-text-primary">{plan.text}</p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {plan.meals.map((m) => {
                  const recipe = recipeIndex.find((r) => r.id === m.recipeId);
                  const missing = m.recipeId && adapter.enabled && recipeLoaded && !recipe && !recipeError;
                  return (
                    <section
                      key={m.id}
                      className="space-y-2 rounded-2xl border border-border-default bg-bg-subtle/50 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-black text-text-primary">{m.name || 'وجبة'}</h3>
                        <button
                          type="button"
                          onClick={() => setEditor(plan)}
                          className="cursor-pointer text-[11px] font-bold text-text-muted hover:text-space-text"
                        >
                          تعديل
                        </button>
                      </div>
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-text-secondary sm:text-sm">
                        {m.text || recipe?.title || m.recipeTitle}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {m.portion && <FormSummaryPill tone="primary">كميتي: {m.portion}</FormSummaryPill>}
                        {m.alternatives && <FormSummaryPill tone="neutral">بديل: {m.alternatives}</FormSummaryPill>}
                      </div>
                      {m.notes && <p className="text-[11px] text-text-muted">{m.notes}</p>}
                      {missing ? (
                        <div className="rounded-xl border border-warning-border bg-warning-soft p-2.5 text-[11px] text-warning-text">
                          <strong>الوصفة المرتبطة لم تعد متاحة.</strong> وصف الوجبة وكميتك محفوظان؛ استخدم تعديل لاستبدال الربط أو إزالته.
                        </div>
                      ) : (
                        m.recipeId && (
                          <button
                            type="button"
                            disabled={!adapter.enabled}
                            onClick={() => adapter.open(m.recipeId!)}
                            className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-border-default bg-bg-surface px-2.5 text-[11px] font-bold text-space-text disabled:opacity-50"
                          >
                            <ExternalLink className="size-3" />
                            <span>عرض الوصفة</span>
                          </button>
                        )
                      )}
                      {m.recipeId && !adapter.enabled && (
                        <p className="text-[11px] text-text-muted">فعّل مساحة المنزل لعرض الوصفة.</p>
                      )}
                    </section>
                  );
                })}
              </div>
            )}

            {plan.notes && (
              <details className="group rounded-xl border border-border-subtle bg-bg-subtle/40 p-3">
                <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-bold text-text-secondary">
                  <span>قواعد النظام وملاحظاتي</span>
                  <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-2 whitespace-pre-wrap text-xs leading-7 text-text-primary">{plan.notes}</p>
              </details>
            )}
          </section>

          {/* Optional Today Check-in */}
          {plan.tracking && (
            <section className="space-y-3.5 rounded-2xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
              <div>
                <h3 className="text-sm font-black text-text-primary">متابعة اليوم</h3>
                <p className="mt-0.5 text-xs text-text-muted">
                  {todayLog ? 'يمكنك تعديل تسجيل اليوم.' : 'اليوم غير مسجل؛ لا يُحسب عدم التزام.'}
                </p>
              </div>

              <textarea
                rows={2}
                aria-label="ملاحظة تسجيل اليوم"
                placeholder="ملاحظة اختيارية عن يومك الغذائي..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-xl border border-border-default bg-bg-subtle px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-space-primary focus:outline-none"
              />

              <div className="grid grid-cols-3 gap-2">
                {(['yes', 'partial', 'no'] as const).map((s, i) => {
                  const active = todayLog?.status === s;
                  const label = ['التزمت', 'جزئيًا', 'لم ألتزم'][i];
                  return (
                    <button
                      key={s}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void perform(() => logNutrition(plan, s, note, date), `تم التسجيل: ${label}`)
                      }
                      className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition-all ${
                        active
                          ? s === 'yes'
                            ? 'border-success-border bg-success-soft text-success-text'
                            : s === 'partial'
                              ? 'border-warning-border bg-warning-soft text-warning-text'
                              : 'border-danger-border bg-danger-soft text-danger-text'
                          : 'border-border-default bg-bg-subtle text-text-secondary hover:border-border-strong'
                      }`}
                    >
                      {active && <Check className="size-3.5" strokeWidth={2.5} />}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-7 gap-1.5 pt-1 text-center">
                {Array.from({ length: 7 }, (_, i) => {
                  const d = parseLocalDate(date);
                  d.setDate(d.getDate() - (6 - i));
                  const key = getLocalDateString(d);
                  const log = logs.find((l) => l.date === key);
                  const label = ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'][d.getDay()];
                  return (
                    <div
                      key={key}
                      className={`rounded-xl border px-1 py-1.5 text-[10px] font-bold ${
                        log?.status === 'yes'
                          ? 'border-success-border bg-success-soft text-success-text'
                          : log?.status === 'partial'
                            ? 'border-warning-border bg-warning-soft text-warning-text'
                            : log?.status === 'no'
                              ? 'border-danger-border bg-danger-soft text-danger-text'
                              : 'border-border-subtle bg-bg-subtle/50 text-text-muted'
                      }`}
                    >
                      <span className="block opacity-80">{label}</span>
                      <span>
                        {log?.status === 'yes' ? '✓' : log?.status === 'partial' ? '◐' : log?.status === 'no' ? '×' : '•'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Optional Weight Tracking + Sparkline */}
          {plan.weightTracking && (
            <section className="space-y-4 rounded-2xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
              <div className="flex items-center gap-2">
                <Scale className="size-4 text-space-text" />
                <h3 className="text-sm font-black text-text-primary">قياسات الوزن</h3>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_120px_minmax(0,1fr)_auto]">
                <input
                  type="number"
                  step="0.1"
                  min={0.1}
                  max={2000}
                  aria-label="الوزن"
                  placeholder="الوزن"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  className="min-h-11 rounded-xl border border-border-default bg-bg-subtle px-3 text-sm font-bold text-text-primary focus:border-space-primary focus:outline-none"
                />
                <FormSegmentedControl
                  value={unit}
                  onChange={setUnit}
                  columns={2}
                  options={[
                    { value: 'kg', label: 'كجم' },
                    { value: 'lb', label: 'رطل' },
                  ]}
                />
                <DatePicker
                  value={weightDate}
                  onChange={(v) => setWeightDate(v ?? localToday())}
                  presetContext="schedule"
                  ariaLabel="تاريخ القياس"
                />
                <button
                  type="button"
                  disabled={!weight || Number(weight) <= 0 || busy}
                  onClick={() =>
                    void perform(async () => {
                      await saveWeight({
                        planId: plan.id,
                        date: weightDate,
                        value: Number(weight),
                        unit,
                      });
                      setWeight('');
                    }, 'تم حفظ القياس ✓')
                  }
                  className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed min-h-11 cursor-pointer rounded-xl px-5 text-xs font-black"
                >
                  حفظ
                </button>
              </div>

              <WeightSparkline entries={weightEntries} />

              {weightEntries.length > 0 && (
                <div className="divide-y divide-border-subtle text-xs">
                  {weightEntries.slice(0, 10).map((w) => (
                    <div className="flex items-center justify-between py-2" key={w.id}>
                      <span className="text-text-muted">{w.date}</span>
                      <strong className="font-mono text-text-primary">
                        {w.value} {w.unit === 'kg' ? 'كجم' : 'رطل'}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Saved Plans Switcher */}
      {plans.length > 0 && (
        <details
          className="group rounded-2xl border border-border-default bg-bg-surface p-4"
          open={!plan || plans.length > 1}
        >
          <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-bold text-text-primary">
            <span>أنظمتي المحفوظة ({plans.length})</span>
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-3 space-y-2">
            {plans.map((p) => {
              const isActive = p.id === plan?.id;
              return (
                <div
                  key={p.id}
                  className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 ${
                    isActive
                      ? 'border-success-border bg-success-soft/50'
                      : 'border-border-subtle bg-bg-subtle/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-text-primary sm:text-sm">{p.name}</span>
                    {isActive ? (
                      <span className="rounded-full bg-success-soft px-2 py-0.5 text-[10px] font-bold text-success-text">
                        النشط
                      </span>
                    ) : (
                      <span className="rounded-full bg-bg-subtle px-2 py-0.5 text-[10px] font-bold text-text-muted">
                        {p.mode === 'meals' ? `${p.meals.length} وجبات` : 'نظام مكتوب'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditor(p)}
                      className="min-h-8 cursor-pointer rounded-lg border border-border-default bg-bg-surface px-3 text-[11px] font-bold text-text-primary"
                    >
                      تعديل
                    </button>
                    {!isActive && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void perform(() => activateNutrition(p.id), 'تم تفعيل النظام ✓')
                        }
                        className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed min-h-8 cursor-pointer rounded-lg px-3 text-[11px] font-bold"
                      >
                        تفعيل
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </details>
      )}

      {editor && (
        <NutritionEditor activateOnSave={!plan} initial={editor} close={() => setEditor(null)} />
      )}
    </div>
  );
}
