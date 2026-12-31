export type WorkSnapMode =
  | 'floating'
  | 'left'
  | 'right'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'maximized';

export type WorkSnapDirection = 'left' | 'right' | 'up' | 'down';

export interface WorkWindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const WORK_WINDOW_MIN_W = 420;
export const WORK_WINDOW_MIN_H = 340;
export const WORK_WINDOW_COMPACT_BREAKPOINT = 760;

export function clampWindowRect(
  rect: WorkWindowRect,
  viewportW: number,
  viewportH: number,
  minW = WORK_WINDOW_MIN_W,
  minH = WORK_WINDOW_MIN_H
): WorkWindowRect {
  const safeMinW = Math.min(minW, viewportW);
  const safeMinH = Math.min(minH, viewportH);
  const width = Math.max(safeMinW, Math.min(Math.round(rect.width), viewportW));
  const height = Math.max(safeMinH, Math.min(Math.round(rect.height), viewportH));
  const maxX = Math.max(0, viewportW - width);
  const maxY = Math.max(0, viewportH - height);
  const x = Math.max(0, Math.min(Math.round(rect.x), maxX));
  const y = Math.max(0, Math.min(Math.round(rect.y), maxY));
  return { x, y, width, height };
}

export function computeCenteredWindowRect(
  viewportW: number,
  viewportH: number
): WorkWindowRect {
  const width = Math.min(1040, Math.round(viewportW * 0.82));
  const height = Math.min(760, Math.round(viewportH * 0.82));
  const safeW = Math.max(Math.min(WORK_WINDOW_MIN_W, viewportW), width);
  const safeH = Math.max(Math.min(WORK_WINDOW_MIN_H, viewportH), height);
  const x = Math.round((viewportW - safeW) / 2);
  const y = Math.round((viewportH - safeH) / 2);
  return clampWindowRect({ x, y, width: safeW, height: safeH }, viewportW, viewportH);
}

export function computeInitialWindowRect(
  viewportW: number,
  viewportH: number,
  cascadeIndex = 0
): WorkWindowRect {
  const centered = computeCenteredWindowRect(viewportW, viewportH);
  if (cascadeIndex <= 0) return centered;
  const step = Math.max(0, cascadeIndex) % 6;
  const offset = step * 24;
  return clampWindowRect(
    { ...centered, x: centered.x + offset, y: centered.y + offset },
    viewportW,
    viewportH
  );
}

export function computeSnapRect(
  mode: WorkSnapMode,
  viewportW: number,
  viewportH: number,
  fallbackRect: WorkWindowRect
): WorkWindowRect {
  const halfW = Math.round(viewportW / 2);
  const halfH = Math.round(viewportH / 2);

  switch (mode) {
    case 'left':
      return { x: 0, y: 0, width: halfW, height: viewportH };
    case 'right':
      return { x: halfW, y: 0, width: viewportW - halfW, height: viewportH };
    case 'top-left':
      return { x: 0, y: 0, width: halfW, height: halfH };
    case 'top-right':
      return { x: halfW, y: 0, width: viewportW - halfW, height: halfH };
    case 'bottom-left':
      return { x: 0, y: halfH, width: halfW, height: viewportH - halfH };
    case 'bottom-right':
      return { x: halfW, y: halfH, width: viewportW - halfW, height: viewportH - halfH };
    case 'maximized':
      return { x: 0, y: 0, width: viewportW, height: viewportH };
    case 'floating':
    default:
      return clampWindowRect(fallbackRect, viewportW, viewportH);
  }
}

export function nextSnapModeFromArrow(
  current: WorkSnapMode,
  direction: WorkSnapDirection
): WorkSnapMode {
  if (direction === 'right') {
    if (current === 'left') return 'floating';
    if (current === 'top-left') return 'top-right';
    if (current === 'bottom-left') return 'bottom-right';
    return 'right';
  }
  if (direction === 'left') {
    if (current === 'right') return 'floating';
    if (current === 'top-right') return 'top-left';
    if (current === 'bottom-right') return 'bottom-left';
    return 'left';
  }
  if (direction === 'up') {
    if (current === 'right') return 'top-right';
    if (current === 'left') return 'top-left';
    if (current === 'bottom-right') return 'right';
    if (current === 'bottom-left') return 'left';
    if (current === 'floating') return 'maximized';
    return current;
  }
  // down
  if (current === 'right') return 'bottom-right';
  if (current === 'left') return 'bottom-left';
  if (current === 'top-right') return 'right';
  if (current === 'top-left') return 'left';
  if (current === 'maximized') return 'floating';
  return current;
}
