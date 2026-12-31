import { lazy, Suspense, type ReactNode } from 'react';
import type { UserSettings } from '../../types';
import type { NutritionRecipeAdapter } from '../../types/health';
import { NutritionRecipeContext } from './nutrition/NutritionContext';
import { HealthContext } from './HealthContext';
import { useHealthController } from './hooks/useHealthController';
import { SpaceBoundary } from '../../shared/ui/SpaceBoundary';

const HealthOverlays = lazy(() => import('./HealthOverlays'));

export function HealthProvider({ settings, isTvMode, children, recipes }: {
  settings: UserSettings; isTvMode: boolean; children: ReactNode; recipes: NutritionRecipeAdapter;
}) {
  const health = useHealthController(settings);
  return <NutritionRecipeContext.Provider value={recipes}><HealthContext.Provider value={health}>
    {children}
    {health.playbackLoading && <div role="status" className="fixed inset-x-4 bottom-24 z-[var(--z-toast)] mx-auto max-w-sm rounded-xl border border-border-default bg-bg-surface-elevated p-4 text-center text-text-primary shadow-[var(--shadow-elevated)]">جارٍ تجهيز التمرين…</div>}
    {health.actionError && <div role="alert" className="fixed inset-x-4 bottom-24 z-[var(--z-toast)] mx-auto flex max-w-md items-center justify-between gap-4 rounded-xl border border-danger-border bg-danger-soft p-4 text-danger-text shadow-[var(--shadow-elevated)]">
      <span>{health.actionError}</span><button type="button" className="min-h-11 shrink-0 rounded-lg border border-border-default bg-bg-surface px-4 py-2 text-text-primary" onClick={() => health.setActionError(null)}>إغلاق</button>
    </div>}
    {(health.activeRoutine || health.isRoutineBuilderOpen || health.pendingMissingExercisesConfirm || health.pendingOccurrenceChoice) && <SpaceBoundary fallback={<section role="alert" className="fixed inset-x-4 bottom-24 z-[var(--z-toast)] mx-auto max-w-md space-y-3 rounded-xl border border-border-default bg-bg-surface-elevated p-4 text-center text-text-primary shadow-[var(--shadow-elevated)]">
      <p>تعذر فتح أدوات التمرين. أغلقها وحاول بعد إعادة تحميل الصفحة.</p>
      <button type="button" className="min-h-11 rounded-lg border border-border-default bg-bg-surface px-4 py-2 text-text-primary" onClick={() => { health.closePlayer(); health.setIsRoutineBuilderOpen(false); }}>إغلاق</button>
    </section>}><Suspense fallback={<p role="status" className="fixed inset-x-4 bottom-24 z-[var(--z-toast)] mx-auto max-w-sm rounded-xl border border-border-default bg-bg-surface-elevated p-4 text-center text-text-primary shadow-[var(--shadow-elevated)]">جارٍ تحميل أدوات التمرين…</p>}>
      <HealthOverlays settings={settings} isTvMode={isTvMode} />
    </Suspense></SpaceBoundary>}
  </HealthContext.Provider></NutritionRecipeContext.Provider>;
}
