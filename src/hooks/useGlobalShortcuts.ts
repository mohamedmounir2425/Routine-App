import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CHORD_WINDOW_MS } from '../shared/shortcuts/shortcutsRegistry';
import { hasOpenBlockingOverlay, isEditableTarget } from '../shared/shortcuts/shortcutGuards';
import { matchGlobalShortcut } from '../shared/shortcuts/shortcutMatcher';

export const OPEN_COMMAND_PALETTE_EVENT = 'lifeos:open-command-palette';
export const TOGGLE_SHORTCUTS_MODAL_EVENT = 'lifeos:toggle-shortcuts-modal';
export const TOGGLE_QUICK_NOTES_EVENT = 'lifeos:toggle-quick-notes';

interface UseGlobalShortcutsOptions {
  enabledSpaces?: string[];
  isWorkoutActive?: boolean;
  isAuthBlocked?: boolean;
}

export function useGlobalShortcuts({
  enabledSpaces,
  isWorkoutActive = false,
  isAuthBlocked = false,
}: UseGlobalShortcutsOptions) {
  const navigate = useNavigate();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [quickNotesOpen, setQuickNotesOpen] = useState(false);
  const [armedChord, setArmedChord] = useState(false);
  const chordTimerRef = useRef<number | null>(null);
  const armedRef = useRef(false);

  const clearChord = () => {
    if (chordTimerRef.current !== null) {
      window.clearTimeout(chordTimerRef.current);
      chordTimerRef.current = null;
    }
    armedRef.current = false;
    setArmedChord(false);
  };

  useEffect(() => {
    const onOpenPalette = () => {
      clearChord();
      setShortcutsOpen(false);
      setPaletteOpen(true);
    };
    const onToggleShortcuts = () => {
      clearChord();
      setPaletteOpen(false);
      setShortcutsOpen((prev) => !prev);
    };
    const onToggleQuickNotes = () => {
      clearChord();
      setPaletteOpen(false);
      setShortcutsOpen(false);
      setQuickNotesOpen((prev) => !prev);
    };
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpenPalette);
    window.addEventListener(TOGGLE_SHORTCUTS_MODAL_EVENT, onToggleShortcuts);
    window.addEventListener(TOGGLE_QUICK_NOTES_EVENT, onToggleQuickNotes);
    return () => {
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpenPalette);
      window.removeEventListener(TOGGLE_SHORTCUTS_MODAL_EVENT, onToggleShortcuts);
      window.removeEventListener(TOGGLE_QUICK_NOTES_EVENT, onToggleQuickNotes);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isAuthBlocked) return;
      const isEditable = isEditableTarget(e.target, document.activeElement);
      const hasBlockingOverlay = hasOpenBlockingOverlay();

      const match = matchGlobalShortcut(e, {
        isEditable,
        hasBlockingOverlay,
        isWorkoutActive,
        chordArmed: armedRef.current,
        enabledSpaces,
      });

      if (!match) return;

      if (match.kind === 'toggle_palette') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        clearChord();
        setShortcutsOpen(false);
        setPaletteOpen((prev) => !prev);
        return;
      }

      if (match.kind === 'toggle_quick_notes') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        clearChord();
        setPaletteOpen(false);
        setShortcutsOpen(false);
        setQuickNotesOpen((prev) => !prev);
        return;
      }

      if (match.kind === 'toggle_help') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        clearChord();
        setPaletteOpen(false);
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (match.kind === 'arm_chord') {
        e.preventDefault();
        clearChord();
        armedRef.current = true;
        setArmedChord(true);
        chordTimerRef.current = window.setTimeout(() => {
          armedRef.current = false;
          setArmedChord(false);
          chordTimerRef.current = null;
        }, CHORD_WINDOW_MS);
        return;
      }

      if (match.kind === 'cancel_chord') {
        clearChord();
        return;
      }

      if (match.kind === 'goto') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        clearChord();
        setPaletteOpen(false);
        setShortcutsOpen(false);
        navigate(match.route.route);
      }
    };

    // Capture phase ensures global Ctrl+K, ?, and armed G+<key> chords never collide with Work/Home/Gantt bubble listeners
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      clearChord();
    };
  }, [enabledSpaces, isWorkoutActive, isAuthBlocked, navigate]);

  return {
    paletteOpen,
    setPaletteOpen,
    shortcutsOpen,
    setShortcutsOpen,
    quickNotesOpen,
    setQuickNotesOpen,
    armedChord,
  };
}
