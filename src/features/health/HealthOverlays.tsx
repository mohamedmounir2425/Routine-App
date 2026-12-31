import { CalendarCheck, Clock, Plus } from 'lucide-react';
import type { UserSettings } from '../../types';
import { ConfirmOverlay, ResponsiveOverlay } from '../../components/ui/ResponsiveOverlay';
import { useHealthControllerContext } from './HealthContext';
import { RoutineBuilderModal } from './planner/components/RoutineBuilderModal';
import { WorkoutPlayer } from './player/WorkoutPlayer';

export default function HealthOverlays({ settings, isTvMode }: { settings: UserSettings; isTvMode: boolean }) {
  const health = useHealthControllerContext();
  const missingConfirm = health.pendingMissingExercisesConfirm;
  const occChoice = health.pendingOccurrenceChoice;

  return (
    <>
      <RoutineBuilderModal
        isOpen={health.isRoutineBuilderOpen}
        onClose={() => {
          health.setIsRoutineBuilderOpen(false);
          health.setEditingRoutine(null);
        }}
        onSave={health.handleSaveCustomRoutine}
        availableExercises={health.exercises}
        initialRoutine={health.editingRoutine}
      />

      <ConfirmOverlay
        open={!!missingConfirm}
        onCancel={() => missingConfirm?.resolve(false)}
        tone="warning"
        title="بعض التمارين غير متاحة"
        description={
          missingConfirm
            ? `هناك ${missingConfirm.missingCount} تمارين في هذه الجلسة لم تعد موجودة في المكتبة. يمكنك المتابعة بالتمارين المتاحة فقط أو الرجوع لإصلاح الخطة.`
            : undefined
        }
        confirmLabel="متابعة المتاح فقط"
        cancelLabel="إلغاء ومراجعة الخطة"
        onConfirm={() => missingConfirm?.resolve(true)}
      />

      <ResponsiveOverlay
        open={!!occChoice}
        onOpenChange={(open) => {
          if (!open) occChoice?.resolve(null);
        }}
        kind="details"
        title="ربط الجلسة بموعد اليوم"
        description={
          occChoice
            ? `لديك مواعيد مستحقة اليوم لـ «${occChoice.routineName}». اختر موعدًا لإكماله أو نفّذها كجلسة إضافية.`
            : undefined
        }
        icon={
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-space-soft text-space-text">
            <CalendarCheck className="size-5" />
          </span>
        }
        desktopClassName="max-w-md"
      >
        <div className="flex flex-col gap-2.5 pb-2">
          {occChoice?.due.map((o, idx) => (
            <button
              key={o.id}
              type="button"
              onClick={() => occChoice.resolve(o.id)}
              className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border-default bg-bg-subtle px-4 py-3 text-start transition-colors hover:border-space-border hover:bg-space-soft/50"
            >
              <div className="min-w-0">
                <div className="text-sm font-bold text-text-primary">موعد #{idx + 1}</div>
                <div className="mt-0.5 flex items-center gap-1.5 text-xs text-text-muted">
                  <Clock className="size-3.5" />
                  <span>{o.time ?? 'بدون وقت محدد'}</span>
                  {o.status === 'partial' && <span>· جزئية</span>}
                </div>
              </div>
              <span className="shrink-0 rounded-full border border-space-border bg-space-soft px-3 py-1 text-xs font-bold text-space-text">
                إكمال الموعد
              </span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => occChoice?.resolve('extra')}
            className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-dashed border-border-strong bg-transparent px-4 py-3 text-start transition-colors hover:border-space-border hover:bg-bg-subtle"
          >
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-xl bg-bg-subtle text-text-secondary">
                <Plus className="size-4" />
              </span>
              <div>
                <div className="text-sm font-bold text-text-primary">تنفيذ إضافي</div>
                <div className="text-xs text-text-muted">لا يغيّر حالة مواعيد اليوم المجدولة</div>
              </div>
            </div>
          </button>
        </div>
      </ResponsiveOverlay>

      {health.activeRoutine && health.activeRoutineExercises.length > 0 && (
        <WorkoutPlayer
          routine={health.activeRoutine}
          exercises={health.activeRoutineExercises}
          allAvailableExercises={health.exercises}
          defaultRestSeconds={settings.defaultRestSeconds}
          soundEnabled={settings.soundBeepsEnabled}
          voiceCoachEnabled={settings.voiceCoachEnabled}
          isTvModeInitial={isTvMode}
          workoutVideoAutoplay={settings.workoutVideoAutoplay ?? true}
          workoutVideoMuted={settings.workoutVideoMuted ?? true}
          workoutVideoLoop={settings.workoutVideoLoop ?? true}
          defaultViewMode={settings.workoutDefaultViewMode || 'video'}
          onClose={health.closePlayer}
          onFinishWorkout={health.handleFinishWorkout}
        />
      )}
    </>
  );
}
