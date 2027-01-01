import { workspaceStorage } from '../../../../db/workspaceScope';
import { getLocalDateString } from '../../../../utils/dateUtils';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Dhikr, AzkarCategoryKey } from '../../types';
import {
  TASBEEH_SOUND_PROFILES,
  getTasbeehSoundProfile,
  setTasbeehSoundProfile,
  tasbeehAudio,
  type TasbeehSoundProfile,
} from '../../tasbeeh/tasbeehAudio';
import type { Options as ConfettiOptions } from 'canvas-confetti';
const fireConfetti = (opts?: ConfettiOptions) => { void import('canvas-confetti').then((m) => m.default(opts)).catch(() => {}); };
import { 
  X, 
  ChevronRight, 
  ChevronLeft, 
  RotateCcw, 
  Sparkles, 
  Check, 
  Volume2,
  VolumeX,
  Settings,
  Eye,
  EyeOff,
  Compass,
  Heart,
  Moon
} from 'lucide-react';
import { useSwipeGesture } from '../../../../hooks/useSwipeGesture';
import { triggerHaptic } from '../../../../utils/haptics';
import { DHIKR_THEMES, DhikrThemeId, getDefaultThemeForCategory } from '../../../../theme/dhikrThemes';
import {
  IslamicArchOrnament,
  IslamicPatternBg,
  TasbeehIcon,
} from '../../components/WorshipIcons';
import { InlineTasbeehOverlay } from '../../components/InlineTasbeehOverlay';
import { OledBatterySaverOverlay } from '../../components/OledBatterySaverOverlay';

interface Props {
  dhikrList: Dhikr[];
  title: string;
  categoryKey: AzkarCategoryKey;
  onClose: () => void;
  onComplete: (durationSeconds: number) => void;
}

export const AzkarPlayer: React.FC<Props> = ({
  dhikrList,
  title,
  categoryKey,
  onClose,
  onComplete,
}) => {
  const [viewMode, setViewMode] = useState<'cards' | 'continuous'>('cards');
  const [dhikrCounts, setDhikrCounts] = useState<Record<number, number>>({});
  const [, setAdvancedIndices] = useState<Record<number, boolean>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [fontSizeMultiplier, setFontSizeMultiplier] = useState<number>(1);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [soundProfile, setSoundProfileState] = useState<TasbeehSoundProfile>(() =>
    getTasbeehSoundProfile()
  );
  const [batterySaverMode, setBatterySaverMode] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState<boolean>(() => {
    try {
      return workspaceStorage.getItem('azkar_auto_advance') === 'true';
    } catch {
      return false;
    }
  });
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  // Auto-save & Resume Draft per categoryKey + local date
  const draftStorageKey = `azkar_progress_${getLocalDateString()}_${categoryKey}`;
  const [pendingResumeDraft, setPendingResumeDraft] = useState<{
    currentIndex: number;
    dhikrCounts: Record<number, number>;
  } | null>(() => {
    try {
      const raw = workspaceStorage.getItem(draftStorageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { currentIndex?: number; dhikrCounts?: Record<number, number> };
      const idx = typeof parsed.currentIndex === 'number' ? parsed.currentIndex : 0;
      const counts = parsed.dhikrCounts && typeof parsed.dhikrCounts === 'object' ? parsed.dhikrCounts : {};
      const hasAnyProgress = idx > 0 || Object.values(counts).some((c) => Number(c) > 0);
      return hasAnyProgress ? { currentIndex: idx, dhikrCounts: counts } : null;
    } catch {
      return null;
    }
  });
  const [continuousAutoScroll, setContinuousAutoScroll] = useState<boolean>(() => {
    try {
      return workspaceStorage.getItem('azkar_continuous_autoscroll') !== 'false';
    } catch {
      return true;
    }
  });
  const [cycleMuawwidhat, setCycleMuawwidhat] = useState<boolean>(() => {
    try {
      return workspaceStorage.getItem('azkar_cycle_muawwidhat') === 'true';
    } catch {
      return false;
    }
  });
  const [focusMode, setFocusMode] = useState<boolean>(() => {
    try {
      return workspaceStorage.getItem('azkar_focus_mode') === 'true';
    } catch {
      return false;
    }
  });
  const [selectedCompanionDhikr, setSelectedCompanionDhikr] = useState<number | null>(() => {
    try {
      const saved = workspaceStorage.getItem('azkar_companion_dhikr');
      return saved ? Number(saved) : null;
    } catch {
      return null;
    }
  });
  const [showCompanionPicker, setShowCompanionPicker] = useState(false);
  const [inlineTasbeehIndex, setInlineTasbeehIndex] = useState<number | null>(null);
  const continuousItemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const continuousFeedRef = useRef<HTMLElement | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const [isFinished, setIsFinished] = useState(false);
  const startTimeRef = useRef<number>(Date.now());
  const [tapSparks, setTapSparks] = useState<
    Array<{ id: number; x: number; y: number; text: string; isMilestone: boolean }>
  >([]);
  const tapSparkIdRef = useRef(0);

  const spawnAzkarSpark = (
    e: React.MouseEvent | undefined,
    dhikr: Dhikr | undefined,
    nextCount: number,
    target: number
  ) => {
    const x =
      e && e.clientX > 0
        ? e.clientX
        : typeof window !== 'undefined'
          ? window.innerWidth / 2
          : 180;
    const y =
      e && e.clientY > 0
        ? e.clientY
        : typeof window !== 'undefined'
          ? window.innerHeight * 0.55
          : 320;
    const isDoneNow = nextCount >= target;
    const raw = (dhikr?.text || '').replace(/[()﴿﴾«»]/g, '').trim();
    const words = raw.split(/\s+/).filter(Boolean);
    const isShort = words.length > 0 && words.length <= 4 && raw.length <= 32;

    const text = isShort
      ? isDoneNow && target > 1
        ? `${raw} ✦`
        : raw
      : isDoneNow
        ? target === 1
          ? 'تقبّل الله ✦'
          : `${target}/${target} ✦`
        : `${nextCount}/${target} ✦`;

    const id = ++tapSparkIdRef.current;
    setTapSparks((prev) => [...prev.slice(-8), { id, x, y, text, isMilestone: isDoneNow }]);
    window.setTimeout(() => {
      setTapSparks((prev) => prev.filter((sp) => sp.id !== id));
    }, 880);
  };

  // Local Swipe Navigation for Azkar session view modes:
  // Swipe LEFT -> Cards
  // Swipe RIGHT -> Continuous
  // At edges -> do nothing
  useSwipeGesture({
    targetRef: playerContainerRef,
    onSwipeLeft: () => {
      if (viewMode === 'continuous') {
        setViewMode('cards');
      }
    },
    onSwipeRight: () => {
      if (viewMode === 'cards') {
        setViewMode('continuous');
      }
    },
    enabled: !isFinished && !showSettingsModal,
  });

  const [tahlilCount, setTahlilCount] = useState<10 | 100>(() => {
    try {
      const saved = workspaceStorage.getItem('azkar_tahlil_count');
      return saved === '100' ? 100 : 10;
    } catch {
      return 10;
    }
  });

  const [includeIstighfar, setIncludeIstighfar] = useState<boolean>(() => {
    try {
      return workspaceStorage.getItem('azkar_include_istighfar') !== 'false';
    } catch {
      return true;
    }
  });

  const [sessionTheme, setSessionTheme] = useState<DhikrThemeId>(() => {
    try {
      const appIsLight =
        typeof document !== 'undefined' && document.documentElement.classList.contains('light');
      const saved = workspaceStorage.getItem(
        appIsLight ? 'azkar_session_theme_light' : 'azkar_session_theme_dark'
      );
      if (saved && saved in DHIKR_THEMES) {
        return saved as DhikrThemeId;
      }
      return getDefaultThemeForCategory();
    } catch {
      return getDefaultThemeForCategory();
    }
  });

  const handleSelectTheme = (themeId: DhikrThemeId) => {
    setSessionTheme(themeId);
    try {
      const appIsLight =
        typeof document !== 'undefined' && document.documentElement.classList.contains('light');
      workspaceStorage.setItem(
        appIsLight ? 'azkar_session_theme_light' : 'azkar_session_theme_dark',
        themeId
      );
    } catch { /* ignore non-critical failure */ }
  };

  const theme = DHIKR_THEMES[sessionTheme] || DHIKR_THEMES.serenity;

  const isTahlilDhikr = (d?: Dhikr) => {
    if (!d) return false;
    return d.text.includes('لَا إلَه إلّا اللهُ وَحْدَهُ لَا شَرِيكَ لَهُ') ||
           d.text.includes('لا إله إلا الله وحده لا شريك له') ||
           d.text.includes('لا اله الا الله وحده لا شريك له');
  };

  const isIstighfarDhikr = (d?: Dhikr) => {
    if (!d) return false;
    return d.text.includes('أسْتَغْفِرُ اللهَ وَأتُوبُ إلَيْهِ') ||
           d.text.includes('أستغفر الله وأتوب إليه') ||
           d.text.includes('استغفر الله واتوب اليه');
  };

  const handleToggleTahlilCount = (val: 10 | 100) => {
    setTahlilCount(val);
    try {
      workspaceStorage.setItem('azkar_tahlil_count', String(val));
    } catch { /* ignore non-critical failure */ }
  };

  const handleToggleIncludeIstighfar = (val: boolean) => {
    setIncludeIstighfar(val);
    try {
      workspaceStorage.setItem('azkar_include_istighfar', String(val));
    } catch { /* ignore non-critical failure */ }
  };

  // Filter and map dhikrList based on user settings (Tahlil count 10/100, Istighfar inclusion)
  const effectiveDhikrList = useMemo(() => {
    return dhikrList
      .filter((d) => {
        if (!includeIstighfar && isIstighfarDhikr(d)) {
          return false;
        }
        return true;
      })
      .map((d) => {
        if (isTahlilDhikr(d)) {
          return {
            ...d,
            count: tahlilCount,
          };
        }
        return d;
      });
  }, [dhikrList, includeIstighfar, tahlilCount]);

  useEffect(() => {
    if (currentIndex >= effectiveDhikrList.length && effectiveDhikrList.length > 0) {
      setCurrentIndex(effectiveDhikrList.length - 1);
    }
  }, [effectiveDhikrList.length, currentIndex]);

  const afterPrayerStripRef = useRef<HTMLDivElement | null>(null);
  const afterPrayerBadgeRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (categoryKey !== 'after_prayer') return;
    const rafId = requestAnimationFrame(() => {
      const container = afterPrayerStripRef.current;
      const badge = afterPrayerBadgeRefs.current[currentIndex];
      if (!container || !badge) return;
      const containerRect = container.getBoundingClientRect();
      const badgeRect = badge.getBoundingClientRect();
      const rightPadding = parseFloat(window.getComputedStyle(container).paddingRight) || 12;
      const delta = badgeRect.right - (containerRect.right - rightPadding);
      if (Math.abs(delta) > 1) {
        container.scrollBy({ left: delta, behavior: 'smooth' });
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [categoryKey, currentIndex, effectiveDhikrList.length]);

  // Persist live progress whenever user taps or navigates (only when not awaiting Resume prompt)
  useEffect(() => {
    if (pendingResumeDraft) return;
    if (isFinished) {
      try {
        workspaceStorage.removeItem(draftStorageKey);
      } catch { /* ignore non-critical failure */ }
      return;
    }
    const hasProgress = currentIndex > 0 || Object.values(dhikrCounts).some((c) => c > 0);
    if (!hasProgress) return;
    try {
      workspaceStorage.setItem(
        draftStorageKey,
        JSON.stringify({ currentIndex, dhikrCounts, updatedAt: Date.now() })
      );
    } catch { /* ignore non-critical failure */ }
  }, [currentIndex, dhikrCounts, isFinished, pendingResumeDraft, draftStorageKey]);

  const handleResumeDraft = () => {
    if (!pendingResumeDraft) return;
    const clampedIdx = Math.min(
      Math.max(0, pendingResumeDraft.currentIndex),
      Math.max(0, effectiveDhikrList.length - 1)
    );
    setDhikrCounts(pendingResumeDraft.dhikrCounts);
    setCurrentIndex(clampedIdx);
    setPendingResumeDraft(null);
    if (viewMode === 'continuous') {
      setTimeout(() => scrollToContinuousItem(clampedIdx, true), 120);
    }
  };

  const handleResetDraftAndStartFresh = () => {
    try {
      workspaceStorage.removeItem(draftStorageKey);
    } catch { /* ignore non-critical failure */ }
    setDhikrCounts({});
    setCurrentIndex(0);
    setPendingResumeDraft(null);
  };

  const handleToggleContinuousAutoScroll = (val: boolean) => {
    setContinuousAutoScroll(val);
    try {
      workspaceStorage.setItem('azkar_continuous_autoscroll', String(val));
    } catch { /* ignore non-critical failure */ }
  };

  const handleToggleAutoAdvance = (val: boolean) => {
    setAutoAdvance(val);
    try {
      workspaceStorage.setItem('azkar_auto_advance', String(val));
    } catch { /* ignore non-critical failure */ }
  };

  const handleToggleFocusMode = (val: boolean) => {
    setFocusMode(val);
    try {
      workspaceStorage.setItem('azkar_focus_mode', String(val));
    } catch { /* ignore non-critical failure */ }
  };

  const handleSelectCompanionDhikr = (idx: number | null) => {
    setSelectedCompanionDhikr(idx);
    try {
      if (idx !== null) {
        workspaceStorage.setItem('azkar_companion_dhikr', String(idx));
      } else {
        workspaceStorage.removeItem('azkar_companion_dhikr');
      }
    } catch { /* ignore non-critical failure */ }
  };

  useEffect(() => {
    document.body.classList.add('azkar-session-active');
    window.dispatchEvent(new CustomEvent('azkar-session-change', { detail: { active: true } }));

    return () => {
      document.body.classList.remove('azkar-session-active');
      window.dispatchEvent(new CustomEvent('azkar-session-change', { detail: { active: false } }));
    };
  }, []);

  // Identify the Mu'awwidhat & Ikhlas group (consecutive Ikhlas, Falaq, Nas)
  const muawwidhatGroup = useMemo(() => {
    for (let i = 0; i < effectiveDhikrList.length - 2; i++) {
      const d1 = effectiveDhikrList[i];
      const d2 = effectiveDhikrList[i + 1];
      const d3 = effectiveDhikrList[i + 2];

      const isIkhlas = Boolean(d1.reference?.includes('الإخلاص') || d1.text.includes('قُلْ هُوَ اللَّهُ أَحَدٌ') || d1.text.includes('قُلْ هُوَ ٱللَّهُ أَحَدٌ'));
      const isFalaq = Boolean(d2.reference?.includes('الفلق') || d2.text.includes('قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ') || d2.text.includes('قُلْ أَعُوذُ بِرَبِّ ٱلْفَلَقِ'));
      const isNas = Boolean(d3.reference?.includes('الناس') || d3.text.includes('قُلْ أَعُوذُ بِرَبِّ النَّاسِ') || d3.text.includes('قُلْ أَعُوذُ بِرَبِّ ٱلنَّاسِ'));

      if (isIkhlas && isFalaq && isNas) {
        return {
          ikhlasIndex: i,
          falaqIndex: i + 1,
          nasIndex: i + 2,
          maxRounds: Math.min(d1.count || 3, d2.count || 3, d3.count || 3),
        };
      }
    }
    return null;
  }, [effectiveDhikrList]);

  // Determine next target index in the alternating Mu'awwidhat cycle
  const getNextMuawwidhatTarget = (fromIndex: number, counts: Record<number, number>) => {
    if (!muawwidhatGroup) return fromIndex + 1;
    const { ikhlasIndex, falaqIndex, nasIndex, maxRounds } = muawwidhatGroup;

    const ikhlasCount = counts[ikhlasIndex] || 0;
    const falaqCount = counts[falaqIndex] || 0;
    const nasCount = counts[nasIndex] || 0;

    // All completed
    if (ikhlasCount >= maxRounds && falaqCount >= maxRounds && nasCount >= maxRounds) {
      return nasIndex + 1;
    }

    if (fromIndex === ikhlasIndex) {
      if (falaqCount < maxRounds) return falaqIndex;
      if (nasCount < maxRounds) return nasIndex;
      return nasIndex + 1;
    }

    if (fromIndex === falaqIndex) {
      if (nasCount < maxRounds) return nasIndex;
      if (ikhlasCount < maxRounds) return ikhlasIndex;
      return nasIndex + 1;
    }

    if (fromIndex === nasIndex) {
      if (ikhlasCount < maxRounds) return ikhlasIndex;
      if (falaqCount < maxRounds) return falaqIndex;
      return nasIndex + 1;
    }

    return fromIndex + 1;
  };

  const isCurrentInMuawwidhat = Boolean(
    muawwidhatGroup && 
    (currentIndex === muawwidhatGroup.ikhlasIndex || 
     currentIndex === muawwidhatGroup.falaqIndex || 
     currentIndex === muawwidhatGroup.nasIndex)
  );

  const currentMuawwidhatRound = muawwidhatGroup 
    ? Math.min(muawwidhatGroup.maxRounds, (dhikrCounts[currentIndex] || 0) + 1)
    : 1;

  let muawwidhatStatusText = '';
  if (isCurrentInMuawwidhat && cycleMuawwidhat && muawwidhatGroup) {
    const { ikhlasIndex, falaqIndex, nasIndex, maxRounds } = muawwidhatGroup;
    const allDone = (dhikrCounts[ikhlasIndex] || 0) >= maxRounds &&
                    (dhikrCounts[falaqIndex] || 0) >= maxRounds &&
                    (dhikrCounts[nasIndex] || 0) >= maxRounds;

    if (allDone) {
      muawwidhatStatusText = 'اكتملت المعوذات والإخلاص (3 دورات) ✓ اضغط للتالي ⬅';
    } else if (currentIndex === ikhlasIndex) {
      muawwidhatStatusText = `الدورة ${currentMuawwidhatRound} من ${maxRounds} - اضغط للمتابعة إلى الفلق ⬅`;
    } else if (currentIndex === falaqIndex) {
      muawwidhatStatusText = `الدورة ${currentMuawwidhatRound} من ${maxRounds} - اضغط للمتابعة إلى الناس ⬅`;
    } else if (currentIndex === nasIndex) {
      if (currentMuawwidhatRound < maxRounds) {
        muawwidhatStatusText = `الدورة ${currentMuawwidhatRound} من ${maxRounds} - اضغط للعودة للإخلاص (الدورة ${currentMuawwidhatRound + 1}) ⬅`;
      } else {
        muawwidhatStatusText = `الدورة ${maxRounds} (الأخيرة) - اضغط للإكمال ⬅`;
      }
    }
  }

  const currentDhikr = effectiveDhikrList[currentIndex] || effectiveDhikrList[0];
  const totalDhikrs = effectiveDhikrList.length;
  const targetCount = currentDhikr?.count || 1;
  const currentCount = dhikrCounts[currentIndex] || 0;
  const remainingInCurrent = Math.max(0, targetCount - currentCount);
  const overallProgressPercent = Math.round(((currentIndex + (Math.min(targetCount, currentCount) / targetCount)) / totalDhikrs) * 100);

  // Completed count for both modes
  const continuousCompletedCount = effectiveDhikrList.filter((d, i) => (dhikrCounts[i] || 0) >= (d.count || 1)).length;
  const continuousProgressPercent = Math.round((continuousCompletedCount / totalDhikrs) * 100);

  // Milestone / Stages (محطات الجلسة) calculation for focus mode
  const segmentCount = totalDhikrs >= 20 ? 4 : totalDhikrs >= 10 ? 3 : 2;
  const segmentSize = Math.ceil(totalDhikrs / segmentCount);
  const currentSegment = Math.min(segmentCount, Math.floor(currentIndex / segmentSize) + 1);
  const segmentNames = ['المقطع الأول', 'المقطع الثاني', 'المقطع الثالث', 'المقطع الرابع'];
  const currentSegmentName = segmentNames[currentSegment - 1] || `المقطع ${currentSegment}`;

  // Helper to scroll continuous feed smoothly so active dhikr rests in thumb-friendly lower-center zone
  const scrollToContinuousItem = (idx: number, smooth = true) => {
    const container = continuousFeedRef.current;
    const targetEl = continuousItemRefs.current[idx];
    if (container && targetEl) {
      const containerRect = container.getBoundingClientRect();
      const elRect = targetEl.getBoundingClientRect();
      const scrollOffset = elRect.top - containerRect.top;
      const desiredOffset = Math.max(24, (containerRect.height - elRect.height) * 0.55);
      const targetTop = container.scrollTop + scrollOffset - desiredOffset;

      container.scrollTo({
        top: Math.max(0, targetTop),
        behavior: smooth ? 'smooth' : 'auto',
      });
    }
  };

  const handleToggleCycleMuawwidhat = (val: boolean) => {
    setCycleMuawwidhat(val);
    try {
      workspaceStorage.setItem('azkar_cycle_muawwidhat', String(val));
    } catch { /* ignore non-critical failure */ }

    // When activating alternating cycle, reset their counters and start fresh from Surah Al-Ikhlas
    if (val && muawwidhatGroup) {
      const { ikhlasIndex, falaqIndex, nasIndex } = muawwidhatGroup;

      setDhikrCounts((prev) => ({
        ...prev,
        [ikhlasIndex]: 0,
        [falaqIndex]: 0,
        [nasIndex]: 0,
      }));

      setAdvancedIndices((prev) => ({
        ...prev,
        [ikhlasIndex]: false,
        [falaqIndex]: false,
        [nasIndex]: false,
      }));

      // If currently on any of the three, jump to the beginning of the cycle (Al-Ikhlas)
      if (currentIndex === ikhlasIndex || currentIndex === falaqIndex || currentIndex === nasIndex) {
        setCurrentIndex(ikhlasIndex);
        if (viewMode === 'continuous') {
          scrollToContinuousItem(ikhlasIndex, true);
        }
      }
    }
  };

  // Scroll to current active dhikr when switching to continuous view
  useEffect(() => {
    if (viewMode === 'continuous') {
      const timer = setTimeout(() => {
        scrollToContinuousItem(currentIndex, false);
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [viewMode]);

  // Scroll listener in continuous feed to keep active dhikr in sync when scrolling
  const handleContinuousScroll = () => {
    const container = continuousFeedRef.current;
    if (!container) return;
    const containerRect = container.getBoundingClientRect();
    const focusLine = containerRect.top + 100;

    let closestIdx = currentIndex;
    let minDiff = Infinity;

    continuousItemRefs.current.forEach((el, idx) => {
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const diff = Math.abs(rect.top - focusLine);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = idx;
      }
    });

    if (closestIdx !== currentIndex && closestIdx >= 0 && closestIdx < effectiveDhikrList.length) {
      setCurrentIndex(closestIdx);
    }
  };

  // Trigger tap count for card mode
  const handleCountTap = () => {
    if (isFinished || !currentDhikr) return;

    const count = dhikrCounts[currentIndex] || 0;

    // Check if we are inside the Mu'awwidhat alternating cycle
    if (cycleMuawwidhat && isCurrentInMuawwidhat && muawwidhatGroup) {
      const { ikhlasIndex, falaqIndex, nasIndex, maxRounds } = muawwidhatGroup;
      const allMuawwidhatDone = (dhikrCounts[ikhlasIndex] || 0) >= maxRounds &&
                                (dhikrCounts[falaqIndex] || 0) >= maxRounds &&
                                (dhikrCounts[nasIndex] || 0) >= maxRounds;

      // If all 3 are completed and user taps to advance
      if (allMuawwidhatDone) {
        setAdvancedIndices((prev) => ({ 
          ...prev, 
          [ikhlasIndex]: true, 
          [falaqIndex]: true, 
          [nasIndex]: true 
        }));
        if (nasIndex >= totalDhikrs - 1) {
          const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
          setIsFinished(true);
          try {
            fireConfetti({
              particleCount: 80,
              spread: 70,
              origin: { y: 0.6 },
            });
          } catch { /* ignore non-critical failure */ }
          onComplete(durationSec);
        } else {
          setCurrentIndex(nasIndex + 1);
        }
        return;
      }

      // Haptic vibration
      triggerHaptic(35);

      const nextCount = Math.min(maxRounds, count + 1);
      const updatedCounts = { ...dhikrCounts, [currentIndex]: nextCount };
      setDhikrCounts(updatedCounts);

      const nowAllDone = (updatedCounts[ikhlasIndex] || 0) >= maxRounds &&
                         (updatedCounts[falaqIndex] || 0) >= maxRounds &&
                         (updatedCounts[nasIndex] || 0) >= maxRounds;

      if (nowAllDone) {
        if (soundEnabled) tasbeehAudio.playCompletionHarmony();
        triggerHaptic([55, 45, 85]);

        setAdvancedIndices((prev) => ({ 
          ...prev, 
          [ikhlasIndex]: true, 
          [falaqIndex]: true, 
          [nasIndex]: true 
        }));

        if (autoAdvance) {
          if (nasIndex >= totalDhikrs - 1) {
            const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
            setIsFinished(true);
            try {
              fireConfetti({
                particleCount: 80,
                spread: 70,
                origin: { y: 0.6 },
              });
            } catch { /* ignore non-critical failure */ }
            onComplete(durationSec);
          } else {
            setCurrentIndex(nasIndex + 1);
          }
        }
        // If !autoAdvance: all 3 reached max, button prompts to advance to next dhikr
      } else {
        if (soundEnabled) {
          tasbeehAudio.playBeadTap(soundProfile);
        }
        const nextTarget = getNextMuawwidhatTarget(currentIndex, updatedCounts);
        setCurrentIndex(nextTarget);
      }
      return;
    }

    // Standard card tap behavior
    // If current dhikr count is already completed, tapping advances to next dhikr (or completes session)
    if (count >= targetCount) {
      setAdvancedIndices((prev) => ({ ...prev, [currentIndex]: true }));
      if (currentIndex >= totalDhikrs - 1) {
        // Complete the entire session!
        const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        setIsFinished(true);

        try {
          fireConfetti({
            particleCount: 80,
            spread: 70,
            origin: { y: 0.6 },
          });
        } catch {
          // ignore if canvas not supported
        }

        onComplete(durationSec);
      } else {
        // Move to next dhikr
        setCurrentIndex((prev) => prev + 1);
      }
      return;
    }

    // Haptic vibration
    triggerHaptic(35);

    const nextCount = count + 1;
    setDhikrCounts((prev) => ({ ...prev, [currentIndex]: nextCount }));

    if (nextCount >= targetCount) {
      if (soundEnabled) {
        tasbeehAudio.playCompletionHarmony();
      }
      triggerHaptic([55, 45, 85]);

      if (autoAdvance || batterySaverMode) {
        // Mode 1 (or Eyes-Free OLED Battery Saver): Auto-advance directly without requiring extra tap
        setAdvancedIndices((prev) => ({ ...prev, [currentIndex]: true }));
        if (currentIndex >= totalDhikrs - 1) {
          const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
          setBatterySaverMode(false);
          setIsFinished(true);
          try {
            fireConfetti({
              particleCount: 80,
              spread: 70,
              origin: { y: 0.6 },
            });
          } catch { /* ignore non-critical failure */ }
          onComplete(durationSec);
        } else {
          setCurrentIndex((prev) => prev + 1);
        }
      }
      // Mode 2: Keep current dhikr visible, user taps once more when ready to advance
    } else {
      if (soundEnabled) {
        if (nextCount % 33 === 0) tasbeehAudio.playWitnessMilestone();
        else tasbeehAudio.playBeadTap(soundProfile);
      }
    }
  };

  // Dedicated tap handler for continuous mode
  const handleContinuousCount = (index: number) => {
    if (isFinished) return;
    const item = effectiveDhikrList[index];
    if (!item) return;

    setCurrentIndex(index);

    const count = dhikrCounts[index] || 0;
    const target = item.count || 1;
    const isDone = count >= target;

    // Check if this item is part of the Mu'awwidhat alternating cycle
    const isMuawwidhatItem = Boolean(
      cycleMuawwidhat && muawwidhatGroup && 
      (index === muawwidhatGroup.ikhlasIndex || 
       index === muawwidhatGroup.falaqIndex || 
       index === muawwidhatGroup.nasIndex)
    );

    if (isMuawwidhatItem && muawwidhatGroup) {
      const { ikhlasIndex, falaqIndex, nasIndex, maxRounds } = muawwidhatGroup;
      const allMuawwidhatDone = (dhikrCounts[ikhlasIndex] || 0) >= maxRounds &&
                                (dhikrCounts[falaqIndex] || 0) >= maxRounds &&
                                (dhikrCounts[nasIndex] || 0) >= maxRounds;

      if (allMuawwidhatDone) {
        setAdvancedIndices((prev) => ({ 
          ...prev, 
          [ikhlasIndex]: true, 
          [falaqIndex]: true, 
          [nasIndex]: true 
        }));
        if (nasIndex + 1 < totalDhikrs) {
          setCurrentIndex(nasIndex + 1);
          scrollToContinuousItem(nasIndex + 1, true);
        } else {
          const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
          setIsFinished(true);
          try {
            fireConfetti({
              particleCount: 80,
              spread: 70,
              origin: { y: 0.6 },
            });
          } catch { /* ignore non-critical failure */ }
          onComplete(durationSec);
        }
        return;
      }

      triggerHaptic(35);

      const next = Math.min(maxRounds, count + 1);
      const updatedCounts = { ...dhikrCounts, [index]: next };
      setDhikrCounts(updatedCounts);

      const nowAllDone = (updatedCounts[ikhlasIndex] || 0) >= maxRounds &&
                         (updatedCounts[falaqIndex] || 0) >= maxRounds &&
                         (updatedCounts[nasIndex] || 0) >= maxRounds;

      if (nowAllDone) {
        if (soundEnabled) tasbeehAudio.playCompletionHarmony();
        triggerHaptic([55, 45, 85]);

        setAdvancedIndices((prev) => ({ 
          ...prev, 
          [ikhlasIndex]: true, 
          [falaqIndex]: true, 
          [nasIndex]: true 
        }));

        if (autoAdvance) {
          if (nasIndex + 1 < totalDhikrs) {
            setTimeout(() => {
              setCurrentIndex(nasIndex + 1);
              scrollToContinuousItem(nasIndex + 1, true);
            }, 220);
          } else {
            const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
            setIsFinished(true);
            try {
              fireConfetti({
                particleCount: 80,
                spread: 70,
                origin: { y: 0.6 },
              });
            } catch { /* ignore non-critical failure */ }
            onComplete(durationSec);
          }
        }
      } else {
        if (soundEnabled) tasbeehAudio.playBeadTap(soundProfile);
        const nextTarget = getNextMuawwidhatTarget(index, updatedCounts);
        setCurrentIndex(nextTarget);
        if (continuousAutoScroll) {
          setTimeout(() => {
            scrollToContinuousItem(nextTarget, true);
          }, 180);
        }
      }
      return;
    }

    // Standard continuous tap behavior
    // If already done, this tap acts as the extra tap to advance/skip or complete
    if (isDone) {
      const allDone = effectiveDhikrList.every((d, i) => (dhikrCounts[i] || 0) >= (d.count || 1));

      if (allDone) {
        const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        setIsFinished(true);
        try {
          fireConfetti({
            particleCount: 80,
            spread: 70,
            origin: { y: 0.6 },
          });
        } catch { /* ignore non-critical failure */ }
        onComplete(durationSec);
      } else if (index + 1 < totalDhikrs) {
        setAdvancedIndices((prev) => ({ ...prev, [index]: true }));
        setCurrentIndex(index + 1);
        if (continuousAutoScroll) {
          scrollToContinuousItem(index + 1, true);
        }
      }
      return;
    }

    triggerHaptic(35);

    const next = count + 1;
    setDhikrCounts((prev) => ({ ...prev, [index]: next }));

    if (next >= target) {
      if (soundEnabled) tasbeehAudio.playCompletionHarmony();
      triggerHaptic([55, 45, 85]);

      // Check if all items completed
      const allDone = effectiveDhikrList.every((d, i) => {
        const c = i === index ? next : (dhikrCounts[i] || 0);
        return c >= (d.count || 1);
      });

      if (autoAdvance) {
        // Immediate mode (autoAdvance = true): advance automatically
        setAdvancedIndices((prev) => ({ ...prev, [index]: true }));
        if (allDone) {
          const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
          setIsFinished(true);
          try {
            fireConfetti({
              particleCount: 80,
              spread: 70,
              origin: { y: 0.6 },
            });
          } catch { /* ignore non-critical failure */ }
          onComplete(durationSec);
        } else if (continuousAutoScroll && index + 1 < totalDhikrs) {
          setTimeout(() => {
            setCurrentIndex(index + 1);
            scrollToContinuousItem(index + 1, true);
          }, 220);
        }
      } else {
        // Manual mode (autoAdvance = false): "ضغطة زيادة للتخطي"
        // Stay on this dhikr! Do NOT scroll away! Do NOT complete yet!
        // The user must press once more to advance to next or finish.
      }
    } else {
      if (soundEnabled) {
        if (next % 33 === 0) tasbeehAudio.playWitnessMilestone();
        else tasbeehAudio.playBeadTap(soundProfile);
      }
    }
  };

  const handleFinishSession = () => {
    const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
    setIsFinished(true);
    try {
      fireConfetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
      });
    } catch { /* ignore non-critical failure */ }
    onComplete(durationSec);
  };

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentIndex < totalDhikrs - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      handleFinishSession();
    }
  };

  const handleResetDhikr = (index: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setDhikrCounts((prev) => ({ ...prev, [index]: 0 }));
    setAdvancedIndices((prev) => ({ ...prev, [index]: false }));
  };

  const handleResetCurrent = (e: React.MouseEvent) => {
    handleResetDhikr(currentIndex, e);
  };

  if (!currentDhikr) return null;

  return createPortal(
    <div 
      ref={playerContainerRef}
      dir="rtl"
      className="fixed inset-0 top-0 left-0 right-0 bottom-0 w-full h-[100dvh] max-h-[100dvh] z-[100] flex flex-col backdrop-blur-2xl text-slate-100 font-tajawal select-none overflow-hidden animate-in fade-in duration-300"
      style={{
        backgroundColor: theme.sessionBgHex,
        backgroundImage: theme.sessionBgGradient,
      }}
    >
      {/* Top Ambient Orbs */}
      <div className={`absolute -top-20 -right-20 w-80 h-80 ${theme.ambientOrb1Class} rounded-full blur-[100px] pointer-events-none transition-all duration-700 ${focusMode ? 'opacity-20' : 'opacity-100'}`} />
      <div className={`absolute -bottom-20 -left-20 w-80 h-80 ${theme.ambientOrb2Class} rounded-full blur-[100px] pointer-events-none transition-all duration-700 ${focusMode ? 'opacity-20' : 'opacity-100'}`} />

      {/* Single-Row Clean Top Header Bar (Theme-isolated so html.light never clashes with player theme) */}
      <header
        className="azkar-player-header sticky top-0 z-30 shrink-0 w-full flex items-center justify-between px-3 sm:px-5 py-2.5 border-b backdrop-blur-xl gap-2 transition-colors duration-300"
        style={
          {
            '--azkar-header-bg': `${theme.sessionBgHex}eb`,
            '--azkar-header-border': theme.isLight
              ? 'rgba(31,36,27,0.12)'
              : 'rgba(248,250,252,0.12)',
            backgroundColor: `${theme.sessionBgHex}eb`,
            borderColor: theme.isLight ? 'rgba(31,36,27,0.12)' : 'rgba(248,250,252,0.12)',
            color: theme.arabicTextColor,
          } as React.CSSProperties
        }
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl transition-colors shrink-0 flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: theme.isLight ? 'rgba(31,36,27,0.07)' : 'rgba(255,255,255,0.08)',
              border: `1px solid ${theme.isLight ? 'rgba(31,36,27,0.14)' : 'rgba(255,255,255,0.14)'}`,
              color: theme.arabicTextColor,
            }}
            title="إغلاق والعودة"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="min-w-0 flex-1">
            <h2
              className="text-xs sm:text-sm font-black truncate leading-tight m-0"
              style={{ color: theme.arabicTextColor }}
            >
              {title}
            </h2>
            <p
              className="text-[10px] sm:text-[11px] whitespace-nowrap m-0"
              style={{
                color: theme.isLight ? 'rgba(31,36,27,0.68)' : 'rgba(248,250,252,0.68)',
              }}
            >
              {viewMode === 'cards'
                ? `${currentIndex + 1} / ${totalDhikrs}`
                : `${continuousCompletedCount} / ${totalDhikrs}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div
            className="flex items-center p-0.5 rounded-xl text-xs shrink-0"
            style={{
              backgroundColor: theme.isLight ? 'rgba(31,36,27,0.07)' : 'rgba(255,255,255,0.07)',
              border: `1px solid ${theme.isLight ? 'rgba(31,36,27,0.12)' : 'rgba(255,255,255,0.12)'}`,
            }}
          >
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className="px-2.5 py-1 rounded-lg font-bold transition-all text-[11px] cursor-pointer whitespace-nowrap"
              style={
                viewMode === 'cards'
                  ? {
                      backgroundColor: theme.isLight ? '#567330' : 'rgba(124,160,79,0.28)',
                      color: theme.isLight ? '#ffffff' : '#f8fafc',
                      border: `1px solid ${theme.isLight ? '#567330' : 'rgba(124,160,79,0.5)'}`,
                    }
                  : {
                      backgroundColor: 'transparent',
                      color: theme.isLight ? 'rgba(31,36,27,0.72)' : 'rgba(248,250,252,0.72)',
                      border: '1px solid transparent',
                    }
              }
            >
              بطاقات
            </button>
            <button
              type="button"
              onClick={() => setViewMode('continuous')}
              className="px-2.5 py-1 rounded-lg font-bold transition-all text-[11px] cursor-pointer whitespace-nowrap"
              style={
                viewMode === 'continuous'
                  ? {
                      backgroundColor: theme.isLight ? '#567330' : 'rgba(124,160,79,0.28)',
                      color: theme.isLight ? '#ffffff' : '#f8fafc',
                      border: `1px solid ${theme.isLight ? '#567330' : 'rgba(124,160,79,0.5)'}`,
                    }
                  : {
                      backgroundColor: 'transparent',
                      color: theme.isLight ? 'rgba(31,36,27,0.72)' : 'rgba(248,250,252,0.72)',
                      border: '1px solid transparent',
                    }
              }
            >
              متواصل
            </button>
          </div>

          <button
            type="button"
            onClick={() => setBatterySaverMode(true)}
            className="w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer shrink-0"
            style={{
              backgroundColor: theme.isLight
                ? 'rgba(166,124,46,0.12)'
                : 'rgba(212,173,84,0.16)',
              border: `1px solid ${
                theme.isLight ? 'rgba(166,124,46,0.32)' : 'rgba(212,173,84,0.38)'
              }`,
              color: theme.isLight ? '#85611e' : '#ecd086',
            }}
            title="وضع توفير البطارية (قراءة بدون نظر للشاشة)"
          >
            <Moon className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => handleToggleFocusMode(!focusMode)}
            className="w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer shrink-0"
            style={{
              backgroundColor: focusMode
                ? theme.isLight
                  ? 'rgba(86,115,48,0.16)'
                  : 'rgba(124,160,79,0.26)'
                : theme.isLight
                  ? 'rgba(31,36,27,0.07)'
                  : 'rgba(255,255,255,0.08)',
              border: `1px solid ${
                focusMode
                  ? theme.isLight
                    ? 'rgba(86,115,48,0.4)'
                    : 'rgba(124,160,79,0.5)'
                  : theme.isLight
                    ? 'rgba(31,36,27,0.14)'
                    : 'rgba(255,255,255,0.14)'
              }`,
              color: focusMode
                ? theme.isLight
                  ? '#3f5721'
                  : '#d4ad54'
                : theme.arabicTextColor,
            }}
            title={focusMode ? 'وضع التركيز مفعّل' : 'تفعيل وضع التركيز'}
          >
            {focusMode ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer shrink-0"
            style={{
              backgroundColor: showSettingsModal
                ? theme.isLight
                  ? 'rgba(86,115,48,0.16)'
                  : 'rgba(124,160,79,0.26)'
                : theme.isLight
                  ? 'rgba(31,36,27,0.07)'
                  : 'rgba(255,255,255,0.08)',
              border: `1px solid ${theme.isLight ? 'rgba(31,36,27,0.14)' : 'rgba(255,255,255,0.14)'}`,
              color: theme.arabicTextColor,
            }}
            title="إعدادات جلسة الأذكار والثيمات"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Subtle Islamic Geometric Pattern matching Tasbeeh & Worship Space */}
      <div className={theme.isLight ? 'text-[#226451]' : 'text-[#efece4]'}>
        <IslamicPatternBg patternId="azkar-player-geo" className="opacity-[0.055]" />
        <IslamicArchOrnament className="w-40 h-48 fixed bottom-20 left-3 pointer-events-none opacity-[0.06]" />
      </div>

      {/* Clear Progress Line */}
      <div
        className="w-full h-1 relative overflow-hidden transition-colors"
        style={{
          backgroundColor: theme.isLight ? 'rgba(22,36,32,0.12)' : 'rgba(255,255,255,0.12)',
        }}
      >
        <div
          className="h-full transition-all duration-300 rounded-full"
          style={{
            width: `${viewMode === 'continuous' ? continuousProgressPercent : overallProgressPercent}%`,
            background: theme.isLight
              ? 'linear-gradient(90deg, #567330, #a67c2e)'
              : 'linear-gradient(90deg, #7ca04f, #d4ad54)',
          }}
        />
      </div>

      {/* Dedicated After-Prayer Counter Sequence Strip (helpful for 33/33/33 + Ayah al-Kursi flow) */}
      {categoryKey === 'after_prayer' && (
        <div
          ref={afterPrayerStripRef}
          className="relative z-20 px-3 sm:px-6 py-2 border-b flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          style={{
            borderColor: theme.isLight ? 'rgba(22,36,32,0.1)' : 'rgba(239,236,228,0.08)',
            backgroundColor: theme.isLight ? 'rgba(246,243,236,0.75)' : 'rgba(17,24,22,0.55)',
          }}
        >
          {effectiveDhikrList.map((d, idx) => {
            const c = dhikrCounts[idx] || 0;
            const tgt = d.count || 1;
            const stepDone = c >= tgt;
            const isActive = idx === currentIndex;
            return (
              <button
                key={idx}
                ref={(el) => {
                  afterPrayerBadgeRefs.current[idx] = el;
                }}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentIndex(idx);
                  if (viewMode === 'continuous') {
                    scrollToContinuousItem(idx, true);
                  }
                }}
                className="shrink-0 h-7 px-2.5 rounded-full text-[11px] font-bold font-mono flex items-center gap-1 transition-all cursor-pointer"
                style={{
                  background: stepDone
                    ? theme.isLight
                      ? 'rgba(190,138,59,0.18)'
                      : 'rgba(214,161,77,0.2)'
                    : isActive
                      ? theme.isLight
                        ? '#226451'
                        : '#439a7e'
                      : theme.isLight
                        ? 'rgba(22,36,32,0.06)'
                        : 'rgba(239,236,228,0.07)',
                  color: stepDone
                    ? theme.isLight
                      ? '#8a6020'
                      : '#e8c078'
                    : isActive
                      ? theme.isLight
                        ? '#f6f3ec'
                        : '#111816'
                      : theme.isLight
                        ? '#4e5e59'
                        : '#c5c2b8',
                }}
              >
                {stepDone && <Check size={11} strokeWidth={2.5} />}
                <span>{idx + 1}</span>
                {tgt > 1 && <span className="opacity-80">({c}/{tgt})</span>}
              </button>
            );
          })}
        </div>
      )}

      {viewMode === 'cards' ? (
        <>
          {/* Main Reading Area — Tasbeeh-style open fullscreen canvas (no boxed card!), tap anywhere to count */}
          <main
            onClick={(e) => {
              if (currentCount < targetCount) {
                spawnAzkarSpark(e, currentDhikr, currentCount + 1, targetCount);
              }
              handleCountTap();
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                if (currentCount < targetCount) {
                  spawnAzkarSpark(undefined, currentDhikr, currentCount + 1, targetCount);
                }
                handleCountTap();
              }
            }}
            className="azkar-player-main flex-1 overflow-y-auto px-6 sm:px-10 py-6 flex flex-col items-center justify-center relative z-10 no-scrollbar cursor-pointer select-none active:scale-[0.998] transition-transform"
            title="اضغط في أي مكان في مساحة الذكر للعد (+1)"
          >
            <div className="max-w-2xl w-full mx-auto text-center space-y-5 pointer-events-none">
              {/* Header inside canvas: Focus Journey Milestones (fixed high-contrast bar!) or Subtle Category */}
              {focusMode ? (
                <div className="space-y-2.5 select-none">
                  <div className="flex items-center justify-center gap-2 text-xs font-bold">
                    <Compass className="w-3.5 h-3.5" style={{ color: '#d4ad54' }} />
                    <span style={{ color: '#ecd086' }}>{currentSegmentName}</span>
                    <span className="opacity-35">•</span>
                    <span style={{ color: theme.arabicTextColor }}>
                      الذكر {currentIndex + 1} من {totalDhikrs}
                    </span>
                  </div>

                  {/* High-contrast Stage Milestones Progress Bar */}
                  <div className="flex items-center justify-center gap-1.5 py-0.5">
                    {Array.from({ length: segmentCount }).map((_, sIdx) => {
                      const isPast = sIdx + 1 < currentSegment;
                      const isExactCurrent = sIdx + 1 === currentSegment;
                      return (
                        <React.Fragment key={sIdx}>
                          <span
                            className="rounded-full transition-all"
                            style={{
                              width: isExactCurrent ? 12 : 9,
                              height: isExactCurrent ? 12 : 9,
                              backgroundColor: isExactCurrent
                                ? '#d4ad54'
                                : isPast
                                  ? '#7ca04f'
                                  : theme.isLight
                                    ? 'rgba(22,36,32,0.2)'
                                    : 'rgba(255,255,255,0.24)',
                              boxShadow: isExactCurrent
                                ? '0 0 0 4px rgba(212, 173, 84, 0.28)'
                                : 'none',
                            }}
                            title={`المقطع ${sIdx + 1}`}
                          />
                          {sIdx < segmentCount - 1 && (
                            <span
                              className="w-8 sm:w-12 h-[2.5px] rounded-full transition-colors"
                              style={{
                                backgroundColor: isPast
                                  ? '#7ca04f'
                                  : theme.isLight
                                    ? 'rgba(22,36,32,0.16)'
                                    : 'rgba(255,255,255,0.18)',
                              }}
                            />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>

                  {/* Alternating Mu'awwidhat indicator in Focus Mode if applicable */}
                  {isCurrentInMuawwidhat && (
                    <div className="pt-1 pointer-events-auto">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleCycleMuawwidhat(!cycleMuawwidhat);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-bold transition-all cursor-pointer select-none ${
                          cycleMuawwidhat
                            ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                            : 'bg-white/5 text-slate-300 border border-white/10 hover:text-white'
                        }`}
                      >
                        <span>
                          {cycleMuawwidhat
                            ? `دورة متناوبة (${currentMuawwidhatRound} من ${muawwidhatGroup?.maxRounds})`
                            : 'قراءة متناوبة: معطّل'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                /* Subtle Category & Mu'awwidhat badge */
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${theme.badgeClass}`}>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{currentDhikr.categoryArabic}</span>
                  </div>
                  {isCurrentInMuawwidhat && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleCycleMuawwidhat(!cycleMuawwidhat);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer pointer-events-auto select-none ${
                        cycleMuawwidhat
                          ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                          : 'bg-white/5 text-slate-300 border border-white/10 hover:text-white'
                      }`}
                      title="التبديل بين القراءة المتناوبة دورة دورة أو التكرار المعتاد 3 مرات"
                    >
                      <span>
                        {cycleMuawwidhat
                          ? `دورة متناوبة (${currentMuawwidhatRound} من ${muawwidhatGroup?.maxRounds})`
                          : 'قراءة متناوبة: معطّل'}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {/* Tahlil count 10 vs 100 inline switcher */}
              {isTahlilDhikr(currentDhikr) && (
                <div className="flex items-center justify-center pt-1 pointer-events-auto">
                  <div className="inline-flex items-center p-1 rounded-full bg-white/5 border border-white/10 text-xs select-none gap-1 shadow-sm">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleTahlilCount(10);
                      }}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        tahlilCount === 10
                          ? 'bg-amber-400 text-slate-950 shadow-sm'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      10 مرات (ميسر)
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleTahlilCount(100);
                      }}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        tahlilCount === 100
                          ? 'bg-amber-400 text-slate-950 shadow-sm'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      100 مرة
                    </button>
                  </div>
                </div>
              )}

              {/* Dhikr Paragraphs — Pure & centered directly on Tasbeeh canvas (no Tadabbur button in tap zone) */}
              <div className="py-3 px-1">
                {currentDhikr.paragraphs.map((para, i) => (
                  <p
                    key={i}
                    className="dhikr-text text-center leading-[2.25] mb-4 last:mb-0 transition-all duration-200 font-tajawal"
                    style={{
                      color: theme.arabicTextColor,
                      fontSize: fontSizeMultiplier === 1.2 ? '1.6rem' : fontSizeMultiplier === 0.9 ? '1.2rem' : '1.42rem',
                    }}
                  >
                    {para}
                  </p>
                ))}
              </div>
            </div>
          </main>

          {/* Bottom Counter Dock — Serene Tasbeeh-inspired Thumb Zone */}
          <footer
            className={`relative z-20 px-4 sm:px-6 pt-3 border-t backdrop-blur-xl transition-colors duration-300 ${theme.dockBgStyle}`}
            style={{
              backgroundColor: `${theme.sessionBgHex}e8`,
              paddingBottom: 'max(0.9rem, env(safe-area-inset-bottom))',
            }}
          >
            <div className="max-w-md mx-auto flex items-center justify-between gap-2.5">
              {/* Previous Dhikr */}
              <button
                type="button"
                onClick={handlePrev}
                disabled={currentIndex === 0}
                className="w-11 h-11 rounded-2xl flex items-center justify-center disabled:opacity-25 disabled:pointer-events-none transition-all cursor-pointer active:scale-95"
                style={{
                  background: theme.isLight ? 'rgba(22,36,32,0.06)' : 'rgba(239,236,228,0.07)',
                  border: `1px solid ${theme.isLight ? 'rgba(22,36,32,0.12)' : 'rgba(239,236,228,0.12)'}`,
                  color: theme.arabicTextColor,
                }}
                title="الذكر السابق"
              >
                <ChevronRight size={19} strokeWidth={1.75} />
              </button>

              {/* Reset (subtle icon) */}
              <button
                type="button"
                onClick={handleResetCurrent}
                disabled={currentCount === 0}
                className="w-10 h-10 rounded-2xl flex items-center justify-center disabled:opacity-25 disabled:pointer-events-none transition-all cursor-pointer active:scale-95"
                style={{
                  background: theme.isLight ? 'rgba(22,36,32,0.05)' : 'rgba(239,236,228,0.06)',
                  color: theme.arabicTextColor,
                }}
                title="إعادة ضبط عداد الذكر الحالي"
              >
                <RotateCcw size={16} strokeWidth={1.75} />
              </button>

              {/* Center Serene Circular Counter Ring */}
              {(() => {
                const ringR = 26;
                const ringC = 2 * Math.PI * ringR;
                const ratio = Math.min(1, currentCount / Math.max(1, targetCount));
                const isRingDone = currentCount >= targetCount;
                return (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (currentCount < targetCount) {
                        spawnAzkarSpark(e, currentDhikr, currentCount + 1, targetCount);
                      }
                      handleCountTap();
                    }}
                    className="flex-1 max-w-[210px] h-16 px-4 rounded-3xl flex items-center justify-center gap-3 cursor-pointer select-none transition-all active:scale-95"
                    style={{
                      background: isRingDone
                        ? theme.isLight
                          ? 'rgba(190,138,59,0.16)'
                          : 'rgba(214,161,77,0.18)'
                        : theme.isLight
                          ? '#226451'
                          : '#439a7e',
                      color: isRingDone
                        ? theme.isLight
                          ? '#8a6020'
                          : '#e8c078'
                        : theme.isLight
                          ? '#f6f3ec'
                          : '#111816',
                      border: `1px solid ${
                        isRingDone
                          ? theme.isLight
                            ? 'rgba(190,138,59,0.45)'
                            : 'rgba(214,161,77,0.45)'
                          : 'transparent'
                      }`,
                    }}
                  >
                    <div className="relative w-12 h-12 flex items-center justify-center shrink-0">
                      <svg className="w-12 h-12 -rotate-90" viewBox="0 0 60 60">
                        <circle
                          cx="30"
                          cy="30"
                          r={ringR}
                          fill="none"
                          stroke="currentColor"
                          strokeOpacity="0.22"
                          strokeWidth="3.5"
                        />
                        <circle
                          cx="30"
                          cy="30"
                          r={ringR}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          strokeDasharray={ringC}
                          strokeDashoffset={ringC * (1 - ratio)}
                          className="transition-all duration-300"
                        />
                      </svg>
                      <span className="absolute text-sm font-black font-mono">
                        {isRingDone ? <Check size={17} strokeWidth={2.5} /> : currentCount}
                      </span>
                    </div>

                    <div className="text-right min-w-0">
                      <div className="text-sm font-black font-mono leading-tight">
                        {currentCount} / {targetCount}
                      </div>
                      <div className="text-[11px] font-bold opacity-85 truncate max-w-[110px]">
                        {muawwidhatStatusText
                          ? 'دورة متناوبة'
                          : remainingInCurrent > 0
                            ? `متبقي ${remainingInCurrent}`
                            : currentIndex < totalDhikrs - 1
                              ? 'اضغط للتالي'
                              : 'اضغط للختام'}
                      </div>
                    </div>
                  </button>
                );
              })()}

              {/* Inline Smart Tasbeeh Button (always available for every dhikr, even 1x!) */}
              <button
                type="button"
                onClick={() => setInlineTasbeehIndex(currentIndex)}
                className="w-10 h-10 rounded-2xl flex items-center justify-center transition-all cursor-pointer active:scale-95"
                style={{
                  background: theme.isLight ? 'rgba(166,124,46,0.14)' : 'rgba(212,173,84,0.16)',
                  border: `1px solid ${theme.isLight ? 'rgba(166,124,46,0.35)' : 'rgba(212,173,84,0.35)'}`,
                  color: theme.isLight ? '#85611e' : '#ecd086',
                }}
                title="فتح السبحة الذكية لهذا الذكر"
              >
                <TasbeehIcon size={18} />
              </button>

              {/* Next Dhikr / Finish */}
              <button
                type="button"
                onClick={handleNext}
                className="w-11 h-11 rounded-2xl flex items-center justify-center transition-all cursor-pointer active:scale-95"
                style={{
                  background:
                    currentIndex === totalDhikrs - 1
                      ? theme.isLight
                        ? 'rgba(190,138,59,0.18)'
                        : 'rgba(214,161,77,0.2)'
                      : theme.isLight
                        ? 'rgba(22,36,32,0.06)'
                        : 'rgba(239,236,228,0.07)',
                  border: `1px solid ${theme.isLight ? 'rgba(22,36,32,0.12)' : 'rgba(239,236,228,0.12)'}`,
                  color:
                    currentIndex === totalDhikrs - 1
                      ? theme.isLight
                        ? '#8a6020'
                        : '#e8c078'
                      : theme.arabicTextColor,
                }}
                title={currentIndex < totalDhikrs - 1 ? 'الذكر التالي' : 'إنهاء الجلسة'}
              >
                {currentIndex < totalDhikrs - 1 ? (
                  <ChevronLeft size={19} strokeWidth={1.75} />
                ) : (
                  <Check size={19} strokeWidth={2.25} />
                )}
              </button>
            </div>
          </footer>
        </>
      ) : (
        /* Continuous / Vertical Reading Feed */
        <main
          ref={continuousFeedRef}
          onScroll={handleContinuousScroll}
          className="azkar-player-main flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-5 space-y-5 overflow-y-auto pb-28 no-scrollbar"
        >
          {effectiveDhikrList.map((item, idx) => {
            const count = dhikrCounts[idx] || 0;
            const target = item.count || 1;
            const isDone = count >= target;
            const remaining = Math.max(0, target - count);
            const isWaitingForExtraTap = isDone && !autoAdvance;
            const allDone = effectiveDhikrList.every((d, i) => (dhikrCounts[i] || 0) >= (d.count || 1));

            return (
              <div
                key={idx}
                ref={(el) => {
                  continuousItemRefs.current[idx] = el;
                }}
                onClick={(e) => {
                  if (!isDone) {
                    spawnAzkarSpark(e, item, count + 1, target);
                  }
                  handleContinuousCount(idx);
                }}
                className={`rounded-3xl p-5 sm:p-6 border transition-all text-right space-y-4 select-none cursor-pointer active:scale-[0.995] ${
                  isWaitingForExtraTap
                    ? theme.cardBorderWaiting
                    : isDone
                      ? theme.cardBorderDone
                      : focusMode
                        ? `${theme.cardBorderFocus} ${theme.cardBgFocus}`
                        : `${theme.cardBorderNormal} ${theme.cardBgNormal}`
                }`}
                style={{
                  backgroundColor: theme.isLight ? '#fbf9f4' : undefined,
                }}
                title={
                  isWaitingForExtraTap
                    ? (allDone ? 'اكتملت الأذكار! اضغط في أي مكان للإنهاء' : 'اكتمل الذكر! اضغط في أي مكان للمتابعة للذكر التالي')
                    : isDone
                      ? (idx + 1 < totalDhikrs ? 'اكتمل هذا الذكر - اضغط للانتقال للذكر التالي' : 'اكتمل هذا الذكر')
                      : 'اضغط في أي مكان داخل البطاقة للعد (+1)'
                }
              >
                {/* Item Header — Secondary tools (Tasbeeh & Reset) moved cleanly to TOP away from thumb tap zone */}
                <div
                  className="flex items-center justify-between gap-2 pb-2.5 border-b"
                  style={{ borderColor: theme.isLight ? 'rgba(22,36,32,0.09)' : 'rgba(239,236,228,0.08)' }}
                >
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${theme.badgeClass}`}>
                      {idx + 1} / {totalDhikrs}
                    </span>
                    {!focusMode && (
                      <span className={`text-[11px] font-medium truncate ${theme.secondaryTextColor}`}>
                        {item.categoryArabic}
                      </span>
                    )}
                    {cycleMuawwidhat && muawwidhatGroup && (idx === muawwidhatGroup.ikhlasIndex || idx === muawwidhatGroup.falaqIndex || idx === muawwidhatGroup.nasIndex) && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/30">
                        دورة متناوبة
                      </span>
                    )}
                    {isTahlilDhikr(item) && (
                      <div className="inline-flex items-center p-0.5 rounded-full bg-white/5 border border-white/10 text-xs select-none">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleTahlilCount(10);
                          }}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition-all cursor-pointer ${
                            tahlilCount === 10
                              ? 'bg-amber-400 text-slate-950 shadow-sm'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          10 مرات
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleTahlilCount(100);
                          }}
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all cursor-pointer ${
                            tahlilCount === 100
                              ? 'bg-amber-400 text-slate-950 shadow-sm'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          100 مرة
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Top-left tools (out of bottom thumb tap zone — Tasbeeh always visible!) */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isDone && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInlineTasbeehIndex(idx);
                        }}
                        className="w-8 h-8 rounded-xl flex items-center justify-center transition-all cursor-pointer active:scale-95"
                        style={{
                          background: theme.isLight ? 'rgba(166,124,46,0.14)' : 'rgba(212,173,84,0.16)',
                          color: theme.isLight ? '#85611e' : '#ecd086',
                        }}
                        title="فتح السبحة الذكية لهذا الذكر"
                      >
                        <TasbeehIcon size={15} />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => handleResetDhikr(idx, e)}
                      disabled={count === 0}
                      className="w-8 h-8 rounded-xl flex items-center justify-center transition-all disabled:opacity-25 disabled:pointer-events-none cursor-pointer active:scale-95"
                      style={{
                        background: theme.isLight ? 'rgba(22,36,32,0.06)' : 'rgba(239,236,228,0.07)',
                        color: theme.arabicTextColor,
                      }}
                      title="إعادة ضبط عداد هذا الذكر"
                    >
                      <RotateCcw size={14} strokeWidth={1.75} />
                    </button>

                    <span
                      className="px-2.5 py-1 rounded-xl font-mono text-xs font-black"
                      style={{
                        background: isDone
                          ? theme.isLight
                            ? 'rgba(190,138,59,0.16)'
                            : 'rgba(214,161,77,0.18)'
                          : theme.isLight
                            ? 'rgba(34,100,81,0.12)'
                            : 'rgba(67,154,126,0.16)',
                        color: isDone
                          ? theme.isLight
                            ? '#8a6020'
                            : '#e8c078'
                          : theme.isLight
                            ? '#1a5241'
                            : '#6ec4a7',
                      }}
                    >
                      {count}/{target}
                    </span>
                  </div>
                </div>

                {/* Paragraphs */}
                <div className="space-y-3 py-1">
                  {item.paragraphs.map((para, pIdx) => (
                    <p
                      key={pIdx}
                      className="dhikr-text text-right leading-[2.2] transition-all duration-200 font-tajawal"
                      style={{
                        color: theme.arabicTextColor,
                        fontSize: fontSizeMultiplier === 1.2 ? '1.45rem' : fontSizeMultiplier === 0.9 ? '1.1rem' : '1.25rem',
                      }}
                    >
                      {para}
                    </p>
                  ))}
                </div>

                {/* Virtue / Reference removed from tap zone for distraction-free counting */}

                {/* Clean Bottom Tap Hint (no cluttered buttons in thumb tap area!) */}
                <div
                  className="pt-2.5 border-t flex items-center justify-between gap-2 text-xs font-bold"
                  style={{ borderColor: theme.isLight ? 'rgba(22,36,32,0.08)' : 'rgba(239,236,228,0.08)' }}
                >
                  {isWaitingForExtraTap ? (
                    <span className={`${theme.completedText} flex items-center gap-1.5`}>
                      <Check size={14} strokeWidth={2.5} />
                      <span>{allDone ? 'اكتملت الأذكار — انقر للختام' : 'اكتمل الذكر — انقر للانتقال للتالي'}</span>
                    </span>
                  ) : isDone ? (
                    <span className={`${theme.completedText} flex items-center gap-1.5`}>
                      <Check size={14} strokeWidth={2.5} />
                      <span>مكتمل ({target}/{target})</span>
                    </span>
                  ) : (
                    <span className={theme.secondaryTextColor}>
                      انقر في أي مكان بالبطاقة للعد · متبقي{' '}
                      <strong className={`${theme.accentPrimary} font-mono`}>{remaining}</strong>
                    </span>
                  )}

                  {target > 1 && target <= 7 && (
                    <div className="flex items-center gap-1">
                      {Array.from({ length: target }).map((_, dotIdx) => (
                        <span
                          key={dotIdx}
                          className="w-2 h-2 rounded-full transition-all"
                          style={{
                            background:
                              dotIdx < count
                                ? theme.isLight
                                  ? '#226451'
                                  : '#439a7e'
                                : theme.isLight
                                  ? 'rgba(22,36,32,0.16)'
                                  : 'rgba(239,236,228,0.18)',
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Bottom Session Completion Button for Continuous View */}
          <div className="pt-6 pb-12 text-center">
            <button
              type="button"
              onClick={handleFinishSession}
              className={`w-full max-w-sm mx-auto py-3.5 px-6 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 ${theme.accentPrimary} font-bold text-sm shadow-md transition-all cursor-pointer flex items-center justify-center gap-2`}
            >
              <Check className={`w-4 h-4 ${theme.completedText}`} />
              <span>إنهاء وختام الجلسة 🤍</span>
            </button>
          </div>
        </main>
      )}

      {/* Clean, Simple, Theme-Harmonized Session Settings Modal */}
      {showSettingsModal && (() => {
        const isL = Boolean(theme.isLight);
        const modalBg = isL ? '#fbf8f1' : '#121b15';
        const cardBg = isL ? '#f0ebe0' : 'rgba(255, 250, 238, 0.05)';
        const borderCol = isL ? 'rgba(94, 84, 62, 0.16)' : 'rgba(235, 226, 204, 0.12)';
        const inkMain = isL ? '#1f241b' : '#f8fafc';
        const inkMuted = isL ? '#6b6a5e' : '#a6aba4';
        const primaryCol = isL ? '#567330' : '#7ca04f';
        const onPrimaryCol = '#ffffff';
        const coreThemes: DhikrThemeId[] = ['mushaf_olive', 'mushaf_light', 'sanctuary_teal', 'serenity'];

        const renderToggleRow = (
          label: string,
          desc: string,
          checked: boolean,
          onToggle: () => void,
          icon?: React.ReactNode
        ) => (
          <div
            className="p-3 rounded-2xl flex items-center justify-between gap-3"
            style={{ backgroundColor: cardBg, border: `1px solid ${borderCol}` }}
          >
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: inkMain }}>
                {icon}
                <span>{label}</span>
              </div>
              <p className="text-[11px] m-0 mt-0.5 leading-snug" style={{ color: inkMuted }}>
                {desc}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={checked}
              onClick={onToggle}
              className="relative w-11 h-6 rounded-full transition-colors duration-200 cursor-pointer shrink-0"
              style={{
                backgroundColor: checked ? primaryCol : isL ? 'rgba(31,36,27,0.16)' : 'rgba(255,255,255,0.14)',
              }}
            >
              <span
                className="absolute top-0.5 w-5 h-5 rounded-full transition-all duration-200 shadow-sm"
                style={{
                  right: checked ? '2px' : '22px',
                  backgroundColor: '#ffffff',
                }}
              />
            </button>
          </div>
        );

        return (
          <div
            className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150 select-none"
            onClick={() => setShowSettingsModal(false)}
          >
            <div
              className="w-full sm:max-w-md max-h-[86vh] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden text-right font-tajawal"
              style={{ backgroundColor: modalBg, border: `1px solid ${borderCol}`, color: inkMain }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0"
                style={{ borderColor: borderCol }}
              >
                <div className="flex items-center gap-2">
                  <Settings size={17} strokeWidth={1.75} style={{ color: primaryCol }} />
                  <h3 className="text-sm font-black m-0" style={{ color: inkMain }}>
                    إعدادات الجلسة
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className="w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer"
                  style={{ backgroundColor: cardBg, color: inkMain }}
                  title="إغلاق"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 no-scrollbar">
                <div className="space-y-2">
                  <div className="text-xs font-bold" style={{ color: inkMuted }}>
                    مظهر القراءة
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {coreThemes.map((thId) => {
                      const th = DHIKR_THEMES[thId];
                      const active = sessionTheme === thId;
                      return (
                        <button
                          key={thId}
                          type="button"
                          onClick={() => handleSelectTheme(thId)}
                          className="p-2.5 rounded-2xl text-right flex items-center gap-2.5 cursor-pointer transition-all"
                          style={{
                            backgroundColor: cardBg,
                            border: `1.5px solid ${active ? primaryCol : borderCol}`,
                          }}
                        >
                          <span
                            className="w-7 h-7 rounded-xl shrink-0 border flex items-center justify-center text-[10px] font-bold"
                            style={{
                              backgroundColor: th.preview.bgHex,
                              borderColor: th.preview.borderHex,
                              color: th.preview.textHex,
                            }}
                          >
                            {active ? <Check size={13} strokeWidth={2.5} /> : 'ذ'}
                          </span>
                          <span className="text-xs font-bold truncate" style={{ color: inkMain }}>
                            {th.nameArabic}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold" style={{ color: inkMuted }}>
                    حجم الخط
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { val: 0.9, label: 'صغير' },
                      { val: 1, label: 'عادي' },
                      { val: 1.2, label: 'كبير' },
                    ].map((opt) => {
                      const active = fontSizeMultiplier === opt.val;
                      return (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => setFontSizeMultiplier(opt.val)}
                          className="h-9 rounded-xl text-xs font-bold cursor-pointer transition-all"
                          style={{
                            backgroundColor: active ? primaryCol : cardBg,
                            color: active ? onPrimaryCol : inkMain,
                            border: `1px solid ${active ? primaryCol : borderCol}`,
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  {renderToggleRow(
                    'أصوات النقر',
                    'صوت خرز طبيعي هادئ عند العدّ وعند اكتمال الذكر',
                    soundEnabled,
                    () => setSoundEnabled((v) => !v),
                    soundEnabled ? <Volume2 size={14} style={{ color: primaryCol }} /> : <VolumeX size={14} style={{ color: inkMuted }} />
                  )}

                  {soundEnabled && (
                    <div className="grid grid-cols-3 gap-1.5 pb-1">
                      {TASBEEH_SOUND_PROFILES.map((p) => {
                        const active = soundProfile === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSoundProfileState(p.id);
                              setTasbeehSoundProfile(p.id);
                              tasbeehAudio.playBeadTap(p.id);
                            }}
                            className="h-8 px-2 rounded-xl text-[11px] font-bold cursor-pointer transition-all"
                            style={{
                              backgroundColor: active ? primaryCol : cardBg,
                              color: active ? onPrimaryCol : inkMain,
                              border: `1px solid ${active ? primaryCol : borderCol}`,
                            }}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {renderToggleRow(
                    'انتقال تلقائي للذكر التالي',
                    'ينتقل مباشرة فور اكتمال العدد المطلوب',
                    autoAdvance,
                    () => handleToggleAutoAdvance(!autoAdvance)
                  )}
                  {renderToggleRow(
                    'تمرير تلقائي في الوضع المتواصل',
                    'يثبت الذكر التالي تلقائياً في مكان مريح للإبهام',
                    continuousAutoScroll,
                    () => handleToggleContinuousAutoScroll(!continuousAutoScroll)
                  )}
                  {renderToggleRow(
                    'المعوذات والإخلاص بالتناوب',
                    'قراءة الإخلاص ثم الفلق ثم الناس دورة دورة',
                    cycleMuawwidhat,
                    () => handleToggleCycleMuawwidhat(!cycleMuawwidhat)
                  )}
                  {renderToggleRow(
                    'إدراج الاستغفار اليومي (100 مرة)',
                    'تضمين الاستغفار ضمن جلسة الصباح والمساء',
                    includeIstighfar,
                    () => handleToggleIncludeIstighfar(!includeIstighfar)
                  )}
                </div>
              </div>

              <div className="px-5 py-3 border-t shrink-0" style={{ borderColor: borderCol }}>
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className="w-full h-10 rounded-2xl text-xs font-black cursor-pointer flex items-center justify-center gap-1.5"
                  style={{ backgroundColor: primaryCol, color: onPrimaryCol }}
                >
                  <Check size={15} strokeWidth={2.5} />
                  <span>تم</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Resume Previous Session Prompt */}
      {pendingResumeDraft && !isFinished && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/65 backdrop-blur-md animate-in fade-in duration-200">
          <div
            className="w-full max-w-sm rounded-3xl p-6 text-center space-y-4 shadow-2xl font-tajawal"
            style={{
              backgroundColor: theme.isLight ? '#fbf8f1' : '#121b15',
              border: `1px solid ${theme.isLight ? 'rgba(94,84,62,0.2)' : 'rgba(212,173,84,0.35)'}`,
              color: theme.arabicTextColor,
            }}
          >
            <div
              className="w-12 h-12 mx-auto rounded-2xl flex items-center justify-center"
              style={{
                backgroundColor: theme.isLight ? 'rgba(86,115,48,0.12)' : 'rgba(124,160,79,0.18)',
                color: theme.isLight ? '#567330' : '#d4ad54',
              }}
            >
              <RotateCcw size={22} />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-black m-0" style={{ color: theme.arabicTextColor }}>
                متابعة الجلسة السابقة؟
              </h3>
              <p
                className="text-xs m-0 leading-relaxed"
                style={{ color: theme.isLight ? '#6b6a5e' : '#a6aba4' }}
              >
                توقفت عند الذكر{' '}
                <strong style={{ color: theme.isLight ? '#567330' : '#ecd086' }}>
                  {Math.min(pendingResumeDraft.currentIndex + 1, totalDhikrs)}
                </strong>{' '}
                من {totalDhikrs} في «{title}»
              </p>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={handleResumeDraft}
                className="w-full h-11 rounded-2xl text-sm font-black cursor-pointer transition-all active:scale-95"
                style={{
                  backgroundColor: theme.isLight ? '#567330' : '#7ca04f',
                  color: '#ffffff',
                }}
              >
                متابعة من حيث توقفت
              </button>
              <button
                type="button"
                onClick={handleResetDraftAndStartFresh}
                className="w-full h-10 rounded-2xl text-xs font-bold cursor-pointer transition-all active:scale-95"
                style={{
                  backgroundColor: theme.isLight ? '#f0ebe0' : 'rgba(255,255,255,0.08)',
                  border: `1px solid ${theme.isLight ? 'rgba(94,84,62,0.16)' : 'rgba(255,255,255,0.14)'}`,
                  color: theme.arabicTextColor,
                }}
              >
                البدء من جديد (إعادة ضبط)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Completion Modal */}
      {isFinished && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-2xl animate-in fade-in duration-300">
          <div className="relative w-full max-w-md liquid-glass-card rounded-3xl p-6 sm:p-7 shadow-2xl border-white/15 text-center font-tajawal space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-white/5 border border-white/10 mx-auto flex items-center justify-center text-2xl shadow-inner">
              🤍
            </div>

            <div>
              <h3 className="text-2xl font-black text-white">الحمد لله 🤍</h3>
              <p className={`text-sm ${theme.accentPrimary} font-bold mt-1`}>أتممت {title}</p>
            </div>

            {/* Stats: Count & Duration */}
            <div className="grid grid-cols-2 gap-3 my-2">
              <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                <div className={`text-lg font-black ${theme.accentPrimary}`}>{totalDhikrs}</div>
                <div className="text-[11px] text-slate-400">إجمالي الأذكار</div>
              </div>
              <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                <div className={`text-lg font-black ${theme.accentPrimary}`}>
                  {Math.round((Date.now() - startTimeRef.current) / 1000) < 60
                    ? `${Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000))} ثانية`
                    : `${Math.round((Date.now() - startTimeRef.current) / 60000)} دقيقة`}
                </div>
                <div className="text-[11px] text-slate-400">المدة المستغرقة</div>
              </div>
            </div>

            {/* Reflection / Companion Dhikr (ذكر رافقني اليوم) */}
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 text-right space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400/20" />
                  <span>ذكر رافق قلبك اليوم</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowCompanionPicker((prev) => !prev)}
                  className={`text-[11px] ${theme.accentPrimary} hover:opacity-80 underline cursor-pointer`}
                >
                  {selectedCompanionDhikr !== null ? 'تغيير الذكر' : 'اختر ذكرًا'}
                </button>
              </div>

              {selectedCompanionDhikr !== null && effectiveDhikrList[selectedCompanionDhikr] ? (
                <div className="p-2.5 rounded-xl bg-white/5 border border-white/15 text-xs text-slate-200 leading-relaxed">
                  <p className="font-semibold line-clamp-3">
                    « {effectiveDhikrList[selectedCompanionDhikr].text} »
                  </p>
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  هل استوقفك ذكر في هذه الجلسة وتود استصحابه في يومك؟
                </p>
              )}

              {/* Companion Picker Dropdown / List */}
              {showCompanionPicker && (
                <div className="max-h-44 overflow-y-auto space-y-1.5 pt-2 border-t border-white/10 no-scrollbar">
                  {effectiveDhikrList.map((d, dIdx) => (
                    <button
                      key={dIdx}
                      type="button"
                      onClick={() => {
                        handleSelectCompanionDhikr(dIdx);
                        setShowCompanionPicker(false);
                      }}
                      className={`w-full text-right p-2 rounded-xl text-xs transition-all flex items-start gap-2 cursor-pointer ${
                        selectedCompanionDhikr === dIdx
                          ? `${theme.badgeClass} font-bold border`
                          : 'hover:bg-white/5 text-slate-300'
                      }`}
                    >
                      <span className="text-[10px] text-slate-500 shrink-0 font-mono">#{dIdx + 1}</span>
                      <span className="truncate">{d.text}</span>
                    </button>
                  ))}
                  {selectedCompanionDhikr !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        handleSelectCompanionDhikr(null);
                        setShowCompanionPicker(false);
                      }}
                      className="w-full text-center py-1 text-[11px] text-slate-500 hover:text-slate-300"
                    >
                      إلغاء التحديد
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              onClick={onClose}
              className={`w-full py-3 px-6 rounded-2xl ${theme.accentGradient} text-slate-950 font-black text-sm shadow-lg hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer`}
            >
              إنهاء
            </button>
          </div>
        </div>
      )}

      {/* Floating Dhikr Sparks for AzkarPlayer */}
      {tapSparks.length > 0 && (
        <div className="fixed inset-0 z-[130] pointer-events-none overflow-hidden" dir="rtl">
          {tapSparks.map((sp) => (
            <span
              key={sp.id}
              className="worship-dhikr-spark fixed font-tajawal font-black whitespace-nowrap select-none"
              style={{
                left: `${sp.x}px`,
                top: `${sp.y - 14}px`,
                fontSize: sp.isMilestone ? '1.12rem' : '0.95rem',
                color: theme.isLight
                  ? sp.isMilestone
                    ? '#85611e'
                    : '#567330'
                  : sp.isMilestone
                    ? '#fde68a'
                    : '#ecd086',
              }}
            >
              {sp.text}
            </span>
          ))}
        </div>
      )}

      {/* OLED Battery Saver / Eyes-Free Blind-Tap Overlay for Adhkar Session */}
      <OledBatterySaverOverlay
        open={batterySaverMode && !isFinished}
        dhikrText={currentDhikr.text}
        subtitleLabel={`${title} · ${currentIndex + 1} / ${totalDhikrs}`}
        currentCount={currentCount}
        targetCount={targetCount}
        onTap={() => handleCountTap()}
        onExit={() => setBatterySaverMode(false)}
      />

      {/* Inline Smart Tasbeeh Overlay */}
      {inlineTasbeehIndex !== null && effectiveDhikrList[inlineTasbeehIndex] && (
        <InlineTasbeehOverlay
          open={true}
          dhikrText={effectiveDhikrList[inlineTasbeehIndex].text}
          initialCount={dhikrCounts[inlineTasbeehIndex] || 0}
          targetCount={effectiveDhikrList[inlineTasbeehIndex].count || 1}
          soundEnabled={soundEnabled}
          onSyncCount={(newCount) => {
            const idx = inlineTasbeehIndex;
            setDhikrCounts((prev) => ({ ...prev, [idx]: newCount }));
          }}
          onComplete={() => {
            const idx = inlineTasbeehIndex;
            const itemTarget = effectiveDhikrList[idx]?.count || 1;
            setDhikrCounts((prev) => ({ ...prev, [idx]: itemTarget }));
            if (idx < totalDhikrs - 1) {
              const nextIdx = idx + 1;
              setCurrentIndex(nextIdx);
              setInlineTasbeehIndex(nextIdx);
              if (viewMode === 'continuous' && continuousAutoScroll) {
                setTimeout(() => scrollToContinuousItem(nextIdx, true), 200);
              }
            } else {
              setInlineTasbeehIndex(null);
              const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
              setIsFinished(true);
              try {
                fireConfetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
              } catch { /* ignore non-critical failure */ }
              onComplete(durationSec);
            }
          }}
          onClose={() => setInlineTasbeehIndex(null)}
        />
      )}
    </div>,
    document.body
  );
};
