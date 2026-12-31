import { workspaceStorage } from '../../../db/workspaceScope';
import type { WorkstreamEngagementType } from '../../../types';

export type FavoritePinPlacement = 'sidebar' | 'top';
export type SharedSpaceContext = 'work' | 'personal';
export type SharedSpaceContextMap = Record<string, SharedSpaceContext>;

export interface WorkLocalTemplate {
  id: string;
  kind: 'space' | 'list';
  name: string;
  description: string;
  icon: string;
  color: string;
  engagementType?: WorkstreamEngagementType;
  starterSteps?: string[];
}

export const WORK_LOCAL_TEMPLATES: WorkLocalTemplate[] = [
  {
    id: 'tpl_space_company',
    kind: 'space',
    name: 'الشركة الأساسية',
    description: 'مساحة عمل رئيسية لمشاريع الدوام الكامل',
    icon: 'building',
    color: '#3b82f6',
    engagementType: 'full_time',
  },
  {
    id: 'tpl_space_part_time',
    kind: 'space',
    name: 'شغل بارت تايم',
    description: 'تتبع الساعات والمهام الإضافية',
    icon: 'clock',
    color: '#7b68ee',
    engagementType: 'part_time',
  },
  {
    id: 'tpl_space_freelance',
    kind: 'space',
    name: 'فريلانس / عملاء',
    description: 'تنظيم مشاريع العملاء والتسليمات',
    icon: 'code',
    color: '#f59e0b',
    engagementType: 'freelance',
  },
  {
    id: 'tpl_space_personal',
    kind: 'space',
    name: 'مشاريع خاصة',
    description: 'أفكار وتطبيقات جانبية خاصة',
    icon: 'rocket',
    color: '#10b981',
    engagementType: 'personal',
  },
  {
    id: 'tpl_list_sprint',
    kind: 'list',
    name: 'Sprint / Delivery',
    description: 'قائمة تنفيذ أسبوعية بخطوات أساسية',
    icon: 'zap',
    color: '#7b68ee',
    starterSteps: ['تحديد النطاق والأولويات', 'التنفيذ والمراجعة', 'الاختبار والتسليم'],
  },
  {
    id: 'tpl_list_client',
    kind: 'list',
    name: 'Client Project',
    description: 'قائمة متابعة عميل من التجهيز حتى الإطلاق',
    icon: 'handshake',
    color: '#3b82f6',
    starterSteps: ['جمع المتطلبات', 'إعداد النسخة الأولى', 'اعتماد العميل والإطلاق'],
  },
];

export const WORK_LIST_PRESETS: Array<{
  id: string;
  label: string;
  icon: string;
  color: string;
  description: string;
}> = [
  {
    id: 'delivery',
    label: 'Delivery / Sprint',
    icon: 'zap',
    color: '#7b68ee',
    description: 'تنفيذ ومتابعة المهام المرحلية السريعة',
  },
  {
    id: 'client',
    label: 'Client Project',
    icon: 'handshake',
    color: '#3b82f6',
    description: 'تسليمات وطلبات عميل مستقل',
  },
  {
    id: 'personal',
    label: 'Personal / Side',
    icon: 'rocket',
    color: '#10b981',
    description: 'مشروع جانبي أو تجربة شخصية',
  },
];

export const WORK_SIDEBAR_PREF_KEYS = {
  collapsed: 'work_clickup_collapsed_ws_v1',
  hiddenWorkstreams: 'work_clickup_hidden_ws_v1',
  showAllSpaces: 'work_clickup_show_all_spaces_v1',
  showArchived: 'work_clickup_show_archived_v1',
  favoritePin: 'work_clickup_fav_pin_v1',
  sidebarOpen: 'work_clickup_sidebar_open',
  scope: 'work_clickup_scope_v1',
  viewMode: 'work_clickup_view_mode',
  dir: 'work_clickup_dir_v1',
  projectOrder: 'work_clickup_project_order_v1',
  sharedSpaceContext: 'work_clickup_shared_space_context_v1',
} as const;

function readWithLegacyFallback(key: string): string | null {
  try {
    const scoped = workspaceStorage.getItem(key);
    if (scoped !== null) return scoped;
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
  } catch {
    // ignore storage access errors
  }
  return null;
}

function writeScoped(key: string, value: string): void {
  try {
    workspaceStorage.setItem(key, value);
  } catch {
    // ignore storage quota errors
  }
}

function readIdSet(key: string): Set<string> {
  const raw = readWithLegacyFallback(key);
  if (!raw) return new Set();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((item): item is string => typeof item === 'string' && item.length > 0));
    }
  } catch {
    // ignore malformed JSON
  }
  return new Set();
}

function writeIdSet(key: string, ids: Set<string>): void {
  writeScoped(key, JSON.stringify([...ids]));
}

export function loadCollapsedIds(): Set<string> {
  return readIdSet(WORK_SIDEBAR_PREF_KEYS.collapsed);
}

export function saveCollapsedIds(ids: Set<string>): void {
  writeIdSet(WORK_SIDEBAR_PREF_KEYS.collapsed, ids);
}

export function loadHiddenWorkstreamIds(): Set<string> {
  return readIdSet(WORK_SIDEBAR_PREF_KEYS.hiddenWorkstreams);
}

export function saveHiddenWorkstreamIds(ids: Set<string>): void {
  writeIdSet(WORK_SIDEBAR_PREF_KEYS.hiddenWorkstreams, ids);
}

export function loadShowAllSpaces(): boolean {
  return readWithLegacyFallback(WORK_SIDEBAR_PREF_KEYS.showAllSpaces) === 'true';
}

export function saveShowAllSpaces(value: boolean): void {
  writeScoped(WORK_SIDEBAR_PREF_KEYS.showAllSpaces, value ? 'true' : 'false');
}

export function loadShowArchived(): boolean {
  return readWithLegacyFallback(WORK_SIDEBAR_PREF_KEYS.showArchived) === 'true';
}

export function saveShowArchived(value: boolean): void {
  writeScoped(WORK_SIDEBAR_PREF_KEYS.showArchived, value ? 'true' : 'false');
}

export function loadFavoritePinPlacement(): FavoritePinPlacement {
  const raw = readWithLegacyFallback(WORK_SIDEBAR_PREF_KEYS.favoritePin);
  return raw === 'top' ? 'top' : 'sidebar';
}

export function saveFavoritePinPlacement(value: FavoritePinPlacement): void {
  writeScoped(WORK_SIDEBAR_PREF_KEYS.favoritePin, value);
}

export function loadSidebarOpen(): boolean {
  const raw = readWithLegacyFallback(WORK_SIDEBAR_PREF_KEYS.sidebarOpen);
  if (raw === 'false') return false;
  return true;
}

export function saveSidebarOpen(value: boolean): void {
  writeScoped(WORK_SIDEBAR_PREF_KEYS.sidebarOpen, value ? 'true' : 'false');
}

export function loadProjectOrderIds(): string[] {
  const raw = readWithLegacyFallback(WORK_SIDEBAR_PREF_KEYS.projectOrder);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0);
    }
  } catch {
    // ignore malformed JSON
  }
  return [];
}

export function saveProjectOrderIds(ids: string[]): void {
  writeScoped(WORK_SIDEBAR_PREF_KEYS.projectOrder, JSON.stringify(ids));
}

function sanitizeSharedSpaceContextMap(raw: unknown): SharedSpaceContextMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: SharedSpaceContextMap = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (key.length > 0 && (value === 'work' || value === 'personal')) {
      result[key] = value;
    }
  }
  return result;
}

export function loadSharedSpaceContextMap(): SharedSpaceContextMap {
  const raw = readWithLegacyFallback(WORK_SIDEBAR_PREF_KEYS.sharedSpaceContext);
  if (!raw) return {};
  try {
    return sanitizeSharedSpaceContextMap(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function saveSharedSpaceContextMap(map: SharedSpaceContextMap): void {
  writeScoped(
    WORK_SIDEBAR_PREF_KEYS.sharedSpaceContext,
    JSON.stringify(sanitizeSharedSpaceContextMap(map))
  );
}

export function getSharedSpaceContext(
  map: SharedSpaceContextMap | undefined,
  grantId: string
): SharedSpaceContext {
  return map?.[grantId] === 'personal' ? 'personal' : 'work';
}
