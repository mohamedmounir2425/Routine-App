import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Alert, Button } from 'antd';
import { HealthUIProvider } from '../../../components/common/HealthUIProvider';
import {
  X,
  Sparkles,
  Check,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Copy,
  Search,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Clock,
  Layers,
  ArrowLeft,
  ArrowRight,
  Sliders,
} from 'lucide-react';
import {
  Routine,
  Exercise,
  MuscleCategory,
  WorkoutPlanSession,
  SessionExerciseItem,
} from '../../../types';
import { ensurePlanStructure } from '../../../db/healthPlanService';
import { workspaceStorage } from '../../../db/workspaceScope';
import { AddExerciseModal } from '../../exercises/components/AddExerciseModal';
import { ExerciseAnimation } from '../../../components/player/ExerciseAnimation';

const PLAN_DRAFT_KEY = 'health_plan_builder_draft_v1';

interface RoutineBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (routine: Routine) => void | Promise<void>;
  availableExercises: Exercise[];
  initialRoutine?: Routine | null;
  onCreateExercise?: (exercise: Exercise) => void | Promise<void>;
}

interface PlanBuilderDraft {
  step?: 1 | 2 | 3;
  name: string;
  description: string;
  goal: string;
  tag: string;
  painTrackingEnabled: boolean;
  sessions: WorkoutPlanSession[];
  activeSessionId: string;
}

const TAG_SUGGESTIONS = ['مخصص', 'صباحي', 'منزلي', 'علاج طبيعي', 'مرونة', 'جيم'];

const CATEGORY_CHIPS: { id: string; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'back', label: 'الظهر' },
  { id: 'core', label: 'الجذع' },
  { id: 'mobility', label: 'مرونة' },
  { id: 'neck', label: 'الرقبة' },
  { id: 'legs', label: 'الأرجل' },
];

function createSessionItemFromExercise(ex: Exercise | undefined, exerciseId: string): SessionExerciseItem {
  const mode: 'duration' | 'reps' = ex?.reps && (!ex.durationSeconds || ex.durationSeconds <= 0) ? 'reps' : 'duration';
  return {
    itemId: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    exerciseId,
    sets: ex?.sets && ex.sets > 0 ? ex.sets : 1,
    mode,
    reps: mode === 'reps' ? (ex?.reps || 10) : undefined,
    durationSeconds: mode === 'duration' ? (ex?.durationSeconds || 45) : undefined,
    holdSeconds: ex?.holdSeconds,
    restSeconds: ex?.restAfterSeconds ?? 15,
    sides: ex?.sides === 'each' ? 'each' : 'none',
    notes: '',
  };
}

export const RoutineBuilderModal: React.FC<RoutineBuilderModalProps> = ({
  isOpen,
  onClose,
  onSave,
  availableExercises,
  initialRoutine,
  onCreateExercise,
}) => {
  // Stepper state: 1: Basics, 2: Exercises & Sessions, 3: Review & Configure
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [stepError, setStepError] = useState<string | null>(null);

  // Form Fields
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [goal, setGoal] = useState('');
  const [tag, setTag] = useState('مخصص');
  const [painTrackingEnabled, setPainTrackingEnabled] = useState(false);
  const [sessions, setSessions] = useState<WorkoutPlanSession[]>([
    { id: 'session-1', name: 'الجلسة الرئيسية', estimatedMinutes: 10, items: [] },
  ]);
  const [activeSessionId, setActiveSessionId] = useState<string>('session-1');

  // UI helpers
  const [showOptionalMeta, setShowOptionalMeta] = useState(false);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isDirty, setIsDirty] = useState(false);
  const [isAddExerciseOpen, setIsAddExerciseOpen] = useState(false);
  const [showInlineQuickAdd, setShowInlineQuickAdd] = useState(false);
  const [quickExName, setQuickExName] = useState('');
  const [quickExCategory, setQuickExCategory] = useState<MuscleCategory>('back');
  const [quickExMode, setQuickExMode] = useState<'duration' | 'reps'>('duration');
  const [quickExValue, setQuickExValue] = useState<number>(45);
  const [quickExError, setQuickExError] = useState<string | null>(null);
  const [isCreatingQuick, setIsCreatingQuick] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const initializedFor = useRef<string | null>(null);
  const newRoutineId = useRef('');

  // Initialize from initialRoutine or draft
  useEffect(() => {
    if (!isOpen) {
      initializedFor.current = null;
      return;
    }
    // Updating the library (including inline exercise creation) must not reset the editor.
    const editorKey = initialRoutine?.id || 'new';
    if (initializedFor.current === editorKey) return;
    initializedFor.current = editorKey;
    newRoutineId.current = `custom-${crypto.randomUUID()}`;
    setStepError(null);

    if (initialRoutine) {
      const normalized = ensurePlanStructure(initialRoutine, availableExercises);
      setName(normalized.name || '');
      setDescription(normalized.description || '');
      setGoal(normalized.healthGoal || '');
      setTag(normalized.tag || 'مخصص');
      setPainTrackingEnabled(Boolean(normalized.painTrackingEnabled));
      const nextSessions =
        normalized.sessions && normalized.sessions.length > 0
          ? normalized.sessions.map((s) => ({
              ...s,
              items: s.items.map((it) => ({ ...it })),
            }))
          : [{ id: `${normalized.id}:session-1`, name: 'الجلسة الرئيسية', estimatedMinutes: 10, items: [] }];
      setSessions(nextSessions);
      setActiveSessionId(nextSessions[0].id);
      setShowOptionalMeta(Boolean(normalized.description || normalized.healthGoal || normalized.painTrackingEnabled));
      setStep(1);
      setStepError(null);
      setIsDirty(false);
      return;
    }

    // Check saved draft for new plan
    try {
      const rawDraft = workspaceStorage.getItem(PLAN_DRAFT_KEY);
      if (rawDraft) {
        const parsed = JSON.parse(rawDraft) as PlanBuilderDraft;
        if (parsed && Array.isArray(parsed.sessions) && parsed.sessions.length > 0) {
          setName(parsed.name || '');
          setDescription(parsed.description || '');
          setGoal(parsed.goal || '');
          setTag(parsed.tag || 'مخصص');
          setPainTrackingEnabled(Boolean(parsed.painTrackingEnabled));
          setSessions(parsed.sessions);
          setActiveSessionId(parsed.activeSessionId || parsed.sessions[0].id);
          setStep(parsed.step || 1);
          setStepError(null);
          setIsDirty(Boolean(parsed.name || parsed.sessions.some((s) => s.items.length > 0)));
          return;
        }
      }
    } catch {
      // ignore corrupted draft
    }

    const firstSessionId = `session-${Date.now()}`;
    setName('');
    setDescription('');
    setGoal('');
    setTag('مخصص');
    setPainTrackingEnabled(false);
    setSessions([{ id: firstSessionId, name: 'الجلسة الرئيسية', estimatedMinutes: 10, items: [] }]);
    setActiveSessionId(firstSessionId);
    setShowOptionalMeta(false);
    setExpandedItemId(null);
    setStep(1);
    setStepError(null);
    setIsDirty(false);
  }, [availableExercises, initialRoutine, isOpen]);

  // Persist draft when creating a new plan
  useEffect(() => {
    if (!isOpen || initialRoutine) return;
    const draft: PlanBuilderDraft = {
      step,
      name,
      description,
      goal,
      tag,
      painTrackingEnabled,
      sessions,
      activeSessionId,
    };
    try {
      workspaceStorage.setItem(PLAN_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore storage errors
    }
  }, [isOpen, initialRoutine, step, name, description, goal, tag, painTrackingEnabled, sessions, activeSessionId]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || sessions[0],
    [sessions, activeSessionId]
  );

  const totalItemsCount = useMemo(
    () => sessions.reduce((acc, s) => acc + s.items.length, 0),
    [sessions]
  );

  const totalEstimatedMinutes = useMemo(() => {
    let totalSec = 0;
    for (const s of sessions) {
      for (const item of s.items) {
        const sets = Math.max(1, item.sets || 1);
        const workSec =
          item.mode === 'reps'
            ? Math.max(15, (item.reps || 10) * 3)
            : Math.max(10, item.durationSeconds || 45);
        const restSec = Math.max(0, item.restSeconds ?? 15);
        totalSec += sets * (workSec + restSec);
      }
    }
    return Math.max(1, Math.round(totalSec / 60));
  }, [sessions]);

  const filteredExercises = useMemo(() => {
    return availableExercises.filter((ex) => {
      const matchesCat = selectedCategory === 'all' || ex.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return matchesCat;
      return (
        matchesCat &&
        (ex.arabicName.toLowerCase().includes(q) ||
          ex.name.toLowerCase().includes(q) ||
          (ex.targetMuscles || []).some((m) => m.toLowerCase().includes(q)))
      );
    });
  }, [availableExercises, selectedCategory, searchQuery]);

  if (!isOpen) return null;

  const updateActiveSessionItems = (updater: (items: SessionExerciseItem[]) => SessionExerciseItem[]) => {
    setIsDirty(true);
    setSessions((prev) =>
      prev.map((s) => (s.id === activeSession.id ? { ...s, items: updater(s.items) } : s))
    );
  };

  const addExerciseToSession = (exerciseId: string, exerciseObj?: Exercise) => {
    const ex = exerciseObj || availableExercises.find((e) => e.id === exerciseId);
    const newItem = createSessionItemFromExercise(ex, exerciseId);
    updateActiveSessionItems((items) => [...items, newItem]);
    setStepError(null);
  };

  const handleCreateQuickExercise = async () => {
    const trimmed = quickExName.trim();
    if (!trimmed) {
      setQuickExError('يرجى إدخال اسم التمرين أولاً.');
      return;
    }
    setQuickExError(null);
    setIsCreatingQuick(true);
    try {
      const newExId = `ex-custom-${Date.now()}`;
      const newEx: Exercise = {
        id: newExId,
        name: trimmed,
        arabicName: trimmed,
        category: quickExCategory,
        durationSeconds: quickExMode === 'duration' ? Math.max(5, quickExValue) : 45,
        reps: quickExMode === 'reps' ? Math.max(1, quickExValue) : undefined,
        sets: 1,
        restAfterSeconds: 15,
        description: '',
        instructions: [],
        targetMuscles: [],
        createdAt: new Date().toISOString(),
      };

      if (onCreateExercise) {
        await onCreateExercise(newEx);
      }
      addExerciseToSession(newExId, newEx);
      setQuickExName('');
      setQuickExValue(45);
      setShowInlineQuickAdd(false);
    } catch (err) {
      setQuickExError(err instanceof Error ? err.message : 'تعذر إضافة التمرين.');
    } finally {
      setIsCreatingQuick(false);
    }
  };

  const duplicateSessionItem = (item: SessionExerciseItem, index: number) => {
    const copy: SessionExerciseItem = {
      ...item,
      itemId: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    };
    updateActiveSessionItems((items) => {
      const next = [...items];
      next.splice(index + 1, 0, copy);
      return next;
    });
  };

  const removeSessionItem = (itemId: string) => {
    updateActiveSessionItems((items) => items.filter((it) => it.itemId !== itemId));
  };

  const moveSessionItem = (index: number, direction: 'up' | 'down') => {
    updateActiveSessionItems((items) => {
      const target = direction === 'up' ? index - 1 : index + 1;
      if (target < 0 || target >= items.length) return items;
      const next = [...items];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const updateSessionItem = (itemId: string, patch: Partial<SessionExerciseItem>) => {
    updateActiveSessionItems((items) =>
      items.map((it) => {
        if (it.itemId !== itemId) return it;
        const merged = { ...it, ...patch };
        if (patch.mode === 'reps') {
          merged.reps = merged.reps || 10;
          merged.durationSeconds = undefined;
        } else if (patch.mode === 'duration') {
          merged.durationSeconds = merged.durationSeconds || 45;
          merged.reps = undefined;
        }
        return merged;
      })
    );
  };

  const handleAddSession = () => {
    setIsDirty(true);
    const nextIdx = sessions.length + 1;
    const newSessionId = `session-${Date.now()}-${nextIdx}`;
    const updatedSessions =
      sessions.length === 1 && sessions[0].name === 'الجلسة الرئيسية'
        ? [{ ...sessions[0], name: 'الجلسة 1' }]
        : [...sessions];
    const nextSession: WorkoutPlanSession = {
      id: newSessionId,
      name: `الجلسة ${nextIdx}`,
      estimatedMinutes: 10,
      items: [],
    };
    setSessions([...updatedSessions, nextSession]);
    setActiveSessionId(newSessionId);
  };

  const handleRenameSession = (sessionId: string, newName: string) => {
    setIsDirty(true);
    setSessions((prev) => prev.map((s) => (s.id === sessionId ? { ...s, name: newName } : s)));
  };

  const handleRemoveSession = (sessionId: string) => {
    if (sessions.length <= 1) return;
    setIsDirty(true);
    const remaining = sessions.filter((s) => s.id !== sessionId);
    setSessions(remaining);
    if (activeSession.id === sessionId) {
      setActiveSessionId(remaining[0].id);
    }
  };

  const handleCloseWithCheck = () => {
    if (savingRef.current) return;
    if (isDirty) {
      const confirmed = window.confirm('لديك تعديلات غير محفوظة في الخطة. هل تريد إغلاق النافذة وتجاهل التعديلات؟');
      if (!confirmed) return;
    }
    if (!initialRoutine) {
      workspaceStorage.removeItem(PLAN_DRAFT_KEY);
    }
    onClose();
  };

  // Step Navigation & Validation
  const goToNextStep = () => {
    setStepError(null);
    if (step === 1) {
      if (!name.trim()) {
        setStepError('يرجى إدخال اسم الخطة للمتابعة.');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (totalItemsCount === 0) {
        setStepError('يرجى إضافة تمرين واحد على الأقل للخطة للمتابعة.');
        return;
      }
      setStep(3);
      return;
    }
  };

  const goToPreviousStep = () => {
    setStepError(null);
    if (step === 3) setStep(2);
    else if (step === 2) setStep(1);
  };

  const canNavigateToStep = (targetStep: 1 | 2 | 3): boolean => {
    if (targetStep === 1) return true;
    if (targetStep === 2) return Boolean(name.trim());
    if (targetStep === 3) return Boolean(name.trim()) && totalItemsCount > 0;
    return false;
  };

  const handleSave = async () => {
    if (savingRef.current || !name.trim() || totalItemsCount === 0) return;

    const routineId = initialRoutine?.id || newRoutineId.current;
    const cleanedSessions = sessions
      .map((s, idx) => ({
        ...s,
        name: s.name.trim() || `الجلسة ${idx + 1}`,
        items: s.items.map((it) => ({
          ...it,
          sets: Math.max(1, it.sets || 1),
          reps: it.mode === 'reps' ? Math.max(1, it.reps || 10) : undefined,
          durationSeconds: it.mode === 'duration' ? Math.max(5, it.durationSeconds || 45) : undefined,
          restSeconds: Math.max(0, it.restSeconds ?? 15),
        })),
      }))
      .filter((s) => s.items.length > 0);

    if (cleanedSessions.length === 0) return;

    const flatExerciseIds = cleanedSessions.flatMap((s) => s.items.map((it) => it.exerciseId));
    const cleanConfigs: { [id: string]: { durationSeconds: number; restAfterSeconds: number } } = {};
    for (const s of cleanedSessions) {
      for (const it of s.items) {
        if (!cleanConfigs[it.exerciseId]) {
          cleanConfigs[it.exerciseId] = {
            durationSeconds: it.durationSeconds || 45,
            restAfterSeconds: it.restSeconds ?? 15,
          };
        }
      }
    }

    const savedPlan: Routine = {
      ...(initialRoutine || {}),
      id: routineId,
      name: name.trim(),
      description: description.trim() || '',
      healthGoal: goal.trim() || undefined,
      exerciseIds: flatExerciseIds,
      totalEstimatedMinutes,
      level: initialRoutine?.level || 'gentle',
      tag: tag.trim() || 'مخصص',
      isCustom: true,
      painTrackingEnabled,
      customExerciseConfigs: cleanConfigs,
      sessions: cleanedSessions,
      updatedAt: new Date().toISOString(),
    };

    savingRef.current = true;
    setIsSaving(true);
    setStepError(null);
    try {
      await onSave(savedPlan);
      if (!initialRoutine) workspaceStorage.removeItem(PLAN_DRAFT_KEY);
      setIsDirty(false);
      onClose();
    } catch (error) {
      setStepError(error instanceof Error ? error.message : 'تعذر حفظ الخطة. تعديلاتك موجودة، حاول مرة أخرى.');
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleInlineCreateExercise = async (newExData: Omit<Exercise, 'id' | 'createdAt'>) => {
    const newExercise: Exercise = {
      ...newExData,
      id: `custom-ex-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    if (onCreateExercise) {
      await onCreateExercise(newExercise);
    }
    addExerciseToSession(newExercise.id, newExercise);
    setIsAddExerciseOpen(false);
  };

  const stepsMeta = [
    { id: 1 as const, title: 'الأساسيات' },
    { id: 2 as const, title: 'التمارين والجلسات' },
    { id: 3 as const, title: 'الضبط والمراجعة' },
  ];

  return (
    <HealthUIProvider>
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md overflow-y-auto animate-fadeIn"
      dir="rtl"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto text-right">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800/80 flex items-center justify-between bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-white font-['Tajawal']">
                {initialRoutine ? 'تعديل الخطة الرياضية' : 'إنشاء خطة تمارين جديدة'}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                خطوات واضحة وبسيطة لتصميم خطتك وجلساتك بكل سهولة
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseWithCheck}
            className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Minimal Stepper Bar */}
        <div className="flex items-center justify-between border-b border-slate-800/80 px-4 sm:px-6 py-2.5 bg-slate-950/60">
          <div className="flex items-center gap-2 sm:gap-3 w-full">
            {stepsMeta.map((s, idx) => {
              const isCurrent = s.id === step;
              const isPast = s.id < step;
              const reachable = canNavigateToStep(s.id);
              return (
                <React.Fragment key={s.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (reachable) {
                        setStepError(null);
                        setStep(s.id);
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

                  {idx < stepsMeta.length - 1 && (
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
        {stepError && (
          <div className="mx-4 sm:mx-6 mt-3"><Alert type="error" showIcon title={stepError} /></div>
        )}

        {/* Stepper Body Container */}
        <fieldset disabled={isSaving} className="p-4 sm:p-6 overflow-y-auto flex-1 custom-scrollbar space-y-4 min-w-0 border-0 m-0">
          {/* ================= STAGE 1: BASICS ================= */}
          {step === 1 && (
            <div className="space-y-4 animate-fadeIn">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  اسم الخطة *
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder="مثال: روتين الصباح، تقوية الظهر، لياقة عامة..."
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setStepError(null);
                    setIsDirty(true);
                  }}
                  className={`w-full bg-slate-950 border rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none transition-colors ${
                    stepError && !name.trim()
                      ? 'border-rose-500 ring-1 ring-rose-500/30'
                      : 'border-slate-800 focus:border-emerald-500'
                  }`}
                />
              </div>

              {/* Tag as Chips + Custom Input */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  تصنيف الخطة (الوسم)
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {TAG_SUGGESTIONS.map((sugg) => (
                    <button
                      key={sugg}
                      type="button"
                      onClick={() => {
                        setTag(sugg);
                        setIsDirty(true);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        tag === sugg
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                          : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      {sugg}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  placeholder="أو اكتب وسماً مخصصاً..."
                  value={tag}
                  onChange={(e) => {
                    setTag(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Progressive Disclosure: Optional Details */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowOptionalMeta((prev) => !prev)}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs font-bold text-slate-300 hover:text-white transition-colors"
                >
                  <span>تفاصيل إضافية وتتبع الألم (اختياري)</span>
                  {showOptionalMeta ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>

                {showOptionalMeta && (
                  <div className="space-y-3 mt-3 pt-3 border-t border-slate-800/80 animate-fadeIn">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1.5">
                        الهدف من الخطة (اختياري)
                      </label>
                      <input
                        type="text"
                        placeholder="مثال: زيادة المرونة، تقوية عضلات الجذع، تفريغ الضغط..."
                        value={goal}
                        onChange={(e) => {
                          setGoal(e.target.value);
                          setIsDirty(true);
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1.5">
                        وصف وملاحظات عامة (اختياري)
                      </label>
                      <textarea
                        rows={2}
                        placeholder="أي إرشادات أو ملاحظات تود تذكرها قبل أداء التمارين..."
                        value={description}
                        onChange={(e) => {
                          setDescription(e.target.value);
                          setIsDirty(true);
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800">
                      <div>
                        <div className="text-xs font-bold text-slate-200">تفعيل متابعة الألم بعد التمرين</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          مفيد لخطط التأهيل والعلاج الطبيعي لمتابعة تحسن الظهر أو المفاصل
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={painTrackingEnabled}
                        onChange={(e) => {
                          setPainTrackingEnabled(e.target.checked);
                          setIsDirty(true);
                        }}
                        className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= STAGE 2: EXERCISES & SESSIONS ================= */}
          {step === 2 && (
            <div className="space-y-4 animate-fadeIn">
              {/* Sessions Bar */}
              <div className="space-y-2 p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                    <Layers className="w-4 h-4 text-emerald-400" />
                    <span>جلسات الخطة ({sessions.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddSession}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold flex items-center gap-1 transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    <span>إضافة جلسة أخرى</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {sessions.map((s, idx) => {
                    const isActive = s.id === activeSession.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setActiveSessionId(s.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 border transition-all ${
                          isActive
                            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        <span>{s.name || `الجلسة ${idx + 1}`}</span>
                        <span className="px-1.5 py-0.2 rounded-full bg-slate-950/80 text-[10px]">
                          {s.items.length}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {sessions.length > 1 && (
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-800/70">
                    <span className="text-[11px] text-slate-400 shrink-0">اسم الجلسة المحددة:</span>
                    <input
                      type="text"
                      value={activeSession.name}
                      onChange={(e) => handleRenameSession(activeSession.id, e.target.value)}
                      className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1 text-xs text-white focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveSession(activeSession.id)}
                      className="p-1 text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
                      title="حذف هذه الجلسة"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Selected exercises in active session */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-bold text-slate-200">
                    التمارين المضافة إلى {sessions.length > 1 ? activeSession.name : 'الخطة'} ({activeSession.items.length})
                  </div>
                  <span className="text-[11px] text-slate-400">
                    اضغط + بالأسفل لإضافة المزيد
                  </span>
                </div>

                {activeSession.items.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-slate-950/40 border border-dashed border-slate-800 text-center text-xs text-slate-400">
                    لم تختر أي تمرين في هذه الجلسة بعد. تصفح مكتبة التمارين بالأسفل وأضف ما يناسبك.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1 custom-scrollbar">
                    {activeSession.items.map((item, index) => {
                      const ex = availableExercises.find((e) => e.id === item.exerciseId);
                      return (
                        <div
                          key={item.itemId}
                          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200"
                        >
                          <span className="w-4 h-4 rounded-full bg-slate-800 text-emerald-400 text-[10px] font-black flex items-center justify-center">
                            {index + 1}
                          </span>
                          <span className="font-bold">{ex?.arabicName || item.exerciseId}</span>
                          <button
                            type="button"
                            onClick={() => removeSessionItem(item.itemId)}
                            className="text-slate-500 hover:text-rose-400 mr-1"
                            title="إزالة"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Exercise Library Picker */}
              <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-300">
                    مكتبة التمارين المتاحة
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowInlineQuickAdd((prev) => !prev)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-all ${
                        showInlineQuickAdd
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      }`}
                    >
                      <Plus className="w-3 h-3" />
                      <span>{showInlineQuickAdd ? 'إلغاء السريع' : 'إنشاء تمرين سريع'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsAddExerciseOpen(true)}
                      className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 text-[11px] transition-colors"
                      title="فتح نافذة إضافة تمرين مفصل بالتعليمات"
                    >
                      <span>مفصل…</span>
                    </button>
                  </div>
                </div>

                {/* Inline Quick Exercise Creator */}
                {showInlineQuickAdd && (
                  <div className="p-3.5 rounded-2xl bg-slate-950/90 border border-emerald-500/30 space-y-3">
                    <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>إضافة تمرين سريع إلى {activeSession.name}:</span>
                    </div>

                    {quickExError && (
                      <p className="text-[11px] text-rose-400">{quickExError}</p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="اسم التمرين (مثلاً: إطالة عضلة الكمثرية)"
                        value={quickExName}
                        onChange={(e) => setQuickExName(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                      />

                      <select
                        value={quickExCategory}
                        onChange={(e) => setQuickExCategory(e.target.value as MuscleCategory)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                      >
                        <option value="back">الظهر (Back)</option>
                        <option value="core">الجذع (Core)</option>
                        <option value="mobility">المرونة (Mobility)</option>
                        <option value="neck">الرقبة (Neck)</option>
                        <option value="legs">الأرجل (Legs)</option>
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                      <div className="flex items-center gap-2">
                        <select
                          value={quickExMode}
                          onChange={(e) => setQuickExMode(e.target.value as 'duration' | 'reps')}
                          className="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1 text-xs text-white"
                        >
                          <option value="duration">ثوانٍ (عداد وقت)</option>
                          <option value="reps">تكرارات (عدات)</option>
                        </select>
                        <input
                          type="number"
                          min={1}
                          max={300}
                          value={quickExValue}
                          onChange={(e) => setQuickExValue(Math.max(1, parseInt(e.target.value) || 1))}
                          className="w-16 bg-slate-900 border border-slate-800 rounded-xl px-2 py-1 text-xs text-white text-center"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={isCreatingQuick}
                        onClick={handleCreateQuickExercise}
                        className="px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1 shadow-sm transition-all"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                        <span>{isCreatingQuick ? 'جارٍ الإضافة…' : 'إضافة للجلسة فوراً'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Search & Category Filter Chips */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="ابحث عن تمرين بالاسم أو العضلة المستهدفة..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-8 pl-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="flex items-center gap-1 overflow-x-auto pb-1">
                    {CATEGORY_CHIPS.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 transition-all ${
                          selectedCategory === cat.id
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Exercises Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1 custom-scrollbar">
                  {filteredExercises.map((ex) => {
                    const countInSession = activeSession.items.filter((it) => it.exerciseId === ex.id).length;
                    return (
                      <div
                        key={ex.id}
                        className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 flex items-center justify-between gap-2.5 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-lg bg-slate-900 border border-slate-800 overflow-hidden flex items-center justify-center shrink-0">
                            <ExerciseAnimation
                              exercise={ex}
                              slug={ex.animationSlug || ex.id}
                              category={ex.category}
                              staticPreview
                              showAttribution={false}
                              className="w-full h-full"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{ex.arabicName}</div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {ex.reps ? `${ex.reps} عدات` : `${ex.durationSeconds || 45} ث`}
                              {countInSession > 0 ? ` • مضاف (${countInSession})` : ''}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => addExerciseToSession(ex.id, ex)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 text-xs font-bold flex items-center gap-1 shrink-0 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{countInSession > 0 ? 'إضافة أخرى' : 'إضافة'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================= STAGE 3: REVIEW & CONFIGURE ================= */}
          {step === 3 && (
            <div className="space-y-4 animate-fadeIn">
              {/* Summary Overview Card */}
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                    <Layers className="w-4 h-4 text-indigo-400" />
                    <span>الجلسات:</span>
                    <strong className="text-indigo-400">{sessions.length}</strong>
                  </div>
                  <div className="w-px h-4 bg-slate-800" />
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                    <Dumbbell className="w-4 h-4 text-emerald-400" />
                    <span>إجمالي التمارين:</span>
                    <strong className="text-emerald-400">{totalItemsCount}</strong>
                  </div>
                  <div className="w-px h-4 bg-slate-800" />
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                    <Clock className="w-4 h-4 text-teal-400" />
                    <span>المدة التقريبية:</span>
                    <strong className="text-teal-400">~{totalEstimatedMinutes} د</strong>
                  </div>
                </div>
              </div>

              {/* Sessions Switcher (if multi-session) */}
              {sessions.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {sessions.map((s, idx) => {
                    const isActive = s.id === activeSession.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setActiveSessionId(s.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border shrink-0 transition-all ${
                          isActive
                            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        <span>{s.name || `الجلسة ${idx + 1}`}</span>
                        <span className="px-1.5 py-0.2 rounded-full bg-slate-900 text-[10px]">
                          {s.items.length}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Per-Exercise Configuration Cards */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                  <span>ضبط تمارين {sessions.length > 1 ? activeSession.name : 'الخطة'}</span>
                  <span className="text-[11px] text-slate-400">المجموعات، العداد/الوقت، والراحة</span>
                </div>

                <div className="space-y-2 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
                  {activeSession.items.map((item, index) => {
                    const ex = availableExercises.find((e) => e.id === item.exerciseId);
                    const isExpanded = expandedItemId === item.itemId;

                    return (
                      <div
                        key={item.itemId}
                        className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 h-5 rounded-lg bg-slate-800 text-emerald-400 text-[11px] font-black flex items-center justify-center shrink-0">
                              {index + 1}
                            </span>
                            <div className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 overflow-hidden flex items-center justify-center shrink-0">
                              <ExerciseAnimation
                                exercise={ex}
                                slug={ex?.animationSlug || item.exerciseId}
                                category={ex?.category}
                                staticPreview
                                showAttribution={false}
                                className="w-full h-full"
                              />
                            </div>
                            <div className="text-xs font-bold text-white truncate">
                              {ex?.arabicName || item.exerciseId}
                            </div>
                          </div>

                          {/* Quick Controls: Sets, Mode, Value, Rest */}
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Sets */}
                            <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded-xl border border-slate-800">
                              <span className="text-[10px] text-slate-400">مجموعات:</span>
                              <input
                                type="number"
                                min={1}
                                max={20}
                                value={item.sets || 1}
                                onChange={(e) =>
                                  updateSessionItem(item.itemId, {
                                    sets: Math.max(1, parseInt(e.target.value, 10) || 1),
                                  })
                                }
                                className="w-9 bg-slate-950 text-indigo-400 text-xs font-bold text-center rounded border border-slate-700 py-0.5"
                              />
                            </div>

                            {/* Mode Segmented Switch */}
                            <div className="flex items-center rounded-xl bg-slate-900 p-0.5 border border-slate-800">
                              <button
                                type="button"
                                onClick={() => updateSessionItem(item.itemId, { mode: 'duration' })}
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                                  item.mode === 'duration'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                زمن (ث)
                              </button>
                              <button
                                type="button"
                                onClick={() => updateSessionItem(item.itemId, { mode: 'reps' })}
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                                  item.mode === 'reps'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                عدات
                              </button>
                            </div>

                            {/* Value input */}
                            {item.mode === 'reps' ? (
                              <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded-xl border border-slate-800">
                                <input
                                  type="number"
                                  min={1}
                                  max={200}
                                  value={item.reps ?? 10}
                                  onChange={(e) =>
                                    updateSessionItem(item.itemId, {
                                      reps: Math.max(1, parseInt(e.target.value, 10) || 10),
                                    })
                                  }
                                  className="w-11 bg-slate-950 text-emerald-400 text-xs font-bold text-center rounded border border-slate-700 py-0.5"
                                />
                                <span className="text-[10px] text-slate-400">عدة</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded-xl border border-slate-800">
                                <input
                                  type="number"
                                  min={5}
                                  max={600}
                                  step={5}
                                  value={item.durationSeconds ?? 45}
                                  onChange={(e) =>
                                    updateSessionItem(item.itemId, {
                                      durationSeconds: Math.max(5, parseInt(e.target.value, 10) || 45),
                                    })
                                  }
                                  className="w-11 bg-slate-950 text-emerald-400 text-xs font-bold text-center rounded border border-slate-700 py-0.5"
                                />
                                <span className="text-[10px] text-slate-400">ث</span>
                              </div>
                            )}

                            {/* Rest Input */}
                            <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded-xl border border-slate-800">
                              <span className="text-[10px] text-slate-400">راحة:</span>
                              <input
                                type="number"
                                min={0}
                                max={300}
                                step={5}
                                value={item.restSeconds ?? 15}
                                onChange={(e) =>
                                  updateSessionItem(item.itemId, {
                                    restSeconds: Math.max(0, parseInt(e.target.value, 10) || 0),
                                  })
                                }
                                className="w-10 bg-slate-950 text-teal-400 text-xs font-bold text-center rounded border border-slate-700 py-0.5"
                              />
                              <span className="text-[10px] text-slate-400">ث</span>
                            </div>

                            {/* Actions */}
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setExpandedItemId(isExpanded ? null : item.itemId)}
                                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
                                title="خيارات إضافية"
                              >
                                <Sliders className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => duplicateSessionItem(item, index)}
                                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-emerald-400"
                                title="تكرار التمرين"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={index === 0}
                                onClick={() => moveSessionItem(index, 'up')}
                                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white disabled:opacity-30"
                                title="لأعلى"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={index === activeSession.items.length - 1}
                                onClick={() => moveSessionItem(index, 'down')}
                                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white disabled:opacity-30"
                                title="لأسفل"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeSessionItem(item.itemId)}
                                className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500 hover:text-white"
                                title="حذف"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Expanded details: Notes and Sides */}
                        {isExpanded && (
                          <div className="pt-2 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <div className="sm:col-span-2">
                              <input
                                type="text"
                                placeholder="ملاحظة خاصة بهذا التمرين داخل الجلسة..."
                                value={item.notes || ''}
                                onChange={(e) => updateSessionItem(item.itemId, { notes: e.target.value })}
                                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-slate-400 shrink-0">الجانب:</span>
                              <select
                                value={item.sides || 'none'}
                                onChange={(e) =>
                                  updateSessionItem(item.itemId, {
                                    sides: e.target.value as 'none' | 'each',
                                  })
                                }
                                className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                              >
                                <option value="none">عادي / موحد</option>
                                <option value="each">جانبين (يمين ويسار)</option>
                              </select>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </fieldset>

        {/* Modal Sticky Footer with Step Navigation */}
        <div className="p-4 sm:p-5 border-t border-slate-800/80 bg-slate-950/60 flex items-center justify-between gap-3">
          {step === 1 ? (
            <button
              type="button"
              onClick={handleCloseWithCheck}
              className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 font-bold text-xs transition-colors cursor-pointer"
            >
              إلغاء
            </button>
          ) : (
            <button
              type="button"
              onClick={goToPreviousStep}
              className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>السابق</span>
            </button>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={goToNextStep}
              className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition-colors flex items-center gap-1.5 shadow-lg shadow-emerald-500/20 cursor-pointer"
            >
              <span>التالي</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          ) : (
            <Button
              type="primary"
              loading={isSaving}
              disabled={!name.trim() || totalItemsCount === 0}
              onClick={handleSave}
              icon={<Check className="w-4 h-4" />}
            >
              {isSaving ? 'جارٍ حفظ الخطة' : initialRoutine ? 'حفظ تعديلات الخطة' : 'حفظ الخطة'}
            </Button>
          )}
        </div>
      </div>

      {/* Inline AddExerciseModal so user never loses plan draft */}
      <AddExerciseModal
        isOpen={isAddExerciseOpen}
        onClose={() => setIsAddExerciseOpen(false)}
        onAddExercise={handleInlineCreateExercise}
      />
    </div>
    </HealthUIProvider>
  );
};
