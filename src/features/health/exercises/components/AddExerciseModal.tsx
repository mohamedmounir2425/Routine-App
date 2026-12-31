import { useEffect, useState } from 'react';
import { Dumbbell, FileText, Minus, Plus, Settings2, Video } from 'lucide-react';
import { toast } from 'sonner';
import type { Exercise, MuscleCategory } from '../../../../types';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../../components/ui/ResponsiveOverlay';
import {
  FormFocusSection,
  FormSectionLauncher,
  FormSegmentedControl,
  FormSelectPicker,
  FormSummaryPill,
  useFormFocusSection,
} from '../../../../components/ui/form-primitives';
import { ExerciseAnimation } from '../../player/components/ExerciseAnimation';

const CATEGORY_OPTIONS = [
  { value: 'back', label: 'ظهر' },
  { value: 'core', label: 'جذع وبطن' },
  { value: 'mobility', label: 'مرونة وحركة' },
  { value: 'neck', label: 'رقبة وأعلى الظهر' },
  { value: 'legs', label: 'أرجل' },
];

export function AddExerciseModal({
  isOpen,
  onClose,
  onAddExercise,
  prefill,
}: {
  isOpen: boolean;
  onClose: () => void;
  onAddExercise: (draft: Omit<Exercise, 'id' | 'createdAt'>) => void | Promise<unknown>;
  prefill?: Partial<Omit<Exercise, 'id' | 'createdAt'>> | null;
}) {
  const [name, setName] = useState('');
  const [english, setEnglish] = useState('');
  const [category, setCategory] = useState<MuscleCategory>('mobility');
  const [mode, setMode] = useState<'time' | 'reps'>('time');
  const [duration, setDuration] = useState(60);
  const [reps, setReps] = useState(10);
  const [rest, setRest] = useState(15);
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [video, setVideo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [nameError, setNameError] = useState('');
  const [discardOpen, setDiscardOpen] = useState(false);

  const focus = useFormFocusSection<'config' | 'text' | 'video'>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(prefill?.arabicName ?? '');
    setEnglish(prefill?.name ?? '');
    setCategory(prefill?.category ?? 'mobility');
    setMode(prefill?.reps ? 'reps' : 'time');
    setDuration(prefill?.durationSeconds ?? 60);
    setReps(prefill?.reps ?? 10);
    setRest(prefill?.restAfterSeconds ?? 15);
    setDescription(prefill?.description ?? '');
    setInstructions(prefill?.instructions?.join('\n') ?? '');
    setVideo(prefill?.videoUrl ?? '');
    setError('');
    setNameError('');
    focus.closeSection();
  }, [isOpen, prefill]);

  const dirty = Boolean(name.trim() || description.trim() || instructions.trim() || video.trim());

  const requestClose = () => {
    if (!dirty) onClose();
    else setDiscardOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) {
      setNameError('أدخل اسم التمرين بالعربية');
      return;
    }
    setBusy(true);
    setError('');
    setNameError('');
    try {
      await onAddExercise({
        name: english.trim() || name.trim(),
        arabicName: name.trim(),
        category,
        durationSeconds: mode === 'time' ? Math.max(1, duration) : 45,
        reps: mode === 'reps' ? Math.max(1, reps) : undefined,
        restAfterSeconds: Math.max(0, rest),
        description: description.trim(),
        instructions: instructions
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        targetMuscles: prefill?.targetMuscles ?? [],
        videoUrl: video.trim() || undefined,
        gifUrl: prefill?.gifUrl,
        thumbnailUrl: prefill?.thumbnailUrl,
        mediaId: prefill?.mediaId,
        datasetId: prefill?.datasetId,
        isFavorite: false,
      });
      toast.success(prefill ? 'تم استيراد التمرين لمكتبتك ✓' : 'تم حفظ التمرين ✓');
      onClose();
    } catch {
      setError('تعذر حفظ التمرين. مسودتك ما زالت موجودة.');
    } finally {
      setBusy(false);
    }
  };

  const hasText = Boolean(description.trim() || instructions.trim());
  const hasVideo = Boolean(video.trim());
  const showConfig = Boolean(prefill) || focus.activeSection === 'config' || category !== 'mobility' || mode !== 'time' || duration !== 60 || rest !== 15;
  const showText = hasText || focus.activeSection === 'text';
  const showVideo = hasVideo || focus.activeSection === 'video';

  const launcherItems = [
    ...(!showConfig
      ? [{ key: 'config', label: 'الإعدادات والتصنيف', icon: <Settings2 />, onClick: () => focus.openSection('config') }]
      : []),
    ...(!showText
      ? [{ key: 'text', label: 'الوصف والخطوات', icon: <FileText />, onClick: () => focus.openSection('text') }]
      : []),
    ...(!showVideo
      ? [{ key: 'video', label: 'رابط الفيديو', icon: <Video />, onClick: () => focus.openSection('video') }]
      : []),
  ];

  const categoryLabel = CATEGORY_OPTIONS.find((c) => c.value === category)?.label ?? category;

  return (
    <>
      <ResponsiveOverlay
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) requestClose();
        }}
        kind="form"
        title={prefill ? 'استيراد تمرين وتسميته' : 'إضافة تمرين'}
        description={prefill ? 'اختر اسمًا عربيًا واضحًا واحفظه في مكتبتك.' : 'اسم التمرين يكفي. أضف التفاصيل عند الحاجة.'}
        icon={
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-space-soft text-space-text">
            <Dumbbell className="size-5" />
          </span>
        }
        desktopClassName="max-w-lg"
        footer={
          <button
            type="submit"
            form="health-add-exercise-form"
            disabled={busy}
            className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed min-h-11 w-full cursor-pointer rounded-xl text-sm font-black shadow-xs"
          >
            {busy ? 'جارٍ الحفظ…' : prefill ? 'استيراد وحفظ التمرين' : 'حفظ التمرين'}
          </button>
        }
      >
        <form
          id="health-add-exercise-form"
          className="flex flex-col gap-4 pb-2 [&>*]:shrink-0"
          onSubmit={handleSubmit}
        >
          {error && (
            <p role="alert" className="rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-xs font-bold text-danger-text">
              {error}
            </p>
          )}

          {prefill?.gifUrl && (
            <div className="flex shrink-0 items-center gap-3 overflow-hidden rounded-2xl border border-border-default bg-bg-subtle p-2.5">
              <div className="size-20 shrink-0 overflow-hidden rounded-xl bg-bg-surface">
                <ExerciseAnimation
                  exercise={{
                    id: prefill.datasetId ?? 'preview',
                    name: prefill.name ?? '',
                    arabicName: name || prefill.name || '',
                    category,
                    durationSeconds: duration,
                    restAfterSeconds: rest,
                    description: '',
                    instructions: [],
                    targetMuscles: prefill.targetMuscles ?? [],
                    gifUrl: prefill.gifUrl,
                    thumbnailUrl: prefill.thumbnailUrl,
                    datasetId: prefill.datasetId,
                    createdAt: '',
                  }}
                  className="h-full w-full border-0 rounded-none"
                />
              </div>
              <div className="min-w-0 flex-1">
                <span className="inline-block rounded-full bg-space-soft px-2 py-0.5 text-[10px] font-bold text-space-text">
                  معاينة الحركة
                </span>
                <p className="mt-1 truncate text-xs font-bold text-text-primary">{prefill.name}</p>
                {prefill.targetMuscles && prefill.targetMuscles.length > 0 && (
                  <p className="truncate text-[11px] text-text-muted">
                    {prefill.targetMuscles.join(' · ')}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="ex-ar-name" className="block text-xs font-bold text-text-primary">
              اسم التمرين (عربي) <span className="text-danger-base">*</span>
            </label>
            <input
              id="ex-ar-name"
              required
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError('');
              }}
              placeholder="مثال: تمدد القطة والجمل"
              className={`min-h-12 w-full rounded-2xl border bg-bg-subtle px-4 text-base font-bold text-text-primary placeholder:text-text-muted focus:outline-none ${
                nameError ? 'border-danger-border' : 'border-border-default focus:border-space-primary'
              }`}
            />
            {nameError && <p className="text-xs font-bold text-danger-text">{nameError}</p>}
          </div>

          {showConfig && (
            <FormFocusSection
              title="الإعدادات والتصنيف"
              icon={<Settings2 />}
              open={focus.isOpen('config')}
              onOpen={() => focus.openSection('config')}
              onDone={() => focus.closeSection()}
              summary={
                <div className="flex flex-wrap gap-1">
                  <FormSummaryPill tone="neutral">{categoryLabel}</FormSummaryPill>
                  <FormSummaryPill tone="primary">
                    {mode === 'reps' ? `${reps} تكرار` : `${duration} ثانية`}
                  </FormSummaryPill>
                  <FormSummaryPill tone="neutral">راحة {rest}ث</FormSummaryPill>
                </div>
              }
            >
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <label htmlFor="ex-en-name" className="block text-xs font-bold text-text-primary">
                    الاسم بالإنجليزية (اختياري)
                  </label>
                  <input
                    id="ex-en-name"
                    value={english}
                    onChange={(e) => setEnglish(e.target.value)}
                    dir="ltr"
                    placeholder="Cat-Cow Stretch"
                    className="min-h-11 w-full rounded-xl border border-border-default bg-bg-subtle px-3 text-sm text-text-primary focus:border-space-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-bold text-text-primary">التصنيف</span>
                  <FormSelectPicker
                    value={category}
                    onChange={(v) => setCategory(v as MuscleCategory)}
                    options={CATEGORY_OPTIONS}
                    ariaLabel="تصنيف التمرين"
                    title="اختر التصنيف"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-bold text-text-primary">طريقة العد الافتراضية</span>
                  <FormSegmentedControl
                    value={mode}
                    onChange={setMode}
                    columns={2}
                    options={[
                      { value: 'time', label: 'مدة بالثواني' },
                      { value: 'reps', label: 'تكرارات' },
                    ]}
                  />
                </div>

                <div className="flex items-center justify-between rounded-2xl border border-border-default bg-bg-subtle/60 px-3.5 py-2">
                  <span className="text-xs font-bold text-text-primary">
                    {mode === 'reps' ? 'التكرارات' : 'المدة (ثانية)'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        mode === 'reps'
                          ? setReps((v) => Math.max(1, v - 1))
                          : setDuration((v) => Math.max(5, v - 5))
                      }
                      className="grid size-9 cursor-pointer place-items-center rounded-xl border border-border-default bg-bg-surface"
                    >
                      <Minus className="size-4" />
                    </button>
                    <span className="w-12 text-center font-mono text-sm font-black">
                      {mode === 'reps' ? reps : duration}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        mode === 'reps'
                          ? setReps((v) => Math.min(500, v + 1))
                          : setDuration((v) => Math.min(3600, v + 5))
                      }
                      className="grid size-9 cursor-pointer place-items-center rounded-xl border border-border-default bg-bg-surface"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-2xl border border-border-default bg-bg-subtle/60 px-3.5 py-2">
                  <span className="text-xs font-bold text-text-primary">الراحة (ثانية)</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRest((v) => Math.max(0, v - 5))}
                      className="grid size-9 cursor-pointer place-items-center rounded-xl border border-border-default bg-bg-surface"
                    >
                      <Minus className="size-4" />
                    </button>
                    <span className="w-12 text-center font-mono text-sm font-black">{rest}</span>
                    <button
                      type="button"
                      onClick={() => setRest((v) => Math.min(600, v + 5))}
                      className="grid size-9 cursor-pointer place-items-center rounded-xl border border-border-default bg-bg-surface"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                </div>
              </div>
            </FormFocusSection>
          )}

          {showText && (
            <FormFocusSection
              title="الوصف والخطوات"
              icon={<FileText />}
              open={focus.isOpen('text')}
              onOpen={() => focus.openSection('text')}
              onDone={() => focus.closeSection()}
              onClear={() => {
                setDescription('');
                setInstructions('');
              }}
              isEmptyOptional={!hasText}
              summary={
                hasText ? (
                  <FormSummaryPill tone="neutral">
                    {instructions.trim() ? 'خطوات مضافة' : 'وصف مضاف'}
                  </FormSummaryPill>
                ) : undefined
              }
            >
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor="ex-desc" className="block text-xs font-bold text-text-primary">
                    الوصف
                  </label>
                  <textarea
                    id="ex-desc"
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-xl border border-border-default bg-bg-subtle px-3 py-2 text-sm text-text-primary focus:border-space-primary focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="ex-steps" className="block text-xs font-bold text-text-primary">
                    خطوات التنفيذ (كل خطوة في سطر)
                  </label>
                  <textarea
                    id="ex-steps"
                    rows={4}
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    className="w-full rounded-xl border border-border-default bg-bg-subtle px-3 py-2 text-sm text-text-primary focus:border-space-primary focus:outline-none"
                  />
                </div>
              </div>
            </FormFocusSection>
          )}

          {showVideo && (
            <FormFocusSection
              title="رابط الفيديو"
              icon={<Video />}
              open={focus.isOpen('video')}
              onOpen={() => focus.openSection('video')}
              onDone={() => focus.closeSection()}
              onClear={() => setVideo('')}
              isEmptyOptional={!hasVideo}
              summary={hasVideo ? <FormSummaryPill tone="primary">رابط محفوظ</FormSummaryPill> : undefined}
            >
              <div className="space-y-1.5">
                <label htmlFor="ex-video" className="block text-xs font-bold text-text-primary">
                  رابط YouTube أو Embed
                </label>
                <input
                  id="ex-video"
                  type="url"
                  dir="ltr"
                  value={video}
                  onChange={(e) => setVideo(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="min-h-11 w-full rounded-xl border border-border-default bg-bg-subtle px-3 text-sm text-text-primary focus:border-space-primary focus:outline-none"
                />
              </div>
            </FormFocusSection>
          )}

          <FormSectionLauncher items={launcherItems} />
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discardOpen}
        onCancel={() => setDiscardOpen(false)}
        tone="warning"
        title="تجاهل مسودة التمرين؟"
        description="ستُفقد البيانات التي كتبتها."
        confirmLabel="تجاهل وإغلاق"
        cancelLabel="متابعة التعديل"
        onConfirm={onClose}
      />
    </>
  );
}
