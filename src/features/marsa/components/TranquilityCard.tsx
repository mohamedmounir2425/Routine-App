import { useMemo, useState } from 'react';
import { Bookmark, Maximize2, RefreshCw } from 'lucide-react';
import { playMarsaCue } from '../marsaAudio';
import {
  MARSA_QUOTE_SOURCE_LABELS,
  drawNextQuote,
  getQuotesPool,
  type MarsaCustomQuote,
  type MarsaQuoteItem,
} from '../marsaModel';
import { MarsaPoeticText } from './MarsaPoeticText';
import { RippleBeads } from './RippleBeads';

export interface TranquilityCardProps {
  soundEnabled?: boolean;
  compact?: boolean;
  onExpand?: () => void;
  recentQuoteIds?: readonly string[];
  favoriteQuoteIds?: readonly string[];
  customQuotes?: readonly MarsaCustomQuote[];
  onRecordQuoteDrawn?: (id: string, resetPoolIds?: readonly string[]) => Promise<void> | void;
  onToggleFavoriteQuote?: (id: string) => Promise<void> | void;
}

function quoteMetaLabel(q: MarsaQuoteItem): string {
  if (q.isCustom) return q.attribution ? `من إضافتك · ${q.attribution}` : 'من إضافتك';
  const kind = MARSA_QUOTE_SOURCE_LABELS[q.sourceKind];
  return q.attribution ? `${kind} · ${q.attribution}` : kind;
}

/**
 * كارت السكينة:
 * Uses the unified 104-item non-repeating Shuffle Deck (mood: 'pressure') + Ripple Beads.
 */
export function TranquilityCard({
  soundEnabled = false,
  compact = false,
  onExpand,
  recentQuoteIds = [],
  favoriteQuoteIds = [],
  customQuotes = [],
  onRecordQuoteDrawn,
  onToggleFavoriteQuote,
}: TranquilityCardProps) {
  const pressurePool = useMemo(
    () => getQuotesPool('pressure', customQuotes),
    [customQuotes]
  );

  const [currentId, setCurrentId] = useState<string | null>(
    () => pressurePool[0]?.id ?? null
  );
  const [animKey, setAnimKey] = useState(0);

  const quote = useMemo(() => {
    if (currentId) {
      const found = pressurePool.find((q) => q.id === currentId);
      if (found) return found;
    }
    return pressurePool[0] ?? null;
  }, [currentId, pressurePool]);

  const isFav = Boolean(quote && favoriteQuoteIds.includes(quote.id));

  const handleNext = () => {
    const result = drawNextQuote(pressurePool, recentQuoteIds, {
      lastShownId: quote?.id ?? null,
      seed: Date.now(),
    });
    if (!result.quote) return;
    setCurrentId(result.quote.id);
    setAnimKey((k) => k + 1);
    playMarsaCue('quoteDraw', soundEnabled);
    void onRecordQuoteDrawn?.(
      result.quote.id,
      result.deckReset ? pressurePool.map((q) => q.id) : undefined
    );
  };

  return (
    <section
      aria-label="كارت السكينة"
      className={`rounded-[28px] transition-colors duration-[1200ms] shadow-[0_18px_46px_-24px_rgba(0,0,0,0.4)] ${
        compact ? 'p-5 sm:p-6' : 'p-6 sm:p-9'
      }`}
      style={{
        background:
          'linear-gradient(160deg, var(--marsa-door-pressure) 0%, var(--marsa-surface) 58%)',
        border: '1px solid var(--marsa-border-strong)',
        backdropFilter: 'blur(16px)',
      }}
    >
      {/* Top quiet meta + calm switch/bookmark/expand buttons */}
      <div className="flex items-center justify-between gap-2 mb-5 flex-wrap">
        <span
          className="inline-flex items-center rounded-full px-3 py-1 text-[11px] font-medium"
          style={{
            backgroundColor: 'var(--marsa-surface-soft)',
            color: 'var(--marsa-ink-secondary)',
            border: '1px solid var(--marsa-border)',
          }}
        >
          {quote ? quoteMetaLabel(quote) : 'آية للسكينة'}
        </span>

        <div className="flex items-center gap-1.5">
          {quote && onToggleFavoriteQuote && (
            <button
              type="button"
              onClick={() => {
                playMarsaCue('bookmarkToggle', soundEnabled);
                void onToggleFavoriteQuote(quote.id);
              }}
              aria-label={isFav ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
              className="min-w-9 min-h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors"
              style={{
                backgroundColor: isFav
                  ? 'var(--marsa-accent-soft)'
                  : 'var(--marsa-surface-soft)',
                color: isFav
                  ? 'var(--marsa-mood-accent, var(--marsa-accent))'
                  : 'var(--marsa-ink-muted)',
                border: '1px solid var(--marsa-border)',
              }}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
            </button>
          )}

          <button
            type="button"
            onClick={handleNext}
            className="min-h-9 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-all active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--marsa-surface-soft)',
              color: 'var(--marsa-ink)',
              border: '1px solid var(--marsa-border)',
            }}
          >
            <RefreshCw className="w-3.5 h-3.5 opacity-80" />
            <span>{compact ? 'غيره' : 'معنى تاني هادي'}</span>
          </button>

          {onExpand && (
            <button
              type="button"
              onClick={onExpand}
              aria-label="توسيع كارت السكينة"
              className="min-w-9 min-h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--marsa-surface-soft)',
                color: 'var(--marsa-ink-secondary)',
                border: '1px solid var(--marsa-border)',
              }}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Poetic Text (Moment #1) */}
      {quote && (
        <div
          key={`${quote.id}-${animKey}`}
          className={`marsa-quote-enter text-center max-w-xl mx-auto ${
            compact ? 'min-h-[82px]' : 'min-h-[116px]'
          } flex flex-col items-center justify-center`}
        >
          <MarsaPoeticText
            as="blockquote"
            className={
              compact
                ? 'text-[18px] sm:text-[20px] font-normal'
                : 'text-[22px] sm:text-[26px] font-normal'
            }
          >
            <span style={{ color: 'var(--marsa-ink)' }}>{quote.text}</span>
          </MarsaPoeticText>

          {quote.shortTag && (
            <span
              className="text-xs mt-2.5"
              style={{ color: 'var(--marsa-ink-muted)' }}
            >
              {quote.shortTag}
            </span>
          )}
        </div>
      )}

      {/* Subtle Divider */}
      <div
        aria-hidden="true"
        className="w-20 h-px mx-auto my-5"
        style={{ backgroundColor: 'var(--marsa-border-strong)' }}
      />

      {/* Ripple Beads */}
      <RippleBeads soundEnabled={soundEnabled} compact={compact} />
    </section>
  );
}
