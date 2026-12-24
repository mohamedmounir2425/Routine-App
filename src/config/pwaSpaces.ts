export type PwaSpaceId = 'worship' | 'health' | 'work' | 'home' | 'plans' | 'today';

export interface PwaSpaceConfig {
  id: PwaSpaceId;
  route: string;
  scope: string;
  startUrl: string;
  manifestPath: string;
  themeColor: string;
  backgroundColor: string;
  nameAr: string;
  shortNameAr: string;
  nameEn: string;
  shortNameEn: string;
  descAr: string;
  descEn: string;
  optional: boolean;
}

export const PWA_SPACE_STORAGE_KEY = 'routine_pwa_space';

export const PWA_SPACES: PwaSpaceConfig[] = [
  {
    id: 'worship',
    route: '/worship',
    scope: '/worship',
    startUrl: '/worship?pwa_space=worship',
    manifestPath: '/manifests/worship.webmanifest',
    themeColor: '#0f766e',
    backgroundColor: '#061c1d',
    nameAr: 'العبادات | أفق',
    shortNameAr: 'العبادات',
    nameEn: 'Worship | Ofoq',
    shortNameEn: 'Worship',
    descAr: 'الأذكار، الصلوات، الورد القرآني والسبحة',
    descEn: 'Azkar, prayers, Quran wird & tasbeeh',
    optional: false,
  },
  {
    id: 'health',
    route: '/health',
    scope: '/health',
    startUrl: '/health?pwa_space=health',
    manifestPath: '/manifests/health.webmanifest',
    themeColor: '#0e7490',
    backgroundColor: '#071a24',
    nameAr: 'الصحة | أفق',
    shortNameAr: 'الصحة',
    nameEn: 'Health | Ofoq',
    shortNameEn: 'Health',
    descAr: 'تمارين الظهر، المرونة، التغذية والاستشفاء',
    descEn: 'Back therapy workouts, mobility & nutrition',
    optional: false,
  },
  {
    id: 'work',
    route: '/work',
    scope: '/work',
    startUrl: '/work?pwa_space=work',
    manifestPath: '/manifests/work.webmanifest',
    themeColor: '#2563eb',
    backgroundColor: '#081326',
    nameAr: 'العمل | أفق',
    shortNameAr: 'العمل',
    nameEn: 'Work | Ofoq',
    shortNameEn: 'Work',
    descAr: 'جلسات التركيز، المهام والمشاريع',
    descEn: 'Focus sessions, tasks & projects',
    optional: false,
  },
  {
    id: 'home',
    route: '/home',
    scope: '/home',
    startUrl: '/home?pwa_space=home',
    manifestPath: '/manifests/home.webmanifest',
    themeColor: '#b45309',
    backgroundColor: '#1c1207',
    nameAr: 'المنزل | أفق',
    shortNameAr: 'المنزل',
    nameEn: 'Home | Ofoq',
    shortNameEn: 'Home',
    descAr: 'المطبخ والوصفات، المشتريات وإدارة المنزل',
    descEn: 'Kitchen, recipes, shopping & home tasks',
    optional: false,
  },
  {
    id: 'plans',
    route: '/plans',
    scope: '/plans',
    startUrl: '/plans?pwa_space=plans',
    manifestPath: '/manifests/plans.webmanifest',
    themeColor: '#7c3aed',
    backgroundColor: '#130b24',
    nameAr: 'الخطط | أفق',
    shortNameAr: 'الخطط',
    nameEn: 'Plans | Ofoq',
    shortNameEn: 'Plans',
    descAr: 'الأهداف الاستراتيجية، الخطط والمراحل',
    descEn: 'Strategic plans, goals & milestones',
    optional: false,
  },
  {
    id: 'today',
    route: '/today',
    scope: '/',
    startUrl: '/today?pwa_space=today',
    manifestPath: '/manifests/today.webmanifest',
    themeColor: '#090d16',
    backgroundColor: '#010101',
    nameAr: 'أفق | اليوم (التطبيق الشامل)',
    shortNameAr: 'أفق',
    nameEn: 'Ofoq | Today (Full Hub)',
    shortNameEn: 'Ofoq',
    descAr: 'تطبيق اختياري يجمع كل المساحات في مكان واحد',
    descEn: 'Optional full hub combining all spaces',
    optional: true,
  },
];

const PWA_SPACE_SET = new Set<PwaSpaceId>(PWA_SPACES.map((space) => space.id));

export function isPwaSpaceId(value?: string | null): value is PwaSpaceId {
  return !!value && PWA_SPACE_SET.has(value as PwaSpaceId);
}

export function getPwaSpaceConfig(id?: string | null): PwaSpaceConfig | undefined {
  if (!id) return undefined;
  const normalized = id === 'goals' ? 'plans' : id;
  return PWA_SPACES.find((space) => space.id === normalized);
}

export function getPwaSpaceFromPathname(pathname: string): PwaSpaceId | undefined {
  const firstSegment = pathname.split('/')[1]?.toLowerCase() ?? '';
  if (!firstSegment || firstSegment === 'today') return 'today';
  if (firstSegment === 'goals') return 'plans';
  if (isPwaSpaceId(firstSegment)) return firstSegment;
  return undefined;
}

export function getSpaceLogoUrl(id?: string | null): string {
  const normalized = id === 'goals' ? 'plans' : id;
  if (isPwaSpaceId(normalized)) {
    return `/icons/spaces/${normalized}-ui.png`;
  }
  return '/icons/spaces/today-ui.png';
}

export function getSpaceFaviconUrl(id?: string | null): string {
  const normalized = id === 'goals' ? 'plans' : id;
  if (isPwaSpaceId(normalized)) {
    return `/icons/spaces/${normalized}-favicon.png`;
  }
  return '/icons/spaces/today-favicon.png';
}

export function getSpacePwaIconUrl(id?: string | null, size: 192 | 512 = 192): string {
  const normalized = id === 'goals' ? 'plans' : id;
  if (isPwaSpaceId(normalized)) {
    return `/icons/spaces/${normalized}-${size}.png`;
  }
  return `/icons/spaces/today-${size}.png`;
}

export function getLoadedDocumentManifestSpace(): PwaSpaceId | undefined {
  if (typeof document === 'undefined') return undefined;
  const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href');
  if (!href) return undefined;
  const match = href.match(/\/manifests\/([a-z]+)\.webmanifest/i);
  const candidate = match?.[1]?.toLowerCase();
  return isPwaSpaceId(candidate) ? candidate : undefined;
}

export function isStandaloneDisplayMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    nav.standalone === true
  );
}

export function isIosBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIosDevice = /iPad|iPhone|iPod/.test(ua);
  const isIpadOsDesktop = window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1;
  return isIosDevice || isIpadOsDesktop;
}

export function readAndPersistActivePwaSpace(): PwaSpaceId | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('pwa_space')?.toLowerCase();
    if (isPwaSpaceId(fromQuery)) {
      window.sessionStorage.setItem(PWA_SPACE_STORAGE_KEY, fromQuery);
      return isStandaloneDisplayMode() ? fromQuery : undefined;
    }
    if (!isStandaloneDisplayMode()) return undefined;
    const stored = window.sessionStorage.getItem(PWA_SPACE_STORAGE_KEY)?.toLowerCase();
    if (isPwaSpaceId(stored)) return stored;
    return getLoadedDocumentManifestSpace();
  } catch {
    return isStandaloneDisplayMode() ? getLoadedDocumentManifestSpace() : undefined;
  }
}
