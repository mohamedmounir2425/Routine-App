import {
  clampWindowRect,
  computeCenteredWindowRect,
  computeInitialWindowRect,
  computeSnapRect,
  nextSnapModeFromArrow,
} from './workWindowMath';

export function runWorkWindowMathTests(): Array<{ name: string; passed: boolean }> {
  const results: Array<{ name: string; passed: boolean }> = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const r0 = computeInitialWindowRect(1440, 900, 0);
  const r1 = computeInitialWindowRect(1440, 900, 1);
  const centered = computeCenteredWindowRect(1440, 900);
  check(
    'workWindowMath: initial window centers cleanly and cascades inside viewport',
    r0.width === 1040 &&
      r0.height === 738 &&
      r0.x === centered.x &&
      r0.y === centered.y &&
      r0.x === (1440 - r0.width) / 2 &&
      r0.y === (900 - r0.height) / 2 &&
      r1.x === r0.x + 24 &&
      r1.y === r0.y + 24 &&
      r1.x + r1.width <= 1440 &&
      r1.y + r1.height <= 900
  );

  const clamped = clampWindowRect({ x: -100, y: 800, width: 2000, height: 2000 }, 1280, 720);
  check(
    'workWindowMath: clampWindowRect keeps window inside viewport bounds',
    clamped.x === 0 && clamped.y === 0 && clamped.width === 1280 && clamped.height === 720
  );

  const left = computeSnapRect('left', 1200, 800, r0);
  const tr = computeSnapRect('top-right', 1200, 800, r0);
  const br = computeSnapRect('bottom-right', 1200, 800, r0);
  check(
    'workWindowMath: computeSnapRect produces exact half and quarter dimensions',
    left.x === 0 &&
      left.width === 600 &&
      left.height === 800 &&
      tr.x === 600 &&
      tr.y === 0 &&
      tr.width === 600 &&
      tr.height === 400 &&
      br.x === 600 &&
      br.y === 400 &&
      br.height === 400
  );

  check(
    'workWindowMath: nextSnapModeFromArrow follows Windows-style snap transitions',
    nextSnapModeFromArrow('floating', 'right') === 'right' &&
      nextSnapModeFromArrow('right', 'left') === 'floating' &&
      nextSnapModeFromArrow('right', 'up') === 'top-right' &&
      nextSnapModeFromArrow('top-right', 'left') === 'top-left' &&
      nextSnapModeFromArrow('top-left', 'down') === 'left' &&
      nextSnapModeFromArrow('floating', 'up') === 'maximized' &&
      nextSnapModeFromArrow('maximized', 'down') === 'floating'
  );

  return results;
}
