import { workspaceStorage } from '../../db/workspaceScope';

export type QuickNotesWindowMode = 'dock-right' | 'dock-left' | 'floating';

export interface QuickNotesFloatingRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface QuickNotesWindowPrefs {
  mode: QuickNotesWindowMode;
  dockWidth: number;
  floatingRect: QuickNotesFloatingRect;
}

export type QuickNotesDockLayout = {
  side: 'left' | 'right';
  width: number;
  isResizing: boolean;
} | null;

export const QUICK_NOTES_DOCK_MIN_W = 340;
export const QUICK_NOTES_DOCK_MAX_W = 680;
export const QUICK_NOTES_DOCK_DEFAULT_W = 420;
export const QUICK_NOTES_FLOAT_MIN_W = 360;
export const QUICK_NOTES_FLOAT_MIN_H = 420;
export const QUICK_NOTES_FLOAT_DEFAULT_W = 440;
export const QUICK_NOTES_FLOAT_DEFAULT_H = 600;
export const QUICK_NOTES_WINDOW_PREFS_KEY = 'quick_notes_window_prefs_v1';

export function clampDockWidth(width: number, viewportWidth?: number): number {
  const safeWidth = Number.isFinite(width) ? width : QUICK_NOTES_DOCK_DEFAULT_W;
  const maxByViewport =
    typeof viewportWidth === 'number' && Number.isFinite(viewportWidth) && viewportWidth > 0
      ? Math.max(QUICK_NOTES_DOCK_MIN_W, Math.floor(viewportWidth * 0.6))
      : QUICK_NOTES_DOCK_MAX_W;
  const upper = Math.min(QUICK_NOTES_DOCK_MAX_W, maxByViewport);
  return Math.round(Math.max(QUICK_NOTES_DOCK_MIN_W, Math.min(upper, safeWidth)));
}

export function clampFloatingRect(
  rect: QuickNotesFloatingRect,
  viewportWidth: number,
  viewportHeight: number
): QuickNotesFloatingRect {
  const margin = 12;
  const safeVw = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1280;
  const safeVh = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 800;

  const maxW = Math.max(QUICK_NOTES_FLOAT_MIN_W, Math.floor(safeVw - margin * 2));
  const maxH = Math.max(QUICK_NOTES_FLOAT_MIN_H, Math.floor(safeVh - margin * 2));

  const width = Math.round(
    Math.max(
      Math.min(QUICK_NOTES_FLOAT_MIN_W, maxW),
      Math.min(maxW, Number.isFinite(rect.width) ? rect.width : QUICK_NOTES_FLOAT_DEFAULT_W)
    )
  );
  const height = Math.round(
    Math.max(
      Math.min(QUICK_NOTES_FLOAT_MIN_H, maxH),
      Math.min(maxH, Number.isFinite(rect.height) ? rect.height : QUICK_NOTES_FLOAT_DEFAULT_H)
    )
  );

  const maxX = Math.max(margin, safeVw - width - margin);
  const maxY = Math.max(margin, safeVh - height - margin);

  const x = Math.round(
    Math.max(margin, Math.min(maxX, Number.isFinite(rect.x) ? rect.x : maxX))
  );
  const y = Math.round(
    Math.max(margin, Math.min(maxY, Number.isFinite(rect.y) ? rect.y : margin))
  );

  return { x, y, width, height };
}

export function computeDefaultFloatingRect(
  viewportWidth: number,
  viewportHeight: number
): QuickNotesFloatingRect {
  const safeVw = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1280;
  const safeVh = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 800;
  const width = Math.min(QUICK_NOTES_FLOAT_DEFAULT_W, Math.max(QUICK_NOTES_FLOAT_MIN_W, safeVw - 32));
  const height = Math.min(QUICK_NOTES_FLOAT_DEFAULT_H, Math.max(QUICK_NOTES_FLOAT_MIN_H, safeVh - 80));
  const x = Math.max(16, safeVw - width - 24);
  const y = Math.max(16, Math.round((safeVh - height) / 2));
  return clampFloatingRect({ x, y, width, height }, safeVw, safeVh);
}

function getViewportSize(): { vw: number; vh: number } {
  if (typeof window === 'undefined') {
    return { vw: 1280, vh: 800 };
  }
  return { vw: window.innerWidth || 1280, vh: window.innerHeight || 800 };
}

function isValidMode(value: unknown): value is QuickNotesWindowMode {
  return value === 'dock-right' || value === 'dock-left' || value === 'floating';
}

export function loadQuickNotesWindowPrefs(
  defaultMode: QuickNotesWindowMode = 'dock-left'
): QuickNotesWindowPrefs {
  const { vw, vh } = getViewportSize();
  const fallback: QuickNotesWindowPrefs = {
    mode: defaultMode,
    dockWidth: clampDockWidth(QUICK_NOTES_DOCK_DEFAULT_W, vw),
    floatingRect: computeDefaultFloatingRect(vw, vh),
  };

  try {
    const raw = workspaceStorage.getItem(QUICK_NOTES_WINDOW_PREFS_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
    const obj = parsed as Record<string, unknown>;

    const mode: QuickNotesWindowMode = isValidMode(obj.mode) ? obj.mode : defaultMode;
    const dockWidth = clampDockWidth(
      typeof obj.dockWidth === 'number' ? obj.dockWidth : QUICK_NOTES_DOCK_DEFAULT_W,
      vw
    );

    const rawRect = obj.floatingRect;
    const floatingRect =
      rawRect && typeof rawRect === 'object' && !Array.isArray(rawRect)
        ? clampFloatingRect(
            {
              x: Number((rawRect as Record<string, unknown>).x),
              y: Number((rawRect as Record<string, unknown>).y),
              width: Number((rawRect as Record<string, unknown>).width),
              height: Number((rawRect as Record<string, unknown>).height),
            },
            vw,
            vh
          )
        : fallback.floatingRect;

    return { mode, dockWidth, floatingRect };
  } catch {
    return fallback;
  }
}

export function saveQuickNotesWindowPrefs(prefs: QuickNotesWindowPrefs): void {
  try {
    const { vw, vh } = getViewportSize();
    const sanitized: QuickNotesWindowPrefs = {
      mode: isValidMode(prefs.mode) ? prefs.mode : 'dock-left',
      dockWidth: clampDockWidth(prefs.dockWidth, vw),
      floatingRect: clampFloatingRect(prefs.floatingRect, vw, vh),
    };
    workspaceStorage.setItem(QUICK_NOTES_WINDOW_PREFS_KEY, JSON.stringify(sanitized));
  } catch {
    // ignore storage quota errors
  }
}
