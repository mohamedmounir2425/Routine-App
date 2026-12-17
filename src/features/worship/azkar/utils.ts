import rawAzkarData from './data/azkar.json';
import { AzkarCategoryKey, Dhikr } from '../types';

interface RawDhikr {
  category: string;
  count: string;
  description: string;
  reference: string;
  zekr: string;
}

function mapCategoryToKey(cat: string): AzkarCategoryKey {
  if (cat === 'أذكار الصباح') return 'morning';
  if (cat === 'أذكار المساء') return 'evening';
  if (cat === 'أذكار الاستيقاظ من النوم') return 'waking';
  if (cat === 'أذكار النوم') return 'sleeping';
  if (cat === 'الأذكار بعد السلام من الصلاة') return 'after_prayer';
  if (cat.includes('الرُّقية الشرعية')) return 'ruqyah';
  return 'misc';
}

function parseCount(rawCount: string): number {
  if (!rawCount || typeof rawCount !== 'string') return 1;
  const cleaned = rawCount.trim();
  const num = parseInt(cleaned, 10);
  return isNaN(num) || num < 1 ? 1 : num;
}

function parseParagraphs(text: string): string[] {
  if (!text) return [];
  return text
    .replace(/\r/g, '')
    .split('\n')
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

const SURAH_IKHLAS_TEXT =
  'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ\nقُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُنْ لَهُ كُفُوًا أَحَدٌ';
const SURAH_FALAQ_TEXT =
  'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ\nقُلْ أَعُوذُ بِرَبِّ الْفَلَقِ ۝ مِنْ شَرِّ مَا خَلَقَ ۝ وَمِنْ شَرِّ غَاسِقٍ إِذَا وَقَبَ ۝ وَمِنْ شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ ۝ وَمِنْ شَرِّ حَاسِدٍ إِذَا حَسَدَ';
const SURAH_NAS_TEXT =
  'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ\nقُلْ أَعُوذُ بِرَبِّ النَّاسِ ۝ مَلِكِ النَّاسِ ۝ إِلَٰهِ النَّاسِ ۝ مِنْ شَرِّ الْوَسْوَاسِ الْخَنَّاسِ ۝ الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ ۝ مِنَ الْجِنَّةِ وَالنَّاسِ';

function expandCombinedDhikr(raw: RawDhikr, baseId: string, categoryKey: AzkarCategoryKey): Dhikr[] {
  const text = raw.zekr ? raw.zekr.trim() : '';
  const description = raw.description?.trim() || undefined;
  const reference = raw.reference?.trim() || undefined;

  const makeEntry = (suffix: string, entryText: string, count: number, ref?: string, desc?: string): Dhikr => ({
    id: `${baseId}${suffix}`,
    categoryKey,
    categoryArabic: raw.category,
    text: entryText,
    paragraphs: parseParagraphs(entryText),
    count,
    description: desc ?? description,
    reference: ref ?? reference,
  });

  // 1. After-prayer: split combined Istighfar (3x) + Allahumma Anta As-Salam (1x)
  if (categoryKey === 'after_prayer' && text.includes('أَسْتَغْفِرُ اللَّهَ') && text.includes('أَنْتَ السَّلاَمُ')) {
    return [
      makeEntry('_a', 'أَسْتَغْفِرُ اللَّهَ', 3, 'ثلاث مرات بعد السلام من الصلاة'),
      makeEntry(
        '_b',
        'اللَّهُمَّ أَنْتَ السَّلَامُ، وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ',
        1
      ),
    ];
  }

  // 2. After-prayer: split combined 33x Tasbeeh (SubhanAllah, Alhamdulillah, Allahu Akbar) + Tamam Al-Mi'ah
  if (
    categoryKey === 'after_prayer' &&
    text.includes('سُبْحَانَ اللَّهِ') &&
    text.includes('وَالْحَمْدُ لِلَّهِ') &&
    text.includes('وَاللَّهُ أَكْبَرُ')
  ) {
    return [
      makeEntry('_subhan', 'سُبْحَانَ اللَّهِ', 33, 'ثلاثاً وثلاثين مرة بعد الصلاة'),
      makeEntry('_hamd', 'الْحَمْدُ لِلَّهِ', 33, 'ثلاثاً وثلاثين مرة بعد الصلاة'),
      makeEntry('_akbar', 'اللَّهُ أَكْبَرُ', 33, 'ثلاثاً وثلاثين مرة بعد الصلاة'),
      makeEntry(
        '_tamam',
        'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ',
        1,
        'تمام المائة — غُفرت خطاياه وإن كانت مثل زبد البحر'
      ),
    ];
  }

  // 3. Sleeping: split combined 33/33/34 Tasbeeh
  if (
    categoryKey === 'sleeping' &&
    text.includes('سُبْحَانَ اللَّهِ') &&
    text.includes('وَالْحَمْدُ لِلَّهِ') &&
    text.includes('وَاللَّهُ أَكْبَرُ')
  ) {
    return [
      makeEntry('_subhan', 'سُبْحَانَ اللَّهِ', 33, 'ثلاثاً وثلاثين مرة عند النوم'),
      makeEntry('_hamd', 'الْحَمْدُ لِلَّهِ', 33, 'ثلاثاً وثلاثين مرة عند النوم'),
      makeEntry('_akbar', 'اللَّهُ أَكْبَرُ', 34, 'أربعاً وثلاثين مرة عند النوم'),
    ];
  }

  // 4. Split combined Al-Ikhlas + Al-Falaq + Al-Nas (in After-Prayer & Sleeping) into 3 separate entries
  if (
    (categoryKey === 'after_prayer' || categoryKey === 'sleeping') &&
    text.includes('قُلْ هُوَ اللَّهُ أَحَدٌ') &&
    text.includes('الْفَلَقِ') &&
    text.includes('النَّاسِ')
  ) {
    const surahCount = 3;
    const note =
      categoryKey === 'sleeping'
        ? 'يجمع كفيه وينفث فيهما ويقرأها ثلاث مرات ويمسح بها جسده'
        : 'ثلاث مرات بعد الفجر والمغرب، ومرة بعد سائر الصلوات';
    return [
      makeEntry('_ikhlas', SURAH_IKHLAS_TEXT, surahCount, 'سورة الإخلاص', note),
      makeEntry('_falaq', SURAH_FALAQ_TEXT, surahCount, 'سورة الفلق', note),
      makeEntry('_nas', SURAH_NAS_TEXT, surahCount, 'سورة الناس', note),
    ];
  }

  return [makeEntry('', text, parseCount(raw.count))];
}

export const ALL_DHIKR: Dhikr[] = (rawAzkarData as RawDhikr[]).flatMap((raw, idx) => {
  const categoryKey = mapCategoryToKey(raw.category);
  return expandCombinedDhikr(raw, `dhikr_${idx + 1}`, categoryKey);
});

export const MORNING_DHIKR = ALL_DHIKR.filter((d) => d.categoryKey === 'morning');
export const EVENING_DHIKR = ALL_DHIKR.filter((d) => d.categoryKey === 'evening');
export const WAKING_DHIKR = ALL_DHIKR.filter((d) => d.categoryKey === 'waking');
export const SLEEPING_DHIKR = ALL_DHIKR.filter((d) => d.categoryKey === 'sleeping');
export const AFTER_PRAYER_DHIKR = ALL_DHIKR.filter((d) => d.categoryKey === 'after_prayer');
export const RUQYAH_DHIKR = ALL_DHIKR.filter((d) => d.categoryKey === 'ruqyah');

export function getAzkarByCategory(key: AzkarCategoryKey): Dhikr[] {
  switch (key) {
    case 'morning':
      return MORNING_DHIKR;
    case 'evening':
      return EVENING_DHIKR;
    case 'waking':
      return WAKING_DHIKR;
    case 'sleeping':
      return SLEEPING_DHIKR;
    case 'after_prayer':
      return AFTER_PRAYER_DHIKR;
    case 'ruqyah':
      return RUQYAH_DHIKR;
    case 'all':
      return ALL_DHIKR;
    default:
      return ALL_DHIKR.filter((d) => d.categoryKey === 'misc');
  }
}

export function getCategoryTitle(key: AzkarCategoryKey): { title: string; icon: string; subtitle: string } {
  switch (key) {
    case 'morning':
      return { title: 'أذكار الصباح', icon: '🌅', subtitle: 'تحصين وبداية مباركة ليومك' };
    case 'evening':
      return { title: 'أذكار المساء', icon: '🌙', subtitle: 'سكينة وحفظ وأمان لمسائك' };
    case 'waking':
      return { title: 'أذكار الاستيقاظ', icon: '☀️', subtitle: 'الحمد لله الذي أحيانا' };
    case 'sleeping':
      return { title: 'أذكار النوم', icon: '🛌', subtitle: 'حرز وحفظ قبل المنام' };
    case 'after_prayer':
      return { title: 'أذكار بعد الصلاة', icon: '🕌', subtitle: 'الأذكار الواردة بعد كل فريضة' };
    case 'ruqyah':
      return { title: 'الرُّقية الشرعية', icon: '🛡️', subtitle: 'آيات وأدعية الشفاء والحفظ' };
    default:
      return { title: 'أدعية وأذكار منوعة', icon: '📖', subtitle: 'من حصن المسلم النبوي' };
  }
}

export function searchAzkar(query: string, category?: AzkarCategoryKey): Dhikr[] {
  const normalized = query.trim().toLowerCase();
  const source = category && category !== 'all' ? getAzkarByCategory(category) : ALL_DHIKR;
  if (!normalized) return source;

  return source.filter((d) => {
    return (
      d.text.toLowerCase().includes(normalized) ||
      (d.description && d.description.toLowerCase().includes(normalized)) ||
      (d.reference && d.reference.toLowerCase().includes(normalized)) ||
      d.categoryArabic.toLowerCase().includes(normalized)
    );
  });
}
