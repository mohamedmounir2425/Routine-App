import { workspaceStorage } from '../../db/workspaceScope';

export type QuickNotesBubbleEdge = 'left' | 'right';

export interface QuickNotesBubblePrefs {
  visible: boolean;
  edge: QuickNotesBubbleEdge;
  yRatio: number;
  isEdgeHidden: boolean;
}

export const QUICK_NOTES_BUBBLE_PREFS_KEY = 'quick_notes_bubble_prefs_v1';
export const QUICK_NOTES_BUBBLE_PREFS_EVENT = 'lifeos:quick-notes-bubble-prefs-changed';

export const QUICK_NOTES_BUBBLE_SIZE = 46;
export const QUICK_NOTES_BUBBLE_MARGIN_X = 12;
export const QUICK_NOTES_HANDLE_WIDTH = 20;
export const QUICK_NOTES_HANDLE_HEIGHT = 56;
export const QUICK_NOTES_DRAG_THRESHOLD_PX = 6;
export const QUICK_NOTES_EDGE_TUCK_OVERSHOOT_PX = 18;
export const QUICK_NOTES_HANDLE_PULL_THRESHOLD_PX = 24;
export const QUICK_NOTES_BUBBLE_DEFAULT_Y_RATIO = 0.88;

export function clampBubbleRatio(value: number): number {
  if (!Number.isFinite(value)) return QUICK_NOTES_BUBBLE_DEFAULT_Y_RATIO;
  return Math.max(0, Math.min(1, value));
}

export function getBubbleVerticalBounds(
  vh: number,
  isMobile: boolean
): { minY: number; maxY: number } {
  const safeVh = Number.isFinite(vh) && vh > 0 ? vh : 800;
  const minY = isMobile ? 64 : 68;
  const bottomOffset = isMobile ? 132 : 76;
  const maxY = Math.max(minY, safeVh - bottomOffset - QUICK_NOTES_BUBBLE_SIZE);
  return { minY, maxY };
}

export function bubbleYFromRatio(
  yRatio: number,
  vh: number,
  isMobile: boolean
): number {
  const { minY, maxY } = getBubbleVerticalBounds(vh, isMobile);
  return Math.round(minY + clampBubbleRatio(yRatio) * (maxY - minY));
}

export function bubbleRatioFromY(
  y: number,
  vh: number,
  isMobile: boolean
): number {
  const { minY, maxY } = getBubbleVerticalBounds(vh, isMobile);
  if (maxY <= minY) return 0.5;
  const safeY = Number.isFinite(y) ? y : maxY;
  return clampBubbleRatio((safeY - minY) / (maxY - minY));
}

export function bubbleRestX(edge: QuickNotesBubbleEdge, vw: number): number {
  const safeVw = Number.isFinite(vw) && vw > 0 ? vw : 1280;
  if (edge === 'left') return QUICK_NOTES_BUBBLE_MARGIN_X;
  return Math.max(
    QUICK_NOTES_BUBBLE_MARGIN_X,
    safeVw - QUICK_NOTES_BUBBLE_SIZE - QUICK_NOTES_BUBBLE_MARGIN_X
  );
}

export function isOverBottomTuckZone(
  x: number,
  y: number,
  vw: number,
  vh: number,
  isMobile: boolean
): boolean {
  const safeVw = Number.isFinite(vw) && vw > 0 ? vw : 1280;
  const safeVh = Number.isFinite(vh) && vh > 0 ? vh : 800;
  const zoneX = safeVw / 2;
  const zoneY = safeVh - (isMobile ? 96 : 68);
  const cx = x + QUICK_NOTES_BUBBLE_SIZE / 2;
  const cy = y + QUICK_NOTES_BUBBLE_SIZE / 2;
  return Math.hypot(cx - zoneX, cy - zoneY) <= 64;
}

export function shouldTuckAtEdge(params: {
  x: number;
  startX: number;
  startEdge: QuickNotesBubbleEdge;
  vw: number;
  velocityX?: number;
}): QuickNotesBubbleEdge | null {
  const { x, startX, startEdge, vw, velocityX = 0 } = params;
  const safeVw = Number.isFinite(vw) && vw > 0 ? vw : 1280;
  const centerX = x + QUICK_NOTES_BUBBLE_SIZE / 2;

  const tuckLeft =
    x <= -QUICK_NOTES_EDGE_TUCK_OVERSHOOT_PX ||
    (startEdge === 'left' && x - startX <= -QUICK_NOTES_EDGE_TUCK_OVERSHOOT_PX) ||
    (velocityX <= -0.45 && centerX < safeVw * 0.45);
  if (tuckLeft) return 'left';

  const tuckRight =
    x + QUICK_NOTES_BUBBLE_SIZE >= safeVw + QUICK_NOTES_EDGE_TUCK_OVERSHOOT_PX ||
    (startEdge === 'right' && x - startX >= QUICK_NOTES_EDGE_TUCK_OVERSHOOT_PX) ||
    (velocityX >= 0.45 && centerX > safeVw * 0.55);
  if (tuckRight) return 'right';

  return null;
}

export function resolveBubbleDrop(params: {
  x: number;
  y: number;
  startX: number;
  startY?: number;
  startEdge: QuickNotesBubbleEdge;
  vw: number;
  vh: number;
  isMobile: boolean;
  velocityX?: number;
}): { edge: QuickNotesBubbleEdge; yRatio: number; isEdgeHidden: boolean } {
  const { x, y, startX, startY, startEdge, vw, vh, isMobile, velocityX = 0 } = params;
  const safeVw = Number.isFinite(vw) && vw > 0 ? vw : 1280;

  if (isOverBottomTuckZone(x, y, safeVw, vh, isMobile)) {
    return {
      edge: startEdge,
      yRatio: bubbleRatioFromY(startY ?? y, vh, isMobile),
      isEdgeHidden: true,
    };
  }

  const tuckEdge = shouldTuckAtEdge({ x, startX, startEdge, vw: safeVw, velocityX });
  if (tuckEdge) {
    return {
      edge: tuckEdge,
      yRatio: bubbleRatioFromY(y, vh, isMobile),
      isEdgeHidden: true,
    };
  }

  const edge: QuickNotesBubbleEdge =
    x + QUICK_NOTES_BUBBLE_SIZE / 2 < safeVw / 2 ? 'left' : 'right';
  return {
    edge,
    yRatio: bubbleRatioFromY(y, vh, isMobile),
    isEdgeHidden: false,
  };
}

function sanitizeBubblePrefs(raw: Record<string, unknown> | null): QuickNotesBubblePrefs {
  const fallback: QuickNotesBubblePrefs = {
    visible: true,
    edge: 'right',
    yRatio: QUICK_NOTES_BUBBLE_DEFAULT_Y_RATIO,
    isEdgeHidden: false,
  };
  if (!raw) return fallback;
  return {
    visible: typeof raw.visible === 'boolean' ? raw.visible : true,
    edge: raw.edge === 'left' || raw.edge === 'right' ? raw.edge : 'right',
    yRatio:
      typeof raw.yRatio === 'number'
        ? clampBubbleRatio(raw.yRatio)
        : QUICK_NOTES_BUBBLE_DEFAULT_Y_RATIO,
    isEdgeHidden: Boolean(raw.isEdgeHidden),
  };
}

export function loadQuickNotesBubblePrefs(): QuickNotesBubblePrefs {
  try {
    const raw = workspaceStorage.getItem(QUICK_NOTES_BUBBLE_PREFS_KEY);
    if (!raw) return sanitizeBubblePrefs(null);
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return sanitizeBubblePrefs(null);
    }
    return sanitizeBubblePrefs(parsed as Record<string, unknown>);
  } catch {
    return sanitizeBubblePrefs(null);
  }
}

export function saveQuickNotesBubblePrefs(
  prefs: QuickNotesBubblePrefs
): QuickNotesBubblePrefs {
  const sanitized = sanitizeBubblePrefs(prefs as unknown as Record<string, unknown>);
  try {
    workspaceStorage.setItem(QUICK_NOTES_BUBBLE_PREFS_KEY, JSON.stringify(sanitized));
  } catch {
    // ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(QUICK_NOTES_BUBBLE_PREFS_EVENT));
  }
  return sanitized;
}

export function updateQuickNotesBubblePrefs(
  patch: Partial<QuickNotesBubblePrefs>
): QuickNotesBubblePrefs {
  const current = loadQuickNotesBubblePrefs();
  return saveQuickNotesBubblePrefs({ ...current, ...patch });
}
