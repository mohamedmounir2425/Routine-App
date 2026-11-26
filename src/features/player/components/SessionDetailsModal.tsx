import React from 'react';
import { Modal, Tag } from 'antd';
import { Play, RotateCcw, Clock, Dumbbell, X, Sparkles } from 'lucide-react';
import { HealthUIProvider } from '../../../components/common/HealthUIProvider';
import { Routine, Exercise, SessionExerciseItem } from '../../../types';
import { ExerciseAnimation } from '../../../components/player/ExerciseAnimation';
import { useHealthThemeColor } from '../../health/healthTheme';

interface SessionDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  routine: Routine;
  sessionId?: string;
  sessionName?: string;
  sessionItems?: SessionExerciseItem[];
  exercises: Exercise[];
  hasActiveSession?: boolean;
  onStartFresh: () => void;
  onResumeSession?: () => void;
}

export const SessionDetailsModal: React.FC<SessionDetailsModalProps> = ({
  isOpen,
  onClose,
  routine,
  sessionName,
  sessionItems,
  exercises,
  hasActiveSession = false,
  onStartFresh,
  onResumeSession,
}) => {
  const { isBlue } = useHealthThemeColor();
  const effectiveSessionName = sessionName || routine.sessions?.[0]?.name || routine.name;
  const items: SessionExerciseItem[] = (sessionItems && sessionItems.length > 0)
    ? sessionItems
    : (routine.sessions?.[0]?.items && routine.sessions[0].items.length > 0)
    ? routine.sessions[0].items
    : routine.exerciseIds.map((exId, idx) => ({
        itemId: `item-${idx}`,
        exerciseId: exId,
        sets: 1,
        mode: 'duration' as const,
        durationSeconds: 30,
        restSeconds: 15,
      }));

  const exerciseMap = new Map(exercises.map(e => [e.id, e]));

  // Calculate estimated duration
  const totalSeconds = items.reduce((acc, item) => {
    const ex = exerciseMap.get(item.exerciseId);
    const sets = item.sets || 1;
    const dur = item.mode === 'duration' ? (item.durationSeconds || ex?.durationSeconds || 30) : (item.reps || 12) * 3;
    const rest = item.restSeconds ?? ex?.restAfterSeconds ?? 15;
    return acc + (dur * sets) + (rest * Math.max(0, sets - 1)) + 15;
  }, 0);
  const estimatedMin = Math.max(1, Math.round(totalSeconds / 60));

  return (
    <HealthUIProvider>
      <Modal
        open={isOpen}
        onCancel={onClose}
        footer={null}
        centered
        width={560}
        className="health-session-details-modal"
        rootClassName="health-portal"
        styles={{
          body: {
            padding: 0,
            backgroundColor: 'var(--health-surface)',
            borderRadius: '24px',
            overflow: 'hidden',
          },
        }}
        closeIcon={<X className="w-5 h-5 text-slate-400 hover:text-white" />}
      >
        <div className="text-right font-['Tajawal']" dir="rtl">
          {/* Header Banner */}
          <div className="p-5 sm:p-6 bg-gradient-to-b from-emerald-950/60 to-transparent border-b border-white/5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-lg">
                  🏋️
                </span>
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-white m-0">
                    {effectiveSessionName}
                  </h3>
                  <p className="text-xs text-slate-400 m-0">
                    خطة: {routine.name}
                  </p>
                </div>
              </div>
              <Tag color="emerald" className="m-0 font-bold px-2.5 py-0.5 rounded-lg">
                {routine.tag || 'مخصص'}
              </Tag>
            </div>

            {/* Metrics Chips */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/5 flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-emerald-400 shrink-0" />
                <div>
                  <div className="text-[10px] text-slate-400">المدة التقديرية</div>
                  <div className="text-xs font-bold text-white">{estimatedMin} دقيقة</div>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/5 flex items-center gap-2.5">
                <Dumbbell className="w-4 h-4 text-sky-400 shrink-0" />
                <div>
                  <div className="text-[10px] text-slate-400">عدد التمارين</div>
                  <div className="text-xs font-bold text-white">{items.length} تمارين</div>
                </div>
              </div>
            </div>
          </div>

          {/* Exercises List Preview */}
          <div className="p-4 sm:p-6 max-h-[45vh] overflow-y-auto space-y-2.5">
            <h4 className="text-xs font-bold text-slate-400 m-0 mb-1 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>قائمة تمارين الجلسة بالترتيب ({items.length})</span>
            </h4>

            {items.map((item, idx) => {
              const ex = exerciseMap.get(item.exerciseId);
              const nameAr = ex?.arabicName || ex?.name || `تمرين ${idx + 1}`;
              const nameEn = ex?.name || '';
              const isReps = item.mode === 'reps';
              const configText = isReps
                ? `${item.sets || 1} مجموعات × ${item.reps || 12} عدة`
                : `${item.sets || 1} مجموعات × ${item.durationSeconds || ex?.durationSeconds || 30}ث`;

              return (
                <div
                  key={item.itemId || idx}
                  className="p-2.5 sm:p-3 rounded-2xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/5 transition-all flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-white/5 text-slate-400 text-xs font-mono font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="w-12 h-12 rounded-xl bg-slate-950/70 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                      <ExerciseAnimation
                        staticPreview
                        exercise={ex}
                        slug={ex?.animationSlug || ex?.id}
                        category={ex?.category || 'mobility'}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-white truncate">{nameAr}</div>
                      <div className="text-[10px] text-slate-400 truncate">{nameEn}</div>
                    </div>
                  </div>

                  <div className="text-left shrink-0">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 font-mono text-[11px] font-bold">
                      {configText}
                    </span>
                    {item.sides === 'each' && (
                      <span className="block text-[10px] text-sky-400 mt-0.5 text-center">الجانبين</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Action Footer */}
          <div className="p-4 sm:p-5 bg-slate-950/80 border-t border-white/5 flex flex-col sm:flex-row items-center gap-2.5">
            {hasActiveSession ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    if (onResumeSession) onResumeSession();
                  }}
                  className={`w-full sm:flex-1 py-3 px-4 rounded-xl ${
                    isBlue
                      ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/30'
                      : 'bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 shadow-emerald-500/20'
                  } font-black text-sm flex items-center justify-center gap-2 shadow-lg transition-all active:scale-[0.98]`}
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>استكمال الجلسة السابقة ⏯️</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartFresh();
                  }}
                  className="w-full sm:w-auto py-3 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>بدء من جديد</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartFresh();
                }}
                className={`w-full py-3.5 px-4 rounded-xl ${
                  isBlue
                    ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/30'
                    : 'bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 shadow-emerald-500/20'
                } font-black text-sm flex items-center justify-center gap-2 shadow-lg transition-all active:scale-[0.98]`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>ابدأ التمرين الآن 🚀</span>
              </button>
            )}
          </div>
        </div>
      </Modal>
    </HealthUIProvider>
  );
};
