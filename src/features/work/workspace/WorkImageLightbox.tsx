import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Download, Loader2, RefreshCw, X } from 'lucide-react';
import {
  formatFileSize,
  getAttachmentSignedUrl,
} from '../../../db/taskAttachmentStorage';
import { useBackClose } from '../../../hooks/useBackClose';
import { appFeedback } from '../../../shared/ui/appFeedback';

export interface LightboxImageItem {
  id: string;
  name: string;
  storagePath: string;
  mimeType: string;
  sizeBytes?: number;
  initialUrl?: string;
}

interface WorkImageLightboxProps {
  items: LightboxImageItem[];
  index: number;
  dir?: 'ltr' | 'rtl';
  onIndexChange: (nextIndex: number) => void;
  onClose: () => void;
  onDownload?: (item: LightboxImageItem, activeUrl?: string | null) => void;
}

export const WorkImageLightbox: React.FC<WorkImageLightboxProps> = ({
  items,
  index,
  dir = 'ltr',
  onIndexChange,
  onClose,
  onDownload,
}) => {
  const isRtl = dir === 'rtl';
  useBackClose(true, onClose);

  const [urlCache, setUrlCache] = useState<Record<string, string>>(() => {
    const seed: Record<string, string> = {};
    for (const item of items) {
      if (item.initialUrl) seed[item.storagePath] = item.initialUrl;
    }
    return seed;
  });
  const [failedPaths, setFailedPaths] = useState<Record<string, boolean>>({});
  const urlCacheRef = useRef<Record<string, string>>(urlCache);
  const inFlightPathsRef = useRef<Set<string>>(new Set());
  const isMountedRef = useRef(true);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  useEffect(() => {
    urlCacheRef.current = urlCache;
  }, [urlCache]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const safeIndex = Math.max(0, Math.min(items.length - 1, index));
  const current = items[safeIndex];
  const hasMultiple = items.length > 1;
  const itemsKey = useMemo(() => items.map((i) => i.storagePath).join('|'), [items]);

  const fetchUrlForPath = useCallback((storagePath: string, force = false) => {
    if (!storagePath) return;
    if (!force && (urlCacheRef.current[storagePath] || inFlightPathsRef.current.has(storagePath))) {
      return;
    }
    inFlightPathsRef.current.add(storagePath);
    if (force) {
      setFailedPaths((prev) => {
        if (!prev[storagePath]) return prev;
        const next = { ...prev };
        delete next[storagePath];
        return next;
      });
    }
    void getAttachmentSignedUrl(storagePath)
      .then((res) => {
        if (!isMountedRef.current) return;
        if (res) {
          urlCacheRef.current = { ...urlCacheRef.current, [storagePath]: res };
          setUrlCache((prev) => (prev[storagePath] === res ? prev : { ...prev, [storagePath]: res }));
          setFailedPaths((prev) => {
            if (!prev[storagePath]) return prev;
            const next = { ...prev };
            delete next[storagePath];
            return next;
          });
        } else {
          setFailedPaths((prev) => (prev[storagePath] ? prev : { ...prev, [storagePath]: true }));
        }
      })
      .catch(() => {
        if (isMountedRef.current) {
          setFailedPaths((prev) => (prev[storagePath] ? prev : { ...prev, [storagePath]: true }));
        }
      })
      .finally(() => {
        inFlightPathsRef.current.delete(storagePath);
      });
  }, []);

  const goPrev = useCallback(() => {
    if (!hasMultiple) return;
    onIndexChange((safeIndex - 1 + items.length) % items.length);
  }, [hasMultiple, safeIndex, items.length, onIndexChange]);

  const goNext = useCallback(() => {
    if (!hasMultiple) return;
    onIndexChange((safeIndex + 1) % items.length);
  }, [hasMultiple, safeIndex, items.length, onIndexChange]);

  // Seed any initialUrl provided and fetch active + adjacent images.
  // Never cancel resolved URLs on index switch — only guard against unmount.
  useEffect(() => {
    for (const item of items) {
      if (item.initialUrl && !urlCacheRef.current[item.storagePath]) {
        urlCacheRef.current = { ...urlCacheRef.current, [item.storagePath]: item.initialUrl };
        setUrlCache((prev) =>
          prev[item.storagePath] ? prev : { ...prev, [item.storagePath]: item.initialUrl! }
        );
      }
    }

    const targets = [
      items[safeIndex],
      hasMultiple ? items[(safeIndex - 1 + items.length) % items.length] : null,
      hasMultiple ? items[(safeIndex + 1) % items.length] : null,
    ].filter((x): x is LightboxImageItem => Boolean(x));

    for (const item of targets) {
      fetchUrlForPath(item.storagePath);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeIndex, itemsKey, hasMultiple, fetchUrlForPath]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (isRtl) goNext();
        else goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (isRtl) goPrev();
        else goNext();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose, goPrev, goNext, isRtl]);

  if (!current) return null;
  const activeUrl = failedPaths[current.storagePath]
    ? null
    : (urlCache[current.storagePath] ?? current.initialUrl ?? null);
  const isFailed = Boolean(failedPaths[current.storagePath]) && !activeUrl;

  return (
    <div
      dir={dir}
      data-work-popover="true"
      className="fixed inset-0 z-[220] bg-black/90 flex flex-col select-none"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onTouchStart={(e) => {
        if (!hasMultiple || e.touches.length !== 1) return;
        touchStartXRef.current = e.touches[0].clientX;
        touchStartYRef.current = e.touches[0].clientY;
      }}
      onTouchEnd={(e) => {
        if (!hasMultiple || touchStartXRef.current === null || touchStartYRef.current === null) return;
        const endTouch = e.changedTouches[0];
        const dx = endTouch.clientX - touchStartXRef.current;
        const dy = endTouch.clientY - touchStartYRef.current;
        touchStartXRef.current = null;
        touchStartYRef.current = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          if (dx < 0) {
            if (isRtl) goPrev();
            else goNext();
          } else {
            if (isRtl) goNext();
            else goPrev();
          }
        }
      }}
    >
      {/* Top Bar */}
      <div
        className="h-14 px-3 sm:px-4 flex items-center justify-between gap-3 bg-gradient-to-b from-black/60 to-transparent shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex items-center gap-2.5 text-white">
          <span dir="auto" className="text-sm font-semibold truncate">
            {current.name}
          </span>
          {current.sizeBytes !== undefined && (
            <span className="text-[11px] text-white/65 tabular-nums shrink-0 hidden sm:inline">
              {formatFileSize(current.sizeBytes)}
            </span>
          )}
          {hasMultiple && (
            <span className="px-2 py-0.5 rounded-md bg-white/15 text-[11px] font-semibold tabular-nums shrink-0">
              {safeIndex + 1} / {items.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              void (async () => {
                try {
                  await navigator.clipboard.writeText(current.name);
                  appFeedback.success(isRtl ? 'تم نسخ اسم الصورة' : 'Image name copied');
                } catch {
                  try {
                    const ta = document.createElement('textarea');
                    ta.value = current.name;
                    ta.style.position = 'fixed';
                    ta.style.opacity = '0';
                    document.body.appendChild(ta);
                    ta.select();
                    document.execCommand('copy');
                    ta.remove();
                    appFeedback.success(isRtl ? 'تم نسخ اسم الصورة' : 'Image name copied');
                  } catch {
                    appFeedback.error(isRtl ? 'تعذر النسخ' : 'Copy failed');
                  }
                }
              })();
            }}
            className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors"
            aria-label={isRtl ? 'نسخ اسم الصورة' : 'Copy image name'}
            title={isRtl ? 'نسخ اسم الصورة' : 'Copy image name'}
          >
            <Copy className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">{isRtl ? 'نسخ الاسم' : 'Copy name'}</span>
          </button>
          {onDownload && (
            <button
              type="button"
              onClick={() => onDownload(current, activeUrl)}
              className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors"
              aria-label={isRtl ? 'تحميل الصورة' : 'Download image'}
              title={isRtl ? 'تحميل' : 'Download'}
            >
              <Download className="w-4 h-4" strokeWidth={1.75} />
              <span className="hidden sm:inline">{isRtl ? 'تحميل' : 'Download'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer transition-colors"
            aria-label={isRtl ? 'إغلاق المعاينة' : 'Close preview'}
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Main Image Stage */}
      <div className="flex-1 min-h-0 relative flex items-center justify-center px-3 sm:px-14 pb-2">
        {hasMultiple && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            className="min-h-11 min-w-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer transition-colors absolute start-2 sm:start-4 top-1/2 -translate-y-1/2 z-10"
            aria-label={isRtl ? 'الصورة السابقة' : 'Previous image'}
          >
            {isRtl ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
        )}

        {activeUrl ? (
          <img
            key={current.storagePath}
            src={activeUrl}
            alt={current.name}
            draggable={false}
            onError={() => {
              setFailedPaths((prev) => ({ ...prev, [current.storagePath]: true }));
              setUrlCache((prev) => {
                const next = { ...prev };
                delete next[current.storagePath];
                return next;
              });
              delete urlCacheRef.current[current.storagePath];
            }}
            className="max-w-full max-h-[82dvh] rounded-lg object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        ) : isFailed ? (
          <div
            className="flex flex-col items-center gap-3 text-white/85"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-sm font-medium">
              {isRtl ? 'تعذر تحميل الصورة' : 'Could not load image'}
            </span>
            <button
              type="button"
              onClick={() => fetchUrlForPath(current.storagePath, true)}
              className="min-h-11 px-4 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{isRtl ? 'إعادة المحاولة' : 'Retry'}</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-center text-white/70">
            <Loader2 className="w-7 h-7 animate-spin" />
          </div>
        )}

        {hasMultiple && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            className="min-h-11 min-w-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer transition-colors absolute end-2 sm:end-4 top-1/2 -translate-y-1/2 z-10"
            aria-label={isRtl ? 'الصورة التالية' : 'Next image'}
          >
            {isRtl ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
          </button>
        )}
      </div>

      {/* Bottom dot strip with comfortable touch target wrappers */}
      {hasMultiple && (
        <div
          className="pb-3 flex items-center justify-center gap-0.5 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {items.map((it, idx) => (
            <button
              key={it.id}
              type="button"
              onClick={() => onIndexChange(idx)}
              aria-label={isRtl ? `صورة ${idx + 1}` : `Image ${idx + 1}`}
              className="min-w-8 min-h-8 flex items-center justify-center cursor-pointer"
            >
              <span
                className={`h-1.5 rounded-full transition-all block ${
                  idx === safeIndex ? 'w-5 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/65'
                }`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
