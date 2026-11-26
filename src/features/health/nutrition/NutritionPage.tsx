import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Alert, Button } from 'antd';
import { HealthUIProvider } from '../../../components/common/HealthUIProvider';
import { useNavigate, useLocation } from 'react-router-dom';
import { liveQuery } from 'dexie';
import {
  Apple,
  Plus,
  Edit2,
  Trash2,
  BookOpen,
  Link2,
  Unlink,
  AlertTriangle,
  Scale,
  CheckSquare,
  BarChart2,
  FileText,
  Utensils,
  ExternalLink,
  X,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { db } from '../../../db/database';
import { seedHealthAndHomeDemoData } from '../../../db/demoDataSeeder';
import { workspaceStorage } from '../../../db/workspaceScope';
import { SpaceShell } from '../../../components/layout/SpaceShell';
import {
  listLinkableHomeRecipes,
  type HomeRecipeLinkTarget,
} from '../../../db/recipeAdapter';
import {
  computeNutritionWeeklySummary,
  assertNutritionPlanContent,
  createDefaultMealSlots,
  emptyNutritionPlan,
  type NutritionAdherenceStatus,
  type NutritionMealItem,
  type NutritionMealSlot,
  type NutritionPlan,
  type NutritionPlanDraft,
  type WeightUnit,
} from './nutritionModel';
import {
  activateNutritionPlan,
  clearNutritionDailyAdherence,
  deleteNutritionPlan,
  deleteWeightEntry,
  logNutritionDailyAdherence,
  logWeightEntry,
  saveNutritionPlan,
  updateMealItemRecipeLink,
} from './nutritionRepository';
import { getLocalDateString } from '../../../utils/dateUtils';

const NUTRITION_DRAFT_STORAGE_KEY = 'health_nutrition_draft_v1';

interface StoredNutritionEditorState {
  editingPlanId?: string | null;
  draft: NutritionPlanDraft;
}

export const NutritionPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const todayStr = getLocalDateString();

  const [plans, setPlans] = useState<NutritionPlan[]>([]);
  const [homeRecipes, setHomeRecipes] = useState<HomeRecipeLinkTarget[]>([]);
  const [isHomeSpaceEnabled, setIsHomeSpaceEnabled] = useState<boolean>(true);
  const [statusMessage, setStatusMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  // Editor state
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [editingPlan, setEditingPlan] = useState<NutritionPlan | undefined>(undefined);
  const [draft, setDraft] = useState<NutritionPlanDraft>(emptyNutritionPlan);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [editorStep, setEditorStep] = useState<1 | 2 | 3>(1);
  const [editorStepError, setEditorStepError] = useState<string | null>(null);
  const [isSavingEditor, setIsSavingEditor] = useState(false);
  const editorSavingRef = useRef(false);
  const [showEditorOptionalMeta, setShowEditorOptionalMeta] = useState<boolean>(false);

  // Recipe picker & viewer modals
  const [pickerTarget, setPickerTarget] = useState<{
    mode: 'draft' | 'saved';
    planId?: string;
    slotId: string;
    itemId: string;
  } | null>(null);
  const [recipeSearch, setRecipeSearch] = useState<string>('');
  const [viewingRecipe, setViewingRecipe] = useState<HomeRecipeLinkTarget | null>(null);

  // Daily adherence note input
  const [todayNoteInput, setTodayNoteInput] = useState<string>('');

  // Weight entry inputs
  const [weightInput, setWeightInput] = useState<string>('');
  const [weightUnit, setWeightUnit] = useState<WeightUnit>('kg');
  const [weightDate, setWeightDate] = useState<string>(todayStr);
  const [weightNote, setWeightNote] = useState<string>('');

  // Delete confirmation
  const [confirmDeletePlan, setConfirmDeletePlan] = useState<NutritionPlan | null>(null);

  useEffect(() => {
    const subPlans = liveQuery(() => db.nutritionPlans.toArray()).subscribe({
      next: (rows) => {
        const visible = rows
          .filter((p) => !p.isArchived)
          .sort((a, b) => {
            if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
            return b.updatedAt.localeCompare(a.updatedAt);
          });
        setPlans(visible);
      },
    });

    const subRecipes = liveQuery(() => listLinkableHomeRecipes(db)).subscribe({
      next: setHomeRecipes,
    });

    const subSettings = liveQuery(() => db.settings.get('current_settings')).subscribe({
      next: (settings) => {
        const enabled = settings?.enabledSpaces || ['worship', 'health', 'work', 'home', 'plans'];
        setIsHomeSpaceEnabled(enabled.includes('home'));
      },
    });

    return () => {
      subPlans.unsubscribe();
      subRecipes.unsubscribe();
      subSettings.unsubscribe();
    };
  }, []);

  // Restore saved draft if returning from `/home/recipes`
  useEffect(() => {
    try {
      const savedRaw = workspaceStorage.getItem(NUTRITION_DRAFT_STORAGE_KEY);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as StoredNutritionEditorState;
        if (parsed && parsed.draft) {
          setDraft(parsed.draft);
          setIsEditorOpen(true);
          setIsDirty(true);
          if (parsed.editingPlanId) {
            void db.nutritionPlans.get(parsed.editingPlanId).then((found) => {
              if (found) setEditingPlan(found);
            });
          }
        }
      }
    } catch {
      // ignore invalid draft
    }
  }, [location.key]);

  const activePlan = useMemo(
    () => plans.find((p) => p.isActive) || null,
    [plans]
  );

  useEffect(() => {
    if (activePlan) {
      const todayLog = (activePlan.dailyLogs || []).find((l) => l.date === todayStr);
      setTodayNoteInput(todayLog?.note || '');
      const latestWeight = activePlan.weightLogs?.[0];
      if (latestWeight) setWeightUnit(latestWeight.unit);
    }
  }, [activePlan, todayStr]);

  const recipesById = useMemo(
    () => new Map(homeRecipes.map((r) => [r.id, r])),
    [homeRecipes]
  );

  const persistEditorDraft = (nextDraft: NutritionPlanDraft, planId?: string | null) => {
    setDraft(nextDraft);
    setIsDirty(true);
    try {
      const payload: StoredNutritionEditorState = {
        editingPlanId: planId ?? editingPlan?.id ?? null,
        draft: nextDraft,
      };
      workspaceStorage.setItem(NUTRITION_DRAFT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  };

  const clearPersistedDraft = () => {
    setIsDirty(false);
    try {
      workspaceStorage.removeItem(NUTRITION_DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const [demoLoading, setDemoLoading] = useState(false);
  const handleLoadDemoData = async () => {
    setDemoLoading(true);
    try {
      await seedHealthAndHomeDemoData(db);
    } finally {
      setDemoLoading(false);
    }
  };

  const handleOpenCreate = () => {
    const initial = emptyNutritionPlan();
    setEditingPlan(undefined);
    setDraft(initial);
    setIsDirty(false);
    setEditorStep(1);
    setEditorStepError(null);
    setShowEditorOptionalMeta(false);
    setIsEditorOpen(true);
  };

  const handleOpenEdit = (plan: NutritionPlan) => {
    const initialDraft: NutritionPlanDraft = {
      name: plan.name,
      description: plan.description || '',
      durationText: plan.durationText || '',
      startDate: plan.startDate,
      endDate: plan.endDate,
      displayMode: plan.displayMode,
      writtenContent: plan.writtenContent || '',
      rulesAndNotes: plan.rulesAndNotes || '',
      meals:
        plan.meals && plan.meals.length > 0
          ? plan.meals.map((s) => ({
              ...s,
              items: s.items.map((i) => ({ ...i })),
            }))
          : createDefaultMealSlots(),
      trackingEnabled: plan.trackingEnabled,
      weightTrackingEnabled: plan.weightTrackingEnabled,
      isActive: plan.isActive,
      isArchived: plan.isArchived,
      dailyLogs: plan.dailyLogs || [],
      weightLogs: plan.weightLogs || [],
    };
    setEditingPlan(plan);
    setDraft(initialDraft);
    setIsDirty(false);
    setEditorStep(1);
    setEditorStepError(null);
    setShowEditorOptionalMeta(Boolean(plan.durationText || plan.startDate || plan.endDate || plan.description));
    setIsEditorOpen(true);
  };

  const goToNextEditorStep = () => {
    setEditorStepError(null);
    if (editorStep === 1) {
      if (!draft.name.trim()) {
        setEditorStepError('يرجى إدخال اسم النظام الغذائي للمتابعة');
        return;
      }
      setEditorStep(2);
      return;
    }
    if (editorStep === 2) {
      try {
        assertNutritionPlanContent(draft);
      } catch (error) {
        setEditorStepError((error as Error).message);
        return;
      }
      setEditorStep(3);
      return;
    }
  };

  const goToPreviousEditorStep = () => {
    setEditorStepError(null);
    if (editorStep === 3) setEditorStep(2);
    else if (editorStep === 2) setEditorStep(1);
  };

  const canNavigateToEditorStep = (target: 1 | 2 | 3): boolean => {
    if (target === 1) return true;
    if (target === 2) return Boolean(draft.name.trim());
    if (target === 3) {
      if (!draft.name.trim()) return false;
      try { assertNutritionPlanContent(draft); } catch { return false; }
      return true;
    }
    return false;
  };

  const handleCloseEditor = () => {
    if (editorSavingRef.current) return;
    if (isDirty) {
      const ok = window.confirm('لديك تعديلات غير محفوظة في النظام الغذائي. هل تريد إغلاق المحرر وتجاهلها؟');
      if (!ok) return;
    }
    clearPersistedDraft();
    setIsEditorOpen(false);
    setEditingPlan(undefined);
  };

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editorSavingRef.current) return;
    editorSavingRef.current = true;
    setIsSavingEditor(true);
    setEditorStepError(null);
    try {
      await saveNutritionPlan(draft, editingPlan);
      clearPersistedDraft();
      setIsEditorOpen(false);
      setEditingPlan(undefined);
      setStatusMessage({ text: 'تم حفظ النظام الغذائي بنجاح ✓' });
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err) {
      setEditorStepError(err instanceof Error ? err.message : 'تعذر حفظ النظام الغذائي');
      setStatusMessage({
        text: err instanceof Error ? err.message : 'تعذر حفظ النظام الغذائي',
        isError: true,
      });
    } finally {
      editorSavingRef.current = false;
      setIsSavingEditor(false);
    }
  };

  const handleNavigateToCreateHomeRecipe = () => {
    persistEditorDraft(draft, editingPlan?.id);
    navigate('/home/recipes?new=1&returnTo=/health/nutrition');
  };

  // Draft meal slot helpers
  const addMealSlot = () => {
    const nextSlots: NutritionMealSlot[] = [
      ...draft.meals,
      {
        id: `slot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: `وجبة ${draft.meals.length + 1}`,
        items: [
          {
            id: `item-${Date.now()}`,
            text: '',
          },
        ],
      },
    ];
    persistEditorDraft({ ...draft, meals: nextSlots });
  };

  const updateSlotLabel = (slotId: string, label: string) => {
    persistEditorDraft({
      ...draft,
      meals: draft.meals.map((s) => (s.id === slotId ? { ...s, label } : s)),
    });
  };

  const removeMealSlot = (slotId: string) => {
    persistEditorDraft({
      ...draft,
      meals: draft.meals.filter((s) => s.id !== slotId),
    });
  };

  const addItemToSlot = (slotId: string) => {
    const newItem: NutritionMealItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: '',
      personalQuantity: '',
      alternatives: '',
      recipeId: null,
    };
    persistEditorDraft({
      ...draft,
      meals: draft.meals.map((s) =>
        s.id === slotId ? { ...s, items: [...s.items, newItem] } : s
      ),
    });
  };

  const updateSlotItem = (
    slotId: string,
    itemId: string,
    patch: Partial<NutritionMealItem>
  ) => {
    persistEditorDraft({
      ...draft,
      meals: draft.meals.map((s) =>
        s.id === slotId
          ? {
              ...s,
              items: s.items.map((item) =>
                item.id === itemId ? { ...item, ...patch } : item
              ),
            }
          : s
      ),
    });
  };

  const removeSlotItem = (slotId: string, itemId: string) => {
    persistEditorDraft({
      ...draft,
      meals: draft.meals.map((s) =>
        s.id === slotId
          ? { ...s, items: s.items.filter((item) => item.id !== itemId) }
          : s
      ),
    });
  };

  const handleSelectRecipeForTarget = async (recipe: HomeRecipeLinkTarget) => {
    if (!pickerTarget) return;
    if (pickerTarget.mode === 'draft') {
      updateSlotItem(pickerTarget.slotId, pickerTarget.itemId, {
        recipeId: recipe.id,
        recipeTitleSnapshot: recipe.title,
      });
    } else if (pickerTarget.mode === 'saved' && pickerTarget.planId) {
      await updateMealItemRecipeLink(pickerTarget.planId, pickerTarget.slotId, pickerTarget.itemId, {
        recipeId: recipe.id,
        recipeTitleSnapshot: recipe.title,
      });
      setStatusMessage({ text: `تم ربط الوجبة بوصفة "${recipe.title}" ✓` });
      setTimeout(() => setStatusMessage(null), 2500);
    }
    setPickerTarget(null);
  };

  const handleLogAdherence = async (status: NutritionAdherenceStatus) => {
    if (!activePlan) return;
    try {
      await logNutritionDailyAdherence(activePlan.id, status, {
        dateStr: todayStr,
        note: todayNoteInput,
      });
      setStatusMessage({ text: 'تم حفظ متابعة التغذية لليوم ✓' });
      setTimeout(() => setStatusMessage(null), 2500);
    } catch (err) {
      setStatusMessage({
        text: err instanceof Error ? err.message : 'تعذر تسجيل الالتزام',
        isError: true,
      });
    }
  };

  const handleAddWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlan) return;
    try {
      await logWeightEntry(activePlan.id, {
        date: weightDate || todayStr,
        weight: Number(weightInput),
        unit: weightUnit,
        note: weightNote,
      });
      setWeightInput('');
      setWeightNote('');
      setStatusMessage({ text: 'تم حفظ قياس الوزن ✓' });
      setTimeout(() => setStatusMessage(null), 2500);
    } catch (err) {
      setStatusMessage({
        text: err instanceof Error ? err.message : 'يرجى إدخال وزن صحيح',
        isError: true,
      });
    }
  };

  const todayAdherenceLog = useMemo(
    () => (activePlan?.dailyLogs || []).find((l) => l.date === todayStr),
    [activePlan, todayStr]
  );

  const weeklySummary = useMemo(
    () => (activePlan ? computeNutritionWeeklySummary(activePlan, todayStr) : null),
    [activePlan, todayStr]
  );

  const filteredHomeRecipes = useMemo(() => {
    const q = recipeSearch.trim().toLowerCase();
    if (!q) return homeRecipes;
    return homeRecipes.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(q))
    );
  }, [homeRecipes, recipeSearch]);

  return (
    <HealthUIProvider>
    <SpaceShell
      icon="🥗"
      title="التغذية"
      subtitle="نظامك الغذائي الشخصي، وجباتك اليومية، والتكامل مع مكتبة أكلات المنزل"
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => navigate('/health/tasks')}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/60 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
          >
            <CheckSquare className="w-3.5 h-3.5 text-teal-400" />
            <span>مهام الصحة</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/health/progress')}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/60 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
          >
            <BarChart2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>السجل والمتابعة</span>
          </button>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition-all shadow-lg shadow-emerald-500/20 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{plans.length === 0 ? 'إضافة نظامي الغذائي' : 'نظام غذائي جديد'}</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6 pb-20" dir="rtl">
        {statusMessage && (
          <div
            role="status"
            className={`p-3.5 rounded-2xl text-xs font-bold flex items-center justify-between border ${
              statusMessage.isError
                ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
            }`}
          >
            <span>{statusMessage.text}</span>
            <button type="button" onClick={() => setStatusMessage(null)} className="text-slate-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Empty State */}
        {plans.length === 0 && !isEditorOpen && (
          <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-8 sm:p-12 text-center space-y-4 max-w-xl mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mx-auto">
              <Apple className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-black text-white font-['Tajawal']">
              أضف نظامك الغذائي بطريقتك
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              سواء كنت تتبع نظاماً مكتوباً من طبيب التغذية أو تقسم يومك إلى وجبات محددة، يمكنك حفظه هنا وربطه بوصفات مطبخ المنزل دون تعقيد أو حسابات إجبارية.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 hover:from-emerald-400 hover:to-teal-400 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة نظامي الغذائي</span>
              </button>
              <button
                type="button"
                disabled={demoLoading}
                onClick={handleLoadDemoData}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-emerald-400 font-bold text-xs border border-emerald-500/20 transition-all cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <span>{demoLoading ? 'جارٍ التحميل…' : 'تحميل بيانات تجريبية (الصحة والمنزل)'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Saved Plans Switcher (when multiple plans exist) */}
        {plans.length > 1 && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-300">أنظمتي الغذائية المحفوظة ({plans.length})</h3>
              <span className="text-[11px] text-slate-400">يتم تفعيل نظام واحد كمرجع حالي دون حذف البقية</span>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {plans.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs shrink-0 transition-all ${
                    p.isActive
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold'
                      : 'bg-slate-950/70 border-slate-800 text-slate-300'
                  }`}
                >
                  <span>{p.name}</span>
                  {p.isActive ? (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                      النشط حالياً ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void activateNutritionPlan(p.id)}
                      className="text-[11px] px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-teal-300 font-bold transition-colors cursor-pointer"
                    >
                      تفعيل
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(p)}
                    className="p-1 text-slate-400 hover:text-white"
                    title="تعديل النظام"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Active Plan Display */}
        {plans.length > 0 && !activePlan && <Alert type="info" showIcon title="لا يوجد نظام غذائي نشط. يمكنك تعديل أنظمتك المحفوظة أو تفعيل أحدها من القائمة أعلاه." />}
        {activePlan && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Main Column: Active Plan Content (Meals or Written) */}
            <div className="lg:col-span-2 space-y-5">
              <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold">
                        النظام النشط
                      </span>
                      {activePlan.durationText && (
                        <span className="text-xs text-slate-400">· {activePlan.durationText}</span>
                      )}
                      {(activePlan.startDate || activePlan.endDate) && (
                        <span className="text-xs text-slate-400">
                          · {activePlan.startDate || ''} {activePlan.endDate ? `إلى ${activePlan.endDate}` : ''}
                        </span>
                      )}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-black text-white font-['Tajawal'] mt-1">
                      {activePlan.name}
                    </h2>
                    {activePlan.description && (
                      <p className="text-xs text-slate-400 mt-1">{activePlan.description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(activePlan)}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>تعديل النظام</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePlan(activePlan)}
                      className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 transition-colors cursor-pointer"
                      title="حذف النظام"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Written Content Section */}
                {(activePlan.displayMode === 'written' || activePlan.writtenContent) && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-teal-300 flex items-center gap-1.5">
                      <FileText className="w-4 h-4" />
                      <span>تفاصيل النظام المكتوب</span>
                    </h3>
                    {activePlan.writtenContent ? (
                      <div className="rounded-2xl bg-slate-950/80 border border-slate-800/80 p-4 text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {activePlan.writtenContent}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">
                        لم يتم إدخال نص حر بعد. اضغط على "تعديل النظام" لكتابة تفاصيل نظامك.
                      </p>
                    )}
                  </div>
                )}

                {/* Structured Meals Section */}
                {(activePlan.displayMode === 'meals' ||
                  activePlan.meals.some((s) => s.items.length > 0)) && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                      <Utensils className="w-4 h-4" />
                      <span>وجباتي</span>
                    </h3>

                    {activePlan.meals.filter((s) => s.items.length > 0).length === 0 ? (
                      <p className="text-xs text-slate-400 bg-slate-950/60 border border-slate-800 rounded-2xl p-4">
                        لا توجد وجبات مضافة في هذا النظام بعد. اضغط "تعديل النظام" لإضافة وجباتك أو ربطها بوصفات المنزل.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {activePlan.meals
                          .filter((slot) => slot.items.length > 0)
                          .map((slot) => (
                            <div
                              key={slot.id}
                              className="rounded-2xl bg-slate-950/70 border border-slate-800/90 p-4 space-y-3"
                            >
                              <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                                <h4 className="text-sm font-black text-white font-['Tajawal']">
                                  {slot.label}
                                </h4>
                                <span className="text-[11px] text-slate-400">
                                  {slot.items.length} {slot.items.length === 1 ? 'صنف' : 'أصناف'}
                                </span>
                              </div>

                              <div className="space-y-2.5">
                                {slot.items.map((item) => {
                                  const linkedRecipe = item.recipeId
                                    ? recipesById.get(item.recipeId)
                                    : undefined;
                                  const isMissingRecipe = Boolean(item.recipeId && !linkedRecipe);

                                  return (
                                    <div
                                      key={item.id}
                                      className="rounded-xl bg-slate-900/90 border border-slate-800/70 p-3 space-y-2"
                                    >
                                      <div className="flex items-start justify-between gap-2">
                                        <p className="text-xs sm:text-sm font-bold text-slate-100">
                                          {item.text || linkedRecipe?.title || item.recipeTitleSnapshot || 'وجبة'}
                                        </p>
                                        {item.personalQuantity && (
                                          <span className="px-2 py-0.5 rounded-lg bg-teal-500/15 border border-teal-500/30 text-teal-300 text-[11px] font-bold shrink-0">
                                            {item.personalQuantity}
                                          </span>
                                        )}
                                      </div>

                                      {item.alternatives && (
                                        <p className="text-[11px] text-slate-400">
                                          <strong className="text-slate-300">البدائل: </strong>
                                          {item.alternatives}
                                        </p>
                                      )}

                                      {/* Valid Linked Home Recipe */}
                                      {linkedRecipe && (
                                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/70">
                                          <span className="text-[11px] text-amber-300 font-bold flex items-center gap-1 truncate">
                                            <BookOpen className="w-3.5 h-3.5 shrink-0" />
                                            <span>وصفة المنزل: {linkedRecipe.title}</span>
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => setViewingRecipe(linkedRecipe)}
                                            className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-[11px] font-bold shrink-0 transition-colors cursor-pointer"
                                          >
                                            عرض الوصفة
                                          </button>
                                        </div>
                                      )}

                                      {/* Missing / Deleted Linked Home Recipe */}
                                      {isMissingRecipe && (
                                        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-2.5 space-y-2">
                                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                            <span>
                                              الوصفة المرتبطة لم تعد متاحة
                                              {item.recipeTitleSnapshot ? ` (${item.recipeTitleSnapshot})` : ''}
                                            </span>
                                          </div>
                                          <div className="flex items-center gap-2">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setPickerTarget({
                                                  mode: 'saved',
                                                  planId: activePlan.id,
                                                  slotId: slot.id,
                                                  itemId: item.id,
                                                })
                                              }
                                              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-[11px] font-bold cursor-pointer"
                                            >
                                              استبدال الوصفة
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void updateMealItemRecipeLink(
                                                  activePlan.id,
                                                  slot.id,
                                                  item.id,
                                                  { recipeId: null }
                                                )
                                              }
                                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                            >
                                              <Unlink className="w-3 h-3" />
                                              <span>إزالة الربط</span>
                                            </button>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Rules & Notes Section */}
                {activePlan.rulesAndNotes && (
                  <div className="rounded-2xl bg-teal-500/5 border border-teal-500/20 p-4 space-y-1.5">
                    <h4 className="text-xs font-bold text-teal-300">قواعد وملاحظات شخصية</h4>
                    <p className="text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {activePlan.rulesAndNotes}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Side Column: Daily Adherence & Optional Weight Tracking */}
            <div className="space-y-5">
              {/* Daily Adherence Card */}
              {activePlan.trackingEnabled && (
                <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-white font-['Tajawal']">
                      متابعة التزام اليوم
                    </h3>
                    <span className="text-[11px] text-slate-400 font-mono">{todayStr}</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'adhered', label: 'التزمت ✓', activeClass: 'bg-emerald-500 text-slate-950 border-emerald-400' },
                      { id: 'partial', label: 'التزمت جزئياً', activeClass: 'bg-amber-500 text-slate-950 border-amber-400' },
                      { id: 'not_adhered', label: 'لم ألتزم', activeClass: 'bg-rose-500/30 text-rose-200 border-rose-500/50' },
                    ].map((btn) => {
                      const isSelected = todayAdherenceLog?.status === btn.id;
                      return (
                        <button
                          key={btn.id}
                          type="button"
                          onClick={() => void handleLogAdherence(btn.id as NutritionAdherenceStatus)}
                          className={`py-2.5 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                            isSelected
                              ? btn.activeClass
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {btn.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2">
                    <input
                      type="text"
                      placeholder="ملاحظة اليوم (اختياري)..."
                      value={todayNoteInput}
                      onChange={(e) => setTodayNoteInput(e.target.value)}
                      onBlur={() => {
                        if (todayAdherenceLog && todayNoteInput !== (todayAdherenceLog.note || '')) {
                          void handleLogAdherence(todayAdherenceLog.status);
                        }
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                    {todayAdherenceLog && (
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>حالة اليوم محفوظة</span>
                        <button
                          type="button"
                          onClick={() => void clearNutritionDailyAdherence(activePlan.id, todayStr)}
                          className="text-rose-400 hover:underline"
                        >
                          إعادة لـ "غير مسجل"
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 7-Day Summary */}
                  {weeklySummary && (
                    <div className="pt-3 border-t border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-300">ملخص آخر 7 أيام</span>
                        <span className="text-[11px] text-slate-400">
                          الأيام غير المسجلة لا تُحسب عدم التزام
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
                        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-2 text-emerald-300">
                          <div className="font-black text-sm">{weeklySummary.adheredCount}</div>
                          <div>التزمت</div>
                        </div>
                        <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-2 text-amber-300">
                          <div className="font-black text-sm">{weeklySummary.partialCount}</div>
                          <div>جزئياً</div>
                        </div>
                        <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 p-2 text-rose-300">
                          <div className="font-black text-sm">{weeklySummary.notAdheredCount}</div>
                          <div>لم ألتزم</div>
                        </div>
                        <div className="rounded-xl bg-slate-950 border border-slate-800 p-2 text-slate-400">
                          <div className="font-black text-sm">{weeklySummary.unrecordedCount}</div>
                          <div>غير مسجل</div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Optional Weight Measurement Card */}
              {activePlan.weightTrackingEnabled && (
                <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <Scale className="w-4 h-4 text-teal-400" />
                    <h3 className="text-sm font-black text-white font-['Tajawal']">
                      قياس الوزن (اختياري)
                    </h3>
                  </div>

                  <form onSubmit={handleAddWeight} className="space-y-2.5">
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="number"
                        step="0.1"
                        min="1"
                        max="500"
                        required
                        placeholder="الوزن"
                        value={weightInput}
                        onChange={(e) => setWeightInput(e.target.value)}
                        className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                      />
                      <select
                        value={weightUnit}
                        onChange={(e) => setWeightUnit(e.target.value as WeightUnit)}
                        className="bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                      >
                        <option value="kg">كجم (kg)</option>
                        <option value="lb">رطل (lb)</option>
                      </select>
                      <input
                        type="date"
                        value={weightDate}
                        onChange={(e) => setWeightDate(e.target.value)}
                        className="bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="ملاحظة قياس (اختياري)..."
                        value={weightNote}
                        onChange={(e) => setWeightNote(e.target.value)}
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-black shrink-0 cursor-pointer"
                      >
                        حفظ
                      </button>
                    </div>
                  </form>

                  {(activePlan.weightLogs || []).length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-800 max-h-48 overflow-y-auto">
                      {activePlan.weightLogs.slice(0, 10).map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between text-xs bg-slate-950/70 border border-slate-800/80 rounded-xl px-3 py-2"
                        >
                          <div>
                            <span className="font-black text-teal-300">
                              {entry.weight} {entry.unit === 'lb' ? 'lb' : 'كجم'}
                            </span>
                            <span className="text-slate-400 mr-2 font-mono text-[11px]">{entry.date}</span>
                            {entry.note && (
                              <span className="text-slate-400 block text-[11px]">{entry.note}</span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void deleteWeightEntry(activePlan.id, entry.id)}
                            className="text-slate-500 hover:text-rose-400 p-1"
                            title="حذف القياس"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Nutrition Plan Editor Modal */}
        {isEditorOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md overflow-y-auto animate-fadeIn" dir="rtl">
            <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden my-auto text-right">
              {/* Modal Header */}
              <div className="p-4 sm:p-5 border-b border-slate-800/80 flex items-center justify-between bg-slate-950/40">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <Apple className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-white font-['Tajawal']">
                      {editingPlan ? 'تعديل النظام الغذائي' : 'إضافة نظام غذائي جديد'}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      مراحل واضحة لتنظيم وجباتك أو كتابة نظامك الغذائي
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCloseEditor}
                  className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Minimal Stepper Bar */}
              <div className="flex items-center justify-between border-b border-slate-800/80 px-4 sm:px-6 py-2.5 bg-slate-950/60">
                <div className="flex items-center gap-2 sm:gap-3 w-full">
                  {[
                    { id: 1 as const, title: 'الأساسيات' },
                    { id: 2 as const, title: 'الوجبات والمحتوى' },
                    { id: 3 as const, title: 'الضبط والحفظ' },
                  ].map((s, idx) => {
                    const isCurrent = s.id === editorStep;
                    const isPast = s.id < editorStep;
                    const reachable = canNavigateToEditorStep(s.id);
                    return (
                      <React.Fragment key={s.id}>
                        <button
                          type="button"
                          onClick={() => {
                            if (reachable) {
                              setEditorStepError(null);
                              setEditorStep(s.id);
                            }
                          }}
                          className={`flex items-center gap-2 text-xs font-bold transition-all ${
                            isCurrent
                              ? 'text-emerald-400'
                              : isPast
                              ? 'text-slate-300 hover:text-white cursor-pointer'
                              : reachable
                              ? 'text-slate-400 hover:text-white cursor-pointer'
                              : 'text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black transition-colors ${
                              isCurrent
                                ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/30'
                                : isPast
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {isPast ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : s.id}
                          </span>
                          <span>{s.title}</span>
                        </button>

                        {idx < 2 && (
                          <div
                            className={`flex-1 h-0.5 rounded-full transition-colors ${
                              isPast ? 'bg-emerald-500/50' : 'bg-slate-800'
                            }`}
                          />
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              {/* Step Error Alert */}
              {editorStepError && (
                <div className="mx-4 sm:mx-6 mt-3"><Alert type="error" showIcon title={editorStepError} /></div>
              )}

              {/* Form Body with Stepper Content */}
              <form onSubmit={handleSaveEditor} className="flex-1 overflow-y-auto flex flex-col min-h-0">
                <fieldset disabled={isSavingEditor} className="p-4 sm:p-6 overflow-y-auto flex-1 custom-scrollbar space-y-4 min-w-0 border-0 m-0">
                  {/* ================= STEP 1: BASICS ================= */}
                  {editorStep === 1 && (
                    <div className="space-y-4 animate-fadeIn">
                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1.5">
                          اسم النظام الغذائي *
                        </label>
                        <input
                          type="text"
                          autoFocus
                          placeholder="مثال: نظام الدكتور، تنظيم الأكل، نظام التنشيف..."
                          value={draft.name}
                          onChange={(e) => {
                            persistEditorDraft({ ...draft, name: e.target.value });
                            setEditorStepError(null);
                          }}
                          className={`w-full bg-slate-950 border rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none transition-colors ${
                            editorStepError && !draft.name.trim()
                              ? 'border-rose-500 ring-1 ring-rose-500/30'
                              : 'border-slate-800 focus:border-emerald-500'
                          }`}
                        />
                      </div>

                      {/* Mode Selection */}
                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1.5">
                          طريقة إدخال وعرض النظام
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => persistEditorDraft({ ...draft, displayMode: 'meals' })}
                            className={`p-3 rounded-2xl border text-right transition-all cursor-pointer ${
                              draft.displayMode === 'meals'
                                ? 'bg-emerald-500/15 border-emerald-500/60 text-white shadow-sm'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800/50'
                            }`}
                          >
                            <div className="text-xs font-black flex items-center gap-1.5">
                              <Utensils className="w-4 h-4 text-emerald-400" />
                              <span>وجباتي (مقسمة ومرنة)</span>
                            </div>
                            <p className="text-[11px] text-slate-400 mt-1">
                              فطار، غداء، عشاء، سناك مع إمكانية الربط بوصفات أكلات المنزل.
                            </p>
                          </button>

                          <button
                            type="button"
                            onClick={() => persistEditorDraft({ ...draft, displayMode: 'written' })}
                            className={`p-3 rounded-2xl border text-right transition-all cursor-pointer ${
                              draft.displayMode === 'written'
                                ? 'bg-emerald-500/15 border-emerald-500/60 text-white shadow-sm'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800/50'
                            }`}
                          >
                            <div className="text-xs font-black flex items-center gap-1.5">
                              <FileText className="w-4 h-4 text-teal-400" />
                              <span>نظام مكتوب (نص حر)</span>
                            </div>
                            <p className="text-[11px] text-slate-400 mt-1">
                              اكتب أو الصق نظامك الغذائي أو تعليمات الطبيب مباشرة دون تقسيم إجباري.
                            </p>
                          </button>
                        </div>
                      </div>

                      {/* Progressive Disclosure: Optional Details & Dates */}
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setShowEditorOptionalMeta((prev) => !prev)}
                          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs font-bold text-slate-300 hover:text-white transition-colors"
                        >
                          <span>تفاصيل إضافية والمدة والتواريخ (اختياري)</span>
                          {showEditorOptionalMeta ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>

                        {showEditorOptionalMeta && (
                          <div className="space-y-3 mt-3 pt-3 border-t border-slate-800/80 animate-fadeIn">
                            <div>
                              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                                الهدف أو الوصف المختصر (اختياري)
                              </label>
                              <input
                                type="text"
                                placeholder="مثال: تقليل السكريات وتنظيم الوجبات..."
                                value={draft.description || ''}
                                onChange={(e) => persistEditorDraft({ ...draft, description: e.target.value })}
                                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                              />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div>
                                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                                  مدة النظام (اختياري)
                                </label>
                                <input
                                  type="text"
                                  placeholder="مثال: 4 أسابيع / شهر"
                                  value={draft.durationText || ''}
                                  onChange={(e) => persistEditorDraft({ ...draft, durationText: e.target.value })}
                                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                                  تاريخ البداية (اختياري)
                                </label>
                                <input
                                  type="date"
                                  value={draft.startDate || ''}
                                  onChange={(e) => persistEditorDraft({ ...draft, startDate: e.target.value || undefined })}
                                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                                  تاريخ النهاية (اختياري)
                                </label>
                                <input
                                  type="date"
                                  value={draft.endDate || ''}
                                  onChange={(e) => persistEditorDraft({ ...draft, endDate: e.target.value || undefined })}
                                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* ================= STEP 2: CONTENT ================= */}
                  {editorStep === 2 && (
                    <div className="space-y-4 animate-fadeIn">
                      {draft.displayMode === 'written' ? (
                        <div className="space-y-2">
                          <label className="block text-xs font-bold text-slate-300 mb-1">
                            نص النظام الغذائي أو تعليمات الطبيب *
                          </label>
                          <textarea
                            rows={8}
                            autoFocus
                            placeholder="اكتب نظامك الغذائي بالتفصيل، والبدائل المسموحة، وتعليمات الوجبات كما تفضل..."
                            value={draft.writtenContent}
                            onChange={(e) => {
                              persistEditorDraft({ ...draft, writtenContent: e.target.value });
                              setEditorStepError(null);
                            }}
                            className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-3.5 text-xs text-white focus:outline-none focus:border-emerald-500 leading-relaxed custom-scrollbar"
                          />
                        </div>
                      ) : (
                        <div className="space-y-3.5">
                          <div className="flex items-center justify-between">
                            <div>
                              <h4 className="text-xs font-bold text-slate-200">الوجبات المقترحة</h4>
                              <p className="text-[11px] text-slate-400">
                                يمكنك كتابة الوجبة أو ربطها بوصفة من المنزل
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={addMealSlot}
                              className="px-2.5 py-1 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>إضافة وجبة أخرى</span>
                            </button>
                          </div>

                          <div className="space-y-3 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
                            {draft.meals.map((slot) => (
                              <div
                                key={slot.id}
                                className="rounded-2xl bg-slate-950/80 border border-slate-800 p-3.5 space-y-3"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <input
                                    type="text"
                                    value={slot.label}
                                    onChange={(e) => updateSlotLabel(slot.id, e.target.value)}
                                    className="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1 text-xs font-bold text-white focus:outline-none focus:border-emerald-500"
                                    placeholder="اسم الوجبة (فطار، غداء...)"
                                  />
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => addItemToSlot(slot.id)}
                                      className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                    >
                                      <Plus className="w-3 h-3" />
                                      <span>إضافة صنف</span>
                                    </button>
                                    {draft.meals.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => removeMealSlot(slot.id)}
                                        className="p-1 text-slate-500 hover:text-rose-400"
                                        title="حذف هذه الوجبة"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {slot.items.length === 0 ? (
                                  <p className="text-[11px] text-slate-500">
                                    وجبة فارغة (اضغط "إضافة صنف" لإدخال ما ستتناوله).
                                  </p>
                                ) : (
                                  <div className="space-y-2">
                                    {slot.items.map((item) => {
                                      const linkedRecipe = item.recipeId
                                        ? recipesById.get(item.recipeId)
                                        : undefined;

                                      return (
                                        <div
                                          key={item.id}
                                          className="rounded-xl bg-slate-900 border border-slate-800/90 p-2.5 space-y-2"
                                        >
                                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                            <div className="sm:col-span-2">
                                              <input
                                                type="text"
                                                placeholder="ماذا ستتناول؟ (مثال: شوفان بالحليب)"
                                                value={item.text}
                                                onChange={(e) =>
                                                  updateSlotItem(slot.id, item.id, { text: e.target.value })
                                                }
                                                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                                              />
                                            </div>
                                            <div className="flex gap-1">
                                              <input
                                                type="text"
                                                placeholder="الكمية الشخصية"
                                                value={item.personalQuantity || ''}
                                                onChange={(e) =>
                                                  updateSlotItem(slot.id, item.id, {
                                                    personalQuantity: e.target.value,
                                                  })
                                                }
                                                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-2 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                                              />
                                              <button
                                                type="button"
                                                onClick={() => removeSlotItem(slot.id, item.id)}
                                                className="p-1.5 rounded-xl bg-slate-950 text-slate-500 hover:text-rose-400 border border-slate-800"
                                                title="حذف الصنف"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" />
                                              </button>
                                            </div>
                                          </div>

                                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                                            <input
                                              type="text"
                                              placeholder="بدائل اختيارية (مثال: بيضة مسلوقة)"
                                              value={item.alternatives || ''}
                                              onChange={(e) =>
                                                updateSlotItem(slot.id, item.id, {
                                                  alternatives: e.target.value,
                                                })
                                              }
                                              className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-emerald-500"
                                            />

                                            <div className="flex items-center gap-1.5 shrink-0">
                                              {item.recipeId ? (
                                                <>
                                                  <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-bold truncate max-w-[140px]">
                                                    🍲 {linkedRecipe?.title || item.recipeTitleSnapshot || 'وصفة مرتبطة'}
                                                  </span>
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      setPickerTarget({
                                                        mode: 'draft',
                                                        slotId: slot.id,
                                                        itemId: item.id,
                                                      })
                                                    }
                                                    className="px-2 py-0.5 rounded-lg bg-slate-800 text-slate-300 text-[10px] hover:text-white"
                                                  >
                                                    تغيير
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      updateSlotItem(slot.id, item.id, {
                                                        recipeId: null,
                                                        recipeTitleSnapshot: undefined,
                                                      })
                                                    }
                                                    className="px-2 py-0.5 rounded-lg bg-slate-800 text-rose-300 text-[10px] hover:bg-rose-500/20"
                                                  >
                                                    فك
                                                  </button>
                                                </>
                                              ) : (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setPickerTarget({
                                                      mode: 'draft',
                                                      slotId: slot.id,
                                                      itemId: item.id,
                                                    })
                                                  }
                                                  className="px-2.5 py-1 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                                >
                                                  <Link2 className="w-3 h-3" />
                                                  <span>ربط بوصفة من المنزل</span>
                                                </button>
                                              )}
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ================= STEP 3: REVIEW & SETTINGS ================= */}
                  {editorStep === 3 && (
                    <div className="space-y-4 animate-fadeIn">
                      {/* Plan Summary Preview */}
                      <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 flex items-center justify-between">
                        <div>
                          <div className="text-xs font-black text-white font-['Tajawal']">{draft.name}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {draft.displayMode === 'written' ? 'نظام مكتوب (نص حر)' : `وجبات مقسمة (${draft.meals.length} وجبات)`}
                            {draft.durationText ? ` • المدة: ${draft.durationText}` : ''}
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-300 text-[11px] font-bold border border-emerald-500/30">
                          جاهز للحفظ
                        </span>
                      </div>

                      {/* Rules & Notes */}
                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1.5">
                          قواعد وملاحظات عامة (اختياري)
                        </label>
                        <textarea
                          rows={2}
                          placeholder="مثال: شرب 2 لتر ماء يومياً، تقليل السكر في الشاي والقهوة..."
                          value={draft.rulesAndNotes}
                          onChange={(e) => persistEditorDraft({ ...draft, rulesAndNotes: e.target.value })}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                        />
                      </div>

                      {/* Clean Settings Toggles */}
                      <div className="space-y-2 pt-1">
                        <label className="block text-xs font-bold text-slate-300 mb-1">
                          خيارات التفعيل والمتابعة
                        </label>

                        <div className="space-y-2">
                          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer hover:border-slate-700 transition-colors">
                            <div>
                              <div className="text-xs font-bold text-slate-200">تعيين كنظام غذائي نشط حالياً</div>
                              <div className="text-[11px] text-slate-400">سيظهر كنظامك الغذائي المعتمد في الواجهة الرئيسية</div>
                            </div>
                            <input
                              type="checkbox"
                              checked={draft.isActive}
                              onChange={(e) => persistEditorDraft({ ...draft, isActive: e.target.checked })}
                              className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                            />
                          </label>

                          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer hover:border-slate-700 transition-colors">
                            <div>
                              <div className="text-xs font-bold text-slate-200">تفعيل متابعة الالتزام اليومي</div>
                              <div className="text-[11px] text-slate-400">لتسجيل حالتك اليومية (التزمت / جزئياً / لم ألتزم) ومتابعة الإحصائيات</div>
                            </div>
                            <input
                              type="checkbox"
                              checked={draft.trackingEnabled}
                              onChange={(e) =>
                                persistEditorDraft({ ...draft, trackingEnabled: e.target.checked })
                              }
                              className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                            />
                          </label>

                          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer hover:border-slate-700 transition-colors">
                            <div>
                              <div className="text-xs font-bold text-slate-200">تفعيل متابعة قياس الوزن</div>
                              <div className="text-[11px] text-slate-400">إظهار بطاقة تسجيل الوزن ومتابعة التغيرات</div>
                            </div>
                            <input
                              type="checkbox"
                              checked={draft.weightTrackingEnabled}
                              onChange={(e) =>
                                persistEditorDraft({ ...draft, weightTrackingEnabled: e.target.checked })
                              }
                              className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  )}
                </fieldset>

                {/* Modal Footer with Stepper Navigation */}
                <div className="p-4 sm:p-5 border-t border-slate-800/80 bg-slate-950/60 flex items-center justify-between gap-3 shrink-0">
                  {editorStep === 1 ? (
                    <button
                      type="button"
                      onClick={handleCloseEditor}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 font-bold text-xs transition-colors cursor-pointer"
                    >
                      إلغاء
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={goToPreviousEditorStep}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>السابق</span>
                    </button>
                  )}

                  {editorStep < 3 ? (
                    <button
                      type="button"
                      onClick={goToNextEditorStep}
                      className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition-colors flex items-center gap-1.5 shadow-lg shadow-emerald-500/20 cursor-pointer"
                    >
                      <span>التالي</span>
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <Button
                      type="primary"
                      htmlType="submit"
                      loading={isSavingEditor}
                      disabled={!draft.name.trim()}
                    >
                      <Check className="w-4 h-4 stroke-[3]" />
                      <span>{editingPlan ? 'حفظ تعديلات النظام' : 'حفظ النظام الغذائي'}</span>
                    </Button>
                  )}
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Home Recipe Picker Modal */}
        {pickerTarget && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md" dir="rtl">
            <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 max-h-[85vh] flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div>
                  <h3 className="text-base font-black text-white font-['Tajawal']">
                    ربط الوجبة بوصفة من مكتبة أكلات المنزل
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    تبقى كميتك الشخصية في التغذية مستقلة عن عدد أفراد طبخة المنزل.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerTarget(null)}
                  className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!isHomeSpaceEnabled && (
                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-2">
                  <p>مساحة المنزل غير مفعلة حالياً في الإعدادات، لكن يمكنك تصفح الوصفات المحفوظة أو تفعيل مساحة المنزل من الإعدادات.</p>
                  <button
                    type="button"
                    onClick={() => navigate('/settings')}
                    className="text-teal-300 underline font-bold"
                  >
                    فتح الإعدادات لتفعيل مساحة المنزل
                  </button>
                </div>
              )}

              <input
                type="text"
                placeholder="ابحث في وصفات المنزل بالاسم أو المكون..."
                value={recipeSearch}
                onChange={(e) => setRecipeSearch(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
              />

              <div className="flex-1 overflow-y-auto space-y-2 custom-scrollbar">
                {filteredHomeRecipes.length === 0 ? (
                  <div className="text-center py-8 space-y-3">
                    <p className="text-xs text-slate-400">
                      {homeRecipes.length === 0
                        ? 'مكتبة أكلات المنزل فارغة حالياً.'
                        : 'لا توجد وصفات مطابقة لبحثك.'}
                    </p>
                  </div>
                ) : (
                  filteredHomeRecipes.map((recipe) => (
                    <div
                      key={recipe.id}
                      onClick={() => void handleSelectRecipeForTarget(recipe)}
                      className="p-3 rounded-2xl bg-slate-950 border border-slate-800 hover:border-amber-500/50 cursor-pointer flex items-center justify-between gap-3 transition-all"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">{recipe.title}</div>
                        <div className="text-[11px] text-slate-400">
                          {recipe.ingredients.length} مكونات
                          {recipe.durationMinutes ? ` · ${recipe.durationMinutes} دقيقة` : ''}
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded-xl bg-amber-500/15 text-amber-300 text-xs font-bold">
                        اختيار
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleNavigateToCreateHomeRecipe}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 text-xs font-bold cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>إضافة وصفة جديدة في مكتبة المنزل (مع حفظ مسودتي)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPickerTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Linked Home Recipe Details Viewer Modal */}
        {viewingRecipe && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md" dir="rtl">
            <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 max-h-[85vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div>
                  <span className="text-[11px] text-amber-300 font-bold">وصفة من مكتبة أكلات المنزل</span>
                  <h3 className="text-lg font-black text-white font-['Tajawal'] mt-0.5">
                    {viewingRecipe.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingRecipe(null)}
                  className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs text-slate-400 flex-wrap">
                {viewingRecipe.durationMinutes && <span>⏱ المدة: {viewingRecipe.durationMinutes} دقيقة</span>}
                {viewingRecipe.servings && (
                  <span>👨‍👩‍👧‍👦 تكفي بالمطبخ: {viewingRecipe.servings} أفراد (لا تغير حصتك الشخصية)</span>
                )}
              </div>

              {viewingRecipe.ingredients.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-emerald-300">المكونات</h4>
                  <ul className="space-y-1 text-xs text-slate-200 bg-slate-950 rounded-2xl p-3 border border-slate-800">
                    {viewingRecipe.ingredients.map((ing, i) => (
                      <li key={i} className="flex justify-between">
                        <span>{ing.name}</span>
                        <span className="text-slate-400">{ing.quantity}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {viewingRecipe.steps.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-teal-300">طريقة التحضير</h4>
                  <ol className="space-y-1.5 text-xs text-slate-200 bg-slate-950 rounded-2xl p-3 border border-slate-800 list-decimal list-inside">
                    {viewingRecipe.steps.map((st, i) => (
                      <li key={i} className="leading-relaxed">{st}</li>
                    ))}
                  </ol>
                </div>
              )}

              {viewingRecipe.notes && (
                <div className="text-xs text-slate-300 bg-slate-950 rounded-2xl p-3 border border-slate-800">
                  <strong className="text-amber-300 block mb-1">ملاحظات الوصفة:</strong>
                  {viewingRecipe.notes}
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setViewingRecipe(null)}
                  className="px-5 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {confirmDeletePlan && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm" dir="rtl">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-sm w-full text-center space-y-4">
              <h3 className="text-base font-black text-white font-['Tajawal']">
                حذف النظام الغذائي "{confirmDeletePlan.name}"؟
              </h3>
              <p className="text-xs text-slate-400">
                سيتم حذف هذا النظام الغذائي وسجل متابعته المرتبط به، ولن تتأثر وصفات مكتبة المنزل.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await deleteNutritionPlan(confirmDeletePlan);
                    setConfirmDeletePlan(null);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                >
                  تأكيد الحذف
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeletePlan(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </SpaceShell>
    </HealthUIProvider>
  );
};
