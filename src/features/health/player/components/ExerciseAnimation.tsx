import React, { useState, useEffect } from 'react';
import { Dumbbell, Loader2, ExternalLink } from 'lucide-react';
import { Exercise } from '../../../../types';
import { resolveExerciseMedia, ResolvedExerciseMedia, GYM_VISUAL_ATTRIBUTION } from '../../../../utils/exerciseMedia';

interface Props {
  slug?: string;
  category?: string;
  className?: string;
  thumbnail?: boolean;
  staticPreview?: boolean;
  isPaused?: boolean;
  paused?: boolean;
  exercise?: Exercise;
  showAttribution?: boolean;
  alt?: string;
}

export const ExerciseAnimation: React.FC<Props> = ({
  slug,
  category = 'general',
  className = '',
  thumbnail = false,
  staticPreview = false,
  isPaused = false,
  paused = false,
  exercise,
  showAttribution,
  alt,
}) => {
  const isThumb = thumbnail || staticPreview;
  const isStopped = isPaused || paused;
  const shouldShowAttribution = showAttribution ?? !isThumb;
  const media: ResolvedExerciseMedia | null = resolveExerciseMedia(exercise || slug, category);

  const [srcToLoad, setSrcToLoad] = useState<string>('');
  const [triedFallback, setTriedFallback] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hasError, setHasError] = useState<boolean>(false);

  useEffect(() => {
    if (!media) {
      setHasError(true);
      setIsLoading(false);
      return;
    }
    const initialSrc = isThumb ? media.thumbnailUrl : media.gifUrl;
    setSrcToLoad(initialSrc);
    setTriedFallback(false);
    setIsLoading(true);
    setHasError(false);
  }, [media?.gifUrl, media?.thumbnailUrl, isThumb]);

  const handleImageError = () => {
    if (!triedFallback && media && srcToLoad !== media.rawGifUrl) {
      setTriedFallback(true);
      setSrcToLoad(media.rawGifUrl);
      return;
    }
    setIsLoading(false);
    setHasError(true);
  };

  const handleImageLoad = () => {
    setIsLoading(false);
    setHasError(false);
  };

  const exerciseLabel = alt || exercise?.arabicName || exercise?.name || media?.name || slug || 'تمرين';

  if (hasError || !media) {
    return (
      <div className={`flex flex-col items-center justify-center p-3 text-center rounded-2xl bg-bg-subtle border border-border-subtle ${className}`}>
        <span className={`grid place-items-center rounded-full bg-space-soft text-space-text ${isThumb ? 'size-8' : 'size-12 mb-2'}`}>
          <Dumbbell className={isThumb ? 'size-4' : 'size-6'} />
        </span>
        {!isThumb && (
          <>
            <p className="text-xs font-bold text-text-secondary line-clamp-1">{exerciseLabel}</p>
            <p className="mt-0.5 text-[10.5px] text-text-muted">لا يوجد رسم متاح أو الجهاز غير متصل</p>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      className={`exercise-art relative flex items-center justify-center overflow-hidden rounded-2xl bg-bg-subtle border border-border-subtle group ${className}`}
      data-illustration={slug}
    >
      {isLoading && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1.5 bg-bg-surface/85">
          <Loader2 className={`${isThumb ? 'w-4 h-4' : 'w-6 h-6'} text-space-primary animate-spin`} />
          {!isThumb && (
            <span className="text-[11px] text-text-muted font-medium">جارٍ تحميل حركة التمرين…</span>
          )}
        </div>
      )}

      <img
        src={srcToLoad}
        alt={exerciseLabel}
        onLoad={handleImageLoad}
        onError={handleImageError}
        loading="lazy"
        className={`w-full h-full object-contain transition-opacity duration-300 ${
          isLoading ? 'opacity-0' : 'opacity-100'
        } ${isStopped ? 'grayscale opacity-80' : ''}`}
      />

      {isStopped && !isThumb && !isLoading && (
        <div className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-warning-soft border border-warning-border text-[10px] font-bold text-warning-text">
          متوقف مؤقتاً
        </div>
      )}

      {shouldShowAttribution && !isLoading && (
        <div className="absolute bottom-1.5 left-2 opacity-60 hover:opacity-100 transition-opacity z-10">
          <a
            href="https://gymvisual.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[9px] text-text-muted hover:text-space-text flex items-center gap-0.5 bg-bg-surface/90 px-1.5 py-0.5 rounded-md border border-border-default"
            title={GYM_VISUAL_ATTRIBUTION}
          >
            <span>Gym visual</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      )}
    </div>
  );
};
