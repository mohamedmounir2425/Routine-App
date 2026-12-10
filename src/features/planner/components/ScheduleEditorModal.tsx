import React, { useState, useMemo } from 'react';
import {
  X,
  Calendar,
  Clock,
  Coffee,
  Check,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { Routine, WorkoutPlanSession } from '../../../types';
import {
  computeScheduleDurationPreview,
  scheduleWorkoutSession,
} from '../../../db/healthPlanService';
import { db } from '../../../db/database';
import { getLocalDateString } from '../../../utils/dateUtils';

const ALL_WEEK_DAYS = [
  { day: 6, label: 'السبت' },
  { day: 0, label: 'الأحد' },
  { day: 1, label: 'الاثنين' },
  { day: 2, label: 'الثلاثاء' },
  { day: 3, label: 'الأربعاء' },
  { day: 4, label: 'الخميس' },
  { day: 5, label: 'الجمعة' },
];

interface ScheduleEditorModalProps {
  plan: Routine | null;
  isOpen: boolean;
  onClose: () => void;
  onScheduledSuccess?: () => void;
}

export const ScheduleEditorModal: React.FC<ScheduleEditorModalProps> = ({
  plan,
  isOpen,
  onClose,
  onScheduledSuccess,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Field states
  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    () => plan?.sessions?.[0]?.id || ''
  );
  const [selectedDays, setSelectedDays] = useState<number[]>([6, 1, 3]); // Sat, Mon, Wed
  const [scheduledTime, setScheduledTime] = useState<string>('08:00');
  const [startDate, setStartDate] = useState<string>(() => getLocalDateString());
  const [useDuration, setUseDuration] = useState<boolean>(false);
  const [durationValue, setDurationValue] = useState<number>(4);
  const [durationUnit, setDurationUnit] = useState<'days' | 'weeks'>('weeks');
  const [restDays, setRestDays] = useState<number[]>([5]); // Friday default rest

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Update session ID if plan changes
  React.useEffect(() => {
    if (plan?.sessions?.length) {
      setSelectedSessionId(plan.sessions[0].id);
    }
  }, [plan]);

  const sessions: WorkoutPlanSession[] = plan?.sessions || [];

  const toggleDay = (day: number) => {
    setError(null);
    setSelectedDays(prev =>
      prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day].sort((a, b) => a - b)
    );
  };

  const toggleRestDay = (day: number) => {
    setRestDays(prev =>
      prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day].sort((a, b) => a - b)
    );
  };

  const durationPreview = useMemo(() => {
    if (!useDuration || !startDate || selectedDays.length === 0) return null;
    return computeScheduleDurationPreview({
      startDate,
      durationValue,
      durationUnit,
      scheduledDaysOfWeek: selectedDays,
    });
  }, [useDuration, startDate, durationValue, durationUnit, selectedDays]);

  if (!isOpen || !plan) return null;

  const handleSave = async () => {
    if (selectedDays.length === 0) {
      setError('يرجى اختيار يوم واحد على الأقل للتدريب.');
      setStep(1);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      // 1. Schedule workout session weekdays atomically
      await scheduleWorkoutSession({
        planId: plan.id,
        sessionId: selectedSessionId || plan.sessions?.[0]?.id || '',
        days: selectedDays,
        scheduledTime: scheduledTime || undefined,
        startDate,
        duration: useDuration ? { value: durationValue, unit: durationUnit } : undefined,
      });

      // 2. Save planned rest days if selected (excluding active training days)
      const validRestDays = restDays.filter(d => !selectedDays.includes(d));
      for (const rd of validRestDays) {
        const existingRest = await db.workoutSchedules
          .where('dayOfWeek')
          .equals(rd)
          .and(item => Boolean(item.isRestDay))
          .first();

        if (!existingRest) {
          await db.workoutSchedules.put({
            id: `ws-rest-${rd}-${Date.now()}`,
            dayOfWeek: rd,
            routineId: '',
            scheduledTime: '',
            sessionLabel: 'يوم راحة مخطط',
            durationMinutes: 0,
            isEnabled: true,
            isRestDay: true,
            restReason: 'يوم راحة واستشفاء معتمد',
          });
        }
      }

      if (onScheduledSuccess) {
        onScheduledSuccess();
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ الجدول.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-xl liquid-glass rounded-3xl p-5 sm:p-7 shadow-2xl border border-emerald-500/30 flex flex-col text-right font-['Tajawal']">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-white/10 shrink-0">
          <div>
            <span className="text-xs font-bold text-emerald-400">جدولة الخطة التدريبية</span>
            <h3 className="text-xl font-black text-white">{plan.name}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl liquid-glass-pill text-slate-400 hover:text-white transition-colors"
            title="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Multi-Step Indicator */}
        <div className="grid grid-cols-3 gap-2 py-3 border-b border-white/10 text-center text-xs font-bold">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`py-1.5 rounded-xl border transition-all ${
              step === 1
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-white/5 text-slate-400 border-transparent hover:text-white'
            }`}
          >
            1. الأيام والموعد
          </button>
          <button
            type="button"
            onClick={() => setStep(2)}
            className={`py-1.5 rounded-xl border transition-all ${
              step === 2
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-white/5 text-slate-400 border-transparent hover:text-white'
            }`}
          >
            2. البداية والمدة
          </button>
          <button
            type="button"
            onClick={() => setStep(3)}
            className={`py-1.5 rounded-xl border transition-all ${
              step === 3
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-white/5 text-slate-400 border-transparent hover:text-white'
            }`}
          >
            3. أيام الراحة
          </button>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="my-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Step Contents */}
        <div className="py-4 space-y-4 min-h-[220px]">
          {/* STEP 1: Session, Days & Time */}
          {step === 1 && (
            <div className="space-y-4">
              {sessions.length > 1 && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300">اختر الجلسة المراد جدولتها:</label>
                  <select
                    value={selectedSessionId}
                    onChange={e => setSelectedSessionId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-bold focus:outline-none focus:border-emerald-500"
                  >
                    {sessions.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.items.length} تمارين ~{s.estimatedMinutes} د)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Day Selection Pills */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-300">أيام التمرين الأسبوعية:</label>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                  {ALL_WEEK_DAYS.map(({ day, label }) => {
                    const isSelected = selectedDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={`py-2 px-1 rounded-xl text-xs font-bold border transition-all flex flex-col items-center justify-center gap-1 ${
                          isSelected
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-md shadow-emerald-500/20'
                            : 'bg-white/5 text-slate-400 border-white/10 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <span>{label}</span>
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400">
                  تم اختيار {selectedDays.length} أيام في الأسبوع.
                </p>
              </div>

              {/* Scheduled Time */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-emerald-400" />
                  <span>توقيت الجلسة (اختياري للتذكير والترتيب):</span>
                </label>
                <input
                  type="time"
                  value={scheduledTime}
                  onChange={e => setScheduledTime(e.target.value)}
                  className="w-full sm:w-48 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-bold focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          )}

          {/* STEP 2: Start Date & Duration */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-teal-400" />
                  <span>تاريخ بداية المتابعة:</span>
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                  className="w-full sm:w-56 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-bold focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useDuration}
                    onChange={e => setUseDuration(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-500 focus:ring-emerald-400"
                  />
                  <span className="text-xs font-bold text-slate-200">
                    تحديد مدة زمنية محددة للخطة (مثلاً: 4 أسابيع)
                  </span>
                </label>

                {useDuration && (
                  <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                    <input
                      type="number"
                      min={1}
                      max={52}
                      value={durationValue}
                      onChange={e => setDurationValue(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-20 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-bold text-center"
                    />
                    <select
                      value={durationUnit}
                      onChange={e => setDurationUnit(e.target.value as 'days' | 'weeks')}
                      className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs font-bold"
                    >
                      <option value="weeks">أسابيع</option>
                      <option value="days">أيام</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Duration Preview Banner */}
              {durationPreview && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>معاينة الجدول والمدة:</span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    أول جلسة:{' '}
                    <strong>{startDate}</strong> •
                    آخر جلسة:{' '}
                    <strong>{durationPreview.lastScheduledSessionDate || durationPreview.endDate}</strong> •
                    إجمالي الجلسات: <strong>{durationPreview.totalScheduledSessions} جلسة</strong>
                  </p>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: Planned Rest Days */}
          {step === 3 && (
            <div className="space-y-3">
              <div className="space-y-1">
                <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Coffee className="w-4 h-4 text-amber-400" />
                  <span>أيام الراحة المخططة (Rest Days)</span>
                </h4>
                <p className="text-[11px] text-slate-400">
                  أيام الراحة المعتمدة تظهر في صفحة اليوم كـ "يوم راحة مخطط له 🌿" ولا تحتسب كيوم
                  تخلف ولا تؤثر سلباً على نسبة الالتزام.
                </p>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 pt-1">
                {ALL_WEEK_DAYS.map(({ day, label }) => {
                  const isTraining = selectedDays.includes(day);
                  const isRest = restDays.includes(day);

                  return (
                    <button
                      key={day}
                      type="button"
                      disabled={isTraining}
                      onClick={() => toggleRestDay(day)}
                      className={`py-2 px-1 rounded-xl text-xs font-bold border transition-all flex flex-col items-center justify-center gap-1 ${
                        isTraining
                          ? 'opacity-30 bg-slate-900 border-slate-800 cursor-not-allowed text-slate-500'
                          : isRest
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            : 'bg-white/5 text-slate-400 border-white/10 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <span>{label}</span>
                      {isTraining ? (
                        <span className="text-[9px] text-emerald-400 font-medium">تمرين</span>
                      ) : isRest ? (
                        <Coffee className="w-3 h-3 text-amber-400" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div>
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((step - 1) as 1 | 2)}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold flex items-center gap-1"
              >
                <ChevronRight className="w-4 h-4" />
                <span>السابق</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-slate-400 hover:text-white text-xs font-bold"
              >
                إلغاء
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((step + 1) as 2 | 3)}
                className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1 shadow-md shadow-emerald-500/20"
              >
                <span>التالي</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg shadow-emerald-500/20 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                <span>{saving ? 'جارٍ الحفظ…' : 'حفظ وبدء المتابعة'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
