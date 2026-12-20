import React, { useEffect, useRef, useState } from 'react';
import { Tooltip } from 'antd';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { WirdTarget, WirdTimeSlot } from '../types';
import { getSlotTemporalState, getWirdTimeSlotMeta } from '../data/worshipCalc';
import { TasbeehIcon } from './WorshipIcons';
import { triggerHaptic } from '../../../utils/haptics';

export interface WirdProgressSummary {
  completed: number;
  done: boolean;
  minDone: boolean;
  charityTotal: number;
}

interface WirdFocusStackCardProps {
  title: string;
  subtitle?: string;
  items: WirdTarget[];
  completedCount: number;
  totalCount: number;
  currentSlot: WirdTimeSlot;
  getProgress: (w: WirdTarget) => WirdProgressSummary;
  onOpenTasbeeh: (wirdId: string) => void;
  onOpenAzkar: (categoryKey: string) => void;
  onToggleWird: (target: WirdTarget) => Promise<void> | void;
  onRequestCharity?: (target: WirdTarget) => void;
  onDeleteWird: (id: string) => Promise<void> | void;
}

type OutgoingMode = 'left' | 'right' | 'complete';

interface OutgoingSnapshot {
  item: WirdTarget;
  prog: WirdProgressSummary;
  mode: OutgoingMode;
  key: number;
}

export const WirdFocusStackCard: React.FC<WirdFocusStackCardProps> = ({
  title,
  subtitle,
  items,
  completedCount,
  totalCount,
  currentSlot,
  getProgress,
  onOpenTasbeeh,
  onOpenAzkar,
  onToggleWird,
  onRequestCharity,
  onDeleteWird,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [outgoing, setOutgoing] = useState<OutgoingSnapshot | null>(null);
  const [enterSeq, setEnterSeq] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const pointerStartRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    lockedHorizontal: boolean | null;
    fromInteractive: boolean;
  } | null>(null);
  const dragXRef = useRef(0);
  const outgoingTimerRef = useRef<number | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (outgoingTimerRef.current) window.clearTimeout(outgoingTimerRef.current);
    };
  }, []);

  // Clamp index cleanly when pending items shrink
  const safeIndex = Math.min(activeIndex, Math.max(0, items.length - 1));
  useEffect(() => {
    if (activeIndex !== safeIndex) {
      setActiveIndex(safeIndex);
    }
  }, [activeIndex, safeIndex]);

  if (items.length === 0) return null;

  const activeItem = items[safeIndex];
  const prog = getProgress(activeItem);
  const activeTemporal = getSlotTemporalState(activeItem.timeSlot, currentSlot);
  const isActiveNow = activeTemporal === 'now';
  const activeSlotMeta = getWirdTimeSlotMeta(activeItem.timeSlot);
  const isCustomActive =
    !activeItem.id.startsWith('wird_morning') && !activeItem.id.startsWith('wird_evening');

  const nextItem = items.length > 1 ? items[(safeIndex + 1) % items.length] : null;
  const prevItem = items.length > 1 ? items[(safeIndex - 1 + items.length) % items.length] : null;
  const peekItem = dragX > 12 ? prevItem : nextItem;
  const pct = Math.min(100, Math.round((completedCount / Math.max(1, totalCount)) * 100));

  const scheduleOutgoingClear = (ms: number) => {
    if (outgoingTimerRef.current) window.clearTimeout(outgoingTimerRef.current);
    outgoingTimerRef.current = window.setTimeout(() => {
      setOutgoing(null);
    }, ms);
  };

  const triggerStep = (delta: 1 | -1, exitMode?: 'left' | 'right') => {
    if (items.length <= 1) return;
    seqRef.current += 1;
    const mode: 'left' | 'right' = exitMode ?? (delta > 0 ? 'left' : 'right');
    setOutgoing({
      item: activeItem,
      prog,
      mode,
      key: seqRef.current,
    });
    setEnterSeq(seqRef.current);
    setActiveIndex((prev) => (prev + delta + items.length) % items.length);
    triggerHaptic(12);
    scheduleOutgoingClear(340);
  };

  const jumpToIndex = (targetIdx: number) => {
    if (targetIdx === safeIndex || targetIdx < 0 || targetIdx >= items.length) return;
    const mode: 'left' | 'right' = targetIdx > safeIndex ? 'left' : 'right';
    seqRef.current += 1;
    setOutgoing({
      item: activeItem,
      prog,
      mode,
      key: seqRef.current,
    });
    setEnterSeq(seqRef.current);
    setActiveIndex(targetIdx);
    triggerHaptic(12);
    scheduleOutgoingClear(340);
  };

  const handleCompleteItem = (target: WirdTarget) => {
    if (target.kind === 'charity' && onRequestCharity) {
      onRequestCharity(target);
      return;
    }
    triggerHaptic([18, 25, 28]);
    if (target.id === activeItem.id) {
      seqRef.current += 1;
      setOutgoing({
        item: activeItem,
        prog,
        mode: 'complete',
        key: seqRef.current,
      });
      setEnterSeq(seqRef.current);
      scheduleOutgoingClear(360);
    }
    void onToggleWird(target);
  };

  const handlePrimaryAction = (target: WirdTarget) => {
    if (target.kind === 'tasbeeh') {
      onOpenTasbeeh(target.id);
    } else if (target.kind === 'azkar_pack') {
      onOpenAzkar(target.codeOrKey);
    } else {
      handleCompleteItem(target);
    }
  };

  // Pointer drag (works smoothly on both mobile touch & desktop mouse without breaking buttons)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (items.length <= 1) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const targetEl = e.target as HTMLElement | null;
    const fromInteractive = Boolean(targetEl?.closest('button, a, input'));
    pointerStartRef.current = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      lockedHorizontal: null,
      fromInteractive,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (start.lockedHorizontal === null) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      const isHoriz = Math.abs(dx) > Math.abs(dy) * 1.1;
      // Don't hijack drag from small buttons unless clear horizontal swipe
      if (start.fromInteractive && !isHoriz) {
        pointerStartRef.current = null;
        return;
      }
      start.lockedHorizontal = isHoriz;
      if (isHoriz) {
        setIsDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      } else {
        pointerStartRef.current = null;
        return;
      }
    }

    if (start.lockedHorizontal) {
      const clamped = Math.max(-135, Math.min(135, dx));
      dragXRef.current = clamped;
      setDragX(clamped);
    }
  };

  const finishPointerDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;

    const finalDx = dragXRef.current;
    const wasLocked = start.lockedHorizontal === true;
    pointerStartRef.current = null;
    dragXRef.current = 0;
    setIsDragging(false);
    setDragX(0);

    if (wasLocked) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      if (Math.abs(finalDx) >= 48 && items.length > 1) {
        triggerStep(finalDx < 0 ? 1 : -1, finalDx < 0 ? 'left' : 'right');
      }
    }
  };

  // Drag-coupled interpolation for Now Bar depth stack
  const dragProgress = Math.min(1, Math.abs(dragX) / 100);
  const maxDots = 7;
  const showDotWindow = items.length <= maxDots;

  const renderCardShell = (
    item: WirdTarget,
    itemProg: WirdProgressSummary,
    options: { isGhost: boolean; ghostMode?: OutgoingMode }
  ) => {
    const temporal = getSlotTemporalState(item.timeSlot, currentSlot);
    const isNow = temporal === 'now';
    const slotMeta = getWirdTimeSlotMeta(item.timeSlot);
    const isCustom = !item.id.startsWith('wird_morning') && !item.id.startsWith('wird_evening');
    const itemPct =
      item.kind === 'tasbeeh' && item.targetCount > 0
        ? Math.min(100, Math.round((itemProg.completed / item.targetCount) * 100))
        : 0;
    const showCompletedFill = options.isGhost && options.ghostMode === 'complete';

    return (
      <div
        className="rounded-[24px] overflow-hidden"
        style={{
          background: isNow ? 'var(--w-surface-elevated)' : 'var(--w-surface)',
          border: `1.25px solid ${
            showCompletedFill
              ? 'var(--w-gold-border)'
              : isNow
                ? 'var(--w-emerald-border)'
                : 'var(--w-border-strong)'
          }`,
          boxShadow: '0 10px 26px -8px rgba(0, 0, 0, 0.12)',
        }}
      >
        {/* Top Header Strip */}
        <div
          className="px-3.5 py-2 flex items-center justify-between gap-2"
          style={{
            background: isNow ? 'var(--w-emerald-soft)' : 'var(--w-surface-inset)',
            borderBottom: '1px solid var(--w-border)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
              style={{
                background: isNow ? 'var(--w-emerald)' : 'var(--w-emerald-soft)',
                color: isNow ? '#ffffff' : 'var(--w-emerald-ink)',
              }}
            >
              {item.kind === 'tasbeeh' ? (
                <TasbeehIcon size={13} />
              ) : (
                <Sparkles size={13} strokeWidth={2} />
              )}
            </span>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-black truncate" style={{ color: 'var(--w-text)' }}>
                  {title}
                </span>
                <span
                  className="px-1.5 py-0.5 rounded-md text-[10px] font-bold shrink-0"
                  style={{
                    background: isNow ? 'var(--w-emerald)' : 'var(--w-surface)',
                    color: isNow ? '#ffffff' : 'var(--w-text-muted)',
                    border: isNow ? 'none' : '1px solid var(--w-border)',
                  }}
                >
                  {isNow ? `الآن · ${slotMeta.label}` : slotMeta.label}
                </span>
              </div>
              {subtitle && (
                <div className="text-[10px] truncate" style={{ color: 'var(--w-text-muted)' }}>
                  {subtitle}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <span
              className="px-2 py-0.5 rounded-lg font-mono text-[11px] font-bold"
              style={{
                background: 'var(--w-surface)',
                border: '1px solid var(--w-border)',
                color: 'var(--w-emerald-ink)',
              }}
            >
              {completedCount}/{totalCount}
            </span>

            {items.length > 1 && (
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => triggerStep(-1, 'right')}
                  aria-label="الذكر السابق"
                  className="grid size-6 place-items-center rounded-lg cursor-pointer transition-colors hover:opacity-80"
                  style={{
                    background: 'var(--w-surface)',
                    border: '1px solid var(--w-border)',
                    color: 'var(--w-text-secondary)',
                  }}
                >
                  <ChevronRight size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => triggerStep(1, 'left')}
                  aria-label="الذكر التالي"
                  className="grid size-6 place-items-center rounded-lg cursor-pointer transition-colors hover:opacity-80"
                  style={{
                    background: 'var(--w-surface)',
                    border: '1px solid var(--w-border)',
                    color: 'var(--w-text-secondary)',
                  }}
                >
                  <ChevronLeft size={13} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Slim Stack Progress Bar */}
        <div className="h-1 w-full" style={{ background: 'var(--w-ring-track)' }}>
          <div
            className="h-full transition-all duration-500"
            style={{
              width: `${pct}%`,
              background: 'var(--w-emerald)',
            }}
          />
        </div>

        {/* Active Item Surface */}
        <div className="px-3.5 py-3.5 select-none">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <Tooltip title="تحديد كمُنجز والانتقال للتالي">
                <button
                  type="button"
                  onClick={() => !options.isGhost && handleCompleteItem(item)}
                  aria-label={`تعليم ${item.title}`}
                  className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-90"
                  style={{
                    background: showCompletedFill
                      ? 'var(--w-gold)'
                      : itemProg.minDone
                        ? 'var(--w-gold-soft)'
                        : 'transparent',
                    border: `1.85px solid ${
                      showCompletedFill
                        ? 'var(--w-gold)'
                        : itemProg.minDone
                          ? 'var(--w-gold-border)'
                          : isNow
                            ? 'var(--w-emerald)'
                            : 'var(--w-border-strong)'
                    }`,
                    color: showCompletedFill ? '#ffffff' : 'var(--w-gold)',
                  }}
                >
                  {(showCompletedFill || itemProg.minDone) && (
                    <Check size={15} strokeWidth={2.3} />
                  )}
                </button>
              </Tooltip>

              <div
                className="min-w-0 flex-1 cursor-pointer"
                onClick={() => !options.isGhost && handlePrimaryAction(item)}
              >
                <div
                  className={`text-sm font-black leading-snug line-clamp-2 ${
                    showCompletedFill ? 'line-through opacity-75' : ''
                  }`}
                  style={{ color: 'var(--w-text)' }}
                >
                  {item.title}
                </div>

                <div className="mt-1 flex items-center gap-2 flex-wrap">
                  {item.kind === 'tasbeeh' ? (
                    <span
                      className="font-mono text-[11px] font-bold"
                      style={{ color: 'var(--w-text-muted)' }}
                    >
                      {itemProg.completed}/{item.targetCount}
                      {itemProg.minDone ? ' · الحد الأدنى' : ''}
                    </span>
                  ) : item.kind === 'azkar_pack' ? (
                    <span className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                      جلسة قراءة بوضع التركيز
                    </span>
                  ) : item.kind === 'charity' ? (
                    <span className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                      صدقة أو عمل خير
                    </span>
                  ) : (
                    <span className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                      {slotMeta.label}
                    </span>
                  )}

                  {items.length > 1 && (
                    <span
                      className="text-[10px] font-semibold"
                      style={{ color: 'var(--w-text-muted)' }}
                    >
                      · {safeIndex + 1} من {items.length} متبقية
                    </span>
                  )}
                </div>

                {itemPct > 0 && item.kind === 'tasbeeh' && (
                  <div
                    className="mt-1.5 h-1 rounded-full overflow-hidden max-w-[160px]"
                    style={{ background: 'var(--w-ring-track)' }}
                  >
                    <div
                      className="h-full transition-all duration-300"
                      style={{ width: `${itemPct}%`, background: 'var(--w-gold)' }}
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => !options.isGhost && handlePrimaryAction(item)}
                className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-black transition-all cursor-pointer active:scale-95 ${
                  isNow ? 'worship-btn-primary' : ''
                }`}
                style={
                  isNow
                    ? undefined
                    : {
                        background: 'var(--w-emerald-soft)',
                        color: 'var(--w-emerald-ink)',
                        border: '1px solid var(--w-emerald-border)',
                      }
                }
              >
                {item.kind === 'tasbeeh' ? (
                  <>
                    <TasbeehIcon size={14} />
                    <span>سبّح</span>
                  </>
                ) : item.kind === 'azkar_pack' ? (
                  <>
                    <Play size={13} strokeWidth={1.85} />
                    <span>ابدأ</span>
                  </>
                ) : (
                  <>
                    <Check size={14} strokeWidth={2} />
                    <span>تم</span>
                  </>
                )}
              </button>

              {isCustom && (
                <button
                  type="button"
                  onClick={() => !options.isGhost && void onDeleteWird(item.id)}
                  aria-label={`حذف ${item.title}`}
                  className="grid size-8 place-items-center rounded-xl transition-colors cursor-pointer opacity-60 hover:opacity-100"
                  style={{ color: 'var(--w-text-muted)' }}
                >
                  <Trash2 size={14} strokeWidth={1.75} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Footer: Now-Bar Pagination Dots + Compact Sub-Tasks Expand Toggle */}
        <div
          className="px-3.5 py-2 flex items-center justify-between gap-2"
          style={{
            borderTop: '1px solid var(--w-border)',
            background: 'var(--w-surface-inset)',
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {items.length > 1 ? (
              showDotWindow ? (
                <div
                  className="flex items-center gap-1"
                  role="tablist"
                  aria-label="التنقل بين الأذكار"
                >
                  {items.map((dotItem, idx) => {
                    const active = idx === safeIndex;
                    return (
                      <button
                        key={dotItem.id}
                        type="button"
                        onClick={() => !options.isGhost && jumpToIndex(idx)}
                        aria-label={`عرض ${dotItem.title}`}
                        className="h-1.5 rounded-full transition-all duration-200 cursor-pointer"
                        style={{
                          width: active ? '18px' : '6px',
                          background: active ? 'var(--w-emerald)' : 'var(--w-border-strong)',
                        }}
                      />
                    );
                  })}
                </div>
              ) : (
                <span
                  className="text-[11px] font-mono font-bold"
                  style={{ color: 'var(--w-text-muted)' }}
                >
                  {safeIndex + 1} / {items.length}
                </span>
              )
            ) : (
              <span className="text-[11px]" style={{ color: 'var(--w-text-muted)' }}>
                آخر ذكر متبقي
              </span>
            )}
          </div>

          {items.length > 1 && (
            <button
              type="button"
              onClick={() => !options.isGhost && setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer transition-opacity hover:opacity-80"
              style={{ color: 'var(--w-emerald-ink)' }}
            >
              <span>{expanded ? 'إخفاء القائمة' : `عرض الكل (${items.length})`}</span>
              <ChevronDown
                size={13}
                className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
              />
            </button>
          )}
        </div>

        {/* Smooth Accordion Expandable Compact Sub-Tasks List */}
        {!options.isGhost && items.length > 1 && (
          <div
            className="grid transition-[grid-template-rows,opacity] duration-250 ease-out"
            style={{
              gridTemplateRows: expanded ? '1fr' : '0fr',
              opacity: expanded ? 1 : 0,
            }}
          >
            <div className="overflow-hidden">
              <div
                className="px-2.5 py-2 space-y-1 max-h-64 overflow-y-auto"
                style={{
                  borderTop: '1px solid var(--w-border)',
                  background: 'var(--w-surface)',
                }}
              >
                {items.map((subItem, idx) => {
                  const itemProgSub = getProgress(subItem);
                  const isSelected = idx === safeIndex;
                  const slotMetaSub = getWirdTimeSlotMeta(subItem.timeSlot);
                  return (
                    <div
                      key={subItem.id}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl transition-colors"
                      style={{
                        background: isSelected ? 'var(--w-emerald-soft)' : 'transparent',
                        border: `1px solid ${
                          isSelected ? 'var(--w-emerald-border)' : 'transparent'
                        }`,
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => handleCompleteItem(subItem)}
                          aria-label={`تعليم ${subItem.title}`}
                          className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-90 transition-transform"
                          style={{
                            border: '1.5px solid var(--w-border-strong)',
                            color: 'var(--w-gold)',
                          }}
                        >
                          {itemProgSub.minDone && <Check size={10} strokeWidth={2.4} />}
                        </button>

                        <button
                          type="button"
                          onClick={() => jumpToIndex(idx)}
                          className="min-w-0 flex-1 text-right cursor-pointer"
                        >
                          <div
                            className="text-xs font-bold truncate"
                            style={{ color: 'var(--w-text)' }}
                          >
                            {subItem.title}
                          </div>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {subItem.kind === 'tasbeeh' ? (
                          <span
                            className="font-mono text-[10px] font-bold"
                            style={{ color: 'var(--w-text-muted)' }}
                          >
                            {itemProgSub.completed}/{subItem.targetCount}
                          </span>
                        ) : (
                          <span className="text-[10px]" style={{ color: 'var(--w-text-muted)' }}>
                            {slotMetaSub.label}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => handlePrimaryAction(subItem)}
                          className="h-6 px-2 rounded-lg text-[10px] font-bold cursor-pointer"
                          style={{
                            background: 'var(--w-surface-inset)',
                            border: '1px solid var(--w-border)',
                            color: 'var(--w-emerald-ink)',
                          }}
                        >
                          {subItem.kind === 'tasbeeh'
                            ? 'سبّح'
                            : subItem.kind === 'azkar_pack'
                              ? 'ابدأ'
                              : 'تم'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`relative overflow-x-clip ${
        items.length >= 3 ? 'pb-4' : items.length === 2 ? 'pb-2.5' : ''
      }`}
    >
      {/* Layer 2 (deepest Now Bar stack edge — dynamically rises into Layer 1 while dragging) */}
      {items.length >= 3 && (
        <div
          key={`layer2-${enterSeq}`}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-4 bottom-0 h-7 rounded-[22px] z-[1] ${
            enterSeq > 0 && !isDragging ? 'nowbar-promote' : ''
          }`}
          style={{
            background: 'var(--w-surface-inset)',
            border: '1px solid var(--w-border)',
            transform: `translate3d(0, ${-dragProgress * 8}px, 0) scale(${0.92 + dragProgress * 0.04})`,
            opacity: 0.48 + dragProgress * 0.28,
            transition: isDragging ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease',
          }}
        />
      )}

      {/* Layer 1 (middle stack card — rises smoothly into front position as you drag/swipe) */}
      {items.length >= 2 && (
        <div
          key={`layer1-${enterSeq}`}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-2 bottom-2 h-8 rounded-[22px] z-[2] flex items-end justify-center pb-1.5 px-5 ${
            enterSeq > 0 && !isDragging ? 'nowbar-promote' : ''
          }`}
          style={{
            background: 'var(--w-surface)',
            border: '1px solid var(--w-border)',
            boxShadow: '0 6px 16px rgba(0, 0, 0, 0.06)',
            transform: `translate3d(0, ${-dragProgress * 8}px, 0) scale(${0.96 + dragProgress * 0.04})`,
            opacity: 0.78 + dragProgress * 0.22,
            transition: isDragging ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease',
          }}
        >
          {peekItem && (
            <span
              className="text-[10px] font-semibold truncate opacity-65 leading-none"
              style={{ color: 'var(--w-text-muted)' }}
            >
              التالي: {peekItem.title}
            </span>
          )}
        </div>
      )}

      {/* Rising Front Card (Interactive) */}
      <div
        key={`front-${activeItem.id}-${enterSeq}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointerDrag}
        onPointerCancel={finishPointerDrag}
        className={`relative z-10 ${enterSeq > 0 && !isDragging ? 'nowbar-enter-front' : ''}`}
        style={{
          touchAction: 'pan-y',
          transform:
            dragX !== 0
              ? `translate3d(${dragX}px, ${-dragProgress * 4}px, 0) rotate(${dragX * 0.045}deg) scale(${
                  1 - dragProgress * 0.025
                })`
              : undefined,
          opacity: dragX !== 0 ? 1 - dragProgress * 0.22 : undefined,
          transition: isDragging
            ? 'none'
            : 'transform 280ms cubic-bezier(0.32, 1.26, 0.52, 1), opacity 240ms ease',
        }}
      >
        {renderCardShell(activeItem, prog, { isGhost: false })}
      </div>

      {/* Outgoing Peeling / Completing Ghost Card (z-20 above rising front card) */}
      {outgoing && (
        <div
          key={`out-${outgoing.key}`}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 z-20 ${
            outgoing.mode === 'complete'
              ? 'nowbar-exit-complete'
              : outgoing.mode === 'left'
                ? 'nowbar-exit-left'
                : 'nowbar-exit-right'
          }`}
        >
          {renderCardShell(outgoing.item, outgoing.prog, {
            isGhost: true,
            ghostMode: outgoing.mode,
          })}
        </div>
      )}
    </div>
  );
};
