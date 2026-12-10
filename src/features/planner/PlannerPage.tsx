import React, { useState, useMemo, useRef } from 'react';
import { Alert, Button, Dropdown } from 'antd';
import { HealthUIProvider } from '../../components/common/HealthUIProvider';
import { useDexieLiveQuery as useLiveQuery } from '../../hooks/useDexieLiveQuery';
import {
  Plus,
  Play,
  Pause,
  RotateCcw,
  Copy,
  Archive,
  Trash2,
  Edit3,
  Calendar,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Coffee,
  Sparkles,
  Layers,
  Dumbbell,
  MoreVertical,
} from 'lucide-react';
import { Exercise, Routine, WeeklyScheduleItem, WorkoutScheduleEntry } from '../../types';
import { ActiveWorkoutSessionState } from '../player/workoutSessionStorage';
import { SlidingTabs } from '../../components/common/SlidingTabs';
import { SpaceShell } from '../../components/layout/SpaceShell';
import { TrainingPlanView } from './TrainingPlanView';
import { PlanDetailsModal } from './components/PlanDetailsModal';
import { ScheduleEditorModal } from './components/ScheduleEditorModal';
import { db } from '../../db/database';
import {
  ensurePlanStructure,
  FOUR_WEEK_TEMPLATE_PLAN_ID,
  buildFourWeekTemplatePlan,
  duplicateWorkoutPlan,
  archiveWorkoutPlan,
  deleteWorkoutPlanWithOptions,
  startPlanEnrollment,
  pausePlanEnrollment,
  resumePlanEnrollment,
  restartPlanEnrollment,
  computeScheduleDurationPreview,
  resolveScheduleConflict,
  scheduleWorkoutSession,
} from '../../db/healthPlanService';
import { seedHealthAndHomeDemoData } from '../../db/demoDataSeeder';
import { getLocalDateString } from '../../utils/dateUtils';

export interface StartRoutineOptions {
  sessionId?: string;
  sessionName?: string;
  scheduleId?: string;
  occurrenceId?: string;
  enrollmentId?: string;
  isAdHoc?: boolean;
}

interface PlannerPageProps {
  exercises: Exercise[];
  weeklySchedule?: WeeklyScheduleItem[];
  routines: Routine[];
  onStartRoutine: (routine: Routine, options?: StartRoutineOptions) => void;
  onOpenSessionDetails?: (routine: Routine, options?: StartRoutineOptions) => void;
  activeResumableSession?: ActiveWorkoutSessionState | null;
  onResumeSession?: () => void;
  onUpdateScheduleDay?: (dayOfWeek: number, routineId: string | null) => void;
  onApplyPreset?: (presetType: '3days' | '4days' | 'daily') => void;
  onCreateCustomRoutine: () => void;
  onEditRoutine: (routine: Routine) => void;
  onDeleteRoutine: (routineId: string) => void;
}

const WEEK_DAYS = [
  { dayOfWeek: 6, label: 'السبت' },
  { dayOfWeek: 0, label: 'الأحد' },
  { dayOfWeek: 1, label: 'الاثنين' },
  { dayOfWeek: 2, label: 'الثلاثاء' },
  { dayOfWeek: 3, label: 'الأربعاء' },
  { dayOfWeek: 4, label: 'الخميس' },
  { dayOfWeek: 5, label: 'الجمعة' },
];

export const PlannerPage: React.FC<PlannerPageProps> = ({
  exercises,
  routines: propRoutines,
  onStartRoutine,
  onOpenSessionDetails,
  activeResumableSession: _activeResumableSession,
  onResumeSession: _onResumeSession,
  onCreateCustomRoutine,
  onEditRoutine,
}) => {
  const handleLaunchRoutine = (routine: Routine, options?: StartRoutineOptions) => {
    if (onOpenSessionDetails) {
      onOpenSessionDetails(routine, options);
    } else {
      onStartRoutine(routine, options);
    }
  };
  const [activeTab, setActiveTab] = useState<'my-plans' | 'schedule' | 'templates'>('my-plans');
  const [showArchived, setShowArchived] = useState(false);
  const [planToDelete, setPlanToDelete] = useState<Routine | null>(null);
  const [selectedPlanForDetails, setSelectedPlanForDetails] = useState<Routine | null>(null);
  const [planToSchedule, setPlanToSchedule] = useState<Routine | null>(null);

  // Schedule Builder Form State
  const [isAddingSchedule, setIsAddingSchedule] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [selectedDays, setSelectedDays] = useState<number[]>([6, 1, 3]);
  const [scheduledTime, setScheduledTime] = useState<string>('');
  const [startDate, setStartDate] = useState<string>(getLocalDateString());
  const [useDuration, setUseDuration] = useState<boolean>(false);
  const [durationValue, setDurationValue] = useState<number>(4);
  const [durationUnit, setDurationUnit] = useState<'days' | 'weeks'>('weeks');
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const scheduleSavingRef = useRef(false);

  const liveRoutines = useLiveQuery(() => db.routines.toArray(), [], propRoutines);
  const liveSchedules = useLiveQuery(() => db.workoutSchedules.toArray(), [], [] as WorkoutScheduleEntry[]);

  const normalizedPlans = useMemo(
    () => (liveRoutines || propRoutines).map(r => ensurePlanStructure(r, exercises)),
    [liveRoutines, propRoutines, exercises]
  );

  const visiblePlans = useMemo(() => {
    return normalizedPlans.filter(p => {
      if (showArchived) return true;
      return !p.isArchived;
    });
  }, [normalizedPlans, showArchived]);

  const conflictDays = useMemo(() => {
    const byDay = new Map<number, WorkoutScheduleEntry[]>();
    for (const entry of liveSchedules) {
      if (entry.conflictReview) {
        const list = byDay.get(entry.dayOfWeek) || [];
        list.push(entry);
        byDay.set(entry.dayOfWeek, list);
      }
    }
    return Array.from(byDay.entries());
  }, [liveSchedules]);

  const selectedPlanObj = useMemo(
    () => visiblePlans.find(p => p.id === selectedPlanId) || visiblePlans[0] || null,
    [visiblePlans, selectedPlanId]
  );

  const durationPreview = useMemo(() => {
    if (!useDuration || !startDate || selectedDays.length === 0) return null;
    return computeScheduleDurationPreview({
      startDate,
      durationValue,
      durationUnit,
      scheduledDaysOfWeek: selectedDays,
    });
  }, [useDuration, startDate, durationValue, durationUnit, selectedDays]);

  const handleOpenAddSchedule = (presetDay?: number, presetPlanId?: string) => {
    const defaultPlan = presetPlanId
      ? visiblePlans.find(p => p.id === presetPlanId)
      : visiblePlans[0];
    setSelectedPlanId(defaultPlan?.id || '');
    setSelectedSessionId(defaultPlan?.sessions?.[0]?.id || '');
    setStartDate(getLocalDateString());
    setScheduleError(null);
    if (typeof presetDay === 'number') {
      setSelectedDays([presetDay]);
    }
    setIsAddingSchedule(true);
    setActiveTab('schedule');
  };

  const handleSaveScheduleSlots = async () => {
    const plan = selectedPlanObj;
    if (!plan || selectedDays.length === 0 || scheduleSavingRef.current) return;
    scheduleSavingRef.current = true;
    setIsSavingSchedule(true);
    setScheduleError(null);
    try {
      await scheduleWorkoutSession({
        planId: plan.id,
        sessionId: selectedSessionId,
        days: selectedDays,
        scheduledTime,
        startDate,
        duration: useDuration ? { value: durationValue, unit: durationUnit } : undefined,
      });
      setIsAddingSchedule(false);
    } catch (error) {
      setScheduleError(error instanceof Error ? error.message : 'تعذر حفظ الجدول. حاول مرة أخرى.');
    } finally {
      scheduleSavingRef.current = false;
      setIsSavingSchedule(false);
    }
  };

  const handleTogglePlannedRestDay = async (dayOfWeek: number) => {
    const existingRest = liveSchedules.find(s => s.dayOfWeek === dayOfWeek && s.isRestDay);
    if (existingRest) {
      await db.workoutSchedules.delete(existingRest.id);
    } else {
      const restEntry: WorkoutScheduleEntry = {
        id: `ws-rest-${dayOfWeek}`,
        dayOfWeek,
        routineId: '',
        scheduledTime: '',
        sessionLabel: 'يوم راحة مخطط',
        durationMinutes: 0,
        isEnabled: true,
        isRestDay: true,
        restReason: 'يوم راحة واستشفاء مخطط',
      };
      await db.workoutSchedules.put(restEntry);
    }
  };

  const handleActivateFourWeekTemplate = async () => {
    const existing = await db.routines.get(FOUR_WEEK_TEMPLATE_PLAN_ID);
    const plan = existing || buildFourWeekTemplatePlan(exercises);
    await db.routines.put({
      ...plan,
      isArchived: false,
      isCustom: true,
    });
    await startPlanEnrollment(db, FOUR_WEEK_TEMPLATE_PLAN_ID, getLocalDateString());
    setActiveTab('my-plans');
  };

  const handleDuplicateFourWeekTemplate = async () => {
    const existing = await db.routines.get(FOUR_WEEK_TEMPLATE_PLAN_ID);
    if (!existing) {
      const template = buildFourWeekTemplatePlan(exercises);
      await db.routines.put(template);
    }
    const copy = await duplicateWorkoutPlan(db, FOUR_WEEK_TEMPLATE_PLAN_ID, 'نسخة مخصصة — خطة الظهر (4 أسابيع)');
    if (copy) {
      setActiveTab('my-plans');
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

  return (
    <HealthUIProvider>
    <SpaceShell
      icon="📋"
      title="خططي وجدول التمارين"
      subtitle="أنشئ خطتك في ثوانٍ، أو جدول جلساتك الأسبوعية بحرية تامة"
    >
      <div className="space-y-6 pb-20">
        {/* Primary Sub-Navigation */}
        <SlidingTabs
          tabs={[
            { id: 'my-plans', label: 'خططي' },
            { id: 'schedule', label: 'جدول التمارين' },
            { id: 'templates', label: 'قوالب ومراجع اختيارية' },
          ]}
          activeTab={activeTab}
          onChange={tab => setActiveTab(tab as 'my-plans' | 'schedule' | 'templates')}
          fullWidth
          className="max-w-xl mx-auto"
        />

        {/* Conflict Review Alert Banner */}
        {conflictDays.length > 0 && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-amber-200">
                  مراجعة تعارضات الجدول المحفوظة ({conflictDays.length})
                </h4>
                <p className="text-xs text-amber-100/80">
                  تم دمج جدولك السابق مع الجدول الموحد دون حذف أي جلسة. يرجى مراجعة الأيام التالية لتأكيد إبقاء الجلستين معاً أو اختيار جلسة واحدة:
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {conflictDays.map(([dayOfWeek, entries]) => {
                const dayLabel = WEEK_DAYS.find(d => d.dayOfWeek === dayOfWeek)?.label || `يوم ${dayOfWeek}`;
                return (
                  <div
                    key={dayOfWeek}
                    className="p-3 rounded-xl bg-slate-950/70 border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="text-xs text-slate-200">
                      <strong className="text-amber-300">{dayLabel}:</strong>{' '}
                      {entries.map(e => e.sessionLabel || e.routineId).join(' + ')}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          resolveScheduleConflict(
                            db,
                            dayOfWeek,
                            entries.map(e => e.id)
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-bold hover:bg-emerald-500/30"
                      >
                        إبقاء الجلستين معاً
                      </button>
                      {entries.map(entry => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => resolveScheduleConflict(db, dayOfWeek, [entry.id])}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 text-xs font-bold hover:bg-slate-700"
                        >
                          إبقاء ({entry.sessionLabel || 'جلسة'}) فقط
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 1: MY PLANS */}
        {activeTab === 'my-plans' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-white">خططي المحفوظة ({visiblePlans.length})</h3>
                <p className="text-xs text-slate-400">
                  يمكنك تشغيل أي خطة فوراً، أو جدولتها، أو إيقافها مؤقتاً واستئنافها في أي وقت
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowArchived(prev => !prev)}
                  className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-300 hover:text-white"
                >
                  {showArchived ? 'إخفاء المؤرشفة' : 'عرض المؤرشفة'}
                </button>
                <button
                  type="button"
                  onClick={onCreateCustomRoutine}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg shadow-emerald-500/20"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                  <span>إنشاء خطة جديدة</span>
                </button>
              </div>
            </div>

            {visiblePlans.length === 0 ? (
              <div className="p-8 rounded-3xl bg-slate-900/60 border border-slate-800 text-center space-y-3">
                <p className="text-sm font-bold text-slate-200">لا توجد خطط محفوظة حالياً</p>
                <p className="text-xs text-slate-400">
                  أنشئ خطتك الأولى باسم الخطة واختيار التمارين فقط، أو استكشف القوالب الاختيارية.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={onCreateCustomRoutine}
                    className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-500/20"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إنشاء خطة الآن</span>
                  </button>
                  <button
                    type="button"
                    disabled={demoLoading}
                    onClick={handleLoadDemoData}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-400 font-bold text-xs inline-flex items-center gap-1.5 border border-emerald-500/20 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    <span>{demoLoading ? 'جارٍ التحميل…' : 'تحميل بيانات تجريبية (Demo)'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visiblePlans.map(plan => {
                  const sessions = plan.sessions || [];
                  const status = plan.enrollment?.status;
                  const isScheduled = liveSchedules.some(
                    s => s.routineId === plan.id && s.isEnabled && !s.isRestDay
                  );

                  return (
                    <div
                      key={plan.id}
                      className="p-4 sm:p-5 rounded-3xl bg-slate-900/80 border border-slate-800/90 flex flex-col justify-between gap-4 hover:border-slate-700 transition-colors"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-base font-black text-white">{plan.name}</h4>
                              {status === 'active' && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
                                  نشطة
                                </span>
                              )}
                              {status === 'paused' && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-bold">
                                  متوقفة مؤقتاً
                                </span>
                              )}
                              {plan.isArchived && (
                                <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px] font-bold">
                                  مؤرشفة
                                </span>
                              )}
                              {isScheduled && (
                                <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-[10px] font-bold">
                                  مجدولة
                                </span>
                              )}
                            </div>
                            {plan.description && (
                              <p className="text-xs text-slate-400 mt-1 line-clamp-2">{plan.description}</p>
                            )}
                          </div>

                          <span className="px-2.5 py-1 rounded-xl bg-slate-950 border border-slate-800 text-[10px] font-bold text-slate-300 shrink-0">
                            {plan.tag || 'مخصص'}
                          </span>
                        </div>

                        {/* Metrics */}
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                          <span className="flex items-center gap-1">
                            <Layers className="w-3.5 h-3.5 text-indigo-400" />
                            {sessions.length} {sessions.length === 1 ? 'جلسة' : 'جلسات'}
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <Dumbbell className="w-3.5 h-3.5 text-emerald-400" />
                            {plan.exerciseIds.length} تمرين
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-teal-400" />
                            ~{plan.totalEstimatedMinutes || 15} د
                          </span>
                        </div>

                        {/* Sessions list with direct play button per session */}
                        {sessions.length > 1 ? (
                          <div className="space-y-1.5 pt-2 border-t border-slate-800/70">
                            <div className="text-[11px] font-bold text-slate-300">جلسات الخطة:</div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {sessions.map(s => (
                                <div
                                  key={s.id}
                                  className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800/80 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-slate-200 truncate">{s.name}</div>
                                    <div className="text-[10px] text-slate-400">{s.items.length} تمارين</div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleLaunchRoutine(plan, {
                                        sessionId: s.id,
                                        sessionName: s.name,
                                        enrollmentId: plan.enrollment?.enrollmentId,
                                        isAdHoc: true,
                                      })
                                    }
                                    className="p-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 transition-colors"
                                    title={`بدء ${s.name}`}
                                  >
                                    <Play className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : null}
                      </div>

                      {/* Plan Lifecycle & Edit Actions */}
                      <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleLaunchRoutine(plan, {
                                sessionId: sessions[0]?.id,
                                sessionName: sessions[0]?.name,
                                enrollmentId: plan.enrollment?.enrollmentId,
                                isAdHoc: true,
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs flex items-center gap-1 hover:bg-emerald-400 transition-colors"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>بدء الآن</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setSelectedPlanForDetails(plan)}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1 transition-colors"
                          >
                            <Layers className="w-3.5 h-3.5 text-teal-400" />
                            <span>فتح الخطة</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setPlanToSchedule(plan)}
                            className="px-2.5 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 font-bold text-xs flex items-center gap-1 transition-colors"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            <span>جدولة</span>
                          </button>

                          {status === 'active' ? (
                            <button
                              type="button"
                              onClick={() => pausePlanEnrollment(db, plan.id, 'إيقاف مؤقت من المستخدم')}
                              className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-bold text-xs flex items-center gap-1 transition-colors"
                              title="إيقاف الخطة مؤقتاً (يوقف التذكيرات والجلسات المستحقة دون احتساب تقصير)"
                            >
                              <Pause className="w-3.5 h-3.5" />
                              <span>إيقاف مؤقت</span>
                            </button>
                          ) : status === 'paused' ? (
                            <button
                              type="button"
                              onClick={() => resumePlanEnrollment(db, plan.id)}
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-bold text-xs flex items-center gap-1 transition-colors"
                            >
                              <Play className="w-3.5 h-3.5" />
                              <span>استئناف</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startPlanEnrollment(db, plan.id)}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition-colors"
                            >
                              تفعيل
                            </button>
                          )}
                        </div>

                        {/* Modern AntD Dropdown for Plan Actions */}
                        <HealthUIProvider>
                          <Dropdown
                            trigger={['click']}
                            placement="bottomLeft"
                            menu={{
                              items: [
                                {
                                  key: 'details',
                                  icon: <Layers className="w-4 h-4 text-emerald-400" />,
                                  label: 'تفاصيل الخطة والسجل',
                                  onClick: () => setSelectedPlanForDetails(plan),
                                },
                                {
                                  key: 'edit',
                                  icon: <Edit3 className="w-4 h-4 text-cyan-400" />,
                                  label: 'تعديل الخطة',
                                  onClick: () => onEditRoutine(plan),
                                },
                                {
                                  key: 'schedule',
                                  icon: <Calendar className="w-4 h-4 text-indigo-400" />,
                                  label: 'جدولة الخطة والمدة',
                                  onClick: () => setPlanToSchedule(plan),
                                },
                                {
                                  key: 'duplicate',
                                  icon: <Copy className="w-4 h-4 text-emerald-400" />,
                                  label: 'نسخ الخطة كقالب جديد',
                                  onClick: () => duplicateWorkoutPlan(db, plan.id),
                                },
                                ...(plan.enrollment
                                  ? [
                                      {
                                        key: 'restart',
                                        icon: <RotateCcw className="w-4 h-4 text-blue-400" />,
                                        label: 'إعادة البدء من البداية',
                                        onClick: () => restartPlanEnrollment(db, plan.id),
                                      },
                                    ]
                                  : []),
                                {
                                  key: 'archive',
                                  icon: <Archive className="w-4 h-4 text-amber-400" />,
                                  label: plan.isArchived ? 'إلغاء الأرشفة' : 'أرشفة الخطة',
                                  onClick: () => archiveWorkoutPlan(db, plan.id, !plan.isArchived),
                                },
                                {
                                  type: 'divider',
                                },
                                {
                                  key: 'delete',
                                  danger: true,
                                  icon: <Trash2 className="w-4 h-4 text-rose-400" />,
                                  label: 'حذف الخطة...',
                                  onClick: () => setPlanToDelete(plan),
                                },
                              ],
                            }}
                          >
                            <button
                              type="button"
                              className="p-1.5 rounded-xl bg-slate-850 hover:bg-slate-750 text-slate-300 hover:text-white border border-slate-800 transition-colors flex items-center justify-center cursor-pointer"
                              title="خيارات الخطة"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>
                          </Dropdown>
                        </HealthUIProvider>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: UNIFIED SCHEDULE */}
        {activeTab === 'schedule' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-white">جدول التمارين الموحد</h3>
                <p className="text-xs text-slate-400">
                  جدول جلسة أو أكثر في نفس اليوم، أو حدد أيام الراحة المخططة بوضوح
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleOpenAddSchedule()}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-xs flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>إضافة جلسة للجدول</span>
              </button>
            </div>

            {/* Add Schedule Drawer / Form */}
            {isAddingSchedule && (
              <div className="p-5 rounded-3xl bg-slate-900 border border-emerald-500/40 space-y-4 animate-fadeIn">
                {scheduleError && <Alert type="error" showIcon title={scheduleError} />}
                {selectedPlanObj?.enrollment?.status === 'paused' && <Alert type="info" title="الخطة متوقفة مؤقتًا. إضافة المواعيد لا تستأنفها؛ يمكنك استئنافها من خططي." />}
                <fieldset disabled={isSavingSchedule} className="border-0 p-0 m-0 min-w-0 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-black text-white">جدولة جلسة رياضية</h4>
                  <button
                    type="button"
                    onClick={() => setIsAddingSchedule(false)}
                    className="text-xs text-slate-400 hover:text-white"
                  >
                    إغلاق
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">اختر الخطة</label>
                    <select
                      value={selectedPlanObj?.id || ''}
                      onChange={e => {
                        const nextPlan = visiblePlans.find(p => p.id === e.target.value);
                        setSelectedPlanId(e.target.value);
                        setSelectedSessionId(nextPlan?.sessions?.[0]?.id || '');
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                    >
                      {visiblePlans.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedPlanObj && (selectedPlanObj.sessions?.length || 0) > 1 && (
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">اختر الجلسة داخل الخطة</label>
                      <select
                        value={selectedSessionId}
                        onChange={e => setSelectedSessionId(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                      >
                        {selectedPlanObj.sessions?.map(s => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.items.length} تمارين)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      وقت الجلسة (اختياري — اتركه فارغاً لليوم المرن)
                    </label>
                    <input
                      type="time"
                      value={scheduledTime}
                      onChange={e => setScheduledTime(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                {/* Days of week */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">أيام الأسبوع</label>
                  <div className="flex flex-wrap gap-2">
                    {WEEK_DAYS.map(d => {
                      const isSelected = selectedDays.includes(d.dayOfWeek);
                      return (
                        <button
                          key={d.dayOfWeek}
                          type="button"
                          onClick={() =>
                            setSelectedDays(prev =>
                              prev.includes(d.dayOfWeek)
                                ? prev.filter(x => x !== d.dayOfWeek)
                                : [...prev, d.dayOfWeek]
                            )
                          }
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                            isSelected
                              ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                              : 'bg-slate-950 border-slate-800 text-slate-400'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Optional Duration / Start-End Date Preview */}
                <div className="pt-2 border-t border-slate-800 space-y-3">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">تاريخ البداية</label>
                    <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-full sm:w-auto bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white" />
                  </div>
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useDuration}
                      onChange={e => setUseDuration(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    <span>تحديد مدة زمنية للجدول (اختياري)</span>
                  </label>

                  {useDuration && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">المدة</label>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={durationValue}
                          onChange={e => setDurationValue(Math.max(1, parseInt(e.target.value, 10) || 1))}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">الوحدة</label>
                        <select
                          value={durationUnit}
                          onChange={e => setDurationUnit(e.target.value as 'days' | 'weeks')}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white"
                        >
                          <option value="weeks">أسابيع</option>
                          <option value="days">أيام</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {durationPreview && (
                    <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex flex-wrap items-center gap-4">
                      <span>
                        📅 <strong>تاريخ النهاية:</strong> {durationPreview.endDate}
                      </span>
                      <span>
                        🏁 <strong>آخر جلسة مجدولة:</strong>{' '}
                        {durationPreview.lastScheduledSessionDate || 'لا توجد جلسة ضمن النطاق'}
                      </span>
                      <span>
                        🔢 <strong>إجمالي الجلسات:</strong> {durationPreview.totalScheduledSessions} جلسة
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAddingSchedule(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
                  >
                    إلغاء
                  </button>
                  <Button
                    type="primary"
                    loading={isSavingSchedule}
                    disabled={!selectedPlanObj || selectedDays.length === 0}
                    onClick={handleSaveScheduleSlots}
                  >
                    حفظ في الجدول
                  </Button>
                </div>
                </fieldset>
              </div>
            )}

            {/* Weekly Schedule Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {WEEK_DAYS.map(day => {
                const dayEntries = liveSchedules.filter(s => s.dayOfWeek === day.dayOfWeek);
                const workoutSlots = dayEntries.filter(s => !s.isRestDay);
                const isPlannedRest = dayEntries.some(s => s.isRestDay) && workoutSlots.length === 0;

                return (
                  <div
                    key={day.dayOfWeek}
                    className="p-4 rounded-2xl bg-slate-900/75 border border-slate-800 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black text-white">{day.label}</span>
                        {isPlannedRest ? (
                          <span className="px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-300 text-[10px] font-bold flex items-center gap-1">
                            <Coffee className="w-3 h-3" />
                            يوم راحة مخطط
                          </span>
                        ) : workoutSlots.length === 0 ? (
                          <span className="text-[11px] text-slate-500">لا توجد جلسات مجدولة</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">
                            {workoutSlots.length} {workoutSlots.length === 1 ? 'جلسة' : 'جلسات'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {workoutSlots.length === 0 && (
                          <button
                            type="button"
                            onClick={() => handleTogglePlannedRestDay(day.dayOfWeek)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                              isPlannedRest
                                ? 'bg-slate-800 text-slate-300'
                                : 'bg-teal-500/15 text-teal-300 hover:bg-teal-500/25'
                            }`}
                          >
                            {isPlannedRest ? 'إلغاء الراحة' : 'تعيين كراحة مخططة'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenAddSchedule(day.dayOfWeek)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 text-[10px] font-bold flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          <span>إضافة جلسة</span>
                        </button>
                      </div>
                    </div>

                    {workoutSlots.length > 0 && (
                      <div className="space-y-2">
                        {workoutSlots.map(slot => {
                          const plan = normalizedPlans.find(p => p.id === slot.routineId);
                          return (
                            <div
                              key={slot.id}
                              className="p-2.5 rounded-xl bg-slate-950 border border-slate-800/90 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white truncate">
                                  {slot.sessionLabel || plan?.name || 'جلسة مجدولة'}
                                </div>
                                <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                                  <span>
                                    {slot.scheduledTime ? `⏰ ${slot.scheduledTime}` : '🕒 وقت مرن طوال اليوم'}
                                  </span>
                                  {slot.startDate && slot.endDate && (
                                    <span>
                                      • {slot.startDate} إلى {slot.endDate}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {plan && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleLaunchRoutine(plan, {
                                        sessionId: slot.sessionId,
                                        sessionName: slot.sessionName,
                                        scheduleId: slot.id,
                                        enrollmentId: plan.enrollment?.enrollmentId,
                                      })
                                    }
                                    className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950"
                                    title="تشغيل هذه الجلسة"
                                  >
                                    <Play className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => db.workoutSchedules.delete(slot.id)}
                                  className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500 hover:text-white"
                                  title="إزالة من الجدول"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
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
          </div>
        )}

        {/* TAB 3: OPTIONAL TEMPLATES & REFERENCE */}
        {activeTab === 'templates' && (
          <div className="space-y-6">
            <div className="p-5 rounded-3xl bg-gradient-to-br from-emerald-950/40 via-slate-900 to-slate-900 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[11px] font-bold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>قالب علاجي اختياري جاهز</span>
                </div>
                <h3 className="text-base font-black text-white">
                  خطة الـ 4 أسابيع لإعادة تأهيل الظهر + المستويات التأسيسية الثلاثة
                </h3>
                <p className="text-xs text-slate-300">
                  هذا المحتوى متاح لك كقالب اختياري ومرجع تدريبي متكامل؛ يمكنك تفعيله كما هو أو نسخه وتعديله بحرية.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleActivateFourWeekTemplate}
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>تفعيل القالب في خططي</span>
                </button>
                <button
                  type="button"
                  onClick={handleDuplicateFourWeekTemplate}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1.5"
                >
                  <Copy className="w-4 h-4" />
                  <span>نسخ وتعديل كخطة خاصة</span>
                </button>
              </div>
            </div>

            <TrainingPlanView exercises={exercises} onStartRoutine={r => handleLaunchRoutine(r)} />
          </div>
        )}
      </div>

      {/* Plan Details & History Modal */}
      <PlanDetailsModal
        plan={selectedPlanForDetails}
        isOpen={Boolean(selectedPlanForDetails)}
        onClose={() => setSelectedPlanForDetails(null)}
        exercises={exercises}
        onStartSession={(routine, options) => handleLaunchRoutine(routine, options)}
        onEditPlan={(routine) => onEditRoutine(routine)}
        onSchedulePlan={(routine) => setPlanToSchedule(routine)}
        onDuplicatePlan={async (routine) => {
          await duplicateWorkoutPlan(db, routine.id);
        }}
        onToggleArchivePlan={async (routine) => {
          await archiveWorkoutPlan(db, routine.id, !routine.isArchived);
        }}
      />

      {/* Schedule Editor Modal */}
      <ScheduleEditorModal
        plan={planToSchedule}
        isOpen={Boolean(planToSchedule)}
        onClose={() => setPlanToSchedule(null)}
      />

      {/* Delete / Archive Confirmation Modal */}
      {planToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <h4 className="text-base font-black text-white">
              إدارة حذف الخطة: {planToDelete.name}
            </h4>
            <p className="text-xs text-slate-300 leading-relaxed">
              هل تفضل أرشفة هذه الخطة لإخفائها من القائمة النشطة، أم حذف الخطة وجدولها المستقبلي مع الاحتفاظ بسجلات التمارين السابقة؟
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={async () => {
                  await deleteWorkoutPlanWithOptions(db, planToDelete.id, 'archive');
                  setPlanToDelete(null);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-200 font-bold text-xs"
              >
                أرشفة الخطة فقط (إبقاء الخطة في الأرشيف)
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteWorkoutPlanWithOptions(db, planToDelete.id, 'delete-keep-history');
                  setPlanToDelete(null);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 font-bold text-xs"
              >
                حذف الخطة وجدولها المستقبلي (مع بقاء السجل التاريخي)
              </button>
              <button
                type="button"
                onClick={() => setPlanToDelete(null)}
                className="w-full py-2 px-4 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </SpaceShell>
    </HealthUIProvider>
  );
};
