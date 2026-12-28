export interface EstimateSuggestion {
  minutes: number;
  labelAr: string;
  labelEn: string;
  shortBadge: string;
}

export function formatSmartEstimateDisplay(minutes?: number): string {
  if (!minutes || !Number.isFinite(minutes) || minutes <= 0) return '';
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hours === 0) return `${mins}د`;
  if (mins === 0) return `${hours}س`;
  return `${hours}س ${mins}د`;
}

function makeSuggestion(minutes: number, labelEn?: string): EstimateSuggestion {
  const safe = Math.max(1, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;

  let labelAr: string;
  let autoEn: string;
  if (hours === 0) {
    labelAr = safe === 1 ? 'دقيقة واحدة' : safe === 2 ? 'دقيقتان' : `${safe} دقيقة`;
    autoEn = safe === 1 ? '1 minute' : `${safe} minutes`;
  } else if (mins === 0) {
    labelAr = hours === 1 ? 'ساعة واحدة' : hours === 2 ? 'ساعتان' : `${hours} ساعة`;
    autoEn = hours === 1 ? '1 hour' : `${hours} hours`;
  } else {
    labelAr = `${hours}س ${mins}د`;
    autoEn = `${hours}h ${mins}m`;
  }

  return {
    minutes: safe,
    labelAr,
    labelEn: labelEn ?? autoEn,
    shortBadge: formatSmartEstimateDisplay(safe),
  };
}

export const QUICK_ESTIMATE_PRESETS: EstimateSuggestion[] = [
  makeSuggestion(15, '15 minutes'),
  makeSuggestion(30, '30 minutes'),
  makeSuggestion(60, '1 hour'),
  makeSuggestion(120, '2 hours'),
  makeSuggestion(240, '4 hours'),
  makeSuggestion(480, '8 hours (1d)'),
];

function dedupeSuggestions(items: EstimateSuggestion[]): EstimateSuggestion[] {
  const seen = new Set<number>();
  const result: EstimateSuggestion[] = [];
  for (const item of items) {
    if (!Number.isFinite(item.minutes) || item.minutes <= 0 || seen.has(item.minutes)) continue;
    seen.add(item.minutes);
    result.push(item);
  }
  return result;
}

/**
 * Parses natural time estimate input (English or Arabic) and returns autocomplete suggestions.
 * Examples:
 * - "23"     -> [23 hours (1380m), 23 minutes (23m)]
 * - "23m"    -> [23 minutes (23m)]
 * - "2.5h"   -> [2h 30m (150m)]
 * - "1h 30m" -> [1h 30m (90m)]
 * - "1:45"   -> [1h 45m (105m)]
 * - "3س"     -> [3 hours (180m)]
 * - "45د"    -> [45 minutes (45m)]
 */
export function getSmartEstimateSuggestions(rawInput: string): EstimateSuggestion[] {
  const normalized = rawInput
    .trim()
    .toLowerCase()
    // Normalize Arabic-Indic digits if typed
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\s+/g, ' ');

  if (!normalized) return QUICK_ESTIMATE_PRESETS;

  // Colon format: "1:30"
  const colonMatch = /^(\d{1,3}):(\d{1,2})$/.exec(normalized);
  if (colonMatch) {
    const h = Number(colonMatch[1]);
    const m = Number(colonMatch[2]);
    if (m < 60 && h * 60 + m > 0) {
      return [makeSuggestion(h * 60 + m)];
    }
  }

  // Combined hours + minutes: "1h 30m", "2س 15د", "1h30"
  const combinedMatch =
    /^(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours|س|ساعة|ساعات)\s*(\d{1,3})\s*(?:m|min|mins|minute|minutes|د|دقيقة|دقائق)?$/.exec(
      normalized
    );
  if (combinedMatch) {
    const h = Number(combinedMatch[1]);
    const m = Number(combinedMatch[2]);
    const total = Math.round(h * 60 + m);
    if (total > 0) {
      return [makeSuggestion(total)];
    }
  }

  // Explicit hours: "2h", "2.5 hours", "3س"
  const hoursMatch = /^(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours|س|ساعة|ساعات)$/.exec(normalized);
  if (hoursMatch) {
    const h = Number(hoursMatch[1]);
    const total = Math.round(h * 60);
    if (total > 0) {
      return [makeSuggestion(total, h === 1 ? '1 hour' : `${h} hours`)];
    }
  }

  // Explicit minutes: "23m", "45 min", "45د"
  const minsMatch = /^(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes|د|دقيقة|دقائق)$/.exec(normalized);
  if (minsMatch) {
    const m = Math.round(Number(minsMatch[1]));
    if (m > 0) {
      return [makeSuggestion(m)];
    }
  }

  // Explicit work-days: "2d", "1 day", "1يوم" (1d = 8h = 480m)
  const daysMatch = /^(\d+(?:\.\d+)?)\s*(?:d|day|days|ي|يوم|ايام|أيام)$/.exec(normalized);
  if (daysMatch) {
    const d = Number(daysMatch[1]);
    const total = Math.round(d * 480);
    if (total > 0) {
      return [makeSuggestion(total, d === 1 ? '1 day (8h)' : `${d} days (${d * 8}h)`)];
    }
  }

  // Bare number: "23" -> suggest hours first (ClickUp-style), then minutes!
  const bareMatch = /^(\d+(?:\.\d+)?)$/.exec(normalized);
  if (bareMatch) {
    const val = Number(bareMatch[1]);
    if (Number.isFinite(val) && val > 0) {
      const suggestions: EstimateSuggestion[] = [];
      const hoursMins = Math.round(val * 60);
      if (hoursMins > 0 && hoursMins <= 60 * 1000) {
        suggestions.push(makeSuggestion(hoursMins, val === 1 ? '1 hour' : `${val} hours`));
      }
      if (Number.isInteger(val)) {
        suggestions.push(makeSuggestion(val));
      } else {
        const roundedMins = Math.round(val);
        if (roundedMins > 0) suggestions.push(makeSuggestion(roundedMins));
      }
      return dedupeSuggestions(suggestions);
    }
  }

  // Prefix matching for partial unit typing e.g. "23 h" / "23 m"
  const partialMatch = /^(\d+(?:\.\d+)?)\s*([a-z\u0600-\u06ff]+)$/.exec(normalized);
  if (partialMatch) {
    const val = Number(partialMatch[1]);
    const unit = partialMatch[2];
    if (Number.isFinite(val) && val > 0) {
      const list: EstimateSuggestion[] = [];
      if ('hours'.startsWith(unit) || 'hr'.startsWith(unit) || 'ساعات'.startsWith(unit) || 'ساعة'.startsWith(unit)) {
        list.push(makeSuggestion(Math.round(val * 60), val === 1 ? '1 hour' : `${val} hours`));
      }
      if ('minutes'.startsWith(unit) || 'mins'.startsWith(unit) || 'دقائق'.startsWith(unit) || 'دقيقة'.startsWith(unit)) {
        list.push(makeSuggestion(Math.round(val)));
      }
      if ('days'.startsWith(unit) || 'يوم'.startsWith(unit)) {
        list.push(makeSuggestion(Math.round(val * 480), val === 1 ? '1 day (8h)' : `${val} days (${val * 8}h)`));
      }
      if (list.length > 0) return dedupeSuggestions(list);
    }
  }

  return QUICK_ESTIMATE_PRESETS;
}
