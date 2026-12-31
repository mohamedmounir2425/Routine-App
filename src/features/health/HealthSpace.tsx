import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { SpaceTasksView } from '../spaces/ui';
import { useHealthControllerContext } from './HealthContext';
import { WorkspaceBootSkeleton } from '../../components/layout/WorkspaceBootSkeleton';

const HealthToday = lazy(() => import('./dashboard/HealthToday').then((m) => ({ default: m.HealthToday })));
const TrainingPlansPage = lazy(() => import('./planner/TrainingPlansPage').then((m) => ({ default: m.TrainingPlansPage })));
const NutritionPage = lazy(() => import('./nutrition/NutritionPage').then((m) => ({ default: m.NutritionPage })));
const ExerciseLibrary = lazy(() => import('./exercises/ExerciseLibrary').then((m) => ({ default: m.ExerciseLibrary })));
const ProgressStats = lazy(() => import('./stats/ProgressStats').then((m) => ({ default: m.ProgressStats })));

export function HealthSpace() {
  const health = useHealthControllerContext();
  if (health.loadError) return <section role="alert" className="space-y-4 rounded-2xl border border-danger-border bg-danger-soft p-6 text-center text-text-primary">
    <p>{health.loadError}</p><button type="button" className="min-h-11 rounded-xl bg-space-primary px-5 py-3 font-bold text-space-primary-fg transition-colors hover:bg-space-primary-hover" onClick={() => void health.loadHealthData()}>إعادة المحاولة</button>
  </section>;
  if (health.isLoading) return <p role="status" className="p-6 text-center">جارٍ تحميل مساحة الصحة…</p>;
  return <Suspense fallback={<WorkspaceBootSkeleton variant="app" compact />}><Routes>
    <Route index element={<HealthToday />} />
    <Route path="exercises" element={<ExerciseLibrary exercises={health.exercises}
      onToggleFavorite={health.handleToggleFavorite} onAddExercise={health.handleAddExercise}
      onPreviewExerciseInPlayer={health.handlePreviewSingleExercise} />} />
    <Route path="plans" element={<TrainingPlansPage />} />
    <Route path="nutrition" element={<NutritionPage />} />
    <Route path="progress" element={<ProgressStats streakStats={health.streakStats} workoutLogs={health.workoutLogs} />} />
    <Route path="tasks" element={<SpaceTasksView spaceId="health" />} />
    <Route path="*" element={<Navigate to="/health" replace />} />
  </Routes></Suspense>;
}
