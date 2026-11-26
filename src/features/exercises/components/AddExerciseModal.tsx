import React, { useRef, useState } from 'react';
import { Alert, Button } from 'antd';
import { HealthUIProvider } from '../../../components/common/HealthUIProvider';
import { X, ChevronDown, ChevronUp, Plus, Clock, Dumbbell } from 'lucide-react';
import { Exercise, MuscleCategory } from '../../../types';

interface AddExerciseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddExercise: (newEx: Omit<Exercise, 'id' | 'createdAt'>) => void | Promise<void>;
}

const CATEGORY_OPTIONS: { id: MuscleCategory; label: string }[] = [
  { id: 'back', label: 'الظهر' },
  { id: 'core', label: 'الجذع' },
  { id: 'mobility', label: 'مرونة وإطالة' },
  { id: 'neck', label: 'الرقبة' },
  { id: 'legs', label: 'الأرجل' },
];

export const AddExerciseModal: React.FC<AddExerciseModalProps> = ({
  isOpen,
  onClose,
  onAddExercise,
}) => {
  const [primaryName, setPrimaryName] = useState('');
  const [secondaryName, setSecondaryName] = useState('');
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);
  const [newCategory, setNewCategory] = useState<MuscleCategory>('back');
  const [defaultMode, setDefaultMode] = useState<'duration' | 'reps'>('duration');
  const [newDuration, setNewDuration] = useState(45);
  const [newReps, setNewReps] = useState(10);
  const [newRest, setNewRest] = useState(15);
  const [newDesc, setNewDesc] = useState('');
  const [newInstructions, setNewInstructions] = useState('');
  const [newPrecautions, setNewPrecautions] = useState('');
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const savingRef = useRef(false);

  if (!isOpen) return null;

  const isNameEmpty = !primaryName.trim();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    setHasSubmitted(true);

    const trimmed = primaryName.trim();
    if (!trimmed) return;

    const alt = secondaryName.trim();
    const categoryMuscleMap: Record<MuscleCategory, string> = {
      back: 'الظهر',
      core: 'الجذع',
      mobility: 'المرونة والمفاصل',
      neck: 'الرقبة وأعلى الظهر',
      legs: 'الأرجل والجزء السفلي',
    };

    savingRef.current = true;
    setIsSaving(true);
    setSaveError(null);
    try {
    await onAddExercise({
      arabicName: trimmed,
      name: alt || trimmed,
      category: newCategory,
      durationSeconds: defaultMode === 'duration' ? (Number(newDuration) || 45) : 0,
      reps: defaultMode === 'reps' ? (Number(newReps) || 10) : undefined,
      restAfterSeconds: Number.isFinite(newRest) ? Math.max(0, newRest) : 15,
      description: newDesc.trim() || 'تمرين مخصص',
      instructions: newInstructions
        .split('\n')
        .map((i) => i.trim())
        .filter(Boolean),
      precautions: newPrecautions
        .split('\n')
        .map((i) => i.trim())
        .filter(Boolean),
      targetMuscles: [categoryMuscleMap[newCategory] || 'عضلات الجسم'],
      videoUrl: newVideoUrl.trim() || undefined,
      isFavorite: true,
    });

    onClose();
    setPrimaryName('');
    setSecondaryName('');
    setNewDesc('');
    setNewInstructions('');
    setNewPrecautions('');
    setNewVideoUrl('');
    setShowOptionalDetails(false);
    setHasSubmitted(false);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'تعذر حفظ التمرين. حاول مرة أخرى.');
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  return (
    <HealthUIProvider>
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md overflow-y-auto animate-fadeIn"
      dir="rtl"
    >
      <div className="relative w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden my-auto text-right">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800/80 flex items-center justify-between bg-slate-950/40">
          <div>
            <h3 className="text-base sm:text-lg font-black text-white font-['Tajawal'] flex items-center gap-2">
              <Plus className="w-4 h-4 text-emerald-400" />
              <span>إضافة تمرين جديد</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              يكفي كتابة اسم التمرين، ويمكنك إضافة تفاصيل إضافية اختيارياً
            </p>
          </div>
          <button
            type="button"
            onClick={() => { if (!savingRef.current) onClose(); }}
            className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 custom-scrollbar">
          {saveError && <Alert type="error" showIcon title={saveError} />}
          <fieldset disabled={isSaving} className="border-0 p-0 m-0 min-w-0 space-y-4">
          {/* Exercise Name */}
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              اسم التمرين *
            </label>
            <input
              type="text"
              autoFocus
              placeholder="مثال: إطالة أوتار الركبة، Bird Dog..."
              value={primaryName}
              onChange={(e) => {
                setPrimaryName(e.target.value);
                if (hasSubmitted) setHasSubmitted(false);
              }}
              className={`w-full bg-slate-950 border rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none transition-colors ${
                hasSubmitted && isNameEmpty
                  ? 'border-rose-500 focus:border-rose-500 ring-1 ring-rose-500/30'
                  : 'border-slate-800 focus:border-emerald-500'
              }`}
            />
            {hasSubmitted && isNameEmpty && (
              <p className="text-[11px] text-rose-400 mt-1 font-medium">
                يرجى إدخال اسم التمرين للمتابعة
              </p>
            )}
          </div>

          {/* Category as Segmented Chips */}
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              التصنيف الأساسي
            </label>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_OPTIONS.map((cat) => {
                const isSelected = newCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setNewCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      isSelected
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 shadow-sm'
                        : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mode Switcher (Duration vs Reps) as Segmented Control */}
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              طريقة قياس التمرين الافتراضية
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800">
              <button
                type="button"
                onClick={() => setDefaultMode('duration')}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  defaultMode === 'duration'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>مدة بالثواني (ثبات)</span>
              </button>
              <button
                type="button"
                onClick={() => setDefaultMode('reps')}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  defaultMode === 'reps'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Dumbbell className="w-3.5 h-3.5" />
                <span>تكرارات (عدات)</span>
              </button>
            </div>
          </div>

          {/* Target Value & Rest: Max 2 side-by-side */}
          <div className="grid grid-cols-2 gap-3">
            {defaultMode === 'duration' ? (
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  المدة الافتراضية (ثانية)
                </label>
                <input
                  type="number"
                  min="5"
                  max="600"
                  step="5"
                  value={newDuration}
                  onChange={(e) => setNewDuration(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  العدات الافتراضية
                </label>
                <input
                  type="number"
                  min="1"
                  max="200"
                  value={newReps}
                  onChange={(e) => setNewReps(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                الراحة بعدها (ثانية)
              </label>
              <input
                type="number"
                min="0"
                max="300"
                step="5"
                value={newRest}
                onChange={(e) => setNewRest(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Progressive Disclosure: Optional Details */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowOptionalDetails((v) => !v)}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs font-bold text-slate-300 hover:text-white transition-colors"
            >
              <span>تفاصيل إضافية وفيديو (اختياري)</span>
              {showOptionalDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showOptionalDetails && (
              <div className="space-y-3.5 mt-3 pt-3 border-t border-slate-800/80 animate-fadeIn">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    الاسم بالإنجليزية (اختياري)
                  </label>
                  <input
                    type="text"
                    placeholder="Hamstring Stretch..."
                    value={secondaryName}
                    onChange={(e) => setSecondaryName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    وصف مختصر (اختياري)
                  </label>
                  <input
                    type="text"
                    placeholder="وصف سريع للتمرين أو الهدف منه..."
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    خطوات الأداء (اختياري — كل سطر خطوة)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="الخطوة الأولى...&#10;الخطوة الثانية..."
                    value={newInstructions}
                    onChange={(e) => setNewInstructions(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    إرشادات ومحاذير (اختياري)
                  </label>
                  <input
                    type="text"
                    placeholder="مثال: تجنب تقويس أسفل الظهر..."
                    value={newPrecautions}
                    onChange={(e) => setNewPrecautions(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    رابط فيديو توضيحي (اختياري)
                  </label>
                  <input
                    type="url"
                    placeholder="https://www.youtube.com/watch?v=..."
                    value={newVideoUrl}
                    onChange={(e) => setNewVideoUrl(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Sticky / Fixed Footer Actions */}
          <div className="pt-3 border-t border-slate-800/80 flex items-center gap-3">
            <Button
              type="primary"
              htmlType="submit"
              loading={isSaving}
              className="flex-1"
            >
              حفظ التمرين
            </Button>
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-colors cursor-pointer"
            >
              إلغاء
            </button>
          </div>
          </fieldset>
        </form>
      </div>
    </div>
    </HealthUIProvider>
  );
};
