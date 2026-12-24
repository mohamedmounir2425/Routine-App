import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Input, InputNumber, Segmented, Slider, Tooltip, message } from 'antd';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Hand,
  Hash,
  ListMusic,
  Maximize2,
  Minimize2,
  Minus,
  Move,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { sounds } from '../../../utils/audio';
import { saveTodayTasbeehCount } from '../tasbeeh/tasbeehQueries';
import type { WirdLog, WirdTarget, WorshipSettings } from '../types';
import { IslamicPatternBg, TasbeehIcon } from './WorshipIcons';
import { WorshipBottomSheet } from './WorshipBottomSheet';

interface ZenTasbeehTabProps {
  todayStr: string;
  settings: WorshipSettings;
  tasbeehTargets: WirdTarget[];
  wirdLogs: WirdLog[];
  initialWirdId?: string | null;
  onLogTasbeeh: (input: {
    wirdId: string;
    completedCount: number;
    durationSeconds: number;
    operationId: string;
  }) => Promise<void>;
  onAddTasbeehWird: (title: string, targetCount: number) => Promise<void>;
  onUpdateTasbeehWird?: (wird: WirdTarget, title: string, targetCount: number) => Promise<void>;
  onToggleFullscreenPreference: (enabled: boolean) => Promise<void>;
  onOpenStats?: () => void;
}

const FALLBACK_PLAYLIST: WirdTarget[] = [
  {
    id: 'wird_tasbeeh_subhanallah',
    seasonId: null,
    kind: 'tasbeeh',
    codeOrKey: 'subhanallah_bihamdihi',
    title: 'سبحان الله وبحمده',
    timeSlot: 'fajr_morning',
    scheduleScope: 'daily',
    targetCount: 100,
    minTarget: 33,
    sortOrder: 1,
    isActive: true,
  },
];

type TasbeehVisualMode = 'beads' | 'digital';

interface DigitalTransform {
  x: number;
  y: number;
  scale: number;
  rotate: number;
}

const DEFAULT_TRANSFORM: DigitalTransform = { x: 0, y: 0, scale: 1, rotate: 0 };
const TRANSFORM_KEY = 'worship_digital_tasbeeh_transform_v1';

// Quadratic Bezier curve from bottom-left -> top-right (matching reference screenshot!)
const P0 = { x: -16, y: 268 };
const P1 = { x: 155, y: 112 };
const P2 = { x: 396, y: 54 };

function bezierPoint(t: number): { x: number; y: number } {
  const u = 1 - t;
  return {
    x: u * u * P0.x + 2 * u * t * P1.x + t * t * P2.x,
    y: u * u * P0.y + 2 * u * t * P1.y + t * t * P2.y,
  };
}

// Base t-positions along the arc:
// Lower-left stack: 5 beads + 1 entering from bottom-left
// Upper-right stack: 3 beads (top-right exits on tap)
const LOWER_STACK_BASE = [-0.07, 0.04, 0.15, 0.26, 0.37, 0.48];
const UPPER_STACK_BASE = [0.73, 0.85, 0.97];
const LOWER_STEP = 0.11;
const UPPER_STEP = 0.12;

export const ZenTasbeehTab: React.FC<ZenTasbeehTabProps> = ({
  todayStr,
  settings,
  tasbeehTargets,
  wirdLogs,
  initialWirdId,
  onLogTasbeeh,
  onAddTasbeehWird,
  onUpdateTasbeehWird,
  onToggleFullscreenPreference,
  onOpenStats,
}) => {
  const playlist = useMemo(
    () => (tasbeehTargets.length > 0 ? tasbeehTargets : FALLBACK_PLAYLIST),
    [tasbeehTargets]
  );

  const [currentIdx, setCurrentIdx] = useState(0);
  const [visualMode, setVisualMode] = useState<TasbeehVisualMode>('beads');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [vibrateEnabled, setVibrateEnabled] = useState(true);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [tapPulse, setTapPulse] = useState(false);

  // Smooth 60fps Bezier bead animation progress (0 -> 1 on each tap)
  const [animProgress, setAnimProgress] = useState(0);
  const rafRef = useRef<number | null>(null);

  // Digital Tasbeeh ergonomic transform (move, resize, rotate)
  const [transform, setTransform] = useState<DigitalTransform>(() => {
    try {
      const saved = localStorage.getItem(TRANSFORM_KEY);
      if (saved) return { ...DEFAULT_TRANSFORM, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_TRANSFORM;
  });
  const [showTransformBar, setShowTransformBar] = useState(false);
  const dragStartRef = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);

  // Bottom Sheets
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftTarget, setDraftTarget] = useState<number>(100);

  useEffect(() => {
    try {
      localStorage.setItem(TRANSFORM_KEY, JSON.stringify(transform));
    } catch {
      // ignore
    }
  }, [transform]);

  useEffect(() => {
    if (!initialWirdId) return;
    const idx = playlist.findIndex((p) => p.id === initialWirdId);
    if (idx >= 0) setCurrentIdx(idx);
  }, [initialWirdId, playlist]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const safeIdx = currentIdx < playlist.length ? currentIdx : 0;
  const activeDhikr = playlist[safeIdx];

  const activeOpId = `tasbeeh_${activeDhikr.id}_${todayStr}`;

  const persistedCountForActive = useMemo(() => {
    const sessionRow = wirdLogs.find((l) => l.operationId === activeOpId);
    return sessionRow ? sessionRow.completedCount : 0;
  }, [wirdLogs, activeOpId]);

  const [localCount, setLocalCount] = useState(persistedCountForActive);
  const localCountRef = useRef(localCount);
  localCountRef.current = localCount;
  const saveTimerRef = useRef<number | null>(null);
  const lastSyncedOpIdRef = useRef<string>(activeOpId);

  // Only resync localCount from DB when switching to a different dhikr or day (never mid-tap!)
  useEffect(() => {
    if (lastSyncedOpIdRef.current !== activeOpId) {
      lastSyncedOpIdRef.current = activeOpId;
      setLocalCount(persistedCountForActive);
      localCountRef.current = persistedCountForActive;
    }
  }, [activeOpId, persistedCountForActive]);

  useEffect(() => {
    if (!timerRunning) return;
    const handle = window.setInterval(() => {
      setTimerSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(handle);
  }, [timerRunning]);

  const totalTodayAll = useMemo(() => {
    const others = wirdLogs
      .filter((l) => l.logDate === todayStr && l.wirdId !== activeDhikr.id)
      .reduce((sum, l) => sum + l.completedCount, 0);
    return others + localCount;
  }, [wirdLogs, todayStr, activeDhikr.id, localCount]);

  const persistCount = useCallback(
    (wirdId: string, nextCount: number, durationSec: number) => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        void onLogTasbeeh({
          wirdId,
          completedCount: nextCount,
          durationSeconds: durationSec,
          operationId: `tasbeeh_${wirdId}_${todayStr}`,
        });
      }, 180);
    },
    [onLogTasbeeh, todayStr]
  );

  const triggerBeadAnimation = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const start = performance.now();
    const duration = 175;
    const step = (now: number) => {
      const raw = Math.min(1, (now - start) / duration);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - raw, 3);
      if (raw < 1) {
        setAnimProgress(eased);
        rafRef.current = requestAnimationFrame(step);
      } else {
        setAnimProgress(0);
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(step);
  }, []);

  const target = Math.max(1, activeDhikr.targetCount);
  const roundsCompleted = Math.floor(localCount / target);
  const currentRoundCount = localCount % target === 0 && localCount > 0 ? target : localCount % target;

  const handleTap = useCallback(() => {
    if (!timerRunning) setTimerRunning(true);
    const next = localCountRef.current + 1;
    localCountRef.current = next;
    setLocalCount(next);

    setTapPulse(true);
    window.setTimeout(() => setTapPulse(false), 120);
    if (visualMode === 'beads') {
      triggerBeadAnimation();
    }

    saveTodayTasbeehCount(totalTodayAll + 1);

    const vibrateEvery = Math.max(1, settings.tasbeehVibrateEvery || 33);
    if (vibrateEnabled && 'vibrate' in navigator) {
      if (next % target === 0) {
        navigator.vibrate([55, 45, 75]);
      } else if (next % vibrateEvery === 0) {
        navigator.vibrate(32);
      } else {
        navigator.vibrate(10);
      }
    }

    if (next % target === 0) {
      if (soundEnabled) {
        try {
          sounds.playGoChime();
        } catch {
          // ignore
        }
      }
      try {
        confetti({ particleCount: 45, spread: 55, origin: { y: 0.65 } });
      } catch {
        // ignore
      }
      void onLogTasbeeh({
        wirdId: activeDhikr.id,
        completedCount: next,
        durationSeconds: timerSeconds,
        operationId: `tasbeeh_${activeDhikr.id}_${todayStr}`,
      });

      if (next === target && safeIdx < playlist.length - 1) {
        message.success(`أتممت «${activeDhikr.title}» (${target}) — انتقال تلقائي للذكر التالي`);
        window.setTimeout(() => {
          setCurrentIdx((idx) => Math.min(playlist.length - 1, idx + 1));
        }, 700);
      }
    } else {
      persistCount(activeDhikr.id, next, timerSeconds);
    }
  }, [
    timerRunning,
    visualMode,
    triggerBeadAnimation,
    totalTodayAll,
    settings.tasbeehVibrateEvery,
    vibrateEnabled,
    target,
    soundEnabled,
    onLogTasbeeh,
    activeDhikr.id,
    activeDhikr.title,
    timerSeconds,
    todayStr,
    safeIdx,
    playlist.length,
    persistCount,
  ]);

  const handleUndo = () => {
    if (localCountRef.current <= 0) return;
    const next = localCountRef.current - 1;
    localCountRef.current = next;
    setLocalCount(next);
    persistCount(activeDhikr.id, next, timerSeconds);
  };

  const handleResetCount = () => {
    localCountRef.current = 0;
    setLocalCount(0);
    void onLogTasbeeh({
      wirdId: activeDhikr.id,
      completedCount: 0,
      durationSeconds: timerSeconds,
      operationId: `tasbeeh_${activeDhikr.id}_${todayStr}`,
    });
  };

  const handleResetTimer = () => {
    setTimerSeconds(0);
    setTimerRunning(false);
  };

  const handleOpenAdd = () => {
    setDraftTitle('');
    setDraftTarget(100);
    setAddSheetOpen(true);
  };

  const handleSaveAdd = async () => {
    if (!draftTitle.trim()) return;
    await onAddTasbeehWird(draftTitle.trim(), Math.max(1, draftTarget || 100));
    setAddSheetOpen(false);
    message.success('تمت إضافة الذكر إلى قائمة السبحة');
  };

  const handleOpenEdit = () => {
    setDraftTitle(activeDhikr.title);
    setDraftTarget(activeDhikr.targetCount);
    setEditSheetOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!draftTitle.trim() || !onUpdateTasbeehWird) {
      setEditSheetOpen(false);
      return;
    }
    await onUpdateTasbeehWird(activeDhikr, draftTitle.trim(), Math.max(1, draftTarget || 100));
    setEditSheetOpen(false);
    message.success('تم تحديث الذكر بنجاح');
  };

  const handleToggleFullscreen = async () => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    if (next !== settings.tasbeehFullscreenTap) {
      await onToggleFullscreenPreference(next);
    }
  };

  // Drag handlers for Digital Tasbeeh when Move/Adjust mode is enabled
  const handleDragPointerDown = (e: React.PointerEvent) => {
    if (!showTransformBar) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStartRef.current = {
      px: e.clientX,
      py: e.clientY,
      ox: transform.x,
      oy: transform.y,
    };
  };

  const handleDragPointerMove = (e: React.PointerEvent) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.px;
    const dy = e.clientY - dragStartRef.current.py;
    setTransform((prev) => ({
      ...prev,
      x: Math.max(-110, Math.min(110, dragStartRef.current!.ox + dx)),
      y: Math.max(-90, Math.min(90, dragStartRef.current!.oy + dy)),
    }));
  };

  const handleDragPointerUp = () => {
    dragStartRef.current = null;
  };

  const minutes = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
  const seconds = String(timerSeconds % 60).padStart(2, '0');

  // Shared 4 Action Buttons Bar (placed ABOVE the Count/Rounds box and ABOVE the Digital Tasbeeh!)
  const topActionButtons = (
    <div className="relative z-20 flex items-center justify-center gap-2.5 px-3 py-1 flex-wrap">
      <div className="flex items-center gap-1 px-1.5 py-1 rounded-full bg-[var(--w-tap-dark-pill)] border border-[var(--w-tap-border)]">
        <Tooltip title="تصفير العداد">
          <button
            type="button"
            onClick={handleResetCount}
            className="w-9 h-9 rounded-full hover:bg-[var(--w-tap-glass-hover)] flex items-center justify-center text-[var(--w-tap-ink)] cursor-pointer"
          >
            <RotateCcw size={15} />
          </button>
        </Tooltip>
        <Tooltip title="تراجع -1">
          <button
            type="button"
            onClick={handleUndo}
            className="w-9 h-9 rounded-full hover:bg-[var(--w-tap-glass-hover)] flex items-center justify-center text-[var(--w-tap-ink)] cursor-pointer"
          >
            <Minus size={15} />
          </button>
        </Tooltip>
        <Tooltip title="تعديل الذكر والهدف">
          <button
            type="button"
            onClick={handleOpenEdit}
            className="w-9 h-9 rounded-full hover:bg-[var(--w-tap-glass-hover)] flex items-center justify-center text-[var(--w-tap-ink)] cursor-pointer"
          >
            <Pencil size={14} />
          </button>
        </Tooltip>
      </div>

      <Tooltip title="إضافة ذكر جديد">
        <button
          type="button"
          onClick={handleOpenAdd}
          className="w-10 h-10 rounded-full bg-[var(--w-tap-gold-base)] hover:opacity-90 text-[var(--w-tap-gold-ink)] shadow-md flex items-center justify-center cursor-pointer transition-transform active:scale-95"
        >
          <Plus size={18} strokeWidth={2.5} />
        </button>
      </Tooltip>

      <div className="flex items-center gap-1 px-1.5 py-1 rounded-full bg-[var(--w-tap-dark-pill)] border border-[var(--w-tap-border)]">
        <Tooltip title={soundEnabled ? 'كتم الصوت' : 'تفعيل الصوت'}>
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className={`w-9 h-9 rounded-full hover:bg-[var(--w-tap-glass-hover)] flex items-center justify-center cursor-pointer ${
              soundEnabled ? 'text-[var(--w-tap-gold)]' : 'text-[var(--w-tap-ink-dim)]'
            }`}
          >
            {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
          </button>
        </Tooltip>
        <Tooltip title={vibrateEnabled ? 'إيقاف الاهتزاز' : 'تفعيل الاهتزاز'}>
          <button
            type="button"
            onClick={() => setVibrateEnabled((v) => !v)}
            className={`w-9 h-9 rounded-full hover:bg-[var(--w-tap-glass-hover)] flex items-center justify-center cursor-pointer ${
              vibrateEnabled ? 'text-[var(--w-tap-gold)]' : 'text-[var(--w-tap-ink-dim)]'
            }`}
          >
            <Smartphone size={15} />
          </button>
        </Tooltip>
        <Tooltip title="قائمة الأذكار">
          <button
            type="button"
            onClick={() => setPlaylistOpen(true)}
            className="w-9 h-9 rounded-full hover:bg-[var(--w-tap-glass-hover)] flex items-center justify-center text-[var(--w-tap-ink)] cursor-pointer"
          >
            <ListMusic size={15} />
          </button>
        </Tooltip>
        {onOpenStats && (
          <Tooltip title="إحصائيات وتقويم التسبيح">
            <button
              type="button"
              onClick={() => {
                setIsFullscreen(false);
                onOpenStats();
              }}
              className="w-9 h-9 rounded-full hover:bg-[var(--w-tap-glass-hover)] flex items-center justify-center text-[var(--w-tap-ink)] cursor-pointer"
            >
              <BarChart3 size={15} />
            </button>
          </Tooltip>
        )}
      </div>
    </div>
  );

  const tasbeehSurface = (
    <div
      dir="rtl"
      className={
        isFullscreen
          ? 'fixed inset-0 z-[var(--z-overlay)] worship-zen-fullscreen h-[100dvh] w-screen flex flex-col overflow-hidden select-none pt-[max(10px,env(safe-area-inset-top))] pb-[max(10px,env(safe-area-inset-bottom))]'
          : 'relative rounded-[24px] overflow-hidden worship-tap-surface border border-[var(--w-tap-border)] h-[calc(100dvh-148px)] sm:h-[calc(100dvh-155px)] min-h-[500px] max-h-[780px] flex flex-col select-none shadow-lg'
      }
      style={{ color: 'var(--w-tap-ink)' }}
    >
      <IslamicPatternBg />

      {/* 1. TOP CONTROL BAR */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-3.5 pt-3 sm:px-5 sm:pt-4 shrink-0">
        <Segmented
          size="small"
          value={visualMode}
          onChange={(val) => {
            setVisualMode(val as TasbeehVisualMode);
            setShowTransformBar(false);
          }}
          options={[
            {
              value: 'beads',
              label: (
                <span className="inline-flex items-center gap-1">
                  <TasbeehIcon size={13} />
                  <span>خرز</span>
                </span>
              ),
            },
            {
              value: 'digital',
              label: (
                <span className="inline-flex items-center gap-1">
                  <Hash size={13} />
                  <span>رقمية</span>
                </span>
              ),
            },
          ]}
        />

        {/* Timer Pill */}
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--w-tap-dark-pill)] border border-[var(--w-tap-border)] text-[var(--w-tap-ink)]">
          <button
            type="button"
            onClick={() => setTimerRunning((r) => !r)}
            className="p-1 rounded-full hover:bg-[var(--w-tap-glass)] cursor-pointer flex items-center justify-center"
            aria-label={timerRunning ? 'إيقاف المؤقت' : 'تشغيل المؤقت'}
          >
            {timerRunning ? <Pause size={13} /> : <Play size={13} className="fill-current" />}
          </button>
          <span className="font-mono text-xs font-bold tracking-wider">
            {minutes}:{seconds}
          </span>
          <button
            type="button"
            onClick={handleResetTimer}
            className="p-1 rounded-full hover:bg-[var(--w-tap-glass)] cursor-pointer flex items-center justify-center opacity-80"
            aria-label="تصفير المؤقت"
          >
            <RotateCcw size={13} />
          </button>
        </div>

        {/* Right: Digital Position/Size/Rotate Toggle + Fullscreen */}
        <div className="flex items-center gap-1.5">
          {visualMode === 'digital' && (
            <Tooltip title="تخصيص مكان وحجم وميل السبحة">
              <button
                type="button"
                onClick={() => setShowTransformBar((v) => !v)}
                className={`min-h-10 min-w-10 px-2 rounded-xl border flex items-center justify-center gap-1 text-xs font-bold cursor-pointer ${
                  showTransformBar
                    ? 'bg-[var(--w-tap-emerald-soft)] border-[var(--w-tap-emerald-border)] text-[var(--w-tap-emerald-ink)]'
                    : 'bg-[var(--w-tap-dark-pill)] border-[var(--w-tap-border)] text-[var(--w-tap-ink)]'
                }`}
                aria-label="تخصيص موضع السبحة"
              >
                <SlidersHorizontal size={13} />
              </button>
            </Tooltip>
          )}

          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="min-h-10 px-2.5 rounded-xl bg-[var(--w-tap-gold-soft)] hover:opacity-90 border border-[var(--w-tap-gold-border)] flex items-center gap-1 text-[var(--w-tap-gold)] text-xs font-bold cursor-pointer"
            aria-label={isFullscreen ? 'تصغير الشاشة' : 'ملء الشاشة'}
          >
            {isFullscreen ? (
              <>
                <Minimize2 size={14} />
                <span>تصغير</span>
              </>
            ) : (
              <Maximize2 size={14} />
            )}
          </button>
        </div>
      </div>

      {/* 2. DHIKR TITLE + SIDE ARROWS */}
      <div className="relative z-20 flex items-center justify-between px-3 sm:px-6 pt-2 shrink-0">
        <button
          type="button"
          onClick={() => setCurrentIdx((i) => (i > 0 ? i - 1 : playlist.length - 1))}
          className="w-9 h-9 rounded-full bg-[var(--w-tap-glass)] hover:bg-[var(--w-tap-glass-hover)] flex items-center justify-center text-[var(--w-tap-ink)] cursor-pointer shrink-0"
          aria-label="الذكر السابق"
        >
          <ChevronRight size={19} />
        </button>

        <h2 className="dhikr-text text-lg sm:text-2xl font-black text-[var(--w-tap-ink)] leading-snug text-center px-2 line-clamp-2 m-0">
          {activeDhikr.title}
        </h2>

        <button
          type="button"
          onClick={() => setCurrentIdx((i) => (i + 1) % playlist.length)}
          className="w-9 h-9 rounded-full bg-[var(--w-tap-glass)] hover:bg-[var(--w-tap-glass-hover)] flex items-center justify-center text-[var(--w-tap-ink)] cursor-pointer shrink-0"
          aria-label="الذكر التالي"
        >
          <ChevronLeft size={19} />
        </button>
      </div>

      {/* 3. TOP 4 ACTION BUTTONS (ABOVE Count/Rounds box & ABOVE Digital Tasbeeh!) */}
      <div className="relative z-20 pt-1.5 shrink-0">{topActionButtons}</div>

      {/* 4. COUNT / ROUNDS BOX (For Beads Mode) */}
      {visualMode === 'beads' && (
        <div className="relative z-20 flex justify-center px-4 pt-1.5 pb-1 shrink-0">
          <div className="w-full max-w-sm flex items-center justify-around px-5 py-1.5 rounded-full bg-[var(--w-tap-glass)] border border-[var(--w-tap-border)] text-xs font-bold text-[var(--w-tap-ink)]">
            <span>
              عد: <strong className="font-mono text-[var(--w-tap-gold)]">{currentRoundCount}/{target}</strong>
            </span>
            <span className="opacity-30">|</span>
            <span>
              جولات: <strong className="font-mono">{roundsCompleted}</strong>
            </span>
          </div>
        </div>
      )}

      {/* DIGITAL TRANSFORM CONTROLS PANEL (Move / Resize / Rotate) */}
      {visualMode === 'digital' && showTransformBar && (
        <div className="relative z-30 mx-4 mt-1.5 px-3.5 py-2 rounded-2xl bg-[var(--w-tap-dark-pill)] border border-[var(--w-tap-border)] backdrop-blur-md space-y-1.5 text-[11px] shrink-0">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[var(--w-tap-gold)] flex items-center gap-1">
              <Move size={12} />
              <span>اسحب السبحة بإصبعك للتحريك، أو اضبط الحجم والميل</span>
            </span>
            <button
              type="button"
              onClick={() => setTransform(DEFAULT_TRANSFORM)}
              className="text-[var(--w-tap-emerald-ink)] font-bold underline cursor-pointer"
            >
              إعادة الضبط
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 items-center">
            <div className="flex items-center gap-2">
              <span className="text-[var(--w-tap-ink-muted)] shrink-0">الحجم</span>
              <Slider
                className="flex-1 m-0"
                min={0.75}
                max={1.25}
                step={0.05}
                value={transform.scale}
                onChange={(v) => setTransform((p) => ({ ...p, scale: v }))}
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[var(--w-tap-ink-muted)] shrink-0">الميل</span>
              <Slider
                className="flex-1 m-0"
                min={-40}
                max={40}
                step={2}
                value={transform.rotate}
                onChange={(v) => setTransform((p) => ({ ...p, rotate: v }))}
              />
            </div>
          </div>
        </div>
      )}

      {/* 5. ENTIRE LOWER INTERACTIVE ZONE (100% Tappable, ZERO Scroll!) */}
      {visualMode === 'beads' ? (
        /* ================= MODE 1: CURVED BEZIER BEADS (Bottom-Left -> Top-Right) ================= */
        <div
          onClick={handleTap}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              handleTap();
            }
          }}
          aria-label={`اضغط للعدّ: ${localCount} من ${target}`}
          className="relative z-10 flex-1 w-full cursor-pointer overflow-hidden flex flex-col justify-between"
        >
          {/* Large Digital Counter (top-right like reference screenshot) */}
          <div className="px-7 pt-3 flex justify-end pointer-events-none">
            <span
              className={`font-mono text-5xl sm:text-6xl font-black tracking-wider transition-transform duration-100 ${
                tapPulse ? 'scale-110 text-[var(--w-tap-gold)]' : 'scale-100 text-[var(--w-tap-ink)]'
              }`}
            >
              {localCount}
            </span>
          </div>

          {/* Exact Curved Bezier Bead String SVG (Bottom-Left -> Top-Right!) */}
          <div className="relative flex-1 w-full flex items-center justify-center pointer-events-none">
            <svg
              viewBox="0 0 380 280"
              preserveAspectRatio="xMidYMid slice"
              className="w-full h-full max-w-[460px]"
            >
              <defs>
                <radialGradient id="goldBeadGrad" cx="34%" cy="28%" r="68%">
                  <stop offset="0%" stopColor="#fff7b8" />
                  <stop offset="42%" stopColor="#f7c12c" />
                  <stop offset="82%" stopColor="#c9850c" />
                  <stop offset="100%" stopColor="#8f5804" />
                </radialGradient>
                <filter id="beadDrop" x="-25%" y="-25%" width="150%" height="150%">
                  <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#000000" floodOpacity="0.42" />
                </filter>
              </defs>

              {/* Curved Cord */}
              <path
                d={`M ${P0.x} ${P0.y} Q ${P1.x} ${P1.y} ${P2.x} ${P2.y}`}
                fill="none"
                stroke="rgba(255,255,255,0.52)"
                strokeWidth="3.5"
                strokeLinecap="round"
              />

              {/* Lower-Left Stack (moves UP-RIGHT by 1 bead step on every tap to replace the gliding bead!) */}
              {LOWER_STACK_BASE.map((baseT, idx) => {
                const isGlidingTopBead = idx === LOWER_STACK_BASE.length - 1;
                const t = isGlidingTopBead
                  ? baseT + (UPPER_STACK_BASE[0] - baseT) * animProgress
                  : baseT + LOWER_STEP * animProgress;
                const pt = bezierPoint(t);
                return (
                  <circle
                    key={`lower-${idx}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={isGlidingTopBead && animProgress > 0 ? 22.5 : 21.5}
                    fill="url(#goldBeadGrad)"
                    filter="url(#beadDrop)"
                  />
                );
              })}

              {/* Upper-Right Stack (moves UP-RIGHT by 1 bead step simultaneously as the gliding bead arrives!) */}
              {UPPER_STACK_BASE.map((baseT, idx) => {
                const t = baseT + UPPER_STEP * animProgress;
                const pt = bezierPoint(t);
                return (
                  <circle
                    key={`upper-${idx}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={21.5}
                    fill="url(#goldBeadGrad)"
                    filter="url(#beadDrop)"
                  />
                );
              })}
            </svg>
          </div>

          {/* Bottom-Left Hand Hint (like reference screenshot) */}
          <div className="px-6 pb-4 flex items-center justify-start gap-2 text-xs text-[var(--w-tap-ink-muted)] font-bold pointer-events-none">
            <Hand size={18} />
            <span>اضغط للعد</span>
          </div>
        </div>
      ) : (
        /* ================= MODE 2: SCULPTED DIGITAL TASBEEH (Move + Resize + Rotate!) ================= */
        <div
          onClick={() => {
            if (!showTransformBar) handleTap();
          }}
          className="relative z-10 flex-1 w-full flex items-end justify-center pb-3 sm:pb-5 overflow-hidden cursor-pointer"
        >
          <div
            onPointerDown={handleDragPointerDown}
            onPointerMove={handleDragPointerMove}
            onPointerUp={handleDragPointerUp}
            onClick={(e) => {
              if (showTransformBar) e.stopPropagation();
            }}
            style={{
              transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale}) rotate(${transform.rotate}deg)`,
              touchAction: showTransformBar ? 'none' : 'manipulation',
            }}
            className={`relative w-[252px] sm:w-[274px] h-[318px] sm:h-[344px] flex items-center justify-center transition-shadow ${
              showTransformBar ? 'cursor-grab active:cursor-grabbing ring-2 ring-[var(--w-tap-gold-border)] rounded-[48px]' : ''
            }`}
          >
            {/* Contoured Ergonomic Pear Casing SVG */}
            <svg
              viewBox="0 0 280 350"
              className="absolute inset-0 w-full h-full drop-shadow-[0_18px_36px_rgba(0,0,0,0.5)] pointer-events-none"
              aria-hidden="true"
            >
              <path
                d="M140 8 C218 8 268 42 268 112 C268 158 242 182 238 228 C234 295 202 342 140 342 C78 342 46 295 42 228 C38 182 12 158 12 112 C12 42 62 8 140 8 Z"
                fill="#052A2C"
                stroke="#F5B727"
                strokeWidth="3.5"
              />
            </svg>

            <div className="relative z-10 w-full h-full flex flex-col items-center pt-5 pb-6 px-6">
              {/* Inner Sound & Vibrate Tactile LCD Pills */}
              <div className="flex items-center gap-4 mb-2" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setSoundEnabled((v) => !v)}
                  className={`w-10 h-6 rounded-full flex items-center justify-center shadow-sm cursor-pointer ${
                    soundEnabled ? 'bg-[var(--w-lcd-bg)] text-[var(--w-lcd-ink)]' : 'bg-[var(--w-lcd-bg)]/45 text-[var(--w-lcd-ink)]/70'
                  }`}
                >
                  {soundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                </button>
                <button
                  type="button"
                  onClick={() => setVibrateEnabled((v) => !v)}
                  className={`w-10 h-6 rounded-full flex items-center justify-center shadow-sm cursor-pointer ${
                    vibrateEnabled ? 'bg-[var(--w-lcd-bg)] text-[var(--w-lcd-ink)]' : 'bg-[var(--w-lcd-bg)]/45 text-[var(--w-lcd-ink)]/70'
                  }`}
                >
                  <Smartphone size={13} />
                </button>
              </div>

              {/* Black Bezel + LCD Screen */}
              <div className="w-[196px] sm:w-[214px] rounded-[20px] bg-[#041415] p-2.5 shadow-inner pointer-events-none">
                <div
                  className="rounded-[12px] px-3 py-2"
                  style={{ background: 'var(--w-lcd-bg)', color: 'var(--w-lcd-ink)' }}
                >
                  <div className="text-left font-mono text-4xl sm:text-5xl font-black tracking-widest leading-none">
                    {localCount}
                  </div>
                  <div className="mt-1.5 pt-1 border-t border-dashed border-black/35 flex items-center justify-between text-[11px] font-mono font-bold">
                    <span>{currentRoundCount}/{target}</span>
                    <span>جولات: {roundsCompleted}</span>
                  </div>
                </div>
              </div>

              {/* Reset & Minus Tactile Circular Buttons */}
              <div className="w-[176px] flex items-center justify-between mt-2.5" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={handleResetCount}
                  aria-label="تصفير العداد"
                  className="w-8 h-8 rounded-full bg-[var(--w-lcd-bg)] hover:opacity-90 text-[var(--w-lcd-ink)] shadow-md flex items-center justify-center cursor-pointer active:scale-90"
                >
                  <RotateCcw size={15} />
                </button>
                <button
                  type="button"
                  onClick={handleUndo}
                  aria-label="تراجع -1"
                  className="w-8 h-8 rounded-full bg-[var(--w-lcd-bg)] hover:opacity-90 text-[var(--w-lcd-ink)] shadow-md flex items-center justify-center cursor-pointer active:scale-90"
                >
                  <Minus size={15} />
                </button>
              </div>

              {/* Giant Golden 3D Dome Button */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!showTransformBar) handleTap();
                }}
                aria-label="عدّ تسبيحة"
                className={`-mt-1.5 w-[98px] h-[98px] sm:w-[108px] sm:h-[108px] rounded-full border-[3px] border-[#041415] shadow-[0_10px_24px_rgba(0,0,0,0.45)] cursor-pointer transition-transform duration-100 ${
                  tapPulse ? 'scale-95' : 'scale-100'
                }`}
                style={{
                  background:
                    'radial-gradient(circle at 38% 30%, #fef08a 0%, #f5c342 46%, #b88214 100%)',
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {isFullscreen && typeof document !== 'undefined'
        ? createPortal(tasbeehSurface, document.body)
        : tasbeehSurface}

      {/* Samsung-Style Half-Screen Bottom Sheet for Dhikr Playlist */}
      <WorshipBottomSheet
        open={playlistOpen}
        onClose={() => setPlaylistOpen(false)}
        title="قائمة أذكار السبحة"
        footer={
          <Button
            type="primary"
            block
            size="large"
            icon={<Plus size={16} />}
            onClick={() => {
              setPlaylistOpen(false);
              handleOpenAdd();
            }}
          >
            إضافة ذكر جديد للقائمة
          </Button>
        }
      >
        <div className="space-y-2 pt-2">
          {playlist.map((item, idx) => {
            const doneToday = wirdLogs
              .filter((l) => l.logDate === todayStr && l.wirdId === item.id)
              .reduce((s, l) => s + l.completedCount, 0);
            const isSelected = idx === safeIdx;
            const isDone = doneToday >= item.targetCount;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setCurrentIdx(idx);
                  setPlaylistOpen(false);
                }}
                className="w-full text-start rounded-2xl p-3.5 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                style={{
                  background: isSelected ? 'var(--w-emerald-soft)' : 'var(--w-surface-inset)',
                  border: `1px solid ${isSelected ? 'var(--w-emerald-border)' : 'var(--w-border)'}`,
                }}
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate" style={{ color: 'var(--w-text)' }}>
                    {item.title}
                  </div>
                  <div className="text-xs font-mono mt-0.5" style={{ color: 'var(--w-text-muted)' }}>
                    اليوم: {doneToday} / {item.targetCount} {isDone ? '(مكتمل)' : ''}
                  </div>
                </div>
                {isSelected && (
                  <span className="text-xs font-bold shrink-0" style={{ color: 'var(--w-emerald-ink)' }}>
                    نشط
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </WorshipBottomSheet>

      {/* Add Dhikr Bottom Sheet */}
      <WorshipBottomSheet
        open={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        title="إضافة ذكر جديد للسبحة"
        footer={
          <>
            <Button onClick={() => setAddSheetOpen(false)}>إلغاء</Button>
            <Button type="primary" onClick={handleSaveAdd}>
              إضافة
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
              نص الذكر
            </label>
            <Input
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onPressEnter={handleSaveAdd}
              placeholder="مثال: أستغفر الله العظيم الذي لا إله إلا هو وأتوب إليه"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
              الهدف (عدد المرات)
            </label>
            <InputNumber
              className="w-full"
              min={1}
              max={10000}
              value={draftTarget}
              onChange={(v) => setDraftTarget(v || 100)}
              onPressEnter={handleSaveAdd}
            />
          </div>
        </div>
      </WorshipBottomSheet>

      {/* Edit Current Dhikr Bottom Sheet */}
      <WorshipBottomSheet
        open={editSheetOpen}
        onClose={() => setEditSheetOpen(false)}
        title="تعديل الذكر والهدف"
        footer={
          <>
            <Button onClick={() => setEditSheetOpen(false)}>إلغاء</Button>
            <Button type="primary" onClick={handleSaveEdit}>
              حفظ التعديل
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
              نص الذكر
            </label>
            <Input
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onPressEnter={handleSaveEdit}
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--w-text-muted)' }}>
              الهدف
            </label>
            <InputNumber
              className="w-full"
              min={1}
              max={10000}
              value={draftTarget}
              onChange={(v) => setDraftTarget(v || 100)}
              onPressEnter={handleSaveEdit}
            />
          </div>
        </div>
      </WorshipBottomSheet>
    </>
  );
};
