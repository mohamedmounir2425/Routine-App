import React, { useState, useEffect, useRef } from 'react';
import { Alert, Button } from 'antd';
import { HealthUIProvider } from '../common/HealthUIProvider';
import confetti from 'canvas-confetti';
import { Trophy, HeartHandshake, Smile, Meh, Frown, CalendarCheck2, ChevronDown, ChevronUp } from 'lucide-react';
import { Exercise, Routine, SessionExerciseItem, WorkoutLog, WorkoutOccurrence } from '../../types';
import { sounds } from '../../utils/audio';
import { useHealthThemeColor } from '../../features/health/healthTheme';

interface Props {
  routine: Routine;
  sessionId?: string;
  sessionName?: string;
  sessionItems?: SessionExerciseItem[];
  sessionExercises?: Exercise[];
  durationSeconds: number;
  exercisesCompletedCount: number;
  totalExercisesCount?: number;
  initialOccurrenceId?: string;
  initialScheduleId?: string;
  initialEnrollmentId?: string;
  dueOccurrencesToday?: WorkoutOccurrence[];
  soundEnabled?: boolean;
  onSaveAndClose: (logData: Omit<WorkoutLog, 'id'>) => void | Promise<void>;
}

export const CompletionModal: React.FC<Props> = ({
  routine,
  sessionId,
  sessionName,
  sessionItems,
  sessionExercises = [],
  durationSeconds,
  exercisesCompletedCount,
  totalExercisesCount,
  initialOccurrenceId,
  initialScheduleId,
  initialEnrollmentId,
  dueOccurrencesToday = [],
  soundEnabled = true,
  onSaveAndClose,
}) => {
  const { isBlue } = useHealthThemeColor();
  const totalCount = totalExercisesCount ?? (sessionExercises.length || routine.exerciseIds.length || 1);
  const effectiveCompleted = Math.min(totalCount, Math.max(0, exercisesCompletedCount));
  const isPartial = effectiveCompleted < totalCount;
  const savingLock = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Pain tracking is optional and only expanded by default when enabled on the plan
  const [includePainScore, setIncludePainScore] = useState<boolean>(false);
  const [showPainSection, setShowPainSection] = useState<boolean>(Boolean(routine.painTrackingEnabled));
  const [prePain, setPrePain] = useState<number>(3);
  const [postPain, setPostPain] = useState<number>(1);
  const [difficultyRating, setDifficultyRating] = useState<'easy' | 'moderate' | 'challenging' | 'hard' | undefined>(undefined);
  const [notes, setNotes] = useState<string>('');

  // Linking to a scheduled occurrence:
  // If started directly from a scheduled occurrence (`initialOccurrenceId`), link to it.
  // If started manually (ad-hoc), default to `'ad_hoc'` (`تنفيذ إضافي`) while offering to link to a due occurrence today.
  const [selectedOccurrenceId, setSelectedOccurrenceId] = useState<string>(
    initialOccurrenceId || 'ad_hoc'
  );

  useEffect(() => {
    if (isPartial) return;
    if (soundEnabled) sounds.playVictoryFanfare();
    try {
      confetti({
        particleCount: 70,
        spread: 65,
        origin: { y: 0.6 },
        colors: ['#10b981', '#38bdf8', '#fbbf24'],
      });
    } catch {
      // Ignore in headless/test environments without canvas
    }
  }, [isPartial, soundEnabled]);

  const durationMin = Math.max(1, Math.round(durationSeconds / 60));

  const getPainFeedback = (level: number) => {
    if (level === 0) return { text: 'راحة تامة بدون ألم', color: 'text-emerald-400', icon: Smile };
    if (level <= 3) return { text: 'ألم خفيف ومحتمل', color: 'text-teal-400', icon: Smile };
    if (level <= 6) return { text: 'ألم متوسط / إجهاد عضلي', color: 'text-amber-400', icon: Meh };
    return { text: 'ألم مرتفع — خذ قسطاً من الراحة', color: 'text-rose-400', icon: Frown };
  };

  const currentFeedback = getPainFeedback(postPain);
  const FeedbackIcon = currentFeedback.icon;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingLock.current) return;
    savingLock.current = true;
    setIsSaving(true);
    setSaveError(null);
    try {

    const matchedDueOcc = dueOccurrencesToday.find((o) => o.occurrenceId === selectedOccurrenceId);
    const isAdHoc = selectedOccurrenceId === 'ad_hoc' && !initialOccurrenceId;
    const finalOccurrenceId = isAdHoc ? undefined : (initialOccurrenceId || matchedDueOcc?.occurrenceId);
    const finalScheduleId = isAdHoc ? undefined : (initialScheduleId || matchedDueOcc?.scheduleId);
    const finalEnrollmentId =
      initialEnrollmentId || matchedDueOcc?.enrollmentId || routine.enrollment?.enrollmentId;

    const snapshotItems = (sessionItems || routine.sessions?.[0]?.items || []).map((item, idx) => {
      const ex = sessionExercises[idx] || sessionExercises.find((e) => e.id === item.exerciseId);
      return {
        itemId: item.itemId,
        exerciseId: item.exerciseId,
        name: ex?.arabicName || ex?.name || item.exerciseId,
        sets: item.sets,
        mode: item.mode,
        reps: item.mode === 'reps' ? item.reps : undefined,
        durationSeconds: item.mode === 'duration' ? item.durationSeconds : undefined,
      };
    });

    await onSaveAndClose({
      routineId: routine.id,
      routineName: routine.name,
      sessionId: sessionId || routine.sessions?.[0]?.id,
      sessionName: sessionName || routine.sessions?.[0]?.name,
      completedAt: new Date().toISOString(),
      durationMinutes: durationMin,
      exercisesCompleted: effectiveCompleted,
      totalExercises: totalCount,
      status: isPartial ? 'partial' : 'completed',
      occurrenceId: finalOccurrenceId,
      scheduleId: finalScheduleId,
      enrollmentId: finalEnrollmentId,
      isAdHoc: isAdHoc ? true : undefined,
      weekNumber: routine.enrollment?.currentWeekNumber ?? routine.weekNumber,
      sessionCode: routine.sessionCode,
      prePainScore: includePainScore ? prePain : undefined,
      postPainScore: includePainScore ? postPain : undefined,
      difficultyRating,
      notes: notes.trim() || undefined,
      snapshot: {
        planName: routine.name,
        sessionName: sessionName || routine.sessions?.[0]?.name,
        items: snapshotItems,
      },
    });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'تعذر حفظ الجلسة. بياناتك ما زالت موجودة، حاول مرة أخرى.');
    } finally {
      savingLock.current = false;
      setIsSaving(false);
    }
  };

  return (
    <HealthUIProvider><div className="health-portal fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 overflow-y-auto" dir="rtl">
      <div className="relative w-full max-w-lg bg-slate-900 border border-emerald-500/30 rounded-3xl p-5 sm:p-7 shadow-2xl shadow-emerald-500/10 text-center animate-in fade-in zoom-in duration-200 my-auto">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center shadow-lg shadow-emerald-500/25 mb-3">
          <Trophy className="w-8 h-8 text-slate-950 stroke-[2.2]" />
        </div>

        <h2 className="text-xl sm:text-2xl font-black text-white font-['Tajawal']">
          {effectiveCompleted === 0 ? 'لم تُسجّل تمارين مكتملة' : isPartial ? 'تم إنهاء الجلسة (تنفيذ جزئي)' : 'أحسنت! أنجزت الجلسة بنجاح 🎉'}
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          {routine.name}{sessionName && sessionName !== routine.name ? ` · ${sessionName}` : ''}
        </p>

        {/* 3 Metrics Cards (PDF Page 4: Exercises, Calorie, Time) */}
        <div className="grid grid-cols-3 gap-2 my-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 text-center">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">التمارين (Exercises)</div>
            <div className="text-xl font-black text-blue-400 mt-1">{effectiveCompleted}</div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 text-center">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">السعرات (Calorie)</div>
            <div className="text-xl font-black text-amber-400 mt-1">{(durationMin * 4.2).toFixed(1)}</div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 text-center">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">الوقت (Time)</div>
            <div className="text-xl font-black text-emerald-400 mt-1 font-mono">
              {Math.floor(durationSeconds / 60).toString().padStart(2, '0')}:{(durationSeconds % 60).toString().padStart(2, '0')}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="text-right space-y-4">
          {saveError && <Alert type="error" showIcon title={saveError} />}
          {/* Ad-hoc vs Scheduled Occurrence selector when started manually */}
          {!initialOccurrenceId && dueOccurrencesToday.length > 0 && (
            <div className="bg-slate-950/70 border border-teal-500/30 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-teal-300">
                <CalendarCheck2 className="w-4 h-4 shrink-0" />
                <span>هل ترغب في ربط هذا التمرين بجلسة مجدولة اليوم؟</span>
              </div>
              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer p-2 rounded-xl bg-slate-900/80 border border-slate-800">
                  <input
                    type="radio"
                    name="occurrence-link"
                    checked={selectedOccurrenceId === 'ad_hoc'}
                    onChange={() => setSelectedOccurrenceId('ad_hoc')}
                    className="accent-emerald-500"
                  />
                  <span>حفظ كتنفيذ إضافي مستقل (دون إكمال جلسة الجدول تلقائياً)</span>
                </label>
                {dueOccurrencesToday.map((occ) => (
                  <label
                    key={occ.occurrenceId}
                    className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer p-2 rounded-xl bg-slate-900/80 border border-slate-800"
                  >
                    <input
                      type="radio"
                      name="occurrence-link"
                      checked={selectedOccurrenceId === occ.occurrenceId}
                      onChange={() => setSelectedOccurrenceId(occ.occurrenceId)}
                      className="accent-emerald-500"
                    />
                    <span>
                      ربط بجلسة اليوم: {occ.sessionLabel || occ.routineName}
                      {occ.scheduledTime ? ` (${occ.scheduledTime})` : ''}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* "How do you feel" Rating (PDF Page 4) */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 text-center">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-black text-white">
                كيف تشعر بعد التمرين؟ (How do you feel)
              </span>
              {difficultyRating && (
                <button
                  type="button"
                  onClick={() => setDifficultyRating(undefined)}
                  className="text-[11px] text-slate-400 hover:text-slate-200"
                >
                  إلغاء التحديد
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mb-3 text-right">
              رأيك يساعد في تحسين شدة التمارين ومستوى التعافي
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { id: 'hard', label: 'صعب (Too hard)', emoji: '😣' },
                { id: 'moderate', label: 'مناسب (Just right)', emoji: '😊' },
                { id: 'easy', label: 'سهل (Too easy)', emoji: '😌' },
              ].map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() =>
                    setDifficultyRating((prev) => (prev === item.id ? undefined : (item.id as NonNullable<typeof difficultyRating>)))
                  }
                  className={`py-3 px-2 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-all ${
                    difficultyRating === item.id
                      ? isBlue
                        ? 'bg-blue-600/20 border-blue-500 text-white shadow-md'
                        : 'bg-emerald-500/20 border-emerald-500 text-white shadow-md'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <span className="text-2xl">{item.emoji}</span>
                  <span className="text-[11px] font-bold">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Optional Pain / Comfort tracker (only expanded if enabled on plan, or toggled by user) */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => {
                const next = !showPainSection;
                setShowPainSection(next);
              }}
              className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-300 hover:text-white"
            >
              <span className="flex items-center gap-2">
                <HeartHandshake className="w-4 h-4 text-emerald-400" />
                <span>تقييم مستوى الراحة / الألم (اختياري)</span>
              </span>
              {showPainSection ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showPainSection && (
              <div className="px-4 pb-4 pt-1 space-y-3 border-t border-slate-800/80">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePainScore}
                    onChange={(e) => setIncludePainScore(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <span>حفظ تقييم الألم مع هذه الجلسة</span>
                </label>

                {includePainScore && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-300">الراحة/الألم بعد التمرين:</span>
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full bg-slate-800 ${currentFeedback.color} flex items-center gap-1`}>
                        <FeedbackIcon className="w-3.5 h-3.5" />
                        {postPain} من 10
                      </span>
                    </div>

                    <input
                      type="range"
                      min="0"
                      max="10"
                      value={postPain}
                      onChange={(e) => setPostPain(Number(e.target.value))}
                      className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                    />

                    <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                      <span>مستوى الألم قبل التمرين:</span>
                      <div className="flex gap-1">
                        {[0, 2, 4, 6, 8].map((score) => (
                          <button
                            type="button"
                            key={score}
                            onClick={() => setPrePain(score)}
                            className={`w-6 h-6 rounded-lg text-[11px] font-semibold transition-all ${
                              prePain === score
                                ? 'bg-emerald-500 text-slate-950 font-bold'
                                : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                            }`}
                          >
                            {score}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Optional notes */}
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              ملاحظاتك الشخصية (اختياري):
            </label>
            <input
              type="text"
              placeholder="أضف ملاحظة سريعة إن رغبت..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-emerald-500 transition-colors"
            />
          </div>

          <Button
            type="primary"
            htmlType="submit"
            block
            loading={isSaving}
            size="large"
            className={isBlue ? 'bg-blue-600 hover:bg-blue-500 font-bold' : 'bg-emerald-500 hover:bg-emerald-400 font-bold'}
          >
            إنهاء وحفظ الجلسة (Done) ✓
          </Button>
        </form>
      </div>
    </div></HealthUIProvider>
  );
};
