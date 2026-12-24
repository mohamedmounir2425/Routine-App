import React from 'react';
import { X, Clock, Play } from 'lucide-react';
import { PlanSession, Exercise } from '../../../../types';

interface SessionDetailsModalProps {
  session: PlanSession | null;
  selectedWeekNum: number;
  exercises: Exercise[];
  onClose: () => void;
  onLaunch: (session: PlanSession) => void;
}

export const SessionDetailsModal: React.FC<SessionDetailsModalProps> = ({
  session,
  selectedWeekNum,
  exercises,
  onClose,
  onLaunch,
}) => {
  if (!session) return null;

  const getExerciseById = (id: string): Exercise | undefined => {
    return exercises.find(e => e.id === id);
  };

  return (
    <div className="fixed inset-0 z-[var(--z-overlay)] flex items-center justify-center p-3 sm:p-6 max-md:items-end max-md:p-0 bg-[var(--bg-overlay)] backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative z-[var(--z-modal)] w-full max-w-xl bg-bg-surface-elevated border border-border-default text-text-primary rounded-2xl max-md:rounded-t-3xl max-md:rounded-b-none p-5 sm:p-7 shadow-[var(--shadow-elevated)] max-h-[92dvh] overflow-y-auto custom-scrollbar">
        {/* Close Button */}
        <button
          onClick={onClose}
          aria-label="إغلاق"
          className="absolute top-4 left-4 grid size-11 place-items-center rounded-xl border border-border-default bg-bg-subtle text-text-muted hover:text-text-primary transition-colors"
          title="إغلاق"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="text-right pr-2 mb-5">
          <span className="text-xs font-bold text-space-text uppercase tracking-wider font-['Tajawal']">
            الأسبوع {selectedWeekNum} • الجلسة {session.sessionCode}
          </span>
          <h3 className="text-xl sm:text-2xl font-black text-text-primary font-['Tajawal'] mt-1">
            {session.title}
          </h3>
          <p className="text-xs text-text-muted mt-1">
            {session.description}
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-3 text-xs text-text-secondary">
            <span className="flex items-center gap-1 font-bold text-space-text">
              <Clock className="w-4 h-4" />
              <span>المدة المقدرة: {session.estimatedMinutes} دقيقة</span>
            </span>
            <span>•</span>
            <span>{session.prescriptions.length} تمارين أساسية</span>
          </div>
        </div>

        {/* Exercises Prescriptions List */}
        <div className="space-y-3 my-4">
          <h4 className="text-xs font-bold text-text-secondary font-['Tajawal']">
            التمارين والتكرارات الموصوفة في هذه الجلسة:
          </h4>

          {session.prescriptions.map((presc, idx) => {
            const ex = getExerciseById(presc.exerciseId);

            return (
              <div
                key={idx}
                className="bg-bg-subtle rounded-2xl p-3.5 sm:p-4 text-right border border-border-subtle space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-space-soft text-space-text font-mono text-xs font-black flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-text-primary font-['Tajawal']">
                        {ex?.arabicName || presc.exerciseId}
                      </div>
                      <div className="text-[11px] text-text-muted font-medium">
                        {ex?.name}
                      </div>
                    </div>
                  </div>

                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-space-soft border border-space-border text-space-text font-mono shrink-0">
                    {presc.sets} مجموعات {presc.reps ? `× ${presc.reps} عدات` : ''} {presc.holdSeconds ? `(ثبات ${presc.holdSeconds}ث)` : ''} {presc.durationSeconds ? `(ثبات ${presc.durationSeconds}ث)` : ''}
                  </span>
                </div>

                {presc.notes && (
                  <div className="text-[11px] text-text-secondary bg-bg-surface border border-border-subtle rounded-xl p-2 font-medium">
                    💡 {presc.notes}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Doctor Safety Note */}
        <div className="bg-warning-soft border border-warning-border rounded-2xl p-3 text-right text-xs text-warning-text space-y-1 mb-6">
          <span className="font-bold">⚠️ تنبيه أمان:</span>
          <p className="text-[11px] leading-relaxed">
            توقف فوراً عند الشعور بأي ألم حاد أو امتداد للألم أو تنميل للساق. خذ 45–60 ثانية راحة بين المجموعات للتنفس والاسترخاء.
          </p>
        </div>

        {/* Launch Workout Button */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => onLaunch(session)}
            className="flex-1 min-h-11 py-3 px-6 rounded-2xl bg-space-primary text-space-primary-fg font-black text-sm sm:text-base hover:bg-space-primary-hover active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-sm"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>ابدأ هذه الجلسة الآن ▶</span>
          </button>

          <button
            onClick={onClose}
            className="min-h-11 px-5 py-3 rounded-2xl border border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary text-xs font-bold transition-colors"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
