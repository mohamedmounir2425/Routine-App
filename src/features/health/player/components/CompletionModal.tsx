import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../../components/ui/ResponsiveOverlay';
import { FormSegmentedControl } from '../../../../components/ui/form-primitives';
import { triggerHaptic } from '../../../../utils/haptics';
import type { Routine, WorkoutLog } from '../../../../types';

const DIFFICULTY_OPTIONS = [
  { value: 'easy' as const, label: 'سهل' },
  { value: 'moderate' as const, label: 'مناسب' },
  { value: 'challenging' as const, label: 'تحدي' },
  { value: 'hard' as const, label: 'صعب' },
];

function PainScalePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (next: number | null) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-text-primary">{label}</span>
        {value !== null && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="cursor-pointer text-[11px] font-semibold text-text-muted hover:text-text-primary"
          >
            مسح ({value}/10)
          </button>
        )}
      </div>
      <div className="grid grid-cols-11 gap-1">
        {Array.from({ length: 11 }, (_, n) => {
          const active = value === n;
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(active ? null : n)}
              className={`min-h-9 cursor-pointer rounded-lg border text-xs font-bold transition-all ${
                active
                  ? n <= 3
                    ? 'border-success-border bg-success-soft text-success-text'
                    : n <= 6
                      ? 'border-warning-border bg-warning-soft text-warning-text'
                      : 'border-danger-border bg-danger-soft text-danger-text'
                  : 'border-border-default bg-bg-subtle text-text-secondary hover:border-border-strong'
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CompletionModal({
  routine,
  durationSeconds,
  exercisesCompletedCount,
  onSaveAndClose,
  onDiscard,
}: {
  onDiscard: () => void;
  routine: Routine;
  durationSeconds: number;
  exercisesCompletedCount: number;
  onSaveAndClose: (log: Omit<WorkoutLog, 'id'>) => void | Promise<void>;
}) {
  const [notes, setNotes] = useState('');
  const [difficulty, setDifficulty] = useState<WorkoutLog['difficultyRating'] | ''>('');
  const [pre, setPre] = useState<number | null>(null);
  const [post, setPost] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [discardOpen, setDiscardOpen] = useState(false);

  const totalExercises = routine.exerciseIds.length;
  const isFull = exercisesCompletedCount >= totalExercises && totalExercises > 0;
  const isZero = exercisesCompletedCount <= 0;

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await onSaveAndClose({
        routineId: routine.id,
        routineName: routine.name,
        completedAt: new Date().toISOString(),
        durationMinutes: Math.max(0, Math.round(durationSeconds / 60)),
        elapsedSeconds: durationSeconds,
        exercisesCompleted: exercisesCompletedCount,
        totalExercises,
        weekNumber: routine.weekNumber,
        sessionCode: routine.sessionCode,
        notes: notes.trim() || undefined,
        difficultyRating: difficulty || undefined,
        prePainScore: pre ?? undefined,
        postPainScore: post ?? undefined,
      });
      triggerHaptic([24, 40, 24]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر الحفظ. أعد المحاولة.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ResponsiveOverlay
        open
        onOpenChange={(open) => {
          if (!open && !saving) setDiscardOpen(true);
        }}
        kind="form"
        title="ملخص الجلسة"
        icon={
          <span
            className={`grid size-10 shrink-0 place-items-center rounded-xl ${
              isFull
                ? 'bg-success-soft text-success-text'
                : 'bg-space-soft text-space-text'
            }`}
          >
            <CheckCircle2 className="size-5" />
          </span>
        }
        desktopClassName="max-w-lg"
        footer={
          <div className="flex w-full flex-col gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void save()}
              className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed min-h-12 w-full cursor-pointer rounded-xl px-5 text-sm font-black shadow-xs"
            >
              {saving ? 'جارٍ الحفظ…' : 'حفظ التنفيذ'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setDiscardOpen(true)}
              className="min-h-10 w-full cursor-pointer rounded-xl border border-border-default bg-bg-subtle px-4 text-xs font-bold text-text-secondary transition-colors hover:text-text-primary"
            >
              إغلاق دون حفظ
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-4 pb-2 [&>*]:shrink-0">
          <div className="shrink-0 space-y-2 rounded-2xl border border-border-default bg-bg-subtle p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-black text-text-primary">{routine.name}</h3>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                  isFull
                    ? 'border-success-border bg-success-soft text-success-text'
                    : isZero
                      ? 'border-border-default bg-bg-surface text-text-muted'
                      : 'border-warning-border bg-warning-soft text-warning-text'
                }`}
              >
                {isFull ? 'جلسة مكتملة' : isZero ? 'صفر إنجاز' : 'تنفيذ جزئي'}
              </span>
            </div>
            <p className="text-sm font-bold text-text-primary">
              {exercisesCompletedCount} من {totalExercises} تمارين مكتملة ·{' '}
              {Math.max(1, Math.round(durationSeconds / 60))} دقيقة ({durationSeconds}ث)
            </p>
            <p className="text-xs text-text-muted">
              {isFull
                ? 'أحسنت! أتممت كل تمارين الجلسة.'
                : isZero
                  ? 'تم تخطي جميع التمارين؛ لن يُحسب الموعد مكتملًا.'
                  : 'سيُحفظ تنفيذ جزئي؛ التمارين المتخطاة لا تُحسب مكتملة.'}
            </p>
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-xs font-bold text-danger-text">
              {error}
            </p>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-text-primary">الصعوبة (اختياري)</span>
              {difficulty && (
                <button
                  type="button"
                  onClick={() => setDifficulty('')}
                  className="cursor-pointer text-[11px] font-semibold text-text-muted hover:text-text-primary"
                >
                  مسح
                </button>
              )}
            </div>
            <FormSegmentedControl
              value={(difficulty || 'none') as 'easy' | 'moderate' | 'challenging' | 'hard' | 'none'}
              onChange={(v) => setDifficulty(v === 'none' ? '' : v)}
              options={DIFFICULTY_OPTIONS}
              columns={4}
            />
          </div>

          {routine.painTracking && (
            <div className="space-y-4 rounded-2xl border border-border-default bg-bg-subtle/60 p-3.5">
              <PainScalePicker label="الألم قبل الجلسة (اختياري 0–10)" value={pre} onChange={setPre} />
              <PainScalePicker label="الألم بعد الجلسة (اختياري 0–10)" value={post} onChange={setPost} />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="completion-notes" className="block text-xs font-bold text-text-primary">
              ملاحظة (اختياري)
            </label>
            <textarea
              id="completion-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="أي ملاحظات حول الأداء أو راحة الظهر..."
              className="w-full rounded-xl border border-border-default bg-bg-subtle px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-space-primary focus:outline-none"
            />
          </div>
        </div>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={discardOpen}
        onCancel={() => setDiscardOpen(false)}
        tone="warning"
        title="إغلاق دون حفظ؟"
        description="لن يُسجَّل هذا التنفيذ في سجل التمارين."
        confirmLabel="تجاهل وإغلاق"
        cancelLabel="الرجوع للملخص"
        onConfirm={onDiscard}
      />
    </>
  );
}
