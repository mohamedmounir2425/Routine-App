/**
 * Calm, understated celebration bursts respecting prefers-reduced-motion.
 */
export function celebrateCalmly(level: 'milestone' | 'goal' = 'milestone'): void {
  if (typeof window === 'undefined') return;

  const colors = ['#10b981', '#6366f1', '#f59e0b'];

  void import('canvas-confetti')
    .then(({ default: confetti }) => {
      if (level === 'milestone') {
        void confetti({
          particleCount: 32,
          spread: 55,
          startVelocity: 26,
          scalar: 0.85,
          origin: { y: 0.72 },
          colors,
          disableForReducedMotion: true,
        });
        return;
      }

      // Gentle dual-side burst for finishing a full goal, course, or financial target
      void confetti({
        particleCount: 45,
        angle: 60,
        spread: 55,
        startVelocity: 32,
        scalar: 0.9,
        origin: { x: 0.15, y: 0.72 },
        colors,
        disableForReducedMotion: true,
      });
      void confetti({
        particleCount: 45,
        angle: 120,
        spread: 55,
        startVelocity: 32,
        scalar: 0.9,
        origin: { x: 0.85, y: 0.72 },
        colors,
        disableForReducedMotion: true,
      });
    })
    .catch(() => {
      // Non-critical visual enhancement; never interrupt user flow
    });
}
