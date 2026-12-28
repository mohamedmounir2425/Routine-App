import { useEffect, useState, type PointerEvent } from 'react';
import { ExternalLink, Play, RefreshCw, X } from 'lucide-react';
import { triggerHaptic } from '../../../utils/haptics';
import { playMarsaCue } from '../marsaAudio';
import {
  MARSA_VAULT_CONTEXT_LABELS,
  MARSA_VAULT_DURATION_LABELS,
  MARSA_VAULT_KIND_LABELS,
  MARSA_VAULT_MOOD_LABELS,
  initDuel,
  pickDuelWinner,
  type DuelState,
  type MarsaMood,
  type MarsaVaultItem,
} from '../marsaModel';
import { MarsaModalPortal } from './MarsaModalPortal';
import { ProceduralPoster } from './ProceduralPoster';

export interface TwoCardDuelModalProps {
  open: boolean;
  mood?: MarsaMood;
  items: readonly MarsaVaultItem[];
  soundEnabled: boolean;
  onClose: () => void;
  onStartWinner: (item: MarsaVaultItem) => void;
  onResetFilters?: () => void;
}

function DuelTiltCard({
  item,
  onPick,
}: {
  item: MarsaVaultItem;
  onPick: () => void;
}) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -y * 7, ry: x * 7 });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0 });

  return (
    <button
      type="button"
      onClick={onPick}
      onPointerMove={handleMove}
      onPointerLeave={resetTilt}
      onPointerUp={resetTilt}
      className="group w-full rounded-[26px] overflow-hidden text-start flex flex-col cursor-pointer transition-[transform,border-color] duration-200 active:scale-[0.98]"
      style={{
        backgroundColor: 'var(--marsa-ticket-surface)',
        border: '1px solid var(--marsa-border-strong)',
        transform: `perspective(900px) rotateX(${tilt.rx.toFixed(1)}deg) rotateY(${tilt.ry.toFixed(1)}deg)`,
        boxShadow: '0 20px 38px -22px rgba(0,0,0,0.52)',
      }}
    >
      <ProceduralPoster item={item} variant="portrait" className="w-full" />

      <div className="p-4 flex flex-col gap-2.5 flex-1 justify-between">
        {item.note && (
          <p
            className="text-xs leading-relaxed line-clamp-2"
            style={{ color: 'var(--marsa-ink-secondary)' }}
          >
            {item.note}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-dashed" style={{ borderColor: 'var(--marsa-border-strong)' }}>
          <span className="text-[11px]" style={{ color: 'var(--marsa-ink-muted)' }}>
            {MARSA_VAULT_CONTEXT_LABELS[item.context]} · {MARSA_VAULT_MOOD_LABELS[item.mood]}
          </span>
          <span
            className="text-xs font-semibold shrink-0"
            style={{ color: 'var(--marsa-mood-accent, var(--marsa-accent))' }}
          >
            أميل لده
          </span>
        </div>
      </div>
    </button>
  );
}

/**
 * مباراة الاختيار (Two-Card Duel):
 * Breaks decision paralysis in at most 2 quick rounds ("ده ولا ده؟")
 * and reveals the winner under a warm projector spotlight.
 */
export function TwoCardDuelModal({
  open,
  mood = 'just_unplug',
  items,
  soundEnabled,
  onClose,
  onStartWinner,
  onResetFilters,
}: TwoCardDuelModalProps) {
  const [seed, setSeed] = useState(1);
  const [duel, setDuel] = useState<DuelState>(() => initDuel(items, 1));

  useEffect(() => {
    if (!open) return;
    const nextSeed = Date.now();
    setSeed(nextSeed);
    setDuel(initDuel(items, nextSeed));
  }, [open, items]);

  if (!open) return null;

  const handlePick = (winnerId: string) => {
    playMarsaCue('duelPick', soundEnabled);
    triggerHaptic(12);
    setDuel((prev) => pickDuelWinner(prev, winnerId));
  };

  const handleRestart = () => {
    const nextSeed = seed + 97;
    setSeed(nextSeed);
    setDuel(initDuel(items, nextSeed));
  };

  const headerPillLabel =
    duel.phase === 'duel'
      ? `جولة ${duel.round} من ${duel.maxRounds}`
      : duel.phase === 'winner'
        ? 'اختيار السهرة'
        : 'مباراة الاختيار';

  return (
    <MarsaModalPortal
      open={open}
      mood={mood}
      ariaLabel="مباراة الاختيار"
      onClose={onClose}
      backdropStyle={{
        backgroundColor: 'rgba(13, 17, 26, 0.78)',
        backdropFilter: 'blur(18px)',
      }}
    >
      <div
        className="relative w-full max-w-2xl rounded-[32px] p-5 sm:p-7 shadow-2xl my-auto max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto overflow-x-hidden"
        style={{
          backgroundColor: 'var(--marsa-surface-elevated)',
          border: '1px solid var(--marsa-border-strong)',
          color: 'var(--marsa-ink)',
        }}
      >
        {/* Top Header Row */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="w-10 shrink-0" aria-hidden="true" />
          <span
            className="inline-flex items-center rounded-full px-3 py-1 text-[11px] font-medium"
            style={{
              backgroundColor: 'var(--marsa-surface-soft)',
              color: 'var(--marsa-ink-muted)',
            }}
          >
            {headerPillLabel}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق مباراة الاختيار"
            className="min-w-10 min-h-10 shrink-0 rounded-full flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: 'var(--marsa-surface-soft)',
              color: 'var(--marsa-ink-secondary)',
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Empty State (0 items) */}
        {duel.phase === 'empty' && (
          <div className="py-10 text-center space-y-4">
            <h2 className="text-xl font-bold">مفيش اختيارات مطابقة للفلتر دلوقتي</h2>
            <p className="text-sm max-w-sm mx-auto leading-relaxed" style={{ color: 'var(--marsa-ink-muted)' }}>
              وسّع الفلتر شوية أو ضيف أي فيلم أو لعبة على السريع في الخزنة.
            </p>
            <div className="flex items-center justify-center gap-2.5 flex-wrap pt-2">
              {onResetFilters && (
                <button
                  type="button"
                  onClick={() => {
                    onResetFilters();
                    onClose();
                  }}
                  className="min-h-11 rounded-full px-5 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--marsa-accent)',
                    color: '#fffdf9',
                  }}
                >
                  توسيع الفلتر
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 rounded-full px-5 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  border: '1px solid var(--marsa-border)',
                  color: 'var(--marsa-ink)',
                }}
              >
                رجوع للخزنة
              </button>
            </div>
          </div>
        )}

        {/* Duel Round (2 cards side by side) */}
        {duel.phase === 'duel' && duel.pair && (
          <div className="space-y-5">
            <div className="text-center space-y-1.5">
              <h2 className="text-2xl font-bold">ده ولا ده؟</h2>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--marsa-ink-muted)' }}>
                اضغط على اللي إحساسك مايل له دلوقتي من غير تفكير كتير.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              <DuelTiltCard item={duel.pair[0]} onPick={() => handlePick(duel.pair![0].id)} />
              <DuelTiltCard item={duel.pair[1]} onPick={() => handlePick(duel.pair![1].id)} />
            </div>
          </div>
        )}

        {/* Winner Spotlight */}
        {duel.phase === 'winner' && duel.winner && (
          <div className="relative py-4 text-center space-y-5 marsa-spotlight-in">
            {/* Warm projector spotlight cone */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-[360px] h-[280px] rounded-full blur-[55px]"
              style={{
                background: 'radial-gradient(circle, var(--marsa-spotlight) 0%, transparent 72%)',
              }}
            />

            <div className="relative space-y-4">
              <ProceduralPoster
                item={duel.winner}
                variant="banner"
                className="min-h-[200px] sm:min-h-[230px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center rounded-full px-3 py-1 text-xs font-medium"
                    style={{
                      backgroundColor: 'rgba(12, 14, 22, 0.56)',
                      border: '1px solid rgba(255, 240, 210, 0.3)',
                      color: '#fbf5e8',
                    }}
                  >
                    {items.length === 1 ? 'الاختيار الوحيد الجاهز ليك' : 'اختيار السهرة الليلة'}
                  </span>
                  <span
                    className="text-[11px] px-2.5 py-0.5 rounded-full"
                    style={{
                      backgroundColor: 'rgba(12, 14, 22, 0.45)',
                      color: 'rgba(251, 245, 232, 0.85)',
                    }}
                  >
                    {MARSA_VAULT_KIND_LABELS[duel.winner.kind]} · {MARSA_VAULT_DURATION_LABELS[duel.winner.duration]}
                  </span>
                </div>

                <div className="space-y-1.5 text-start">
                  <h2 className="text-2xl sm:text-3xl font-bold leading-snug" style={{ color: '#fbf7ef' }}>
                    {duel.winner.title}
                  </h2>
                  <p className="text-xs" style={{ color: 'rgba(251, 247, 239, 0.82)' }}>
                    {MARSA_VAULT_CONTEXT_LABELS[duel.winner.context]} · {MARSA_VAULT_MOOD_LABELS[duel.winner.mood]}
                  </p>
                  {duel.winner.note && (
                    <p
                      className="text-xs sm:text-sm max-w-lg leading-relaxed pt-0.5"
                      style={{ color: 'rgba(251, 247, 239, 0.88)' }}
                    >
                      {duel.winner.note}
                    </p>
                  )}
                </div>
              </ProceduralPoster>
            </div>

            <div className="relative flex flex-col gap-2.5 max-w-sm mx-auto pt-2">
              <button
                type="button"
                onClick={() => onStartWinner(duel.winner!)}
                className="min-h-12 w-full inline-flex items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold cursor-pointer transition-all active:scale-[0.98]"
                style={{
                  backgroundColor: 'var(--marsa-accent)',
                  color: '#fffdf9',
                }}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>ابدأ + فعّل رخصة راحة</span>
              </button>

              {duel.winner.link && (
                <a
                  href={duel.winner.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-11 w-full inline-flex items-center justify-center gap-2 rounded-2xl px-4 text-xs font-medium transition-colors"
                  style={{
                    backgroundColor: 'var(--marsa-surface-soft)',
                    border: '1px solid var(--marsa-border-strong)',
                    color: 'var(--marsa-ink)',
                  }}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>افتح الرابط</span>
                </a>
              )}

              {items.length >= 2 && (
                <button
                  type="button"
                  onClick={handleRestart}
                  className="min-h-10 inline-flex items-center justify-center gap-1.5 rounded-full px-4 text-xs cursor-pointer"
                  style={{ color: 'var(--marsa-ink-muted)' }}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>اختيار تاني</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </MarsaModalPortal>
  );
}
