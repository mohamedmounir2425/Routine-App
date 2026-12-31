import React, { useEffect, useState } from 'react';
import { Play, Star, AlertTriangle, ExternalLink } from 'lucide-react';
import { Exercise } from '../../../../types';
import { ResponsiveOverlay } from '../../../../components/ui/ResponsiveOverlay';
import { ExerciseAnimation } from '../../player/components/ExerciseAnimation';
import { buildWorkoutVideoUrl } from '../../../../utils/youtube';

interface ExerciseDetailsModalProps {
  exercise: Exercise | null;
  onClose: () => void;
  onToggleFavorite: (id: string, isFav: boolean) => void;
  onPreviewExerciseInPlayer?: (exercise: Exercise) => void;
}

const CATEGORY_LABELS: Record<Exercise['category'], string> = {
  back: 'ظهر',
  core: 'تقوية الجذع',
  neck: 'أعلى الظهر والرقبة',
  legs: 'أرجل',
  mobility: 'مرونة وإطالة',
};

export const ExerciseDetailsModal: React.FC<ExerciseDetailsModalProps> = ({
  exercise,
  onClose,
  onToggleFavorite,
  onPreviewExerciseInPlayer,
}) => {
  const [modalViewMode, setModalViewMode] = useState<'video' | 'animation'>('animation');

  useEffect(() => {
    if (exercise) {
      setModalViewMode(exercise.videoUrl ? 'video' : 'animation');
    }
  }, [exercise]);

  return (
    <ResponsiveOverlay
      open={!!exercise}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      kind="details"
      title={exercise?.arabicName ?? ''}
      description={exercise?.name}
      desktopClassName="max-w-xl"
      footer={
        exercise ? (
          <div className="flex w-full items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                if (onPreviewExerciseInPlayer) onPreviewExerciseInPlayer(exercise);
              }}
              className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl text-xs font-black shadow-sm sm:text-sm"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>بدء التمرين الفردي</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleFavorite(exercise.id, !exercise.isFavorite)}
              aria-label={exercise.isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
              className={`grid size-11 shrink-0 cursor-pointer place-items-center rounded-2xl border transition-colors ${
                exercise.isFavorite
                  ? 'border-warning-border bg-warning-soft text-warning-text'
                  : 'border-border-default bg-bg-subtle text-text-muted hover:text-text-primary'
              }`}
            >
              <Star
                className={`h-4 w-4 ${
                  exercise.isFavorite ? 'fill-warning-base text-warning-base' : ''
                }`}
              />
            </button>
          </div>
        ) : undefined
      }
    >
      {exercise && (
        <div className="space-y-4 pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full border border-space-border bg-space-soft px-2.5 py-0.5 text-xs font-bold text-space-text">
              {CATEGORY_LABELS[exercise.category] ?? 'مرونة وإطالة'}
            </span>

            <div className="flex items-center gap-2">
              {exercise.videoUrl && (
                <div className="flex gap-1 rounded-xl border border-border-default bg-bg-subtle p-1">
                  <button
                    type="button"
                    onClick={() => setModalViewMode('video')}
                    className={`min-h-8 cursor-pointer rounded-lg px-2.5 text-xs font-bold transition-colors ${
                      modalViewMode === 'video'
                        ? 'bg-danger-base text-on-accent shadow-xs'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    فيديو
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalViewMode('animation')}
                    className={`min-h-8 cursor-pointer rounded-lg px-2.5 text-xs font-bold transition-colors ${
                      modalViewMode === 'animation'
                        ? 'bg-space-primary text-space-primary-fg shadow-xs'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    رسم الحركة
                  </button>
                </div>
              )}

              {exercise.youtubeUrl && (
                <a
                  href={exercise.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-danger-text underline underline-offset-4 hover:opacity-80"
                >
                  <span>YouTube</span>
                  <ExternalLink className="size-3" />
                </a>
              )}
            </div>
          </div>

          <div className="flex h-52 w-full items-center justify-center overflow-hidden rounded-2xl border border-border-default bg-bg-subtle sm:h-60">
            {modalViewMode === 'video' && exercise.videoUrl ? (
              <iframe
                src={buildWorkoutVideoUrl(exercise.videoUrl, {
                  autoplay: false,
                  mute: true,
                  loop: true,
                })}
                title={exercise.name}
                className="h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <ExerciseAnimation exercise={exercise} className="h-full w-full border-0 rounded-none" />
            )}
          </div>

          {exercise.description && (
            <p className="text-xs leading-relaxed text-text-secondary sm:text-sm">
              {exercise.description}
            </p>
          )}

          {exercise.instructions.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-black text-text-primary">خطوات التنفيذ السليمة</h4>
              <ul className="space-y-2 text-xs text-text-secondary">
                {exercise.instructions.map((inst, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-space-soft text-[11px] font-bold text-space-text">
                      {i + 1}
                    </span>
                    <span className="leading-relaxed">{inst}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {exercise.precautions && exercise.precautions.length > 0 && (
            <div className="flex items-start gap-2 rounded-2xl border border-warning-border bg-warning-soft p-3.5 text-xs text-warning-text">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-base" />
              <div>
                <strong className="mb-0.5 block text-[11px]">تنبيه للحماية</strong>
                {exercise.precautions[0]}
              </div>
            </div>
          )}

          {exercise.targetMuscles.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-xs text-text-muted">العضلات المستهدفة:</span>
              {exercise.targetMuscles.map((m) => (
                <span
                  key={m}
                  className="rounded-lg border border-border-subtle bg-bg-subtle px-2 py-0.5 text-[11px] font-semibold text-text-secondary"
                >
                  {m}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </ResponsiveOverlay>
  );
};
