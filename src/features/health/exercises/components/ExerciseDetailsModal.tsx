import React, { useState } from 'react';
import { X, Play, Star, AlertTriangle } from 'lucide-react';
import { Exercise } from '../../../../types';
import { ExerciseAnimation } from '../../player/components/ExerciseAnimation';
import { buildWorkoutVideoUrl } from '../../../../utils/youtube';

interface ExerciseDetailsModalProps {
  exercise: Exercise | null;
  onClose: () => void;
  onToggleFavorite: (id: string, isFav: boolean) => void;
  onPreviewExerciseInPlayer?: (exercise: Exercise) => void;
}

export const ExerciseDetailsModal: React.FC<ExerciseDetailsModalProps> = ({
  exercise,
  onClose,
  onToggleFavorite,
  onPreviewExerciseInPlayer,
}) => {
  const [modalViewMode, setModalViewMode] = useState<'video' | 'animation'>('video');

  if (!exercise) return null;

  return (
    <div className="fixed inset-0 z-[var(--z-overlay)] flex items-center justify-center p-3 sm:p-6 max-md:items-end max-md:p-0 bg-[var(--bg-overlay)] backdrop-blur-md overflow-y-auto">
      <div className="relative z-[var(--z-modal)] w-full max-w-xl rounded-2xl max-md:rounded-t-3xl max-md:rounded-b-none border border-border-default bg-bg-surface-elevated text-text-primary p-5 sm:p-8 shadow-[var(--shadow-elevated)] animate-in zoom-in-95 duration-200 max-h-[92dvh] overflow-y-auto my-auto custom-scrollbar">
        <button
          onClick={onClose}
          aria-label="إغلاق"
          className="absolute top-4 left-4 sm:top-5 sm:left-5 grid size-11 place-items-center rounded-xl border border-border-default bg-bg-subtle text-text-muted hover:text-text-primary transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="mb-4 text-right">
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-space-soft text-space-text border border-space-border">
            {exercise.category === 'back' ? 'علاج الظهر' : exercise.category === 'core' ? 'تقوية الجذع' : 'مرونة وإطالة'}
          </span>
          <h3 className="text-xl sm:text-2xl font-black text-text-primary font-['Tajawal'] mt-1">
            {exercise.arabicName}
          </h3>
          <p className="text-xs text-text-muted">{exercise.name}</p>
        </div>

        {/* Media switcher pills & direct link */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex gap-1.5 bg-bg-subtle p-1 rounded-xl border border-border-default">
            {exercise.videoUrl && (
              <button
                onClick={() => setModalViewMode('video')}
                className={`min-h-9 px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
                  modalViewMode === 'video' ? 'bg-danger-base text-on-accent shadow-sm' : 'text-text-muted hover:text-text-primary'
                }`}
              >
                فيديو يوتيوب
              </button>
            )}
            <button
              onClick={() => setModalViewMode('animation')}
              className={`min-h-9 px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
                modalViewMode === 'animation' ? 'bg-space-primary text-space-primary-fg shadow-sm' : 'text-text-muted hover:text-text-primary'
              }`}
            >
              رسم توضيحي
            </button>
          </div>

          {exercise.youtubeUrl && (
            <a
              href={exercise.youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-danger-text hover:opacity-80 flex items-center gap-1 font-semibold underline underline-offset-4"
            >
              <span>فتح في YouTube</span>
              <span>↗</span>
            </a>
          )}
        </div>

        {/* Visual presentation */}
        <div className="w-full h-48 sm:h-56 bg-bg-subtle border border-border-default rounded-2xl mb-4 overflow-hidden flex items-center justify-center">
          {modalViewMode === 'video' && exercise.videoUrl ? (
            <iframe
              src={buildWorkoutVideoUrl(exercise.videoUrl, { autoplay: false, mute: true, loop: true })}
              title={exercise.name}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <ExerciseAnimation slug={exercise.animationSlug} category={exercise.category} />
          )}
        </div>

        {/* Instructions */}
        <div className="space-y-4 text-right">
          <div>
            <h4 className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-2">
              خطوات التنفيذ السليمة:
            </h4>
            <ul className="space-y-2 text-xs text-text-secondary">
              {exercise.instructions.map((inst, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-space-soft text-space-text text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span className="leading-relaxed">{inst}</span>
                </li>
              ))}
            </ul>
          </div>

          {exercise.precautions && exercise.precautions.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-warning-soft border border-warning-border text-xs text-warning-text flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-warning-base" />
              <div>
                <strong className="block text-[11px] text-warning-text mb-0.5">تنبيه لمرضى الظهر:</strong>
                {exercise.precautions[0]}
              </div>
            </div>
          )}

          {/* Muscles */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2">
            <span className="text-xs text-text-muted">العضلات المستهدفة:</span>
            {exercise.targetMuscles.map(m => (
              <span key={m} className="px-2 py-0.5 rounded-lg bg-bg-subtle border border-border-subtle text-[11px] text-text-secondary">
                {m}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-border-default flex gap-3">
          <button
            onClick={() => {
              onClose();
              if (onPreviewExerciseInPlayer) onPreviewExerciseInPlayer(exercise);
            }}
            className="flex-1 min-h-11 py-3 rounded-2xl bg-space-primary text-space-primary-fg font-bold text-xs hover:bg-space-primary-hover flex items-center justify-center gap-2 transition-colors shadow-sm"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>بدء التمرين الفردي الآن</span>
          </button>

          <button
            onClick={() => {
              onToggleFavorite(exercise.id, !exercise.isFavorite);
            }}
            className={`size-11 grid place-items-center rounded-2xl border transition-colors ${
              exercise.isFavorite
                ? 'bg-warning-soft border-warning-border text-warning-text'
                : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
            }`}
            title="إضافة للمفضلة"
          >
            <Star className={`w-4 h-4 ${exercise.isFavorite ? 'fill-warning-base text-warning-base' : ''}`} />
          </button>
        </div>
      </div>
    </div>
  );
};
