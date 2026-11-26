import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDexieLiveQuery as useLiveQuery } from '../../hooks/useDexieLiveQuery';
import {
  Flame,
  Play,
  CalendarClock,
  SkipForward,
  CheckCircle2,
  Coffee,
  Calendar,
  BarChart2,
  CheckSquare,
  Armchair,
  Utensils,
  PlusCircle,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { Routine, Exercise, WorkoutOccurrence, NutritionAdherenceStatus } from '../../types';
import { StreakStats, getTodayPlanStatus, db } from '../../db';
import { ActiveWorkoutSessionState } from '../player/workoutSessionStorage';
import {
  getDayHealthScheduleStatus,
  postponeWorkoutOccurrence,
  skipWorkoutOccurrence,
  ensurePlanStructure,
} from '../../db/healthPlanService';
import {
  getActiveNutritionDashboardSummary,
  upsertNutritionDailyLog,
} from '../health/nutrition/nutritionRepository';
import { DeskBreakModal } from '../../components/common/DeskBreakModal';
import { SpaceShell } from '../../components/layout/SpaceShell';
import { WeeklyTracker } from './components/WeeklyTracker';
import { DashboardStatsWidget } from './components/DashboardStatsWidget';
import { getLocalDateString } from '../../utils/dateUtils';
import { useTranslation } from '../../i18n';
import { StartRoutineOptions } from '../planner/PlannerPage';
import { useHealthThemeColor } from '../health/healthTheme';

interface Props {
  todayRoutine: Routine | null;
  isRestDay: boolean;
  streakStats: StreakStats;
  miniRescueRoutine: Routine | null;
  weeklyCompletion?: { [dayOfWeek: number]: boolean };
  exercises?: Exercise[];
  onStartRoutine: (routine: Routine, options?: StartRoutineOptions) => void;
  onOpenSessionDetails?: (routine: Routine, options?: StartRoutineOptions) => void;
  activeResumableSession?: ActiveWorkoutSessionState | null;
  onResumeSession?: () => void;
  onDiscardResumableSession?: () => void;
}

export const HomeDashboard: React.FC<Props> = ({
  streakStats,
  miniRescueRoutine,
  weeklyCompletion = {},
  exercises = [],
  onStartRoutine,
  onOpenSessionDetails,
  activeResumableSession,
  onResumeSession,
  onDiscardResumableSession,
}) => {
  const navigate = useNavigate();
  const { t, language } = useTranslation();
  const { setThemeColor, isBlue } = useHealthThemeColor();
  const [showDeskBreakModal, setShowDeskBreakModal] = useState<boolean>(false);
  const [postponingOcc, setPostponingOcc] = useState<WorkoutOccurrence | null>(null);
  const [postponeDate, setPostponeDate] = useState<string>(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return getLocalDateString(tomorrow);
  });
  const [skippingOcc, setSkippingOcc] = useState<WorkoutOccurrence | null>(null);
  const [skipReason, setSkipReason] = useState<string>('');
  const [showAdHocPicker, setShowAdHocPicker] = useState<boolean>(false);

  const todayStr = getLocalDateString();

  const liveData = useLiveQuery(
    async () => {
      const [dayStatus, planStatus, routines, nutritionSummary] = await Promise.all([
        getDayHealthScheduleStatus(todayStr),
        getTodayPlanStatus(todayStr),
        db.routines.toArray(),
        getActiveNutritionDashboardSummary(db, todayStr),
      ]);
      return {
        dayStatus,
        planStatus,
        routines: routines
          .filter(r => !r.isArchived)
          .map(r => ensurePlanStructure(r, exercises)),
        nutritionSummary,
      };
    },
    [todayStr, exercises.length],
    null
  );

  const dayStatus = liveData?.dayStatus;
  const planStatus = liveData?.planStatus || null;
  const availableRoutines = liveData?.routines || [];
  const nutritionSummary = liveData?.nutritionSummary || null;

  const streakDaysText =
    streakStats.currentStreak === 1
      ? t('day')
      : streakStats.currentStreak === 2
      ? t('twoDays')
      : streakStats.currentStreak <= 10
      ? t('days')
      : language === 'ar'
      ? 'يوماً'
      : 'Days';

  const handleLaunchRoutine = (routine: Routine, options?: StartRoutineOptions) => {
    if (onOpenSessionDetails) {
      onOpenSessionDetails(routine, options);
    } else {
      onStartRoutine(routine, options);
    }
  };

  const handleStartOccurrence = (occ: WorkoutOccurrence) => {
    const routine = availableRoutines.find(r => r.id === occ.routineId);
    if (!routine) return;
    handleLaunchRoutine(routine, {
      occurrenceId: occ.occurrenceId,
      scheduleId: occ.scheduleId,
      sessionId: occ.sessionId,
      sessionName: occ.sessionName,
      enrollmentId: occ.enrollmentId,
      isAdHoc: false,
    });
  };

  const handleConfirmPostpone = async () => {
    if (!postponingOcc || !postponeDate) return;
    await postponeWorkoutOccurrence({
      scheduleId: postponingOcc.scheduleId,
      originalDate: postponingOcc.originalDate,
      postponedToDate: postponeDate,
      occurrenceId: postponingOcc.occurrenceId,
      enrollmentId: postponingOcc.enrollmentId,
    });
    setPostponingOcc(null);
  };

  const handleConfirmSkip = async () => {
    if (!skippingOcc) return;
    await skipWorkoutOccurrence({
      scheduleId: skippingOcc.scheduleId,
      originalDate: skippingOcc.originalDate,
      reason: skipReason.trim() || undefined,
      occurrenceId: skippingOcc.occurrenceId,
      enrollmentId: skippingOcc.enrollmentId,
    });
    setSkippingOcc(null);
    setSkipReason('');
  };

  const handleQuickNutritionStatus = async (status: NutritionAdherenceStatus) => {
    if (!nutritionSummary) return;
    await upsertNutritionDailyLog(db, nutritionSummary.plan.id, status, todayStr);
  };

  return (
    <SpaceShell
      icon="🏋️"
      title={language === 'ar' ? 'اليوم في الصحة والرياضة' : 'Health & Fitness Today'}
      subtitle={
        dayStatus?.isPlannedRestDay
          ? 'اليوم محدد كيوم راحة واستشفاء مخطط'
          : dayStatus?.dueOccurrences.length
          ? `لديك ${dayStatus.dueOccurrences.length} ${dayStatus.dueOccurrences.length === 1 ? 'جلسة مجدولة' : 'جلسات مجدولة'} اليوم`
          : 'تابع تمارينك اليومية، خططك، ونظامك الغذائي ببساطة ومرونة'
      }
      badge={
        <button
          type="button"
          onClick={() => navigate('/health/progress')}
          className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl liquid-glass-pill text-xs font-bold text-amber-400 hover:bg-white/10 transition-colors shrink-0 select-none cursor-pointer"
          title="السجل والمتابعة"
        >
          <Flame className="w-4 h-4 fill-amber-400 text-amber-400" />
          <span>
            {streakStats.currentStreak} {streakDaysText}
          </span>
        </button>
      }
    >
      <DeskBreakModal
        isOpen={showDeskBreakModal}
        onClose={() => setShowDeskBreakModal(false)}
        onComplete={() => setShowDeskBreakModal(false)}
      />

      <div className="space-y-5 pb-16 w-full">
        {/* Active Resumable Session Alert Banner */}
        {activeResumableSession && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/80 via-slate-900 to-teal-950/80 border border-emerald-500/40 shadow-lg shadow-emerald-950/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-fadeIn">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                <RotateCcw className="w-5 h-5 animate-spin-slow" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-emerald-400">
                    تمرين معلّق اليوم
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                    جاهز للاستكمال
                  </span>
                </div>
                <h4 className="text-sm font-bold text-white mt-0.5">
                  {activeResumableSession.sessionName || activeResumableSession.routineName}
                </h4>
                <p className="text-xs text-slate-400">
                  توقفت عند التمرين رقم {activeResumableSession.currentIndex + 1} ({Math.round(activeResumableSession.totalElapsedTime / 60)} دقيقة مسجلة)
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              {onDiscardResumableSession && (
                <button
                  type="button"
                  onClick={onDiscardResumableSession}
                  className="px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-rose-950/40 text-slate-400 hover:text-rose-300 border border-slate-700 hover:border-rose-800/40 text-xs font-bold transition-colors"
                >
                  تجاهل والبدء مجدداً
                </button>
              )}
              {onResumeSession && (
                <button
                  type="button"
                  onClick={onResumeSession}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-md shadow-emerald-500/20 transition-all hover:scale-[1.02]"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>استكمال الجلسة الآن</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Secondary Links Bar (without duplicating SpaceContextBar primary tabs) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-2xl bg-slate-900/60 border border-slate-800/80">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/health/progress')}
              className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-cyan-300 flex items-center gap-1.5 transition-colors"
            >
              <BarChart2 className="w-3.5 h-3.5" />
              <span>السجل والمتابعة</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/health/tasks')}
              className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-indigo-300 flex items-center gap-1.5 transition-colors"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>مهام الصحة</span>
            </button>

            <button
              type="button"
              onClick={() => setShowDeskBreakModal(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-amber-300 flex items-center gap-1.5 transition-colors"
            >
              <Armchair className="w-3.5 h-3.5" />
              <span>استراحة المكتب (3 د)</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Health Theme Color Switcher (Emerald vs Home Workout Blue) */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
              <button
                type="button"
                onClick={() => setThemeColor('emerald')}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 ${
                  !isBlue
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="الثيم الزمردي الطبي الافتراضي"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>زمردي</span>
              </button>
              <button
                type="button"
                onClick={() => setThemeColor('blue')}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 ${
                  isBlue
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="ثيم أزرق هوم وورك آوت (Home Workout Blue)"
              >
                <span className="w-2 h-2 rounded-full bg-blue-400" />
                <span>أزرق رياضي</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowAdHocPicker(prev => !prev)}
              className={`px-3.5 py-1.5 rounded-xl ${
                isBlue
                  ? 'bg-blue-600/15 hover:bg-blue-600/25 border-blue-500/30 text-blue-300'
                  : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/30 text-emerald-300'
              } border text-xs font-bold flex items-center gap-1.5 transition-colors`}
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>تمرين إضافي خارج الجدول</span>
            </button>
          </div>
        </div>

        {/* Ad-Hoc Workout Picker Drawer */}
        {showAdHocPicker && (
          <div className="p-4 rounded-2xl bg-slate-900 border border-emerald-500/30 space-y-3 animate-fadeIn">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-black text-white">بدء تمرين إضافي الآن (خارج الجدول)</h4>
                <p className="text-[11px] text-slate-400">
                  يُسجل كتمرين إضافي دون التأثير على جلساتك المجدولة إلا إذا اخترت ربطه عند الإنهاء
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdHocPicker(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                إغلاق
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              {availableRoutines.map(routine => (
                <button
                  key={routine.id}
                  type="button"
                  onClick={() => {
                    setShowAdHocPicker(false);
                    handleLaunchRoutine(routine, {
                      sessionId: routine.sessions?.[0]?.id,
                      sessionName: routine.sessions?.[0]?.name,
                      enrollmentId: routine.enrollment?.enrollmentId,
                      isAdHoc: true,
                    });
                  }}
                  className="p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-right flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{routine.name}</div>
                    <div className="text-[10px] text-slate-400">
                      {routine.exerciseIds.length} تمرين • ~{routine.totalEstimatedMinutes || 15} د
                    </div>
                  </div>
                  <Play className="w-4 h-4 text-emerald-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Conflict Review Alert if present */}
        {dayStatus && dayStatus.hasConflictReview && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="text-xs text-amber-100">
                يوجد تعارض محفوظ في جدول التمارين يحتاج مراجعتك.
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/health/plans')}
              className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-black shrink-0"
            >
              مراجعة الجدول
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          {/* Main Column: Today's Workouts + Single Concise Nutrition Card */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-5">
            {/* TODAY'S SCHEDULED SESSIONS OR REST / UNSCHEDULED STATE */}
            {dayStatus && dayStatus.occurrences.filter(o => o.status !== 'postponed').length > 0 ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-black text-white">
                    جلسات اليوم ({dayStatus.occurrences.filter(o => o.status !== 'postponed').length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => navigate('/health/plans')}
                    className="text-xs text-emerald-400 hover:underline font-bold"
                  >
                    تعديل الجدول
                  </button>
                </div>

                {dayStatus.occurrences
                  .filter(o => o.status !== 'postponed')
                  .map(occ => {
                    const isCompleted = occ.status === 'completed' || occ.status === 'partial';
                    const isSkipped = occ.status === 'skipped';
                    return (
                      <div
                        key={occ.occurrenceId}
                        className={`p-5 rounded-3xl border transition-all space-y-4 ${
                          isCompleted
                            ? 'bg-emerald-950/20 border-emerald-500/30'
                            : isSkipped
                            ? 'bg-slate-900/40 border-slate-800/70 opacity-75'
                            : 'bg-slate-900/90 border-slate-800'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-base sm:text-lg font-black text-white">
                                {occ.routineName}
                                {occ.sessionName && occ.sessionName !== occ.routineName
                                  ? ` — ${occ.sessionName}`
                                  : ''}
                              </h4>
                              {occ.isPostponedTarget && (
                                <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[10px] font-bold">
                                  مؤجلة إلى اليوم
                                </span>
                              )}
                              {occ.status === 'completed' && (
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-bold flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  مكتملة
                                </span>
                              )}
                              {occ.status === 'partial' && (
                                <span className="px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-300 text-[11px] font-bold">
                                  مكتملة جزئياً
                                </span>
                              )}
                              {occ.status === 'skipped' && (
                                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[11px] font-bold">
                                  متخطاة {occ.skipReason ? `(${occ.skipReason})` : ''}
                                </span>
                              )}
                            </div>

                            <div className="text-xs text-slate-400 flex items-center gap-3">
                              <span>
                                {occ.scheduledTime ? `⏰ ${occ.scheduledTime}` : '🕒 وقت مرن اليوم'}
                              </span>
                              <span>•</span>
                              <span>~{occ.durationMinutes || 15} دقيقة</span>
                            </div>
                          </div>

                          {occ.status === 'scheduled' && (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleStartOccurrence(occ)}
                                className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg shadow-emerald-500/20"
                              >
                                <Play className="w-4 h-4 fill-slate-950" />
                                <span>بدء الجلسة</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setPostponingOcc(occ)}
                                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1"
                                title="تأجيل هذه الجلسة ليوم آخر دون إزاحة جدول الأسبوع"
                              >
                                <CalendarClock className="w-3.5 h-3.5 text-indigo-400" />
                                <span>تأجيل</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setSkippingOcc(occ)}
                                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center gap-1"
                                title="تخطي هذه الجلسة لليوم فقط"
                              >
                                <SkipForward className="w-3.5 h-3.5 text-amber-400" />
                                <span>تخطي</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            ) : dayStatus?.isPlannedRestDay ? (
              /* Explicit Planned Rest Day */
              <div className="p-6 rounded-3xl bg-gradient-to-br from-teal-950/30 via-slate-900 to-slate-900 border border-teal-500/30 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400">
                    <Coffee className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="px-2.5 py-0.5 rounded-full bg-teal-500/15 text-teal-300 text-[10px] font-bold">
                      يوم راحة مخطط
                    </span>
                    <h3 className="text-lg font-black text-white mt-0.5">
                      {dayStatus.restReason || 'يوم راحة واستشفاء مخطط'}
                    </h3>
                  </div>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  أيام الراحة المخططة جزء أساسي من التقدم ولا تُحتسب أبداً كأيام فائتة. يمكنك أخذ راحة كاملة أو تشغيل جلسة خفيفة إضافية إذا رغبت.
                </p>
                <div className="flex flex-wrap gap-2.5">
                  {miniRescueRoutine && (
                    <button
                      type="button"
                      onClick={() =>
                        handleLaunchRoutine(miniRescueRoutine, {
                          isAdHoc: true,
                        })
                      }
                      className="px-4 py-2 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 border border-teal-500/40 text-teal-200 font-bold text-xs flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>جلسة إطالة خفيفة ({miniRescueRoutine.name})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('/health/plans')}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1.5"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>إدارة خططي وجدولي</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Unscheduled Day (clearly distinguished from Planned Rest Day) */
              <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px] font-bold">
                      بدون جدول اليوم
                    </span>
                    <h3 className="text-lg font-black text-white mt-0.5">
                      لا توجد جلسات مجدولة اليوم
                    </h3>
                  </div>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  لم تقم بجدولة جلسة لهذا اليوم بعد. يمكنك بدء أي تمرين فوراً بدون جدول، أو تنظيم جدولك الأسبوعي في صفحة خططي.
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowAdHocPicker(true)}
                    className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 fill-slate-950" />
                    <span>بدء تمرين الآن</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/health/plans')}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1.5"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>فتح خططي وجدول التمارين</span>
                  </button>
                </div>
              </div>
            )}

            {/* ONE CONCISE NUTRITION CARD (Batch 2 Requirement) */}
            {nutritionSummary ? (
              <div className="p-5 rounded-3xl bg-slate-900/85 border border-emerald-500/25 space-y-3.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                      <Utensils className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-emerald-400">نظامي الغذائي النشط</span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-800 text-[10px] text-slate-300">
                          آخر 7 أيام: {nutritionSummary.adherence7Days.adhered} التزام
                        </span>
                      </div>
                      <h4 className="text-sm font-black text-white">{nutritionSummary.plan.title}</h4>
                      <p className="text-xs text-slate-400">{nutritionSummary.summaryText}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('/health/nutrition')}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-emerald-300"
                  >
                    عرض نظامي
                  </button>
                </div>

                {/* Quick Daily Adherence Buttons */}
                <div className="pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-300 font-bold">متابعة اليوم:</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'adhered', label: 'التزمت ✅', activeCls: 'bg-emerald-500 text-slate-950' },
                        { id: 'partial', label: 'جزئياً ⚖️', activeCls: 'bg-amber-500 text-slate-950' },
                        { id: 'not_adhered', label: 'لم ألتزم ❌', activeCls: 'bg-rose-500 text-white' },
                      ] as const
                    ).map(opt => {
                      const isSelected = nutritionSummary.todayStatus === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleQuickNutritionStatus(opt.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                            isSelected
                              ? opt.activeCls
                              : 'bg-slate-950 border border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-900/50 border border-slate-800/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Utensils className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-xs text-slate-300">
                    يمكنك تدوين نظامك الغذائي الشخصي وربطه بوصفات المنزل في صفحة التغذية.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/health/nutrition')}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-emerald-300 shrink-0"
                >
                  فتح التغذية
                </button>
              </div>
            )}
          </div>

          {/* Secondary Column: Weekly Tracker & Stats Widget */}
          <div className="lg:col-span-5 xl:col-span-4 space-y-5">
            <WeeklyTracker planStatus={planStatus} weeklyCompletion={weeklyCompletion} />
            <DashboardStatsWidget streakStats={streakStats} />
          </div>
        </div>
      </div>

      {/* Postpone Occurrence Modal */}
      {postponingOcc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-sm w-full p-5 space-y-4">
            <h4 className="text-base font-black text-white">تأجيل الجلسة ليوم آخر</h4>
            <p className="text-xs text-slate-400">
              سيتم نقل هذه الجلسة فقط ({postponingOcc.routineName}) إلى التاريخ المحدد دون تغيير جدولك الأسبوعي أو استبدال جلسات ذلك اليوم.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">اختر التاريخ البديل</label>
              <input
                type="date"
                min={todayStr}
                value={postponeDate}
                onChange={e => setPostponeDate(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPostponingOcc(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmPostpone}
                className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black"
              >
                تأكيد التأجيل
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Skip Occurrence Modal */}
      {skippingOcc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-sm w-full p-5 space-y-4">
            <h4 className="text-base font-black text-white">تخطي الجلسة لليوم</h4>
            <p className="text-xs text-slate-400">
              ستُسجل الجلسة كمتخطاة لليوم فقط ولن تُحتسب كمكتملة.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">سبب التخطي (اختياري)</label>
              <input
                type="text"
                placeholder="مثال: إرهاق، سفر، ضيق وقت..."
                value={skipReason}
                onChange={e => setSkipReason(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setSkippingOcc(null);
                  setSkipReason('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmSkip}
                className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-black"
              >
                تأكيد التخطي
              </button>
            </div>
          </div>
        </div>
      )}
    </SpaceShell>
  );
};
