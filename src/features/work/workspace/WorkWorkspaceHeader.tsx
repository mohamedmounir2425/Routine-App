import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Cloud,
  Crosshair,
  Filter,
  Folder,
  GanttChartSquare,
  Info,
  Keyboard,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  Leaf,
  List,
  ListOrdered,
  ListTree,
  Lock,
  LogIn,
  LogOut,
  Moon,
  MoonStar,
  MoreHorizontal,
  Orbit,
  PanelLeftOpen,
  PanelRightOpen,
  Palette,
  Pause,
  PenLine,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Star,
  Sun,
  Table2,
  Trophy,
  UserRound,
  Users,
  WifiOff,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useAuth, useSyncStatus } from '../../../context/AuthContext';
import { WorkLiveElapsedTimer } from './WorkLiveElapsedTimer';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { cn } from '../../../lib/utils';
import { WorkCompactSelect } from './WorkCompactSelect';
import { WorkFilterBuilderBody, WorkFilterPopover } from './WorkFilterBuilder';
import { WorkViewToolbarControls } from './WorkViewToolbarControls';
import type { WorkAssigneeOption } from './WorkAssigneePopover';
import { getContrastInkClass, type WorkCustomStatus } from './workStatusConfig';
import type { WorkViewConfig } from './workViewPrefs';
import type { LifeProject, LifeTask, WorkCustomFieldDef, WorkFolder, Workstream } from '../../../types';
import {
  formatCurrencyCompact,
  formatMinutesCompact,
} from '../design/clickupTokens';
import { formatCompactDuration } from './workDailyPlanEngine';
import { WorkEntityIcon } from '../design/workIconRegistry';
import {
  WORK_ATMOSPHERES,
  WORK_MOOD_BUNDLES,
  WORK_THEMES,
  type WorkAtmosphereId,
  type WorkThemeId,
} from '../design/workThemes';
import type { WorkPresenceMember } from '../sharing/workPresenceService';

function renderAtmosphereIcon(id: WorkAtmosphereId, className = 'w-3.5 h-3.5'): React.ReactNode {
  switch (id) {
    case 'winter':
      return <Snowflake className={className} />;
    case 'aurora':
      return <Wind className={className} />;
    case 'cosmic':
      return <Orbit className={className} />;
    case 'ramadan':
      return <MoonStar className={className} />;
    case 'championship':
      return <Trophy className={className} />;
    case 'tactical':
      return <Crosshair className={className} />;
    case 'botanical':
      return <Leaf className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}
import {
  getActiveFilterCount,
  getAllowedBoardGroupBy,
  getAllowedListGroupBy,
  type WorkBoardCardFields,
  type WorkBoardGroupBy,
  type WorkFilterState,
  type WorkScope,
  type WorkViewMode,
} from './workWorkspaceEngine';

export const ClickUpBoardIcon: React.FC<{
  className?: string;
  strokeWidth?: number | string;
  size?: number | string;
}> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="1.5" y="1.5" width="13" height="13" rx="3" stroke="currentColor" strokeWidth="1.5" />
    <rect x="4.5" y="4.25" width="2.75" height="7.5" rx="0.85" fill="currentColor" />
    <rect x="8.75" y="4.25" width="2.75" height="4.6" rx="0.85" fill="currentColor" />
  </svg>
);

interface WorkWorkspaceHeaderProps {
  dir?: 'ltr' | 'rtl';
  onToggleDir?: () => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  workTheme?: WorkThemeId;
  onChangeWorkTheme?: (themeId: WorkThemeId) => void;
  workAtmosphere?: WorkAtmosphereId;
  onChangeWorkAtmosphere?: (atmosphereId: WorkAtmosphereId) => void;
  scope: WorkScope;
  workstreams: Workstream[];
  folders?: WorkFolder[];
  projects: LifeProject[];
  favoritePinPlacement?: 'sidebar' | 'top';
  onMoveFavoritesToSidebar?: () => void;
  sharedBanner?: {
    title: string;
    subPath?: string;
    scopeBadge?: string;
    scopeDescription?: string;
    ownerName: string;
    readOnly: boolean;
  } | null;
  onOpenShare?: () => void;
  onOpenSyncConflicts?: () => void;
  onlinePeers?: WorkPresenceMember[];
  onSelectOnlinePeer?: (peer: WorkPresenceMember) => void;
  viewMode: WorkViewMode;
  onChangeViewMode: (mode: WorkViewMode) => void;
  onSelectScope: (scope: WorkScope) => void;
  onOpenProjectHub: (project: LifeProject) => void;
  onToggleFavoriteWorkstream: (workstream: Workstream) => void;
  onToggleFavoriteProject: (project: LifeProject) => void;
  filters: WorkFilterState;
  onChangeFilters: (next: Partial<WorkFilterState>) => void;
  boardGroupBy: WorkBoardGroupBy;
  onChangeBoardGroupBy: (val: WorkBoardGroupBy) => void;
  boardCardFields: WorkBoardCardFields;
  onChangeBoardCardFields: (patch: Partial<WorkBoardCardFields>) => void;
  boardExpandSubtasks: boolean;
  onToggleBoardExpandSubtasks: () => void;
  activeViewConfig?: WorkViewConfig;
  onChangeActiveViewConfig?: (patch: Partial<WorkViewConfig>) => void;
  onSaveActiveViewConfig?: () => void;
  onResetActiveViewConfig?: () => void;
  hasUnsavedViewConfig?: boolean;
  onClearFilters?: () => void;
  assigneeOptions?: WorkAssigneeOption[];
  unassignedCount?: number;
  availableTags?: string[];
  statusList?: WorkCustomStatus[];
  customFields?: WorkCustomFieldDef[];
  isDescriptionPinned?: boolean;
  onTogglePinDescription?: () => void;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onOpenMobileSidebar?: () => void;
  onNavigateAway?: (path: string) => void;
  onOpenNewTask: () => void;
  onOpenQuickCapture?: () => void;
  scopeTrackedMinutes: number;
  scopeBillableAmount: number;
  scopeCurrency: string;
  focusedTask: LifeTask | null;
  activeFocusStartedAt?: string | null;
  elapsedSeconds?: number;
  onPauseFocus: () => void;
  onOpenFocusedTask: () => void;
  showExecutionQueue?: boolean;
  onToggleExecutionQueue?: () => void;
  executionQueueCount?: { ready: number; blocked: number; hasDeps: boolean };
  dailyPlanSummary?: {
    activeCount: number;
    completedCount: number;
    totalCount: number;
    activeEstimatedMinutes: number;
    isOverCapacity?: boolean;
  };
}

const BOARD_GROUP_OPTIONS_AR = [
  { value: 'status', label: 'الحالة' },
  { value: 'project', label: 'المشروع' },
  { value: 'priority', label: 'الأولوية' },
  { value: 'workstream', label: 'المساحة' },
];

const BOARD_GROUP_OPTIONS_EN = [
  { value: 'status', label: 'Status' },
  { value: 'project', label: 'List' },
  { value: 'priority', label: 'Priority' },
  { value: 'workstream', label: 'Space' },
];

const CARD_FIELD_TOGGLES: Array<{ key: keyof WorkBoardCardFields; labelAr: string; labelEn: string }> = [
  { key: 'showCover', labelAr: 'صورة الغلاف (Cover)', labelEn: 'Cover image' },
  { key: 'showContext', labelAr: 'المساحة / المشروع', labelEn: 'Space / List' },
  { key: 'showDates', labelAr: 'التاريخ والمدى الزمني', labelEn: 'Dates' },
  { key: 'showPriority', labelAr: 'علم الأولوية', labelEn: 'Priority flag' },
  { key: 'showTags', labelAr: 'الوسوم', labelEn: 'Tags' },
  { key: 'showSubtasks', labelAr: 'المهام الفرعية', labelEn: 'Subtasks' },
  { key: 'showTime', labelAr: 'الوقت وزر التركيز', labelEn: 'Time & focus' },
];

export const WorkWorkspaceHeader: React.FC<WorkWorkspaceHeaderProps> = React.memo(({
  dir = 'ltr',
  onToggleDir,
  theme,
  onToggleTheme,
  workTheme = 'studio',
  onChangeWorkTheme,
  workAtmosphere = 'none',
  onChangeWorkAtmosphere,
  scope,
  workstreams,
  folders = [],
  projects,
  favoritePinPlacement = 'sidebar',
  onMoveFavoritesToSidebar,
  sharedBanner = null,
  onOpenShare,
  onOpenSyncConflicts,
  onlinePeers = [],
  onSelectOnlinePeer,
  viewMode,
  onChangeViewMode,
  onSelectScope,
  onOpenProjectHub,
  onToggleFavoriteWorkstream,
  onToggleFavoriteProject,
  filters,
  onChangeFilters,
  boardGroupBy,
  onChangeBoardGroupBy,
  boardCardFields,
  onChangeBoardCardFields,
  boardExpandSubtasks,
  onToggleBoardExpandSubtasks,
  activeViewConfig,
  onChangeActiveViewConfig,
  onSaveActiveViewConfig,
  onResetActiveViewConfig,
  hasUnsavedViewConfig = false,
  onClearFilters,
  assigneeOptions = [],
  unassignedCount = 0,
  availableTags = [],
  statusList,
  customFields = [],
  isDescriptionPinned = false,
  onTogglePinDescription,
  sidebarOpen,
  onToggleSidebar,
  onOpenMobileSidebar,
  onNavigateAway,
  onOpenNewTask,
  onOpenQuickCapture,
  scopeTrackedMinutes,
  scopeBillableAmount,
  scopeCurrency,
  focusedTask,
  activeFocusStartedAt = null,
  elapsedSeconds = 0,
  onPauseFocus,
  onOpenFocusedTask,
  showExecutionQueue = false,
  onToggleExecutionQueue,
  executionQueueCount,
  dailyPlanSummary,
}) => {
  const isRtl = dir === 'rtl';
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const safeNavigate = (path: string) => {
    if (onNavigateAway) onNavigateAway(path);
    else navigate(path);
  };
  const {
    user,
    isOfflineWorkspace,
    openAuthModal,
    triggerSync,
    signOut,
  } = useAuth();
  const {
    syncStatus,
    syncError,
    lastSyncedAt,
    pendingCount,
    conflictCount,
  } = useSyncStatus();
  const [searchOpen, setSearchOpen] = useState(Boolean(filters.searchQuery));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [mobileBoardFilterOpen, setMobileBoardFilterOpen] = useState(false);
  const [mobileBoardOptionsOpen, setMobileBoardOptionsOpen] = useState(false);

  useEffect(() => {
    if (!isMobile || viewMode !== 'board') return;
    const onOpenFilter = () => setMobileBoardFilterOpen(true);
    const onOpenOptions = () => setMobileBoardOptionsOpen(true);
    window.addEventListener('work:open-mobile-filter', onOpenFilter);
    window.addEventListener('work:open-mobile-options', onOpenOptions);
    return () => {
      window.removeEventListener('work:open-mobile-filter', onOpenFilter);
      window.removeEventListener('work:open-mobile-options', onOpenOptions);
    };
  }, [isMobile, viewMode]);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const activeFilterCount = getActiveFilterCount(filters);

  useEffect(() => {
    const onFocusSearch = () => {
      setSearchOpen(true);
      requestAnimationFrame(() => {
        searchInputRef.current?.focus();
        searchInputRef.current?.select?.();
      });
    };
    window.addEventListener('work:focus-search', onFocusSearch);
    return () => window.removeEventListener('work:focus-search', onFocusSearch);
  }, []);

  const accountMeta = user?.user_metadata as
    | { full_name?: string; name?: string; avatar_url?: string; picture?: string }
    | undefined;
  const accountName = (
    accountMeta?.full_name ||
    accountMeta?.name ||
    user?.email?.split('@')[0] ||
    (isOfflineWorkspace
      ? isRtl
        ? 'حساب محفوظ (أوفلاين)'
        : 'Cached Account (Offline)'
      : isRtl
      ? 'زائر'
      : 'Guest')
  ).trim();
  const accountEmail = user?.email || '';
  const accountAvatarUrl = accountMeta?.avatar_url || accountMeta?.picture || '';

  useEffect(() => {
    setAvatarLoadError(false);
  }, [accountAvatarUrl]);

  const accountInitials = (() => {
    if (!user && !isOfflineWorkspace) return '';
    const parts = accountName.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
  })();

  const formattedLastSync = lastSyncedAt
    ? lastSyncedAt.toLocaleTimeString(isRtl ? 'ar-EG' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const syncBadge = isOfflineWorkspace
    ? {
        dotClass: 'bg-amber-500',
        label: isRtl ? 'أوفلاين (محلي)' : 'Offline (cached)',
        textClass: 'text-amber-600 dark:text-amber-400',
      }
    : syncStatus === 'syncing'
    ? {
        dotClass: 'bg-[var(--cu-accent)] animate-pulse',
        label: isRtl ? 'جارٍ المزامنة...' : 'Syncing...',
        textClass: 'text-[var(--cu-accent)]',
      }
    : syncStatus === 'error'
    ? {
        dotClass: 'bg-rose-500',
        label:
          conflictCount > 0
            ? isRtl
              ? `${conflictCount} تعارض مزامنة`
              : `${conflictCount} sync conflicts`
            : isRtl
            ? 'تعذرت المزامنة'
            : 'Sync error',
        textClass: 'text-rose-600 dark:text-rose-400',
      }
    : conflictCount > 0
    ? {
        dotClass: 'bg-amber-500',
        label: isRtl ? `${conflictCount} تعارض مزامنة` : `${conflictCount} sync conflicts`,
        textClass: 'text-amber-600 dark:text-amber-400',
      }
    : pendingCount > 0
    ? {
        dotClass: 'bg-amber-500',
        label: isRtl ? `${pendingCount} تعديل معلّق` : `${pendingCount} pending`,
        textClass: 'text-amber-600 dark:text-amber-400',
      }
    : user
    ? {
        dotClass: 'bg-emerald-500',
        label: isRtl ? 'متصل ومزامن' : 'Synced',
        textClass: 'text-emerald-600 dark:text-emerald-400',
      }
    : {
        dotClass: 'bg-[var(--cu-text-muted)]',
        label: isRtl ? 'غير مسجّل' : 'Not signed in',
        textClass: 'text-[var(--cu-text-muted)]',
      };

  const handleSignOutClick = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      setAccountMenuOpen(false);
    } finally {
      setSigningOut(false);
    }
  };

  const renderAvatarVisual = (sizeClass: string, textClass: string, iconClass: string) => {
    if (accountAvatarUrl && !avatarLoadError) {
      return (
        <img
          src={accountAvatarUrl}
          alt={accountName}
          onError={() => setAvatarLoadError(true)}
          className={cn(sizeClass, 'rounded-full object-cover')}
        />
      );
    }
    if (user || isOfflineWorkspace) {
      return (
        <span
          className={cn(
            sizeClass,
            textClass,
            'rounded-full bg-[var(--cu-accent)] text-white font-bold flex items-center justify-center'
          )}
        >
          {accountInitials || <UserRound className={iconClass} strokeWidth={2} />}
        </span>
      );
    }
    return (
      <span
        className={cn(
          sizeClass,
          'rounded-full bg-[var(--cu-bg-column)] text-[var(--cu-text-secondary)] flex items-center justify-center'
        )}
      >
        <UserRound className={iconClass} strokeWidth={1.85} />
      </span>
    );
  };

  const accountTriggerButton = (
    <button
      type="button"
      onClick={isMobile ? () => setAccountMenuOpen(true) : undefined}
      title={accountEmail ? `${accountName} (${accountEmail})` : accountName}
      aria-label={isRtl ? 'حساب المستخدم' : 'User account'}
      className="min-w-9 min-h-9 md:min-w-7 md:min-h-7 md:w-7 md:h-7 rounded-full flex items-center justify-center relative cursor-pointer transition-all shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cu-accent)]/40"
    >
      <span className="rounded-full ring-1 ring-[var(--cu-border-strong)] hover:ring-[var(--cu-accent)] transition-all">
        {renderAvatarVisual('w-7 h-7', 'text-[10.5px]', 'w-3.5 h-3.5')}
      </span>
      <span
        className={cn(
          'w-2 h-2 rounded-full ring-[1.5px] ring-[var(--cu-bg-surface)] absolute bottom-0.5 end-0.5 md:-bottom-0.5 md:-end-0.5',
          syncBadge.dotClass
        )}
        aria-hidden="true"
      />
    </button>
  );

  const accountMenuBody = (
    <div dir={dir} className="space-y-1 text-[var(--cu-text-primary)]">
      {/* Identity Header Card */}
      <div className="px-2 py-2 flex items-center gap-2.5">
        <span className="shrink-0 ring-1 ring-[var(--cu-border)] rounded-full">
          {renderAvatarVisual('w-9 h-9', 'text-[12px]', 'w-4 h-4')}
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <div dir="auto" className="text-[13px] font-bold text-[var(--cu-text-primary)] truncate">
            {accountName}
          </div>
          {accountEmail && (
            <div dir="ltr" className="text-[11px] text-[var(--cu-text-muted)] truncate text-start">
              {accountEmail}
            </div>
          )}
          <div className={cn('inline-flex items-center gap-1.5 text-[10.5px] font-semibold pt-0.5', syncBadge.textClass)}>
            {isOfflineWorkspace ? (
              <WifiOff className="w-3 h-3 shrink-0" strokeWidth={2} />
            ) : (
              <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', syncBadge.dotClass)} />
            )}
            <span>{syncBadge.label}</span>
            {user && !isOfflineWorkspace && formattedLastSync && syncStatus !== 'syncing' && (
              <span className="text-[10px] font-mono text-[var(--cu-text-muted)] tabular-nums">
                · {formattedLastSync}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="h-px bg-[var(--cu-border)] my-1" />

      {(conflictCount > 0 || syncStatus === 'error') && (
        <div
          className={cn(
            'mx-1 my-1.5 rounded-lg border px-2.5 py-2 space-y-2',
            conflictCount > 0
              ? 'border-warning-border bg-warning-soft text-warning-text'
              : 'border-danger-border bg-danger-soft text-danger-text'
          )}
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" strokeWidth={2} />
            <p dir="auto" className="text-[11.5px] leading-relaxed font-medium break-words text-start">
              {conflictCount > 0
                ? isRtl
                  ? syncError || `يوجد ${conflictCount} تعارض يحتاج مراجعة لاختيار النسخة الصحيحة.`
                  : `${conflictCount} sync conflict(s) need review.`
                : syncError || (isRtl ? 'تعذرت المزامنة الأخيرة.' : 'Last sync failed.')}
            </p>
          </div>
          {conflictCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setAccountMenuOpen(false);
                if (onOpenSyncConflicts) onOpenSyncConflicts();
                else safeNavigate('/settings?tab=data&focus=conflicts');
              }}
              className="w-full min-h-11 md:min-h-8 px-2.5 rounded-md border border-warning-border bg-bg-surface/75 hover:bg-bg-surface text-warning-text font-bold text-[12px] tabular-nums inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>
                {isRtl
                  ? `مراجعة وحل التعارضات (${conflictCount})`
                  : `Review & resolve conflicts (${conflictCount})`}
              </span>
            </button>
          )}
        </div>
      )}

      {user ? (
        <>
          <button
            type="button"
            disabled={syncStatus === 'syncing'}
            onClick={() => {
              setAccountMenuOpen(false);
              void triggerSync();
            }}
            className="w-full min-h-11 md:min-h-8 md:h-8 px-2.5 rounded-md flex items-center gap-2 text-[12.5px] font-medium text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] disabled:opacity-50 cursor-pointer transition-colors text-start"
          >
            <RefreshCw className={cn('w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0', syncStatus === 'syncing' && 'animate-spin')} strokeWidth={1.75} />
            <span>{isRtl ? 'مزامنة الآن' : 'Sync now'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAccountMenuOpen(false);
              safeNavigate('/settings');
            }}
            className="w-full min-h-11 md:min-h-8 md:h-8 px-2.5 rounded-md flex items-center gap-2 text-[12.5px] font-medium text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer transition-colors text-start"
          >
            <Settings className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
            <span>{isRtl ? 'إعدادات الحساب' : 'Account settings'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAccountMenuOpen(false);
              window.dispatchEvent(new CustomEvent('lifeos:toggle-shortcuts-modal'));
            }}
            className="hidden md:flex w-full min-h-8 h-8 px-2.5 rounded-md items-center justify-between gap-2 text-[12.5px] font-medium text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer transition-colors text-start"
          >
            <span className="inline-flex items-center gap-2">
              <Keyboard className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
              <span>{isRtl ? 'اختصارات لوحة المفاتيح' : 'Keyboard shortcuts'}</span>
            </span>
            <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--cu-bg-app)] border border-[var(--cu-border)] text-[var(--cu-text-muted)]">
              ?
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => {
              setAccountMenuOpen(false);
              safeNavigate('/spaces');
            }}
            className="w-full min-h-11 md:min-h-8 md:h-8 px-2.5 rounded-md flex items-center gap-2 text-[12.5px] font-medium text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer transition-colors text-start"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
            <span>{isRtl ? 'كل المساحات' : 'All Spaces'}</span>
          </button>

          <div className="h-px bg-[var(--cu-border)] my-1" />

          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOutClick()}
            className="w-full min-h-11 md:min-h-8 md:h-8 px-2.5 rounded-md flex items-center gap-2 text-[12.5px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-50 cursor-pointer transition-colors text-start"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} />
            <span>
              {signingOut
                ? isRtl
                  ? 'جارٍ تسجيل الخروج...'
                  : 'Signing out...'
                : isRtl
                ? 'تسجيل الخروج'
                : 'Sign out'}
            </span>
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={() => {
              setAccountMenuOpen(false);
              openAuthModal('signin');
            }}
            className="w-full min-h-11 md:min-h-8 md:h-8 px-2.5 rounded-md flex items-center gap-2 text-[12.5px] font-semibold text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)] cursor-pointer transition-colors text-start"
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} />
            <span>{isRtl ? 'تسجيل الدخول' : 'Sign in'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAccountMenuOpen(false);
              safeNavigate('/settings');
            }}
            className="w-full min-h-11 md:min-h-8 md:h-8 px-2.5 rounded-md flex items-center gap-2 text-[12.5px] font-medium text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer transition-colors text-start"
          >
            <Settings className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
            <span>{isRtl ? 'إعدادات التطبيق' : 'App settings'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAccountMenuOpen(false);
              window.dispatchEvent(new CustomEvent('lifeos:toggle-shortcuts-modal'));
            }}
            className="hidden md:flex w-full min-h-8 h-8 px-2.5 rounded-md items-center justify-between gap-2 text-[12.5px] font-medium text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer transition-colors text-start"
          >
            <span className="inline-flex items-center gap-2">
              <Keyboard className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
              <span>{isRtl ? 'اختصارات لوحة المفاتيح' : 'Keyboard shortcuts'}</span>
            </span>
            <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--cu-bg-app)] border border-[var(--cu-border)] text-[var(--cu-text-muted)]">
              ?
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => {
              setAccountMenuOpen(false);
              safeNavigate('/spaces');
            }}
            className="w-full min-h-11 md:min-h-8 md:h-8 px-2.5 rounded-md flex items-center gap-2 text-[12.5px] font-medium text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer transition-colors text-start"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
            <span>{isRtl ? 'كل المساحات' : 'All Spaces'}</span>
          </button>
        </>
      )}
    </div>
  );

  const activeProject =
    scope.type === 'project' ? projects.find((p) => p.id === scope.projectId) : undefined;
  const activeFolder =
    scope.type === 'folder'
      ? folders.find((f) => f.id === scope.folderId)
      : activeProject?.folderId
      ? folders.find((f) => f.id === activeProject.folderId)
      : undefined;
  const activeWorkstream =
    scope.type === 'workstream'
      ? workstreams.find((w) => w.id === scope.workstreamId)
      : activeFolder
      ? workstreams.find((w) => w.id === activeFolder.workstreamId)
      : activeProject?.workstreamId
      ? workstreams.find((w) => w.id === activeProject.workstreamId)
      : undefined;

  const isCurrentFavorite = activeProject
    ? Boolean(activeProject.isFavorite)
    : activeWorkstream
    ? Boolean(activeWorkstream.isFavorite)
    : false;

  const handleToggleFavorite = () => {
    if (activeProject) onToggleFavoriteProject(activeProject);
    else if (activeWorkstream) onToggleFavoriteWorkstream(activeWorkstream);
  };

  const activeRate = activeProject?.hourlyRate ?? activeWorkstream?.hourlyRate;

  const tabs: Array<{ key: WorkViewMode; label: string; icon: React.ReactNode }> = [
    { key: 'list', label: isRtl ? 'القائمة' : 'List', icon: <List className="w-3.5 h-3.5" /> },
    { key: 'board', label: isRtl ? 'اللوحة' : 'Board', icon: <ClickUpBoardIcon className="w-3.5 h-3.5" /> },
    { key: 'table', label: isRtl ? 'الجدول' : 'Table', icon: <Table2 className="w-3.5 h-3.5" /> },
    { key: 'calendar', label: isRtl ? 'التقويم' : 'Calendar', icon: <Calendar className="w-3.5 h-3.5" /> },
    { key: 'gantt', label: isRtl ? 'المخطط الزمني' : 'Gantt', icon: <GanttChartSquare className="w-3.5 h-3.5" /> },
    { key: 'dashboard', label: isRtl ? 'لوحة التحكم' : 'Dashboard', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
  ];

  const openSearch = () => {
    setSearchOpen(true);
    requestAnimationFrame(() => searchInputRef.current?.focus());
  };

  const mobileActiveTitle = sharedBanner
    ? sharedBanner.title
    : scope.type === 'daily_plan'
    ? isRtl
      ? 'قائمة اليوم'
      : "Today's List"
    : activeProject
    ? activeProject.title
    : activeFolder
    ? activeFolder.name
    : activeWorkstream
    ? activeWorkstream.name
    : isRtl
    ? 'كل المهام'
    : 'All Tasks';

  const clearAllFilters =
    onClearFilters ??
    (() =>
      onChangeFilters({
        priority: 'all',
        statuses: [],
        priorities: [],
        tags: [],
        dueFilter: 'all',
        assigneeIds: [],
        meMode: false,
        showArchived: false,
        rules: [],
        rulesMatch: 'and',
      }));

  const sharedInfoPopover = sharedBanner ? (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="w-7 h-7 md:w-6 md:h-6 rounded-md text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          aria-label={isRtl ? 'تفاصيل المشاركة' : 'Share details'}
          title={isRtl ? 'تفاصيل المشاركة' : 'Share details'}
        >
          <Info className="w-3.5 h-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        data-work-popover="true"
        dir={dir}
        align="start"
        className="w-64 p-3 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-xl z-[var(--z-popover)] space-y-2.5"
      >
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--cu-text-primary)] pb-1.5 border-b border-[var(--cu-border)]">
          <Users className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
          <span>{isRtl ? 'تفاصيل المشاركة' : 'Share Details'}</span>
        </div>
        <div className="space-y-2 text-[11.5px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--cu-text-muted)] shrink-0">
              {isRtl ? 'المالك' : 'Owner'}
            </span>
            <span
              dir="auto"
              className="font-semibold px-1.5 py-0.5 rounded-sm bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] truncate"
            >
              {sharedBanner.ownerName}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--cu-text-muted)] shrink-0">
              {isRtl ? 'الصلاحية' : 'Permission'}
            </span>
            <span className="font-bold px-1.5 py-0.5 rounded-sm border border-[var(--cu-border)] text-[var(--cu-text-secondary)] inline-flex items-center gap-1 shrink-0">
              {sharedBanner.readOnly && <Lock className="w-2.5 h-2.5" />}
              {sharedBanner.readOnly
                ? isRtl
                  ? 'عرض فقط'
                  : 'View only'
                : isRtl
                ? 'قابل للتعديل'
                : 'Can edit'}
            </span>
          </div>
          {sharedBanner.scopeBadge && (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--cu-text-muted)] shrink-0">
                  {isRtl ? 'النطاق' : 'Scope'}
                </span>
                <span className="font-bold px-1.5 py-0.5 rounded-sm bg-[var(--cu-bg-column)] border border-[var(--cu-border)] text-[var(--cu-text-secondary)] shrink-0">
                  {sharedBanner.scopeBadge}
                </span>
              </div>
              {sharedBanner.scopeDescription && (
                <p
                  dir="auto"
                  className="text-[10.5px] leading-relaxed text-[var(--cu-text-muted)]"
                >
                  {sharedBanner.scopeDescription}
                </p>
              )}
            </div>
          )}
          {scopeTrackedMinutes > 0 && (
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--cu-border)]">
              <span className="text-[var(--cu-text-muted)] shrink-0">
                {isRtl ? 'الوقت المسجّل' : 'Tracked time'}
              </span>
              <span className="font-mono font-semibold text-[11px] px-1.5 py-0.5 rounded-sm bg-[var(--cu-status-done-soft)] text-[var(--cu-status-done)] shrink-0">
                {formatMinutesCompact(scopeTrackedMinutes)}
                {scopeBillableAmount > 0
                  ? ` • ${formatCurrencyCompact(scopeBillableAmount, scopeCurrency)}`
                  : ''}
              </span>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  ) : null;

  return (
    <header className="bg-[var(--cu-bg-surface)] border-b border-[var(--cu-border)] shrink-0">
      {/* Row 1: Space-Native Header (Desktop & Mobile — replaces global system Navbar) */}
      <div className="relative z-[6] h-12 md:h-11 px-2.5 md:px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {/* Desktop: Back to Spaces */}
          <button
            type="button"
            onClick={() => safeNavigate('/spaces')}
            className="hidden lg:flex w-7 h-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] items-center justify-center text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors shrink-0"
            title={isRtl ? 'كل المساحات' : 'All Spaces'}
            aria-label={isRtl ? 'كل المساحات' : 'All Spaces'}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
          </button>

          {!sidebarOpen && (
            <button
              type="button"
              onClick={onToggleSidebar}
              className="hidden lg:flex w-7 h-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] items-center justify-center text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors shrink-0"
              title="إظهار الشجرة الجانبية"
              aria-label="إظهار الشجرة الجانبية"
            >
              {dir === 'ltr' ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelRightOpen className="w-4 h-4" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenMobileSidebar ?? onToggleSidebar}
            className="lg:hidden min-w-9 min-h-9 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)]/85 flex items-center justify-center text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors shrink-0"
            title="القائمة الجانبية"
            aria-label="القائمة الجانبية"
          >
            {dir === 'ltr' ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelRightOpen className="w-4 h-4" />
            )}
          </button>

          {/* Mobile: Clean Single-Item Title */}
          <div className="flex md:hidden items-center gap-2 min-w-0 flex-1">
            {activeProject ? (
              activeProject.icon ? (
                <WorkEntityIcon icon={activeProject.icon} className="w-4 h-4 shrink-0 text-[var(--cu-accent)]" />
              ) : (
                <List
                  className="w-4 h-4 shrink-0"
                  style={{ color: activeProject.color || activeWorkstream?.color || 'var(--cu-accent)' }}
                />
              )
            ) : activeFolder ? (
              <Folder className="w-4 h-4 shrink-0" style={{ color: activeFolder.color }} />
            ) : activeWorkstream ? (
              <span
                className={cn('w-5 h-5 rounded-sm flex items-center justify-center shrink-0', getContrastInkClass(activeWorkstream.color))}
                style={{ backgroundColor: activeWorkstream.color }}
              >
                <WorkEntityIcon
                  icon={activeWorkstream.icon}
                  fallbackLetter={activeWorkstream.name.slice(0, 1)}
                  className="w-3 h-3"
                />
              </span>
            ) : scope.type === 'daily_plan' ? (
              <Sun className="w-4 h-4 text-amber-500 shrink-0" />
            ) : (
              <Layers className="w-4 h-4 text-[var(--cu-accent)] shrink-0" />
            )}
            <span dir="auto" className="text-[14px] font-extrabold text-[var(--cu-text-primary)] truncate">
              {mobileActiveTitle}
            </span>
            {sharedBanner && sharedInfoPopover}
          </div>

          {/* Desktop: Full Clickable Breadcrumbs */}
          <div className="hidden md:flex items-center gap-1.5 text-xs min-w-0">
            {scope.type === 'daily_plan' && !sharedBanner && (
              <span className="flex items-center gap-1.5 font-extrabold text-[var(--cu-text-primary)] truncate">
                <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                <span>{isRtl ? 'قائمة اليوم' : "Today's List"}</span>
              </span>
            )}

            {scope.type === 'all' && !sharedBanner && (
              <span className="flex items-center gap-1.5 font-extrabold text-[var(--cu-text-primary)] truncate">
                <Layers className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
                <span>{isRtl ? 'كل المهام' : 'All Tasks'}</span>
              </span>
            )}

            {sharedBanner && (
              <span className="flex items-center gap-1.5 font-extrabold text-[var(--cu-text-primary)] truncate min-w-0">
                <Users className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
                <span dir="auto" className="truncate">{sharedBanner.title}</span>
                {sharedBanner.subPath && (
                  <>
                    <span className="text-[var(--cu-text-muted)] font-normal shrink-0">/</span>
                    <span dir="auto" className="text-[var(--cu-text-secondary)] font-semibold truncate">
                      {sharedBanner.subPath}
                    </span>
                  </>
                )}
                {sharedInfoPopover}
              </span>
            )}

            {!sharedBanner && activeWorkstream &&
              (activeProject || activeFolder ? (
                <button
                  type="button"
                  onClick={() =>
                    onSelectScope({ type: 'workstream', workstreamId: activeWorkstream.id })
                  }
                  className="flex items-center gap-1.5 min-w-0 text-[var(--cu-text-secondary)] hover:text-[var(--cu-accent)] hover:underline font-semibold cursor-pointer transition-colors"
                >
                  <span
                    className={cn('w-4 h-4 rounded text-[9px] flex items-center justify-center font-bold shrink-0', getContrastInkClass(activeWorkstream.color))}
                    style={{ backgroundColor: activeWorkstream.color }}
                  >
                    <WorkEntityIcon
                      icon={activeWorkstream.icon}
                      fallbackLetter={activeWorkstream.name.slice(0, 1)}
                      className="w-2.5 h-2.5"
                    />
                  </span>
                  <span dir="auto" className="truncate">{activeWorkstream.name}</span>
                </button>
              ) : (
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={cn('w-4 h-4 rounded text-[9px] flex items-center justify-center font-bold shrink-0', getContrastInkClass(activeWorkstream.color))}
                    style={{ backgroundColor: activeWorkstream.color }}
                  >
                    <WorkEntityIcon
                      icon={activeWorkstream.icon}
                      fallbackLetter={activeWorkstream.name.slice(0, 1)}
                      className="w-2.5 h-2.5"
                    />
                  </span>
                  <span dir="auto" className="truncate text-[var(--cu-text-primary)] font-extrabold">
                    {activeWorkstream.name}
                  </span>
                </span>
              ))}

            {!sharedBanner && activeFolder && (
              <>
                {activeWorkstream && <span className="text-[var(--cu-text-muted)]">/</span>}
                {activeProject ? (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectScope({ type: 'folder', folderId: activeFolder.id })
                    }
                    className="flex items-center gap-1 min-w-0 text-[var(--cu-text-secondary)] hover:text-[var(--cu-accent)] hover:underline font-semibold cursor-pointer transition-colors"
                  >
                    <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: activeFolder.color }} />
                    <span dir="auto" className="truncate">{activeFolder.name}</span>
                  </button>
                ) : (
                  <span className="flex items-center gap-1.5 font-extrabold text-[var(--cu-text-primary)] truncate">
                    <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: activeFolder.color }} />
                    <span dir="auto" className="truncate">{activeFolder.name}</span>
                  </span>
                )}
              </>
            )}

            {!sharedBanner && activeProject && (
              <>
                {(activeWorkstream || activeFolder) && (
                  <span className="text-[var(--cu-text-muted)]">/</span>
                )}
                <span className="flex items-center gap-1.5 font-extrabold text-[var(--cu-text-primary)] truncate">
                  {activeProject.icon ? (
                    <WorkEntityIcon
                      icon={activeProject.icon}
                      className="w-3.5 h-3.5 shrink-0"
                    />
                  ) : (
                    <List
                      className="w-3.5 h-3.5 shrink-0"
                      style={{
                        color: activeProject.color || activeWorkstream?.color || 'var(--cu-accent)',
                      }}
                    />
                  )}
                  <span dir="auto" className="truncate">{activeProject.title}</span>
                </span>
              </>
            )}

            {/* Favorite star for active Space or Project */}
            {(activeProject || activeWorkstream) && (
              <button
                type="button"
                onClick={handleToggleFavorite}
                aria-label={isCurrentFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                aria-pressed={isCurrentFavorite}
                className={`min-w-11 min-h-11 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                  isCurrentFavorite
                    ? 'text-amber-400 hover:bg-amber-500/10'
                    : 'text-[var(--cu-text-muted)] hover:text-amber-400 hover:bg-[var(--cu-bg-surface-hover)]'
                }`}
                title={isCurrentFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
              >
                <Star className={`w-3.5 h-3.5 ${isCurrentFavorite ? 'fill-amber-400' : ''}`} />
              </button>
            )}

            {/* Pin List description toggle (only when activeProject has a description) */}
            {activeProject?.description && onTogglePinDescription && (
              <button
                type="button"
                onClick={onTogglePinDescription}
                aria-label={isDescriptionPinned ? (isRtl ? 'إلغاء تثبيت الوصف' : 'Unpin description') : (isRtl ? 'تثبيت الوصف' : 'Pin description')}
                aria-pressed={isDescriptionPinned}
                title={isDescriptionPinned ? (isRtl ? 'إلغاء تثبيت الوصف' : 'Unpin description') : (isRtl ? 'تثبيت الوصف' : 'Pin description')}
                className={`min-w-11 min-h-11 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                  isDescriptionPinned
                    ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)]'
                }`}
              >
                <Pin className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Project Hub button when inside a project */}
            {activeProject && (
              <button
                type="button"
                onClick={() => onOpenProjectHub(activeProject)}
                className="min-h-11 md:min-h-6 md:h-6 px-2 rounded-md border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                title={isRtl ? 'فتح لوحة المشروع' : 'Open Project Hub'}
              >
                <Zap className="w-3 h-3" />
                <span className="hidden sm:inline">{isRtl ? 'لوحة المشروع' : 'Hub'}</span>
              </button>
            )}

            {/* Rate & Tracked summary pills */}
            {typeof activeRate === 'number' && activeRate > 0 && (
              <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--cu-bg-surface-hover)] border border-[var(--cu-border)] text-[var(--cu-text-secondary)] shrink-0">
                {activeRate} {activeWorkstream?.currency || 'EGP'}/س
              </span>
            )}
            {!sharedBanner && scopeTrackedMinutes > 0 && (
              <span className="hidden xl:inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[var(--cu-status-done-soft)] text-[var(--cu-status-done)] shrink-0">
                <span>{formatMinutesCompact(scopeTrackedMinutes)}</span>
                {scopeBillableAmount > 0 && (
                  <span>• {formatCurrencyCompact(scopeBillableAmount, scopeCurrency)}</span>
                )}
              </span>
            )}
          </div>
        </div>

        {/* Far end: Desktop controls + Mobile compact controls */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Live Daily Basket Pill (visible while browsing Spaces, including Shared Spaces) */}
          {scope.type !== 'daily_plan' && dailyPlanSummary && (
            <button
              type="button"
              onClick={() => onSelectScope({ type: 'daily_plan' })}
              title={
                isRtl
                  ? 'فتح قائمة اليوم'
                  : "Open Today's List"
              }
              aria-label={isRtl ? 'فتح قائمة اليوم' : "Open Today's List"}
              className={cn(
                'min-h-8 md:h-7 px-2 rounded-md border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 tabular-nums',
                dailyPlanSummary.isOverCapacity
                  ? 'border-amber-500/55 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : dailyPlanSummary.totalCount > 0
                  ? 'border-amber-500/35 bg-amber-500/[0.08] text-[var(--cu-text-primary)] hover:bg-amber-500/15'
                  : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] hover:text-[var(--cu-text-primary)]'
              )}
            >
              <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              {dailyPlanSummary.totalCount > 0 ? (
                <span>
                  {dailyPlanSummary.activeCount}
                  {dailyPlanSummary.activeEstimatedMinutes > 0 && (
                    <span className="hidden sm:inline opacity-80">
                      {` · ${formatCompactDuration(dailyPlanSummary.activeEstimatedMinutes, dir)}`}
                    </span>
                  )}
                </span>
              ) : (
                <span className="hidden sm:inline">{isRtl ? 'اليوم' : 'Today'}</span>
              )}
            </button>
          )}

          {onlinePeers.length > 0 && (
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="min-h-8 md:h-7 px-1 rounded-md hover:bg-[var(--cu-bg-surface-hover)] inline-flex items-center cursor-pointer transition-colors shrink-0"
                  title={`${isRtl ? 'المتواجدون الآن' : 'Online now'}: ${onlinePeers.map((p) => p.name).join('، ')}`}
                  aria-label={isRtl ? `المتواجدون حالياً (${onlinePeers.length})` : `Online now (${onlinePeers.length})`}
                >
                  <span className="flex items-center -space-x-1.5 rtl:space-x-reverse">
                    {onlinePeers.slice(0, 3).map((peer) => (
                      <span
                        key={peer.userId}
                        className="relative w-6 h-6 rounded-full ring-2 ring-[var(--cu-bg-surface)] bg-[var(--cu-bg-column)] text-[var(--cu-text-secondary)] text-[9.5px] font-bold flex items-center justify-center shrink-0"
                      >
                        {peer.avatarUrl ? (
                          <img src={peer.avatarUrl} alt={peer.name} className="w-full h-full object-cover rounded-full" />
                        ) : (
                          peer.name.slice(0, 2).toUpperCase()
                        )}
                        <span
                          className="absolute -bottom-0.5 -end-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-[1.5px] ring-[var(--cu-bg-surface)]"
                          aria-hidden="true"
                        />
                      </span>
                    ))}
                    {onlinePeers.length > 3 && (
                      <span className="w-6 h-6 rounded-full ring-2 ring-[var(--cu-bg-surface)] bg-[var(--cu-bg-column)] text-[var(--cu-text-secondary)] text-[9.5px] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                        +{onlinePeers.length - 3}
                      </span>
                    )}
                  </span>
                </button>
              </PopoverTrigger>
              <PopoverContent
                data-work-popover="true"
                dir={dir}
                align="end"
                className="w-64 p-2 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-xl z-[var(--z-popover)]"
              >
                <div className="px-2 py-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)] flex items-center justify-between">
                  <span>{isRtl ? 'المتواجدون الآن' : 'Online now'}</span>
                  <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {onlinePeers.length}
                  </span>
                </div>
                <div className="space-y-0.5 max-h-60 overflow-y-auto">
                  {onlinePeers.map((peer) => {
                    const locationText = peer.taskTitle
                      ? isRtl
                        ? `يفتح مهمة: ${peer.taskTitle}`
                        : `Viewing: ${peer.taskTitle}`
                      : peer.scopeLabel
                      ? isRtl
                        ? `في: ${peer.scopeLabel}`
                        : `In: ${peer.scopeLabel}`
                      : isRtl
                      ? 'متصل الآن'
                      : 'Active now';
                    return (
                      <button
                        key={peer.userId}
                        type="button"
                        onClick={() => onSelectOnlinePeer?.(peer)}
                        className="w-full min-h-11 md:min-h-10 px-2 py-1.5 rounded-lg hover:bg-[var(--cu-bg-surface-hover)] flex items-center gap-2.5 text-start cursor-pointer transition-colors"
                      >
                        <span className="relative w-7 h-7 rounded-full bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-bold flex items-center justify-center shrink-0">
                          {peer.avatarUrl ? (
                            <img src={peer.avatarUrl} alt={peer.name} className="w-full h-full object-cover rounded-full" />
                          ) : (
                            peer.name.slice(0, 2).toUpperCase()
                          )}
                          <span className="absolute -bottom-0.5 -end-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--cu-bg-elevated)]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span dir="auto" className="block text-xs font-semibold truncate">
                            {peer.name}
                          </span>
                          <span dir="auto" className="block text-[10.5px] text-[var(--cu-text-muted)] truncate">
                            {locationText}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>
          )}
          {!sharedBanner?.readOnly && onOpenQuickCapture && (
            <button
              type="button"
              onClick={onOpenQuickCapture}
              className="h-9 w-9 md:w-auto md:h-7 md:px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center justify-center gap-1 cursor-pointer transition-colors shrink-0"
              title={isRtl ? 'تفريغ سريع (Shift+N)' : 'Quick Capture (Shift+N)'}
              aria-label={isRtl ? 'تفريغ سريع' : 'Quick Capture'}
            >
              <PenLine className="w-3.5 h-3.5 md:w-3 md:h-3" />
              <span className="hidden lg:inline">{isRtl ? 'تفريغ سريع' : 'Capture'}</span>
            </button>
          )}
          {!sharedBanner && onOpenShare && (
            <button
              type="button"
              onClick={onOpenShare}
              className="hidden md:flex h-7 px-2.5 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] items-center gap-1 cursor-pointer transition-colors shrink-0"
              title={isRtl ? 'المشاركة والصلاحيات' : 'Sharing & Permissions'}
            >
              <Users className="w-3 h-3" />
              <span>{isRtl ? 'مشاركة' : 'Share'}</span>
            </button>
          )}
          {focusedTask && (
            <div className="flex items-center gap-1.5 h-7 ps-2.5 pe-1 rounded-full border border-rose-500/45 bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-200 shadow-[0_0_0_2px_rgba(244,63,94,0.1)] shrink-0">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
              </span>
              <button
                type="button"
                onClick={onOpenFocusedTask}
                dir="auto"
                className="hidden sm:inline text-[11px] font-bold max-w-[140px] truncate hover:underline cursor-pointer"
                title={focusedTask.title}
              >
                {focusedTask.title}
              </button>
              <WorkLiveElapsedTimer
                startedAt={activeFocusStartedAt}
                fallbackSeconds={elapsedSeconds}
                className="font-mono text-[11px] font-extrabold text-rose-600 dark:text-rose-300 tabular-nums tracking-tight"
              />
              <button
                type="button"
                onClick={onPauseFocus}
                className="w-5 h-5 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
                title="إيقاف التركيز مؤقتاً"
              >
                <Pause className="w-2.5 h-2.5 fill-current" />
              </button>
            </div>
          )}
          {onToggleDir && (
            <button
              type="button"
              onClick={onToggleDir}
              title="تبديل اتجاه مساحة العمل (LTR / RTL)"
              aria-label="تبديل اتجاه مساحة العمل"
              className="hidden md:flex h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[10px] font-mono font-bold text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] items-center cursor-pointer transition-colors shrink-0"
            >
              {dir.toUpperCase()}
            </button>
          )}

          {/* 1-click In-Workspace Conflict Pill */}
          {conflictCount > 0 && onOpenSyncConflicts && (
            <button
              type="button"
              onClick={onOpenSyncConflicts}
              className="min-h-8 md:h-7 px-2 rounded-md border border-warning-border bg-warning-soft hover:brightness-95 text-warning-text text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-all shrink-0 tabular-nums"
              title={isRtl ? 'حل تعارضات المزامنة الآن' : 'Resolve sync conflicts'}
            >
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline">{isRtl ? `تعارض (${conflictCount})` : `Conflicts (${conflictCount})`}</span>
              <span className="sm:hidden">{conflictCount}</span>
            </button>
          )}

          {/* Cloud Sync / Auth */}
          <button
            type="button"
            onClick={() => (user ? void triggerSync() : openAuthModal())}
            className="hidden md:flex w-7 h-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer transition-colors shrink-0"
            title={user ? (syncStatus === 'syncing' ? 'جارٍ المزامنة...' : 'مزامنة السحابة') : 'تسجيل الدخول للمزامنة'}
            aria-label={user ? 'مزامنة' : 'تسجيل الدخول'}
          >
            {syncStatus === 'syncing' ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-[var(--cu-accent)]" />
            ) : (
              <Cloud className={cn('w-3.5 h-3.5', user && 'text-emerald-500')} />
            )}
          </button>

          {/* Favorite star on mobile */}
          {(activeProject || activeWorkstream) && (
            <button
              type="button"
              onClick={handleToggleFavorite}
              aria-label={isCurrentFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
              className={cn(
                'md:hidden min-w-9 min-h-9 rounded-md flex items-center justify-center cursor-pointer transition-colors shrink-0',
                isCurrentFavorite ? 'text-amber-400' : 'text-[var(--cu-text-muted)]'
              )}
            >
              <Star className={cn('w-4 h-4', isCurrentFavorite && 'fill-amber-400')} />
            </button>
          )}

          {/* Cohesive Full-Space Theme & Atmosphere Studio (Desktop) */}
          {onChangeWorkTheme && (
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  title={isRtl ? 'الثيم وأجواء المساحة' : 'Workspace theme & atmosphere'}
                  aria-label={isRtl ? 'تغيير ثيم وأجواء المساحة' : 'Change workspace theme'}
                  className="hidden md:flex w-7 h-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] items-center justify-center text-[var(--cu-accent)] cursor-pointer transition-colors shrink-0 relative"
                >
                  <Palette className="w-3.5 h-3.5" />
                  {workAtmosphere !== 'none' && (
                    <span className="absolute -top-0.5 -end-0.5 w-2 h-2 rounded-full bg-[var(--cu-accent)] ring-1 ring-[var(--cu-bg-surface)]" />
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent
                dir={dir}
                align="end"
                className="w-[348px] max-h-[76vh] overflow-y-auto p-3 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-xl space-y-3"
              >
                {/* 1-Click Mood Bundles */}
                {onChangeWorkAtmosphere && (
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] font-bold uppercase tracking-wide text-[var(--cu-text-muted)]">
                      {isRtl ? 'أجواء جاهزة بضغطة واحدة' : 'Quick Mood Bundles'}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {WORK_MOOD_BUNDLES.map((b) => {
                        const active = workTheme === b.themeId && workAtmosphere === b.atmosphereId;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              onChangeWorkTheme(b.themeId);
                              onChangeWorkAtmosphere(b.atmosphereId);
                            }}
                            className={cn(
                              'h-8 px-2 rounded-md border flex items-center gap-1.5 text-[11px] font-bold cursor-pointer transition-colors',
                              active
                                ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                                : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)]'
                            )}
                          >
                            <span style={{ color: b.swatch }}>
                              {renderAtmosphereIcon(b.atmosphereId, 'w-3.5 h-3.5')}
                            </span>
                            <span className="truncate">{isRtl ? b.nameAr : b.nameEn}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Energetic High-Clarity Palettes */}
                <div className="space-y-1.5">
                  <div className="text-[10.5px] font-bold uppercase tracking-wide text-[var(--cu-text-muted)]">
                    {isRtl ? 'ثيمات نشيطة ومحفّزة' : 'Energetic & Crisp'}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {WORK_THEMES.filter((p) => p.category === 'energetic').map((preset) => {
                      const active = workTheme === preset.id;
                      const isDark = theme === 'dark';
                      const bg = isDark ? preset.darkPreviewBg : preset.previewBg;
                      const side = isDark ? preset.darkPreviewSidebar : preset.previewSidebar;
                      const card = isDark ? preset.darkPreviewCard : preset.previewCard;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onChangeWorkTheme(preset.id)}
                          className={cn(
                            'p-1.5 rounded-lg border flex flex-col gap-1.5 text-start cursor-pointer transition-all',
                            active
                              ? 'border-[var(--cu-accent)] ring-1 ring-[var(--cu-accent)]/30 bg-[var(--cu-accent-soft)]/50'
                              : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:border-[var(--cu-border-strong)]'
                          )}
                        >
                          <div
                            className="w-full h-9 rounded-md border overflow-hidden flex"
                            style={{ backgroundColor: bg, borderColor: isDark ? 'rgba(255,255,255,0.1)' : preset.previewBorder }}
                          >
                            <div className="w-1/4 h-full border-e" style={{ backgroundColor: side, borderColor: isDark ? 'rgba(255,255,255,0.08)' : preset.previewBorder }} />
                            <div className="flex-1 p-1 flex flex-col justify-between">
                              <div className="h-1.5 w-8 rounded-full" style={{ backgroundColor: preset.swatch }} />
                              <div className="grid grid-cols-2 gap-1">
                                <div className="h-3 rounded-[3px]" style={{ backgroundColor: card, border: `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : preset.previewBorder}` }} />
                                <div className="h-3 rounded-[3px]" style={{ backgroundColor: card, border: `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : preset.previewBorder}` }} />
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-1 px-0.5">
                            <span className="text-[11px] font-bold text-[var(--cu-text-primary)] truncate">
                              {isRtl ? preset.nameAr : preset.nameEn}
                            </span>
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: preset.swatch }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Calm Eye-Friendly Palettes */}
                <div className="space-y-1.5">
                  <div className="text-[10.5px] font-bold uppercase tracking-wide text-[var(--cu-text-muted)]">
                    {isRtl ? 'ثيمات هادئة للتركيز' : 'Calm & Restful'}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {WORK_THEMES.filter((p) => p.category === 'calm').map((preset) => {
                      const active = workTheme === preset.id;
                      const isDark = theme === 'dark';
                      const bg = isDark ? preset.darkPreviewBg : preset.previewBg;
                      const side = isDark ? preset.darkPreviewSidebar : preset.previewSidebar;
                      const card = isDark ? preset.darkPreviewCard : preset.previewCard;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onChangeWorkTheme(preset.id)}
                          className={cn(
                            'p-1.5 rounded-lg border flex flex-col gap-1.5 text-start cursor-pointer transition-all',
                            active
                              ? 'border-[var(--cu-accent)] ring-1 ring-[var(--cu-accent)]/30 bg-[var(--cu-accent-soft)]/50'
                              : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:border-[var(--cu-border-strong)]'
                          )}
                        >
                          <div
                            className="w-full h-9 rounded-md border overflow-hidden flex"
                            style={{ backgroundColor: bg, borderColor: isDark ? 'rgba(255,255,255,0.1)' : preset.previewBorder }}
                          >
                            <div className="w-1/4 h-full border-e" style={{ backgroundColor: side, borderColor: isDark ? 'rgba(255,255,255,0.08)' : preset.previewBorder }} />
                            <div className="flex-1 p-1 flex flex-col justify-between">
                              <div className="h-1.5 w-8 rounded-full" style={{ backgroundColor: preset.swatch }} />
                              <div className="grid grid-cols-2 gap-1">
                                <div className="h-3 rounded-[3px]" style={{ backgroundColor: card, border: `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : preset.previewBorder}` }} />
                                <div className="h-3 rounded-[3px]" style={{ backgroundColor: card, border: `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : preset.previewBorder}` }} />
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-1 px-0.5">
                            <span className="text-[11px] font-bold text-[var(--cu-text-primary)] truncate">
                              {isRtl ? preset.nameAr : preset.nameEn}
                            </span>
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: preset.swatch }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ambient / Seasonal Edge Atmospheres */}
                {onChangeWorkAtmosphere && (
                  <div className="space-y-1.5 pt-2 border-t border-[var(--cu-border)]">
                    <div className="text-[10.5px] font-bold uppercase tracking-wide text-[var(--cu-text-muted)]">
                      {isRtl ? 'مؤثرات الحواف وركن السايدبار' : 'Ambient & Corner Art'}
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {WORK_ATMOSPHERES.map((atmo) => {
                        const active = workAtmosphere === atmo.id;
                        return (
                          <button
                            key={atmo.id}
                            type="button"
                            onClick={() => onChangeWorkAtmosphere(atmo.id)}
                            title={atmo.descAr}
                            className={cn(
                              'h-8 px-2 rounded-md border flex items-center gap-1.5 text-[10.5px] font-semibold cursor-pointer transition-colors',
                              active
                                ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                                : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)]'
                            )}
                          >
                            <span style={{ color: active ? 'var(--cu-accent)' : atmo.accentHint }}>
                              {renderAtmosphereIcon(atmo.id, 'w-3 h-3')}
                            </span>
                            <span className="truncate">{isRtl ? atmo.nameAr : atmo.nameEn}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </PopoverContent>
            </Popover>
          )}

          {/* Theme toggle (Desktop & Mobile) */}
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
              aria-label="تبديل المظهر"
              className="min-w-9 min-h-9 md:min-w-7 md:min-h-7 md:w-7 md:h-7 rounded-md md:border md:border-[var(--cu-border)] md:bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center justify-center text-[var(--cu-text-secondary)] cursor-pointer transition-colors shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 md:w-3.5 md:h-3.5" /> : <Moon className="w-4 h-4 md:w-3.5 md:h-3.5" />}
            </button>
          )}

          {/* Account Avatar + Sync Status Menu (Desktop Popover / Mobile Bottom Sheet) */}
          {isMobile ? (
            accountTriggerButton
          ) : (
            <Popover open={accountMenuOpen} onOpenChange={setAccountMenuOpen}>
              <PopoverTrigger asChild>{accountTriggerButton}</PopoverTrigger>
              <PopoverContent
                data-work-popover="true"
                dir={dir}
                align="end"
                sideOffset={6}
                collisionPadding={12}
                className="w-[260px] max-w-[calc(100vw-24px)] p-1.5 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-xl z-[var(--z-popover)]"
              >
                {accountMenuBody}
              </PopoverContent>
            </Popover>
          )}

          {/* Mobile: Overflow Space Actions Sheet trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label={isRtl ? 'المزيد من الخيارات' : 'Space options'}
            className="md:hidden min-w-9 min-h-9 rounded-md flex items-center justify-center text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer shrink-0"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Optional Top Pinned Favorites Strip (when pin placement = 'top') */}
      {favoritePinPlacement === 'top' &&
        (workstreams.some((w) => w.isFavorite) ||
          folders.some((f) => f.isFavorite) ||
          projects.some((p) => p.isFavorite)) && (
          <div className="relative z-[6] min-h-[32px] px-3 py-1 flex items-center gap-1.5 border-t border-[var(--cu-border)] bg-[var(--cu-bg-app)]/70 overflow-x-auto no-scrollbar">
            <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
            {workstreams
              .filter((w) => w.isFavorite && !w.isArchived)
              .map((ws) => (
                <button
                  key={`top-ws-${ws.id}`}
                  type="button"
                  onClick={() => onSelectScope({ type: 'workstream', workstreamId: ws.id })}
                  className="min-h-8 md:min-h-6 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <span
                    className={cn('w-3.5 h-3.5 rounded text-[9px] flex items-center justify-center shrink-0', getContrastInkClass(ws.color))}
                    style={{ backgroundColor: ws.color }}
                  >
                    <WorkEntityIcon
                      icon={ws.icon}
                      fallbackLetter={ws.name.slice(0, 1)}
                      className="w-2.5 h-2.5"
                    />
                  </span>
                  <span dir="auto" className="truncate max-w-[140px]">{ws.name}</span>
                </button>
              ))}
            {folders
              .filter((f) => f.isFavorite && !f.isArchived)
              .map((fld) => (
                <button
                  key={`top-fld-${fld.id}`}
                  type="button"
                  onClick={() => onSelectScope({ type: 'folder', folderId: fld.id })}
                  className="min-h-8 md:min-h-6 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <Folder className="w-3 h-3 shrink-0" style={{ color: fld.color }} />
                  <span dir="auto" className="truncate max-w-[140px]">{fld.name}</span>
                </button>
              ))}
            {projects
              .filter((p) => p.isFavorite && !p.isArchived)
              .map((proj) => (
                <button
                  key={`top-proj-${proj.id}`}
                  type="button"
                  onClick={() => onSelectScope({ type: 'project', projectId: proj.id })}
                  className="min-h-8 md:min-h-6 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  {proj.icon ? (
                    <WorkEntityIcon icon={proj.icon} className="w-3 h-3 shrink-0" />
                  ) : (
                    <List className="w-3 h-3 shrink-0" style={{ color: proj.color || 'var(--cu-accent)' }} />
                  )}
                  <span dir="auto" className="truncate max-w-[140px]">{proj.title}</span>
                </button>
              ))}
            {onMoveFavoritesToSidebar && (
              <button
                type="button"
                onClick={onMoveFavoritesToSidebar}
                className="ms-auto min-h-8 md:min-h-6 px-2 rounded-md text-[10.5px] font-semibold text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                title="Move favorites back to Sidebar"
              >
                Sidebar
              </button>
            )}
          </div>
        )}

      {/* Row 2: View Switcher Bar (Desktop only — hidden inside Daily Plan cockpit) */}
      {scope.type !== 'daily_plan' && (
      <nav className="relative z-[6] hidden md:flex min-h-9 h-9 px-3 items-center gap-1 border-b border-[var(--cu-border)] overflow-x-auto no-scrollbar">
        {tabs.map((tab) => {
          const active = viewMode === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onChangeViewMode(tab.key)}
              className={`relative min-h-11 md:min-h-9 md:h-full px-2.5 flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'text-[var(--cu-accent)]'
                  : 'text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {active && (
                <span className="absolute bottom-0 inset-x-1 h-[2px] rounded-t bg-[var(--cu-accent)]" />
              )}
            </button>
          );
        })}
      </nav>
      )}

      {/* Row 3: Search bar when inside Daily Plan cockpit */}
      {scope.type === 'daily_plan' && (
        <div className="relative z-[6] min-h-[40px] px-3 py-1.5 flex items-center justify-between gap-2 border-t border-[var(--cu-border)]/70">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              dir="auto"
              value={filters.searchQuery}
              onChange={(e) => onChangeFilters({ searchQuery: e.target.value })}
              placeholder={isRtl ? 'بحث في قائمة اليوم...' : "Search Today's List..."}
              className="w-full h-8 ps-8 pe-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
            />
            {filters.searchQuery && (
              <button
                type="button"
                onClick={() => onChangeFilters({ searchQuery: '' })}
                className="w-5 h-5 flex items-center justify-center text-[var(--cu-text-muted)] absolute end-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          {!sharedBanner && (
            <button
              type="button"
              data-preserve-white
              onClick={onOpenNewTask}
              className="min-h-8 px-2.5 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isRtl ? 'مهمة لليوم' : 'New for Today'}</span>
            </button>
          )}
        </div>
      )}

      {/* Row 3: Unified View Toolbar for List & Table */}
      {scope.type !== 'daily_plan' && (viewMode === 'list' || viewMode === 'table') && activeViewConfig && onChangeActiveViewConfig && onResetActiveViewConfig && (
        <div className="relative z-[6] min-h-[40px] px-3 py-1.5 flex items-center justify-between gap-2">
          <WorkViewToolbarControls
            dir={dir}
            allowedGroupBy={getAllowedListGroupBy(scope)}
            viewConfig={activeViewConfig}
            onChangeViewConfig={onChangeActiveViewConfig}
            onSaveViewConfig={onSaveActiveViewConfig}
            onResetViewConfig={onResetActiveViewConfig}
            hasUnsavedConfig={hasUnsavedViewConfig}
            filters={filters}
            onChangeFilters={onChangeFilters}
            onClearFilters={onClearFilters ?? (() => onChangeFilters({ priority: 'all', statuses: [], priorities: [], tags: [], dueFilter: 'all', assigneeIds: [], meMode: false, showArchived: false, rules: [], rulesMatch: 'and' }))}
            assigneeOptions={assigneeOptions}
            unassignedCount={unassignedCount}
            availableTags={availableTags}
            statusList={statusList}
            customFields={customFields}
            canPinDescription={Boolean(activeProject?.description)}
            isDescriptionPinned={isDescriptionPinned}
            onTogglePinDescription={onTogglePinDescription ?? (() => {})}
            showExecutionQueue={showExecutionQueue}
            onToggleExecutionQueue={onToggleExecutionQueue}
            executionQueueCount={executionQueueCount}
            onOpenNewTask={onOpenNewTask}
            hideAddButton={Boolean(sharedBanner?.readOnly)}
          />
        </div>
      )}

      {/* Row 3: Board Toolbar (Sleek single-row on mobile, full controls on desktop) */}
      {scope.type !== 'daily_plan' && viewMode === 'board' && isMobile && (
        <div className="relative z-[6] px-2.5 py-1.5 flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              dir={filters.searchQuery ? 'auto' : dir}
              value={filters.searchQuery}
              onChange={(e) => onChangeFilters({ searchQuery: e.target.value })}
              placeholder={isRtl ? 'بحث في اللوحة...' : 'Search board...'}
              className={cn(
                'w-full h-9 ps-8 pe-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]',
                isRtl ? 'text-right' : 'text-left'
              )}
            />
            {filters.searchQuery && (
              <button
                type="button"
                onClick={() => onChangeFilters({ searchQuery: '' })}
                className="w-6 h-6 flex items-center justify-center text-[var(--cu-text-muted)] absolute end-1 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileBoardFilterOpen(true)}
            className={cn(
              'h-9 px-2.5 rounded-md border text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0',
              activeFilterCount > 0
                ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)]'
            )}
          >
            <Filter className="w-3.5 h-3.5" />
            {activeFilterCount > 0 && (
              <span className="px-1 py-0.5 rounded-sm bg-[var(--cu-accent)] text-white text-[9.5px] font-bold tabular-nums leading-none">
                {activeFilterCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileBoardOptionsOpen(true)}
            className="h-9 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
            aria-label={isRtl ? 'خيارات اللوحة' : 'Board options'}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          {!sharedBanner && (
            <button
              type="button"
              data-preserve-white
              onClick={onOpenNewTask}
              className="h-9 w-9 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent flex items-center justify-center cursor-pointer shrink-0 shadow-xs"
              aria-label={isRtl ? 'مهمة جديدة' : 'Add Task'}
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
            </button>
          )}
        </div>
      )}

      {scope.type !== 'daily_plan' && viewMode === 'board' && !isMobile && (
        <div className="relative z-[6] min-h-[40px] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 min-h-11 md:min-h-7 md:h-7 px-1.5 rounded-md bg-[var(--cu-accent-soft)]/70 border border-[var(--cu-accent-border)]/60 text-[11px] font-bold text-[var(--cu-accent)]">
              <span className="ps-1 text-[10.5px] opacity-85">{isRtl ? 'تجميع:' : 'Group:'}</span>
              <div className="w-[92px]">
                <WorkCompactSelect
                  dir={dir}
                  value={boardGroupBy}
                  onChange={(val) => onChangeBoardGroupBy(val as WorkBoardGroupBy)}
                  options={(isRtl ? BOARD_GROUP_OPTIONS_AR : BOARD_GROUP_OPTIONS_EN).filter((opt) =>
                    getAllowedBoardGroupBy(scope).includes(opt.value as WorkBoardGroupBy)
                  )}
                  searchable={false}
                  menuWidth={160}
                  className="h-6 px-1.5 text-[11px] font-bold"
                  ariaLabel={isRtl ? 'تجميع اللوحة حسب' : 'Group board by'}
                />
              </div>
            </div>

            <button
              type="button"
              aria-pressed={boardExpandSubtasks}
              onClick={onToggleBoardExpandSubtasks}
              className={`min-h-11 md:min-h-7 md:h-7 px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                boardExpandSubtasks
                  ? 'border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                  : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
              }`}
            >
              <ListTree className="w-3 h-3 shrink-0" />
              <span>{isRtl ? 'المهام الفرعية' : 'Subtasks'}</span>
            </button>

            {onToggleExecutionQueue && (
              <button
                type="button"
                aria-pressed={showExecutionQueue}
                onClick={onToggleExecutionQueue}
                className={`min-h-11 md:min-h-7 md:h-7 px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  showExecutionQueue
                    ? 'border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                }`}
              >
                <ListOrdered className="w-3 h-3 shrink-0" />
                <span>{isRtl ? 'ترتيب التنفيذ' : 'Queue'}</span>
                {executionQueueCount?.hasDeps && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-black tabular-nums">
                    <span className="rounded-sm bg-emerald-500/15 px-1.5 text-emerald-700 dark:text-emerald-300">
                      {executionQueueCount.ready}
                    </span>
                    {executionQueueCount.blocked > 0 && (
                      <span className="rounded-sm bg-amber-500/15 px-1.5 text-amber-700 dark:text-amber-300">
                        {executionQueueCount.blocked}
                      </span>
                    )}
                  </span>
                )}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <WorkFilterPopover
              dir={dir}
              filters={filters}
              onChangeFilters={onChangeFilters}
              onClearFilters={
                onClearFilters ??
                (() =>
                  onChangeFilters({
                    priority: 'all',
                    statuses: [],
                    priorities: [],
                    tags: [],
                    dueFilter: 'all',
                    assigneeIds: [],
                    meMode: false,
                    showArchived: false,
                    rules: [],
                    rulesMatch: 'and',
                  }))
              }
              statusList={statusList}
              customFields={customFields}
              availableTags={availableTags}
              assigneeOptions={assigneeOptions}
            />

            <button
              type="button"
              onClick={() => onChangeFilters({ showCompleted: !filters.showCompleted })}
              className={`min-h-11 md:min-h-7 md:h-7 px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                filters.showCompleted
                  ? 'border-[var(--cu-status-done)]/40 bg-[var(--cu-status-done-soft)] text-[var(--cu-status-done)]'
                  : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
              }`}
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>{isRtl ? 'المنجزة' : 'Closed'}</span>
            </button>

            {searchOpen || filters.searchQuery ? (
              <div className="relative w-40 sm:w-52">
                <Search className="w-3 h-3 text-[var(--cu-text-muted)] absolute start-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  dir="auto"
                  value={filters.searchQuery}
                  onChange={(e) => onChangeFilters({ searchQuery: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && !filters.searchQuery) setSearchOpen(false);
                  }}
                  onBlur={() => {
                    if (!filters.searchQuery) setSearchOpen(false);
                  }}
                  placeholder={isRtl ? 'بحث...' : 'Search...'}
                  className="w-full h-9 md:h-7 ps-7 pe-6 py-0 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-[12px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChangeFilters({ searchQuery: '' });
                    setSearchOpen(false);
                  }}
                  aria-label={isRtl ? 'إغلاق البحث' : 'Close search'}
                  className="w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] absolute end-1 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={openSearch}
                title={isRtl ? 'بحث' : 'Search'}
                aria-label={isRtl ? 'بحث' : 'Search'}
                className="min-w-11 min-h-11 md:min-w-7 md:min-h-7 md:w-7 md:h-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center justify-center cursor-pointer transition-colors"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            )}

            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="min-h-11 md:min-h-7 md:h-7 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span className="hidden sm:inline">{isRtl ? 'تخصيص' : 'Customize'}</span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-60 p-3 space-y-2">
                <span className="block text-xs font-extrabold text-[var(--cu-text-primary)] pb-1 border-b border-[var(--cu-border)]">
                  {isRtl ? 'حقول كارت اللوحة' : 'Board card fields'}
                </span>
                {CARD_FIELD_TOGGLES.map((item) => {
                  const checked = boardCardFields[item.key];
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-2 py-0.5 text-xs"
                    >
                      <span className="font-semibold text-[var(--cu-text-secondary)]">
                        {isRtl ? item.labelAr : item.labelEn}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        onClick={() => onChangeBoardCardFields({ [item.key]: !checked })}
                        className={`w-9 h-5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center ${
                          checked
                            ? 'bg-[var(--cu-accent)] justify-end'
                            : 'bg-[var(--cu-border-strong)] justify-start'
                        }`}
                      >
                        <span className="w-4 h-4 rounded-full bg-white shadow-xs block" />
                      </button>
                    </div>
                  );
                })}
              </PopoverContent>
            </Popover>

            {!sharedBanner && (
              <button
                type="button"
                onClick={onOpenNewTask}
                className="min-h-11 md:min-h-7 md:h-7 px-3 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>{isRtl ? 'مهمة' : 'Add Task'}</span>
              </button>
            )}
          </div>
        </div>
      )}
      {/* Mobile Space Actions Bottom Sheet */}
      <ResponsiveOverlay
        open={mobileMenuOpen}
        onOpenChange={setMobileMenuOpen}
        dir={dir}
        kind="details"
        title={mobileActiveTitle}
        bodyClassName="py-3"
      >
        <div className="space-y-1">
          {activeProject && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenProjectHub(activeProject);
              }}
              className="w-full min-h-11 px-3 rounded-md flex items-center gap-2.5 text-sm font-semibold text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 cursor-pointer"
            >
              <Zap className="w-4 h-4" />
              <span>{isRtl ? 'لوحة المشروع (Project Hub)' : 'Project Hub'}</span>
            </button>
          )}
          {!sharedBanner?.readOnly && onOpenQuickCapture && (
            <button
              type="button"
              onClick={onOpenQuickCapture}
              className="h-9 w-9 md:w-auto md:h-7 md:px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center justify-center gap-1 cursor-pointer transition-colors shrink-0"
              title={isRtl ? 'تفريغ سريع (Shift+N)' : 'Quick Capture (Shift+N)'}
              aria-label={isRtl ? 'تفريغ سريع' : 'Quick Capture'}
            >
              <PenLine className="w-3.5 h-3.5 md:w-3 md:h-3" />
              <span className="hidden lg:inline">{isRtl ? 'تفريغ سريع' : 'Capture'}</span>
            </button>
          )}
          {!sharedBanner && onOpenShare && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenShare();
              }}
              className="w-full min-h-11 px-3 rounded-md flex items-center gap-2.5 text-sm font-semibold text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
            >
              <Users className="w-4 h-4 text-[var(--cu-accent)]" />
              <span>{isRtl ? 'المشاركة والصلاحيات' : 'Sharing & Permissions'}</span>
            </button>
          )}
          {onToggleDir && (
            <button
              type="button"
              onClick={() => {
                onToggleDir();
                setMobileMenuOpen(false);
              }}
              className="w-full min-h-11 px-3 rounded-md flex items-center justify-between text-sm font-semibold text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
            >
              <span>{isRtl ? 'اتجاه الواجهة' : 'Layout direction'}</span>
              <span className="px-2 py-0.5 rounded-sm bg-[var(--cu-bg-column)] border border-[var(--cu-border)] font-mono text-xs">
                {dir === 'ltr' ? 'LTR' : 'RTL'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              if (user) void triggerSync();
              else openAuthModal();
            }}
            className="w-full min-h-11 px-3 rounded-md flex items-center gap-2.5 text-sm font-semibold text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
          >
            <Cloud className={cn('w-4 h-4', user ? 'text-emerald-500' : 'text-[var(--cu-text-muted)]')} />
            <span>{user ? (isRtl ? 'مزامنة السحابة الآن' : 'Sync now') : (isRtl ? 'تسجيل الدخول للمزامنة' : 'Sign in to sync')}</span>
          </button>
          <div className="my-1 h-px bg-[var(--cu-border)]" />
          {onChangeWorkTheme && (
            <div className="px-2 py-1.5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--cu-text-muted)]">
                <Palette className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
                <span>{isRtl ? 'ثيم مساحة العمل' : 'Workspace theme'}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {WORK_THEMES.map((preset) => {
                  const active = workTheme === preset.id;
                  const isDark = theme === 'dark';
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onChangeWorkTheme(preset.id)}
                      className={cn(
                        'min-h-11 px-2 py-1.5 rounded-lg border flex items-center gap-2 text-[11px] font-semibold cursor-pointer',
                        active
                          ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-text-primary)]'
                          : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)]'
                      )}
                    >
                      <span
                        className="w-5 h-5 rounded-md border shrink-0 flex overflow-hidden"
                        style={{
                          backgroundColor: isDark ? preset.darkPreviewBg : preset.previewBg,
                          borderColor: isDark ? 'rgba(255,255,255,0.15)' : preset.previewBorder,
                        }}
                      >
                        <span className="w-2 h-full" style={{ backgroundColor: preset.swatch }} />
                      </span>
                      <span className="truncate">{isRtl ? preset.nameAr : preset.nameEn}</span>
                    </button>
                  );
                })}
              </div>

              {onChangeWorkAtmosphere && (
                <div className="space-y-1.5 pt-2 border-t border-[var(--cu-border)]">
                  <div className="text-[11px] font-bold text-[var(--cu-text-muted)]">
                    {isRtl ? 'مؤثرات الحواف والمواسم' : 'Ambient Edge Effects'}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {WORK_ATMOSPHERES.map((atmo) => {
                      const active = workAtmosphere === atmo.id;
                      return (
                        <button
                          key={atmo.id}
                          type="button"
                          onClick={() => onChangeWorkAtmosphere(atmo.id)}
                          className={cn(
                            'min-h-10 px-1.5 rounded-md border flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer',
                            active
                              ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                              : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)]'
                          )}
                        >
                          <span style={{ color: active ? 'var(--cu-accent)' : atmo.accentHint }}>
                            {renderAtmosphereIcon(atmo.id, 'w-3.5 h-3.5')}
                          </span>
                          <span className="truncate max-w-full">{isRtl ? atmo.nameAr.split(' ')[0] : atmo.nameEn.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="my-1 h-px bg-[var(--cu-border)]" />
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              safeNavigate('/spaces');
            }}
            className="w-full min-h-11 px-3 rounded-md flex items-center gap-2.5 text-sm font-semibold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
          >
            <LayoutGrid className="w-4 h-4" />
            <span>{isRtl ? 'العودة لكل المساحات' : 'All Spaces'}</span>
          </button>
        </div>
      </ResponsiveOverlay>

      {/* Mobile Board Filter Bottom Sheet */}
      <ResponsiveOverlay
        open={mobileBoardFilterOpen}
        onOpenChange={setMobileBoardFilterOpen}
        dir={dir}
        kind="details"
        title={isRtl ? 'فلترة اللوحة' : 'Filter Board'}
        bodyClassName="py-3"
      >
        <WorkFilterBuilderBody
          dir={dir}
          filters={filters}
          onChangeFilters={onChangeFilters}
          onClearFilters={clearAllFilters}
          statusList={statusList}
          customFields={customFields}
          availableTags={availableTags}
          assigneeOptions={assigneeOptions}
        />
      </ResponsiveOverlay>

      {/* Mobile Board Options Bottom Sheet */}
      <ResponsiveOverlay
        open={mobileBoardOptionsOpen}
        onOpenChange={setMobileBoardOptionsOpen}
        dir={dir}
        kind="details"
        title={isRtl ? 'خيارات اللوحة' : 'Board Options'}
        bodyClassName="py-3"
      >
        <div className="space-y-3 text-xs">
          <div className="space-y-1.5">
            <span className="block text-[10.5px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
              {isRtl ? 'تجميع الأعمدة حسب' : 'Group by'}
            </span>
            <WorkCompactSelect
              dir={dir}
              value={boardGroupBy}
              onChange={(val) => onChangeBoardGroupBy(val as WorkBoardGroupBy)}
              options={(isRtl ? BOARD_GROUP_OPTIONS_AR : BOARD_GROUP_OPTIONS_EN).filter((opt) =>
                getAllowedBoardGroupBy(scope).includes(opt.value as WorkBoardGroupBy)
              )}
              searchable={false}
              className="h-10 px-3 text-xs font-semibold w-full"
              ariaLabel={isRtl ? 'تجميع البورد حسب' : 'Group board by'}
            />
          </div>
          <div className="space-y-1.5 border-t border-[var(--cu-border)] pt-2.5">
            <button
              type="button"
              onClick={onToggleBoardExpandSubtasks}
              className="w-full min-h-11 px-2.5 rounded-md border border-[var(--cu-border)] flex items-center justify-between cursor-pointer"
            >
              <span className="font-semibold">{isRtl ? 'توسيع المهام الفرعية' : 'Expand subtasks'}</span>
              <span className={cn('text-xs font-bold', boardExpandSubtasks ? 'text-[var(--cu-accent)]' : 'text-[var(--cu-text-muted)]')}>
                {boardExpandSubtasks ? (isRtl ? 'مفعّل' : 'On') : (isRtl ? 'مغلق' : 'Off')}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onChangeFilters({ showCompleted: !filters.showCompleted })}
              className="w-full min-h-11 px-2.5 rounded-md border border-[var(--cu-border)] flex items-center justify-between cursor-pointer"
            >
              <span className="font-semibold">{isRtl ? 'إظهار المهام المنجزة' : 'Show closed tasks'}</span>
              <span className={cn('text-xs font-bold', filters.showCompleted ? 'text-[var(--cu-status-done)]' : 'text-[var(--cu-text-muted)]')}>
                {filters.showCompleted ? (isRtl ? 'مفعّل' : 'On') : (isRtl ? 'مخفي' : 'Off')}
              </span>
            </button>
            {onToggleExecutionQueue && (
              <button
                type="button"
                onClick={() => {
                  onToggleExecutionQueue();
                  setMobileBoardOptionsOpen(false);
                }}
                className="w-full min-h-11 px-2.5 rounded-md border border-[var(--cu-border)] flex items-center justify-between cursor-pointer"
              >
                <span className="font-semibold flex items-center gap-1.5">
                  <ListOrdered className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
                  <span>{isRtl ? 'ترتيب التنفيذ' : 'Execution Queue'}</span>
                </span>
                <span className={cn('text-xs font-bold', showExecutionQueue ? 'text-[var(--cu-accent)]' : 'text-[var(--cu-text-muted)]')}>
                  {showExecutionQueue ? (isRtl ? 'مفتوح' : 'Open') : (isRtl ? 'مغلق' : 'Closed')}
                </span>
              </button>
            )}
          </div>
          <div className="space-y-1.5 border-t border-[var(--cu-border)] pt-2.5">
            <span className="block text-[10.5px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
              {isRtl ? 'حقول كارت اللوحة' : 'Card fields'}
            </span>
            {CARD_FIELD_TOGGLES.map((item) => {
              const checked = boardCardFields[item.key];
              return (
                <div key={item.key} className="flex items-center justify-between min-h-10 px-1">
                  <span className="font-semibold text-[var(--cu-text-secondary)]">
                    {isRtl ? item.labelAr : item.labelEn}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    onClick={() => onChangeBoardCardFields({ [item.key]: !checked })}
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center ${
                      checked
                        ? 'bg-[var(--cu-accent)] justify-end'
                        : 'bg-[var(--cu-border-strong)] justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-xs block" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </ResponsiveOverlay>
      {/* Mobile Account Bottom Sheet */}
      {isMobile && (
        <ResponsiveOverlay
          open={accountMenuOpen}
          onOpenChange={setAccountMenuOpen}
          dir={dir}
          kind="details"
          title={isRtl ? 'حساب المستخدم' : 'Account'}
          bodyClassName="py-3"
        >
          {accountMenuBody}
        </ResponsiveOverlay>
      )}
    </header>
  );
});
WorkWorkspaceHeader.displayName = 'WorkWorkspaceHeader';
