export interface DurationSuggestion {
  minutes: number;
  label: string;
  sublabel: string;
}

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_WORKDAY = 480; // 8h workday standard (matches ClickUp / Jira defaults)

export function formatDurationLabel(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m === 0) return '0m';
  if (m % MINUTES_PER_WORKDAY === 0 && m >= MINUTES_PER_WORKDAY) {
    return `${m / MINUTES_PER_WORKDAY}d`;
  }
  const days = Math.floor(m / MINUTES_PER_WORKDAY);
  const remAfterDays = m % MINUTES_PER_WORKDAY;
  const hours = Math.floor(remAfterDays / MINUTES_PER_HOUR);
  const mins = remAfterDays % MINUTES_PER_HOUR;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0) parts.push(`${mins}m`);
  return parts.join(' ');
}

function durationSublabel(minutes: number, dir: 'ltr' | 'rtl'): string {
  const isRtl = dir === 'rtl';
  if (minutes >= MINUTES_PER_WORKDAY && minutes % MINUTES_PER_WORKDAY === 0) {
    const d = minutes / MINUTES_PER_WORKDAY;
    return isRtl
      ? `${d === 1 ? 'يوم عمل' : `${d} أيام عمل`} (${minutes / 60}س)`
      : `${d === 1 ? '1 workday' : `${d} workdays`} (${minutes / 60}h)`;
  }
  if (minutes >= MINUTES_PER_HOUR) {
    return isRtl ? `${minutes} دقيقة` : `${minutes} minutes`;
  }
  return isRtl ? `${minutes} دقيقة` : `${minutes} min`;
}

export const DEFAULT_DURATION_PRESETS: ReadonlyArray<{ minutes: number; label: string }> = [
  { minutes: 15, label: '15m' },
  { minutes: 30, label: '30m' },
  { minutes: 45, label: '45m' },
  { minutes: 60, label: '1h' },
  { minutes: 90, label: '1h 30m' },
  { minutes: 120, label: '2h' },
  { minutes: 240, label: '4h' },
  { minutes: 480, label: '1d' },
];

/**
 * Parses explicit duration inputs such as:
 * `30m`, `2h`, `1.5h`, `1h 30m`, `1h30m`, `1:30`, `2d`, `45 د`, `2 س`.
 * Returns `null` for bare numbers without a unit (so callers can offer smart suggestions).
 */
export function parseDurationInput(raw: string): number | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;

  // Colon format `1:30`
  const colon = /^(\d{1,3}):(\d{1,2})$/.exec(s);
  if (colon) {
    const h = Number(colon[1]);
    const m = Number(colon[2]);
    if (!Number.isFinite(h) || !Number.isFinite(m) || m >= 60) return null;
    const total = h * MINUTES_PER_HOUR + m;
    return total > 0 ? total : null;
  }

  // Compound or single-unit expressions (English + Arabic — longer tokens first so `يوم`/`ساعة`/`دقيقة` match fully)
  const tokenRe = /(\d+(?:\.\d+)?)\s*(days?|d|يوم|ي|hours?|hrs?|h|ساعة|س|minutes?|mins?|m|دقيقة|د)/gi;
  let match: RegExpExecArray | null;
  let total = 0;
  let consumed = '';
  tokenRe.lastIndex = 0;

  while ((match = tokenRe.exec(s)) !== null) {
    const amount = Number(match[1]);
    if (!Number.isFinite(amount) || amount < 0) return null;
    const unit = match[2].toLowerCase();
    if (unit === 'd' || unit.startsWith('day') || unit === 'ي' || unit === 'يوم') {
      total += amount * MINUTES_PER_WORKDAY;
    } else if (unit === 'h' || unit.startsWith('hr') || unit.startsWith('hour') || unit === 'س' || unit === 'ساعة') {
      total += amount * MINUTES_PER_HOUR;
    } else {
      total += amount;
    }
    consumed += match[0];
  }

  if (consumed.length > 0 && consumed.replace(/\s+/g, '') === s.replace(/\s+/g, '')) {
    const rounded = Math.round(total);
    return rounded > 0 ? rounded : null;
  }

  return null;
}

/**
 * Generates instant smart suggestions as the user types in `WorkDurationPicker`.
 * - Empty query → standard quick presets (`15m` .. `1d`).
 * - Explicit unit (`30m`, `1.5h`, `1h 30m`, `1:30`) → exact parsed duration.
 * - Bare integer `9` → `9m`, `9h`, `9d?` (<=5d).
 * - Bare integer `30` → `30m` (default first), `30h`.
 * - Bare integer `90` → `1h 30m` (default first).
 * - Bare decimal `1.5` → `1h 30m`.
 */
export function buildDurationSuggestions(
  query: string,
  dir: 'ltr' | 'rtl' = 'ltr'
): DurationSuggestion[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return DEFAULT_DURATION_PRESETS.map((p) => ({
      minutes: p.minutes,
      label: p.label,
      sublabel: durationSublabel(p.minutes, dir),
    }));
  }

  // 1. Explicit unit expression
  const explicit = parseDurationInput(trimmed);
  if (explicit !== null) {
    return [
      {
        minutes: explicit,
        label: formatDurationLabel(explicit),
        sublabel: durationSublabel(explicit, dir),
      },
    ];
  }

  const out: DurationSuggestion[] = [];
  const seen = new Set<number>();
  const push = (minutes: number, customSub?: string, customLabel?: string) => {
    const m = Math.round(minutes);
    if (!Number.isFinite(m) || m <= 0 || m > 60 * 24 * 30 || seen.has(m)) return;
    seen.add(m);
    out.push({
      minutes: m,
      label: customLabel ?? formatDurationLabel(m),
      sublabel: customSub ?? durationSublabel(m, dir),
    });
  };

  // 2. Bare integer
  if (/^\d+$/.test(trimmed)) {
    const n = Number.parseInt(trimmed, 10);
    if (n <= 0) return [];
    if (n > 0) {
      if (n <= 12) {
        push(n, dir === 'rtl' ? `${n} دقيقة` : `${n} min`, `${n}m`);
        push(
          n * MINUTES_PER_HOUR,
          dir === 'rtl' ? `${n} ساعة` : `${n} ${n === 1 ? 'hour' : 'hours'}`,
          `${n}h`
        );
        if (n <= 5) {
          push(
            n * MINUTES_PER_WORKDAY,
            dir === 'rtl' ? `${n} يوم عمل (${n * 8}س)` : `${n} ${n === 1 ? 'workday' : 'workdays'} (${n * 8}h)`,
            `${n}d`
          );
        }
      } else if (n < 60) {
        push(n, dir === 'rtl' ? `${n} دقيقة` : `${n} min`, `${n}m`);
        push(
          n * MINUTES_PER_HOUR,
          dir === 'rtl' ? `${n} ساعة` : `${n} hours`,
          `${n}h`
        );
      } else {
        push(n, dir === 'rtl' ? `${n} دقيقة` : `${n} minutes`);
        if (n <= 240) {
          push(
            n * MINUTES_PER_HOUR,
            dir === 'rtl' ? `${n} ساعة` : `${n} hours`,
            `${n}h`
          );
        }
      }
      return out;
    }
  }

  // 3. Bare decimal (e.g. `1.5` → 1h 30m)
  if (/^\d*\.\d+$/.test(trimmed)) {
    const val = Number.parseFloat(trimmed);
    if (Number.isFinite(val) && val > 0) {
      push(val * MINUTES_PER_HOUR, dir === 'rtl' ? `${val} ساعة` : `${val} hours`);
      return out;
    }
  }

  // 4. Fallback label filter across presets
  const q = trimmed.toLowerCase();
  for (const p of DEFAULT_DURATION_PRESETS) {
    if (p.label.toLowerCase().includes(q)) {
      push(p.minutes);
    }
  }
  return out;
}
