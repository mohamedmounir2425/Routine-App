/**
 * Exercise Media Resolver
 * Resolves high-quality exercise animation GIFs and thumbnails from the
 * https://github.com/hasaneyldrm/exercises-dataset repository.
 *
 * Media attribution: © Gym visual — https://gymvisual.com/
 */

import catalogData from '../data/exercisesDatasetCatalog.json';
import { Exercise } from '../types';

export const CDN_BASE = 'https://cdn.jsdelivr.net/gh/hasaneyldrm/exercises-dataset@main/';
export const RAW_BASE = 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/';

export const GYM_VISUAL_ATTRIBUTION = '© Gym visual — https://gymvisual.com/';

export interface ExerciseDatasetEntry {
  id: string;
  name: string;
  category: string;
  equipment: string;
  target: string;
  gif: string;
  image: string;
  mediaId: string;
}

export interface ResolvedExerciseMedia {
  gifUrl: string;
  thumbnailUrl: string;
  rawGifUrl: string;
  datasetId?: string;
  name: string;
  attribution: string;
}

const catalog: ExerciseDatasetEntry[] = catalogData as ExerciseDatasetEntry[];

/**
 * Direct ID & slug mapping for application exercises to ensure each pre-seeded
 * and custom routine exercise receives the most accurate GIF from the dataset.
 */
const EXERCISE_SLUG_MAP: Record<string, string> = {
  // Push-ups
  'pushup': 'videos/0662-I4hDWkc.gif',
  'push-up': 'videos/0662-I4hDWkc.gif',
  'ex-pushup': 'videos/0662-I4hDWkc.gif',
  'close-grip-pushup': 'videos/0259-x6KpKpq.gif',
  'wall-pushup': 'videos/0659-LEH9jxP.gif',

  // Squats
  'squat': 'videos/0043-qXTaZnJ.gif',
  'ex-squat': 'videos/0043-qXTaZnJ.gif',
  'bodyweight-squat': 'videos/0043-qXTaZnJ.gif',
  'full-squat': 'videos/0043-qXTaZnJ.gif',
  'single-leg-squat': 'videos/1476-C31LMnP.gif',
  'split-squat': 'videos/2368-9E25EOx.gif',

  // Planks
  'plank': 'videos/0464-CosupLu.gif',
  'ex-plank': 'videos/0464-CosupLu.gif',
  'ab-elevated-plank': 'videos/3544-5VXmnV5.gif',
  'front-plank': 'videos/0464-CosupLu.gif',
  'side-plank': 'videos/3544-5VXmnV5.gif',
  'obl-side-plank-knees': 'videos/3544-5VXmnV5.gif',
  'obl-wall-side-plank': 'videos/3544-5VXmnV5.gif',

  // Glute Bridges
  'glute-bridge': 'videos/1409-qKBpF7I.gif',
  'ex-glute-bridge': 'videos/1409-qKBpF7I.gif',
  'bk-glute-bridge': 'videos/1409-qKBpF7I.gif',
  'bk-glute-bridge-squeeze': 'videos/1409-qKBpF7I.gif',
  'obl-kickstand-bridge': 'videos/3561-GibBPPg.gif',
  'glute-bridge-march': 'videos/3561-GibBPPg.gif',

  // Cat & Cow / Spine Mobility
  'cat-cow': 'videos/1314-qLpO4vV.gif',
  'ex-cat-cow': 'videos/1314-qLpO4vV.gif',
  'bk-gentle-cat-camel': 'videos/1314-qLpO4vV.gif',
  'cat-camel': 'videos/1314-qLpO4vV.gif',

  // Cobra & Upward Dog (Prone back extension)
  'cobra': 'videos/1366-01qpYSe.gif',
  'ex-cobra': 'videos/1366-01qpYSe.gif',
  'bk-prone-cobra': 'videos/1366-01qpYSe.gif',
  'cobra-stretch': 'videos/1366-01qpYSe.gif',
  'upward-facing-dog': 'videos/1366-01qpYSe.gif',

  // Dead Bug
  'dead-bug': 'videos/0276-iny3m5y.gif',
  'ab-dead-bug': 'videos/0276-iny3m5y.gif',
  'ab-banded-dead-bug': 'videos/0276-iny3m5y.gif',
  'obl-contralateral-deadbug': 'videos/0276-iny3m5y.gif',

  // McGill Curl-Up / Abdominals
  'ab-mcgill-curlup': 'videos/3016-g2oKspu.gif',
  'curl-up': 'videos/3016-g2oKspu.gif',
  'ab-stomach-vacuum': 'videos/0001-2gPfomN.gif',
  'ab-isometric-knee-press': 'videos/0276-iny3m5y.gif',
  'ab-heel-taps': 'videos/0006-qaZVsGk.gif',
  'ab-seated-lean-back': 'videos/3016-g2oKspu.gif',
  'ab-wall-press': 'videos/0659-LEH9jxP.gif',

  // Bear Crawl
  'ab-bear-crawl-hold': 'videos/3360-0Yz8WdV.gif',
  'bear-crawl': 'videos/3360-0Yz8WdV.gif',

  // Pallof Press & Chops
  'obl-pallof-press': 'videos/0979-9pa4H5m.gif',
  'pallof-press': 'videos/0979-9pa4H5m.gif',
  'obl-half-kneeling-chop': 'videos/0014-r7cT9YD.gif',

  // Clamshell & Lateral Hip
  'obl-clamshell': 'videos/1774-WL4EmxJ.gif',
  'clamshells': 'videos/1774-WL4EmxJ.gif',
  'obl-side-lying-leg-lift': 'videos/0710-7WaDzyL.gif',
  'obl-fire-hydrant': 'videos/0710-7WaDzyL.gif',
  'obl-suitcase-carry': 'videos/3544-5VXmnV5.gif',

  // Bird Dog & Back/Posterior Chain
  'bk-bird-dog': 'videos/1366-01qpYSe.gif',
  'bird-dog': 'videos/1366-01qpYSe.gif',
  'bk-prone-arm-leg-lift': 'videos/1333-PERjVm8.gif',
  'bk-prone-w-to-y': 'videos/1334-o1HGDSq.gif',
  'bk-seated-band-row': 'videos/1003-w1NOByi.gif',
  'bk-wall-angels': 'videos/1407-PzNxakt.gif',
  'bk-standing-lumbar-extension': 'videos/1314-qLpO4vV.gif',
  'swimmer-and-superman': 'videos/1333-PERjVm8.gif',
  'cross-touch-and-reach': 'videos/1685-QChZi3x.gif',
  'spine-lumbar-twist-stretch-right': 'videos/1358-jDOKRM5.gif',
  'seated-side-bend-right': 'videos/0002-Hy9D21L.gif',
  'seated-side-bend-left': 'videos/0002-Hy9D21L.gif',
  'seated-spinal-twist-right': 'videos/1358-jDOKRM5.gif',
};

/**
 * Normalizes an exercise name or slug for comparison.
 */
export function normalizeExerciseKey(text?: string): string {
  if (!text) return '';
  return text
    .toLowerCase()
    .trim()
    .replace(/^ex-/, '')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-');
}

/**
 * Resolves exercise animation GIF and thumbnail from the dataset.
 */
export function resolveExerciseMedia(
  exerciseOrSlug?: Exercise | string,
  categoryHint?: string
): ResolvedExerciseMedia | null {
  if (!exerciseOrSlug) return null;

  // 1. Direct custom gifUrl on the Exercise object
  if (typeof exerciseOrSlug === 'object') {
    if (exerciseOrSlug.gifUrl) {
      const isFull = exerciseOrSlug.gifUrl.startsWith('http://') || exerciseOrSlug.gifUrl.startsWith('https://');
      const gifUrl = isFull ? exerciseOrSlug.gifUrl : `${CDN_BASE}${exerciseOrSlug.gifUrl.replace(/^\//, '')}`;
      const rawGifUrl = isFull ? exerciseOrSlug.gifUrl : `${RAW_BASE}${exerciseOrSlug.gifUrl.replace(/^\//, '')}`;
      const thumbUrl = exerciseOrSlug.thumbnailUrl || gifUrl;
      return {
        gifUrl,
        thumbnailUrl: thumbUrl,
        rawGifUrl,
        name: exerciseOrSlug.name || exerciseOrSlug.arabicName,
        attribution: GYM_VISUAL_ATTRIBUTION,
      };
    }
  }

  // 2. Identify keys to search
  const exObj = typeof exerciseOrSlug === 'object' ? exerciseOrSlug : null;
  const rawKey = typeof exerciseOrSlug === 'string' ? exerciseOrSlug : (exerciseOrSlug.id || exerciseOrSlug.animationSlug || exerciseOrSlug.name);
  const normalizedKey = normalizeExerciseKey(rawKey);

  // 3. Check explicit slug map
  if (EXERCISE_SLUG_MAP[rawKey]) {
    const relGif = EXERCISE_SLUG_MAP[rawKey];
    const relImg = relGif.replace('videos/', 'images/').replace('.gif', '.jpg');
    return {
      gifUrl: `${CDN_BASE}${relGif}`,
      thumbnailUrl: `${CDN_BASE}${relImg}`,
      rawGifUrl: `${RAW_BASE}${relGif}`,
      name: exObj?.name || rawKey,
      attribution: GYM_VISUAL_ATTRIBUTION,
    };
  }

  if (EXERCISE_SLUG_MAP[normalizedKey]) {
    const relGif = EXERCISE_SLUG_MAP[normalizedKey];
    const relImg = relGif.replace('videos/', 'images/').replace('.gif', '.jpg');
    return {
      gifUrl: `${CDN_BASE}${relGif}`,
      thumbnailUrl: `${CDN_BASE}${relImg}`,
      rawGifUrl: `${RAW_BASE}${relGif}`,
      name: exObj?.name || rawKey,
      attribution: GYM_VISUAL_ATTRIBUTION,
    };
  }

  // 4. Exact or strict multi-word match in dataset catalog (no loose single-word or category fallbacks)
  const searchName = (exObj?.name || rawKey).toLowerCase().trim();
  const searchEnglishClean = searchName.replace(/[^a-zA-Z0-9\s]/g, ' ').trim();

  // Exact match by datasetId / 4-digit id
  let matched: ExerciseDatasetEntry | undefined;
  if (exObj?.datasetId) {
    matched = catalog.find((c) => c.id === exObj.datasetId);
  }
  if (!matched && /^\d{4}$/.test(rawKey)) {
    matched = catalog.find((c) => c.id === rawKey);
  }

  // Exact match by name
  if (!matched && searchName) {
    matched = catalog.find((c) => c.name.toLowerCase() === searchName);
  }

  // Strict match requiring ALL significant English words (for 2+ words)
  if (!matched && searchEnglishClean.length >= 3) {
    const words = searchEnglishClean.split(/\s+/).filter((w) => w.length > 2);
    if (words.length >= 2) {
      matched = catalog.find((c) => words.every((w) => c.name.toLowerCase().includes(w)));
    }
  }

  if (matched) {
    return {
      gifUrl: `${CDN_BASE}${matched.gif}`,
      thumbnailUrl: `${CDN_BASE}${matched.image}`,
      rawGifUrl: `${RAW_BASE}${matched.gif}`,
      datasetId: matched.id,
      name: matched.name,
      attribution: GYM_VISUAL_ATTRIBUTION,
    };
  }

  // Honest fallback: return null when no genuine exercise media matches
  void categoryHint;
  return null;
}

export interface DatasetFilterOptions {
  query?: string;
  bodyPart?: string;
  equipment?: string;
  limit?: number;
  offset?: number;
}

export function getDatasetFacets(): { bodyParts: string[]; equipment: string[]; total: number } {
  const bodyPartsSet = new Set<string>();
  const equipmentSet = new Set<string>();
  for (const entry of catalog) {
    if (entry.category) bodyPartsSet.add(entry.category);
    if (entry.equipment) equipmentSet.add(entry.equipment);
  }
  return {
    bodyParts: Array.from(bodyPartsSet).sort(),
    equipment: Array.from(equipmentSet).sort(),
    total: catalog.length,
  };
}

export function filterExercisesDataset({
  query = '',
  bodyPart = 'all',
  equipment = 'all',
  limit = 24,
  offset = 0,
}: DatasetFilterOptions): { items: ExerciseDatasetEntry[]; total: number; hasMore: boolean } {
  const q = query.toLowerCase().trim();
  const filtered = catalog.filter((entry) => {
    if (bodyPart !== 'all' && entry.category !== bodyPart) return false;
    if (equipment !== 'all' && entry.equipment !== equipment) return false;
    if (!q) return true;
    return (
      entry.name.toLowerCase().includes(q) ||
      entry.category.toLowerCase().includes(q) ||
      entry.target.toLowerCase().includes(q) ||
      entry.equipment.toLowerCase().includes(q)
    );
  });
  const items = filtered.slice(offset, offset + limit);
  return {
    items,
    total: filtered.length,
    hasMore: offset + items.length < filtered.length,
  };
}

/**
 * Searches the 1,324 dataset exercises by name, body part, or target muscle.
 */
export function searchExercisesDataset(query: string, limit: number = 20): ExerciseDatasetEntry[] {
  return filterExercisesDataset({ query, limit }).items;
}
