import { workspaceStorage } from '../../../db/workspaceScope';

export interface QuranAyahItem {
  numberInSurah: number;
  text: string;
  surahNumber: number;
  surahName: string;
  page: number;
}

const CACHE_PREFIX = 'worship_quran_page_v1_';
const memoryCache = new Map<number, QuranAyahItem[]>();

function readCachedPage(page: number): QuranAyahItem[] | null {
  if (memoryCache.has(page)) return memoryCache.get(page)!;
  try {
    const raw = workspaceStorage.getItem(`${CACHE_PREFIX}${page}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as QuranAyahItem[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      memoryCache.set(page, parsed);
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCachedPage(page: number, ayahs: QuranAyahItem[]): void {
  memoryCache.set(page, ayahs);
  try {
    workspaceStorage.setItem(`${CACHE_PREFIX}${page}`, JSON.stringify(ayahs));
  } catch {
    // ignore quota errors
  }
}

/**
 * Fetches Uthmani ayahs for a Madani Mushaf page (1..604) from AlQuran.cloud
 * with local offline caching. Returns null if offline and not cached.
 */
export async function fetchMushafPageAyahs(page: number): Promise<QuranAyahItem[] | null> {
  const safePage = Math.max(1, Math.min(604, Math.round(page)));
  const cached = readCachedPage(safePage);
  if (cached) return cached;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(`https://api.alquran.cloud/v1/page/${safePage}/quran-uthmani`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;

    const json = await res.json();
    const rawAyahs = json?.data?.ayahs;
    if (!Array.isArray(rawAyahs) || rawAyahs.length === 0) return null;

    const ayahs: QuranAyahItem[] = rawAyahs.map((a: Record<string, unknown>) => {
      const surah = (a.surah ?? {}) as Record<string, unknown>;
      return {
        numberInSurah: Number(a.numberInSurah ?? 1),
        text: String(a.text ?? '').trim(),
        surahNumber: Number(surah.number ?? 1),
        surahName: String(surah.name ?? '').replace(/^سُورَةُ\s*/, '').trim(),
        page: safePage,
      };
    });

    writeCachedPage(safePage, ayahs);
    return ayahs;
  } catch {
    return null;
  }
}

export interface RandomQuizQuestion {
  page: number;
  promptAyah: QuranAyahItem;
  nextAyahs: QuranAyahItem[];
  hintWords: string;
}

/**
 * Picks a random ayah from a Mushaf page (avoiding repeating the previous ayah if possible)
 * and returns it together with the following 2 ayahs for self-checking.
 */
export function pickRandomAyahQuestion(
  ayahs: QuranAyahItem[],
  excludeKey?: string
): RandomQuizQuestion | null {
  if (!ayahs || ayahs.length === 0) return null;
  // Prefer ayahs that have at least 1 following ayah on the same page
  const maxIdx = ayahs.length > 1 ? ayahs.length - 2 : 0;
  const candidates: number[] = [];
  for (let i = 0; i <= maxIdx; i++) {
    const key = `${ayahs[i].surahNumber}:${ayahs[i].numberInSurah}`;
    if (key !== excludeKey) candidates.push(i);
  }
  const pool = candidates.length > 0 ? candidates : [0];
  const chosenIdx = pool[Math.floor(Math.random() * pool.length)];
  const promptAyah = ayahs[chosenIdx];
  const nextAyahs = ayahs.slice(chosenIdx + 1, chosenIdx + 3);
  const firstNextText = nextAyahs[0]?.text ?? '';
  const hintWords = firstNextText
    ? firstNextText.split(/\s+/).slice(0, 3).join(' ') + ' ...'
    : 'نهاية الصفحة — أكمل بداية الصفحة التالية';

  return {
    page: promptAyah.page,
    promptAyah,
    nextAyahs,
    hintWords,
  };
}
