import React, { useState, useEffect } from 'react';
import { Play, Pause, RotateCcw, Sparkles, Dumbbell, ArrowRight, CheckSquare } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { LifeTask } from '../../../types';
import { getTasksBySpace } from '../../../db/taskQueries';
import { sounds } from '../../../utils/audio';
import { SpaceShell } from '../../../components/layout/SpaceShell';
import { WorkCompactSelect } from '../workspace/WorkCompactSelect';
import { recordCompletedFocusSession, getFocusStats } from './focusService';

export const WorkFocusView: React.FC = () => {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');

  // Pomodoro timer state
  const [pomodoroMinutes, setPomodoroMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [isBreak, setIsBreak] = useState(false);
  const [stats, setStats] = useState(getFocusStats());

  useEffect(() => {
    getTasksBySpace('work').then((list) => {
      setTasks(list.filter((t) => !t.isCompleted));
    });
  }, []);

  // Timer interval
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (isTimerRunning && secondsLeft > 0) {
      interval = setInterval(() => {
        setSecondsLeft((s) => s - 1);
      }, 1000);
    } else if (secondsLeft === 0 && isTimerRunning) {
      sounds.playGoChime();
      if (!isBreak) {
        setIsBreak(true);
        setSecondsLeft(5 * 60); // 5 min break
        // Record completed work session
        const activeTask = tasks.find((t) => t.id === selectedTaskId);
        recordCompletedFocusSession(pomodoroMinutes, selectedTaskId || undefined, activeTask?.title);
        setStats(getFocusStats());
      } else {
        setIsBreak(false);
        setSecondsLeft(pomodoroMinutes * 60);
      }
      setIsTimerRunning(false);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTimerRunning, secondsLeft, isBreak, pomodoroMinutes, selectedTaskId, tasks]);

  const handleToggleTimer = () => {
    setIsTimerRunning(!isTimerRunning);
  };

  const handleResetTimer = () => {
    setIsTimerRunning(false);
    setSecondsLeft((isBreak ? 5 : pomodoroMinutes) * 60);
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <SpaceShell
      icon="💼"
      title="جلسات التركيز العميق (بومودورو)"
      subtitle="ركّز على مهمة واحدة، قسّم عملك لجلسات عميقة، وتجنب إجهاد الجلوس المستمر"
      backTo="/work"
      backLabel="العودة لمساحة العمل"
      actions={
        <button
          type="button"
          onClick={() => navigate('/work')}
          className="hidden md:inline-flex min-h-10 items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-bg-subtle hover:bg-bg-surface-elevated border border-border-default text-xs font-bold text-text-secondary hover:text-text-primary cursor-pointer transition-colors"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>العودة لمساحة العمل</span>
        </button>
      }
      badge={
        <div className="px-3.5 py-1.5 rounded-xl bg-space-soft border border-space-border text-xs font-bold text-space-text flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{stats.completedSessions} جلسات تركيز مكتملة</span>
        </div>
      }
    >
      <div className="space-y-6 pb-20">
        {/* Main Grid: Pomodoro + Desk Mobility Banner */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {/* Pomodoro Focus Timer Card */}
          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-3xl p-5 sm:p-7 border border-space-border flex flex-col items-center justify-center text-center relative overflow-hidden">
            <div className="absolute top-0 right-0 w-40 h-40 bg-space-soft rounded-full blur-2xl pointer-events-none" />

            {/* Top preset switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 w-full mb-5 relative">
              <span className={`px-3 py-1 rounded-full text-xs font-bold border ${
                isBreak
                  ? 'bg-warning-soft text-warning-text border-warning-border'
                  : 'bg-space-soft text-space-text border-space-border'
              }`}>
                {isBreak ? '☕ استراحة وتمدد خفيف' : '🎯 جلسة تركيز عميق'}
              </span>

              <div className="flex items-center gap-1 text-xs text-text-muted">
                <button
                  onClick={() => {
                    setPomodoroMinutes(25);
                    setSecondsLeft(25 * 60);
                    setIsTimerRunning(false);
                  }}
                  className={`min-h-11 px-3 py-1.5 rounded-xl cursor-pointer transition-colors ${
                    pomodoroMinutes === 25
                      ? 'bg-space-soft text-space-text border border-space-border font-bold'
                      : 'hover:bg-bg-subtle text-text-muted'
                  }`}
                >
                  25 د
                </button>
                <button
                  onClick={() => {
                    setPomodoroMinutes(50);
                    setSecondsLeft(50 * 60);
                    setIsTimerRunning(false);
                  }}
                  className={`min-h-11 px-3 py-1.5 rounded-xl cursor-pointer transition-colors ${
                    pomodoroMinutes === 50
                      ? 'bg-space-soft text-space-text border border-space-border font-bold'
                      : 'hover:bg-bg-subtle text-text-muted'
                  }`}
                >
                  50 د
                </button>
              </div>
            </div>

            {/* Task Focus Selection */}
            {!isBreak && tasks.length > 0 && (
              <div className="w-full mb-3 text-start relative">
                <label className="text-[11px] text-text-muted mb-1 flex items-center gap-1 font-bold">
                  <CheckSquare className="w-3 h-3 text-space-text shrink-0" />
                  <span>المهمة الحالية للتركيز:</span>
                </label>
                <WorkCompactSelect
                  dir="rtl"
                  variant="bordered"
                  value={selectedTaskId}
                  onChange={setSelectedTaskId}
                  options={tasks.map((t) => ({ value: t.id, label: t.title }))}
                  emptyLabel="(تركيز عام - بدون مهمة محددة)"
                  placeholder="(تركيز عام - بدون مهمة محددة)"
                  ariaLabel="المهمة الحالية للتركيز"
                  className="min-h-11 rounded-xl bg-bg-subtle border-border-default text-xs text-text-primary"
                />
              </div>
            )}

            {/* Time Display */}
            <div className="my-4 relative">
              <span className="text-5xl sm:text-7xl font-black text-text-primary font-mono tracking-tight">
                {formatTime(secondsLeft)}
              </span>
            </div>

            {/* Controls */}
            <div className="flex items-center gap-3 mt-4 relative">
              <button
                onClick={handleToggleTimer}
                className={`min-h-11 px-6 py-3 rounded-2xl font-black text-sm flex items-center gap-2 transition-all cursor-pointer shadow-lg ${
                  isTimerRunning
                    ? 'bg-warning-soft text-warning-text border border-warning-border hover:opacity-90'
                    : 'bg-space-primary hover:bg-space-primary-hover text-space-primary-fg hover:scale-[1.02] active:scale-[0.98]'
                }`}
              >
                {isTimerRunning ? (
                  <>
                    <Pause className="w-4 h-4 fill-current" />
                    <span>إيقاف مؤقت</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>ابدأ التركيز</span>
                  </>
                )}
              </button>

              <button
                onClick={handleResetTimer}
                className="min-w-11 min-h-11 p-3 rounded-2xl bg-bg-subtle border border-border-default text-text-muted hover:text-text-primary flex items-center justify-center transition-all cursor-pointer"
                title="إعادة ضبط"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Desk Ergonomics & Mini Rescue Integration */}
          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-3xl p-5 sm:p-7 border border-border-default flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-2xl bg-success-soft border border-success-border flex items-center justify-center text-2xl shrink-0">
                  🧘‍♂️
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-black text-text-primary font-['Tajawal']">استراحة مكتبية لفقرات الظهر</h3>
                  <p className="text-xs text-text-muted">تجنب أضرار الجلوس المطول بتمدد 3 دقائق</p>
                </div>
              </div>

              <p className="text-xs text-text-secondary leading-relaxed mb-4">
                الجلوس لأكثر من 45 دقيقة يزيد الضغط على الفقرات القطنية بنسبة 40%. قف الآن وقم بإطالة عضلات الصدر والجذع لتجديد نشاطك الذهني.
              </p>

              <div className="p-3.5 rounded-2xl bg-success-soft border border-success-border text-xs text-success-text space-y-1.5 mb-4">
                <div className="font-bold flex items-center gap-1.5">
                  <Dumbbell className="w-3.5 h-3.5 shrink-0" />
                  <span>بروتوكول فك التشنج السريع:</span>
                </div>
                <ul className="list-disc list-inside text-[11px] text-success-text/90 space-y-1">
                  <li>إرجاع الكتفين للخلف ودوران الصدر 10 مرات</li>
                  <li>إطالة عضلات الفخذ الأمامية والخلفية أثناء الوقوف</li>
                  <li>شرب كوب ماء والتنفس بعمق</li>
                </ul>
              </div>
            </div>

            <button
              onClick={() => navigate('/health')}
              className="w-full min-h-11 py-2.5 px-4 rounded-xl bg-success-soft hover:opacity-90 border border-success-border text-xs font-bold text-success-text flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <span>الانتقال لتمارين العلاج الطبيعي</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:-scale-x-100 shrink-0" />
            </button>
          </div>
        </div>
      </div>
    </SpaceShell>
  );
};
