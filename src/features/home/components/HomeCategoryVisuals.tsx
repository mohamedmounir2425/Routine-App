import {
  Apple,
  ArrowDownAZ,
  Beef,
  Carrot,
  CircleDot,
  Coffee,
  Cookie,
  Croissant,
  CupSoda,
  Droplets,
  Drumstick,
  Egg,
  Fish,
  History,
  Hourglass,
  Leaf,
  MapPin,
  Milk,
  Package,
  Pill,
  Refrigerator,
  ShoppingBasket,
  Snowflake,
  SprayCan,
  Tag,
  TrendingDown,
  Wheat,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '../../../lib/utils';

export interface CategoryVisual {
  key: string;
  label: string;
  icon: LucideIcon;
  badgeClass: string;
  iconClass: string;
  chipActiveClass: string;
}

export interface SortVisual {
  icon: LucideIcon;
  colorClass: string;
}

export const SHOPPING_CATEGORY_LABELS: Record<string, string> = {
  general: 'عام',
  dairy: 'ألبان وجبن',
  produce: 'خضار وفاكهة',
  pantry: 'خزين وبقوليات',
  meat: 'لحوم ودواجن',
  bakery: 'مخبوزات',
  cleaning: 'منظفات وأدوات منزلية',
  pharmacy: 'صيدلية وعناية',
};

function normalizeAr(input?: string | null): string {
  if (!input) return '';
  return input
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

const PRESETS: Record<string, CategoryVisual> = {
  dairy: {
    key: 'dairy',
    label: 'ألبان وجبن',
    icon: Milk,
    badgeClass: 'border-sky-500/25 bg-sky-500/12 text-sky-600 dark:text-sky-400',
    iconClass: 'text-sky-600 dark:text-sky-400',
    chipActiveClass: 'border-sky-500/50 bg-sky-500/14 text-sky-700 dark:text-sky-300',
  },
  eggs: {
    key: 'eggs',
    label: 'بيض',
    icon: Egg,
    badgeClass: 'border-amber-500/25 bg-amber-500/12 text-amber-600 dark:text-amber-400',
    iconClass: 'text-amber-600 dark:text-amber-400',
    chipActiveClass: 'border-amber-500/50 bg-amber-500/14 text-amber-700 dark:text-amber-300',
  },
  seafood: {
    key: 'seafood',
    label: 'أسماك وبحريات',
    icon: Fish,
    badgeClass: 'border-cyan-500/25 bg-cyan-500/12 text-cyan-600 dark:text-cyan-400',
    iconClass: 'text-cyan-600 dark:text-cyan-400',
    chipActiveClass: 'border-cyan-500/50 bg-cyan-500/14 text-cyan-700 dark:text-cyan-300',
  },
  poultry: {
    key: 'poultry',
    label: 'دواجن',
    icon: Drumstick,
    badgeClass: 'border-rose-500/25 bg-rose-500/12 text-rose-600 dark:text-rose-400',
    iconClass: 'text-rose-600 dark:text-rose-400',
    chipActiveClass: 'border-rose-500/50 bg-rose-500/14 text-rose-700 dark:text-rose-300',
  },
  meat: {
    key: 'meat',
    label: 'لحوم ودواجن',
    icon: Beef,
    badgeClass: 'border-rose-500/25 bg-rose-500/12 text-rose-600 dark:text-rose-400',
    iconClass: 'text-rose-600 dark:text-rose-400',
    chipActiveClass: 'border-rose-500/50 bg-rose-500/14 text-rose-700 dark:text-rose-300',
  },
  fruit: {
    key: 'fruit',
    label: 'فواكه',
    icon: Apple,
    badgeClass: 'border-lime-500/25 bg-lime-500/12 text-lime-700 dark:text-lime-400',
    iconClass: 'text-lime-700 dark:text-lime-400',
    chipActiveClass: 'border-lime-500/50 bg-lime-500/14 text-lime-700 dark:text-lime-300',
  },
  produce: {
    key: 'produce',
    label: 'خضار وفاكهة',
    icon: Carrot,
    badgeClass: 'border-emerald-500/25 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    chipActiveClass: 'border-emerald-500/50 bg-emerald-500/14 text-emerald-700 dark:text-emerald-300',
  },
  frozen: {
    key: 'frozen',
    label: 'مجمدات',
    icon: Snowflake,
    badgeClass: 'border-blue-500/25 bg-blue-500/12 text-blue-600 dark:text-blue-400',
    iconClass: 'text-blue-600 dark:text-blue-400',
    chipActiveClass: 'border-blue-500/50 bg-blue-500/14 text-blue-700 dark:text-blue-300',
  },
  bakery: {
    key: 'bakery',
    label: 'مخبوزات',
    icon: Croissant,
    badgeClass: 'border-orange-500/25 bg-orange-500/12 text-orange-600 dark:text-orange-400',
    iconClass: 'text-orange-600 dark:text-orange-400',
    chipActiveClass: 'border-orange-500/50 bg-orange-500/14 text-orange-700 dark:text-orange-300',
  },
  cold_drink: {
    key: 'cold_drink',
    label: 'مشروبات ومياه',
    icon: CupSoda,
    badgeClass: 'border-cyan-500/25 bg-cyan-500/12 text-cyan-600 dark:text-cyan-400',
    iconClass: 'text-cyan-600 dark:text-cyan-400',
    chipActiveClass: 'border-cyan-500/50 bg-cyan-500/14 text-cyan-700 dark:text-cyan-300',
  },
  spices: {
    key: 'spices',
    label: 'توابل ومشروبات',
    icon: Coffee,
    badgeClass: 'border-amber-600/25 bg-amber-600/12 text-amber-700 dark:text-amber-400',
    iconClass: 'text-amber-700 dark:text-amber-400',
    chipActiveClass: 'border-amber-600/50 bg-amber-600/14 text-amber-700 dark:text-amber-300',
  },
  oils: {
    key: 'oils',
    label: 'زيوت وصوصات',
    icon: Droplets,
    badgeClass: 'border-yellow-500/30 bg-yellow-500/12 text-yellow-700 dark:text-yellow-400',
    iconClass: 'text-yellow-700 dark:text-yellow-400',
    chipActiveClass: 'border-yellow-500/50 bg-yellow-500/14 text-yellow-700 dark:text-yellow-300',
  },
  sweets: {
    key: 'sweets',
    label: 'حلويات وسناكس',
    icon: Cookie,
    badgeClass: 'border-pink-500/25 bg-pink-500/12 text-pink-600 dark:text-pink-400',
    iconClass: 'text-pink-600 dark:text-pink-400',
    chipActiveClass: 'border-pink-500/50 bg-pink-500/14 text-pink-700 dark:text-pink-300',
  },
  cleaning: {
    key: 'cleaning',
    label: 'منظفات وأدوات منزلية',
    icon: SprayCan,
    badgeClass: 'border-violet-500/25 bg-violet-500/12 text-violet-600 dark:text-violet-400',
    iconClass: 'text-violet-600 dark:text-violet-400',
    chipActiveClass: 'border-violet-500/50 bg-violet-500/14 text-violet-700 dark:text-violet-300',
  },
  pharmacy: {
    key: 'pharmacy',
    label: 'صيدلية وعناية',
    icon: Pill,
    badgeClass: 'border-teal-500/25 bg-teal-500/12 text-teal-600 dark:text-teal-400',
    iconClass: 'text-teal-600 dark:text-teal-400',
    chipActiveClass: 'border-teal-500/50 bg-teal-500/14 text-teal-700 dark:text-teal-300',
  },
  pantry: {
    key: 'pantry',
    label: 'خزين وبقوليات',
    icon: Wheat,
    badgeClass: 'border-amber-500/25 bg-amber-500/12 text-amber-700 dark:text-amber-400',
    iconClass: 'text-amber-700 dark:text-amber-400',
    chipActiveClass: 'border-amber-500/50 bg-amber-500/14 text-amber-700 dark:text-amber-300',
  },
  fridge: {
    key: 'fridge',
    label: 'الثلاجة',
    icon: Refrigerator,
    badgeClass: 'border-sky-500/25 bg-sky-500/10 text-sky-600 dark:text-sky-400',
    iconClass: 'text-sky-600 dark:text-sky-400',
    chipActiveClass: 'border-sky-500/50 bg-sky-500/12 text-sky-700 dark:text-sky-300',
  },
  supermarket: {
    key: 'supermarket',
    label: 'سوبرماركت',
    icon: ShoppingBasket,
    badgeClass: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    chipActiveClass: 'border-emerald-500/50 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  },
  custom: {
    key: 'custom',
    label: 'تصنيف',
    icon: Tag,
    badgeClass: 'border-secondary-accent/30 bg-secondary-accent/12 text-secondary-accent',
    iconClass: 'text-secondary-accent',
    chipActiveClass: 'border-secondary-accent/50 bg-secondary-accent/14 text-secondary-accent',
  },
  default: {
    key: 'default',
    label: 'عام',
    icon: Package,
    badgeClass: 'border-border bg-muted/70 text-muted-foreground',
    iconClass: 'text-muted-foreground',
    chipActiveClass: 'border-primary/50 bg-primary/14 text-primary',
  },
};

function matchCategoryPreset(norm: string): CategoryVisual | null {
  if (!norm || norm === 'general' || norm === 'عام') return null;

  if (norm === 'dairy' || /(البان|لبن|حليب|جبن|جبنه|زبادي|رايب|قشط|قشد|زبد|سمنه بلدي|كريمه)/.test(norm)) {
    return PRESETS.dairy;
  }
  if (/(بيض|بيضة|بيضه)/.test(norm)) {
    return PRESETS.eggs;
  }
  if (/(سمك|اسماك|بحري|جمبري|كابوريا|تونه|تونة|سلمون|فيليه|رنج|فسيخ|سردين|كاليماري)/.test(norm)) {
    return PRESETS.seafood;
  }
  if (/(دواجن|فراخ|دجاج|بانيه|وراك|صدور|بط|حمام|رومي|كبد وقوانص)/.test(norm) && !/(لحم|لحوم)/.test(norm)) {
    return PRESETS.poultry;
  }
  if (norm === 'meat' || /(لحوم|لحم|كفت|مفروم|برجر|سجق|لانشون|بسطرم|بوفتيك|كبده|ستيك|ضاني)/.test(norm)) {
    return PRESETS.meat;
  }
  if (/(فاكه|فواكه|تفاح|موز|برتقال|يوسفي|عنب|فراول|مانجو|بطيخ|شمام|خوخ|كمثر|رمان|ليمون|تين|بلح|تمر|كيوي|جواف)/.test(norm) && !/(خضار|خضروات)/.test(norm)) {
    return PRESETS.fruit;
  }
  if (norm === 'produce' || /(خضار|خضروات|طماطم|قوطه|بطاطس|بصل|توم|ثوم|خيار|فلفل|جزر|كوس|باذنجان|بذنجان|ملوخ|سبانخ|بقدونس|كزبر|شبت|جرجير|خس|كرنب|قرنبيط|بامي|بسله|فاصوليا خضرا|فطر|مشروم|زيتون)/.test(norm)) {
    return PRESETS.produce;
  }
  if (/(مجمد|مجمدات|فريزر|مثلج|ايس كريم)/.test(norm)) {
    return PRESETS.frozen;
  }
  if (norm === 'bakery' || /(مخبوز|خبز|عيش|فينو|توست|باتيه|كرواسون|معجن|كعك|بقسماط|رقاق|جلاش|سمبوس)/.test(norm)) {
    return PRESETS.bakery;
  }
  if (/(عصير|عصائر|مياه|ماء|معدني|صودا|مشروب غاز|بيبسي|كولا|لبن رايب)/.test(norm)) {
    return PRESETS.cold_drink;
  }
  if (/(توابل|بهار|كمون|فلفل اسود|كركم|قرف|جنزبيل|حبهان|قرنفل|ورق لورا|ملح|بابريكا|زعتر|سماق|مشروب|قهو|نسكاف|شاي|كاكاو|ينسون|نعناع|كركديه)/.test(norm)) {
    return PRESETS.spices;
  }
  if (/(زيت|زيوت|سمن|خل|صلص|صوص|كاتشب|مايونيز|مسترد|طحين|عسل|مربي)/.test(norm)) {
    return PRESETS.oils;
  }
  if (/(حلوي|حلويات|شوكول|شيكول|سناك|بسكويت|كيك|شيبس|مقرمش|لب|مكسر|لوز|بندق|فول سودان|سكر بودر)/.test(norm)) {
    return PRESETS.sweets;
  }
  if (norm === 'cleaning' || /(منظف|منظفات|غسيل|مسحوق|صابون|كلور|ديتول|بريل|فيري|اريال|برسيل|داوني|مناديل|ورقي|فوط|سلك|اسفنج|كيس زبال|اكياس|فويل|ورق زبد|استرتش|ادوات منزلي)/.test(norm)) {
    return PRESETS.cleaning;
  }
  if (norm === 'pharmacy' || /(صيدل|دواء|ادوي|فيتامين|بنادول|مسكن|شامبو|بلسم|معجون|فرشاه|كريم|عناي|كحول|شاش|لصق|قطن|بامبرز|حفاض|مزيل|واقي|مرطب|سيروم|غسول)/.test(norm)) {
    return PRESETS.pharmacy;
  }
  if (norm === 'pantry' || /(بقال|مؤن|بقول|تموين|حبوب|معلب|رز|ارز|مكرون|شعري|عدس|فول|حمص|لوبيا|فاصوليا|دقيق|سكر|خمير|بيكنج|فانيليا|نشا|شوفان|برغل|فريك|ذره|قشط)/.test(norm)) {
    return PRESETS.pantry;
  }

  return null;
}

function matchContextPreset(contextHint?: string | null): CategoryVisual | null {
  const norm = normalizeAr(contextHint);
  if (!norm) return null;
  if (norm.includes('فريزر') || norm.includes('مجمد')) return PRESETS.frozen;
  if (norm.includes('ثلاج')) return PRESETS.fridge;
  if (norm.includes('تموين')) return PRESETS.pantry;
  if (norm === 'greengrocer') return PRESETS.produce;
  if (norm === 'pharmacy') return PRESETS.pharmacy;
  if (norm === 'supermarket') return PRESETS.supermarket;
  return null;
}

export function getCategoryVisual(
  category?: string | null,
  itemName?: string | null,
  contextHint?: string | null
): CategoryVisual {
  const trimmedCategory = category?.trim() ?? '';
  const normCategory = normalizeAr(trimmedCategory);

  // 1. Explicit category (when not empty / general)
  if (normCategory && normCategory !== 'general' && normCategory !== 'عام') {
    const matched = matchCategoryPreset(normCategory);
    if (matched) return matched;
    return {
      ...PRESETS.custom,
      label: trimmedCategory,
    };
  }

  // 2. Infer from item name
  const normName = normalizeAr(itemName);
  if (normName) {
    const matched = matchCategoryPreset(normName);
    if (matched) return matched;
  }

  // 3. Fallback to location / store context
  const contextMatch = matchContextPreset(contextHint);
  if (contextMatch) return contextMatch;

  // 4. Default neutral package
  return PRESETS.default;
}

export function inferShoppingCategoryId(title: string, storeContext?: string): string {
  const norm = normalizeAr(title);
  const preset = matchCategoryPreset(norm);

  if (preset) {
    switch (preset.key) {
      case 'dairy':
      case 'eggs':
        return 'dairy';
      case 'produce':
      case 'fruit':
        return 'produce';
      case 'meat':
      case 'poultry':
      case 'seafood':
        return 'meat';
      case 'bakery':
        return 'bakery';
      case 'cleaning':
        return 'cleaning';
      case 'pharmacy':
        return 'pharmacy';
      case 'pantry':
      case 'spices':
      case 'oils':
      case 'cold_drink':
      case 'sweets':
      case 'frozen':
        return 'pantry';
      default:
        break;
    }
  }

  if (storeContext === 'greengrocer') return 'produce';
  if (storeContext === 'pharmacy') return 'pharmacy';
  return 'general';
}

export function getCategoryDisplayLabel(category?: string | null): string {
  const trimmed = category?.trim() ?? '';
  if (!trimmed || trimmed === 'general' || trimmed === 'عام') return '';
  return SHOPPING_CATEGORY_LABELS[trimmed] ?? trimmed;
}

export const INVENTORY_SORT_ICONS: Record<
  'attention' | 'expiry' | 'name' | 'quantity' | 'recent' | 'location',
  SortVisual
> = {
  attention: { icon: Zap, colorClass: 'text-amber-500' },
  expiry: { icon: Hourglass, colorClass: 'text-rose-500' },
  quantity: { icon: TrendingDown, colorClass: 'text-orange-500' },
  recent: { icon: History, colorClass: 'text-sky-500' },
  name: { icon: ArrowDownAZ, colorClass: 'text-violet-500' },
  location: { icon: MapPin, colorClass: 'text-emerald-500' },
};

export const SHOPPING_SORT_ICONS: Record<'priority' | 'recent' | 'name', SortVisual> = {
  priority: { icon: Zap, colorClass: 'text-amber-500' },
  recent: { icon: History, colorClass: 'text-sky-500' },
  name: { icon: ArrowDownAZ, colorClass: 'text-violet-500' },
};

export const SHOPPING_PRIORITY_ICONS: Record<'high' | 'medium' | 'low', SortVisual> = {
  high: { icon: Zap, colorClass: 'text-destructive' },
  medium: { icon: CircleDot, colorClass: 'text-amber-500' },
  low: { icon: Leaf, colorClass: 'text-emerald-500' },
};

export function CategoryIconTile({
  visual,
  size = 'sm',
  className,
  title,
}: {
  visual: CategoryVisual;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
  title?: string;
}) {
  const Icon = visual.icon;
  const sizeClass =
    size === 'xs'
      ? 'size-7 rounded-lg [&_svg]:size-3.5'
      : size === 'md'
        ? 'size-10 rounded-xl [&_svg]:size-5'
        : 'size-8.5 rounded-xl [&_svg]:size-4';

  return (
    <span
      title={title ?? visual.label}
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center border transition-colors',
        sizeClass,
        visual.badgeClass,
        className
      )}
    >
      <Icon strokeWidth={2.1} />
    </span>
  );
}
