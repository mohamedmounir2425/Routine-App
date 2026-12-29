import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Folder,
  FolderPlus,
  Link2,
  List,
  Lock,
  Palette,
  Pencil,
  Plus,
  Repeat2,
  Settings,
  Star,
  Trash2,
  Users,
  Zap,
} from 'lucide-react';
import type { LifeProject, WorkFolder, Workstream } from '../../../types';
import { WORKSTREAM_ICONS, WORKSTREAM_SWATCHES } from '../design/clickupTokens';

export interface MenuAnchorPosition {
  x: number;
  y: number;
}

interface FloatingMenuProps {
  dir?: 'ltr' | 'rtl';
  position: MenuAnchorPosition;
  width?: number;
  onClose: () => void;
  children: React.ReactNode;
}

const FloatingMenu: React.FC<FloatingMenuProps> = ({
  dir = 'ltr',
  position,
  width = 244,
  onClose,
  children,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>(() => ({
    left: position.x,
    top: position.y,
  }));

  const clampPosition = useCallback(() => {
    const el = menuRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const actualWidth = Math.max(rect.width, width);
    const clampedLeft = Math.max(pad, Math.min(position.x, vw - actualWidth - pad));
    const clampedTop = Math.max(pad, Math.min(position.y, vh - rect.height - pad));
    setCoords((prev) =>
      prev.left === clampedLeft && prev.top === clampedTop
        ? prev
        : { left: clampedLeft, top: clampedTop }
    );
  }, [position.x, position.y, width]);

  useLayoutEffect(() => {
    clampPosition();
  }, [clampPosition]);

  useEffect(() => {
    const el = menuRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => clampPosition());
    observer.observe(el);
    return () => observer.disconnect();
  }, [clampPosition]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handlePointerDown = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest('[data-work-floating-menu="true"]')) {
        return;
      }
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handlePointerDown);
    };
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={menuRef}
      dir={dir}
      data-work-floating-menu="true"
      style={{ left: coords.left, top: coords.top, width }}
      className="fixed z-[var(--z-popover)] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1.5 text-xs select-none max-h-[80dvh] overflow-y-auto animate-in fade-in zoom-in-95 duration-100"
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </div>,
    document.body
  );
};

const MenuDivider: React.FC = () => (
  <div className="my-1 mx-1 h-px bg-[var(--cu-border)]" role="separator" />
);

interface MenuItemProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  destructive?: boolean;
  trailing?: React.ReactNode;
  active?: boolean;
}

const MenuItem: React.FC<MenuItemProps> = ({
  icon,
  label,
  onClick,
  destructive = false,
  trailing,
  active = false,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full h-8 px-2.5 rounded-lg flex items-center justify-between gap-2 text-start font-semibold cursor-pointer transition-colors ${
      destructive
        ? 'text-red-500 hover:bg-red-500/10'
        : active
        ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
        : 'text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)]'
    }`}
  >
    <span className="flex items-center gap-2 min-w-0">
      <span className="shrink-0 opacity-85">{icon}</span>
      <span dir="auto" className="truncate">{label}</span>
    </span>
    {trailing && <span className="shrink-0 opacity-70">{trailing}</span>}
  </button>
);

const AppearancePanel: React.FC<{
  color?: string;
  icon?: string;
  onPickColor: (color: string) => void;
  onPickIcon: (icon: string) => void;
}> = ({ color, icon, onPickColor, onPickIcon }) => (
  <div className="mx-1 my-1 p-2 rounded-lg bg-[var(--cu-bg-app)] border border-[var(--cu-border)] space-y-2">
    <div className="flex items-center gap-1.5 flex-wrap">
      {WORKSTREAM_SWATCHES.map((swatch) => (
        <button
          key={swatch}
          type="button"
          onClick={() => onPickColor(swatch)}
          className={`w-5 h-5 rounded-md cursor-pointer transition-transform ${
            color === swatch
              ? 'ring-2 ring-offset-1 ring-offset-[var(--cu-bg-app)] ring-[var(--cu-text-primary)] scale-105'
              : 'hover:scale-105'
          }`}
          style={{ backgroundColor: swatch }}
          aria-label={swatch}
        />
      ))}
    </div>
    <div className="flex items-center gap-1 flex-wrap">
      {WORKSTREAM_ICONS.map((em) => (
        <button
          key={em}
          type="button"
          onClick={() => onPickIcon(em)}
          className={`w-6 h-6 rounded-md text-xs flex items-center justify-center border cursor-pointer ${
            icon === em
              ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)]'
              : 'border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)]'
          }`}
        >
          {em}
        </button>
      ))}
    </div>
  </div>
);

const SharingButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full h-8 mt-1.5 px-2.5 rounded-lg bg-[#7b68ee] hover:bg-[#6c5ce7] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-xs"
  >
    <Users className="w-3.5 h-3.5" />
    <span>Sharing &amp; Permissions</span>
  </button>
);

// ============================================================================
// 1. Space (Workstream) Context Menu
// ============================================================================
interface SpaceContextMenuProps {
  dir?: 'ltr' | 'rtl';
  workstream: Workstream;
  position: MenuAnchorPosition;
  onClose: () => void;
  onToggleFavorite: () => void;
  onStartRename: () => void;
  onCopyLink: () => void;
  onCreateProject: () => void;
  onCreateFolder?: () => void;
  onCreateTask: () => void;
  onQuickAppearance: (patch: { color?: string; icon?: string }) => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onOpenShare?: () => void;
}

export const SpaceContextMenu: React.FC<SpaceContextMenuProps> = ({
  dir = 'ltr',
  workstream,
  position,
  onClose,
  onToggleFavorite,
  onStartRename,
  onCopyLink,
  onCreateProject,
  onCreateFolder,
  onCreateTask,
  onQuickAppearance,
  onEdit,
  onDuplicate,
  onArchive,
  onDelete,
  onOpenShare,
}) => {
  const [expanded, setExpanded] = useState<'create' | 'appearance' | null>(null);

  return (
    <FloatingMenu dir={dir} position={position} width={248} onClose={onClose}>
      <MenuItem
        icon={
          <Star
            className={`w-3.5 h-3.5 ${
              workstream.isFavorite ? 'text-amber-400 fill-amber-400' : ''
            }`}
          />
        }
        label={workstream.isFavorite ? 'إزالة من المفضلة' : 'تفضيل المساحة'}
        onClick={() => {
          onToggleFavorite();
          onClose();
        }}
      />
      <MenuItem
        icon={<Pencil className="w-3.5 h-3.5" />}
        label="إعادة تسمية"
        onClick={() => {
          onStartRename();
          onClose();
        }}
      />
      <MenuItem
        icon={<Link2 className="w-3.5 h-3.5" />}
        label="نسخ الرابط"
        onClick={() => {
          onCopyLink();
          onClose();
        }}
      />

      <MenuDivider />

      <MenuItem
        icon={<Plus className="w-3.5 h-3.5" />}
        label="إنشاء جديد"
        active={expanded === 'create'}
        trailing={
          dir === 'ltr' ? (
            <ChevronRight
              className={`w-3.5 h-3.5 transition-transform ${
                expanded === 'create' ? 'rotate-90' : ''
              }`}
            />
          ) : (
            <ChevronLeft
              className={`w-3.5 h-3.5 transition-transform ${
                expanded === 'create' ? '-rotate-90' : ''
              }`}
            />
          )
        }
        onClick={() => setExpanded((prev) => (prev === 'create' ? null : 'create'))}
      />
      {expanded === 'create' && (
        <div className="mx-1 my-1 p-1 rounded-lg bg-[var(--cu-bg-app)] border border-[var(--cu-border)] space-y-0.5">
          <MenuItem
            icon={<List className="w-3.5 h-3.5 text-[var(--cu-accent)]" />}
            label="مشروع / قائمة جديدة"
            onClick={() => {
              onCreateProject();
              onClose();
            }}
          />
          {onCreateFolder && (
            <MenuItem
              icon={<Folder className="w-3.5 h-3.5 text-[#7b68ee]" />}
              label="مجلد جديد (Folder)"
              onClick={() => {
                onCreateFolder();
                onClose();
              }}
            />
          )}
          <MenuItem
            icon={<CheckCircle2 className="w-3.5 h-3.5 text-[var(--cu-status-done)]" />}
            label="مهمة جديدة"
            onClick={() => {
              onCreateTask();
              onClose();
            }}
          />
        </div>
      )}

      <MenuItem
        icon={<Palette className="w-3.5 h-3.5" />}
        label="اللون والأيقونة"
        active={expanded === 'appearance'}
        trailing={
          <span
            className="w-3.5 h-3.5 rounded-sm border border-white/20 inline-block"
            style={{ backgroundColor: workstream.color }}
          />
        }
        onClick={() => setExpanded((prev) => (prev === 'appearance' ? null : 'appearance'))}
      />
      {expanded === 'appearance' && (
        <AppearancePanel
          color={workstream.color}
          icon={workstream.icon}
          onPickColor={(color) => onQuickAppearance({ color })}
          onPickIcon={(icon) => onQuickAppearance({ icon })}
        />
      )}

      <MenuItem
        icon={<Settings className="w-3.5 h-3.5" />}
        label="تعديل إعدادات المساحة"
        onClick={() => {
          onEdit();
          onClose();
        }}
      />

      <MenuDivider />

      <MenuItem
        icon={<Copy className="w-3.5 h-3.5" />}
        label="تكرار المساحة"
        onClick={() => {
          onDuplicate();
          onClose();
        }}
      />
      <MenuItem
        icon={<Archive className="w-3.5 h-3.5" />}
        label="أرشفة"
        onClick={() => {
          onArchive();
          onClose();
        }}
      />
      <MenuItem
        icon={<Trash2 className="w-3.5 h-3.5" />}
        label="حذف المساحة"
        destructive
        onClick={() => {
          onClose();
          if (window.confirm(`هل أنت متأكد من حذف المساحة "${workstream.name}"؟ ستبقى المشاريع والمهام محفوظة بدون تصنيف.`)) {
            onDelete();
          }
        }}
      />
      {onOpenShare && (
        <SharingButton
          onClick={() => {
            onOpenShare();
            onClose();
          }}
        />
      )}
    </FloatingMenu>
  );
};

// ============================================================================
// 1b. Folder Context Menu
// ============================================================================
interface FolderContextMenuProps {
  dir?: 'ltr' | 'rtl';
  folder: WorkFolder;
  workstreams: Workstream[];
  position: MenuAnchorPosition;
  onClose: () => void;
  onToggleFavorite: () => void;
  onStartRename: () => void;
  onCopyLink: () => void;
  onCreateProject: () => void;
  onQuickAppearance: (patch: { color?: string; icon?: string }) => void;
  onMoveToWorkstream: (workstreamId: string) => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onOpenShare?: () => void;
}

export const FolderContextMenu: React.FC<FolderContextMenuProps> = ({
  dir = 'ltr',
  folder,
  workstreams,
  position,
  onClose,
  onToggleFavorite,
  onStartRename,
  onCopyLink,
  onCreateProject,
  onQuickAppearance,
  onMoveToWorkstream,
  onEdit,
  onDuplicate,
  onArchive,
  onDelete,
  onOpenShare,
}) => {
  const [expanded, setExpanded] = useState<'appearance' | 'move' | null>(null);

  return (
    <FloatingMenu dir={dir} position={position} width={250} onClose={onClose}>
      <MenuItem
        icon={
          <Star
            className={`w-3.5 h-3.5 ${folder.isFavorite ? 'text-amber-400 fill-amber-400' : ''}`}
          />
        }
        label={folder.isFavorite ? 'إزالة من المفضلة' : 'تفضيل المجلد'}
        onClick={() => {
          onToggleFavorite();
          onClose();
        }}
      />
      <MenuItem
        icon={<Pencil className="w-3.5 h-3.5" />}
        label="إعادة تسمية"
        onClick={() => {
          onStartRename();
          onClose();
        }}
      />
      <MenuItem
        icon={<Link2 className="w-3.5 h-3.5" />}
        label="نسخ الرابط"
        onClick={() => {
          onCopyLink();
          onClose();
        }}
      />

      <MenuDivider />

      <MenuItem
        icon={<List className="w-3.5 h-3.5 text-[var(--cu-accent)]" />}
        label="إنشاء قائمة (List)"
        onClick={() => {
          onCreateProject();
          onClose();
        }}
      />
      <MenuItem
        icon={<Palette className="w-3.5 h-3.5" />}
        label="لون المجلد"
        active={expanded === 'appearance'}
        trailing={
          <span
            className="w-3.5 h-3.5 rounded-sm border border-white/20 inline-block"
            style={{ backgroundColor: folder.color }}
          />
        }
        onClick={() => setExpanded((prev) => (prev === 'appearance' ? null : 'appearance'))}
      />
      {expanded === 'appearance' && (
        <AppearancePanel
          color={folder.color}
          icon={folder.icon}
          onPickColor={(color) => onQuickAppearance({ color })}
          onPickIcon={(icon) => onQuickAppearance({ icon })}
        />
      )}

      <MenuItem
        icon={<Repeat2 className="w-3.5 h-3.5" />}
        label="نقل إلى مساحة أخرى"
        active={expanded === 'move'}
        trailing={
          dir === 'ltr' ? (
            <ChevronRight
              className={`w-3.5 h-3.5 transition-transform ${
                expanded === 'move' ? 'rotate-90' : ''
              }`}
            />
          ) : (
            <ChevronLeft
              className={`w-3.5 h-3.5 transition-transform ${
                expanded === 'move' ? '-rotate-90' : ''
              }`}
            />
          )
        }
        onClick={() => setExpanded((prev) => (prev === 'move' ? null : 'move'))}
      />
      {expanded === 'move' && (
        <div className="mx-1 my-1 p-1 rounded-lg bg-[var(--cu-bg-app)] border border-[var(--cu-border)] space-y-0.5 max-h-40 overflow-y-auto">
          {workstreams.map((ws) => {
            const isCurrent = folder.workstreamId === ws.id;
            return (
              <MenuItem
                key={ws.id}
                icon={
                  <span
                    className="w-3.5 h-3.5 rounded text-[9px] flex items-center justify-center text-white"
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
        </div>
      )}

      <MenuItem
        icon={folder.isPrivate ? <Lock className="w-3.5 h-3.5" /> : <Settings className="w-3.5 h-3.5" />}
        label="تعديل إعدادات المجلد"
        onClick={() => {
          onEdit();
          onClose();
        }}
      />

      <MenuDivider />

      <MenuItem
        icon={<Copy className="w-3.5 h-3.5" />}
        label="تكرار المجلد"
        onClick={() => {
          onDuplicate();
          onClose();
        }}
      />
      <MenuItem
        icon={<Archive className="w-3.5 h-3.5" />}
        label="أرشفة"
        onClick={() => {
          onArchive();
          onClose();
        }}
      />
      <MenuItem
        icon={<Trash2 className="w-3.5 h-3.5" />}
        label="حذف المجلد"
        destructive
        onClick={() => {
          onClose();
          if (window.confirm(`هل أنت متأكد من حذف المجلد "${folder.name}"؟ ستبقى القوائم داخله تحت المساحة مباشرة.`)) {
            onDelete();
          }
        }}
      />
      {onOpenShare && (
        <SharingButton
          onClick={() => {
            onOpenShare();
            onClose();
          }}
        />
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
  position: MenuAnchorPosition;
  onClose: () => void;
  onToggleFavorite: () => void;
  onStartRename: () => void;
  onCopyLink: () => void;
  onOpenHub: () => void;
  onCreateTask: () => void;
  onQuickAppearance: (patch: { color?: string; icon?: string }) => void;
  onMoveToWorkstream: (workstreamId: string | undefined) => void;
  onEdit: () => void;
  onDuplicate: (includeTasks: boolean) => void;
  onArchive: () => void;
  onDelete: () => void;
  onOpenShare?: () => void;
}

export const ProjectContextMenu: React.FC<ProjectContextMenuProps> = ({
  dir = 'ltr',
  project,
  workstreams,
  position,
  onClose,
  onToggleFavorite,
  onStartRename,
  onCopyLink,
  onOpenHub,
  onCreateTask,
  onQuickAppearance,
  onMoveToWorkstream,
  onEdit,
  onDuplicate,
  onArchive,
  onDelete,
  onOpenShare,
}) => {
  const [expanded, setExpanded] = useState<'appearance' | 'move' | 'duplicate' | null>(null);

  return (
    <FloatingMenu dir={dir} position={position} width={252} onClose={onClose}>
      <MenuItem
        icon={
          <Star
            className={`w-3.5 h-3.5 ${
              project.isFavorite ? 'text-amber-400 fill-amber-400' : ''
            }`}
          />
        }
        label={project.isFavorite ? 'إزالة من المفضلة' : 'تفضيل المشروع'}
        onClick={() => {
          onToggleFavorite();
          onClose();
        }}
      />
      <MenuItem
        icon={<Pencil className="w-3.5 h-3.5" />}
        label="إعادة تسمية"
        onClick={() => {
          onStartRename();
          onClose();
        }}
      />
      <MenuItem
        icon={<Link2 className="w-3.5 h-3.5" />}
        label="نسخ الرابط"
        onClick={() => {
          onCopyLink();
          onClose();
        }}
      />
      <MenuItem
        icon={<Zap className="w-3.5 h-3.5 text-amber-500" />}
        label="فتح Project Hub"
        onClick={() => {
          onOpenHub();
          onClose();
        }}
      />

      <MenuDivider />

      <MenuItem
        icon={<Plus className="w-3.5 h-3.5" />}
        label="إنشاء مهمة جديدة"
        onClick={() => {
          onCreateTask();
          onClose();
        }}
      />
      <MenuItem
        icon={<Palette className="w-3.5 h-3.5" />}
        label="اللون والأيقونة"
        active={expanded === 'appearance'}
        trailing={
          <span
            className="w-3.5 h-3.5 rounded-full border border-white/20 inline-block"
            style={{ backgroundColor: project.color || '#3b82f6' }}
          />
        }
        onClick={() => setExpanded((prev) => (prev === 'appearance' ? null : 'appearance'))}
      />
      {expanded === 'appearance' && (
        <AppearancePanel
          color={project.color}
          icon={project.icon}
          onPickColor={(color) => onQuickAppearance({ color })}
          onPickIcon={(icon) => onQuickAppearance({ icon })}
        />
      )}

      <MenuItem
        icon={<Repeat2 className="w-3.5 h-3.5" />}
        label="نقل إلى مساحة أخرى"
        active={expanded === 'move'}
        trailing={
          dir === 'ltr' ? (
            <ChevronRight
              className={`w-3.5 h-3.5 transition-transform ${
                expanded === 'move' ? 'rotate-90' : ''
              }`}
            />
          ) : (
            <ChevronLeft
              className={`w-3.5 h-3.5 transition-transform ${
                expanded === 'move' ? '-rotate-90' : ''
              }`}
            />
          )
        }
        onClick={() => setExpanded((prev) => (prev === 'move' ? null : 'move'))}
      />
      {expanded === 'move' && (
        <div className="mx-1 my-1 p-1 rounded-lg bg-[var(--cu-bg-app)] border border-[var(--cu-border)] space-y-0.5 max-h-40 overflow-y-auto">
          {workstreams.map((ws) => {
            const isCurrent = project.workstreamId === ws.id;
            return (
              <MenuItem
                key={ws.id}
                icon={
                  <span
                    className="w-3.5 h-3.5 rounded text-[9px] flex items-center justify-center text-white"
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
          <MenuItem
            icon={<FolderPlus className="w-3.5 h-3.5 opacity-60" />}
            label="بدون مساحة"
            active={!project.workstreamId}
            trailing={!project.workstreamId ? <Check className="w-3 h-3" /> : undefined}
            onClick={() => {
              onMoveToWorkstream(undefined);
              onClose();
            }}
          />
        </div>
      )}

      <MenuItem
        icon={<Settings className="w-3.5 h-3.5" />}
        label="تعديل المشروع"
        onClick={() => {
          onEdit();
          onClose();
        }}
      />

      <MenuDivider />

      <MenuItem
        icon={<Copy className="w-3.5 h-3.5" />}
        label="تكرار المشروع"
        active={expanded === 'duplicate'}
        trailing={
          dir === 'ltr' ? (
            <ChevronRight
              className={`w-3.5 h-3.5 transition-transform ${
                expanded === 'duplicate' ? 'rotate-90' : ''
              }`}
            />
          ) : (
            <ChevronLeft
              className={`w-3.5 h-3.5 transition-transform ${
                expanded === 'duplicate' ? '-rotate-90' : ''
              }`}
            />
          )
        }
        onClick={() => setExpanded((prev) => (prev === 'duplicate' ? null : 'duplicate'))}
      />
      {expanded === 'duplicate' && (
        <div className="mx-1 my-1 p-1 rounded-lg bg-[var(--cu-bg-app)] border border-[var(--cu-border)] space-y-0.5">
          <MenuItem
            icon={<Copy className="w-3.5 h-3.5 text-[var(--cu-accent)]" />}
            label="تكرار مع المهام"
            onClick={() => {
              onDuplicate(true);
              onClose();
            }}
          />
          <MenuItem
            icon={<Copy className="w-3.5 h-3.5 opacity-70" />}
            label="تكرار فارغ بدون مهام"
            onClick={() => {
              onDuplicate(false);
              onClose();
            }}
          />
        </div>
      )}

      <MenuItem
        icon={<Archive className="w-3.5 h-3.5" />}
        label="أرشفة"
        onClick={() => {
          onArchive();
          onClose();
        }}
      />
      <MenuItem
        icon={<Trash2 className="w-3.5 h-3.5" />}
        label="حذف المشروع"
        destructive
        onClick={() => {
          onClose();
          if (window.confirm(`هل أنت متأكد من حذف المشروع "${project.title}" وجميع مهامه المرتبطة؟`)) {
            onDelete();
          }
        }}
      />
      {onOpenShare && (
        <SharingButton
          onClick={() => {
            onOpenShare();
            onClose();
          }}
        />
      )}
    </FloatingMenu>
  );
};

// ============================================================================
// 3. ClickUp-Style Quick Create Popover ("+" button next to Space / Project)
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
}) => (
  <FloatingMenu dir={dir} position={position} width={264} onClose={onClose}>
    <div className="px-2.5 pt-1 pb-1.5 flex items-center justify-between gap-2">
      <span className="text-[11px] font-bold text-[var(--cu-text-muted)]">إنشاء جديد</span>
      <span dir="auto" className="text-[10px] font-semibold text-[var(--cu-text-muted)] truncate max-w-[140px]">
        {contextLabel}
      </span>
    </div>

    <button
      type="button"
      onClick={() => {
        onCreateTask();
        onClose();
      }}
      className="w-full p-2 rounded-lg flex items-start gap-2.5 text-start hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
    >
      <span className="w-7 h-7 rounded-lg bg-[var(--cu-status-done-soft)] text-[var(--cu-status-done)] flex items-center justify-center shrink-0 mt-0.5">
        <CheckCircle2 className="w-4 h-4" />
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-bold text-[var(--cu-text-primary)]">مهمة (Task)</span>
        <span className="block text-[10px] text-[var(--cu-text-muted)] leading-snug mt-0.5">
          إنشاء مهمة جديدة داخل هذا المشروع/المساحة
        </span>
      </span>
    </button>

    <button
      type="button"
      onClick={() => {
        onCreateProject();
        onClose();
      }}
      className="w-full p-2 rounded-lg flex items-start gap-2.5 text-start hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors mt-0.5"
    >
      <span className="w-7 h-7 rounded-lg bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] flex items-center justify-center shrink-0 mt-0.5">
        <List className="w-4 h-4" />
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-bold text-[var(--cu-text-primary)]">
          مشروع / قائمة (List)
        </span>
        <span className="block text-[10px] text-[var(--cu-text-muted)] leading-snug mt-0.5">
          تنظيم المهام والتعديلات في قائمة مستقلة
        </span>
      </span>
    </button>

    {onCreateFolder && (
      <button
        type="button"
        onClick={() => {
          onCreateFolder();
          onClose();
        }}
        className="w-full p-2 rounded-lg flex items-start gap-2.5 text-start hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors mt-0.5"
      >
        <span className="w-7 h-7 rounded-lg bg-[#7b68ee]/15 text-[#7b68ee] flex items-center justify-center shrink-0 mt-0.5">
          <Folder className="w-4 h-4" />
        </span>
        <span className="min-w-0">
          <span className="block text-xs font-bold text-[var(--cu-text-primary)]">
            مجلد (Folder)
          </span>
          <span className="block text-[10px] text-[var(--cu-text-muted)] leading-snug mt-0.5">
            تجميع القوائم والمشاريع داخل مجلد واحد
          </span>
        </span>
      </button>
    )}
  </FloatingMenu>
);
