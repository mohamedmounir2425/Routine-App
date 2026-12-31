import { GLOBAL_GOTO_ROUTES, isRouteEnabled, type GoToChordRoute } from './shortcutsRegistry';

export interface KeyLikeEvent {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  repeat?: boolean;
  isComposing?: boolean;
  keyCode?: number;
}

export type GlobalShortcutMatch =
  | { kind: 'toggle_palette' }
  | { kind: 'toggle_quick_notes' }
  | { kind: 'toggle_help' }
  | { kind: 'arm_chord' }
  | { kind: 'cancel_chord' }
  | { kind: 'goto'; route: GoToChordRoute };

/**
 * Pure, Arabic-keyboard-safe (uses physical `code` first, `key` fallback) shortcut matcher.
 */
export function matchGlobalShortcut(
  e: KeyLikeEvent,
  ctx: {
    isEditable: boolean;
    hasBlockingOverlay: boolean;
    isWorkoutActive: boolean;
    chordArmed: boolean;
    enabledSpaces?: string[];
  }
): GlobalShortcutMatch | null {
  if (e.isComposing || e.keyCode === 229 || e.repeat) return null;

  const mod = Boolean(e.ctrlKey || e.metaKey);
  const alt = Boolean(e.altKey);
  const shift = Boolean(e.shiftKey);
  const code = e.code || '';
  const keyLower = (e.key || '').toLowerCase();

  // 1. Ctrl+K / ⌘K — works even while an input is focused (standard Spotlight UX)
  if (mod && !alt && !shift && (code === 'KeyK' || keyLower === 'k')) {
    return { kind: 'toggle_palette' };
  }

  // 1b. Alt+N — toggle Global Floating Quick Notes (works everywhere except active workout? Allow even in inputs)
  if (alt && !mod && !shift && (code === 'KeyN' || keyLower === 'n')) {
    return { kind: 'toggle_quick_notes' };
  }

  // 2. If `G` chord is currently armed, resolve the 2nd key (blocks collisions with Work/Gantt/Home single keys!)
  if (ctx.chordArmed) {
    if (keyLower === 'escape' || code === 'Escape') {
      return { kind: 'cancel_chord' };
    }
    if (!mod && !alt && !shift) {
      const target = GLOBAL_GOTO_ROUTES.find(
        (r) => (code && r.code === code) || keyLower === r.key.toLowerCase()
      );
      if (target && isRouteEnabled(target, ctx.enabledSpaces)) {
        return { kind: 'goto', route: target };
      }
    }
    return { kind: 'cancel_chord' };
  }

  // 3. Single-key global shortcuts are blocked inside inputs, blocking overlays, or active workouts
  if (ctx.isEditable || ctx.hasBlockingOverlay || ctx.isWorkoutActive) {
    return null;
  }

  // 4. `?` / `Shift+/` / Arabic `؟` — unified Shortcuts Cheat-Sheet
  if (!mod && !alt && ((shift && code === 'Slash') || e.key === '?' || e.key === '؟')) {
    return { kind: 'toggle_help' };
  }

  // 5. `G` — arm the 900ms Go-To chord
  if (!mod && !alt && !shift && (code === 'KeyG' || keyLower === 'g')) {
    return { kind: 'arm_chord' };
  }

  return null;
}
