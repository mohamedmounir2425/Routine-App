// Served only by health-ui-check.mjs, never imported by the application build.
import React, { StrictMode, useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { LanguageProvider } from '../src/i18n';
import { RoutineBuilderModal } from '../src/features/planner/components/RoutineBuilderModal';
import { AddExerciseModal } from '../src/features/exercises/components/AddExerciseModal';
import { WorkoutPlayer } from '../src/features/player/WorkoutPlayer';
import { usePlayerLogic } from '../src/features/player/usePlayerLogic';
import '../src/index.css';
import { loadActiveSessionState } from '../src/features/player/workoutSessionStorage';

const exercise = { id: 'exercise', animationSlug: 'cat-cow', name: 'Exercise', arabicName: 'تمرين الاختبار', durationSeconds: 5, restAfterSeconds: 0, category: 'mobility', description: '', instructions: [], targetMuscles: [], createdAt: '2026-11-15T10:00:00Z' };
const routine = { id: 'plan', name: 'خطة الاختبار', exerciseIds: [exercise.id], totalEstimatedMinutes: 1, level: 'gentle', tag: 'مخصص', description: '' };
const baseItem = { itemId: 'item', exerciseId: exercise.id, sets: 1, mode: 'reps', reps: 10, restSeconds: 0 };
let root;
let latest;
let resolveSave;
let rejectSave;
let saveCalls = 0;
let closeCalls = 0;
let saved;
let updateLibrary;
const deferredSave = async (value) => {
  saveCalls++;
  saved = value;
  await new Promise((resolve, reject) => { resolveSave = resolve; rejectSave = reject; });
};

function EditorHarness({ mode }) {
  const [open, setOpen] = useState(true);
  const [library, setLibrary] = useState([exercise]);
  updateLibrary = () => setLibrary(list => [...list, { ...exercise, id: 'another' }]);
  const onClose = () => { closeCalls++; setOpen(false); };
  return mode === 'add'
    ? <AddExerciseModal isOpen={open} onClose={onClose} onAddExercise={deferredSave} />
    : <RoutineBuilderModal isOpen={open} onClose={onClose} onSave={deferredSave} initialRoutine={{ ...routine, sessions: [{ id: 'session', name: 'جلسة', items: [baseItem], estimatedMinutes: 1 }] }} availableExercises={library} onCreateExercise={async value => setLibrary(list => [...list, value])} />;
}

function LogicHarness({ item, count = 1, initialSessionState }) {
  const items = Array.from({ length: count }, (_, index) => ({ ...baseItem, ...item, itemId: `item-${index}` }));
  // Keep inputs stable while the hook rerenders itself.
  const [inputs] = useState(() => ({
    exercises: items.map(() => ({ ...exercise, durationSeconds: item.mode === 'reps' ? 0 : item.durationSeconds || 5 })),
    sessionItems: items,
  }));
  const logic = usePlayerLogic({ routine, ...inputs, initialSessionState, soundEnabled: false, voiceCoachEnabled: false });
  useLayoutEffect(() => { latest = logic; });
  return <output>{logic.currentIndex}:{logic.setTracker.currentSet}:{logic.setTracker.currentSide}:{logic.setTracker.setTimeLeft}</output>;
}

window.healthTest = {
  mount(mode, options = {}) {
    if (root) flushSync(() => root.unmount());
    localStorage.clear();
    latest = null; saveCalls = 0; closeCalls = 0; saved = undefined;
    resolveSave = undefined; rejectSave = undefined;
    root = createRoot(document.getElementById('root'));
    const items = [baseItem, { ...baseItem, itemId: 'second' }];
    flushSync(() => root.render(<StrictMode><LanguageProvider>{
      mode === 'logic' ? <LogicHarness {...options} />
      : mode === 'player' ? <WorkoutPlayer routine={routine} exercises={[exercise, exercise]} sessionItems={items} soundEnabled={false} voiceCoachEnabled={false} onClose={() => {}} onFinishWorkout={options.deferredSave ? deferredSave : value => { saved = value; }} />
      : <EditorHarness mode={mode} />
    }</LanguageProvider></StrictMode>));
  },
  snapshot() {
    return { saveCalls, closeCalls, saved, persisted: loadActiveSessionState(),
      ...(latest ? { phase: latest.phase, index: latest.currentIndex, completed: latest.completedExercisesCount,
        paused: latest.isPaused, time: latest.timeLeft, rest: latest.restTimeLeft,
        prep: latest.setTracker.readyCountdown, setTime: latest.setTracker.setTimeLeft,
        set: latest.setTracker.currentSet, side: latest.setTracker.currentSide,
        mode: latest.setTracker.exerciseMode } : {}),
    };
  },
  act(action, value) {
    flushSync(() => {
      if (action === 'pause') latest.setIsPaused(value);
      if (action === 'start') latest.setTracker.handleStartSetHold();
      if (action === 'rep') latest.setTracker.handleCompletePureRepSet();
      if (action === 'skip') latest.handleSkip();
      if (action === 'swap') latest.handleSwapExercise({ ...exercise, id: 'replacement', arabicName: 'البديل' });
      if (action === 'resolve') resolveSave();
      if (action === 'reject') rejectSave(new Error('تعذر الحفظ التجريبي'));
      if (action === 'library') updateLibrary();
    });
  },
};
