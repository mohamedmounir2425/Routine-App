import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  ArchiveRestore,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Folder,
  FolderPlus,
  Hash,
  Layers,
  Link2,
  List,
  Lock,
  Palette,
  Pencil,
  Plus,
  Repeat2,
  Search,
  Settings,
  SlidersHorizontal,
  Star,
  Tag,
  Trash2,
  Users,
  Zap,
} from 'lucide-react';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { cn } from '../../../lib/utils';
import type { LifeProject, WorkFolder, Workstream } from '../../../types';
import { CLICKUP_STATUSES, WORKSTREAM_SWATCHES } from '../design/clickupTokens';
import {
  WORK_ICON_CATALOG,
  WORK_ICON_CATEGORIES,
  WorkEntityIcon,
  resolveWorkIconEntry,
  type WorkIconCategory,
} from '../design/workIconRegistry';
import type { WorkTransferDestination } from '../sharing/workTransferService';
import { useWorkPopoverDismiss } from './useWorkPopoverDismiss';
import { WorkMenuTriggerContext } from './workMenuTriggerContext';
import { getContrastInkClass } from './workStatusConfig';
import { WORK_LOCAL_TEMPLATES, type FavoritePinPlacement, type WorkLocalTemplate } from './workSidebarPrefs';

export interface MenuAnchorPosition {
  x: number;
  y: number;
}

interface FloatingMenuProps {
  dir?: 'ltr' | 'rtl';
  position: MenuAnchorPosition;
  width?: number;
  title?: string;
  onClose: () => void;
  onPointerMove?: () => void;
  children: React.ReactNode;
}

interface FloatingMenuCtx {
  dir: 'ltr' | 'rtl';
  menuRef: React.RefObject<HTMLDivElement | null>;
  registerFlyout: (el: HTMLElement | null) => void;
}

const FloatingMenuContext = React.createContext<FloatingMenuCtx | null>(null);

const CascadingFlyout: React.FC<{
  anchorEl: HTMLElement | null;
  width?: number;
  children: React.ReactNode;
}> = ({ anchorEl, width = 232, children }) => {
  const ctx = React.useContext(FloatingMenuContext);
  const flyoutRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({
    left: -9999,
    top: -9999,
  });

  const updateCoords = useCallback(() => {
    if (!ctx || !anchorEl) return;
    const parentEl = ctx.menuRef.current;
    const flyEl = flyoutRef.current;
    if (!parentEl || !flyEl || typeof window === 'undefined') return;
    const pLeft = parseFloat(parentEl.style.left);
    const pRect = parentEl.getBoundingClientRect();
    const parentLeft = Number.isFinite(pLeft) ? pLeft : pRect.left;
    const parentWidth = parentEl.offsetWidth || pRect.width;
    const parentRight = parentLeft + parentWidth;
    const aRect = anchorEl.getBoundingClientRect();
    const actualW = Math.max(flyEl.offsetWidth, width);
    const actualH = flyEl.offsetHeight;
    const pad = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = ctx.dir === 'ltr' ? parentRight + 4 : parentLeft - actualW - 4;
    if (ctx.dir === 'ltr' && left + actualW > vw - pad) {
      left = Math.max(pad, parentLeft - actualW - 4);
    } else if (ctx.dir === 'rtl' && left < pad) {
      left = Math.min(vw - actualW - pad, parentRight + 4);
    }
    const top = Math.max(pad, Math.min(aRect.top - 6, vh - actualH - pad));
    setCoords((prev) => (prev.left === left && prev.top === top ? prev : { left, top }));
  }, [ctx, anchorEl, width]);

  useLayoutEffect(() => {
    if (!ctx || !anchorEl) return;
    ctx.registerFlyout(flyoutRef.current);
    updateCoords();
    return () => {
      ctx.registerFlyout(null);
    };
  }, [ctx, anchorEl, updateCoords, children]);

  useEffect(() => {
    const el = flyoutRef.current;
    if (!el || typeof window === 'undefined') return;
    const onResize = () => updateCoords();
    window.addEventListener('resize', onResize);
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => updateCoords()) : null;
    observer?.observe(el);
    return () => {
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
    };
  }, [updateCoords]);

  if (typeof document === 'undefined' || !anchorEl || !ctx) return null;

  return createPortal(
    <div
      ref={flyoutRef}
      dir={ctx.dir}
      data-work-floating-menu="true"
      data-work-popover="true"
      style={{ left: coords.left, top: coords.top, width }}
      className="fixed z-[calc(var(--z-popover)+1)] rounded-[var(--cu-radius-md)] border border-[var(--cu-border)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1.5 text-[12.5px] select-none max-h-[calc(100dvh-24px)] overflow-y-auto animate-in fade-in zoom-in-95 duration-100"
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </div>,
    document.body
  );
};

const FloatingMenu: React.FC<FloatingMenuProps> = ({
  dir = 'ltr',
  position,
  width = 256,
  title,
  onClose,
  onPointerMove,
  children,
}) => {
  const isMobile = useIsMobile();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const flyoutElRef = useRef<HTMLElement | null>(null);
  const triggerRef = React.useContext(WorkMenuTriggerContext);
  const [coords, setCoords] = useState<{ left: number; top: number }>(() => ({
    left: position.x,
    top: position.y,
  }));

  const registerFlyout = useCallback((el: HTMLElement | null) => {
    flyoutElRef.current = el;
  }, []);

  const menuCtx = useMemo<FloatingMenuCtx>(
    () => ({ dir, menuRef, registerFlyout }),
    [dir, registerFlyout]
  );

  const clampPosition = useCallback(() => {
    const el = menuRef.current;
    if (!el || typeof window === 'undefined') return;
    const pad = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Use unscaled offsetWidth/offsetHeight so initial zoom-in-95 animation doesn't under-measure height and clip the bottom
    const actualWidth = Math.max(el.offsetWidth, width);
    const actualHeight = el.offsetHeight;
    const clampedLeft = Math.max(pad, Math.min(position.x, vw - actualWidth - pad));
    const clampedTop = Math.max(pad, Math.min(position.y, vh - actualHeight - pad));
    setCoords((prev) =>
      prev.left === clampedLeft && prev.top === clampedTop
        ? prev
        : { left: clampedLeft, top: clampedTop }
    );
  }, [position.x, position.y, width]);

  useLayoutEffect(() => {
    if (!isMobile) clampPosition();
  }, [isMobile, clampPosition]);

  useEffect(() => {
    if (isMobile) return;
    const el = menuRef.current;
    if (!el || typeof window === 'undefined') return;
    const onResize = () => clampPosition();
    window.addEventListener('resize', onResize);
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => clampPosition()) : null;
    observer?.observe(el);
    return () => {
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
    };
  }, [isMobile, clampPosition]);

  useWorkPopoverDismiss(
    !isMobile,
    onClose,
    triggerRef ? [menuRef, flyoutElRef, triggerRef] : [menuRef, flyoutElRef]
  );

  if (isMobile) {
    return (
      <ResponsiveOverlay
        open
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        dir={dir}
        kind="details"
        title={title || (dir === 'rtl' ? 'خيارات' : 'Options')}
        bodyClassName="py-3"
      >
        <div className="space-y-0.5 text-sm">{children}</div>
      </ResponsiveOverlay>
    );
  }

  if (typeof document === 'undefined') return null;

  return createPortal(
    <FloatingMenuContext.Provider value={menuCtx}>
      <div
        ref={menuRef}
        dir={dir}
        data-work-floating-menu="true"
        data-work-popover="true"
        style={{ left: coords.left, top: coords.top, width }}
        className="fixed z-[var(--z-popover)] rounded-[var(--cu-radius-md)] border border-[var(--cu-border)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1.5 text-[12.5px] select-none max-h-[calc(100dvh-24px)] overflow-y-auto animate-in fade-in zoom-in-95 duration-100"
        onClick={(e) => e.stopPropagation()}
        onPointerMove={onPointerMove}
        onContextMenu={(e) => e.preventDefault()}
      >
        {children}
      </div>
    </FloatingMenuContext.Provider>,
    document.body
  );
};

const MenuDivider: React.FC = () => (
  <div className="my-1.5 mx-1 h-px bg-[var(--cu-border)]" role="separator" />
);

const SubViewHeader: React.FC<{
  dir: 'ltr' | 'rtl';
  label: string;
  onBack: () => void;
}> = ({ dir, label, onBack }) => (
  <button
    type="button"
    onClick={onBack}
    className="w-full min-h-11 md:min-h-8 px-2 mb-1 rounded-[var(--cu-radius-sm)] flex items-center gap-1.5 text-xs font-bold text-[var(--cu-text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer border-b border-[var(--cu-border)] pb-1.5"
  >
    {dir === 'ltr' ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
    <span>{label}</span>
  </button>
);

const QuickActionStrip: React.FC<{
  dir: 'ltr' | 'rtl';
  onCopyLink: () => void;
  onCopyId: () => void;
  onOpenNewTab: () => void;
  onMouseEnter?: () => void;
}> = ({ dir, onCopyLink, onCopyId, onOpenNewTab, onMouseEnter }) => {
  const isRtl = dir === 'rtl';
  return (
    <div
      onMouseEnter={onMouseEnter}
      className="grid grid-cols-3 gap-1 p-1 mb-1 rounded-[var(--cu-radius-sm)] bg-[var(--cu-bg-app)] border border-[var(--cu-border)]"
    >
      <button
        type="button"
        onClick={onCopyLink}
        className="min-h-10 md:min-h-7 px-1 rounded-[var(--cu-radius-xs)] flex items-center justify-center gap-1 text-[11px] font-semibold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer transition-colors"
      >
        <Link2 className="w-3 h-3 shrink-0" strokeWidth={1.65} />
        <span className="truncate">{isRtl ? 'رابط' : 'Copy link'}</span>
      </button>
      <button
        type="button"
        onClick={onCopyId}
        className="min-h-10 md:min-h-7 px-1 rounded-[var(--cu-radius-xs)] flex items-center justify-center gap-1 text-[11px] font-semibold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer transition-colors border-x border-[var(--cu-border)]"
      >
        <Hash className="w-3 h-3 shrink-0" strokeWidth={1.65} />
        <span className="truncate">{isRtl ? 'معرّف' : 'Copy ID'}</span>
      </button>
      <button
        type="button"
        onClick={onOpenNewTab}
        className="min-h-10 md:min-h-7 px-1 rounded-[var(--cu-radius-xs)] flex items-center justify-center gap-1 text-[11px] font-semibold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer transition-colors"
      >
        <ExternalLink className="w-3 h-3 shrink-0" strokeWidth={1.65} />
        <span className="truncate">{isRtl ? 'تبويب جديد' : 'New tab'}</span>
      </button>
    </div>
  );
};

interface MenuItemProps {
  icon: React.ReactNode;
  label: string;
  sublabel?: string;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onMouseEnter?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  destructive?: boolean;
  trailing?: React.ReactNode;
  active?: boolean;
}

const MenuItem: React.FC<MenuItemProps> = ({
  icon,
  label,
  sublabel,
  onClick,
  onMouseEnter,
  destructive = false,
  trailing,
  active = false,
}) => (
  <button
    type="button"
    onClick={onClick}
    onMouseEnter={onMouseEnter}
    className={cn(
      'w-full px-2.5 rounded-[var(--cu-radius-sm)] flex items-center justify-between gap-2 text-start font-medium cursor-pointer transition-colors',
      sublabel ? 'min-h-12 md:min-h-10 py-1.5' : 'min-h-11 md:min-h-8 md:h-8',
      destructive
        ? 'text-danger-text hover:bg-danger-soft'
        : active
        ? 'bg-black/[0.05] dark:bg-white/[0.08] text-[var(--cu-text-primary)]'
        : 'text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
    )}
  >
    <span className="flex items-center gap-2 min-w-0">
      <span className={cn('shrink-0', destructive ? 'opacity-90' : 'text-[var(--cu-text-secondary)]')}>{icon}</span>
      <span className="min-w-0">
        <span dir="auto" className="block truncate">{label}</span>
        {sublabel && (
          <span className="block text-[10.5px] font-normal text-[var(--cu-text-muted)] leading-tight truncate">
            {sublabel}
          </span>
        )}
      </span>
    </span>
    {trailing && <span className="shrink-0 opacity-75">{trailing}</span>}
  </button>
);

const MenuToggleRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  checked: boolean;
  onToggle: () => void;
}> = ({ icon, label, checked, onToggle }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={onToggle}
    className="w-full min-h-11 md:min-h-8 md:h-8 px-2.5 rounded-[var(--cu-radius-sm)] flex items-center justify-between gap-2 text-start font-medium text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer transition-colors"
  >
    <span className="flex items-center gap-2 min-w-0">
      <span className="shrink-0 opacity-85">{icon}</span>
      <span className="truncate">{label}</span>
    </span>
    <span
      className={cn(
        'w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center',
        checked ? 'bg-[var(--cu-accent)] justify-end' : 'bg-[var(--cu-border-strong)] justify-start'
      )}
    >
      <span className="w-4 h-4 rounded-full bg-white shadow-xs block" />
    </span>
  </button>
);

const AppearancePanel: React.FC<{
  color?: string;
  icon?: string;
  showIcons?: boolean;
  onPickColor: (color: string) => void;
  onPickIcon?: (icon: string) => void;
}> = ({ color, icon, showIcons = true, onPickColor, onPickIcon }) => {
  const [iconQuery, setIconQuery] = useState('');
  const [iconCategory, setIconCategory] = useState<WorkIconCategory>('all');
  const filteredIcons = useMemo(() => {
    const q = iconQuery.trim().toLowerCase();
    return WORK_ICON_CATALOG.filter((entry) => {
      if (iconCategory !== 'all' && entry.category !== iconCategory) return false;
      if (!q) return true;
      return (
        entry.keywords.toLowerCase().includes(q) ||
        entry.label.toLowerCase().includes(q) ||
        entry.key.includes(q)
      );
    });
  }, [iconQuery, iconCategory]);

  return (
    <div className="p-1.5 space-y-2.5">
      <div className="flex items-center gap-2 flex-wrap">
        {WORKSTREAM_SWATCHES.map((swatch) => (
          <button
            key={swatch}
            type="button"
            onClick={() => onPickColor(swatch)}
            className={cn(
              'min-w-8 min-h-8 md:min-w-5 md:min-h-5 md:w-5 md:h-5 rounded-[var(--cu-radius-sm)] cursor-pointer transition-transform',
              color === swatch
                ? 'ring-2 ring-offset-1 ring-offset-[var(--cu-bg-elevated)] ring-[var(--cu-text-primary)] scale-105'
                : 'hover:scale-105'
            )}
            style={{ backgroundColor: swatch }}
            aria-label={swatch}
          />
        ))}
      </div>
      {showIcons && onPickIcon && (
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-3 h-3 text-[var(--cu-text-muted)] absolute start-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              dir="auto"
              value={iconQuery}
              onChange={(e) => setIconQuery(e.target.value)}
              placeholder="Filter icon..."
              className="w-full min-h-9 md:min-h-7 md:h-7 ps-7 pe-2 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/20"
            />
          </div>
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
            {WORK_ICON_CATEGORIES.map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setIconCategory(cat.key)}
                className={cn(
                  'px-1.5 py-0.5 rounded-[var(--cu-radius-xs)] text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors',
                  iconCategory === cat.key
                    ? 'bg-[var(--cu-accent)] text-white'
                    : 'bg-[var(--cu-bg-column)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                )}
              >
                {cat.labelEn}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-6 gap-1 max-h-40 overflow-y-auto pe-0.5">
            {filteredIcons.map((entry) => {
              const EntryIcon = entry.Icon;
              const active = resolveWorkIconEntry(icon)?.key === entry.key;
              return (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => onPickIcon(entry.key)}
                  title={entry.label}
                  aria-label={entry.label}
                  className={cn(
                    'min-w-9 min-h-9 md:min-w-7 md:min-h-7 md:w-7 md:h-7 rounded-[var(--cu-radius-sm)] flex items-center justify-center border cursor-pointer transition-colors',
                    active
                      ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                      : 'border-[var(--cu-border)] text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] hover:text-[var(--cu-text-primary)]'
                  )}
                >
                  <EntryIcon className="w-3.5 h-3.5" strokeWidth={1.9} />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

const FavoriteSubPanel: React.FC<{
  dir: 'ltr' | 'rtl';
  isFavorite: boolean;
  pinPlacement: FavoritePinPlacement;
  onToggleFavorite: () => void;
  onChangePlacement: (placement: FavoritePinPlacement) => void;
}> = ({ dir, isFavorite, pinPlacement, onToggleFavorite, onChangePlacement }) => {
  const isRtl = dir === 'rtl';
  return (
    <div className="p-0.5 space-y-1.5">
      <MenuItem
        icon={<Star className={cn('w-3.5 h-3.5', isFavorite && 'text-amber-400 fill-amber-400')} />}
        label={
          isFavorite
            ? isRtl
              ? 'إزالة من المفضلة'
              : 'Remove from Favorites'
            : isRtl
            ? 'إضافة للمفضلة'
            : 'Add to Favorites'
        }
        onClick={onToggleFavorite}
      />
      <div className="pt-1.5 border-t border-[var(--cu-border)] space-y-1">
        <span className="block px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
          {isRtl ? 'مكان التثبيت' : 'Pin position'}
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {(['sidebar', 'top'] as FavoritePinPlacement[]).map((place) => {
            const active = pinPlacement === place;
            return (
              <button
                key={place}
                type="button"
                onClick={() => onChangePlacement(place)}
                className={cn(
                  'min-h-10 md:min-h-8 rounded-md border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors',
                  active
                    ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-secondary)] hover:bg-black/[0.04]'
                )}
              >
                {active && <Check className="w-3 h-3" />}
                <span>{place === 'sidebar' ? (isRtl ? 'جانبي' : 'Sidebar') : isRtl ? 'أعلى' : 'Top'}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

const SharingButton: React.FC<{
  dir?: 'ltr' | 'rtl';
  onClick: () => void;
  onMouseEnter?: () => void;
}> = ({ dir = 'ltr', onClick, onMouseEnter }) => (
  <button
    type="button"
    onClick={onClick}
    onMouseEnter={onMouseEnter}
    data-preserve-white
    className="w-full min-h-11 md:min-h-8 md:h-8 mt-1.5 px-2.5 rounded-[var(--cu-radius-sm)] bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-xs"
  >
    <Users className="w-3.5 h-3.5" />
    <span>{dir === 'rtl' ? 'المشاركة والصلاحيات' : 'Sharing & Permissions'}</span>
  </button>
);

// ============================================================================
// 0. Sidebar "..." Options Menu
// ============================================================================
interface SidebarOptionsMenuProps {
  dir?: 'ltr' | 'rtl';
  position: MenuAnchorPosition;
  showAllSpaces: boolean;
  showArchived: boolean;
  onClose: () => void;
  onCreateSpace: () => void;
  onShareWorkspace?: () => void;
  onManageSpaces: () => void;
  onToggleShowAllSpaces: () => void;
  onToggleShowArchived: () => void;
}

export const SidebarOptionsMenu: React.FC<SidebarOptionsMenuProps> = ({
  dir = 'ltr',
  position,
  showAllSpaces,
  showArchived,
  onClose,
  onCreateSpace,
  onShareWorkspace,
  onManageSpaces,
  onToggleShowAllSpaces,
  onToggleShowArchived,
}) => {
  const isRtl = dir === 'rtl';
  return (
    <FloatingMenu
      dir={dir}
      position={position}
      width={236}
      title={isRtl ? 'خيارات المساحات' : 'Spaces options'}
      onClose={onClose}
    >
      <MenuItem
        icon={<Plus className="w-3.5 h-3.5" />}
        label={isRtl ? 'إنشاء مساحة' : 'Create Space'}
        onClick={() => {
          onCreateSpace();
          onClose();
        }}
      />
      {onShareWorkspace && (
        <MenuItem
          icon={<Users className="w-3.5 h-3.5" />}
          label={isRtl ? 'مشاركة مساحة العمل بالكامل' : 'Share Whole Workspace'}
          onClick={() => {
            onShareWorkspace();
            onClose();
          }}
        />
      )}
      <MenuItem
        icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
        label={isRtl ? 'إدارة المساحات' : 'Manage Spaces'}
        onClick={() => {
          onManageSpaces();
          onClose();
        }}
      />
      <MenuDivider />
      <MenuToggleRow
        icon={<Eye className="w-3.5 h-3.5" />}
        label={isRtl ? 'إظهار كل المساحات' : 'Show all Spaces'}
        checked={showAllSpaces}
        onToggle={onToggleShowAllSpaces}
      />
      <MenuToggleRow
        icon={<Archive className="w-3.5 h-3.5" />}
        label={isRtl ? 'إظهار المؤرشف' : 'Show archived'}
        checked={showArchived}
        onToggle={onToggleShowArchived}
      />
    </FloatingMenu>
  );
};

// ============================================================================
// 0b. Header "+" Global Quick Create Menu (Task, List, Space, Local Templates)
// ============================================================================
interface GlobalQuickCreateMenuProps {
  dir?: 'ltr' | 'rtl';
  position: MenuAnchorPosition;
  onClose: () => void;
  onCreateTask: () => void;
  onCreateList: () => void;
  onCreateSpace: () => void;
  onApplyTemplate: (template: WorkLocalTemplate) => void;
}

export const GlobalQuickCreateMenu: React.FC<GlobalQuickCreateMenuProps> = ({
  dir = 'ltr',
  position,
  onClose,
  onCreateTask,
  onCreateList,
  onCreateSpace,
  onApplyTemplate,
}) => {
  const isRtl = dir === 'rtl';
  const [showTemplates, setShowTemplates] = useState(false);

  return (
    <FloatingMenu
      dir={dir}
      position={position}
      width={272}
      title={isRtl ? 'إنشاء سريع' : 'Create'}
      onClose={onClose}
    >
      {showTemplates ? (
        <div className="space-y-0.5">
          <SubViewHeader
            dir={dir}
            label={isRtl ? 'قوالب سريعة' : 'Templates'}
            onBack={() => setShowTemplates(false)}
          />
          {WORK_LOCAL_TEMPLATES.map((tpl) => (
            <MenuItem
              key={tpl.id}
              icon={
                <span
                  className={`w-5 h-5 rounded flex items-center justify-center ${getContrastInkClass(tpl.color)}`}
                  style={{ backgroundColor: tpl.color }}
                >
                  <WorkEntityIcon icon={tpl.icon} className="w-3 h-3" />
                </span>
              }
              label={tpl.name}
              sublabel={tpl.description}
              trailing={
                <span className="text-[10px] font-bold uppercase text-[var(--cu-text-muted)]">
                  {tpl.kind}
                </span>
              }
              onClick={() => {
                onApplyTemplate(tpl);
                onClose();
              }}
            />
          ))}
        </div>
      ) : (
        <>
          <div className="px-2.5 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
            {isRtl ? 'إنشاء' : 'Create'}
          </div>
          <MenuItem
            icon={<CheckCircle2 className="w-4 h-4 text-[var(--cu-status-done)]" />}
            label={isRtl ? 'مهمة' : 'Task'}
            trailing={
              <span className="hidden md:inline text-[10px] font-mono text-[var(--cu-text-muted)]">
                Alt+T
              </span>
            }
            onClick={() => {
              onCreateTask();
              onClose();
            }}
          />
          <MenuItem
            icon={<List className="w-4 h-4 text-[var(--cu-accent)]" />}
            label={isRtl ? 'قائمة / مشروع' : 'List'}
            sublabel={isRtl ? 'تنظيم المهام والمشاريع' : 'Track tasks, projects & more'}
            onClick={() => {
              onCreateList();
              onClose();
            }}
          />
          <MenuItem
            icon={<Layers className="w-4 h-4 text-sky-500" />}
            label={isRtl ? 'مساحة' : 'Space'}
            sublabel={isRtl ? 'تنظيم العمل حسب الفريق أو المجال' : 'Organize work by team or client'}
            onClick={() => {
              onCreateSpace();
              onClose();
            }}
          />
          <MenuDivider />
          <button
            type="button"
            onClick={() => setShowTemplates(true)}
            className="w-full min-h-11 md:min-h-8 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--cu-text-primary)] cursor-pointer transition-colors"
          >
            <Zap className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
            <span>{isRtl ? 'استخدام قالب جاهز' : 'Templates'}</span>
          </button>
        </>
      )}
    </FloatingMenu>
  );
};

// ============================================================================
// 1. Space (Workstream) Context Menu
// ============================================================================
interface SpaceContextMenuProps {
  dir?: 'ltr' | 'rtl';
  workstream: Workstream;
  availableTags: string[];
  isHidden: boolean;
  pinPlacement: FavoritePinPlacement;
  position: MenuAnchorPosition;
  onClose: () => void;
  onToggleFavorite: () => void;
  onChangeFavoritePlacement: (placement: FavoritePinPlacement) => void;
  onStartRename: () => void;
  onCopyLink: () => void;
  onCopyId: () => void;
  onOpenNewTab: () => void;
  onCreateProject: () => void;
  onCreateFolder?: () => void;
  onCreateTask: () => void;
  onQuickAppearance: (patch: { color?: string; icon?: string }) => void;
  onEditStatuses?: () => void;
  onFilterByTag: (tag: string) => void;
  onEdit: () => void;
  onToggleHide: () => void;
  onDuplicate: () => void;
  onToggleArchive: () => void;
  onRequestDelete: () => void;
  onOpenShare?: () => void;
}

export const SpaceContextMenu: React.FC<SpaceContextMenuProps> = ({
  dir = 'ltr',
  workstream,
  availableTags,
  isHidden,
  pinPlacement,
  position,
  onClose,
  onToggleFavorite,
  onChangeFavoritePlacement,
  onStartRename,
  onCopyLink,
  onCopyId,
  onOpenNewTab,
  onCreateProject,
  onCreateFolder,
  onCreateTask,
  onQuickAppearance,
  onEditStatuses,
  onFilterByTag,
  onEdit,
  onToggleHide,
  onDuplicate,
  onToggleArchive,
  onRequestDelete,
  onOpenShare,
}) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [expanded, setExpanded] = useState<
    'favorite' | 'create' | 'appearance' | 'statuses' | 'tags' | null
  >(null);
  const [flyoutAnchor, setFlyoutAnchor] = useState<HTMLElement | null>(null);
  const pointerMovedRef = useRef(false);

  useEffect(() => {
    pointerMovedRef.current = false;
    setExpanded(null);
    setFlyoutAnchor(null);
  }, [workstream.id, position.x, position.y]);

  const closeSubmenu = useCallback(() => {
    if (!isMobile) {
      setExpanded(null);
      setFlyoutAnchor(null);
    }
  }, [isMobile]);

  const openSubmenu = (
    key: 'favorite' | 'create' | 'appearance' | 'statuses' | 'tags',
    el: HTMLElement
  ) => {
    setExpanded(key);
    setFlyoutAnchor(el);
  };

  const renderTrailingChevron = () =>
    dir === 'ltr' ? (
      <ChevronRight className="w-3.5 h-3.5" />
    ) : (
      <ChevronLeft className="w-3.5 h-3.5" />
    );

  const subContent =
    expanded === 'favorite' ? (
      <FavoriteSubPanel
        dir={dir}
        isFavorite={Boolean(workstream.isFavorite)}
        pinPlacement={pinPlacement}
        onToggleFavorite={() => {
          onToggleFavorite();
          if (!workstream.isFavorite) onClose();
        }}
        onChangePlacement={onChangeFavoritePlacement}
      />
    ) : expanded === 'create' ? (
      <div className="space-y-0.5">
        <MenuItem
          icon={<List className="w-3.5 h-3.5 text-[var(--cu-accent)]" />}
          label={isRtl ? 'قائمة / مشروع' : 'List'}
          onClick={() => {
            onCreateProject();
            onClose();
          }}
        />
        {onCreateFolder && (
          <MenuItem
            icon={<Folder className="w-3.5 h-3.5 text-[var(--cu-accent)]" />}
            label={isRtl ? 'مجلد (Folder)' : 'Folder'}
            onClick={() => {
              onCreateFolder();
              onClose();
            }}
          />
        )}
        <MenuItem
          icon={<CheckCircle2 className="w-3.5 h-3.5 text-[var(--cu-status-done)]" />}
          label={isRtl ? 'مهمة' : 'Task'}
          onClick={() => {
            onCreateTask();
            onClose();
          }}
        />
      </div>
    ) : expanded === 'appearance' ? (
      <AppearancePanel
        color={workstream.color}
        icon={workstream.icon}
        onPickColor={(color) => onQuickAppearance({ color })}
        onPickIcon={(icon) => onQuickAppearance({ icon })}
      />
    ) : expanded === 'statuses' ? (
      <div className="p-1 space-y-1">
        <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
          {isRtl ? 'الحالات القياسية (5)' : 'Standard statuses (5)'}
        </div>
        {CLICKUP_STATUSES.map((s) => (
          <div key={s.key} className="h-7 px-1.5 flex items-center gap-2 text-xs">
            <Circle className="w-3 h-3 shrink-0" style={{ color: s.color, fill: s.color }} />
            <span className="font-medium text-[var(--cu-text-primary)] truncate">
              {isRtl ? s.labelAr : s.labelEn}
            </span>
          </div>
        ))}
      </div>
    ) : expanded === 'tags' ? (
      <div className="space-y-0.5 max-h-56 overflow-y-auto">
        {availableTags.length === 0 ? (
          <div className="py-3 text-center text-[11px] text-[var(--cu-text-muted)]">
            {isRtl ? 'لا توجد وسوم في هذه المساحة' : 'No tags in this Space'}
          </div>
        ) : (
          availableTags.map((tag) => (
            <MenuItem
              key={tag}
              icon={<Tag className="w-3 h-3" />}
              label={`#${tag}`}
              onClick={() => {
                onFilterByTag(tag);
                onClose();
              }}
            />
          ))
        )}
      </div>
    ) : null;

  if (isMobile && expanded) {
    return (
      <FloatingMenu dir={dir} position={position} width={256} title={workstream.name} onClose={onClose}>
        <SubViewHeader
          dir={dir}
          label={isRtl ? 'رجوع' : 'Back'}
          onBack={() => setExpanded(null)}
        />
        {subContent}
      </FloatingMenu>
    );
  }

  return (
    <FloatingMenu
      dir={dir}
      position={position}
      width={258}
      title={workstream.name}
      onClose={onClose}
      onPointerMove={() => {
        pointerMovedRef.current = true;
      }}
    >
      <QuickActionStrip
        dir={dir}
        onMouseEnter={closeSubmenu}
        onCopyLink={() => {
          onCopyLink();
          onClose();
        }}
        onCopyId={() => {
          onCopyId();
          onClose();
        }}
        onOpenNewTab={() => {
          onOpenNewTab();
          onClose();
        }}
      />

      <MenuItem
        icon={
          <Star
            className={cn('w-3.5 h-3.5', workstream.isFavorite && 'text-amber-400 fill-amber-400')}
          />
        }
        label={workstream.isFavorite ? (isRtl ? 'المفضلة (مفعّل)' : 'Favorite (Pinned)') : isRtl ? 'تفضيل المساحة' : 'Favorite'}
        active={expanded === 'favorite'}
        trailing={renderTrailingChevron()}
        onMouseEnter={(e) => {
          if (!isMobile && pointerMovedRef.current) openSubmenu('favorite', e.currentTarget);
        }}
        onClick={(e) =>
          expanded === 'favorite' ? setExpanded(null) : openSubmenu('favorite', e.currentTarget)
        }
      />

      <MenuItem
        icon={<Pencil className="w-3.5 h-3.5" />}
        label={isRtl ? 'إعادة تسمية' : 'Rename'}
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onStartRename();
          onClose();
        }}
      />

      <MenuDivider />

      <MenuItem
        icon={<Plus className="w-3.5 h-3.5" />}
        label={isRtl ? 'إنشاء جديد' : 'Create new'}
        active={expanded === 'create'}
        trailing={renderTrailingChevron()}
        onMouseEnter={(e) => {
          if (!isMobile && pointerMovedRef.current) openSubmenu('create', e.currentTarget);
        }}
        onClick={(e) =>
          expanded === 'create' ? setExpanded(null) : openSubmenu('create', e.currentTarget)
        }
      />

      <MenuItem
        icon={<Palette className="w-3.5 h-3.5" />}
        label={isRtl ? 'اللون والأيقونة' : 'Color & Icon'}
        active={expanded === 'appearance'}
        trailing={
          <span className="inline-flex items-center gap-1">
            <span
              className="w-3.5 h-3.5 rounded-sm border border-black/15 dark:border-white/20 inline-block"
              style={{ backgroundColor: workstream.color }}
            />
            {renderTrailingChevron()}
          </span>
        }
        onMouseEnter={(e) => {
          if (!isMobile && pointerMovedRef.current) openSubmenu('appearance', e.currentTarget);
        }}
        onClick={(e) =>
          expanded === 'appearance' ? setExpanded(null) : openSubmenu('appearance', e.currentTarget)
        }
      />

      <MenuItem
        icon={<Circle className="w-3.5 h-3.5" />}
        label={isRtl ? 'حالات المهام' : 'Task statuses'}
        active={expanded === 'statuses'}
        trailing={onEditStatuses ? undefined : renderTrailingChevron()}
        onMouseEnter={(e) => {
          if (isMobile) return;
          if (!onEditStatuses) {
            if (pointerMovedRef.current) openSubmenu('statuses', e.currentTarget);
          } else {
            closeSubmenu();
          }
        }}
        onClick={(e) => {
          if (onEditStatuses) {
            onEditStatuses();
            onClose();
          } else if (expanded === 'statuses') {
            setExpanded(null);
          } else {
            openSubmenu('statuses', e.currentTarget);
          }
        }}
      />

      <MenuItem
        icon={<Tag className="w-3.5 h-3.5" />}
        label={isRtl ? 'الوسوم' : 'Tags'}
        active={expanded === 'tags'}
        trailing={
          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[var(--cu-text-muted)]">
            {availableTags.length}
            {renderTrailingChevron()}
          </span>
        }
        onMouseEnter={(e) => {
          if (!isMobile && pointerMovedRef.current) openSubmenu('tags', e.currentTarget);
        }}
        onClick={(e) =>
          expanded === 'tags' ? setExpanded(null) : openSubmenu('tags', e.currentTarget)
        }
      />

      <MenuItem
        icon={<Settings className="w-3.5 h-3.5" />}
        label={isRtl ? 'إعدادات المساحة' : 'Edit Space settings'}
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onEdit();
          onClose();
        }}
      />

      <MenuDivider />

      <MenuItem
        icon={isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
        label={isHidden ? (isRtl ? 'إظهار المساحة' : 'Show Space') : isRtl ? 'إخفاء المساحة' : 'Hide Space'}
        sublabel={
          isHidden
            ? isRtl
              ? 'إعادتها للقائمة الجانبية'
              : 'Show this Space in your sidebar'
            : isRtl
            ? 'تحتفظ بالوصول ولن تظهر في القائمة'
            : "Retains access, won't show in sidebar"
        }
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onToggleHide();
          onClose();
        }}
      />

      <MenuItem
        icon={<Copy className="w-3.5 h-3.5" />}
        label={isRtl ? 'تكرار المساحة' : 'Duplicate'}
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onDuplicate();
          onClose();
        }}
      />
      <MenuItem
        icon={
          workstream.isArchived ? (
            <ArchiveRestore className="w-3.5 h-3.5" />
          ) : (
            <Archive className="w-3.5 h-3.5" />
          )
        }
        label={
          workstream.isArchived
            ? isRtl
              ? 'استعادة من الأرشيف'
              : 'Unarchive'
            : isRtl
            ? 'أرشفة'
            : 'Archive'
        }
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onToggleArchive();
          onClose();
        }}
      />
      <MenuItem
        icon={<Trash2 className="w-3.5 h-3.5" />}
        label={isRtl ? 'حذف المساحة' : 'Delete'}
        destructive
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onClose();
          onRequestDelete();
        }}
      />
      {onOpenShare && (
        <SharingButton
          dir={dir}
          onMouseEnter={closeSubmenu}
          onClick={() => {
            onOpenShare();
            onClose();
          }}
        />
      )}
      {!isMobile && expanded && subContent && (
        <CascadingFlyout anchorEl={flyoutAnchor}>{subContent}</CascadingFlyout>
      )}
    </FloatingMenu>
  );
};

// ============================================================================
// 1b. Folder Context Menu (Flat 1-Level Only)
// ============================================================================
interface FolderContextMenuProps {
  dir?: 'ltr' | 'rtl';
  folder: WorkFolder;
  workstreams: Workstream[];
  pinPlacement: FavoritePinPlacement;
  position: MenuAnchorPosition;
  onClose: () => void;
  onToggleFavorite: () => void;
  onChangeFavoritePlacement: (placement: FavoritePinPlacement) => void;
  onStartRename: () => void;
  onCopyLink: () => void;
  onCopyId: () => void;
  onOpenNewTab: () => void;
  onCreateProject: () => void;
  onQuickAppearance: (patch: { color?: string; icon?: string }) => void;
  onEditStatuses?: () => void;
  onMoveToWorkstream: (workstreamId: string) => void;
  sharedDestinations?: WorkTransferDestination[];
  onCrossSpaceTransfer?: (target: WorkTransferDestination) => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onToggleArchive: () => void;
  onRequestDelete: () => void;
  onOpenShare?: () => void;
}

export const FolderContextMenu: React.FC<FolderContextMenuProps> = ({
  dir = 'ltr',
  folder,
  workstreams,
  pinPlacement,
  position,
  onClose,
  onToggleFavorite,
  onChangeFavoritePlacement,
  onStartRename,
  onCopyLink,
  onCopyId,
  onOpenNewTab,
  onCreateProject,
  onQuickAppearance,
  onEditStatuses,
  onMoveToWorkstream,
  sharedDestinations = [],
  onCrossSpaceTransfer,
  onEdit,
  onDuplicate,
  onToggleArchive,
  onRequestDelete,
  onOpenShare,
}) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [expanded, setExpanded] = useState<'favorite' | 'appearance' | 'move' | null>(null);
  const [flyoutAnchor, setFlyoutAnchor] = useState<HTMLElement | null>(null);
  const [moveQuery, setMoveQuery] = useState('');
  const pointerMovedRef = useRef(false);

  useEffect(() => {
    pointerMovedRef.current = false;
    setExpanded(null);
    setFlyoutAnchor(null);
  }, [folder.id, position.x, position.y]);

  const closeSubmenu = useCallback(() => {
    if (!isMobile) {
      setExpanded(null);
      setFlyoutAnchor(null);
    }
  }, [isMobile]);

  const openSubmenu = (key: 'favorite' | 'appearance' | 'move', el: HTMLElement) => {
    setExpanded(key);
    setFlyoutAnchor(el);
  };

  const filteredSpaces = useMemo(() => {
    const q = moveQuery.trim().toLowerCase();
    if (!q) return workstreams;
    return workstreams.filter((ws) => ws.name.toLowerCase().includes(q));
  }, [workstreams, moveQuery]);

  const filteredSharedSpaces = useMemo(() => {
    const q = moveQuery.trim().toLowerCase();
    const list = sharedDestinations.filter((d) => d.isShared);
    if (!q) return list;
    return list.filter(
      (d) =>
        d.label.toLowerCase().includes(q) ||
        (d.sublabel?.toLowerCase().includes(q) ?? false) ||
        d.ownerName.toLowerCase().includes(q)
    );
  }, [sharedDestinations, moveQuery]);

  const renderTrailingChevron = () =>
    dir === 'ltr' ? (
      <ChevronRight className="w-3.5 h-3.5" />
    ) : (
      <ChevronLeft className="w-3.5 h-3.5" />
    );

  const subContent =
    expanded === 'favorite' ? (
      <FavoriteSubPanel
        dir={dir}
        isFavorite={Boolean(folder.isFavorite)}
        pinPlacement={pinPlacement}
        onToggleFavorite={() => {
          onToggleFavorite();
          if (!folder.isFavorite) onClose();
        }}
        onChangePlacement={onChangeFavoritePlacement}
      />
    ) : expanded === 'appearance' ? (
      <AppearancePanel
        color={folder.color}
        showIcons={false}
        onPickColor={(color) => onQuickAppearance({ color })}
      />
    ) : expanded === 'move' ? (
      <div className="p-0.5 space-y-1.5">
        <div className="relative">
          <Search className="w-3 h-3 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            dir="auto"
            value={moveQuery}
            onChange={(e) => setMoveQuery(e.target.value)}
            placeholder={isRtl ? 'ابحث عن مساحة...' : 'Search Spaces...'}
            className="w-full min-h-9 md:min-h-7 md:h-7 ps-7 pe-2 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/20"
          />
        </div>
        <div className="max-h-56 overflow-y-auto space-y-0.5">
          {filteredSpaces.map((ws) => {
            const isCurrent = folder.workstreamId === ws.id;
            return (
              <MenuItem
                key={ws.id}
                icon={
                  <span
                    className={`w-4 h-4 rounded text-[9px] flex items-center justify-center ${getContrastInkClass(ws.color)}`}
                    style={{ backgroundColor: ws.color }}
                  >
                    {ws.icon || ws.name.slice(0, 1)}
                  </span>
                }
                label={ws.name}
                active={isCurrent}
                trailing={isCurrent ? <Check className="w-3 h-3" /> : undefined}
                onClick={() => {
                  onMoveToWorkstream(ws.id);
                  onClose();
                }}
              />
            );
          })}
          {onCrossSpaceTransfer && filteredSharedSpaces.length > 0 && (
            <>
              <MenuDivider />
              <div className="px-2.5 pt-1 pb-0.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
                <Users className="w-2.5 h-2.5 text-[var(--cu-accent)]" />
                <span>{isRtl ? 'المساحات المشتركة (نقل/نسخ)' : 'Shared Spaces (Move/Copy)'}</span>
              </div>
              {filteredSharedSpaces.map((dest) => (
                <MenuItem
                  key={dest.key}
                  icon={
                    <span
                      className={`w-4 h-4 rounded text-[9px] flex items-center justify-center ${getContrastInkClass(dest.color)}`}
                      style={{ backgroundColor: dest.color }}
                    >
                      {dest.label.slice(0, 1)}
                    </span>
                  }
                  label={dest.label}
                  sublabel={dest.sublabel}
                  onClick={() => {
                    onCrossSpaceTransfer(dest);
                    onClose();
                  }}
                />
              ))}
            </>
          )}
        </div>
      </div>
    ) : null;

  if (isMobile && expanded) {
    return (
      <FloatingMenu dir={dir} position={position} width={256} title={folder.name} onClose={onClose}>
        <SubViewHeader dir={dir} label={isRtl ? 'رجوع' : 'Back'} onBack={() => setExpanded(null)} />
        {subContent}
      </FloatingMenu>
    );
  }

  return (
    <FloatingMenu
      dir={dir}
      position={position}
      width={256}
      title={folder.name}
      onClose={onClose}
      onPointerMove={() => {
        pointerMovedRef.current = true;
      }}
    >
      <QuickActionStrip
        dir={dir}
        onMouseEnter={closeSubmenu}
        onCopyLink={() => {
          onCopyLink();
          onClose();
        }}
        onCopyId={() => {
          onCopyId();
          onClose();
        }}
        onOpenNewTab={() => {
          onOpenNewTab();
          onClose();
        }}
      />

      <MenuItem
        icon={<Star className={cn('w-3.5 h-3.5', folder.isFavorite && 'text-amber-400 fill-amber-400')} />}
        label={folder.isFavorite ? (isRtl ? 'المفضلة (مفعّل)' : 'Favorite (Pinned)') : isRtl ? 'تفضيل المجلد' : 'Favorite'}
        active={expanded === 'favorite'}
        trailing={renderTrailingChevron()}
        onMouseEnter={(e) => {
          if (!isMobile && pointerMovedRef.current) openSubmenu('favorite', e.currentTarget);
        }}
        onClick={(e) =>
          expanded === 'favorite' ? setExpanded(null) : openSubmenu('favorite', e.currentTarget)
        }
      />

      <MenuItem
        icon={<Pencil className="w-3.5 h-3.5" />}
        label={isRtl ? 'إعادة تسمية' : 'Rename'}
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onStartRename();
          onClose();
        }}
      />

      <MenuDivider />

      <MenuItem
        icon={<List className="w-3.5 h-3.5 text-[var(--cu-accent)]" />}
        label={isRtl ? 'إنشاء قائمة (List)' : 'Create List'}
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onCreateProject();
          onClose();
        }}
      />
      <MenuItem
        icon={<Palette className="w-3.5 h-3.5" />}
        label={isRtl ? 'لون المجلد' : 'Folder color'}
        active={expanded === 'appearance'}
        trailing={
          <span className="inline-flex items-center gap-1">
            <span
              className="w-3.5 h-3.5 rounded-sm border border-black/15 dark:border-white/20 inline-block"
              style={{ backgroundColor: folder.color }}
            />
            {renderTrailingChevron()}
          </span>
        }
        onMouseEnter={(e) => {
          if (!isMobile && pointerMovedRef.current) openSubmenu('appearance', e.currentTarget);
        }}
        onClick={(e) =>
          expanded === 'appearance' ? setExpanded(null) : openSubmenu('appearance', e.currentTarget)
        }
      />

      <MenuItem
        icon={<Circle className="w-3.5 h-3.5" />}
        label={isRtl ? 'حالات المهام' : 'Task statuses'}
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onEditStatuses?.();
          onClose();
        }}
      />
      <MenuItem
        icon={<Repeat2 className="w-3.5 h-3.5" />}
        label={isRtl ? 'نقل إلى مساحة أخرى' : 'Move'}
        active={expanded === 'move'}
        trailing={renderTrailingChevron()}
        onMouseEnter={(e) => {
          if (!isMobile && pointerMovedRef.current) openSubmenu('move', e.currentTarget);
        }}
        onClick={(e) =>
          expanded === 'move' ? setExpanded(null) : openSubmenu('move', e.currentTarget)
        }
      />

      <MenuItem
        icon={folder.isPrivate ? <Lock className="w-3.5 h-3.5" /> : <Settings className="w-3.5 h-3.5" />}
        label={isRtl ? 'تعديل إعدادات المجلد' : 'Edit Folder'}
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onEdit();
          onClose();
        }}
      />

      <MenuDivider />

      <MenuItem
        icon={<Copy className="w-3.5 h-3.5" />}
        label={isRtl ? 'تكرار المجلد' : 'Duplicate'}
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onDuplicate();
          onClose();
        }}
      />
      <MenuItem
        icon={folder.isArchived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
        label={
          folder.isArchived
            ? isRtl
              ? 'استعادة من الأرشيف'
              : 'Unarchive'
            : isRtl
            ? 'أرشفة'
            : 'Archive'
        }
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onToggleArchive();
          onClose();
        }}
      />
      <MenuItem
        icon={<Trash2 className="w-3.5 h-3.5" />}
        label={isRtl ? 'حذف المجلد' : 'Delete'}
        destructive
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onClose();
          onRequestDelete();
        }}
      />
      {onOpenShare && (
        <SharingButton
          dir={dir}
          onMouseEnter={closeSubmenu}
          onClick={() => {
            onOpenShare();
            onClose();
          }}
        />
      )}
      {!isMobile && expanded && subContent && (
        <CascadingFlyout anchorEl={flyoutAnchor}>{subContent}</CascadingFlyout>
      )}
    </FloatingMenu>
  );
};

// ============================================================================
// 2. Project (List) Context Menu
// ============================================================================
interface ProjectContextMenuProps {
  dir?: 'ltr' | 'rtl';
  project: LifeProject;
  workstreams: Workstream[];
  folders?: WorkFolder[];
  pinPlacement: FavoritePinPlacement;
  position: MenuAnchorPosition;
  onClose: () => void;
  onToggleFavorite: () => void;
  onChangeFavoritePlacement: (placement: FavoritePinPlacement) => void;
  onStartRename: () => void;
  onCopyLink: () => void;
  onCopyId: () => void;
  onOpenNewTab: () => void;
  onOpenHub: () => void;
  onCreateTask: () => void;
  onQuickAppearance: (patch: { color?: string; icon?: string }) => void;
  onEditStatuses?: () => void;
  onMoveToLocation: (workstreamId: string | undefined, folderId: string | null) => void;
  sharedDestinations?: WorkTransferDestination[];
  onCrossSpaceTransfer?: (target: WorkTransferDestination) => void;
  onEdit: () => void;
  onDuplicate: (includeTasks: boolean) => void;
  onToggleArchive: () => void;
  onRequestDelete: () => void;
  onOpenShare?: () => void;
}

export const ProjectContextMenu: React.FC<ProjectContextMenuProps> = ({
  dir = 'ltr',
  project,
  workstreams,
  folders = [],
  pinPlacement,
  position,
  onClose,
  onToggleFavorite,
  onChangeFavoritePlacement,
  onStartRename,
  onCopyLink,
  onCopyId,
  onOpenNewTab,
  onOpenHub,
  onCreateTask,
  onQuickAppearance,
  onEditStatuses,
  onMoveToLocation,
  sharedDestinations = [],
  onCrossSpaceTransfer,
  onEdit,
  onDuplicate,
  onToggleArchive,
  onRequestDelete,
  onOpenShare,
}) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [expanded, setExpanded] = useState<'favorite' | 'appearance' | 'move' | 'duplicate' | null>(null);
  const [flyoutAnchor, setFlyoutAnchor] = useState<HTMLElement | null>(null);
  const [moveQuery, setMoveQuery] = useState('');
  const pointerMovedRef = useRef(false);

  useEffect(() => {
    pointerMovedRef.current = false;
    setExpanded(null);
    setFlyoutAnchor(null);
  }, [project.id, position.x, position.y]);

  const closeSubmenu = useCallback(() => {
    if (!isMobile) {
      setExpanded(null);
      setFlyoutAnchor(null);
    }
  }, [isMobile]);

  const openSubmenu = (
    key: 'favorite' | 'appearance' | 'move' | 'duplicate',
    el: HTMLElement
  ) => {
    setExpanded(key);
    setFlyoutAnchor(el);
  };

  const filteredDestinations = useMemo(() => {
    const q = moveQuery.trim().toLowerCase();
    const items: Array<{ key: string; workstreamId?: string; folderId: string | null; label: string; sublabel?: string; color: string; isFolder?: boolean }> = [];
    for (const ws of workstreams) {
      items.push({
        key: `ws:${ws.id}`,
        workstreamId: ws.id,
        folderId: null,
        label: ws.name,
        color: ws.color,
      });
      for (const fld of folders.filter((f) => f.workstreamId === ws.id)) {
        items.push({
          key: `fld:${fld.id}`,
          workstreamId: ws.id,
          folderId: fld.id,
          label: fld.name,
          sublabel: ws.name,
          color: fld.color,
          isFolder: true,
        });
      }
    }
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.sublabel?.toLowerCase().includes(q) ?? false)
    );
  }, [workstreams, folders, moveQuery]);

  const filteredSharedDestinations = useMemo(() => {
    const q = moveQuery.trim().toLowerCase();
    const list = sharedDestinations.filter((d) => d.isShared);
    if (!q) return list;
    return list.filter(
      (d) =>
        d.label.toLowerCase().includes(q) ||
        (d.sublabel?.toLowerCase().includes(q) ?? false) ||
        d.ownerName.toLowerCase().includes(q)
    );
  }, [sharedDestinations, moveQuery]);

  const renderTrailingChevron = () =>
    dir === 'ltr' ? (
      <ChevronRight className="w-3.5 h-3.5" />
    ) : (
      <ChevronLeft className="w-3.5 h-3.5" />
    );

  const subContent =
    expanded === 'favorite' ? (
      <FavoriteSubPanel
        dir={dir}
        isFavorite={Boolean(project.isFavorite)}
        pinPlacement={pinPlacement}
        onToggleFavorite={() => {
          onToggleFavorite();
          if (!project.isFavorite) onClose();
        }}
        onChangePlacement={onChangeFavoritePlacement}
      />
    ) : expanded === 'appearance' ? (
      <AppearancePanel
        color={project.color}
        icon={project.icon}
        onPickColor={(color) => onQuickAppearance({ color })}
        onPickIcon={(icon) => onQuickAppearance({ icon })}
      />
    ) : expanded === 'move' ? (
      <div className="p-0.5 space-y-1.5">
        <div className="relative">
          <Search className="w-3 h-3 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            dir="auto"
            value={moveQuery}
            onChange={(e) => setMoveQuery(e.target.value)}
            placeholder={isRtl ? 'ابحث عن مساحة أو مجلد...' : 'Search Spaces or Folders...'}
            className="w-full min-h-9 md:min-h-7 md:h-7 ps-7 pe-2 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/20"
          />
        </div>
        <div className="max-h-56 overflow-y-auto space-y-0.5">
          {filteredDestinations.map((dest) => {
            const isCurrent =
              project.workstreamId === dest.workstreamId &&
              (project.folderId ?? null) === dest.folderId;
            return (
              <MenuItem
                key={dest.key}
                icon={
                  dest.isFolder ? (
                    <Folder className="w-3.5 h-3.5" style={{ color: dest.color }} />
                  ) : (
                    <span
                      className={`w-4 h-4 rounded text-[9px] flex items-center justify-center ${getContrastInkClass(dest.color)}`}
                      style={{ backgroundColor: dest.color }}
                    >
                      {dest.label.slice(0, 1)}
                    </span>
                  )
                }
                label={dest.label}
                sublabel={dest.sublabel}
                active={isCurrent}
                trailing={isCurrent ? <Check className="w-3 h-3" /> : undefined}
                onClick={() => {
                  onMoveToLocation(dest.workstreamId, dest.folderId);
                  onClose();
                }}
              />
            );
          })}
          {!moveQuery && (
            <MenuItem
              icon={<FolderPlus className="w-3.5 h-3.5 opacity-60" />}
              label={isRtl ? 'بدون مساحة' : 'Unassigned'}
              active={!project.workstreamId}
              trailing={!project.workstreamId ? <Check className="w-3 h-3" /> : undefined}
              onClick={() => {
                onMoveToLocation(undefined, null);
                onClose();
              }}
            />
          )}
          {onCrossSpaceTransfer && filteredSharedDestinations.length > 0 && (
            <>
              <MenuDivider />
              <div className="px-2.5 pt-1 pb-0.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
                <Users className="w-2.5 h-2.5 text-[var(--cu-accent)]" />
                <span>{isRtl ? 'المساحات المشتركة (نقل/نسخ)' : 'Shared Spaces (Move/Copy)'}</span>
              </div>
              {filteredSharedDestinations.map((dest) => (
                <MenuItem
                  key={dest.key}
                  icon={
                    dest.isFolder ? (
                      <Folder className="w-3.5 h-3.5" style={{ color: dest.color }} />
                    ) : (
                      <span
                        className={`w-4 h-4 rounded text-[9px] flex items-center justify-center ${getContrastInkClass(dest.color)}`}
                        style={{ backgroundColor: dest.color }}
                      >
                        {dest.label.slice(0, 1)}
                      </span>
                    )
                  }
                  label={dest.label}
                  sublabel={dest.sublabel}
                  onClick={() => {
                    onCrossSpaceTransfer(dest);
                    onClose();
                  }}
                />
              ))}
            </>
          )}
        </div>
      </div>
    ) : expanded === 'duplicate' ? (
      <div className="space-y-0.5">
        <MenuItem
          icon={<Copy className="w-3.5 h-3.5 text-[var(--cu-accent)]" />}
          label={isRtl ? 'تكرار مع المهام' : 'With tasks (no attachments)'}
          onClick={() => {
            onDuplicate(true);
            onClose();
          }}
        />
        <MenuItem
          icon={<Copy className="w-3.5 h-3.5 opacity-70" />}
          label={isRtl ? 'تكرار فارغ بدون مهام' : 'Empty list'}
          onClick={() => {
            onDuplicate(false);
            onClose();
          }}
        />
      </div>
    ) : null;

  if (isMobile && expanded) {
    return (
      <FloatingMenu dir={dir} position={position} width={256} title={project.title} onClose={onClose}>
        <SubViewHeader dir={dir} label={isRtl ? 'رجوع' : 'Back'} onBack={() => setExpanded(null)} />
        {subContent}
      </FloatingMenu>
    );
  }

  return (
    <FloatingMenu
      dir={dir}
      position={position}
      width={258}
      title={project.title}
      onClose={onClose}
      onPointerMove={() => {
        pointerMovedRef.current = true;
      }}
    >
      <QuickActionStrip
        dir={dir}
        onMouseEnter={closeSubmenu}
        onCopyLink={() => {
          onCopyLink();
          onClose();
        }}
        onCopyId={() => {
          onCopyId();
          onClose();
        }}
        onOpenNewTab={() => {
          onOpenNewTab();
          onClose();
        }}
      />

      <MenuItem
        icon={<Star className={cn('w-3.5 h-3.5', project.isFavorite && 'text-amber-400 fill-amber-400')} />}
        label={project.isFavorite ? (isRtl ? 'المفضلة (مفعّل)' : 'Favorite (Pinned)') : isRtl ? 'تفضيل القائمة' : 'Favorite'}
        active={expanded === 'favorite'}
        trailing={renderTrailingChevron()}
        onMouseEnter={(e) => {
          if (!isMobile && pointerMovedRef.current) openSubmenu('favorite', e.currentTarget);
        }}
        onClick={(e) =>
          expanded === 'favorite' ? setExpanded(null) : openSubmenu('favorite', e.currentTarget)
        }
      />

      <MenuItem
        icon={<Pencil className="w-3.5 h-3.5" />}
        label={isRtl ? 'إعادة تسمية' : 'Rename'}
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onStartRename();
          onClose();
        }}
      />
      <MenuItem
        icon={<Zap className="w-3.5 h-3.5 text-warning-text" />}
        label={isRtl ? 'معلومات القائمة / Project Hub' : 'List Info / Hub'}
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onOpenHub();
          onClose();
        }}
      />

      <MenuDivider />

      <MenuItem
        icon={<Plus className="w-3.5 h-3.5" />}
        label={isRtl ? 'إنشاء مهمة جديدة' : 'Create Task'}
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onCreateTask();
          onClose();
        }}
      />
      <MenuItem
        icon={<Palette className="w-3.5 h-3.5" />}
        label={isRtl ? 'اللون والأيقونة' : 'Color & Icon'}
        active={expanded === 'appearance'}
        trailing={
          <span className="inline-flex items-center gap-1">
            <span
              className="w-3.5 h-3.5 rounded-full border border-black/15 dark:border-white/20 inline-block"
              style={{ backgroundColor: project.color || 'var(--cu-accent)' }}
            />
            {renderTrailingChevron()}
          </span>
        }
        onMouseEnter={(e) => {
          if (!isMobile && pointerMovedRef.current) openSubmenu('appearance', e.currentTarget);
        }}
        onClick={(e) =>
          expanded === 'appearance' ? setExpanded(null) : openSubmenu('appearance', e.currentTarget)
        }
      />

      <MenuItem
        icon={<Circle className="w-3.5 h-3.5" />}
        label={isRtl ? 'حالات المهام' : 'Task statuses'}
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onEditStatuses?.();
          onClose();
        }}
      />
      <MenuItem
        icon={<Repeat2 className="w-3.5 h-3.5" />}
        label={isRtl ? 'نقل إلى مساحة أو مجلد' : 'Move'}
        active={expanded === 'move'}
        trailing={renderTrailingChevron()}
        onMouseEnter={(e) => {
          if (!isMobile && pointerMovedRef.current) openSubmenu('move', e.currentTarget);
        }}
        onClick={(e) =>
          expanded === 'move' ? setExpanded(null) : openSubmenu('move', e.currentTarget)
        }
      />

      <MenuItem
        icon={<Settings className="w-3.5 h-3.5" />}
        label={isRtl ? 'تعديل القائمة' : 'Edit List'}
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onEdit();
          onClose();
        }}
      />

      <MenuDivider />

      <MenuItem
        icon={<Copy className="w-3.5 h-3.5" />}
        label={isRtl ? 'تكرار القائمة' : 'Duplicate'}
        active={expanded === 'duplicate'}
        trailing={renderTrailingChevron()}
        onMouseEnter={(e) => {
          if (!isMobile && pointerMovedRef.current) openSubmenu('duplicate', e.currentTarget);
        }}
        onClick={(e) =>
          expanded === 'duplicate' ? setExpanded(null) : openSubmenu('duplicate', e.currentTarget)
        }
      />

      <MenuItem
        icon={project.isArchived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
        label={
          project.isArchived
            ? isRtl
              ? 'استعادة من الأرشيف'
              : 'Unarchive'
            : isRtl
            ? 'أرشفة'
            : 'Archive'
        }
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onToggleArchive();
          onClose();
        }}
      />
      <MenuItem
        icon={<Trash2 className="w-3.5 h-3.5" />}
        label={isRtl ? 'حذف القائمة' : 'Delete'}
        destructive
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onClose();
          onRequestDelete();
        }}
      />
      {onOpenShare && (
        <SharingButton
          dir={dir}
          onMouseEnter={closeSubmenu}
          onClick={() => {
            onOpenShare();
            onClose();
          }}
        />
      )}
      {!isMobile && expanded && subContent && (
        <CascadingFlyout anchorEl={flyoutAnchor}>{subContent}</CascadingFlyout>
      )}
    </FloatingMenu>
  );
};

// ============================================================================
// 3. Contextual Quick Create Popover ("+" button next to Space / Folder / List)
// ============================================================================
interface QuickCreatePopoverProps {
  dir?: 'ltr' | 'rtl';
  position: MenuAnchorPosition;
  contextLabel: string;
  onClose: () => void;
  onCreateTask: () => void;
  onCreateProject: () => void;
  onCreateFolder?: () => void;
}

export const QuickCreatePopover: React.FC<QuickCreatePopoverProps> = ({
  dir = 'ltr',
  position,
  contextLabel,
  onClose,
  onCreateTask,
  onCreateProject,
  onCreateFolder,
}) => {
  const isRtl = dir === 'rtl';
  return (
    <FloatingMenu
      dir={dir}
      position={position}
      width={264}
      title={isRtl ? `إنشاء في ${contextLabel}` : `Create in ${contextLabel}`}
      onClose={onClose}
    >
      <div className="px-2.5 pt-1 pb-1.5 flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
          {isRtl ? 'إنشاء جديد' : 'Create'}
        </span>
        <span dir="auto" className="text-[10.5px] font-semibold text-[var(--cu-text-muted)] truncate max-w-[150px]">
          {contextLabel}
        </span>
      </div>

      <MenuItem
        icon={
          <span className="w-7 h-7 rounded-md bg-[var(--cu-status-done-soft)] text-[var(--cu-status-done)] flex items-center justify-center">
            <CheckCircle2 className="w-4 h-4" />
          </span>
        }
        label={isRtl ? 'مهمة (Task)' : 'Task'}
        sublabel={isRtl ? 'إنشاء مهمة داخل هذا السياق' : 'Create a task in this context'}
        trailing={
          <span className="hidden md:inline text-[10px] font-mono text-[var(--cu-text-muted)]">
            Alt+T
          </span>
        }
        onClick={() => {
          onCreateTask();
          onClose();
        }}
      />

      <MenuItem
        icon={
          <span className="w-7 h-7 rounded-md bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] flex items-center justify-center">
            <List className="w-4 h-4" />
          </span>
        }
        label={isRtl ? 'قائمة / مشروع (List)' : 'List'}
        sublabel={isRtl ? 'تنظيم المهام في قائمة مستقلة' : 'Track tasks, projects & more'}
        onClick={() => {
          onCreateProject();
          onClose();
        }}
      />

      {onCreateFolder && (
        <MenuItem
          icon={
            <span className="w-7 h-7 rounded-md bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] flex items-center justify-center">
              <Folder className="w-4 h-4" />
            </span>
          }
          label={isRtl ? 'مجلد (Folder)' : 'Folder'}
          sublabel={isRtl ? 'تجميع القوائم داخل مجلد واحد' : 'Group Lists together'}
          onClick={() => {
            onCreateFolder();
            onClose();
          }}
        />
      )}
    </FloatingMenu>
  );
};
