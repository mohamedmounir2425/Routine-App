import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  Film,
  Gamepad2,
  Play,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Tv,
  Video,
} from 'lucide-react';
import { triggerHaptic } from '../../../utils/haptics';
import { playMarsaCue } from '../marsaAudio';
import {
  MARSA_VAULT_CONTEXT_LABELS,
  MARSA_VAULT_DURATION_LABELS,
  MARSA_VAULT_KIND_LABELS,
  MARSA_VAULT_MOOD_LABELS,
  type MarsaVaultContext,
  type MarsaVaultDuration,
  type MarsaVaultItem,
  type MarsaVaultKind,
  type MarsaVaultMood,
} from '../marsaModel';
import { ProceduralPoster } from './ProceduralPoster';

export function VaultKindIcon({
  kind,
  className = 'w-4 h-4',
}: {
  kind: MarsaVaultKind;
  className?: string;
}) {
  switch (kind) {
    case 'movie':
      return <Film className={className} strokeWidth={1.65} />;
    case 'series':
      return <Tv className={className} strokeWidth={1.65} />;
    case 'anime':
      return <Sparkles className={className} strokeWidth={1.65} />;
    case 'game':
      return <Gamepad2 className={className} strokeWidth={1.65} />;
    case 'video':
      return <Video className={className} strokeWidth={1.65} />;
  }
}

export interface CinemaTicketCardProps {
  item: MarsaVaultItem;
  soundEnabled: boolean;
  onStartRest: (item: MarsaVaultItem) => void;
  onDelete?: (id: string) => void;
  onPromoteInbox?: (
    id: string,
    patch: {
      kind: MarsaVaultKind;
      context: MarsaVaultContext;
      mood: MarsaVaultMood;
      duration: MarsaVaultDuration;
      link?: string | null;
      note?: string | null;
    }
  ) => Promise<void> | void;
  compact?: boolean;
  layout?: 'ticket' | 'poster';
}

const KIND_KEYS = Object.keys(MARSA_VAULT_KIND_LABELS) as MarsaVaultKind[];
const CONTEXT_KEYS = Object.keys(MARSA_VAULT_CONTEXT_LABELS) as MarsaVaultContext[];
const MOOD_KEYS = Object.keys(MARSA_VAULT_MOOD_LABELS) as MarsaVaultMood[];
const DURATION_KEYS = Object.keys(MARSA_VAULT_DURATION_LABELS) as MarsaVaultDuration[];

function isReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function CinemaTicketCard({
  item,
  soundEnabled,
  onStartRest,
  onDelete,
  onPromoteInbox,
  compact = false,
  layout = 'ticket',
}: CinemaTicketCardProps) {
  const [tearing, setTearing] = useState(false);
  const [classifying, setClassifying] = useState(false);
  const [kind, setKind] = useState<MarsaVaultKind>(item.kind);
  const [context, setContext] = useState<MarsaVaultContext>(item.context);
  const [mood, setMood] = useState<MarsaVaultMood>(item.mood);
  const [duration, setDuration] = useState<MarsaVaultDuration>(item.duration);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleTearAndStart = () => {
    if (tearing) return;
    playMarsaCue('ticketTear', soundEnabled);
    triggerHaptic([12, 35, 16]);

    if (isReducedMotion()) {
      onStartRest(item);
      return;
    }

    setTearing(true);
    timerRef.current = window.setTimeout(() => {
      setTearing(false);
      onStartRest(item);
    }, 520);
  };

  const handleSaveClassification = async () => {
    if (!onPromoteInbox) return;
    await onPromoteInbox(item.id, { kind, context, mood, duration });
    setClassifying(false);
  };

  if (layout === 'poster') {
    return (
      <article
        className="group relative rounded-[24px] overflow-hidden flex flex-col transition-transform duration-300 hover:-translate-y-0.5 shadow-[0_14px_30px_-20px_rgba(0,0,0,0.5)]"
        style={{
          backgroundColor: 'var(--marsa-ticket-surface)',
          border: '1px solid var(--marsa-border-strong)',
        }}
      >
        <ProceduralPoster item={item} variant="portrait" />

        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(item.id)}
            aria-label={`حذف ${item.title}`}
            className="absolute top-2.5 end-2.5 z-20 w-8 h-8 rounded-full flex items-center justify-center cursor-pointer opacity-70 hover:opacity-100 transition-opacity"
            style={{
              backgroundColor: 'rgba(12, 14, 22, 0.55)',
              color: '#f5efe6',
              backdropFilter: 'blur(6px)',
            }}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Perforated tear-off stub seam */}
        <div
          aria-hidden="true"
          className="relative h-px border-t border-dashed"
          style={{ borderColor: 'var(--marsa-border-strong)' }}
        >
          <span
            className="block absolute -top-2 -start-2 w-4 h-4 rounded-full"
            style={{
              backgroundColor: 'var(--marsa-canvas)',
              border: '1px solid var(--marsa-border-strong)',
            }}
          />
          <span
            className="block absolute -top-2 -end-2 w-4 h-4 rounded-full"
            style={{
              backgroundColor: 'var(--marsa-canvas)',
              border: '1px solid var(--marsa-border-strong)',
            }}
          />
        </div>

        {/* Poster Stub Footer */}
        <div
          className={`${tearing ? 'marsa-ticket-stub-tearing' : ''} p-3 flex flex-col gap-2.5 flex-1 justify-between`}
          style={{ backgroundColor: 'var(--marsa-ticket-surface)' }}
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-1 flex-wrap text-[10px]" style={{ color: 'var(--marsa-ink-muted)' }}>
              <span>{MARSA_VAULT_CONTEXT_LABELS[item.context]}</span>
              <span>·</span>
              <span>{MARSA_VAULT_MOOD_LABELS[item.mood]}</span>
            </div>
            {item.note && (
              <p className="text-[11px] leading-relaxed line-clamp-2" style={{ color: 'var(--marsa-ink-secondary)' }}>
                {item.note}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 pt-0.5">
            <button
              type="button"
              disabled={tearing}
              onClick={handleTearAndStart}
              className="min-h-10 flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold cursor-pointer transition-all active:scale-[0.97] disabled:opacity-75"
              style={{
                backgroundColor: 'var(--marsa-accent)',
                color: '#fffdf9',
              }}
            >
              <Play className="w-3 h-3 fill-current shrink-0" />
              <span>{tearing ? 'اتقطمت…' : 'ابدأ'}</span>
            </button>

            {item.link && (
              <a
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`افتح رابط ${item.title}`}
                className="min-w-10 min-h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  border: '1px solid var(--marsa-border)',
                  color: 'var(--marsa-ink-secondary)',
                }}
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      className="relative rounded-[24px] overflow-hidden transition-transform duration-300"
      style={{
        backgroundColor: 'var(--marsa-ticket-surface)',
        border: '1px solid var(--marsa-border-strong)',
        backdropFilter: 'blur(12px)',
      }}
    >
      {/* Ticket Layout: Main body + perforated stub */}
      <div className="flex flex-col sm:flex-row items-stretch">
        {/* Main Ticket Body */}
        <div className={`flex-1 min-w-0 ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'} space-y-3`}>
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium shrink-0"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  border: '1px solid var(--marsa-border)',
                  color: 'var(--marsa-ink-secondary)',
                }}
              >
                <VaultKindIcon kind={item.kind} className="w-3.5 h-3.5" />
                <span>{MARSA_VAULT_KIND_LABELS[item.kind]}</span>
              </span>
              <span
                className="text-[11px] px-2.5 py-1 rounded-full"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  color: 'var(--marsa-ink-muted)',
                }}
              >
                {MARSA_VAULT_CONTEXT_LABELS[item.context]}
              </span>
              <span
                className="text-[11px] px-2.5 py-1 rounded-full"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  color: 'var(--marsa-ink-muted)',
                }}
              >
                {MARSA_VAULT_MOOD_LABELS[item.mood]}
              </span>
              <span
                className="text-[11px] px-2.5 py-1 rounded-full"
                style={{
                  backgroundColor: 'var(--marsa-surface-soft)',
                  color: 'var(--marsa-ink-muted)',
                }}
              >
                {MARSA_VAULT_DURATION_LABELS[item.duration]}
              </span>
            </div>

            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(item.id)}
                aria-label={`حذف ${item.title}`}
                className="min-w-9 min-h-9 rounded-full flex items-center justify-center cursor-pointer shrink-0 transition-opacity opacity-65 hover:opacity-100"
                style={{ color: 'var(--marsa-ink-muted)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <h3
            className={`${compact ? 'text-base' : 'text-lg'} font-bold leading-snug break-words`}
            style={{ color: 'var(--marsa-ink)' }}
          >
            {item.title}
          </h3>

          {item.note && (
            <p
              className="text-xs leading-relaxed"
              style={{ color: 'var(--marsa-ink-secondary)' }}
            >
              {item.note}
            </p>
          )}

          {item.link && (
            <a
              href={item.link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium underline underline-offset-4 opacity-85 hover:opacity-100 transition-opacity"
              style={{ color: 'var(--marsa-mood-accent, var(--marsa-accent))' }}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>افتح الرابط</span>
            </a>
          )}
        </div>

        {/* Perforated Tear Seam */}
        <div
          aria-hidden="true"
          className="relative sm:w-px h-px sm:h-auto shrink-0 border-t sm:border-t-0 sm:border-s border-dashed"
          style={{ borderColor: 'var(--marsa-border-strong)' }}
        >
          {/* Top / Start circular notch */}
          <span
            className="hidden sm:block absolute -top-2.5 -start-2.5 w-5 h-5 rounded-full"
            style={{
              backgroundColor: 'var(--marsa-canvas)',
              border: '1px solid var(--marsa-border-strong)',
            }}
          />
          {/* Bottom / End circular notch */}
          <span
            className="hidden sm:block absolute -bottom-2.5 -start-2.5 w-5 h-5 rounded-full"
            style={{
              backgroundColor: 'var(--marsa-canvas)',
              border: '1px solid var(--marsa-border-strong)',
            }}
          />
        </div>

        {/* Tear-Off Ticket Stub */}
        <div
          className={`${tearing ? 'marsa-ticket-stub-tearing' : ''} sm:w-44 shrink-0 p-4 flex flex-row sm:flex-col items-center justify-center gap-2`}
          style={{ backgroundColor: 'var(--marsa-surface-soft)' }}
        >
          {item.status === 'inbox' && onPromoteInbox ? (
            <button
              type="button"
              onClick={() => setClassifying((prev) => !prev)}
              className="min-h-11 w-full inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-semibold cursor-pointer transition-all active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--marsa-accent-soft)',
                border: '1px solid var(--marsa-border-strong)',
                color: 'var(--marsa-ink)',
              }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{classifying ? 'إخفاء التصنيف' : 'صنّفه لخزنة الفصلان'}</span>
            </button>
          ) : null}

          <button
            type="button"
            disabled={tearing}
            onClick={handleTearAndStart}
            className="min-h-11 w-full inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-semibold cursor-pointer transition-all active:scale-[0.98] disabled:opacity-75"
            style={{
              backgroundColor:
                item.status === 'inbox'
                  ? 'var(--marsa-surface)'
                  : 'var(--marsa-accent)',
              color: item.status === 'inbox' ? 'var(--marsa-ink)' : '#fffdf9',
              border:
                item.status === 'inbox'
                  ? '1px solid var(--marsa-border-strong)'
                  : '1px solid transparent',
            }}
          >
            <Play className="w-3.5 h-3.5 fill-current shrink-0" />
            <span className="leading-tight">
              {tearing ? 'اتقطمت التذكرة…' : 'ابدأ + فعّل رخصة راحة'}
            </span>
          </button>

          <span
            className="hidden sm:block text-[10px] tracking-wider uppercase opacity-55"
            style={{ color: 'var(--marsa-ink-muted)' }}
          >
            تذكرة مِرسى
          </span>
        </div>
      </div>

      {/* Inline Classification Drawer for Inbox Items */}
      {item.status === 'inbox' && classifying && onPromoteInbox && (
        <div
          className="p-4 sm:p-5 border-t border-dashed space-y-3.5"
          style={{
            borderColor: 'var(--marsa-border-strong)',
            backgroundColor: 'var(--marsa-surface-soft)',
          }}
        >
          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium" style={{ color: 'var(--marsa-ink-muted)' }}>
              النوع
            </span>
            <div className="flex flex-wrap gap-1.5">
              {KIND_KEYS.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  className="min-h-9 rounded-full px-3 text-xs cursor-pointer transition-colors"
                  style={{
                    backgroundColor: kind === k ? 'var(--marsa-accent)' : 'var(--marsa-surface)',
                    color: kind === k ? '#fffdf9' : 'var(--marsa-ink-secondary)',
                    border: '1px solid var(--marsa-border)',
                  }}
                >
                  {MARSA_VAULT_KIND_LABELS[k]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium" style={{ color: 'var(--marsa-ink-muted)' }}>
              مع مين؟
            </span>
            <div className="flex flex-wrap gap-1.5">
              {CONTEXT_KEYS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setContext(c)}
                  className="min-h-9 rounded-full px-3 text-xs cursor-pointer transition-colors"
                  style={{
                    backgroundColor: context === c ? 'var(--marsa-accent)' : 'var(--marsa-surface)',
                    color: context === c ? '#fffdf9' : 'var(--marsa-ink-secondary)',
                    border: '1px solid var(--marsa-border)',
                  }}
                >
                  {MARSA_VAULT_CONTEXT_LABELS[c]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium" style={{ color: 'var(--marsa-ink-muted)' }}>
              المود
            </span>
            <div className="flex flex-wrap gap-1.5">
              {MOOD_KEYS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMood(m)}
                  className="min-h-9 rounded-full px-3 text-xs cursor-pointer transition-colors"
                  style={{
                    backgroundColor: mood === m ? 'var(--marsa-accent)' : 'var(--marsa-surface)',
                    color: mood === m ? '#fffdf9' : 'var(--marsa-ink-secondary)',
                    border: '1px solid var(--marsa-border)',
                  }}
                >
                  {MARSA_VAULT_MOOD_LABELS[m]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium" style={{ color: 'var(--marsa-ink-muted)' }}>
              الوقت
            </span>
            <div className="flex flex-wrap gap-1.5">
              {DURATION_KEYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDuration(d)}
                  className="min-h-9 rounded-full px-3 text-xs cursor-pointer transition-colors"
                  style={{
                    backgroundColor: duration === d ? 'var(--marsa-accent)' : 'var(--marsa-surface)',
                    color: duration === d ? '#fffdf9' : 'var(--marsa-ink-secondary)',
                    border: '1px solid var(--marsa-border)',
                  }}
                >
                  {MARSA_VAULT_DURATION_LABELS[d]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setClassifying(false)}
              className="min-h-10 rounded-full px-4 text-xs cursor-pointer"
              style={{ color: 'var(--marsa-ink-muted)' }}
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={() => void handleSaveClassification()}
              className="min-h-10 inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--marsa-accent)',
                color: '#fffdf9',
              }}
            >
              <Check className="w-3.5 h-3.5" />
              <span>انقله لـ «جاهز للفصلان»</span>
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
