import React, { useState, useEffect } from 'react';
import { ImageOff, Loader2, ExternalLink } from 'lucide-react';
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
      <div className={`flex flex-col items-center justify-center p-4 text-center rounded-2xl bg-slate-900/60 border border-slate-800/80 ${className}`}>
        <ImageOff className="w-6 h-6 text-slate-500 mb-1" />
        {!isThumb && (
          <p className="text-xs text-slate-400 font-medium">{exerciseLabel}</p>
        )}
      </div>
    );
  }

  return (
    <div
      className={`exercise-art relative flex items-center justify-center overflow-hidden rounded-2xl bg-slate-950/90 border border-slate-800/80 group ${className}`}
      data-illustration={slug}
    >
      {isLoading && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1.5 bg-slate-950/80">
          <Loader2 className={`${isThumb ? 'w-4 h-4' : 'w-6 h-6'} text-emerald-400 animate-spin`} />
          {!isThumb && (
            <span className="text-[11px] text-slate-400 font-medium">جارٍ تحميل حركة التمرين…</span>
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
        <div className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-slate-900/80 border border-slate-700/80 text-[10px] font-bold text-amber-300">
          متوقف مؤقتاً
        </div>
      )}

      {shouldShowAttribution && !isLoading && (
        <div className="absolute bottom-1.5 left-2 opacity-40 hover:opacity-100 transition-opacity z-10">
          <a
            href="https://gymvisual.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[9px] text-slate-400 hover:text-emerald-400 flex items-center gap-0.5 bg-slate-950/80 px-1.5 py-0.5 rounded-md border border-slate-800/60"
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
