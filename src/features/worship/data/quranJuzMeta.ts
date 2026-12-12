import { getSurahByNumber } from './surahMeta';

export interface QuranRubInfo {
  index: number; // 1..8 within Juz
  surahNumber: number;
  fromAyah: number;
  toAyah: number;
  fromPage: number;
  toPage: number;
  opening: string;
}

export interface QuranJuzInfo {
  number: number; // 1..30
  name: string;
  startPage: number;
  endPage: number;
  startSurah: number;
  endSurah: number;
  opening: string;
  rubs?: QuranRubInfo[];
}

// Authentic 30 Juz of the Holy Quran (Madinah Mushaf 604 pages)
export const QURAN_JUZ_LIST: QuranJuzInfo[] = [
  {
    number: 1,
    name: 'الم',
    startPage: 1,
    endPage: 21,
    startSurah: 1,
    endSurah: 2,
    opening: 'الم ۝ ذَلِكَ الْكِتَابُ لَا رَيْبَ فِيهِ',
    rubs: [
      { index: 1, surahNumber: 2, fromAyah: 1, toAyah: 25, fromPage: 1, toPage: 5, opening: 'الم ۝ ذَلِكَ الْكِتَابُ لَا رَيْبَ فِيهِ' },
      { index: 2, surahNumber: 2, fromAyah: 26, toAyah: 43, fromPage: 5, toPage: 7, opening: 'إِنَّ اللَّهَ لَا يَسْتَحْيِي أَن يَضْرِبَ مَثَلًا' },
      { index: 3, surahNumber: 2, fromAyah: 44, toAyah: 59, fromPage: 7, toPage: 9, opening: 'أَتَأْمُرُونَ النَّاسَ بِالْبِرِّ وَتَنسَوْنَ أَنفُسَكُمْ' },
      { index: 4, surahNumber: 2, fromAyah: 60, toAyah: 74, fromPage: 9, toPage: 11, opening: 'وَإِذِ اسْتَسْقَى مُوسَى لِقَوْمِهِ' },
      { index: 5, surahNumber: 2, fromAyah: 75, toAyah: 91, fromPage: 11, toPage: 14, opening: 'أَفَتَطْمَعُونَ أَن يُؤْمِنُوا لَكُمْ' },
      { index: 6, surahNumber: 2, fromAyah: 92, toAyah: 105, fromPage: 14, toPage: 16, opening: 'وَلَقَدْ جَاءَكُم مُّوسَى بِالْبَيِّنَاتِ' },
      { index: 7, surahNumber: 2, fromAyah: 106, toAyah: 123, fromPage: 17, toPage: 19, opening: 'مَا نَنسَخْ مِنْ آيَةٍ أَوْ نُنسِهَا' },
      { index: 8, surahNumber: 2, fromAyah: 124, toAyah: 141, fromPage: 19, toPage: 21, opening: 'وَإِذِ ابْتَلَى إِبْرَاهِيمَ رَبُّهُ بِكَلِمَاتٍ' },
    ],
  },
  {
    number: 2,
    name: 'سيقول',
    startPage: 22,
    endPage: 41,
    startSurah: 2,
    endSurah: 2,
    opening: 'سَيَقُولُ السُّفَهَاءُ مِنَ النَّاسِ',
    rubs: [
      { index: 1, surahNumber: 2, fromAyah: 142, toAyah: 157, fromPage: 22, toPage: 24, opening: 'سَيَقُولُ السُّفَهَاءُ مِنَ النَّاسِ' },
      { index: 2, surahNumber: 2, fromAyah: 158, toAyah: 176, fromPage: 24, toPage: 26, opening: 'إِنَّ الصَّفَا وَالْمَرْوَةَ مِن شَعَائِرِ اللَّهِ' },
      { index: 3, surahNumber: 2, fromAyah: 177, toAyah: 188, fromPage: 27, toPage: 29, opening: 'لَّيْسَ الْبِرَّ أَن تُوَلُّوا وُجُوهَكُمْ' },
      { index: 4, surahNumber: 2, fromAyah: 189, toAyah: 202, fromPage: 29, toPage: 31, opening: 'يَسْأَلُونَكَ عَنِ الْأَهِلَّةِ' },
      { index: 5, surahNumber: 2, fromAyah: 203, toAyah: 218, fromPage: 32, toPage: 34, opening: 'وَاذْكُرُوا اللَّهَ فِي أَيَّامٍ مَّعْدُودَاتٍ' },
      { index: 6, surahNumber: 2, fromAyah: 219, toAyah: 232, fromPage: 34, toPage: 37, opening: 'يَسْأَلُونَكَ عَنِ الْخَمْرِ وَالْمَيْسِرِ' },
      { index: 7, surahNumber: 2, fromAyah: 233, toAyah: 242, fromPage: 37, toPage: 39, opening: 'وَالْوَالِدَاتُ يُرْضِعْنَ أَوْلَادَهُنَّ' },
      { index: 8, surahNumber: 2, fromAyah: 243, toAyah: 252, fromPage: 39, toPage: 41, opening: 'أَلَمْ تَرَ إِلَى الَّذِينَ خَرَجُوا مِن دِيَارِهِمْ' },
    ],
  },
  { number: 3, name: 'تلك الرسل', startPage: 42, endPage: 61, startSurah: 2, endSurah: 3, opening: 'تِلْكَ الرُّسُلُ فَضَّلْنَا بَعْضَهُمْ عَلَى بَعْضٍ' },
  { number: 4, name: 'لن تنالوا', startPage: 62, endPage: 81, startSurah: 3, endSurah: 4, opening: 'لَن تَنَالُوا الْبِرَّ حَتَّى تُنفِقُوا مِمَّا تُحِبُّونَ' },
  { number: 5, name: 'والمحصنات', startPage: 82, endPage: 101, startSurah: 4, endSurah: 4, opening: 'وَالْمُحْصَنَاتُ مِنَ النِّسَاءِ' },
  { number: 6, name: 'لا يحب الله', startPage: 102, endPage: 121, startSurah: 4, endSurah: 5, opening: 'لَّا يُحِبُّ اللَّهُ الْجَهْرَ بِالسُّوءِ مِنَ الْقَوْلِ' },
  { number: 7, name: 'وإذا سمعوا', startPage: 122, endPage: 141, startSurah: 5, endSurah: 6, opening: 'وَإِذَا سَمِعُوا مَا أُنزِلَ إِلَى الرَّسُولِ' },
  { number: 8, name: 'ولو أننا', startPage: 142, endPage: 161, startSurah: 6, endSurah: 7, opening: 'وَلَوْ أَنَّنَا نَزَّلْنَا إِلَيْهِمُ الْمَلَائِكَةَ' },
  { number: 9, name: 'قال الملأ', startPage: 162, endPage: 181, startSurah: 7, endSurah: 8, opening: 'قَالَ الْمَلَأُ الَّذِينَ اسْتَكْبَرُوا مِن قَوْمِهِ' },
  { number: 10, name: 'واعلموا', startPage: 182, endPage: 201, startSurah: 8, endSurah: 9, opening: 'وَاعْلَمُوا أَنَّمَا غَنِمْتُم مِّن شَيْءٍ' },
  { number: 11, name: 'يعتذرون', startPage: 202, endPage: 221, startSurah: 9, endSurah: 11, opening: 'يَعْتَذِرُونَ إِلَيْكُمْ إِذَا رَجَعْتُمْ إِلَيْهِمْ' },
  { number: 12, name: 'وما من دابة', startPage: 222, endPage: 241, startSurah: 11, endSurah: 12, opening: 'وَمَا مِن دَابَّةٍ فِي الْأَرْضِ إِلَّا عَلَى اللَّهِ رِزْقُهَا' },
  { number: 13, name: 'وما أبرئ', startPage: 242, endPage: 261, startSurah: 12, endSurah: 14, opening: 'وَمَا أُبَرِّئُ نَفْسِي إِنَّ النَّفْسَ لَأَمَّارَةٌ بِالسُّوءِ' },
  { number: 14, name: 'ربما', startPage: 262, endPage: 281, startSurah: 15, endSurah: 16, opening: 'الر ۝ تِلْكَ آيَاتُ الْكِتَابِ وَقُرْآنٍ مُّبِينٍ' },
  { number: 15, name: 'سبحان الذي', startPage: 282, endPage: 301, startSurah: 17, endSurah: 18, opening: 'سُبْحَانَ الَّذِي أَسْرَى بِعَبْدِهِ لَيْلًا' },
  { number: 16, name: 'قال ألم', startPage: 302, endPage: 321, startSurah: 18, endSurah: 20, opening: 'قَالَ أَلَمْ أَقُل لَّكَ إِنَّكَ لَن تَسْتَطِيعَ مَعِيَ صَبْرًا' },
  { number: 17, name: 'اقترب', startPage: 322, endPage: 341, startSurah: 21, endSurah: 22, opening: 'اقْتَرَبَ لِلنَّاسِ حِسَابُهُمْ وَهُمْ فِي غَفْلَةٍ مُّعْرِضُونَ' },
  { number: 18, name: 'قد أفلح', startPage: 342, endPage: 361, startSurah: 23, endSurah: 25, opening: 'قَدْ أَفْلَحَ الْمُؤْمِنُونَ' },
  { number: 19, name: 'وقال الذين', startPage: 362, endPage: 381, startSurah: 25, endSurah: 27, opening: 'وَقَالَ الَّذِينَ لَا يَرْجُونَ لِقَاءَنَا' },
  { number: 20, name: 'أمن خلق', startPage: 382, endPage: 401, startSurah: 27, endSurah: 29, opening: 'أَمَّنْ خَلَقَ السَّمَاوَاتِ وَالْأَرْضَ' },
  { number: 21, name: 'اتل ما أوحي', startPage: 402, endPage: 421, startSurah: 29, endSurah: 33, opening: 'اتْلُ مَا أُوحِيَ إِلَيْكَ مِنَ الْكِتَابِ' },
  { number: 22, name: 'ومن يقنت', startPage: 422, endPage: 441, startSurah: 33, endSurah: 36, opening: 'وَمَن يَقْنُتْ مِنكُنَّ لِلَّهِ وَرَسُولِهِ' },
  { number: 23, name: 'وما لي', startPage: 442, endPage: 461, startSurah: 36, endSurah: 39, opening: 'وَمَا لِيَ لَا أَعْبُدُ الَّذِي فَطَرَنِي' },
  { number: 24, name: 'فمن أظلم', startPage: 462, endPage: 481, startSurah: 39, endSurah: 41, opening: 'فَمَنْ أَظْلَمُ مِمَّن كَذَبَ عَلَى اللَّهِ' },
  { number: 25, name: 'إليه يرد', startPage: 482, endPage: 501, startSurah: 41, endSurah: 45, opening: 'إِلَيْهِ يُرَدُّ عِلْمُ السَّاعَةِ' },
  { number: 26, name: 'حم', startPage: 502, endPage: 521, startSurah: 46, endSurah: 51, opening: 'حم ۝ تَنزِيلُ الْكِتَابِ مِنَ اللَّهِ الْعَزِيزِ الْحَكِيمِ' },
  { number: 27, name: 'قال فما خطبكم', startPage: 522, endPage: 541, startSurah: 51, endSurah: 57, opening: 'قَالَ فَمَا خَطْبُكُمْ أَيُّهَا الْمُرْسَلُونَ' },
  { number: 28, name: 'قد سمع الله', startPage: 542, endPage: 561, startSurah: 58, endSurah: 66, opening: 'قَدْ سَمِعَ اللَّهُ قَوْلَ الَّتِي تُجَادِلُكَ' },
  {
    number: 29,
    name: 'تبارك',
    startPage: 562,
    endPage: 581,
    startSurah: 67,
    endSurah: 77,
    opening: 'تَبَارَكَ الَّذِي بِيَدِهِ الْمُلْكُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    rubs: [
      { index: 1, surahNumber: 67, fromAyah: 1, toAyah: 30, fromPage: 562, toPage: 564, opening: 'تَبَارَكَ الَّذِي بِيَدِهِ الْمُلْكُ' },
      { index: 2, surahNumber: 68, fromAyah: 1, toAyah: 52, fromPage: 564, toPage: 566, opening: 'ن ۝ وَالْقَلَمِ وَمَا يَسْطُرُونَ' },
      { index: 3, surahNumber: 69, fromAyah: 1, toAyah: 52, fromPage: 566, toPage: 568, opening: 'الْحَاقَّةُ ۝ مَا الْحَاقَّةُ' },
      { index: 4, surahNumber: 70, fromAyah: 1, toAyah: 44, fromPage: 568, toPage: 570, opening: 'سَأَلَ سَائِلٌ بِعَذَابٍ وَاقِعٍ' },
      { index: 5, surahNumber: 71, fromAyah: 1, toAyah: 28, fromPage: 570, toPage: 571, opening: 'إِنَّا أَرْسَلْنَا نُوحًا إِلَى قَوْمِهِ' },
      { index: 6, surahNumber: 72, fromAyah: 1, toAyah: 28, fromPage: 572, toPage: 573, opening: 'قُلْ أُوحِيَ إِلَيَّ أَنَّهُ اسْتَمَعَ نَفَرٌ' },
      { index: 7, surahNumber: 73, fromAyah: 1, toAyah: 20, fromPage: 574, toPage: 575, opening: 'يَا أَيُّهَا الْمُزَّمِّلُ ۝ قُمِ اللَّيْلَ' },
      { index: 8, surahNumber: 75, fromAyah: 1, toAyah: 40, fromPage: 577, toPage: 581, opening: 'لَا أُقْسِمُ بِيَوْمِ الْقِيَامَةِ' },
    ],
  },
  {
    number: 30,
    name: 'عمّ',
    startPage: 582,
    endPage: 604,
    startSurah: 78,
    endSurah: 114,
    opening: 'عَمَّ يَتَسَاءَلُونَ ۝ عَنِ النَّبَإِ الْعَظِيمِ',
    rubs: [
      { index: 1, surahNumber: 78, fromAyah: 1, toAyah: 40, fromPage: 582, toPage: 584, opening: 'عَمَّ يَتَسَاءَلُونَ ۝ عَنِ النَّبَإِ الْعَظِيمِ' },
      { index: 2, surahNumber: 80, fromAyah: 1, toAyah: 42, fromPage: 585, toPage: 587, opening: 'عَبَسَ وَتَوَلَّى ۝ أَن جَاءَهُ الْأَعْمَى' },
      { index: 3, surahNumber: 83, fromAyah: 1, toAyah: 36, fromPage: 587, toPage: 589, opening: 'وَيْلٌ لِّلْمُطَفِّفِينَ' },
      { index: 4, surahNumber: 85, fromAyah: 1, toAyah: 22, fromPage: 590, toPage: 592, opening: 'وَالسَّمَاءِ ذَاتِ الْبُرُوجِ' },
      { index: 5, surahNumber: 89, fromAyah: 1, toAyah: 30, fromPage: 593, toPage: 595, opening: 'وَالْفَجْرِ ۝ وَلَيَالٍ عَشْرٍ' },
      { index: 6, surahNumber: 92, fromAyah: 1, toAyah: 21, fromPage: 595, toPage: 597, opening: 'وَاللَّيْلِ إِذَا يَغْشَى' },
      { index: 7, surahNumber: 97, fromAyah: 1, toAyah: 5, fromPage: 598, toPage: 600, opening: 'إِنَّا أَنزَلْنَاهُ فِي لَيْلَةِ الْقَدْرِ' },
      { index: 8, surahNumber: 101, fromAyah: 1, toAyah: 11, fromPage: 600, toPage: 604, opening: 'الْقَارِعَةُ ۝ مَا الْقَارِعَةُ' },
    ],
  },
];

export function getJuzForPage(page: number): QuranJuzInfo {
  return (
    QURAN_JUZ_LIST.find((j) => page >= j.startPage && page <= j.endPage) ??
    QURAN_JUZ_LIST[0]
  );
}

/**
 * Returns the 8 Rub' (quarters) for any Juz:
 * Uses curated Quranic openings when defined, or cleanly partitions the Juz's pages into 8 quarters.
 */
export function getRubsForJuz(juz: QuranJuzInfo): QuranRubInfo[] {
  if (juz.rubs && juz.rubs.length > 0) return juz.rubs;

  const totalPages = juz.endPage - juz.startPage + 1;
  const rubs: QuranRubInfo[] = [];
  for (let i = 0; i < 8; i++) {
    const fromPage = juz.startPage + Math.floor((i * totalPages) / 8);
    const toPage =
      i === 7 ? juz.endPage : Math.max(fromPage, juz.startPage + Math.floor(((i + 1) * totalPages) / 8) - 1);
    const surahNum =
      i === 0
        ? juz.startSurah
        : i === 7
          ? juz.endSurah
          : Math.min(
              juz.endSurah,
              juz.startSurah + Math.floor((i / 7) * (juz.endSurah - juz.startSurah))
            );
    const surah = getSurahByNumber(surahNum);
    rubs.push({
      index: i + 1,
      surahNumber: surahNum,
      fromAyah: 1,
      toAyah: Math.min(surah.ayahs, 20),
      fromPage,
      toPage,
      opening: i === 0 ? juz.opening : `سورة ${surah.name} — صفحات ${fromPage} إلى ${toPage}`,
    });
  }
  return rubs;
}
