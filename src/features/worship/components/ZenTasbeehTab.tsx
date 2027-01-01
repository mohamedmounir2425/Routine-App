import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Input, InputNumber, Slider, Switch, Tooltip, message } from 'antd';
import {
  ArrowRight,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Hash,
  ListMusic,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  MoreHorizontal,
  Move,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Options as ConfettiOptions } from 'canvas-confetti';
const fireConfetti = (opts?: ConfettiOptions) => { void import('canvas-confetti').then((m) => m.default(opts)).catch(() => {}); };
import {
  TASBEEH_SOUND_PROFILES,
  getTasbeehSoundProfile,
  setTasbeehSoundProfile,
  tasbeehAudio,
  type TasbeehSoundProfile,
} from '../tasbeeh/tasbeehAudio';
import { saveTodayTasbeehCount } from '../tasbeeh/tasbeehQueries';
import type { WirdLog, WirdTarget, WorshipSettings } from '../types';
import { IslamicPatternBg, TasbeehIcon } from './WorshipIcons';
import { WorshipBottomSheet } from './WorshipBottomSheet';
import { OledBatterySaverOverlay } from './OledBatterySaverOverlay';
import { triggerHaptic, useHapticsEnabled } from '../../../utils/haptics';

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
  onExitToToday?: () => void;
}

const PRAYER_COMPOUND_ID = 'wird_tasbeeh_prayer_33x3';

const PRAYER_COMPOUND_WIRD: WirdTarget = {
  id: PRAYER_COMPOUND_ID,
  seasonId: null,
  kind: 'tasbeeh',
  codeOrKey: 'prayer_33x3',
  title: 'تسبيح الصلاة (33×3 + تمام المائة)',
  timeSlot: 'anytime',
  scheduleScope: 'daily',
  targetCount: 100,
  minTarget: 33,
  sortOrder: 0,
  isActive: true,
};

const FALLBACK_PLAYLIST: WirdTarget[] = [
  PRAYER_COMPOUND_WIRD,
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

interface FloatingSpark {
  id: number;
  x: number;
  y: number;
  text: string;
  isMilestone: boolean;
}

function getPrayerCompoundStage(count: number): {
  phrase: string;
  shortPhrase: string;
  stageLabel: string;
  stageCount: number;
  stageTarget: number;
} {
  const pos = count % 100;
  if (pos < 33) {
    return {
      phrase: 'سُبْحَانَ اللَّهِ',
      shortPhrase: 'سبحان الله',
      stageLabel: '1 / 3 · التسبيح',
      stageCount: pos,
      stageTarget: 33,
    };
  }
  if (pos < 66) {
    return {
      phrase: 'الْحَمْدُ لِلَّهِ',
      shortPhrase: 'الحمد لله',
      stageLabel: '2 / 3 · التحميد',
      stageCount: pos - 33,
      stageTarget: 33,
    };
  }
  if (pos < 99) {
    return {
      phrase: 'اللَّهُ أَكْبَرُ',
      shortPhrase: 'الله أكبر',
      stageLabel: '3 / 3 · التكبير',
      stageCount: pos - 66,
      stageTarget: 33,
    };
  }
  return {
    phrase: 'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ',
    shortPhrase: 'لا إله إلا الله',
    stageLabel: 'تمام المائة',
    stageCount: 0,
    stageTarget: 1,
  };
}

function shortenDhikrForSpark(title: string): string {
  const words = title.trim().split(/\s+/);
  if (words.length <= 3) return title.trim();
  return words.slice(0, 3).join(' ');
}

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
  onExitToToday,
}) => {
  const playlist = useMemo(() => {
    if (tasbeehTargets.length === 0) return FALLBACK_PLAYLIST;
    const hasCompound = tasbeehTargets.some((w) => w.id === PRAYER_COMPOUND_ID);
    return hasCompound ? tasbeehTargets : [PRAYER_COMPOUND_WIRD, ...tasbeehTargets];
  }, [tasbeehTargets]);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [visualMode, setVisualMode] = useState<TasbeehVisualMode>('beads');
  const [isFullscreen, setIsFullscreen] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [soundProfile, setSoundProfileState] = useState<TasbeehSoundProfile>(() =>
    getTasbeehSoundProfile()
  );
  const [vibrateEnabled, setVibrateEnabled] = useHapticsEnabled();
  const [batterySaverMode, setBatterySaverMode] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [showTimerPill, setShowTimerPill] = useState(false);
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

  // Bottom Sheets, Completion Modal, Free Tasbeeh Mode, Floating Sparks & Gesture-Driven Drawer
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [drawerDragOffset, setDrawerDragOffset] = useState<number | null>(null);
  const [drawerDragMode, setDrawerDragMode] = useState<'opening' | 'closing' | null>(null);
  const swipeUpRef = useRef<{ x: number; y: number; startTime: number; active: boolean } | null>(null);
  const suppressTapAfterSwipeRef = useRef(false);

  const [freeMode, setFreeMode] = useState(false);
  const [freeTarget, setFreeTarget] = useState<number>(33); // 0 = unlimited
  const [freeRoundsGoal, setFreeRoundsGoal] = useState<number>(1); // 0 = unlimited
  const [freeCount, setFreeCount] = useState(0);
  const freeCountRef = useRef(0);

  const [sparks, setSparks] = useState<FloatingSpark[]>([]);
  const sparkIdRef = useRef(0);

  const [completionModalOpen, setCompletionModalOpen] = useState(false);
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
    // Automatically open in immersive fullscreen when entering from a specific dhikr
    setIsFullscreen(true);
  }, [initialWirdId, playlist]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  const flushPendingSaveRef = useRef<() => void>(() => {});

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      flushPendingSaveRef.current();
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
  const pendingSaveRef = useRef<{
    wirdId: string;
    nextCount: number;
    durationSec: number;
  } | null>(null);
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
      pendingSaveRef.current = { wirdId, nextCount, durationSec };
      saveTimerRef.current = window.setTimeout(() => {
        const payload = pendingSaveRef.current;
        pendingSaveRef.current = null;
        if (!payload) return;
        void onLogTasbeeh({
          wirdId: payload.wirdId,
          completedCount: payload.nextCount,
          durationSeconds: payload.durationSec,
          operationId: `tasbeeh_${payload.wirdId}_${todayStr}`,
        });
      }, 180);
    },
    [onLogTasbeeh, todayStr]
  );

  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const payload = pendingSaveRef.current;
    pendingSaveRef.current = null;
    if (payload) {
      void onLogTasbeeh({
        wirdId: payload.wirdId,
        completedCount: payload.nextCount,
        durationSeconds: payload.durationSec,
        operationId: `tasbeeh_${payload.wirdId}_${todayStr}`,
      });
    }
  }, [onLogTasbeeh, todayStr]);
  flushPendingSaveRef.current = flushPendingSave;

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

  const isCompoundPrayer = !freeMode && activeDhikr.id === PRAYER_COMPOUND_ID;
  const effectiveCount = freeMode ? freeCount : localCount;
  const target = freeMode
    ? freeTarget > 0
      ? freeTarget
      : 33
    : Math.max(1, activeDhikr.targetCount);
  const totalFreeGoal = freeMode && freeTarget > 0 && freeRoundsGoal > 0 ? freeTarget * freeRoundsGoal : 0;
  const roundsCompleted = freeMode && freeTarget === 0 ? 0 : Math.floor(effectiveCount / target);
  const currentRoundCount =
    freeMode && freeTarget === 0
      ? effectiveCount
      : effectiveCount % target === 0 && effectiveCount > 0
        ? target
        : effectiveCount % target;
  const compoundStage = isCompoundPrayer ? getPrayerCompoundStage(localCount) : null;

  const spawnFloatingSpark = useCallback(
    (x: number, y: number, text: string, isMilestone: boolean) => {
      const id = ++sparkIdRef.current;
      setSparks((prev) => [...prev.slice(-10), { id, x, y, text, isMilestone }]);
      window.setTimeout(() => {
        setSparks((prev) => prev.filter((sp) => sp.id !== id));
      }, 900);
    },
    []
  );

  const handleTap = useCallback(
    (e?: React.MouseEvent | React.KeyboardEvent) => {
      if (suppressTapAfterSwipeRef.current) {
        suppressTapAfterSwipeRef.current = false;
        return;
      }
      if (!timerRunning) setTimerRunning(true);

      let tapX = typeof window !== 'undefined' ? window.innerWidth / 2 : 180;
      let tapY = typeof window !== 'undefined' ? window.innerHeight * 0.56 : 320;
      if (e && 'clientX' in e && e.clientX > 0 && e.clientY > 0) {
        tapX = e.clientX;
        tapY = e.clientY;
      }

      if (freeMode) {
        const next = freeCountRef.current + 1;
        freeCountRef.current = next;
        setFreeCount(next);

        setTapPulse(true);
        window.setTimeout(() => setTapPulse(false), 120);
        if (visualMode === 'beads' && !batterySaverMode) triggerBeadAnimation();

        const isMilestone = freeTarget > 0 && next % freeTarget === 0;
        const isThirtyThree = next % 33 === 0;
        if (!batterySaverMode) {
          spawnFloatingSpark(tapX, tapY, isMilestone ? `${next} ✦` : '+1', isMilestone);
        }

        if (vibrateEnabled) {
          if (isMilestone) triggerHaptic([55, 45, 85]);
          else if (isThirtyThree) triggerHaptic([24, 30, 24]);
          else triggerHaptic(10);
        }

        if (totalFreeGoal > 0 && next === totalFreeGoal) {
          if (soundEnabled) tasbeehAudio.playCompletionHarmony();
          if (!batterySaverMode) {
            try {
              fireConfetti({ particleCount: 45, spread: 55, origin: { y: 0.65 } });
            } catch {
              // ignore non-critical confetti failure
            }
            setCompletionModalOpen(true);
          }
        } else if (isMilestone && soundEnabled) {
          tasbeehAudio.playWitnessMilestone();
        } else if (soundEnabled) {
          tasbeehAudio.playBeadTap(soundProfile);
        }
        return;
      }

      const prevCount = localCountRef.current;
      const next = prevCount + 1;
      localCountRef.current = next;
      setLocalCount(next);

      setTapPulse(true);
      window.setTimeout(() => setTapPulse(false), 120);
      if (visualMode === 'beads' && !batterySaverMode) {
        triggerBeadAnimation();
      }

      const stageBeforeTap = isCompoundPrayer ? getPrayerCompoundStage(prevCount) : null;
      const isMilestone =
        next % target === 0 || (isCompoundPrayer && (next === 33 || next === 66 || next === 99));
      const sparkText = isMilestone
        ? `${next} ✦`
        : stageBeforeTap
          ? stageBeforeTap.shortPhrase
          : shortenDhikrForSpark(activeDhikr.title);
      if (!batterySaverMode) {
        spawnFloatingSpark(tapX, tapY, sparkText, isMilestone);
      }

      saveTodayTasbeehCount(totalTodayAll + 1);

      const vibrateEvery = Math.max(1, settings.tasbeehVibrateEvery || 33);
      if (vibrateEnabled) {
        if (next % target === 0) {
          triggerHaptic([55, 45, 85]);
        } else if (next % vibrateEvery === 0) {
          triggerHaptic([24, 30, 24]);
        } else {
          triggerHaptic(10);
        }
      }

      if (next % target === 0) {
        if (soundEnabled) {
          tasbeehAudio.playCompletionHarmony();
        }
        if (!batterySaverMode) {
          try {
            fireConfetti({ particleCount: 45, spread: 55, origin: { y: 0.65 } });
          } catch {
            // ignore
          }
        }
        if (activeDhikr.id !== PRAYER_COMPOUND_ID) {
          void onLogTasbeeh({
            wirdId: activeDhikr.id,
            completedCount: next,
            durationSeconds: timerSeconds,
            operationId: `tasbeeh_${activeDhikr.id}_${todayStr}`,
          });
        }

        if (next === target && !batterySaverMode) {
          setCompletionModalOpen(true);
        }
      } else {
        if (isCompoundPrayer && (next === 33 || next === 66 || next === 99) && soundEnabled) {
          tasbeehAudio.playWitnessMilestone();
        } else if (soundEnabled) {
          tasbeehAudio.playBeadTap(soundProfile);
        }
        if (activeDhikr.id !== PRAYER_COMPOUND_ID) {
          persistCount(activeDhikr.id, next, timerSeconds);
        }
      }
    },
    [
      freeMode,
      freeTarget,
      totalFreeGoal,
      isCompoundPrayer,
      timerRunning,
      visualMode,
      batterySaverMode,
      soundProfile,
      triggerBeadAnimation,
      spawnFloatingSpark,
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
      persistCount,
    ]
  );

  const handleUndo = () => {
    if (freeMode) {
      if (freeCountRef.current <= 0) return;
      const next = freeCountRef.current - 1;
      freeCountRef.current = next;
      setFreeCount(next);
      return;
    }
    if (localCountRef.current <= 0) return;
    const next = localCountRef.current - 1;
    localCountRef.current = next;
    setLocalCount(next);
    if (activeDhikr.id !== PRAYER_COMPOUND_ID) {
      persistCount(activeDhikr.id, next, timerSeconds);
    }
  };

  const handleResetCount = () => {
    if (freeMode) {
      freeCountRef.current = 0;
      setFreeCount(0);
      return;
    }
    localCountRef.current = 0;
    setLocalCount(0);
    if (activeDhikr.id !== PRAYER_COMPOUND_ID) {
      void onLogTasbeeh({
        wirdId: activeDhikr.id,
        completedCount: 0,
        durationSeconds: timerSeconds,
        operationId: `tasbeeh_${activeDhikr.id}_${todayStr}`,
      });
    }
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

  // Pull-down sheet exit state (fullscreen -> Today)
  const [exitPullY, setExitPullY] = useState(0);
  const [isExitPulling, setIsExitPulling] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const exitPullRef = useRef<{ x: number; y: number; locked: boolean | null } | null>(null);
  const exitPullYRef = useRef(0);

  const handleExitToToday = useCallback(() => {
    flushPendingSave();
    triggerHaptic(12);
    if (onExitToToday) {
      onExitToToday();
    } else {
      void handleToggleFullscreen();
    }
  }, [flushPendingSave, onExitToToday]);

  const handleTopPullTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isFullscreen || !onExitToToday || e.touches.length !== 1) return;
    e.stopPropagation();
    exitPullRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      locked: null,
    };
  };

  const handleTopPullTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = exitPullRef.current;
    if (!start || e.touches.length !== 1) return;
    e.stopPropagation();
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;

    if (start.locked === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      start.locked = dy > 8 && dy > Math.abs(dx) * 1.2;
      if (start.locked) {
        setIsExitPulling(true);
      } else {
        exitPullRef.current = null;
        return;
      }
    }

    if (start.locked) {
      const pull = Math.max(0, Math.min(220, dy));
      exitPullYRef.current = pull;
      setExitPullY(pull);
    }
  };

  const handleTopPullTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!exitPullRef.current) return;
    e.stopPropagation();
    const wasLocked = exitPullRef.current.locked === true;
    const pulled = exitPullYRef.current;
    exitPullRef.current = null;
    exitPullYRef.current = 0;
    setIsExitPulling(false);

    if (wasLocked) {
      suppressTapAfterSwipeRef.current = true;
      if (pulled >= 78) {
        setIsExiting(true);
        triggerHaptic(14);
        window.setTimeout(() => {
          handleExitToToday();
        }, 180);
      } else {
        setExitPullY(0);
      }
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

  const handleSelectSoundProfile = (profile: TasbeehSoundProfile) => {
    setSoundProfileState(profile);
    setTasbeehSoundProfile(profile);
    setSoundEnabled(true);
    tasbeehAudio.playBeadTap(profile);
  };

  // Minimal Bottom Floating Glass Dock (4 essential controls + center swipe handle + More ⋯)
  const bottomFloatingDock = (
    <div
      className="relative z-20 px-4 pb-2.5 pt-1 flex justify-center shrink-0"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="w-full max-w-sm flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-2xl backdrop-blur-md"
        style={{
          backgroundColor: 'rgba(6, 12, 8, 0.42)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
        }}
      >
        {/* Left Pair: Undo -1 & Reset */}
        <div className="flex items-center gap-1">
          <Tooltip title="تراجع -1">
            <button
              type="button"
              onClick={handleUndo}
              aria-label="تراجع -1"
              className="w-9 h-9 rounded-xl hover:bg-white/10 flex items-center justify-center text-white/85 cursor-pointer transition-colors active:scale-90"
            >
              <Minus size={16} strokeWidth={1.85} />
            </button>
          </Tooltip>

          <Tooltip title="تصفير العداد">
            <button
              type="button"
              onClick={handleResetCount}
              aria-label="تصفير العداد"
              className="w-9 h-9 rounded-xl hover:bg-white/10 flex items-center justify-center text-white/80 cursor-pointer transition-colors active:scale-90"
            >
              <RotateCcw size={15} strokeWidth={1.85} />
            </button>
          </Tooltip>
        </div>

        {/* Center Swipe-Up / Playlist Pill */}
        <button
          type="button"
          onClick={() => setPlaylistOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 px-3.5 py-1 rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
        >
          <span className="w-6 h-1 rounded-full bg-white/40" />
          <span className="text-[11px] font-bold text-white/85">الأذكار</span>
        </button>

        {/* Right Pair: Sound Quick Toggle & More ⋯ */}
        <div className="flex items-center gap-1">
          <Tooltip title={soundEnabled ? 'كتم صوت النقرة' : 'تفعيل صوت النقرة'}>
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) tasbeehAudio.playBeadTap(soundProfile);
              }}
              aria-label={soundEnabled ? 'كتم الصوت' : 'تفعيل الصوت'}
              className="w-9 h-9 rounded-xl hover:bg-white/10 flex items-center justify-center cursor-pointer transition-colors active:scale-90"
              style={{ color: soundEnabled ? '#ecd086' : 'rgba(255,255,255,0.4)' }}
            >
              {soundEnabled ? (
                <Volume2 size={16} strokeWidth={1.85} />
              ) : (
                <VolumeX size={16} strokeWidth={1.85} />
              )}
            </button>
          </Tooltip>

          <Tooltip title="المزيد من الأدوات والنغمات">
            <button
              type="button"
              onClick={() => setMoreSheetOpen(true)}
              aria-label="المزيد من الأدوات"
              className="w-9 h-9 rounded-xl hover:bg-white/10 flex items-center justify-center text-white/85 cursor-pointer transition-colors active:scale-90"
            >
              <MoreHorizontal size={17} strokeWidth={1.85} />
            </button>
          </Tooltip>
        </div>
      </div>
    </div>
  );

  const drawerHeight = 440;

  const tasbeehSurface = (
    <div
      dir="rtl"
      onTouchStart={(e) => {
        if (e.touches.length !== 1 || completionModalOpen || playlistOpen) return;
        swipeUpRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          startTime: Date.now(),
          active: false,
        };
      }}
      onTouchMove={(e) => {
        if (!swipeUpRef.current || e.touches.length !== 1 || completionModalOpen || playlistOpen) return;
        const dx = Math.abs(e.touches[0].clientX - swipeUpRef.current.x);
        const dy = swipeUpRef.current.y - e.touches[0].clientY;
        if (!swipeUpRef.current.active) {
          if (dy > 16 && dy > dx * 1.25) {
            swipeUpRef.current.active = true;
            setDrawerDragMode('opening');
          } else if (dx > 20) {
            swipeUpRef.current = null;
            return;
          }
        }
        if (swipeUpRef.current?.active) {
          const clamped = Math.max(0, Math.min(drawerHeight, dy));
          setDrawerDragOffset(drawerHeight - clamped);
        }
      }}
      onTouchEnd={() => {
        if (!swipeUpRef.current) return;
        const wasActive = swipeUpRef.current.active;
        const elapsed = Math.max(1, Date.now() - swipeUpRef.current.startTime);
        swipeUpRef.current = null;
        if (wasActive) {
          suppressTapAfterSwipeRef.current = true;
          const pulled = drawerHeight - (drawerDragOffset ?? drawerHeight);
          const velocity = pulled / elapsed;
          if (pulled > drawerHeight * 0.22 || velocity > 0.45) {
            setPlaylistOpen(true);
          }
          setDrawerDragOffset(null);
          setDrawerDragMode(null);
        }
      }}
      onTouchCancel={() => {
        swipeUpRef.current = null;
        setDrawerDragOffset(null);
        setDrawerDragMode(null);
      }}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[2000] worship-zen-fullscreen h-[100dvh] w-screen flex flex-col overflow-hidden select-none pt-[max(10px,env(safe-area-inset-top))] pb-[max(10px,env(safe-area-inset-bottom))]'
          : 'relative rounded-[24px] overflow-hidden worship-tap-surface border border-white/10 h-[calc(100dvh-148px)] sm:h-[calc(100dvh-155px)] min-h-[500px] max-h-[780px] flex flex-col select-none shadow-lg'
      }
      style={{
        color: '#f8fafc',
        transform: isExiting
          ? 'translate3d(0, 100%, 0)'
          : exitPullY > 0
            ? `translate3d(0, ${exitPullY}px, 0) scale(${1 - Math.min(0.035, exitPullY / 3200)})`
            : undefined,
        borderRadius:
          isExiting || exitPullY > 0
            ? `${Math.min(28, Math.round(exitPullY * 0.35))}px`
            : undefined,
        transition: isExitPulling
          ? 'none'
          : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 200ms ease',
      }}
    >
      <IslamicPatternBg />

      {/* Top Pull-Down Handle + Clean Single-Row Sanctuary Header (Zero Clutter) */}
      <div
        onTouchStart={handleTopPullTouchStart}
        onTouchMove={handleTopPullTouchMove}
        onTouchEnd={handleTopPullTouchEnd}
        onTouchCancel={handleTopPullTouchEnd}
        className="relative z-20 shrink-0"
      >
        {isFullscreen && onExitToToday && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex justify-center pt-1 pb-0.5 cursor-grab active:cursor-grabbing"
            title="اسحب للأسفل للعودة لـ يومي"
          >
            <span className="w-11 h-1 rounded-full bg-white/30" />
          </div>
        )}

      {/* 1. CLEAN SINGLE-ROW SANCTUARY GLASS HEADER (Zero visual clutter) */}
      <div className="flex items-center justify-between gap-2 px-3.5 pt-2 sm:px-5 sm:pt-3">
        {/* Right: Direct Exit to Today (in Fullscreen) + Harmonious Dark-Glass Beads/Digital Switch */}
        <div className="flex items-center gap-1.5">
          <Tooltip
            title={
              isFullscreen && onExitToToday
                ? 'العودة لـ يومي'
                : isFullscreen
                  ? 'تصغير الشاشة'
                  : 'ملء الشاشة'
            }
          >
            <button
              type="button"
              onClick={isFullscreen && onExitToToday ? handleExitToToday : handleToggleFullscreen}
              aria-label={
                isFullscreen && onExitToToday
                  ? 'العودة لـ يومي'
                  : isFullscreen
                    ? 'تصغير الشاشة'
                    : 'ملء الشاشة'
              }
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white/85 cursor-pointer transition-colors hover:bg-white/15"
              style={{
                backgroundColor: 'rgba(0, 0, 0, 0.28)',
                border: '1px solid rgba(255, 255, 255, 0.13)',
              }}
            >
              {isFullscreen && onExitToToday ? (
                <ArrowRight size={16} strokeWidth={1.9} />
              ) : isFullscreen ? (
                <Minimize2 size={15} strokeWidth={1.8} />
              ) : (
                <Maximize2 size={15} strokeWidth={1.8} />
              )}
            </button>
          </Tooltip>

          <div
            className="flex items-center p-0.5 rounded-xl"
            style={{
              backgroundColor: 'rgba(0, 0, 0, 0.28)',
              border: '1px solid rgba(255, 255, 255, 0.13)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                setVisualMode('beads');
                setShowTransformBar(false);
              }}
              className="h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-all"
              style={
                visualMode === 'beads'
                  ? {
                      backgroundColor: 'rgba(124, 160, 79, 0.32)',
                      border: '1px solid rgba(124, 160, 79, 0.55)',
                      color: '#f8fafc',
                    }
                  : {
                      backgroundColor: 'transparent',
                      border: '1px solid transparent',
                      color: 'rgba(248, 250, 252, 0.65)',
                    }
              }
            >
              <TasbeehIcon size={13} />
              <span>خرز</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setVisualMode('digital');
                setShowTransformBar(false);
              }}
              className="h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-all"
              style={
                visualMode === 'digital'
                  ? {
                      backgroundColor: 'rgba(124, 160, 79, 0.32)',
                      border: '1px solid rgba(124, 160, 79, 0.55)',
                      color: '#f8fafc',
                    }
                  : {
                      backgroundColor: 'transparent',
                      border: '1px solid transparent',
                      color: 'rgba(248, 250, 252, 0.65)',
                    }
              }
            >
              <Hash size={13} />
              <span>رقمية</span>
            </button>
          </div>
        </div>

        {/* Center: Quick Free Tasbeeh Pill (plus optional subtle timer only if shown) */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFreeMode((v) => !v)}
            className="h-9 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all"
            style={
              freeMode
                ? {
                    backgroundColor: 'rgba(212, 173, 84, 0.24)',
                    border: '1px solid rgba(212, 173, 84, 0.52)',
                    color: '#ecd086',
                  }
                : {
                    backgroundColor: 'rgba(0, 0, 0, 0.28)',
                    border: '1px solid rgba(255, 255, 255, 0.13)',
                    color: 'rgba(248, 250, 252, 0.85)',
                  }
            }
          >
            <span>سبحة حرة</span>
          </button>

          {showTimerPill && (
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className="h-9 px-2.5 rounded-xl font-mono text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: 'rgba(0, 0, 0, 0.28)',
                border: '1px solid rgba(255, 255, 255, 0.13)',
                color: '#ecd086',
              }}
            >
              {timerRunning ? <Pause size={12} /> : <Play size={12} />}
              <span>
                {minutes}:{seconds}
              </span>
            </button>
          )}
        </div>

        {/* Left: OLED Battery Saver Mode (🌙) + Playlist Button */}
        <div className="flex items-center gap-1.5">
          <Tooltip title="وضع توفير البطارية (شاشة سوداء للتسبيح بدون نظر)">
            <button
              type="button"
              onClick={() => setBatterySaverMode(true)}
              aria-label="وضع توفير البطارية"
              className="h-9 px-2.5 rounded-xl flex items-center gap-1 text-xs font-bold cursor-pointer transition-all hover:bg-white/15"
              style={{
                backgroundColor: 'rgba(212, 173, 84, 0.16)',
                border: '1px solid rgba(212, 173, 84, 0.38)',
                color: '#ecd086',
              }}
            >
              <Moon size={14} strokeWidth={1.85} />
              <span className="hidden sm:inline">توفير البطارية</span>
            </button>
          </Tooltip>

          <Tooltip title="قائمة الأذكار">
            <button
              type="button"
              onClick={() => setPlaylistOpen(true)}
              aria-label="قائمة الأذكار"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white/85 cursor-pointer transition-colors hover:bg-white/15"
              style={{
                backgroundColor: 'rgba(0, 0, 0, 0.28)',
                border: '1px solid rgba(255, 255, 255, 0.13)',
              }}
            >
              <ListMusic size={16} strokeWidth={1.8} />
            </button>
          </Tooltip>
        </div>
      </div>
      </div>

      {/* 2. DHIKR TITLE OR FREE TASBEEH SELECTOR + SUBTLE INTEGRATED COUNTER LINE */}
      {freeMode ? (
        <div className="relative z-20 px-4 pt-3 flex flex-col items-center gap-2 shrink-0">
          <div
            className="w-full max-w-sm flex items-center justify-between gap-2 px-3 py-1.5 rounded-2xl backdrop-blur-md"
            style={{
              backgroundColor: 'rgba(0, 0, 0, 0.26)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
            }}
          >
            <div className="flex items-center gap-1">
              <span className="text-[11px] font-bold text-white/60 ml-0.5">العدد</span>
              {[33, 99, 100, 0].map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setFreeTarget(opt);
                    freeCountRef.current = 0;
                    setFreeCount(0);
                  }}
                  className="h-7 px-2 rounded-lg text-xs font-mono font-bold cursor-pointer transition-all"
                  style={
                    freeTarget === opt
                      ? {
                          backgroundColor: 'rgba(212, 173, 84, 0.24)',
                          border: '1px solid rgba(212, 173, 84, 0.5)',
                          color: '#ecd086',
                        }
                      : {
                          backgroundColor: 'transparent',
                          border: '1px solid transparent',
                          color: 'rgba(255,255,255,0.72)',
                        }
                  }
                >
                  {opt === 0 ? '∞' : opt}
                </button>
              ))}
            </div>

            {freeTarget > 0 && (
              <div className="flex items-center gap-1 pr-2 border-r border-white/10">
                <span className="text-[11px] font-bold text-white/60 ml-0.5">جولات</span>
                {[1, 3, 0].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setFreeRoundsGoal(r);
                      freeCountRef.current = 0;
                      setFreeCount(0);
                    }}
                    className="h-7 px-2 rounded-lg text-xs font-mono font-bold cursor-pointer transition-all"
                    style={
                      freeRoundsGoal === r
                        ? {
                            backgroundColor: 'rgba(124, 160, 79, 0.28)',
                            border: '1px solid rgba(124, 160, 79, 0.55)',
                            color: '#d4e8b8',
                          }
                        : {
                            backgroundColor: 'transparent',
                            border: '1px solid transparent',
                            color: 'rgba(255,255,255,0.72)',
                          }
                    }
                  >
                    {r === 0 ? '∞' : r}
                  </button>
                ))}
              </div>
            )}
          </div>

          {visualMode === 'beads' && (
            <div className="text-xs font-bold text-white/70 flex items-center gap-2.5">
              <span>
                العد: <strong className="font-mono text-amber-300">{freeTarget === 0 ? effectiveCount : `${currentRoundCount}/${target}`}</strong>
              </span>
              {freeTarget > 0 && (
                <>
                  <span className="opacity-30">·</span>
                  <span>
                    الجولات: <strong className="font-mono text-white/90">{roundsCompleted}</strong>
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="relative z-20 flex flex-col items-center px-3.5 sm:px-6 pt-3 shrink-0 gap-1.5">
          {compoundStage && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-400/15 border border-amber-400/35 text-amber-200">
              {compoundStage.stageLabel} ({compoundStage.stageCount}/{compoundStage.stageTarget})
            </span>
          )}
          <div className="w-full max-w-lg flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => setCurrentIdx((i) => (i > 0 ? i - 1 : playlist.length - 1))}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white cursor-pointer shrink-0 transition-colors active:scale-95"
              aria-label="الذكر السابق"
            >
              <ChevronRight size={18} />
            </button>

            <h2 className="dhikr-text text-lg sm:text-2xl font-black text-white leading-snug text-center px-2 line-clamp-2 m-0">
              {compoundStage ? compoundStage.phrase : activeDhikr.title}
            </h2>

            <button
              type="button"
              onClick={() => setCurrentIdx((i) => (i + 1) % playlist.length)}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white cursor-pointer shrink-0 transition-colors active:scale-95"
              aria-label="الذكر التالي"
            >
              <ChevronLeft size={18} />
            </button>
          </div>

          {visualMode === 'beads' && (
            <div className="text-xs font-bold text-white/70 flex items-center gap-2.5">
              <span>
                العد: <strong className="font-mono text-amber-300">{currentRoundCount} / {target}</strong>
              </span>
              <span className="opacity-30">·</span>
              <span>
                الجولات: <strong className="font-mono text-white/90">{roundsCompleted}</strong>
              </span>
            </div>
          )}
        </div>
      )}

      {/* DIGITAL TRANSFORM CONTROLS PANEL (Move / Resize / Rotate) */}
      {visualMode === 'digital' && showTransformBar && (
        <div className="relative z-30 mx-4 mt-1.5 px-3.5 py-2 rounded-2xl bg-black/55 border border-white/15 backdrop-blur-md space-y-1.5 text-[11px] shrink-0">
          <div className="flex items-center justify-between">
            <span className="font-bold text-amber-200 flex items-center gap-1">
              <Move size={12} />
              <span>اسحب السبحة بإصبعك للتحريك، أو اضبط الحجم والميل</span>
            </span>
            <button
              type="button"
              onClick={() => setTransform(DEFAULT_TRANSFORM)}
              className="text-emerald-300 font-bold underline cursor-pointer"
            >
              إعادة الضبط
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 items-center">
            <div className="flex items-center gap-2">
              <span className="text-white/75 shrink-0">الحجم</span>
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
              <span className="text-white/75 shrink-0">الميل</span>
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
          onClick={(e) => handleTap(e)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              handleTap(e);
            }
          }}
          aria-label={`اضغط للعدّ: ${effectiveCount} من ${target}`}
          className="relative z-10 flex-1 w-full cursor-pointer overflow-hidden flex flex-col justify-between"
        >
          {/* Large Digital Counter (top-right like reference screenshot) */}
          <div className="px-7 pt-3 flex justify-end pointer-events-none">
            <span
              className={`font-mono text-5xl sm:text-6xl font-black tracking-wider text-white transition-transform duration-100 ${
                tapPulse ? 'scale-110 text-amber-200' : 'scale-100'
              }`}
            >
              {effectiveCount}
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
                <radialGradient id="witnessBeadGrad" cx="34%" cy="28%" r="68%">
                  <stop offset="0%" stopColor="#d1fae5" />
                  <stop offset="40%" stopColor="#7ca04f" />
                  <stop offset="82%" stopColor="#3f5721" />
                  <stop offset="100%" stopColor="#1e2d10" />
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

              {/* Lower-Left Stack: exact remaining beads for small targets (<=11) OR witness divider every 33rd bead */}
              {LOWER_STACK_BASE.map((baseT, idx) => {
                const rankFromTop = LOWER_STACK_BASE.length - 1 - idx;
                const remaining = Math.max(0, target - effectiveCount);
                if (!freeMode && target <= 11 && rankFromTop >= remaining) return null;

                const isGlidingTopBead = idx === LOWER_STACK_BASE.length - 1;
                const beadNumber = effectiveCount + rankFromTop + 1;
                const isWitnessBead =
                  target > 11 && (beadNumber % 33 === 0 || (!freeMode && beadNumber === target));

                const t = isGlidingTopBead
                  ? baseT + (UPPER_STACK_BASE[0] - baseT) * animProgress
                  : baseT + LOWER_STEP * animProgress;
                const pt = bezierPoint(t);
                return (
                  <g key={`lower-${idx}`}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isGlidingTopBead && animProgress > 0 ? 22.5 : isWitnessBead ? 23 : 21.5}
                      fill={isWitnessBead ? 'url(#witnessBeadGrad)' : 'url(#goldBeadGrad)'}
                      stroke={isWitnessBead ? '#fcd34d' : 'none'}
                      strokeWidth={isWitnessBead ? 2 : 0}
                      filter="url(#beadDrop)"
                    />
                  </g>
                );
              })}

              {/* Upper-Right Stack: ZERO beads at count 0, grows 1 -> 2 -> 3 as beads cross over! */}
              {UPPER_STACK_BASE.map((baseT, idx) => {
                if (idx >= effectiveCount) return null;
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

          {/* Clean Unified Bottom Glass Dock */}
          {bottomFloatingDock}
        </div>
      ) : (
        /* ================= MODE 2: SCULPTED DIGITAL TASBEEH (Move + Resize + Rotate!) ================= */
        <div
          onClick={() => {
            if (!showTransformBar) handleTap();
          }}
          className="relative z-10 flex-1 w-full flex flex-col items-center justify-end pb-1 overflow-hidden cursor-pointer"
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
              showTransformBar ? 'cursor-grab active:cursor-grabbing ring-2 ring-amber-400/60 rounded-[48px]' : ''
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
              {/* Inner Sound & Vibrate White Pills */}
              <div className="flex items-center gap-4 mb-2" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setSoundEnabled((v) => !v)}
                  className={`w-10 h-6 rounded-full flex items-center justify-center shadow-sm cursor-pointer ${
                    soundEnabled ? 'bg-white text-[#052A2C]' : 'bg-white/40 text-slate-600'
                  }`}
                >
                  {soundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                </button>
                <button
                  type="button"
                  onClick={() => setVibrateEnabled(!vibrateEnabled)}
                  className={`w-10 h-6 rounded-full flex items-center justify-center shadow-sm cursor-pointer ${
                    vibrateEnabled ? 'bg-white text-orange-600' : 'bg-white/40 text-slate-600'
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

              {/* Reset & Minus White Circular Buttons */}
              <div className="w-[176px] flex items-center justify-between mt-2.5" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={handleResetCount}
                  aria-label="تصفير العداد"
                  className="w-8 h-8 rounded-full bg-white/95 hover:bg-white text-[#052A2C] shadow-md flex items-center justify-center cursor-pointer active:scale-90"
                >
                  <RotateCcw size={15} />
                </button>
                <button
                  type="button"
                  onClick={handleUndo}
                  aria-label="تراجع -1"
                  className="w-8 h-8 rounded-full bg-white/95 hover:bg-white text-[#052A2C] shadow-md flex items-center justify-center cursor-pointer active:scale-90"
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

          {/* Clean Unified Bottom Glass Dock in Digital Mode too */}
          <div className="w-full mt-2">{bottomFloatingDock}</div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {isFullscreen && typeof document !== 'undefined'
        ? createPortal(tasbeehSurface, document.body)
        : tasbeehSurface}

      {/* Floating Dhikr Sparks (rises smoothly from exact tap coordinates) */}
      {sparks.length > 0 &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[2400] pointer-events-none overflow-hidden" dir="rtl">
            {sparks.map((sp) => (
              <span
                key={sp.id}
                className="worship-dhikr-spark fixed font-tajawal font-black whitespace-nowrap select-none"
                style={{
                  left: `${sp.x}px`,
                  top: `${sp.y - 16}px`,
                  fontSize: sp.isMilestone ? '1.25rem' : '0.98rem',
                  color: sp.isMilestone ? '#fde68a' : '#ecd086',
                }}
              >
                {sp.text}
              </span>
            ))}
          </div>,
          document.body
        )}

      {/* Interactive Gesture-Driven Half-Screen Dhikr Playlist Drawer (60fps finger-tracking like Gemini) */}
      {(playlistOpen || drawerDragMode !== null) &&
        typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const currentTranslateY =
              drawerDragOffset !== null ? drawerDragOffset : playlistOpen ? 0 : drawerHeight;
            const openRatio = Math.max(0, Math.min(1, 1 - currentTranslateY / drawerHeight));
            const isDragging = drawerDragOffset !== null;

            return (
              <div
                dir="rtl"
                className="fixed inset-0 z-[2500] flex items-end justify-center font-tajawal"
                style={{
                  backgroundColor: `rgba(0, 0, 0, ${0.58 * openRatio})`,
                  backdropFilter: openRatio > 0.05 ? `blur(${Math.round(8 * openRatio)}px)` : 'none',
                  transition: isDragging ? 'none' : 'background-color 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                onClick={() => {
                  setPlaylistOpen(false);
                  setDrawerDragOffset(null);
                  setDrawerDragMode(null);
                }}
              >
                <div
                  className="w-full max-w-lg rounded-t-[28px] shadow-2xl border-t flex flex-col overflow-hidden"
                  style={{
                    maxHeight: `${drawerHeight}px`,
                    backgroundColor: 'var(--w-sheet-bg)',
                    borderColor: 'var(--w-border-strong)',
                    color: 'var(--w-text)',
                    transform: `translateY(${currentTranslateY}px)`,
                    transition: isDragging ? 'none' : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
                    paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
                  }}
                  onClick={(e) => e.stopPropagation()}
                  onTouchStart={(e) => {
                    if (e.touches.length !== 1) return;
                    swipeUpRef.current = {
                      x: e.touches[0].clientX,
                      y: e.touches[0].clientY,
                      startTime: Date.now(),
                      active: false,
                    };
                  }}
                  onTouchMove={(e) => {
                    if (!swipeUpRef.current || e.touches.length !== 1) return;
                    const dyDown = e.touches[0].clientY - swipeUpRef.current.y;
                    if (dyDown > 10) {
                      swipeUpRef.current.active = true;
                      setDrawerDragMode('closing');
                      setDrawerDragOffset(Math.min(drawerHeight, dyDown));
                    }
                  }}
                  onTouchEnd={() => {
                    if (!swipeUpRef.current) return;
                    const wasActive = swipeUpRef.current.active;
                    const elapsed = Math.max(1, Date.now() - swipeUpRef.current.startTime);
                    swipeUpRef.current = null;
                    if (wasActive) {
                      const offset = drawerDragOffset ?? 0;
                      const velocity = offset / elapsed;
                      if (offset > drawerHeight * 0.22 || velocity > 0.45) {
                        setPlaylistOpen(false);
                      }
                      setDrawerDragOffset(null);
                      setDrawerDragMode(null);
                    }
                  }}
                >
                  {/* Drag Handle + Header */}
                  <div className="pt-2.5 pb-2 px-5 flex flex-col items-center gap-2 border-b" style={{ borderColor: 'var(--w-border)' }}>
                    <span className="w-10 h-1.5 rounded-full opacity-35" style={{ backgroundColor: 'var(--w-text)' }} />
                    <div className="w-full flex items-center justify-between">
                      <h3 className="text-sm font-black m-0" style={{ color: 'var(--w-text)' }}>
                        قائمة أذكار السبحة
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setPlaylistOpen(false);
                          setFreeMode((v) => !v);
                        }}
                        className="px-2.5 py-1 rounded-xl text-[11px] font-bold cursor-pointer"
                        style={{
                          background: freeMode ? 'var(--w-emerald-soft)' : 'var(--w-surface-inset)',
                          border: `1px solid ${freeMode ? 'var(--w-emerald-border)' : 'var(--w-border)'}`,
                          color: freeMode ? 'var(--w-emerald-ink)' : 'var(--w-text-secondary)',
                        }}
                      >
                        {freeMode ? 'إلغاء السبحة الحرة' : 'سبحة حرة سريعة'}
                      </button>
                    </div>
                  </div>

                  {/* Scrollable Dhikr List */}
                  <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2 no-scrollbar">
                    {playlist.map((item, idx) => {
                      const doneToday = wirdLogs
                        .filter((l) => l.logDate === todayStr && l.wirdId === item.id)
                        .reduce((s, l) => s + l.completedCount, 0);
                      const isSelected = !freeMode && idx === safeIdx;
                      const isDone = doneToday >= item.targetCount;
                      const isCompound = item.id === PRAYER_COMPOUND_ID;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setFreeMode(false);
                            setCurrentIdx(idx);
                            setPlaylistOpen(false);
                          }}
                          className="w-full text-start rounded-2xl p-3 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                          style={{
                            background: isSelected ? 'var(--w-emerald-soft)' : 'var(--w-surface-inset)',
                            border: `1px solid ${
                              isSelected
                                ? 'var(--w-emerald-border)'
                                : isCompound
                                  ? 'var(--w-gold-border)'
                                  : 'var(--w-border)'
                            }`,
                          }}
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-bold truncate" style={{ color: 'var(--w-text)' }}>
                              {item.title}
                            </div>
                            <div className="text-xs font-mono mt-0.5" style={{ color: 'var(--w-text-muted)' }}>
                              {isCompound
                                ? 'سبحان الله 33 · الحمد لله 33 · الله أكبر 33 · تمام المائة'
                                : `اليوم: ${doneToday} / ${item.targetCount} ${isDone ? '(مكتمل)' : ''}`}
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

                  {/* Footer Add Button */}
                  <div className="px-4 pt-2 border-t" style={{ borderColor: 'var(--w-border)' }}>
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
                  </div>
                </div>
              </div>
            );
          })(),
          document.body
        )}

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

      {/* Serene Completion Celebration Overlay */}
      {completionModalOpen &&
        createPortal(
          <div
            dir="rtl"
            className="fixed inset-0 z-[2600] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200 font-tajawal"
            onClick={() => setCompletionModalOpen(false)}
          >
            <div
              className="w-full max-w-sm rounded-3xl p-6 text-center space-y-4 shadow-2xl border"
              style={{
                background: 'radial-gradient(circle at 50% 20%, #203424 0%, #0d1610 88%)',
                borderColor: 'rgba(212, 173, 84, 0.38)',
                color: '#f8fafc',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center shadow-lg"
                style={{
                  background: 'linear-gradient(135deg, #d4ad54 0%, #f5c869 100%)',
                  color: '#121b15',
                }}
              >
                <TasbeehIcon size={26} />
              </div>

              <div className="space-y-1">
                <h3 className="text-xl font-black m-0" style={{ color: '#f8fafc' }}>
                  تقبّل الله طاعتك
                </h3>
                <p className="text-xs m-0 leading-relaxed" style={{ color: 'rgba(248,250,252,0.78)' }}>
                  أتممت <strong style={{ color: '#ecd086' }}>{target}</strong> مرة من «{activeDhikr.title}»
                </p>
              </div>

              <div className="space-y-2 pt-1">
                {safeIdx < playlist.length - 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCompletionModalOpen(false);
                      setCurrentIdx((idx) => Math.min(playlist.length - 1, idx + 1));
                    }}
                    className="w-full h-11 rounded-2xl text-sm font-black cursor-pointer transition-all active:scale-95"
                    style={{
                      background: 'linear-gradient(135deg, #7ca04f 0%, #98b86d 100%)',
                      color: '#0c120e',
                    }}
                  >
                    الانتقال للذكر التالي
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCompletionModalOpen(false);
                      handleResetCount();
                    }}
                    className="h-10 rounded-2xl text-xs font-bold cursor-pointer transition-all active:scale-95 flex items-center justify-center gap-1.5"
                    style={{
                      background: 'rgba(255,255,255,0.09)',
                      border: '1px solid rgba(255,255,255,0.16)',
                      color: '#f8fafc',
                    }}
                  >
                    <RotateCcw size={14} />
                    <span>البدء من جديد</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCompletionModalOpen(false);
                      setPlaylistOpen(true);
                    }}
                    className="h-10 rounded-2xl text-xs font-bold cursor-pointer transition-all active:scale-95 flex items-center justify-center gap-1.5"
                    style={{
                      background: 'rgba(212, 173, 84, 0.16)',
                      border: '1px solid rgba(212, 173, 84, 0.38)',
                      color: '#ecd086',
                    }}
                  >
                    <ListMusic size={14} />
                    <span>مجموعة أخرى</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setCompletionModalOpen(false)}
                  className="w-full py-2 text-xs font-semibold opacity-70 hover:opacity-100 cursor-pointer"
                  style={{ color: '#f8fafc' }}
                >
                  متابعة العدّ
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* OLED Battery Saver / Eyes-Free Blind-Tap Overlay (#000000 Pure Black) */}
      <OledBatterySaverOverlay
        open={batterySaverMode}
        dhikrText={
          freeMode
            ? ''
            : compoundStage
              ? compoundStage.phrase
              : activeDhikr.title
        }
        subtitleLabel={
          freeMode
            ? 'سبحة حرة · وضع توفير البطارية'
            : compoundStage
              ? `${compoundStage.stageLabel} · توفير البطارية`
              : `الجولة ${roundsCompleted + 1} · توفير البطارية`
        }
        currentCount={freeMode && freeTarget === 0 ? effectiveCount : currentRoundCount}
        targetCount={freeMode && freeTarget === 0 ? 0 : target}
        onTap={(e) => handleTap(e)}
        onExit={() => setBatterySaverMode(false)}
      />

      {/* Clean "More Tools & Sound Tone" Bottom Sheet */}
      <WorshipBottomSheet
        open={moreSheetOpen}
        onClose={() => setMoreSheetOpen(false)}
        title="أدوات ونغمات السبحة"
      >
        <div className="space-y-4">
          {/* 1. Acoustic Bead Tap Sound Tone Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black" style={{ color: 'var(--w-text)' }}>
                نغمة النقرة (اضغط للتجربة)
              </span>
              <Switch
                size="small"
                checked={soundEnabled}
                onChange={(v) => {
                  setSoundEnabled(v);
                  if (v) tasbeehAudio.playBeadTap(soundProfile);
                }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              {TASBEEH_SOUND_PROFILES.map((p) => {
                const active = soundEnabled && soundProfile === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectSoundProfile(p.id)}
                    className="h-9 px-2 rounded-xl text-xs font-bold cursor-pointer transition-all"
                    style={{
                      background: active ? 'var(--w-emerald)' : 'var(--w-surface-inset)',
                      color: active ? '#ffffff' : 'var(--w-text-secondary)',
                      border: `1px solid ${active ? 'var(--w-emerald)' : 'var(--w-border)'}`,
                    }}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Haptics & Timer Toggles */}
          <div className="worship-inset rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold flex items-center gap-2" style={{ color: 'var(--w-text)' }}>
                <Smartphone size={15} style={{ color: 'var(--w-emerald)' }} />
                <span>الاهتزاز مع كل نقرة وعند الـ 33</span>
              </span>
              <Switch size="small" checked={vibrateEnabled} onChange={setVibrateEnabled} />
            </div>

            <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--w-border)' }}>
              <span className="text-xs font-bold flex items-center gap-2" style={{ color: 'var(--w-text)' }}>
                <Timer size={15} style={{ color: 'var(--w-gold)' }} />
                <span>إظهار المؤقت في الأعلى ({minutes}:{seconds})</span>
              </span>
              <div className="flex items-center gap-2">
                {timerSeconds > 0 && (
                  <Button size="small" onClick={handleResetTimer}>
                    تصفير
                  </Button>
                )}
                <Switch size="small" checked={showTimerPill} onChange={setShowTimerPill} />
              </div>
            </div>
          </div>

          {/* 3. Secondary Actions Grid */}
          <div className="grid grid-cols-2 gap-2">
            <Button
              icon={<Plus size={15} />}
              onClick={() => {
                setMoreSheetOpen(false);
                handleOpenAdd();
              }}
            >
              إضافة ذكر جديد
            </Button>

            {!freeMode && activeDhikr.id !== PRAYER_COMPOUND_ID && (
              <Button
                icon={<Pencil size={14} />}
                onClick={() => {
                  setMoreSheetOpen(false);
                  handleOpenEdit();
                }}
              >
                تعديل الذكر الحالي
              </Button>
            )}

            {visualMode === 'digital' && (
              <Button
                icon={<SlidersHorizontal size={14} />}
                onClick={() => {
                  setMoreSheetOpen(false);
                  setShowTransformBar((v) => !v);
                }}
              >
                تحريك السبحة الرقمية
              </Button>
            )}

            {onOpenStats && (
              <Button
                icon={<BarChart3 size={14} />}
                onClick={() => {
                  setMoreSheetOpen(false);
                  setIsFullscreen(false);
                  onOpenStats();
                }}
              >
                إحصائيات التسبيح
              </Button>
            )}

            <Button
              icon={<Moon size={14} />}
              onClick={() => {
                setMoreSheetOpen(false);
                setBatterySaverMode(true);
              }}
            >
              وضع توفير البطارية
            </Button>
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
