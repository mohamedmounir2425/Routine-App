import React from 'react';
import { Star, Clock, Repeat } from 'lucide-react';
import { Exercise } from '../../../../types';
import { ExerciseAnimation } from '../../player/components/ExerciseAnimation';

interface ExerciseCardProps {
  exercise: Exercise;
  onSelect: (ex: Exercise) => void;
  onToggleFavorite: (id: string, isFav: boolean) => void;
}

export const ExerciseCard: React.FC<ExerciseCardProps> = ({
  exercise,
  onSelect,
  onToggleFavorite,
}) => {
  const categoryLabel =
    exercise.category === 'back'
      ? 'علاج الظهر'
      : exercise.category === 'core'
        ? 'تثبيت الجذع'
        : exercise.category === 'neck'
          ? 'أعلى الظهر والرقبة'
          : 'مرونة وإطالة';

  return (
    <div
      onClick={() => onSelect(exercise)}
      className="group relative rounded-2xl border border-border-default bg-bg-surface shadow-[var(--shadow-card)] p-4 cursor-pointer flex flex-col justify-between transition-all active:scale-[0.985] hover:border-space-border"
    >
      <div>
        {/* Static Thumbnail + Favorite Button */}
        <div className="relative w-full h-28 rounded-xl border border-border-subtle bg-bg-subtle mb-3 flex items-center justify-center overflow-hidden">
          <span className="absolute top-2 right-2 z-10 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-bg-surface/90 text-text-secondary border border-border-default backdrop-blur-md">
            {categoryLabel}
          </span>
          <button
            type="button"
            aria-label={exercise.isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
            onClick={e => {
              e.stopPropagation();
              onToggleFavorite(exercise.id, !exercise.isFavorite);
            }}
            className="absolute top-2 left-2 z-10 grid size-11 place-items-center rounded-full border border-border-default bg-bg-surface/90 backdrop-blur-md transition-colors hover:bg-bg-subtle"
          >
            <Star
              className={`w-4 h-4 ${
                exercise.isFavorite ? 'fill-warning-base text-warning-base' : 'text-text-muted'
              }`}
            />
          </button>

          <ExerciseAnimation
            slug={exercise.animationSlug}
            category={exercise.category}
            thumbnail
            className="w-full h-full max-w-[180px]"
          />
        </div>

        {/* Exercise Name */}
        <h3 className="text-base font-bold text-text-primary font-['Tajawal'] group-hover:text-space-text transition-colors line-clamp-1">
          {exercise.arabicName}
        </h3>
        <p className="text-xs text-text-muted mt-0.5 truncate">{exercise.name}</p>
      </div>

      {/* Reps or Seconds Summary Row */}
      <div className="mt-3 pt-2.5 border-t border-border-subtle flex items-center justify-between text-xs text-text-secondary">
        {exercise.reps ? (
          <span className="flex items-center gap-1.5 font-semibold">
            <Repeat className="w-3.5 h-3.5 text-space-text" />
            <span>{exercise.reps} تكرار</span>
          </span>
        ) : (
          <span className="flex items-center gap-1.5 font-semibold">
            <Clock className="w-3.5 h-3.5 text-space-text" />
            <span>{exercise.durationSeconds} ثانية</span>
          </span>
        )}
        <span className="text-[11px] text-space-text font-semibold group-hover:underline">
          التفاصيل ←
        </span>
      </div>
    </div>
  );
};
