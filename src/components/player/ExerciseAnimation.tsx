import React, { useState, useEffect } from 'react';
import { ImageOff, Loader2, ExternalLink } from 'lucide-react';
import { Exercise } from '../../types';
import { resolveExerciseMedia, ResolvedExerciseMedia, GYM_VISUAL_ATTRIBUTION } from '../../utils/exerciseMedia';

export function resolveExerciseAnimationSlug(slugOrId?: string): string {
  if (!slugOrId) return '';
  const s = slugOrId.toLowerCase().trim();
  if (s === 'ex-pushup' || s === 'push-up' || s === 'pushup') return 'pushup';
  if (s === 'ex-cat-cow') return 'cat-cow';
  if (s.startsWith('ex-')) return s.slice(3);
  return s;
}

interface Props {
  slug?: string;
  category?: string;
  className?: string;
  staticPreview?: boolean;
  paused?: boolean;
  exercise?: Exercise;
  showAttribution?: boolean;
  alt?: string;
}

export const ExerciseAnimation: React.FC<Props> = ({
  slug,
  category = 'general',
  className = '',
  staticPreview = false,
  paused = false,
  exercise,
  showAttribution = true,
  alt,
}) => {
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
    const initialSrc = staticPreview ? media.thumbnailUrl : media.gifUrl;
    setSrcToLoad(initialSrc);
    setTriedFallback(false);
    setIsLoading(true);
    setHasError(false);
  }, [media?.gifUrl, media?.thumbnailUrl, staticPreview]);

  const handleImageError = () => {
    if (!triedFallback && media && srcToLoad !== media.rawGifUrl) {
      // Try raw GitHub URL if JSDelivr CDN had any issue
      setTriedFallback(true);
      setSrcToLoad(media.rawGifUrl);
      setIsLoading(true);
    } else {
      setHasError(true);
      setIsLoading(false);
    }
  };

  const handleImageLoad = () => {
    setIsLoading(false);
    setHasError(false);
  };

  const exerciseLabel = alt || exercise?.arabicName || exercise?.name || media?.name || slug || 'تمرين رياضي';

  if (!media || hasError) {
    return (
      <div
        className={`exercise-art flex flex-col items-center justify-center gap-2.5 p-4 rounded-2xl bg-slate-950/70 border border-slate-800 text-center ${className}`}
        data-illustration={slug}
      >
        <ImageOff className="h-8 w-8 text-slate-500" aria-hidden="true" />
        <p className="text-xs text-slate-400 font-medium">
          {exerciseLabel}
        </p>
        <span className="text-[10px] text-slate-500">
          يمكنك متابعة التعليمات أو فتح الفيديو التوضيحي
        </span>
      </div>
    );
  }

  return (
    <div
      className={`exercise-art relative flex items-center justify-center overflow-hidden rounded-2xl bg-slate-950/90 border border-slate-800/80 group ${className}`}
      data-illustration={slug}
    >
      {/* Loading Skeleton */}
      {isLoading && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-slate-950/80 backdrop-blur-xs">
          <Loader2 className="w-6 h-6 text-emerald-400 animate-spin" />
          <span className="text-[11px] text-slate-400 font-medium font-['Tajawal']">جارٍ تحميل حركة التمرين…</span>
        </div>
      )}

      {/* Exercise Animation GIF / Thumbnail */}
      <img
        src={srcToLoad}
        alt={exerciseLabel}
        onLoad={handleImageLoad}
        onError={handleImageError}
        loading="lazy"
        className={`w-full h-full object-contain filter drop-shadow-md transition-opacity duration-300 ${
          isLoading ? 'opacity-0' : 'opacity-100'
        } ${paused ? 'filter grayscale-30 brightness-90' : ''}`}
      />

      {/* Paused Overlay Indicator */}
      {paused && !staticPreview && !isLoading && (
        <div className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-slate-900/80 border border-slate-700/80 text-[10px] font-bold text-amber-300 backdrop-blur-xs">
          مؤقت
        </div>
      )}

      {/* Subtle Media Attribution (Gym visual) */}
      {showAttribution && !isLoading && (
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
