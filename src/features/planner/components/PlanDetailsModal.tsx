import React, { useState, useMemo } from 'react';
import {
  X,
  Play,
  Edit3,
  Calendar,
  Clock,
  Dumbbell,
  History,
  Copy,
  Archive,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import { Exercise, Routine, WorkoutScheduleEntry, WorkoutLog, WorkoutPlanSession } from '../../../types';
import { ExerciseAnimation } from '../../../components/player/ExerciseAnimation';
import { useDexieLiveQuery as useLiveQuery } from '../../../hooks/useDexieLiveQuery';
import { db } from '../../../db/database';
import { StartRoutineOptions } from '../PlannerPage';

const WEEK_DAYS: Record<number, string> = {
  0: 'الأحد',
  1: 'الاثنين',
  2: 'الثلاثاء',
  3: 'الأربعاء',
  4: 'الخميس',
  5: 'الجمعة',
  6: 'السبت',
};

interface PlanDetailsModalProps {
  plan: Routine | null;
  isOpen: boolean;
  onClose: () => void;
  exercises: Exercise[];
  onStartSession: (routine: Routine, options?: StartRoutineOptions) => void;
  onEditPlan?: (routine: Routine) => void;
  onSchedulePlan?: (routine: Routine) => void;
  onDuplicatePlan?: (routine: Routine) => void;
  onToggleArchivePlan?: (routine: Routine) => void;
}

export const PlanDetailsModal: React.FC<PlanDetailsModalProps> = ({
  plan,
  isOpen,
  onClose,
  exercises,
  onStartSession,
  onEditPlan,
  onSchedulePlan,
  onDuplicatePlan,
  onToggleArchivePlan,
}) => {
  const [activeTab, setActiveTab] = useState<'sessions' | 'history'>('sessions');

  const liveSchedules = useLiveQuery(
    () => (plan ? db.workoutSchedules.where('routineId').equals(plan.id).toArray() : Promise.resolve([])),
    [plan?.id],
    [] as WorkoutScheduleEntry[]
  );

  const planLogs = useLiveQuery(
    () =>
      plan
        ? db.workoutLogs
            .where('routineId')
            .equals(plan.id)
            .reverse()
            .sortBy('completedAt')
        : Promise.resolve([]),
    [plan?.id],
    [] as WorkoutLog[]
  );

  const exerciseMap = useMemo(() => {
    const map = new Map<string, Exercise>();
    for (const ex of exercises) {
      map.set(ex.id, ex);
    }
    return map;
  }, [exercises]);

  if (!isOpen || !plan) return null;

  const sessions: WorkoutPlanSession[] =
    plan.sessions && plan.sessions.length > 0
      ? plan.sessions
      : [
          {
            id: `${plan.id}-s1`,
            name: plan.name,
            estimatedMinutes: plan.totalEstimatedMinutes || 15,
            items: plan.exerciseIds.map((exId, idx) => ({
              itemId: `${plan.id}-item-${idx}`,
              exerciseId: exId,
              sets: 1,
              mode: plan.customExerciseConfigs?.[exId]?.reps ? 'reps' : 'duration',
              durationSeconds: plan.customExerciseConfigs?.[exId]?.durationSeconds ?? 45,
              reps: plan.customExerciseConfigs?.[exId]?.reps,
              restSeconds: plan.customExerciseConfigs?.[exId]?.restAfterSeconds ?? 15,
            })),
          },
        ];

  const activeSchedules = (liveSchedules || []).filter(s => s.isEnabled && !s.isRestDay);
  const isScheduled = activeSchedules.length > 0;
  const isPaused = plan.enrollment?.status === 'paused';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl liquid-glass rounded-3xl p-5 sm:p-7 shadow-2xl border border-emerald-500/30 max-h-[92vh] flex flex-col overflow-hidden text-right font-['Tajawal']">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10 shrink-0">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold">
                {plan.tag || 'خطة تدريبية'}
              </span>
              {plan.enrollment?.status === 'active' && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                  نشطة ومتابعة
                </span>
              )}
              {isPaused && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                  المتابعة متوقفة مؤقتاً
                </span>
              )}
              {plan.isArchived && (
                <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px] font-bold">
                  مؤرشفة
                </span>
              )}
            </div>

            <h3 className="text-xl sm:text-2xl font-black text-white truncate">{plan.name}</h3>
            {plan.description && (
              <p className="text-xs text-slate-300 line-clamp-2">{plan.description}</p>
            )}
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl liquid-glass-pill text-slate-400 hover:text-white transition-colors shrink-0"
            title="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Lifecycle Actions Toolbar */}
        <div className="py-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 text-xs shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {onEditPlan && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditPlan(plan);
                }}
                className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 flex items-center gap-1.5 font-bold transition-all"
              >
                <Edit3 className="w-3.5 h-3.5 text-teal-400" />
                <span>تعديل التمارين</span>
              </button>
            )}

            {onSchedulePlan && !plan.isArchived && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSchedulePlan(plan);
                }}
                className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 flex items-center gap-1.5 font-bold transition-all"
              >
                <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                <span>{isScheduled ? 'تعديل الجدول' : 'جدولة الخطة'}</span>
              </button>
            )}

            {onDuplicatePlan && (
              <button
                type="button"
                onClick={() => onDuplicatePlan(plan)}
                className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 flex items-center gap-1.5 font-bold transition-all"
              >
                <Copy className="w-3.5 h-3.5 text-sky-400" />
                <span>نسخ الخطة</span>
              </button>
            )}

            {onToggleArchivePlan && (
              <button
                type="button"
                onClick={() => onToggleArchivePlan(plan)}
                className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 flex items-center gap-1.5 font-bold transition-all"
              >
                {plan.isArchived ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
                    <span>إعادة تفعيل</span>
                  </>
                ) : (
                  <>
                    <Archive className="w-3.5 h-3.5 text-slate-400" />
                    <span>أرشفة</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Tab Switcher: Sessions vs History */}
          <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/10">
            <button
              type="button"
              onClick={() => setActiveTab('sessions')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'sessions'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              الجلسات ({sessions.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                activeTab === 'history'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <History className="w-3 h-3" />
              <span>سجل التنفيذ ({planLogs?.length || 0})</span>
            </button>
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar py-4 space-y-4">
          {activeTab === 'sessions' ? (
            <>
              {/* Schedule Status Card */}
              <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800/80 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <Calendar className="w-4 h-4 text-emerald-400" />
                    <span>حالة المتابعة والجدول الأسبوعي</span>
                  </span>
                  {onSchedulePlan && !plan.isArchived && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSchedulePlan(plan);
                      }}
                      className="text-emerald-400 hover:underline text-[11px]"
                    >
                      {isScheduled ? 'تعديل المواعيد' : 'ضبط جدول أسبوعي'}
                    </button>
                  )}
                </div>

                {isScheduled ? (
                  <div className="space-y-1.5 text-xs text-slate-300">
                    <div className="flex flex-wrap gap-1.5">
                      {activeSchedules.map(s => (
                        <span
                          key={s.id}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[11px] font-bold"
                        >
                          {WEEK_DAYS[s.dayOfWeek]} {s.scheduledTime ? `(${s.scheduledTime})` : ''}
                        </span>
                      ))}
                    </div>
                    {plan.enrollment?.startDate && (
                      <p className="text-[11px] text-slate-400">
                        بدأت المتابعة في: {plan.enrollment.startDate}
                        {plan.enrollment.endDate ? ` • تنتهي في: ${plan.enrollment.endDate}` : ' • خطة مستمرة'}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">
                    الخطة غير مرتبطة بجدول أسبوعي محدد؛ يمكنك بدء أي جلسة منها يدوياً في أي وقت تحب.
                  </p>
                )}
              </div>

              {/* Sessions List */}
              <div className="space-y-4">
                {sessions.map((session, sIdx) => {
                  return (
                    <div
                      key={session.id}
                      className="p-4 sm:p-5 rounded-2xl bg-white/5 border border-white/10 space-y-3.5 hover:border-emerald-500/30 transition-all"
                    >
                      {/* Session Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 text-xs font-mono font-black flex items-center justify-center">
                              {sIdx + 1}
                            </span>
                            <h4 className="text-base font-black text-white">{session.name}</h4>
                            {session.weekNumber && (
                              <span className="text-[10px] px-2 py-0.5 rounded-md bg-white/10 text-slate-300">
                                أسبوع {session.weekNumber}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-xs text-slate-400 pr-8">
                            <span className="flex items-center gap-1">
                              <Dumbbell className="w-3.5 h-3.5 text-emerald-400" />
                              {session.items.length} تمارين
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-teal-400" />
                              ~{session.estimatedMinutes || 15} دقيقة
                            </span>
                          </div>
                        </div>

                        {/* Direct Play Button for this session */}
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onStartSession(plan, {
                              sessionId: session.id,
                              sessionName: session.name,
                              enrollmentId: plan.enrollment?.enrollmentId,
                              isAdHoc: true,
                            });
                          }}
                          className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20 cursor-pointer transition-all self-end sm:self-center shrink-0"
                        >
                          <Play className="w-4 h-4 fill-slate-950 stroke-[2.5]" />
                          <span>بدء هذه الجلسة</span>
                        </button>
                      </div>

                      {/* Exercises Grid with GIF Previews */}
                      {session.items.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-white/5">
                          {session.items.map((item, exIdx) => {
                            const ex = exerciseMap.get(item.exerciseId);
                            const sets = item.sets || 1;
                            const isReps = Boolean(item.reps);
                            const valText = isReps
                              ? `${item.reps} تكرار`
                              : `${item.durationSeconds || ex?.durationSeconds || 45} ثانية`;
                            const sidesText = item.sides === 'each' ? ' (لكل جانب)' : '';

                            return (
                              <div
                                key={item.itemId || exIdx}
                                className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 flex items-center gap-3"
                              >
                                {/* Exercise GIF / Thumbnail Preview */}
                                <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-900 border border-slate-800 shrink-0 relative">
                                  <ExerciseAnimation
                                    exercise={ex}
                                    slug={ex?.animationSlug}
                                    category={ex?.category}
                                    staticPreview
                                    showAttribution={false}
                                    className="w-full h-full"
                                  />
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-bold text-white truncate">
                                    {exIdx + 1}. {ex?.arabicName || ex?.name || 'تمرين مخصص'}
                                  </div>
                                  <div className="text-[11px] text-emerald-400 font-medium">
                                    {sets} × {valText}
                                    {sidesText}
                                  </div>
                                  {item.notes && (
                                    <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                      {item.notes}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            /* Tab: Execution History */
            <div className="space-y-3">
              {(!planLogs || planLogs.length === 0) ? (
                <div className="p-8 rounded-2xl bg-white/5 border border-white/10 text-center space-y-2">
                  <History className="w-8 h-8 text-slate-500 mx-auto" />
                  <p className="text-sm font-bold text-slate-200">لم يُسجل تنفيذ لهذه الخطة بعد</p>
                  <p className="text-xs text-slate-400">
                    عند إتمام أي جلسة من هذه الخطة في مشغل التمارين، سيظهر سجل إنجازك هنا بدقة.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {planLogs.map(log => {
                    const dateFormatted = new Date(log.completedAt).toLocaleString('ar-EG', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    });
                    const sessionName = log.snapshot?.sessionName || log.routineName;

                    return (
                      <div
                        key={log.id}
                        className="p-3.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="font-bold text-white flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{sessionName}</span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {dateFormatted} • {log.durationMinutes} دقيقة
                          </div>
                        </div>

                        <div className="text-left shrink-0">
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 font-bold text-[11px]">
                            {log.exercisesCompleted} / {log.totalExercises} تمارين
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
