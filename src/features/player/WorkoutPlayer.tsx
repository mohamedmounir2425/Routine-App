import React, { useEffect, useState } from 'react';
import { Button, Drawer, Modal, Select, Switch } from 'antd';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Pause,
  Play,
  Settings2,
  Volume2,
  VolumeX,
  Clock,
} from 'lucide-react';
import { Routine, Exercise, WorkoutLog, SessionExerciseItem, WorkoutOccurrence } from '../../types';
import { CompletionModal } from '../../components/player/CompletionModal';
import { HealthUIProvider } from '../../components/common/HealthUIProvider';
import { ExerciseAnimation } from '../../components/player/ExerciseAnimation';
import { usePlayerLogic } from './usePlayerLogic';
import { PlayerMedia } from './components/PlayerMedia';
import { PlayerModals } from './components/PlayerModals';
import { ExerciseGuidanceDrawer } from './components/ExerciseGuidanceDrawer';
import { useHealthThemeColor } from '../health/healthTheme';
import type { ActiveWorkoutSessionState } from './workoutSessionStorage';
import '../health/health.css';

interface WorkoutPlayerProps {
  routine: Routine;
  exercises: Exercise[];
  sessionId?: string;
  sessionName?: string;
  sessionItems?: SessionExerciseItem[];
  occurrenceId?: string;
  scheduleId?: string;
  enrollmentId?: string;
  isAdHoc?: boolean;
  initialSessionState?: ActiveWorkoutSessionState;
  dueOccurrencesToday?: WorkoutOccurrence[];
  allAvailableExercises?: Exercise[];
  defaultRestSeconds?: number;
  soundEnabled?: boolean;
  voiceCoachEnabled?: boolean;
  isTvModeInitial?: boolean;
  workoutVideoAutoplay?: boolean;
  workoutVideoMuted?: boolean;
  workoutVideoLoop?: boolean;
  defaultViewMode?: 'video' | 'animation';
  onClose: () => void;
  onFinishWorkout: (logData: Omit<WorkoutLog, 'id'>) => void | Promise<void>;
}

export const WorkoutPlayer: React.FC<WorkoutPlayerProps> = (props) => {
  const {
    routine,
    sessionId,
    sessionName,
    occurrenceId,
    scheduleId,
    enrollmentId,
    dueOccurrencesToday = [],
    allAvailableExercises = [],
    onClose,
    onFinishWorkout,
  } = props;

  const [viewMode, setViewMode] = useState<'video' | 'animation'>(props.defaultViewMode || 'animation');
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [prepSeconds, setPrepSeconds] = useState(15);
  const { isBlue } = useHealthThemeColor();

  const logic = usePlayerLogic({ ...props, prepSeconds });
  const { currentExercise, nextExercise, currentIndex, phase, setTracker, isPaused } = logic;

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  if (!currentExercise) return null;

  if (phase === 'completed') {
    return (
      <CompletionModal
        routine={routine}
        sessionId={sessionId}
        sessionName={sessionName}
        sessionItems={logic.activeItems}
        sessionExercises={logic.sessionExercises}
        durationSeconds={logic.totalElapsedTime}
        exercisesCompletedCount={logic.completedExercisesCount}
        totalExercisesCount={logic.sessionExercises.length}
        initialOccurrenceId={occurrenceId}
        initialScheduleId={scheduleId}
        initialEnrollmentId={enrollmentId}
        dueOccurrencesToday={dueOccurrencesToday}
        soundEnabled={!logic.isMuted}
        onSaveAndClose={onFinishWorkout}
      />
    );
  }

  const preparing = phase === 'exercise' && setTracker.readyCountdown !== null;
  const groupRest = phase === 'exercise' && setTracker.setRestTimeLeft > 0;
  const resting = phase === 'rest';

  const seconds = resting
    ? logic.restTimeLeft
    : groupRest
    ? setTracker.setRestTimeLeft
    : setTracker.exerciseMode === 'timed_sets'
    ? setTracker.setTimeLeft
    : logic.timeLeft;

  const preview = resting ? nextExercise : currentExercise;

  return (
    <HealthUIProvider>
      <Modal
        open
        footer={null}
        closable={false}
        keyboard={false}
        maskClosable={false}
        width="100%"
        zIndex={100}
        rootClassName="health-portal"
        style={{ top: 0, margin: 0, paddingBottom: 0, maxWidth: 'none' }}
        styles={{ container: { padding: 0, borderRadius: 0 }, body: { padding: 0 } }}
      >
        <div className="health-player flex h-[100dvh] flex-col overflow-hidden bg-slate-950 text-white font-['Tajawal']" dir="rtl">
          {/* 1. READY TO GO! COUNTDOWN SCREEN (PDF Page 17) */}
          {preparing ? (
            <div className="flex flex-col h-full justify-between p-6 animate-fadeIn bg-slate-950">
              {/* Top Controls */}
              <div className="flex items-center justify-between w-full">
                <button
                  type="button"
                  onClick={() => logic.setShowExitConfirm(true)}
                  className="p-2.5 rounded-full bg-slate-900 text-slate-300 hover:text-white border border-slate-800"
                >
                  <ArrowRight className="w-5 h-5" />
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => logic.setIsMuted(!logic.isMuted)}
                    className="p-2.5 rounded-full bg-slate-900 text-slate-300 hover:text-white border border-slate-800"
                  >
                    {logic.isMuted ? <VolumeX className="w-5 h-5 text-rose-400" /> : <Volume2 className="w-5 h-5 text-emerald-400" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      logic.setIsPaused(true);
                      setSettingsOpen(true);
                    }}
                    className="p-2.5 rounded-full bg-slate-900 text-slate-300 hover:text-white border border-slate-800"
                  >
                    <Settings2 className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Ready Header & Title */}
              <div className="text-center space-y-2 mt-2">
                <h1 className={`text-3xl sm:text-4xl font-black uppercase tracking-wider ${isBlue ? 'text-[#0066FF]' : 'text-emerald-400'}`}>
                  READY TO GO!
                </h1>
                <div className="flex items-center justify-center gap-2">
                  <h2 className="text-lg sm:text-xl font-bold text-white">
                    {currentExercise.arabicName || currentExercise.name}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      logic.setIsPaused(true);
                      setGuidanceOpen(true);
                    }}
                    className="text-slate-400 hover:text-white"
                  >
                    <HelpCircle className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Character Illustration / Animation Center */}
              <div className="flex-1 flex items-center justify-center my-4 min-h-[160px] max-h-[380px]">
                <ExerciseAnimation
                  exercise={currentExercise}
                  slug={currentExercise.animationSlug || currentExercise.id}
                  category={currentExercise.category}
                  className="h-full w-full max-w-sm"
                  paused={isPaused}
                />
              </div>

              {/* Big Circular Countdown with Skip Arrow (PDF Page 17) */}
              <div className="flex flex-col items-center justify-center gap-4 mb-4">
                <div className="relative flex items-center justify-center">
                  <svg className="w-28 h-28 transform -rotate-90">
                    <circle
                      cx="56"
                      cy="56"
                      r="48"
                      stroke="rgba(255,255,255,0.1)"
                      strokeWidth="8"
                      fill="transparent"
                    />
                    <circle
                      cx="56"
                      cy="56"
                      r="48"
                      stroke={isBlue ? '#0066FF' : '#10b981'}
                      strokeWidth="8"
                      strokeDasharray={2 * Math.PI * 48}
                      strokeDashoffset={
                        2 * Math.PI * 48 * (1 - (setTracker.readyCountdown || 0) / (prepSeconds || 15))
                      }
                      strokeLinecap="round"
                      fill="transparent"
                      className="transition-all duration-300"
                    />
                  </svg>
                  <span className="absolute text-4xl font-black text-white font-mono" dir="ltr">
                    {setTracker.readyCountdown}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={setTracker.skipPreparation}
                  className={`px-8 py-3 rounded-full ${
                    isBlue ? 'bg-blue-600 hover:bg-blue-500' : 'bg-emerald-500 hover:bg-emerald-400'
                  } text-white font-bold text-sm flex items-center gap-2 shadow-lg transition-transform active:scale-95`}
                >
                  <span>تخطي الاستعداد والبدء فوراً</span>
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : resting ? (
            /* 2. REST SCREEN - SPLIT BLUE LAYOUT (PDF Page 13) */
            <div className="flex flex-col h-full animate-fadeIn">
              {/* TOP HALF: White/Neutral Next Exercise Preview */}
              <div className="h-[48%] bg-slate-900 border-b border-slate-800 p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-black uppercase tracking-wider text-blue-400">
                      NEXT {currentIndex + 2}/{logic.sessionExercises.length}
                    </span>
                    <div className="flex items-center gap-2 mt-0.5">
                      <h3 className="text-base sm:text-lg font-bold text-white">
                        {nextExercise?.arabicName || nextExercise?.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          logic.setIsPaused(true);
                          setGuidanceOpen(true);
                        }}
                        className="text-slate-400 hover:text-white"
                      >
                        <HelpCircle className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">
                    {logic.formatTime(nextExercise?.durationSeconds || 30)}
                  </span>
                </div>

                {/* Animated preview */}
                <div className="flex-1 flex items-center justify-center my-2 max-h-[160px]">
                  {nextExercise && (
                    <ExerciseAnimation
                      exercise={nextExercise}
                      slug={nextExercise.animationSlug || nextExercise.id}
                      category={nextExercise.category}
                      className="h-full w-full max-w-xs"
                      paused={false}
                    />
                  )}
                </div>
              </div>

              {/* BOTTOM HALF: Vibrant Royal Blue Rest Card (PDF Page 13) */}
              <div className={`h-[52%] ${isBlue ? 'bg-[#0066FF]' : 'bg-emerald-600'} p-6 flex flex-col items-center justify-between text-white shadow-2xl`}>
                <div className="text-center space-y-1 mt-2">
                  <span className="text-xs font-black uppercase tracking-widest text-white/80">
                    REST
                  </span>
                  <div className="text-6xl sm:text-7xl font-black font-mono tracking-tight leading-none" dir="ltr">
                    {logic.formatTime(logic.restTimeLeft)}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      logic.setIsPaused(true);
                      setSettingsOpen(true);
                    }}
                    className="mt-2 text-xs font-bold px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors"
                  >
                    تعديل وقت الراحة (Edit Rest Time)
                  </button>
                </div>

                {/* Bottom Rest Action Buttons (+20s & Skip) */}
                <div className="grid grid-cols-2 gap-4 w-full max-w-sm mb-4">
                  <button
                    type="button"
                    onClick={() => logic.handleAddRestSeconds(20)}
                    className="py-3.5 px-6 rounded-full bg-white/20 hover:bg-white/30 text-white font-black text-sm transition-transform active:scale-95 text-center"
                  >
                    +20s
                  </button>
                  <button
                    type="button"
                    onClick={logic.handleSkipRest}
                    className={`py-3.5 px-6 rounded-full bg-white hover:bg-slate-100 ${
                      isBlue ? 'text-[#0066FF]' : 'text-emerald-700'
                    } font-black text-sm shadow-xl transition-transform active:scale-95 text-center`}
                  >
                    تخطي (Skip)
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* 3. ACTIVE EXERCISE SCREEN */
            <div className="flex flex-col h-full justify-between">
              {/* Header */}
              <header className="flex shrink-0 items-center justify-between gap-2 px-4 py-3 sm:px-6 border-b border-slate-800/80 bg-slate-900/60">
                <Button
                  type="text"
                  aria-label="الخروج من الجلسة"
                  icon={<ArrowRight size={21} className="text-slate-300 hover:text-white" />}
                  onClick={() => logic.setShowExitConfirm(true)}
                />
                <div className="min-w-0 flex-1 text-center">
                  <p className="truncate text-sm font-bold text-white">{sessionName || routine.name}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {currentIndex + 1} / {logic.sessionExercises.length} · {logic.completedExercisesCount} مكتمل
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="text"
                    icon={logic.isMuted ? <VolumeX size={19} className="text-rose-400" /> : <Volume2 size={19} className="text-emerald-400" />}
                    onClick={() => logic.setIsMuted(!logic.isMuted)}
                  />
                  <Button
                    type="text"
                    aria-label="إعدادات الجلسة"
                    icon={<Settings2 size={20} className="text-slate-300 hover:text-white" />}
                    onClick={() => {
                      logic.setIsPaused(true);
                      setSettingsOpen(true);
                    }}
                  />
                </div>
              </header>

              {/* Progress Dots */}
              <div className="mx-4 my-2 flex gap-1">
                {logic.sessionExercises.map((_, index) => (
                  <span
                    key={index}
                    className="h-1 flex-1 rounded-full transition-all"
                    style={{
                      background: logic.completedIndices.includes(index)
                        ? isBlue ? '#0066FF' : '#10b981'
                        : index === currentIndex
                        ? 'rgba(255,255,255,0.6)'
                        : 'rgba(255,255,255,0.15)',
                    }}
                  />
                ))}
              </div>

              {/* Main Media Panel */}
              <div className="flex-1 flex flex-col justify-between overflow-y-auto px-4">
                <div className="relative h-[42dvh] min-h-[160px] max-h-[380px] shrink-0 my-2 flex items-center justify-center">
                  <PlayerMedia
                    currentExercise={currentExercise}
                    viewMode={viewMode}
                    onSetViewMode={setViewMode}
                    isTvMode={props.isTvModeInitial || false}
                    iframeRef={logic.iframeRef}
                    paused={isPaused}
                    workoutVideoAutoplay={props.workoutVideoAutoplay}
                    workoutVideoMuted={props.workoutVideoMuted}
                    workoutVideoLoop={props.workoutVideoLoop}
                  />
                </div>

                {/* Exercise Info & Live Counter */}
                <section className="flex flex-col items-center justify-center gap-3 text-center my-auto pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center justify-center gap-2">
                      <h2 className="text-xl sm:text-2xl font-black text-white">
                        {currentExercise.arabicName || currentExercise.name}
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          logic.setIsPaused(true);
                          setGuidanceOpen(true);
                        }}
                        className="text-slate-400 hover:text-white p-1"
                        title="شرح الحركة"
                      >
                        <HelpCircle className="w-5 h-5 text-blue-400" />
                      </button>
                    </div>
                    <p className="text-xs font-bold text-slate-400">
                      المجموعة {setTracker.currentSet} من {setTracker.totalSets}
                      {setTracker.hasSides && ` · الجانب ${setTracker.currentSide === 'right' ? 'الأيمن' : 'الأيسر'}`}
                    </p>
                  </div>

                  {/* Giant Counter */}
                  <div className="text-6xl sm:text-7xl font-black font-mono leading-tight tracking-tight text-white" dir="ltr">
                    {setTracker.exerciseMode === 'pure_reps'
                      ? `x${setTracker.presc?.reps || 10}`
                      : logic.formatTime(seconds)}
                  </div>

                  {isPaused && (
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      متوقف مؤقتاً · اضغط استئناف للمتابعة
                    </span>
                  )}

                  {/* Mode-specific Primary Action */}
                  {setTracker.exerciseMode === 'pure_reps' ? (
                    <button
                      type="button"
                      disabled={isPaused}
                      onClick={setTracker.handleCompletePureRepSet}
                      className={`w-full max-w-sm py-4 px-6 rounded-2xl ${
                        isBlue ? 'bg-blue-600 hover:bg-blue-500' : 'bg-emerald-500 hover:bg-emerald-400'
                      } text-white font-black text-base flex items-center justify-center gap-2 shadow-xl transition-transform active:scale-95`}
                    >
                      <Check className="w-6 h-6 stroke-[3]" />
                      <span>تمت {setTracker.hasSides ? 'جهة التمرين' : 'المجموعة'}</span>
                    </button>
                  ) : groupRest ? (
                    <button
                      type="button"
                      disabled={isPaused}
                      onClick={setTracker.skipSetRest}
                      className="px-6 py-2.5 rounded-xl bg-slate-800 text-white font-bold text-xs"
                    >
                      تخطي راحة المجموعات
                    </button>
                  ) : (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={isPaused}
                        onClick={() => logic.handleAddExerciseSeconds(10)}
                        className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 border border-slate-700"
                      >
                        +10 ثوانٍ
                      </button>
                    </div>
                  )}
                </section>
              </div>

              {/* Footer Playback Controls */}
              <footer className="mx-auto grid w-full max-w-md grid-cols-[1fr_2fr_1fr] items-center gap-3 p-4 shrink-0 border-t border-slate-800/80 bg-slate-900/60">
                <Button
                  type="text"
                  disabled={currentIndex === 0}
                  onClick={logic.handlePrev}
                  aria-label="التمرين السابق"
                  icon={<ChevronRight size={22} className="text-slate-300 hover:text-white" />}
                />
                <Button
                  size="large"
                  type="primary"
                  className={isBlue ? 'bg-blue-600' : 'bg-emerald-500'}
                  icon={isPaused ? <Play size={19} /> : <Pause size={19} />}
                  onClick={() => logic.setIsPaused(!isPaused)}
                >
                  {isPaused ? 'استئناف' : 'إيقاف مؤقت'}
                </Button>
                <Button
                  type="text"
                  onClick={resting ? logic.handleSkipRest : logic.handleSkip}
                  aria-label="التالي"
                  icon={<ChevronLeft size={22} className="text-slate-300 hover:text-white" />}
                />
              </footer>
            </div>
          )}

          {/* Dialogs & Guidance Drawer */}
          <PlayerModals
            showExitConfirm={logic.showExitConfirm}
            onCloseExitConfirm={() => logic.setShowExitConfirm(false)}
            onConfirmExit={onClose}
            onSavePartialExit={logic.handleFinishEarlyPartial}
            completedExercisesCount={logic.completedExercisesCount}
            totalExercisesCount={logic.sessionExercises.length}
            showSwapModal={logic.showSwapModal}
            onCloseSwapModal={() => logic.setShowSwapModal(false)}
            currentExerciseId={currentExercise.id}
            availableExercises={allAvailableExercises}
            onSelectSwapExercise={logic.handleSwapExercise}
          />

          <ExerciseGuidanceDrawer
            open={guidanceOpen}
            onClose={() => setGuidanceOpen(false)}
            exercise={preview || currentExercise}
            sessionItem={logic.currentSessionItem}
          />

          {/* Workout Settings Drawer (PDF Page 18) */}
          <Drawer
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            placement="bottom"
            size="default"
            zIndex={150}
            rootClassName="health-portal health-drawer"
            title="إعدادات الجلسة (Workout Settings)"
            styles={{
              body: { backgroundColor: '#0b1329', color: '#f8fafc' },
              header: { backgroundColor: '#070d1e', borderBottom: '1px solid rgba(255,255,255,0.08)' },
            }}
          >
            <div className="mx-auto max-w-md space-y-5 text-right font-['Tajawal']" dir="rtl">
              <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-900 border border-slate-800">
                <span className="text-xs font-bold text-white flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                  <span>الصوت والمدرب الرياضي</span>
                </span>
                <Switch
                  checked={!logic.isMuted}
                  onChange={(val) => logic.setIsMuted(!val)}
                  checkedChildren="تشغيل"
                  unCheckedChildren="كتم"
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-900 border border-slate-800">
                <span className="text-xs font-bold text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-400" />
                  <span>مؤقت الاستعداد (Prep Timer)</span>
                </span>
                <Select
                  aria-label="مدة الاستعداد"
                  value={prepSeconds}
                  onChange={setPrepSeconds}
                  className="w-32"
                  options={[
                    { value: 0, label: 'بدون' },
                    { value: 5, label: '5 ثوانٍ' },
                    { value: 10, label: '10 ثوانٍ' },
                    { value: 15, label: '15 ثانية' },
                  ]}
                />
              </div>

              {allAvailableExercises.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    logic.setShowSwapModal(true);
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
                >
                  استبدال هذا التمرين بتمرين آخر
                </button>
              )}

              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className={`w-full py-3.5 px-4 rounded-xl ${
                  isBlue ? 'bg-blue-600 hover:bg-blue-500' : 'bg-emerald-500 hover:bg-emerald-400'
                } text-white font-black text-sm`}
              >
                تم (DONE)
              </button>
            </div>
          </Drawer>
        </div>
      </Modal>
    </HealthUIProvider>
  );
};
