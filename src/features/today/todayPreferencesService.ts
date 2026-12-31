import { workspaceStorage } from '../../db/workspaceScope';
import { TodayPreferences, DEFAULT_TODAY_PREFERENCES } from '../../types';

const STORAGE_KEY = 'routine_today_preferences';
const LAST_POSTURE_BREAK_KEY = 'routine_today_last_posture_break_v1';
const REST_IDEAS_KEY = 'routine_today_rest_ideas_v1';

export const DEFAULT_REST_IDEAS: readonly string[] = [
  'تمدد خفيف للظهر والرقبة',
  'كوب ماء وإراحة العين بعيداً عن الشاشة',
  'مقطع بودكاست أو معرفة قصير',
  'استرخاء هادئ بدون شاشة',
];

export function normalizeTodayPreferences(raw?: Partial<TodayPreferences> | null): TodayPreferences {
  const parsed = raw ?? {};
  return {
    ...DEFAULT_TODAY_PREFERENCES,
    ...parsed,
    worshipOptions: {
      ...DEFAULT_TODAY_PREFERENCES.worshipOptions,
      ...(parsed.worshipOptions || {}),
    },
    workOptions: {
      ...DEFAULT_TODAY_PREFERENCES.workOptions,
      ...(parsed.workOptions || {}),
    },
    homeOptions: {
      ...DEFAULT_TODAY_PREFERENCES.homeOptions,
      ...(parsed.homeOptions || {}),
    },
    plansOptions: {
      ...DEFAULT_TODAY_PREFERENCES.plansOptions,
      ...(parsed.plansOptions || {}),
    },
    rhythmOptions: {
      ...DEFAULT_TODAY_PREFERENCES.rhythmOptions,
      ...(parsed.rhythmOptions || {}),
    },
  };
}

export function getSavedTodayPreferences(): TodayPreferences {
  try {
    const saved = workspaceStorage.getItem(STORAGE_KEY);
    if (!saved) return normalizeTodayPreferences(null);
    return normalizeTodayPreferences(JSON.parse(saved) as Partial<TodayPreferences>);
  } catch {
    return normalizeTodayPreferences(null);
  }
}

export function saveTodayPreferences(prefs: TodayPreferences): void {
  try {
    workspaceStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeTodayPreferences(prefs)));
  } catch (err) {
    console.error('Failed to save Today preferences:', err);
  }
}

export function getLastPostureBreakAt(): number | null {
  try {
    const raw = workspaceStorage.getItem(LAST_POSTURE_BREAK_KEY);
    if (!raw) return null;
    const ms = Number(raw);
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  } catch {
    return null;
  }
}

export function recordPostureBreakNow(nowMs: number = Date.now()): number {
  try {
    workspaceStorage.setItem(LAST_POSTURE_BREAK_KEY, String(nowMs));
  } catch {
    // ignore storage errors
  }
  return nowMs;
}

export function getCustomRestIdeas(): string[] {
  try {
    const raw = workspaceStorage.getItem(REST_IDEAS_KEY);
    if (!raw) return [...DEFAULT_REST_IDEAS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_REST_IDEAS];
    const cleaned = parsed
      .map((item) => String(item ?? '').trim())
      .filter(Boolean);
    return cleaned.length > 0 ? cleaned : [...DEFAULT_REST_IDEAS];
  } catch {
    return [...DEFAULT_REST_IDEAS];
  }
}

export function saveCustomRestIdeas(ideas: string[]): void {
  try {
    const cleaned = ideas.map((s) => s.trim()).filter(Boolean);
    workspaceStorage.setItem(REST_IDEAS_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore storage errors
  }
}
