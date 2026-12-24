import { Routes, Route, Navigate } from 'react-router-dom';
import { HealthToday } from './dashboard/HealthToday';
import { TrainingPlansPage } from './planner/TrainingPlansPage';
import { NutritionPage } from './nutrition/NutritionPage';
import { ExerciseLibrary } from './exercises/ExerciseLibrary';
import { ProgressStats } from './stats/ProgressStats';
import { SpaceTasksView } from '../spaces/ui';
import { useHealthControllerContext } from './HealthContext';

export function HealthSpace() {
  const health = useHealthControllerContext();
  if (health.loadError) return <section role="alert" className="space-y-4 rounded-2xl border border-danger-border bg-danger-soft p-6 text-center text-text-primary">
    <p>{health.loadError}</p><button type="button" className="min-h-11 rounded-xl bg-space-primary px-5 py-3 font-bold text-space-primary-fg transition-colors hover:bg-space-primary-hover" onClick={() => void health.loadHealthData()}>إعادة المحاولة</button>
  </section>;
  if (health.isLoading) return <p role="status" className="p-6 text-center">جارٍ تحميل مساحة الصحة…</p>;
  return <Routes>
    <Route index element={<HealthToday />} />
    <Route path="exercises" element={<ExerciseLibrary exercises={health.exercises}
      onToggleFavorite={health.handleToggleFavorite} onAddExercise={health.handleAddExercise}
      onPreviewExerciseInPlayer={health.handlePreviewSingleExercise} />} />
    <Route path="plans" element={<TrainingPlansPage />} />
    <Route path="nutrition" element={<NutritionPage />} />
    <Route path="progress" element={<ProgressStats streakStats={health.streakStats} workoutLogs={health.workoutLogs} />} />
    <Route path="tasks" element={<SpaceTasksView spaceId="health" />} />
    <Route path="*" element={<Navigate to="/health" replace />} />
  </Routes>;
}
