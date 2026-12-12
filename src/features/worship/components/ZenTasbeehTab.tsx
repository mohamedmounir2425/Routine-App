import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Input, InputNumber, Segmented, Tooltip, message } from 'antd';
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
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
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

type TasbeehVisualMode = 'digital' | 'beads';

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
  const [visualMode, setVisualMode] = useState<TasbeehVisualMode>('digital');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [vibrateEnabled, setVibrateEnabled] = useState(true);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);

  // Smooth gliding bead animation state
  const [gliding, setGliding] = useState(false);
  const [tapPulse, setTapPulse] = useState(false);

  // Bottom Sheets (Samsung half-screen thumb reach!)
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftTarget, setDraftTarget] = useState<number>(100);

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

  const safeIdx = currentIdx < playlist.length ? currentIdx : 0;
  const activeDhikr = playlist[safeIdx];

  const persistedCountForActive = useMemo(() => {
    return wirdLogs
      .filter((l) => l.logDate === todayStr && l.wirdId === activeDhikr.id)
      .reduce((sum, l) => sum + l.completedCount, 0);
  }, [wirdLogs, todayStr, activeDhikr.id]);

  const [localCount, setLocalCount] = useState(persistedCountForActive);
  const saveTimerRef = useRef<number | null>(null);
  const glideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setLocalCount(persistedCountForActive);
  }, [persistedCountForActive, activeDhikr.id]);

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

  const persistCount = (wirdId: string, nextCount: number, durationSec: number) => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void onLogTasbeeh({
        wirdId,
        completedCount: nextCount,
        durationSeconds: durationSec,
        operationId: `tasbeeh_${wirdId}_${todayStr}`,
      });
    }, 200);
  };

  const target = Math.max(1, activeDhikr.targetCount);
  const roundsCompleted = Math.floor(localCount / target);
  const currentRoundCount = localCount % target === 0 && localCount > 0 ? target : localCount % target;

  const handleTap = () => {
    if (!timerRunning) setTimerRunning(true);
    const next = localCount + 1;
    setLocalCount(next);

    // Smooth bead glide + tactile pulse
    setTapPulse(true);
    setGliding(true);
    if (glideTimerRef.current) window.clearTimeout(glideTimerRef.current);
    glideTimerRef.current = window.setTimeout(() => {
      setGliding(false);
      setTapPulse(false);
    }, 190);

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
  };

  const handleUndo = () => {
    if (localCount <= 0) return;
    const next = localCount - 1;
    setLocalCount(next);
    persistCount(activeDhikr.id, next, timerSeconds);
  };

  const handleResetCount = () => {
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

  const minutes = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
  const seconds = String(timerSeconds % 60).padStart(2, '0');

  return (
    <>
      <div
        className={
          isFullscreen
            ? 'fixed inset-0 z-[1000] worship-zen-fullscreen flex flex-col justify-between overflow-hidden select-none'
            : 'relative rounded-[28px] overflow-hidden worship-tap-surface border border-white/10 min-h-[calc(100dvh-185px)] sm:min-h-[600px] flex flex-col justify-between select-none shadow-lg'
        }
        style={{ color: '#f8fafc' }}
      >
        <IslamicPatternBg />

        {/* FULL-AREA BACKGROUND TAP LAYER (z-0, never blocks toolbars) */}
        <button
          type="button"
          onClick={handleTap}
          aria-label={`اضغط للتسبيح: ${activeDhikr.title}، العدد ${localCount} من ${target}`}
          className="absolute inset-0 z-0 w-full h-full bg-transparent border-0 cursor-pointer focus:outline-none"
        />

        {/* TOP BAR (z-20): Mode Switch + Session Timer + Fullscreen */}
        <div className="relative z-20 flex items-center justify-between gap-2 px-4 pt-4 sm:px-6 sm:pt-5 pointer-events-auto">
          <Segmented
            size="small"
            value={visualMode}
            onChange={(val) => setVisualMode(val as TasbeehVisualMode)}
            options={[
              {
                value: 'digital',
                label: (
                  <span className="inline-flex items-center gap-1">
                    <Hash size={13} />
                    <span>رقمية</span>
                  </span>
                ),
              },
              {
                value: 'beads',
                label: (
                  <span className="inline-flex items-center gap-1">
                    <TasbeehIcon size={13} />
                    <span>خرز</span>
                  </span>
                ),
              },
            ]}
          />

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/35 border border-white/10 text-white">
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className="p-1 rounded-full hover:bg-white/10 cursor-pointer flex items-center justify-center"
              aria-label={timerRunning ? 'إيقاف المؤقت مؤقتاً' : 'تشغيل المؤقت'}
            >
              {timerRunning ? <Pause size={14} /> : <Play size={14} className="fill-current" />}
            </button>
            <span className="font-mono text-xs sm:text-sm font-bold tracking-wider">
              {minutes}:{seconds}
            </span>
            <button
              type="button"
              onClick={handleResetTimer}
              className="p-1 rounded-full hover:bg-white/10 cursor-pointer flex items-center justify-center opacity-80 hover:opacity-100"
              aria-label="تصفير المؤقت"
            >
              <RotateCcw size={14} />
            </button>
          </div>

          <Tooltip title={isFullscreen ? 'تصغير الشاشة (Esc)' : 'ملء الشاشة للموبايل'}>
            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="h-9 px-2.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 flex items-center gap-1 text-amber-200 text-xs font-bold cursor-pointer"
              aria-label={isFullscreen ? 'إنهاء ملء الشاشة' : 'تفعيل ملء الشاشة'}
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
          </Tooltip>
        </div>

        {/* DHIKR TITLE WITH SIDE ARROWS */}
        <div className="relative z-10 flex items-center justify-between px-4 sm:px-8 pt-2 pointer-events-none">
          <button
            type="button"
            onClick={() => setCurrentIdx((i) => (i > 0 ? i - 1 : playlist.length - 1))}
            className="pointer-events-auto w-9 h-9 rounded-full bg-white/5 hover:bg-white/15 flex items-center justify-center text-white/80 cursor-pointer"
            aria-label="الذكر السابق"
          >
            <ChevronRight size={20} />
          </button>

          <h2 className="dhikr-text text-xl sm:text-3xl font-black text-white leading-relaxed text-center px-2 max-w-md m-0">
            {activeDhikr.title}
          </h2>

          <button
            type="button"
            onClick={() => setCurrentIdx((i) => (i + 1) % playlist.length)}
            className="pointer-events-auto w-9 h-9 rounded-full bg-white/5 hover:bg-white/15 flex items-center justify-center text-white/80 cursor-pointer"
            aria-label="الذكر التالي"
          >
            <ChevronLeft size={20} />
          </button>
        </div>

        {/* SAMSUNG ONE UI BOTTOM-ALIGNED INTERACTIVE ZONE (right under the user's thumb!) */}
        <div className="relative z-10 mt-auto flex flex-col items-center justify-end px-4 pt-3 pb-5 gap-4">
          {visualMode === 'digital' ? (
            /* MODE 1: AUTHENTIC SCULPTED DIGITAL TASBEEH RING (Exact match to uploaded screenshot!) */
            <div className="relative w-[268px] sm:w-[290px] h-[338px] sm:h-[360px] flex items-center justify-center pointer-events-none">
              {/* Contoured Ergonomic Pear Casing SVG */}
              <svg
                viewBox="0 0 280 350"
                className="absolute inset-0 w-full h-full drop-shadow-[0_18px_36px_rgba(0,0,0,0.5)]"
                aria-hidden="true"
              >
                <path
                  d="M140 8 C218 8 268 42 268 112 C268 158 242 182 238 228 C234 295 202 342 140 342 C78 342 46 295 42 228 C38 182 12 158 12 112 C12 42 62 8 140 8 Z"
                  fill="#052A2C"
                  stroke="#F5B727"
                  strokeWidth="3.5"
                />
              </svg>

              {/* Inner Controls & LCD */}
              <div className="relative z-10 w-full h-full flex flex-col items-center pt-5 pb-7 px-7">
                {/* Top Sound & Vibrate White Pills (z-20 clickable) */}
                <div className="flex items-center gap-4 mb-2.5 pointer-events-auto">
                  <button
                    type="button"
                    onClick={() => setSoundEnabled((v) => !v)}
                    aria-label={soundEnabled ? 'كتم الصوت' : 'تفعيل الصوت'}
                    className={`w-10 h-6 rounded-full flex items-center justify-center shadow-sm cursor-pointer transition-colors ${
                      soundEnabled ? 'bg-white text-[#052A2C]' : 'bg-white/40 text-slate-600'
                    }`}
                  >
                    {soundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setVibrateEnabled((v) => !v)}
                    aria-label={vibrateEnabled ? 'إيقاف الاهتزاز' : 'تفعيل الاهتزاز'}
                    className={`w-10 h-6 rounded-full flex items-center justify-center shadow-sm cursor-pointer transition-colors ${
                      vibrateEnabled ? 'bg-white text-orange-600' : 'bg-white/40 text-slate-600'
                    }`}
                  >
                    <Smartphone size={13} />
                  </button>
                </div>

                {/* Black Bezel + Sage LCD Screen */}
                <div className="w-[206px] sm:w-[222px] rounded-[22px] bg-[#041415] p-3 shadow-inner">
                  <div
                    className="rounded-[12px] px-3.5 py-2.5"
                    style={{ background: 'var(--w-lcd-bg)', color: 'var(--w-lcd-ink)' }}
                  >
                    <div className="text-left font-mono text-5xl font-black tracking-widest leading-none">
                      {localCount}
                    </div>
                    <div className="mt-2 pt-1.5 border-t border-dashed border-black/35 flex items-center justify-between text-xs font-mono font-bold">
                      <span>{currentRoundCount}/{target}</span>
                      <span>جولات: {roundsCompleted}</span>
                    </div>
                  </div>
                </div>

                {/* Middle Row: Minus (left) & Reset (right) White Circular Buttons */}
                <div className="w-[186px] flex items-center justify-between mt-3 pointer-events-auto">
                  <button
                    type="button"
                    onClick={handleResetCount}
                    aria-label="تصفير العداد"
                    className="w-9 h-9 rounded-full bg-white/95 hover:bg-white text-[#052A2C] shadow-md flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
                  >
                    <RotateCcw size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={handleUndo}
                    aria-label="تراجع -1"
                    className="w-9 h-9 rounded-full bg-white/95 hover:bg-white text-[#052A2C] shadow-md flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
                  >
                    <Minus size={16} />
                  </button>
                </div>

                {/* Giant Golden 3D Dome Tap Button */}
                <button
                  type="button"
                  onClick={handleTap}
                  aria-label="عدّ تسبيحة"
                  className={`pointer-events-auto -mt-2 w-[106px] h-[106px] sm:w-[114px] sm:h-[114px] rounded-full border-[3px] border-[#041415] shadow-[0_10px_24px_rgba(0,0,0,0.45)] cursor-pointer transition-transform duration-100 ${
                    tapPulse ? 'scale-95' : 'scale-100'
                  }`}
                  style={{
                    background:
                      'radial-gradient(circle at 38% 30%, #fef08a 0%, #f5c342 46%, #b88214 100%)',
                  }}
                />
              </div>
            </div>
          ) : (
            /* MODE 2: SMOOTH SLIDING GOLDEN BEADS (Bottom thumb-reach!) */
            <div className="w-full max-w-md flex flex-col items-center gap-3 pointer-events-none">
              {/* Count + Rounds Pill */}
              <div className="flex items-center gap-4 px-5 py-1.5 rounded-full bg-white/10 border border-white/10 text-xs font-bold text-white">
                <span>
                  عد: <strong className="font-mono text-amber-300">{currentRoundCount}/{target}</strong>
                </span>
                <span className="opacity-30">|</span>
                <span>
                  جولات: <strong className="font-mono">{roundsCompleted}</strong>
                </span>
              </div>

              <div
                className={`text-6xl font-black font-mono tracking-tight text-white transition-transform duration-150 ${
                  tapPulse ? 'scale-105 text-amber-200' : 'scale-100'
                }`}
              >
                {localCount}
              </div>

              {/* Smooth Diagonal Cord with Gliding Active Bead */}
              <div className="relative w-full h-44 flex items-center justify-center overflow-hidden">
                <div
                  className="absolute w-[135%] h-[2.5px] bg-white/35 -rotate-[19deg]"
                  aria-hidden="true"
                />
                <div className="relative w-full h-full flex items-center justify-center -rotate-[19deg]">
                  {/* Left stack (already counted beads) */}
                  {[-3, -2, -1].map((slot) => (
                    <div
                      key={`left-${slot}`}
                      className="absolute rounded-full shadow-lg transition-transform duration-200 ease-out"
                      style={{
                        width: 44,
                        height: 44,
                        transform: `translateX(${slot * 48 - 32}px)`,
                        background:
                          'radial-gradient(circle at 32% 28%, #fef08a 0%, #f5b727 50%, #9a6708 100%)',
                        boxShadow: '0 8px 18px rgba(0,0,0,0.4)',
                      }}
                    />
                  ))}

                  {/* Center GLIDING BEAD (slides smoothly from right stack across gap to left stack!) */}
                  <div
                    className="absolute rounded-full shadow-xl"
                    style={{
                      width: 46,
                      height: 46,
                      transform: gliding ? 'translateX(-32px) scale(1.06)' : 'translateX(44px) scale(1)',
                      transition: gliding
                        ? 'transform 170ms cubic-bezier(0.22, 1, 0.36, 1)'
                        : 'none',
                      background:
                        'radial-gradient(circle at 32% 28%, #fffbeb 0%, #facc15 45%, #a16207 100%)',
                      boxShadow: '0 10px 22px rgba(0,0,0,0.45)',
                    }}
                  />

                  {/* Right stack (upcoming beads) */}
                  {[1, 2, 3].map((slot) => (
                    <div
                      key={`right-${slot}`}
                      className="absolute rounded-full shadow-lg"
                      style={{
                        width: 44,
                        height: 44,
                        transform: `translateX(${slot * 48 + 44}px)`,
                        background:
                          'radial-gradient(circle at 32% 28%, #fef08a 0%, #f5b727 50%, #9a6708 100%)',
                        boxShadow: '0 8px 18px rgba(0,0,0,0.4)',
                      }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-white/75 font-semibold">
                <Hand size={14} />
                <span>اضغط في أي مكان للعدّ</span>
              </div>
            </div>
          )}

          {/* BOTTOM 4 CIRCULAR ACTION BUTTONS (Exact match to screenshot: +  ✎  📋  📈) */}
          <div className="relative z-20 flex items-center justify-center gap-4 pt-1 pointer-events-auto">
            <Tooltip title="إضافة ذكر جديد">
              <button
                type="button"
                onClick={handleOpenAdd}
                className="w-11 h-11 rounded-full bg-black/30 hover:bg-black/45 border border-white/12 flex items-center justify-center text-white cursor-pointer transition-transform active:scale-95"
              >
                <Plus size={19} />
              </button>
            </Tooltip>

            <Tooltip title="تعديل الذكر والهدف">
              <button
                type="button"
                onClick={handleOpenEdit}
                className="w-11 h-11 rounded-full bg-black/30 hover:bg-black/45 border border-white/12 flex items-center justify-center text-white cursor-pointer transition-transform active:scale-95"
              >
                <Pencil size={17} />
              </button>
            </Tooltip>

            <Tooltip title="قائمة الأذكار">
              <button
                type="button"
                onClick={() => setPlaylistOpen(true)}
                className="w-11 h-11 rounded-full bg-black/30 hover:bg-black/45 border border-white/12 flex items-center justify-center text-white cursor-pointer transition-transform active:scale-95"
              >
                <ListMusic size={18} />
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
                  className="w-11 h-11 rounded-full bg-black/30 hover:bg-black/45 border border-white/12 flex items-center justify-center text-white cursor-pointer transition-transform active:scale-95"
                >
                  <BarChart3 size={18} />
                </button>
              </Tooltip>
            )}
          </div>
        </div>
      </div>

      {/* Samsung-Style Half-Screen Bottom Sheet for Dhikr Playlist */}
      <WorshipBottomSheet
        open={playlistOpen}
        onClose={() => setPlaylistOpen(false)}
        title="قائمة أذكار السبحة"
        footer={
          <Button type="primary" block size="large" icon={<Plus size={16} />} onClick={() => { setPlaylistOpen(false); handleOpenAdd(); }}>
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
