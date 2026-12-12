/**
 * Dhikr Session Theme System — Centralized Design Tokens
 * Provides 4 distinct visual atmospheres for the Dhikr reading experience:
 * 1. 🌿 Serenity (السكينة) — Default natural sage/olive
 * 2. 🌅 Dawn (نور الفجر) — Warm morning charcoal & soft sand
 * 3. 🌙 Evening (سكون المساء) — Deep twilight indigo & cool moonlight
 * 4. 🕯️ Solitude (الخلوة) — Minimalist deep onyx & quiet stone
 */

export type DhikrThemeId =
  | 'mushaf_light'
  | 'fajr_breeze'
  | 'warm_sand'
  | 'sanctuary_teal'
  | 'mushaf_olive'
  | 'serenity'
  | 'dawn'
  | 'evening'
  | 'solitude';

export interface DhikrThemeTokens {
  id: DhikrThemeId;
  nameArabic: string;
  subtitleArabic: string;
  icon: string;
  isLight?: boolean;

  // Backgrounds
  sessionBgHex: string;
  sessionBgStyle: string; // Full CSS or Tailwind class
  headerBgStyle: string;
  dockBgStyle: string;

  // Ambient Orbs
  ambientOrb1Class: string;
  ambientOrb2Class: string;
  ambientOrbOpacityNormal: string;
  ambientOrbOpacityFocus: string;

  // Primary Arabic Typography (Comfortable off-whites, never harsh #FFFFFF)
  arabicTextColor: string; // hex
  primaryTextColor: string;
  secondaryTextColor: string;

  // Card Surfaces
  cardBgNormal: string;
  cardBgFocus: string;
  cardBorderNormal: string;
  cardBorderFocus: string;
  cardBorderDone: string;
  cardBorderWaiting: string;

  // Accent & Action Gradients
  accentPrimary: string;
  accentSecondary: string;
  accentText: string;
  accentGradient: string;
  accentGradientFocus: string;
  accentShadow: string;
  accentRingWaiting: string;

  // Progress Bar
  progressBarTrack: string;
  progressBarFill: string;

  // Badges & Meta
  badgeClass: string;
  badgeFocusClass: string;

  // Virtue / Tadabbur Drawer
  tadabburDrawerNormal: string;
  tadabburDrawerFocus: string;
  tadabburButtonNormal: string;
  tadabburButtonFocus: string;

  // Completed State
  completedText: string;
  completedBadge: string;
  completedIconColor: string;

  // Preview Card Swatches for Settings Modal
  preview: {
    bgHex: string;
    cardBgHex: string;
    borderHex: string;
    accentHex: string;
    textHex: string;
    sampleSnippet: string;
  };
}

export const DHIKR_THEMES: Record<DhikrThemeId, DhikrThemeTokens> = {
  mushaf_light: {
    id: 'mushaf_light',
    nameArabic: 'ورق المصحف الفاتح',
    subtitleArabic: 'كريمي دافئ مريح للعين لقراءة الصباح',
    icon: '◈',
    isLight: true,

    sessionBgHex: '#F6F1E4',
    sessionBgStyle: 'bg-[#F6F1E4]',
    headerBgStyle: 'bg-[#FBF8F0]/95 border-[#567330]/20',
    dockBgStyle: 'bg-[#FFFDF6]/95 border-[#567330]/20',

    ambientOrb1Class: 'bg-[#567330]/8',
    ambientOrb2Class: 'bg-[#A67C2E]/8',
    ambientOrbOpacityNormal: 'opacity-60',
    ambientOrbOpacityFocus: 'opacity-15',

    arabicTextColor: '#1F241B',
    primaryTextColor: 'text-[#1F241B]',
    secondaryTextColor: 'text-[#5D5B4E]',

    cardBgNormal: 'bg-[#FFFDF6]',
    cardBgFocus: 'bg-[#FFFDF6]',
    cardBorderNormal: 'border-[#D9D0B8] hover:border-[#567330]/50',
    cardBorderFocus: 'border-[#D9D0B8]',
    cardBorderDone: 'border-[#567330]/40 bg-[#F2F6EC]',
    cardBorderWaiting: 'border-[#567330] bg-[#FFFDF6] ring-1 ring-[#567330]/25 shadow-[#567330]/10',

    accentPrimary: 'text-[#3F5721]',
    accentSecondary: 'text-[#85611E]',
    accentText: 'text-white',
    accentGradient: 'bg-gradient-to-r from-[#4A6528] to-[#567330] text-white shadow-[#567330]/20',
    accentGradientFocus: 'bg-gradient-to-r from-[#4A6528] to-[#567330] text-white shadow-none',
    accentShadow: 'shadow-[#567330]/15',
    accentRingWaiting: 'ring-[#567330]/35 shadow-[#567330]/15',

    progressBarTrack: 'bg-[#E8E1D0]',
    progressBarFill: 'bg-gradient-to-r from-[#567330] to-[#7CA04F]',

    badgeClass: 'bg-[#567330]/12 text-[#3F5721] border border-[#567330]/28',
    badgeFocusClass: 'bg-[#567330]/10 text-[#3F5721] border border-[#567330]/22',

    tadabburDrawerNormal: 'bg-[#F4EFE2] border border-[#D9D0B8] text-[#1F241B]',
    tadabburDrawerFocus: 'bg-[#F4EFE2] border border-[#D9D0B8] text-[#1F241B]',
    tadabburButtonNormal: 'text-[#85611E] bg-[#A67C2E]/10 border border-[#A67C2E]/25 hover:bg-[#A67C2E]/18',
    tadabburButtonFocus: 'text-[#85611E] bg-[#A67C2E]/10 border border-[#A67C2E]/25',

    completedText: 'text-[#3F5721]',
    completedBadge: 'bg-[#567330]/15 text-[#3F5721] border border-[#567330]/30',
    completedIconColor: 'text-[#3F5721]',

    preview: {
      bgHex: '#F6F1E4',
      cardBgHex: '#FFFDF6',
      borderHex: '#567330',
      accentHex: '#567330',
      textHex: '#1F241B',
      sampleSnippet: '﴿ الذكر ﴾',
    },
  },

  fajr_breeze: {
    id: 'fajr_breeze',
    nameArabic: 'نسيم الفجر',
    subtitleArabic: 'أخضر فستقي هادئ جداً بدون وهج',
    icon: '◇',
    isLight: true,

    sessionBgHex: '#EEF4F0',
    sessionBgStyle: 'bg-[#EEF4F0]',
    headerBgStyle: 'bg-[#F6FAF7]/95 border-[#136F63]/20',
    dockBgStyle: 'bg-[#FAFDFB]/95 border-[#136F63]/20',

    ambientOrb1Class: 'bg-[#136F63]/8',
    ambientOrb2Class: 'bg-[#B8841E]/8',
    ambientOrbOpacityNormal: 'opacity-55',
    ambientOrbOpacityFocus: 'opacity-15',

    arabicTextColor: '#112423',
    primaryTextColor: 'text-[#112423]',
    secondaryTextColor: 'text-[#4C6664]',

    cardBgNormal: 'bg-[#FAFDFB]',
    cardBgFocus: 'bg-[#FAFDFB]',
    cardBorderNormal: 'border-[#CFE0DA] hover:border-[#136F63]/50',
    cardBorderFocus: 'border-[#CFE0DA]',
    cardBorderDone: 'border-[#136F63]/40 bg-[#E6F4F0]',
    cardBorderWaiting: 'border-[#136F63] bg-[#FAFDFB] ring-1 ring-[#136F63]/25 shadow-[#136F63]/10',

    accentPrimary: 'text-[#0D574D]',
    accentSecondary: 'text-[#916512]',
    accentText: 'text-white',
    accentGradient: 'bg-gradient-to-r from-[#0F5E54] to-[#136F63] text-white shadow-[#136F63]/20',
    accentGradientFocus: 'bg-gradient-to-r from-[#0F5E54] to-[#136F63] text-white shadow-none',
    accentShadow: 'shadow-[#136F63]/15',
    accentRingWaiting: 'ring-[#136F63]/35 shadow-[#136F63]/15',

    progressBarTrack: 'bg-[#DCEAE4]',
    progressBarFill: 'bg-gradient-to-r from-[#136F63] to-[#17A88E]',

    badgeClass: 'bg-[#136F63]/12 text-[#0D574D] border border-[#136F63]/28',
    badgeFocusClass: 'bg-[#136F63]/10 text-[#0D574D] border border-[#136F63]/22',

    tadabburDrawerNormal: 'bg-[#E9F2EE] border border-[#CFE0DA] text-[#112423]',
    tadabburDrawerFocus: 'bg-[#E9F2EE] border border-[#CFE0DA] text-[#112423]',
    tadabburButtonNormal: 'text-[#916512] bg-[#B8841E]/10 border border-[#B8841E]/25 hover:bg-[#B8841E]/18',
    tadabburButtonFocus: 'text-[#916512] bg-[#B8841E]/10 border border-[#B8841E]/25',

    completedText: 'text-[#0D574D]',
    completedBadge: 'bg-[#136F63]/15 text-[#0D574D] border border-[#136F63]/30',
    completedIconColor: 'text-[#0D574D]',

    preview: {
      bgHex: '#EEF4F0',
      cardBgHex: '#FAFDFB',
      borderHex: '#136F63',
      accentHex: '#136F63',
      textHex: '#112423',
      sampleSnippet: '﴿ الذكر ﴾',
    },
  },

  warm_sand: {
    id: 'warm_sand',
    nameArabic: 'الرمال الدافئة',
    subtitleArabic: 'بيج ترابي هادئ ونحاسي وقور',
    icon: '❖',
    isLight: true,

    sessionBgHex: '#F4ECE0',
    sessionBgStyle: 'bg-[#F4ECE0]',
    headerBgStyle: 'bg-[#FAF4EA]/95 border-[#7D5A38]/20',
    dockBgStyle: 'bg-[#FDF9F2]/95 border-[#7D5A38]/20',

    ambientOrb1Class: 'bg-[#7D5A38]/8',
    ambientOrb2Class: 'bg-[#4F6D45]/8',
    ambientOrbOpacityNormal: 'opacity-55',
    ambientOrbOpacityFocus: 'opacity-15',

    arabicTextColor: '#292118',
    primaryTextColor: 'text-[#292118]',
    secondaryTextColor: 'text-[#6A5A49]',

    cardBgNormal: 'bg-[#FDF9F2]',
    cardBgFocus: 'bg-[#FDF9F2]',
    cardBorderNormal: 'border-[#DFD1BC] hover:border-[#7D5A38]/50',
    cardBorderFocus: 'border-[#DFD1BC]',
    cardBorderDone: 'border-[#4F6D45]/40 bg-[#EFF4EC]',
    cardBorderWaiting: 'border-[#7D5A38] bg-[#FDF9F2] ring-1 ring-[#7D5A38]/25 shadow-[#7D5A38]/10',

    accentPrimary: 'text-[#6E4D2E]',
    accentSecondary: 'text-[#3F5936]',
    accentText: 'text-white',
    accentGradient: 'bg-gradient-to-r from-[#6E4D2E] to-[#8C643E] text-white shadow-[#7D5A38]/20',
    accentGradientFocus: 'bg-gradient-to-r from-[#6E4D2E] to-[#8C643E] text-white shadow-none',
    accentShadow: 'shadow-[#7D5A38]/15',
    accentRingWaiting: 'ring-[#7D5A38]/35 shadow-[#7D5A38]/15',

    progressBarTrack: 'bg-[#E6DAC7]',
    progressBarFill: 'bg-gradient-to-r from-[#7D5A38] to-[#A67C52]',

    badgeClass: 'bg-[#7D5A38]/12 text-[#6E4D2E] border border-[#7D5A38]/28',
    badgeFocusClass: 'bg-[#7D5A38]/10 text-[#6E4D2E] border border-[#7D5A38]/22',

    tadabburDrawerNormal: 'bg-[#EFE6D8] border border-[#DFD1BC] text-[#292118]',
    tadabburDrawerFocus: 'bg-[#EFE6D8] border border-[#DFD1BC] text-[#292118]',
    tadabburButtonNormal: 'text-[#3F5936] bg-[#4F6D45]/10 border border-[#4F6D45]/25 hover:bg-[#4F6D45]/18',
    tadabburButtonFocus: 'text-[#3F5936] bg-[#4F6D45]/10 border border-[#4F6D45]/25',

    completedText: 'text-[#3F5936]',
    completedBadge: 'bg-[#4F6D45]/15 text-[#3F5936] border border-[#4F6D45]/30',
    completedIconColor: 'text-[#3F5936]',

    preview: {
      bgHex: '#F4ECE0',
      cardBgHex: '#FDF9F2',
      borderHex: '#7D5A38',
      accentHex: '#7D5A38',
      textHex: '#292118',
      sampleSnippet: '﴿ الذكر ﴾',
    },
  },

  serenity: {
    id: 'serenity',
    nameArabic: 'السكينة',
    subtitleArabic: 'هدوء + طبيعة + ذكر (مريح للعين)',
    icon: '🌿',

    // Exact requested palette:
    // Background: #0B1512 | Surface: #14231E | Arabic Text: #F1F3E8
    // Secondary: #AEB8AD | Accent: #8FAF8B | Counter: #789B76
    sessionBgHex: '#0B1512',
    sessionBgStyle: 'bg-[#0B1512]',
    headerBgStyle: 'bg-[#0B1512]/92 border-[#8FAF8B]/18',
    dockBgStyle: 'bg-[#14231E]/88 border-[#8FAF8B]/18',

    ambientOrb1Class: 'bg-[#8FAF8B]/12',
    ambientOrb2Class: 'bg-[#789B76]/10',
    ambientOrbOpacityNormal: 'opacity-80',
    ambientOrbOpacityFocus: 'opacity-20',

    arabicTextColor: '#F1F3E8', // Sage off-white
    primaryTextColor: 'text-[#F1F3E8]',
    secondaryTextColor: 'text-[#AEB8AD]',

    cardBgNormal: 'bg-[#14231E]/85',
    cardBgFocus: 'bg-[#0E1915]/95',
    cardBorderNormal: 'border-[#8FAF8B]/18 hover:border-[#8FAF8B]/35',
    cardBorderFocus: 'border-[#8FAF8B]/18',
    cardBorderDone: 'border-[#8FAF8B]/30 bg-[#14231E]/95',
    cardBorderWaiting: 'border-[#8FAF8B]/60 bg-[#14231E] ring-1 ring-[#8FAF8B]/30 shadow-[#8FAF8B]/15',

    accentPrimary: 'text-[#8FAF8B]',
    accentSecondary: 'text-[#789B76]',
    accentText: 'text-[#0B1512]',
    accentGradient: 'bg-gradient-to-r from-[#789B76] via-[#8FAF8B] to-[#9ebb9a] text-[#0B1512] shadow-[#8FAF8B]/20',
    accentGradientFocus: 'bg-gradient-to-r from-[#6b8b69] to-[#789B76] text-[#0B1512] shadow-none',
    accentShadow: 'shadow-[#8FAF8B]/20',
    accentRingWaiting: 'ring-[#8FAF8B]/40 shadow-[#8FAF8B]/25',

    progressBarTrack: 'bg-[#14231E]',
    progressBarFill: 'bg-gradient-to-r from-[#789B76] to-[#8FAF8B] shadow-[#8FAF8B]/25',

    badgeClass: 'bg-[#8FAF8B]/12 text-[#8FAF8B] border border-[#8FAF8B]/18',
    badgeFocusClass: 'bg-[#8FAF8B]/10 text-[#8FAF8B]/90 border border-[#8FAF8B]/18',

    tadabburDrawerNormal: 'bg-[#14231E]/95 border border-[#8FAF8B]/18 text-[#F1F3E8]',
    tadabburDrawerFocus: 'bg-[#0E1915]/98 border border-[#8FAF8B]/18 text-[#F1F3E8]',
    tadabburButtonNormal: 'text-[#8FAF8B] bg-[#8FAF8B]/12 border border-[#8FAF8B]/18 hover:bg-[#8FAF8B]/20',
    tadabburButtonFocus: 'text-[#8FAF8B] bg-[#8FAF8B]/12 border border-[#8FAF8B]/18',

    completedText: 'text-[#8FAF8B]',
    completedBadge: 'bg-[#8FAF8B]/18 text-[#8FAF8B] border border-[#8FAF8B]/25',
    completedIconColor: 'text-[#8FAF8B]',

    preview: {
      bgHex: '#0B1512',
      cardBgHex: '#14231E',
      borderHex: '#8FAF8B',
      accentHex: '#8FAF8B',
      textHex: '#F1F3E8',
      sampleSnippet: '﴿ الذكر ﴾',
    },
  },

  dawn: {
    id: 'dawn',
    nameArabic: 'نور الفجر',
    subtitleArabic: 'صباح هادئ + بداية يوم + نور خفيف',
    icon: '🌅',

    // Exact requested palette:
    // Background: #17130E | Surface: #251F17 | Arabic Text: #F5EEDF
    // Secondary: #BDB19D | Accent: #D0A96E | Counter: #B89055
    sessionBgHex: '#17130E',
    sessionBgStyle: 'bg-[#17130E]',
    headerBgStyle: 'bg-[#17130E]/92 border-[#D0A96E]/18',
    dockBgStyle: 'bg-[#251F17]/88 border-[#D0A96E]/18',

    ambientOrb1Class: 'bg-[#D0A96E]/12',
    ambientOrb2Class: 'bg-[#B89055]/10',
    ambientOrbOpacityNormal: 'opacity-75',
    ambientOrbOpacityFocus: 'opacity-20',

    arabicTextColor: '#F5EEDF', // Warm dawn alabaster off-white
    primaryTextColor: 'text-[#F5EEDF]',
    secondaryTextColor: 'text-[#BDB19D]',

    cardBgNormal: 'bg-[#251F17]/85',
    cardBgFocus: 'bg-[#1B1610]/95',
    cardBorderNormal: 'border-[#D0A96E]/18 hover:border-[#D0A96E]/35',
    cardBorderFocus: 'border-[#D0A96E]/18',
    cardBorderDone: 'border-[#D0A96E]/30 bg-[#251F17]/95',
    cardBorderWaiting: 'border-[#D0A96E]/60 bg-[#251F17] ring-1 ring-[#D0A96E]/30 shadow-[#D0A96E]/15',

    accentPrimary: 'text-[#D0A96E]',
    accentSecondary: 'text-[#B89055]',
    accentText: 'text-[#17130E]',
    accentGradient: 'bg-gradient-to-r from-[#B89055] via-[#D0A96E] to-[#deb97f] text-[#17130E] shadow-[#D0A96E]/20',
    accentGradientFocus: 'bg-gradient-to-r from-[#a27e46] to-[#B89055] text-[#17130E] shadow-none',
    accentShadow: 'shadow-[#D0A96E]/20',
    accentRingWaiting: 'ring-[#D0A96E]/40 shadow-[#D0A96E]/25',

    progressBarTrack: 'bg-[#251F17]',
    progressBarFill: 'bg-gradient-to-r from-[#B89055] to-[#D0A96E] shadow-[#D0A96E]/25',

    badgeClass: 'bg-[#D0A96E]/12 text-[#D0A96E] border border-[#D0A96E]/18',
    badgeFocusClass: 'bg-[#D0A96E]/10 text-[#D0A96E]/90 border border-[#D0A96E]/18',

    tadabburDrawerNormal: 'bg-[#251F17]/95 border border-[#D0A96E]/18 text-[#F5EEDF]',
    tadabburDrawerFocus: 'bg-[#1B1610]/98 border border-[#D0A96E]/18 text-[#F5EEDF]',
    tadabburButtonNormal: 'text-[#D0A96E] bg-[#D0A96E]/12 border border-[#D0A96E]/18 hover:bg-[#D0A96E]/20',
    tadabburButtonFocus: 'text-[#D0A96E] bg-[#D0A96E]/12 border border-[#D0A96E]/18',

    completedText: 'text-[#D0A96E]',
    completedBadge: 'bg-[#D0A96E]/18 text-[#D0A96E] border border-[#D0A96E]/25',
    completedIconColor: 'text-[#D0A96E]',

    preview: {
      bgHex: '#17130E',
      cardBgHex: '#251F17',
      borderHex: '#D0A96E',
      accentHex: '#D0A96E',
      textHex: '#F5EEDF',
      sampleSnippet: '﴿ الذكر ﴾',
    },
  },

  evening: {
    id: 'evening',
    nameArabic: 'سكون المساء',
    subtitleArabic: 'غروب → هدوء → نهاية اليوم',
    icon: '🌙',

    // Exact requested palette:
    // Background: #0C101C | Surface: #151A2A | Arabic Text: #EEF0F7
    // Secondary: #AEB3C4 | Accent: #8996C7 | Counter: #727FAF
    sessionBgHex: '#0C101C',
    sessionBgStyle: 'bg-[#0C101C]',
    headerBgStyle: 'bg-[#0C101C]/92 border-[#8996C7]/18',
    dockBgStyle: 'bg-[#151A2A]/88 border-[#8996C7]/18',

    ambientOrb1Class: 'bg-[#8996C7]/12',
    ambientOrb2Class: 'bg-[#727FAF]/10',
    ambientOrbOpacityNormal: 'opacity-75',
    ambientOrbOpacityFocus: 'opacity-20',

    arabicTextColor: '#EEF0F7', // Cool twilight off-white
    primaryTextColor: 'text-[#EEF0F7]',
    secondaryTextColor: 'text-[#AEB3C4]',

    cardBgNormal: 'bg-[#151A2A]/85',
    cardBgFocus: 'bg-[#0E121E]/95',
    cardBorderNormal: 'border-[#8996C7]/18 hover:border-[#8996C7]/35',
    cardBorderFocus: 'border-[#8996C7]/18',
    cardBorderDone: 'border-[#8996C7]/30 bg-[#151A2A]/95',
    cardBorderWaiting: 'border-[#8996C7]/60 bg-[#151A2A] ring-1 ring-[#8996C7]/30 shadow-[#8996C7]/15',

    accentPrimary: 'text-[#8996C7]',
    accentSecondary: 'text-[#727FAF]',
    accentText: 'text-[#0C101C]',
    accentGradient: 'bg-gradient-to-r from-[#727FAF] via-[#8996C7] to-[#a2aedc] text-[#0C101C] shadow-[#8996C7]/20',
    accentGradientFocus: 'bg-gradient-to-r from-[#606d9a] to-[#727FAF] text-[#0C101C] shadow-none',
    accentShadow: 'shadow-[#8996C7]/20',
    accentRingWaiting: 'ring-[#8996C7]/40 shadow-[#8996C7]/25',

    progressBarTrack: 'bg-[#151A2A]',
    progressBarFill: 'bg-gradient-to-r from-[#727FAF] to-[#8996C7] shadow-[#8996C7]/25',

    badgeClass: 'bg-[#8996C7]/12 text-[#8996C7] border border-[#8996C7]/18',
    badgeFocusClass: 'bg-[#8996C7]/10 text-[#8996C7]/90 border border-[#8996C7]/18',

    tadabburDrawerNormal: 'bg-[#151A2A]/95 border border-[#8996C7]/18 text-[#EEF0F7]',
    tadabburDrawerFocus: 'bg-[#0E121E]/98 border border-[#8996C7]/18 text-[#EEF0F7]',
    tadabburButtonNormal: 'text-[#8996C7] bg-[#8996C7]/12 border border-[#8996C7]/18 hover:bg-[#8996C7]/20',
    tadabburButtonFocus: 'text-[#8996C7] bg-[#8996C7]/12 border border-[#8996C7]/18',

    completedText: 'text-[#8996C7]',
    completedBadge: 'bg-[#8996C7]/18 text-[#8996C7] border border-[#8996C7]/25',
    completedIconColor: 'text-[#8996C7]',

    preview: {
      bgHex: '#0C101C',
      cardBgHex: '#151A2A',
      borderHex: '#8996C7',
      accentHex: '#8996C7',
      textHex: '#EEF0F7',
      sampleSnippet: '﴿ الذكر ﴾',
    },
  },

  solitude: {
    id: 'solitude',
    nameArabic: 'الخلوة',
    subtitleArabic: 'غرفة هادئة + إضاءة خافتة + قراءة',
    icon: '🕯️',

    // Exact requested palette:
    // Background: #11110F | Surface: #1B1A17 | Arabic Text: #E9E5D8
    // Secondary: #AAA598 | Accent: #B8A77A | Counter: #98875F
    sessionBgHex: '#11110F',
    sessionBgStyle: 'bg-[#11110F]',
    headerBgStyle: 'bg-[#11110F]/92 border-[#B8A77A]/16',
    dockBgStyle: 'bg-[#1B1A17]/88 border-[#B8A77A]/16',

    ambientOrb1Class: 'bg-[#B8A77A]/6',
    ambientOrb2Class: 'bg-[#98875F]/5',
    ambientOrbOpacityNormal: 'opacity-40',
    ambientOrbOpacityFocus: 'opacity-10', // Near zero ambient

    arabicTextColor: '#E9E5D8', // Warm parchment off-white
    primaryTextColor: 'text-[#E9E5D8]',
    secondaryTextColor: 'text-[#AAA598]',

    cardBgNormal: 'bg-[#1B1A17]/85',
    cardBgFocus: 'bg-[#141310]/95',
    cardBorderNormal: 'border-[#B8A77A]/16 hover:border-[#B8A77A]/30',
    cardBorderFocus: 'border-[#B8A77A]/16',
    cardBorderDone: 'border-[#B8A77A]/25 bg-[#1B1A17]/95',
    cardBorderWaiting: 'border-[#B8A77A]/50 bg-[#1B1A17] ring-1 ring-[#B8A77A]/20 shadow-[#B8A77A]/10',

    accentPrimary: 'text-[#B8A77A]',
    accentSecondary: 'text-[#98875F]',
    accentText: 'text-[#11110F]',
    accentGradient: 'bg-gradient-to-r from-[#98875F] via-[#B8A77A] to-[#cbbe97] text-[#11110F] shadow-[#B8A77A]/15',
    accentGradientFocus: 'bg-gradient-to-r from-[#83734e] to-[#98875F] text-[#11110F] shadow-none',
    accentShadow: 'shadow-[#B8A77A]/15',
    accentRingWaiting: 'ring-[#B8A77A]/35 shadow-[#B8A77A]/20',

    progressBarTrack: 'bg-[#1B1A17]',
    progressBarFill: 'bg-gradient-to-r from-[#98875F] to-[#B8A77A] shadow-[#B8A77A]/20',

    badgeClass: 'bg-[#B8A77A]/10 text-[#B8A77A] border border-[#B8A77A]/16',
    badgeFocusClass: 'bg-[#B8A77A]/10 text-[#B8A77A]/90 border border-[#B8A77A]/16',

    tadabburDrawerNormal: 'bg-[#1B1A17]/95 border border-[#B8A77A]/16 text-[#E9E5D8]',
    tadabburDrawerFocus: 'bg-[#141310]/98 border border-[#B8A77A]/16 text-[#E9E5D8]',
    tadabburButtonNormal: 'text-[#B8A77A] bg-[#B8A77A]/10 border border-[#B8A77A]/16 hover:bg-[#B8A77A]/20',
    tadabburButtonFocus: 'text-[#B8A77A] bg-[#B8A77A]/10 border border-[#B8A77A]/16',

    completedText: 'text-[#B8A77A]',
    completedBadge: 'bg-[#B8A77A]/16 text-[#B8A77A] border border-[#B8A77A]/22',
    completedIconColor: 'text-[#B8A77A]',

    preview: {
      bgHex: '#11110F',
      cardBgHex: '#1B1A17',
      borderHex: '#B8A77A',
      accentHex: '#B8A77A',
      textHex: '#E9E5D8',
      sampleSnippet: '﴿ الذكر ﴾',
    },
  },

  mushaf_olive: {
    id: 'mushaf_olive',
    nameArabic: 'ورق المصحف',
    subtitleArabic: 'ثيم مساحة العبادة — زيتوني دافئ وورق هادئ',
    icon: '◈',

    sessionBgHex: '#0C120E',
    sessionBgStyle: 'bg-[#0C120E]',
    headerBgStyle: 'bg-[#121B15]/95 border-[#7CA04F]/22',
    dockBgStyle: 'bg-[#16221B]/92 border-[#7CA04F]/22',

    ambientOrb1Class: 'bg-[#7CA04F]/12',
    ambientOrb2Class: 'bg-[#D4AD54]/10',
    ambientOrbOpacityNormal: 'opacity-70',
    ambientOrbOpacityFocus: 'opacity-15',

    arabicTextColor: '#F5F2EA',
    primaryTextColor: 'text-[#F5F2EA]',
    secondaryTextColor: 'text-[#CBC5B5]',

    cardBgNormal: 'bg-[#16221B]/90',
    cardBgFocus: 'bg-[#101812]/96',
    cardBorderNormal: 'border-[#7CA04F]/22 hover:border-[#7CA04F]/40',
    cardBorderFocus: 'border-[#7CA04F]/22',
    cardBorderDone: 'border-[#7CA04F]/35 bg-[#16221B]/95',
    cardBorderWaiting: 'border-[#D4AD54]/60 bg-[#16221B] ring-1 ring-[#D4AD54]/30 shadow-[#7CA04F]/15',

    accentPrimary: 'text-[#B8D68D]',
    accentSecondary: 'text-[#D4AD54]',
    accentText: 'text-[#0C120E]',
    accentGradient: 'bg-gradient-to-r from-[#567330] via-[#7CA04F] to-[#98B86D] text-[#0C120E] shadow-[#7CA04F]/20',
    accentGradientFocus: 'bg-gradient-to-r from-[#567330] to-[#7CA04F] text-[#0C120E] shadow-none',
    accentShadow: 'shadow-[#7CA04F]/20',
    accentRingWaiting: 'ring-[#D4AD54]/40 shadow-[#7CA04F]/25',

    progressBarTrack: 'bg-[#16221B]',
    progressBarFill: 'bg-gradient-to-r from-[#567330] to-[#7CA04F] shadow-[#7CA04F]/25',

    badgeClass: 'bg-[#7CA04F]/15 text-[#B8D68D] border border-[#7CA04F]/25',
    badgeFocusClass: 'bg-[#7CA04F]/12 text-[#B8D68D]/90 border border-[#7CA04F]/22',

    tadabburDrawerNormal: 'bg-[#16221B]/96 border border-[#7CA04F]/22 text-[#F5F2EA]',
    tadabburDrawerFocus: 'bg-[#101812]/98 border border-[#7CA04F]/22 text-[#F5F2EA]',
    tadabburButtonNormal: 'text-[#D4AD54] bg-[#D4AD54]/12 border border-[#D4AD54]/22 hover:bg-[#D4AD54]/20',
    tadabburButtonFocus: 'text-[#D4AD54] bg-[#D4AD54]/12 border border-[#D4AD54]/22',

    completedText: 'text-[#B8D68D]',
    completedBadge: 'bg-[#7CA04F]/18 text-[#B8D68D] border border-[#7CA04F]/30',
    completedIconColor: 'text-[#B8D68D]',

    preview: {
      bgHex: '#0C120E',
      cardBgHex: '#16221B',
      borderHex: '#7CA04F',
      accentHex: '#D4AD54',
      textHex: '#F5F2EA',
      sampleSnippet: '﴿ الذكر ﴾',
    },
  },

  sanctuary_teal: {
    id: 'sanctuary_teal',
    nameArabic: 'السكينة الزمردية',
    subtitleArabic: 'ثيم السبحة — زمردي عميق وذهبي دافئ',
    icon: '◇',

    sessionBgHex: '#071316',
    sessionBgStyle: 'bg-[#071316]',
    headerBgStyle: 'bg-[#0B1C20]/95 border-[#17A88E]/22',
    dockBgStyle: 'bg-[#0F252A]/92 border-[#17A88E]/22',

    ambientOrb1Class: 'bg-[#17A88E]/12',
    ambientOrb2Class: 'bg-[#F5B727]/10',
    ambientOrbOpacityNormal: 'opacity-70',
    ambientOrbOpacityFocus: 'opacity-15',

    arabicTextColor: '#F4F8F8',
    primaryTextColor: 'text-[#F4F8F8]',
    secondaryTextColor: 'text-[#C5D6D6]',

    cardBgNormal: 'bg-[#0F252A]/90',
    cardBgFocus: 'bg-[#09191D]/96',
    cardBorderNormal: 'border-[#17A88E]/22 hover:border-[#17A88E]/40',
    cardBorderFocus: 'border-[#17A88E]/22',
    cardBorderDone: 'border-[#17A88E]/35 bg-[#0F252A]/95',
    cardBorderWaiting: 'border-[#F5B727]/60 bg-[#0F252A] ring-1 ring-[#F5B727]/30 shadow-[#17A88E]/15',

    accentPrimary: 'text-[#6CE5CD]',
    accentSecondary: 'text-[#F5B727]',
    accentText: 'text-[#071316]',
    accentGradient: 'bg-gradient-to-r from-[#136F63] via-[#17A88E] to-[#4ED2B9] text-[#071316] shadow-[#17A88E]/20',
    accentGradientFocus: 'bg-gradient-to-r from-[#136F63] to-[#17A88E] text-[#071316] shadow-none',
    accentShadow: 'shadow-[#17A88E]/20',
    accentRingWaiting: 'ring-[#F5B727]/40 shadow-[#17A88E]/25',

    progressBarTrack: 'bg-[#0F252A]',
    progressBarFill: 'bg-gradient-to-r from-[#136F63] to-[#17A88E] shadow-[#17A88E]/25',

    badgeClass: 'bg-[#17A88E]/15 text-[#6CE5CD] border border-[#17A88E]/25',
    badgeFocusClass: 'bg-[#17A88E]/12 text-[#6CE5CD]/90 border border-[#17A88E]/22',

    tadabburDrawerNormal: 'bg-[#0F252A]/96 border border-[#17A88E]/22 text-[#F4F8F8]',
    tadabburDrawerFocus: 'bg-[#09191D]/98 border border-[#17A88E]/22 text-[#F4F8F8]',
    tadabburButtonNormal: 'text-[#F5B727] bg-[#F5B727]/12 border border-[#F5B727]/22 hover:bg-[#F5B727]/20',
    tadabburButtonFocus: 'text-[#F5B727] bg-[#F5B727]/12 border border-[#F5B727]/22',

    completedText: 'text-[#6CE5CD]',
    completedBadge: 'bg-[#17A88E]/18 text-[#6CE5CD] border border-[#17A88E]/30',
    completedIconColor: 'text-[#6CE5CD]',

    preview: {
      bgHex: '#071316',
      cardBgHex: '#0F252A',
      borderHex: '#17A88E',
      accentHex: '#F5B727',
      textHex: '#F4F8F8',
      sampleSnippet: '﴿ الذكر ﴾',
    },
  },
};

/**
 * Returns the default theme id according to Azkar category context if the user has
 * never set an explicit theme preference.
 * - Morning Azkar: Dawn (🌅 نور الفجر)
 * - Evening Azkar: Evening (🌙 سكون المساء)
 * - Otherwise: Serenity (🌿 السكينة)
 */
export function getDefaultThemeForCategory(categoryKey?: string): DhikrThemeId {
  if (categoryKey === 'morning') return 'mushaf_light';
  if (categoryKey === 'evening') return 'sanctuary_teal';
  return 'mushaf_olive';
}
