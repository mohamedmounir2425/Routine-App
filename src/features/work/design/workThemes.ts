import { workspaceStorage } from '../../../db/workspaceScope';

export type WorkThemeId =
  | 'clickup-classic'
  | 'electric-cobalt'
  | 'solar-pulse'
  | 'vivid-emerald'
  | 'royal-violet'
  | 'studio'
  | 'warm-paper'
  | 'nordic-mist'
  | 'matcha-calm'
  | 'midnight-dusk'
  | 'cyber-slate';

export type WorkAtmosphereId =
  | 'none'
  | 'winter'
  | 'ramadan'
  | 'championship'
  | 'tactical'
  | 'botanical'
  | 'aurora'
  | 'cosmic';

export interface WorkThemePreset {
  id: WorkThemeId;
  category: 'energetic' | 'calm';
  nameEn: string;
  nameAr: string;
  taglineAr: string;
  swatch: string;
  previewBg: string;
  previewSidebar: string;
  previewCard: string;
  previewBorder: string;
  darkPreviewBg: string;
  darkPreviewSidebar: string;
  darkPreviewCard: string;
}

export interface WorkAtmospherePreset {
  id: WorkAtmosphereId;
  nameEn: string;
  nameAr: string;
  descAr: string;
  accentHint: string;
}

export interface WorkMoodBundle {
  id: string;
  nameAr: string;
  nameEn: string;
  themeId: WorkThemeId;
  atmosphereId: WorkAtmosphereId;
  swatch: string;
}

export const WORK_THEMES: WorkThemePreset[] = [
  // Crisp, High-Clarity Energetic Themes
  {
    id: 'electric-cobalt',
    category: 'energetic',
    nameEn: 'Electric Cobalt',
    nameAr: 'كوبالت نشيط',
    taglineAr: 'أبيض صافي وأزرق كهربائي واضح',
    swatch: '#2563EB',
    previewBg: '#F4F7FC',
    previewSidebar: '#EBF2FF',
    previewCard: '#FFFFFF',
    previewBorder: '#D5E0F2',
    darkPreviewBg: '#0B1120',
    darkPreviewSidebar: '#0F172A',
    darkPreviewCard: '#141E33',
  },
  {
    id: 'solar-pulse',
    category: 'energetic',
    nameEn: 'Solar Pulse',
    nameAr: 'طاقة برتقالية',
    taglineAr: 'نشاط وحيوية وإشراقة واضحة',
    swatch: '#F97316',
    previewBg: '#FAF8F5',
    previewSidebar: '#FFF3E8',
    previewCard: '#FFFFFF',
    previewBorder: '#F0DEC9',
    darkPreviewBg: '#140F0C',
    darkPreviewSidebar: '#1C140F',
    darkPreviewCard: '#241A14',
  },
  {
    id: 'vivid-emerald',
    category: 'energetic',
    nameEn: 'Momentum Mint',
    nameAr: 'زخم زمردي',
    taglineAr: 'طاقة إنجاز وانتعاش بصري عالٍ',
    swatch: '#059669',
    previewBg: '#F3FAF7',
    previewSidebar: '#E6F7F0',
    previewCard: '#FFFFFF',
    previewBorder: '#CBE7DA',
    darkPreviewBg: '#081310',
    darkPreviewSidebar: '#0B1A15',
    darkPreviewCard: '#11241E',
  },
  {
    id: 'royal-violet',
    category: 'energetic',
    nameEn: 'ClickUp Vivid',
    nameAr: 'بنفسجي حيوي',
    taglineAr: 'وضوح ClickUp الأيقوني بطاقة أعلى',
    swatch: '#6D28D9',
    previewBg: '#F7F5FD',
    previewSidebar: '#EFEAFF',
    previewCard: '#FFFFFF',
    previewBorder: '#DDD4F6',
    darkPreviewBg: '#0E0B1A',
    darkPreviewSidebar: '#141224',
    darkPreviewCard: '#1B1830',
  },
  // Restful Calm Palettes
  {
    id: 'clickup-classic',
    category: 'calm',
    nameEn: 'ClickUp Neutral',
    nameAr: 'كليك أب كلاسيك',
    taglineAr: 'أبيض ورمادي نقي زي ClickUp بدون ألوان خلفية',
    swatch: '#7B68EE',
    previewBg: '#FFFFFF',
    previewSidebar: '#F7F8F9',
    previewCard: '#FFFFFF',
    previewBorder: '#E6E8EC',
    darkPreviewBg: '#111113',
    darkPreviewSidebar: '#161618',
    darkPreviewCard: '#1B1B1E',
  },
  {
    id: 'studio',
    category: 'calm',
    nameEn: 'Clean Studio',
    nameAr: 'استوديو نقي',
    taglineAr: 'أبيض هادئ وتباين مريح',
    swatch: '#5E6AD2',
    previewBg: '#F7F8FA',
    previewSidebar: '#EFF1F5',
    previewCard: '#FFFFFF',
    previewBorder: '#E2E6EC',
    darkPreviewBg: '#111318',
    darkPreviewSidebar: '#151820',
    darkPreviewCard: '#181B22',
  },
  {
    id: 'warm-paper',
    category: 'calm',
    nameEn: 'Warm Linen',
    nameAr: 'ورق دافئ',
    taglineAr: 'كريمي لطيف يحمي العين',
    swatch: '#B85D3B',
    previewBg: '#F5F1E8',
    previewSidebar: '#EFEAE0',
    previewCard: '#FCF9F2',
    previewBorder: '#E3DACB',
    darkPreviewBg: '#171411',
    darkPreviewSidebar: '#1C1814',
    darkPreviewCard: '#211D18',
  },
  {
    id: 'nordic-mist',
    category: 'calm',
    nameEn: 'Nordic Mist',
    nameAr: 'ضباب شمالي',
    taglineAr: 'صفاء بارد للتركيز العميق',
    swatch: '#2B6CB0',
    previewBg: '#F0F4F8',
    previewSidebar: '#E7EEF4',
    previewCard: '#F9FBFD',
    previewBorder: '#D6E0EA',
    darkPreviewBg: '#0E1520',
    darkPreviewSidebar: '#111A28',
    darkPreviewCard: '#151F2D',
  },
  {
    id: 'matcha-calm',
    category: 'calm',
    nameEn: 'Botanical Sage',
    nameAr: 'أخضر مريح',
    taglineAr: 'توازن طبيعي بلا إجهاد',
    swatch: '#2D7A5E',
    previewBg: '#F1F5F0',
    previewSidebar: '#E7EFE6',
    previewCard: '#FAFCFA',
    previewBorder: '#D5E0D3',
    darkPreviewBg: '#101714',
    darkPreviewSidebar: '#131C18',
    darkPreviewCard: '#17211C',
  },
  {
    id: 'midnight-dusk',
    category: 'calm',
    nameEn: 'Velvet Dusk',
    nameAr: 'مخملي هادئ',
    taglineAr: 'لافندر ناعم وإلهام ليلي',
    swatch: '#6B53D6',
    previewBg: '#F4F2F8',
    previewSidebar: '#ECE8F4',
    previewCard: '#FCFBFE',
    previewBorder: '#DDD7EB',
    darkPreviewBg: '#13111C',
    darkPreviewSidebar: '#171423',
    darkPreviewCard: '#1C1829',
  },
  {
    id: 'cyber-slate',
    category: 'calm',
    nameEn: 'Carbon Precision',
    nameAr: 'جرافيت تكتيكي',
    taglineAr: 'دقة معدنية عصرية',
    swatch: '#0E7C86',
    previewBg: '#EEF2F5',
    previewSidebar: '#E3E9EF',
    previewCard: '#F9FBFD',
    previewBorder: '#CED8E2',
    darkPreviewBg: '#0D1117',
    darkPreviewSidebar: '#10161F',
    darkPreviewCard: '#141B24',
  },
];

export const WORK_ATMOSPHERES: WorkAtmospherePreset[] = [
  {
    id: 'none',
    nameEn: 'Clean',
    nameAr: 'نظيف',
    descAr: 'بدون مؤثرات على الحواف',
    accentHint: '#64748b',
  },
  {
    id: 'winter',
    nameEn: 'Winter Frost',
    nameAr: 'شتاء وثلج',
    descAr: 'صقيع كريستالي متشعب وثلج ناعم على الحواف',
    accentHint: '#38bdf8',
  },
  {
    id: 'aurora',
    nameEn: 'Aurora',
    nameAr: 'الشفق القطبي',
    descAr: 'شريط أضواء قطبية خافت وقمم جبلية بالركن',
    accentHint: '#10b981',
  },
  {
    id: 'cosmic',
    nameEn: 'Cosmic',
    nameAr: 'مجرة ونجوم',
    descAr: 'كوكب بحلقة وكوكبات نجوم رفيعة بالركن',
    accentHint: '#8b5cf6',
  },
  {
    id: 'ramadan',
    nameEn: 'Ramadan',
    nameAr: 'رمضان',
    descAr: 'فوانيس وهلال ذهبي هادئ بالزوايا',
    accentHint: '#d97706',
  },
  {
    id: 'championship',
    nameEn: 'Match Day',
    nameAr: 'أجواء البطولة',
    descAr: 'إضاءة ملعب خافتة وكأس وكرة بالركن',
    accentHint: '#16a34a',
  },
  {
    id: 'tactical',
    nameEn: 'Tactical HUD',
    nameAr: 'إطار تكتيكي',
    descAr: 'زوايا هندسية وشبكة رادار دقيقة بالركن',
    accentHint: '#06b6d4',
  },
  {
    id: 'botanical',
    nameEn: 'Botanical',
    nameAr: 'نباتي هادئ',
    descAr: 'أغصان ناعمة وأوراق هادئة على الجوانب',
    accentHint: '#2d7a5e',
  },
];

export const WORK_MOOD_BUNDLES: WorkMoodBundle[] = [
  {
    id: 'bundle-winter',
    nameAr: 'شتاء كريستالي',
    nameEn: 'Winter Crystal',
    themeId: 'electric-cobalt',
    atmosphereId: 'winter',
    swatch: '#2563EB',
  },
  {
    id: 'bundle-aurora',
    nameAr: 'طاقة الشفق',
    nameEn: 'Aurora Energy',
    themeId: 'vivid-emerald',
    atmosphereId: 'aurora',
    swatch: '#059669',
  },
  {
    id: 'bundle-cosmic',
    nameAr: 'تركيز كوني',
    nameEn: 'Cosmic Focus',
    themeId: 'royal-violet',
    atmosphereId: 'cosmic',
    swatch: '#6D28D9',
  },
  {
    id: 'bundle-match',
    nameAr: 'حماس البطولة',
    nameEn: 'Match Day',
    themeId: 'solar-pulse',
    atmosphereId: 'championship',
    swatch: '#F97316',
  },
  {
    id: 'bundle-ramadan',
    nameAr: 'ليالي رمضان',
    nameEn: 'Ramadan Nights',
    themeId: 'warm-paper',
    atmosphereId: 'ramadan',
    swatch: '#B85D3B',
  },
  {
    id: 'bundle-tactical',
    nameAr: 'HUD تكتيكي',
    nameEn: 'Tactical HUD',
    themeId: 'cyber-slate',
    atmosphereId: 'tactical',
    swatch: '#0E7C86',
  },
];

const WORK_THEME_KEY = 'work_clickup_theme_v1';
const WORK_ATMOSPHERE_KEY = 'work_clickup_atmosphere_v1';

const VALID_THEME_IDS = new Set<WorkThemeId>(WORK_THEMES.map((t) => t.id));
const VALID_ATMOSPHERE_IDS = new Set<WorkAtmosphereId>(WORK_ATMOSPHERES.map((a) => a.id));

const LEGACY_THEME_MAP: Record<string, WorkThemeId> = {
  indigo: 'studio',
  ocean: 'nordic-mist',
  emerald: 'matcha-calm',
  amber: 'warm-paper',
  plum: 'midnight-dusk',
  teal: 'cyber-slate',
};

export function loadWorkTheme(): WorkThemeId {
  try {
    const raw = workspaceStorage.getItem(WORK_THEME_KEY);
    if (raw) {
      if (VALID_THEME_IDS.has(raw as WorkThemeId)) {
        return raw as WorkThemeId;
      }
      if (raw in LEGACY_THEME_MAP) {
        return LEGACY_THEME_MAP[raw];
      }
    }
  } catch {
    // ignore storage errors
  }
  return 'royal-violet';
}

export function saveWorkTheme(themeId: WorkThemeId): void {
  try {
    workspaceStorage.setItem(WORK_THEME_KEY, themeId);
  } catch {
    // ignore storage errors
  }
}

export function loadWorkAtmosphere(): WorkAtmosphereId {
  try {
    const raw = workspaceStorage.getItem(WORK_ATMOSPHERE_KEY);
    if (raw && VALID_ATMOSPHERE_IDS.has(raw as WorkAtmosphereId)) {
      return raw as WorkAtmosphereId;
    }
  } catch {
    // ignore storage errors
  }
  return 'none';
}

export function saveWorkAtmosphere(atmosphereId: WorkAtmosphereId): void {
  try {
    workspaceStorage.setItem(WORK_ATMOSPHERE_KEY, atmosphereId);
  } catch {
    // ignore storage errors
  }
}
