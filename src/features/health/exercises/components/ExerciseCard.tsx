import React from 'react';
import { Star, Clock, Repeat } from 'lucide-react';
import { Exercise } from '../../../../types';
import { ExerciseAnimation } from '../../player/components/ExerciseAnimation';

interface ExerciseCardProps {
  exercise: Exercise;
  onSelect: (ex: Exercise) => void;
  onToggleFavorite: (id: string, isFav: boolean) => void;
}

const CATEGORY_LABELS: Record<Exercise['category'], string> = {
  back: 'ظهر',
  core: 'جذع وبطن',
  neck: 'أعلى الظهر والرقبة',
  legs: 'أرجل',
  mobility: 'مرونة وإطالة',
};

export const ExerciseCard: React.FC<ExerciseCardProps> = ({
  exercise,
  onSelect,
  onToggleFavorite,
}) => {
  const categoryLabel = CATEGORY_LABELS[exercise.category] ?? 'مرونة وإطالة';

  return (
    <div
      onClick={() => onSelect(exercise)}
      className="group relative flex cursor-pointer flex-col justify-between rounded-2xl border border-border-default bg-bg-surface p-3.5 shadow-[var(--shadow-card)] transition-all hover:border-space-border active:scale-[0.985]"
    >
      <div>
        <div className="relative mb-3 flex h-28 w-full items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-bg-subtle">
          <span className="absolute top-2 right-2 z-10 rounded-full border border-border-default bg-bg-surface/90 px-2.5 py-0.5 text-[10px] font-bold text-text-secondary backdrop-blur-md">
            {categoryLabel}
          </span>
          <button
            type="button"
            aria-label={exercise.isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(exercise.id, !exercise.isFavorite);
            }}
            className="absolute top-1.5 left-1.5 z-10 grid size-9 cursor-pointer place-items-center rounded-full border border-border-default bg-bg-surface/90 backdrop-blur-md transition-colors hover:bg-bg-subtle"
          >
            <Star
              className={`h-4 w-4 ${
                exercise.isFavorite ? 'fill-warning-base text-warning-base' : 'text-text-muted'
              }`}
            />
          </button>

          <ExerciseAnimation
            exercise={exercise}
            thumbnail
            className="h-full w-full max-w-[180px] border-0 rounded-none"
          />
        </div>

        <h3 className="line-clamp-1 text-sm font-black text-text-primary transition-colors group-hover:text-space-text sm:text-base">
          {exercise.arabicName}
        </h3>
        <p className="mt-0.5 truncate text-xs text-text-muted">{exercise.name}</p>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-2.5 text-xs text-text-secondary">
        {exercise.reps ? (
          <span className="flex items-center gap-1.5 font-semibold">
            <Repeat className="h-3.5 w-3.5 text-space-text" />
            <span>{exercise.reps} تكرار</span>
          </span>
        ) : (
          <span className="flex items-center gap-1.5 font-semibold">
            <Clock className="h-3.5 w-3.5 text-space-text" />
            <span>{exercise.durationSeconds} ثانية</span>
          </span>
        )}
        <span className="text-[11px] font-bold text-space-text group-hover:underline">
          التفاصيل ←
        </span>
      </div>
    </div>
  );
};
