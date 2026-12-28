import { useState } from 'react';
import { RotateCcw, Stamp, X } from 'lucide-react';
import { triggerHaptic } from '../../../utils/haptics';
import { playMarsaCue } from '../marsaAudio';
import {
  MARSA_MEMORY_STAMP_LABELS,
  MARSA_VAULT_KIND_LABELS,
  getDeterministicTiltDeg,
  type MarsaMemoryStamp,
  type MarsaVaultItem,
} from '../marsaModel';
import { VaultKindIcon } from './CinemaTicketCard';

const STAMP_KEYS = Object.keys(MARSA_MEMORY_STAMP_LABELS) as MarsaMemoryStamp[];

export interface MemoryTicketShelfProps {
  items: readonly MarsaVaultItem[];
  soundEnabled: boolean;
  onChangeStamp: (id: string, stamp: MarsaMemoryStamp) => Promise<void> | void;
  onReturnToReady: (id: string) => Promise<void> | void;
}

/**
 * رف الذكريات (Memory Ticket Shelf):
 * Horizontal strip of torn ticket stubs, each with a deterministic subtle tilt (±1°–2°)
 * and an ink seal stamp that can be updated or returned to «جاهز للفصلان».
 */
export function MemoryTicketShelf({
  items,
  soundEnabled,
  onChangeStamp,
  onReturnToReady,
}: MemoryTicketShelfProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((i) => i.id === selectedId) ?? null;

  if (items.length === 0) {
    return (
      <div
        className="rounded-[24px] p-8 text-center space-y-2"
        style={{
          backgroundColor: 'var(--marsa-surface)',
          border: '1px dashed var(--marsa-border-strong)',
        }}
      >
        <p className="text-sm font-medium" style={{ color: 'var(--marsa-ink)' }}>
          الرف فاضي لسه
        </p>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--marsa-ink-muted)' }}>
          أول ما تخلص سهرة وتختم إحساسك عليها، التذكرة المقطوعة بتستقر هنا كذكرى حلوة.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Horizontal Ticket Shelf */}
      <div
        className="flex gap-4 overflow-x-auto pb-4 pt-3 px-2 no-scrollbar snap-x"
        role="list"
        aria-label="رف التذاكر المقطوعة"
      >
        {items.map((item) => {
          const tilt = getDeterministicTiltDeg(item.id);
          const stampLabel = item.memoryStamp
            ? MARSA_MEMORY_STAMP_LABELS[item.memoryStamp]
            : 'بدون ختم';
          const isSelected = selectedId === item.id;

          return (
            <button
              key={item.id}
              type="button"
              role="listitem"
              onClick={() => setSelectedId((prev) => (prev === item.id ? null : item.id))}
              style={{
                transform: `rotate(${tilt}deg)`,
                backgroundColor: 'var(--marsa-ticket-surface)',
                border: `1px solid ${isSelected ? 'var(--marsa-stamp-ink)' : 'var(--marsa-border-strong)'}`,
              }}
              className="snap-start shrink-0 w-52 rounded-[18px] p-4 text-start flex flex-col justify-between gap-4 cursor-pointer transition-all duration-300 hover:-translate-y-1 shadow-[0_10px_24px_-16px_rgba(0,0,0,0.45)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1 text-[11px]"
                  style={{ color: 'var(--marsa-ink-muted)' }}
                >
                  <VaultKindIcon kind={item.kind} className="w-3.5 h-3.5" />
                  <span>{MARSA_VAULT_KIND_LABELS[item.kind]}</span>
                </span>
                <span
                  className="w-2.5 h-2.5 rounded-full opacity-35"
                  style={{ backgroundColor: 'var(--marsa-canvas)' }}
                />
              </div>

              <div
                className="text-sm font-bold leading-snug line-clamp-2 min-h-[2.6rem]"
                style={{ color: 'var(--marsa-ink)' }}
              >
                {item.title}
              </div>

              {/* Perforated Bottom + Ink Seal Stamp */}
              <div
                className="pt-3 border-t border-dashed flex items-center justify-between gap-2"
                style={{ borderColor: 'var(--marsa-border-strong)' }}
              >
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-tight"
                  style={{
                    border: '1.5px solid var(--marsa-stamp-ink)',
                    color: 'var(--marsa-stamp-ink)',
                    transform: `rotate(${tilt > 0 ? -3 : 3}deg)`,
                  }}
                >
                  <Stamp className="w-3 h-3" />
                  <span>{stampLabel}</span>
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Ticket Stamp Editor */}
      {selected && (
        <div
          className="rounded-[22px] p-4 sm:p-5 space-y-3"
          style={{
            backgroundColor: 'var(--marsa-surface)',
            border: '1px solid var(--marsa-border-strong)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-bold truncate" style={{ color: 'var(--marsa-ink)' }}>
                {selected.title}
              </div>
              {selected.note && (
                <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--marsa-ink-secondary)' }}>
                  {selected.note}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              aria-label="إغلاق تفاصيل التذكرة"
              className="min-w-9 min-h-9 rounded-full flex items-center justify-center cursor-pointer"
              style={{ color: 'var(--marsa-ink-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              {STAMP_KEYS.map((stampKey) => {
                const active = selected.memoryStamp === stampKey;
                return (
                  <button
                    key={stampKey}
                    type="button"
                    onClick={() => {
                      playMarsaCue('stampPress', soundEnabled);
                      triggerHaptic(12);
                      void onChangeStamp(selected.id, stampKey);
                    }}
                    className="min-h-10 rounded-full px-3.5 text-xs font-medium cursor-pointer transition-all"
                    style={{
                      backgroundColor: active ? 'var(--marsa-accent-soft)' : 'var(--marsa-surface-soft)',
                      border: `1.5px solid ${active ? 'var(--marsa-stamp-ink)' : 'var(--marsa-border)'}`,
                      color: active ? 'var(--marsa-stamp-ink)' : 'var(--marsa-ink-secondary)',
                    }}
                  >
                    {MARSA_MEMORY_STAMP_LABELS[stampKey]}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                void onReturnToReady(selected.id);
                setSelectedId(null);
              }}
              className="min-h-10 inline-flex items-center gap-1.5 rounded-full px-3.5 text-xs cursor-pointer"
              style={{
                backgroundColor: 'var(--marsa-surface-soft)',
                border: '1px solid var(--marsa-border)',
                color: 'var(--marsa-ink-secondary)',
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>رجّعه لـ «جاهز للفصلان»</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
