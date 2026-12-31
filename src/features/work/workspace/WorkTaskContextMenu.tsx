import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  Bell,
  Briefcase,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  GitBranch,
  Hash,
  Link2,
  List,
  Pencil,
  Play,
  Repeat2,
  Search,
  Square,
  Star,
  Sun,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { cn } from '../../../lib/utils';
import type { LifeProject, LifeTask, Workstream } from '../../../types';
import { useWorkPopoverDismiss } from './useWorkPopoverDismiss';

export interface WorkTaskContextMenuProps {
  dir?: 'ltr' | 'rtl';
  task: LifeTask;
  allTasks: LifeTask[];
  projects: LifeProject[];
  workstreams: Workstream[];
  position: { x: number; y: number };
  isFocused: boolean;
  readOnly?: boolean;
  onClose: () => void;
  onOpenDetails: () => void;
  onCopyLink: () => void;
  onCopyId: () => void;
  onOpenNewTab: () => void;
  onToggleFavorite: () => void;
  isInDailyPlan?: boolean;
  onToggleDailyPlan?: () => void;
  sharedSpaceContext?: 'work' | 'personal';
  sharedSpaceLabel?: string;
  onToggleSharedSpaceContext?: () => void;
  onStartRename: () => void;
  onSetReminder: (dueDate: string, scheduledTime?: string) => void;
  onMoveToProject: (projectId: string | undefined, workstreamId?: string) => void;
  onDuplicate: () => void;
  onConvertToList: () => void;
  onConvertToSubtask: (parentTaskId: string) => void;
  onToggleDependency: (dependsOnId: string) => void;
  onToggleTimer: () => void;
  onToggleArchive: () => void;
  onRequestDelete: () => void;
  onOpenShare?: () => void;
}

type SubmenuKey = 'remind' | 'move' | 'convert' | 'convert_subtask' | 'relationships';

interface FlyoutCtx {
  dir: 'ltr' | 'rtl';
  menuRef: React.RefObject<HTMLDivElement | null>;
  registerFlyout: (el: HTMLElement | null) => void;
}

const TaskMenuContext = React.createContext<FlyoutCtx | null>(null);

const TaskCascadingFlyout: React.FC<{
  anchorEl: HTMLElement | null;
  width?: number;
  children: React.ReactNode;
}> = ({ anchorEl, width = 256, children }) => {
  const ctx = React.useContext(TaskMenuContext);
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
    const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => updateCoords()) : null;
    obs?.observe(el);
    return () => {
      window.removeEventListener('resize', onResize);
      obs?.disconnect();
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

const MenuDivider: React.FC = () => (
  <div className="my-1.5 mx-1 h-px bg-[var(--cu-border)]" role="separator" />
);

const RowButton: React.FC<{
  icon: React.ReactNode;
  label: string;
  sublabel?: string;
  trailing?: React.ReactNode;
  active?: boolean;
  destructive?: boolean;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onMouseEnter?: (e: React.MouseEvent<HTMLButtonElement>) => void;
}> = ({
  icon,
  label,
  sublabel,
  trailing,
  active = false,
  destructive = false,
  onClick,
  onMouseEnter,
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
      <span className={cn('shrink-0', destructive ? 'opacity-90' : 'text-[var(--cu-text-secondary)]')}>
        {icon}
      </span>
      <span className="min-w-0">
        <span dir="auto" className="block truncate">
          {label}
        </span>
        {sublabel && (
          <span dir="auto" className="block text-[10.5px] font-normal text-[var(--cu-text-muted)] truncate leading-tight">
            {sublabel}
          </span>
        )}
      </span>
    </span>
    {trailing && <span className="shrink-0 opacity-75">{trailing}</span>}
  </button>
);

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function toTimeHHMM(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatClock(d: Date): string {
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const ReminderSubPanel: React.FC<{
  dir: 'ltr' | 'rtl';
  currentDue?: string;
  onSelect: (dueDate: string, scheduledTime?: string) => void;
}> = ({ dir, currentDue, onSelect }) => {
  const isRtl = dir === 'rtl';
  const now = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => toIsoDate(now), [now]);
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());

  const presets = useMemo(() => {
    const plus20 = new Date(now.getTime() + 20 * 60_000);
    const plus2h = new Date(now.getTime() + 2 * 60 * 60_000);
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 8, 0);
    const in2Days = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2, 8, 0);
    const day = now.getDay();
    const daysToNextMon = ((1 - day + 7) % 7) || 7;
    const nextWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysToNextMon, 8, 0);

    return [
      {
        key: '20m',
        label: isRtl ? 'بعد 20 دقيقة' : 'In 20 minutes',
        meta: formatClock(plus20),
        date: toIsoDate(plus20),
        time: toTimeHHMM(plus20),
      },
      {
        key: '2h',
        label: isRtl ? 'بعد ساعتين' : 'In 2 hours',
        meta: formatClock(plus2h),
        date: toIsoDate(plus2h),
        time: toTimeHHMM(plus2h),
      },
      {
        key: 'tomorrow',
        label: isRtl ? 'غداً' : 'Tomorrow',
        meta: `${tomorrow.toLocaleDateString('en-US', { weekday: 'short' })}, 8:00 AM`,
        date: toIsoDate(tomorrow),
        time: '08:00',
      },
      {
        key: '2d',
        label: isRtl ? 'بعد يومين' : 'In 2 days',
        meta: `${in2Days.toLocaleDateString('en-US', { weekday: 'short' })}, 8:00 AM`,
        date: toIsoDate(in2Days),
        time: '08:00',
      },
      {
        key: 'next_week',
        label: isRtl ? 'الأسبوع القادم' : 'Next week',
        meta: 'Mon, 8:00 AM',
        date: toIsoDate(nextWeek),
        time: '08:00',
      },
    ];
  }, [now, isRtl]);

  const cells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const startOffset = first.getDay();
    const gridStart = new Date(viewYear, viewMonth, 1 - startOffset);
    return Array.from({ length: 42 }, (_, idx) => {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + idx);
      return {
        iso: toIsoDate(d),
        day: d.getDate(),
        inMonth: d.getMonth() === viewMonth,
      };
    });
  }, [viewYear, viewMonth]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else setViewMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else setViewMonth((m) => m + 1);
  };

  return (
    <div className="space-y-2 p-0.5">
      <div className="space-y-0.5">
        {presets.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => onSelect(p.date, p.time)}
            className="w-full min-h-10 md:min-h-7 px-2 rounded-[var(--cu-radius-sm)] flex items-center justify-between gap-2 text-xs hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
          >
            <span className="flex items-center gap-2 text-[var(--cu-text-primary)] font-medium">
              <Clock className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" />
              <span>{p.label}</span>
            </span>
            <span dir="ltr" className="text-[10.5px] text-[var(--cu-text-muted)] tabular-nums shrink-0">
              {p.meta}
            </span>
          </button>
        ))}
      </div>

      <div className="h-px bg-[var(--cu-border)]" />

      <div dir="ltr" className="space-y-1.5 px-0.5">
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] font-bold text-[var(--cu-text-primary)]">
            {MONTHS[viewMonth]} {viewYear}
          </span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                setViewYear(now.getFullYear());
                setViewMonth(now.getMonth());
              }}
              className="h-6 px-1.5 rounded-[var(--cu-radius-xs)] text-[10.5px] font-semibold text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)] cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Previous month"
              className="w-6 h-6 rounded-[var(--cu-radius-xs)] flex items-center justify-center text-[var(--cu-text-muted)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next month"
              className="w-6 h-6 rounded-[var(--cu-radius-xs)] flex items-center justify-center text-[var(--cu-text-muted)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-semibold text-[var(--cu-text-muted)]">
          {WEEKDAYS.map((wd) => (
            <span key={wd} className="h-5 flex items-center justify-center">
              {wd}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-0.5">
          {cells.map((cell) => {
            const isToday = cell.iso === todayIso;
            const isSelected = cell.iso === currentDue;
            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => onSelect(cell.iso)}
                className={cn(
                  'h-7 rounded-[var(--cu-radius-xs)] text-[11px] font-medium tabular-nums cursor-pointer transition-colors',
                  isSelected
                    ? 'bg-[var(--cu-accent)] text-white text-on-accent font-bold'
                    : isToday
                    ? 'bg-danger-soft text-danger-text font-bold'
                    : cell.inMonth
                    ? 'text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                    : 'text-[var(--cu-text-muted)]/55 hover:bg-black/[0.03]'
                )}
                data-preserve-white={isSelected ? true : undefined}
              >
                {cell.day}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const WorkTaskContextMenu: React.FC<WorkTaskContextMenuProps> = ({
  dir = 'ltr',
  task,
  allTasks,
  projects,
  workstreams,
  position,
  isFocused,
  readOnly = false,
  onClose,
  onOpenDetails,
  onCopyLink,
  onCopyId,
  onOpenNewTab,
  onToggleFavorite,
  isInDailyPlan = false,
  onToggleDailyPlan,
  sharedSpaceContext,
  sharedSpaceLabel,
  onToggleSharedSpaceContext,
  onStartRename,
  onSetReminder,
  onMoveToProject,
  onDuplicate,
  onConvertToList,
  onConvertToSubtask,
  onToggleDependency,
  onToggleTimer,
  onToggleArchive,
  onRequestDelete,
  onOpenShare,
}) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const menuRef = useRef<HTMLDivElement | null>(null);
  const flyoutElRef = useRef<HTMLElement | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({
    left: position.x,
    top: position.y,
  });
  const [submenu, setSubmenu] = useState<SubmenuKey | null>(null);
  const [flyoutAnchor, setFlyoutAnchor] = useState<HTMLElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const pointerMovedRef = useRef(false);

  useEffect(() => {
    pointerMovedRef.current = false;
    setSubmenu(null);
    setFlyoutAnchor(null);
  }, [task.id, position.x, position.y]);

  const closeSubmenu = useCallback(() => {
    if (!isMobile) {
      setSubmenu(null);
      setFlyoutAnchor(null);
    }
  }, [isMobile]);

  const registerFlyout = useCallback((el: HTMLElement | null) => {
    flyoutElRef.current = el;
  }, []);

  const ctxValue = useMemo<FlyoutCtx>(
    () => ({ dir, menuRef, registerFlyout }),
    [dir, registerFlyout]
  );

  const width = 252;
  const clampPosition = useCallback(() => {
    const el = menuRef.current;
    if (!el || typeof window === 'undefined') return;
    const pad = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Use unscaled offsetWidth/offsetHeight so initial zoom-in-95 animation doesn't under-measure height and clip the bottom
    const actualW = Math.max(el.offsetWidth, width);
    const actualH = el.offsetHeight;
    const left = Math.max(pad, Math.min(position.x, vw - actualW - pad));
    const top = Math.max(pad, Math.min(position.y, vh - actualH - pad));
    setCoords((prev) => (prev.left === left && prev.top === top ? prev : { left, top }));
  }, [position.x, position.y]);

  useLayoutEffect(() => {
    if (!isMobile) clampPosition();
  }, [isMobile, clampPosition]);

  useEffect(() => {
    if (isMobile) return;
    const el = menuRef.current;
    if (!el || typeof window === 'undefined') return;
    const onResize = () => clampPosition();
    window.addEventListener('resize', onResize);
    const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => clampPosition()) : null;
    obs?.observe(el);
    return () => {
      window.removeEventListener('resize', onResize);
      obs?.disconnect();
    };
  }, [isMobile, clampPosition]);

  useWorkPopoverDismiss(!isMobile, onClose, [menuRef, flyoutElRef]);

  const wsMap = useMemo(() => new Map(workstreams.map((w) => [w.id, w])), [workstreams]);
  const openSubmenu = (key: SubmenuKey, el: HTMLElement) => {
    setSearchQuery('');
    setSubmenu(key);
    setFlyoutAnchor(el);
  };

  const renderChevron = () =>
    dir === 'ltr' ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />;

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const active = projects.filter((p) => !p.isArchived);
    if (!q) return active;
    return active.filter((p) => {
      const wsName = p.workstreamId ? wsMap.get(p.workstreamId)?.name ?? '' : '';
      return p.title.toLowerCase().includes(q) || wsName.toLowerCase().includes(q);
    });
  }, [projects, wsMap, searchQuery]);

  const candidateTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const others = allTasks.filter((t) => t.id !== task.id && !t.isArchived);
    if (!q) return others.slice(0, 40);
    return others.filter((t) => t.title.toLowerCase().includes(q)).slice(0, 40);
  }, [allTasks, task.id, searchQuery]);

  const depSet = useMemo(() => new Set(task.dependsOnTaskIds ?? []), [task.dependsOnTaskIds]);

  const subContent = (() => {
    if (submenu === 'remind') {
      return (
        <ReminderSubPanel
          dir={dir}
          currentDue={task.dueDate}
          onSelect={(date, time) => {
            onSetReminder(date, time);
            onClose();
          }}
        />
      );
    }

    if (submenu === 'move') {
      return (
        <div className="p-0.5 space-y-1.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              dir="auto"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isRtl ? 'ابحث عن قائمة...' : 'Search Lists...'}
              className="w-full min-h-9 md:min-h-7 md:h-7 ps-7 pe-2 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/20"
            />
          </div>
          <div className="max-h-56 overflow-y-auto space-y-0.5">
            {filteredProjects.map((proj) => {
              const isCurrent = task.projectId === proj.id;
              const ws = proj.workstreamId ? wsMap.get(proj.workstreamId) : undefined;
              return (
                <RowButton
                  key={proj.id}
                  icon={
                    <span
                      className="w-2.5 h-2.5 rounded-[3px] block"
                      style={{ backgroundColor: proj.color || ws?.color || 'var(--cu-accent)' }}
                    />
                  }
                  label={proj.title}
                  sublabel={ws?.name}
                  active={isCurrent}
                  trailing={isCurrent ? <Check className="w-3.5 h-3.5 text-[var(--cu-accent)]" /> : undefined}
                  onClick={() => {
                    onMoveToProject(proj.id, proj.workstreamId);
                    onClose();
                  }}
                />
              );
            })}
            {!searchQuery && (
              <RowButton
                icon={<List className="w-3.5 h-3.5 opacity-60" />}
                label={isRtl ? 'بدون قائمة' : 'No List (Unassigned)'}
                active={!task.projectId}
                trailing={!task.projectId ? <Check className="w-3.5 h-3.5 text-[var(--cu-accent)]" /> : undefined}
                onClick={() => {
                  onMoveToProject(undefined, undefined);
                  onClose();
                }}
              />
            )}
          </div>
        </div>
      );
    }

    if (submenu === 'convert') {
      return (
        <div className="space-y-0.5">
          <RowButton
            icon={<List className="w-3.5 h-3.5 text-[var(--cu-accent)]" />}
            label={isRtl ? 'قائمة (List)' : 'List'}
            sublabel={isRtl ? 'تحويل المهمة ومهامها الفرعية لقائمة' : 'Create a List with subtasks as tasks'}
            onClick={() => {
              onConvertToList();
              onClose();
            }}
          />
          <RowButton
            icon={<GitBranch className="w-3.5 h-3.5 text-[var(--cu-text-secondary)]" />}
            label={isRtl ? 'مهمة فرعية (Subtask)' : 'Subtask'}
            sublabel={isRtl ? 'إلحاقها بمهمة أم أخرى' : 'Attach under another parent task'}
            trailing={renderChevron()}
            onClick={() => {
              setSearchQuery('');
              setSubmenu('convert_subtask');
            }}
          />
        </div>
      );
    }

    if (submenu === 'convert_subtask' || submenu === 'relationships') {
      const isConvert = submenu === 'convert_subtask';
      return (
        <div className="p-0.5 space-y-1.5">
          {isConvert && (
            <button
              type="button"
              onClick={() => setSubmenu('convert')}
              className="w-full min-h-9 md:min-h-7 px-1.5 rounded-[var(--cu-radius-sm)] flex items-center gap-1 text-[11px] font-bold text-[var(--cu-text-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer border-b border-[var(--cu-border)] pb-1"
            >
              {dir === 'ltr' ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              <span>{isRtl ? 'اختر المهمة الأم' : 'Select parent task'}</span>
            </button>
          )}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              dir="auto"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isRtl ? 'ابحث في المهام...' : 'Search tasks...'}
              className="w-full min-h-9 md:min-h-7 md:h-7 ps-7 pe-2 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/20"
            />
          </div>
          <div className="max-h-56 overflow-y-auto space-y-0.5">
            {candidateTasks.length === 0 ? (
              <div className="py-4 text-center text-[11px] text-[var(--cu-text-muted)]">
                {isRtl ? 'لا توجد مهام متاحة' : 'No matching tasks'}
              </div>
            ) : (
              candidateTasks.map((cand) => {
                const isDep = depSet.has(cand.id);
                return (
                  <RowButton
                    key={cand.id}
                    icon={
                      isConvert ? (
                        <GitBranch className="w-3.5 h-3.5 opacity-75" />
                      ) : (
                        <ArrowLeftRight className="w-3.5 h-3.5 opacity-75" />
                      )
                    }
                    label={cand.title}
                    active={!isConvert && isDep}
                    trailing={!isConvert && isDep ? <Check className="w-3.5 h-3.5 text-[var(--cu-accent)]" /> : undefined}
                    onClick={() => {
                      if (isConvert) {
                        onConvertToSubtask(cand.id);
                        onClose();
                      } else {
                        onToggleDependency(cand.id);
                      }
                    }}
                  />
                );
              })
            )}
          </div>
        </div>
      );
    }

    return null;
  })();

  const mainItems = (
    <>
      {/* Top Quick-Action Strip */}
      <div
        onMouseEnter={closeSubmenu}
        className="grid grid-cols-3 gap-1 p-1 mb-1 rounded-[var(--cu-radius-sm)] bg-[var(--cu-bg-app)] border border-[var(--cu-border)]"
      >
        <button
          type="button"
          onClick={() => {
            onCopyLink();
            onClose();
          }}
          className="min-h-10 md:min-h-7 px-1 rounded-[var(--cu-radius-xs)] flex items-center justify-center gap-1 text-[11px] font-semibold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer transition-colors"
        >
          <Link2 className="w-3 h-3 shrink-0" strokeWidth={1.65} />
          <span className="truncate">{isRtl ? 'رابط' : 'Copy link'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onCopyId();
            onClose();
          }}
          className="min-h-10 md:min-h-7 px-1 rounded-[var(--cu-radius-xs)] flex items-center justify-center gap-1 text-[11px] font-semibold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer transition-colors border-x border-[var(--cu-border)]"
        >
          <Hash className="w-3 h-3 shrink-0" strokeWidth={1.65} />
          <span className="truncate">{isRtl ? 'معرّف' : 'Copy ID'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onOpenNewTab();
            onClose();
          }}
          className="min-h-10 md:min-h-7 px-1 rounded-[var(--cu-radius-xs)] flex items-center justify-center gap-1 text-[11px] font-semibold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-elevated)] cursor-pointer transition-colors"
        >
          <ExternalLink className="w-3 h-3 shrink-0" strokeWidth={1.65} />
          <span className="truncate">{isRtl ? 'تبويب' : 'New tab'}</span>
        </button>
      </div>

      {onToggleDailyPlan && (
        <RowButton
          icon={<Sun className={cn('w-3.5 h-3.5', isInDailyPlan && 'text-amber-500')} />}
          label={
            isInDailyPlan
              ? isRtl ? 'إزالة من قائمة اليوم' : "Remove from Today's List"
              : isRtl ? 'إضافة لقائمة اليوم' : "Add to Today's List"
          }
          onMouseEnter={closeSubmenu}
          onClick={() => {
            onToggleDailyPlan();
            onClose();
          }}
        />
      )}

      {onToggleSharedSpaceContext && (
        <RowButton
          icon={
            sharedSpaceContext === 'personal' ? (
              <Briefcase className="w-3.5 h-3.5 text-sky-500" />
            ) : (
              <User className="w-3.5 h-3.5 text-emerald-500" />
            )
          }
          label={
            sharedSpaceContext === 'personal'
              ? isRtl ? 'تصنيف المساحة كـ «عمل»' : 'Classify space as Work'
              : isRtl ? 'تصنيف المساحة كـ «شخصي»' : 'Classify space as Personal'
          }
          sublabel={
            isRtl
              ? sharedSpaceLabel
                ? `${sharedSpaceLabel} · في قائمة اليوم لديك فقط`
                : 'في قائمة اليوم لديك فقط'
              : sharedSpaceLabel
              ? `${sharedSpaceLabel} · Only in your Today's List`
              : "Only in your Today's List"
          }
          onMouseEnter={closeSubmenu}
          onClick={() => {
            onToggleSharedSpaceContext();
            onClose();
          }}
        />
      )}

      {!readOnly && (
        <RowButton
          icon={<Star className={cn('w-3.5 h-3.5', task.isFavorite && 'text-amber-400 fill-amber-400')} />}
          label={
            task.isFavorite
              ? isRtl ? 'إزالة من المفضلة' : 'Remove favorite'
              : isRtl ? 'تفضيل المهمة' : 'Favorite'
          }
          onMouseEnter={closeSubmenu}
          onClick={() => {
            onToggleFavorite();
            onClose();
          }}
        />
      )}

      {!readOnly && (
        <RowButton
          icon={<Pencil className="w-3.5 h-3.5" />}
          label={isRtl ? 'إعادة تسمية' : 'Rename'}
          onMouseEnter={closeSubmenu}
          onClick={() => {
            onStartRename();
            onClose();
          }}
        />
      )}

      <RowButton
        icon={<Calendar className="w-3.5 h-3.5" />}
        label={isRtl ? 'فتح التفاصيل' : 'Open task'}
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onOpenDetails();
          onClose();
        }}
      />

      {!readOnly && (
        <RowButton
          icon={<Bell className="w-3.5 h-3.5" />}
          label={isRtl ? 'تذكير محلي' : 'Remind me'}
          active={submenu === 'remind'}
          trailing={renderChevron()}
          onMouseEnter={(e) => {
            if (!isMobile && pointerMovedRef.current) openSubmenu('remind', e.currentTarget);
          }}
          onClick={(e) =>
            submenu === 'remind' ? setSubmenu(null) : openSubmenu('remind', e.currentTarget)
          }
        />
      )}

      {!readOnly && (
        <>
          <MenuDivider />

          <RowButton
            icon={<Repeat2 className="w-3.5 h-3.5" />}
            label={isRtl ? 'نقل إلى قائمة' : 'Move to'}
            active={submenu === 'move'}
            trailing={renderChevron()}
            onMouseEnter={(e) => {
              if (!isMobile && pointerMovedRef.current) openSubmenu('move', e.currentTarget);
            }}
            onClick={(e) =>
              submenu === 'move' ? setSubmenu(null) : openSubmenu('move', e.currentTarget)
            }
          />

          <RowButton
            icon={<Copy className="w-3.5 h-3.5" />}
            label={isRtl ? 'تكرار المهمة' : 'Duplicate'}
            onMouseEnter={closeSubmenu}
            onClick={() => {
              onDuplicate();
              onClose();
            }}
          />

          <RowButton
            icon={<ArrowLeftRight className="w-3.5 h-3.5" />}
            label={isRtl ? 'تحويل إلى' : 'Convert to'}
            active={submenu === 'convert' || submenu === 'convert_subtask'}
            trailing={renderChevron()}
            onMouseEnter={(e) => {
              if (!isMobile && pointerMovedRef.current) openSubmenu('convert', e.currentTarget);
            }}
            onClick={(e) =>
              submenu === 'convert' || submenu === 'convert_subtask'
                ? setSubmenu(null)
                : openSubmenu('convert', e.currentTarget)
            }
          />

          <RowButton
            icon={<GitBranch className="w-3.5 h-3.5" />}
            label={isRtl ? 'العلاقات والاعتماديات' : 'Relationships'}
            active={submenu === 'relationships'}
            trailing={
              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[var(--cu-text-muted)]">
                {depSet.size > 0 && depSet.size}
                {renderChevron()}
              </span>
            }
            onMouseEnter={(e) => {
              if (!isMobile && pointerMovedRef.current) openSubmenu('relationships', e.currentTarget);
            }}
            onClick={(e) =>
              submenu === 'relationships'
                ? setSubmenu(null)
                : openSubmenu('relationships', e.currentTarget)
            }
          />
        </>
      )}

      <MenuDivider />

      <RowButton
        icon={isFocused ? <Square className="w-3.5 h-3.5 text-danger-text" /> : <Play className="w-3.5 h-3.5" />}
        label={
          isFocused
            ? isRtl ? 'إيقاف المؤقت' : 'Stop timer'
            : isRtl ? 'بدء المؤقت' : 'Start timer'
        }
        onMouseEnter={closeSubmenu}
        onClick={() => {
          onToggleTimer();
          onClose();
        }}
      />

      {!readOnly && (
        <>
          <MenuDivider />
          <RowButton
            icon={task.isArchived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
            label={
              task.isArchived
                ? isRtl ? 'استعادة من الأرشيف' : 'Unarchive'
                : isRtl ? 'أرشفة' : 'Archive'
            }
            onMouseEnter={closeSubmenu}
            onClick={() => {
              onToggleArchive();
              onClose();
            }}
          />
          <RowButton
            icon={<Trash2 className="w-3.5 h-3.5" />}
            label={isRtl ? 'حذف المهمة' : 'Delete'}
            destructive
            onMouseEnter={closeSubmenu}
            onClick={() => {
              onClose();
              onRequestDelete();
            }}
          />
        </>
      )}

      {onOpenShare && (
        <button
          type="button"
          data-preserve-white
          onMouseEnter={closeSubmenu}
          onClick={() => {
            onOpenShare();
            onClose();
          }}
          className="w-full min-h-11 md:min-h-8 md:h-8 mt-1.5 px-2.5 rounded-[var(--cu-radius-sm)] bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-xs"
        >
          <Users className="w-3.5 h-3.5" />
          <span>{isRtl ? 'المشاركة والصلاحيات' : 'Sharing & Permissions'}</span>
        </button>
      )}
    </>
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
        title={task.title}
        bodyClassName="py-3"
      >
        {submenu ? (
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setSubmenu(null)}
              className="w-full min-h-11 px-2 rounded-[var(--cu-radius-sm)] flex items-center gap-1.5 text-xs font-bold text-[var(--cu-text-secondary)] hover:bg-black/[0.04] cursor-pointer border-b border-[var(--cu-border)] pb-1.5"
            >
              {dir === 'ltr' ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              <span>{isRtl ? 'رجوع' : 'Back'}</span>
            </button>
            {subContent}
          </div>
        ) : (
          <div className="space-y-0.5 text-sm">{mainItems}</div>
        )}
      </ResponsiveOverlay>
    );
  }

  if (typeof document === 'undefined') return null;

  return createPortal(
    <TaskMenuContext.Provider value={ctxValue}>
      <div
        ref={menuRef}
        dir={dir}
        data-work-floating-menu="true"
        data-work-popover="true"
        style={{ left: coords.left, top: coords.top, width }}
        className="fixed z-[var(--z-popover)] rounded-[var(--cu-radius-md)] border border-[var(--cu-border)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1.5 text-[12.5px] select-none max-h-[calc(100dvh-24px)] overflow-y-auto animate-in fade-in zoom-in-95 duration-100"
        onClick={(e) => e.stopPropagation()}
        onPointerMove={() => {
          pointerMovedRef.current = true;
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {mainItems}
        {submenu && subContent && (
          <TaskCascadingFlyout
            anchorEl={flyoutAnchor}
            width={submenu === 'remind' ? 270 : 252}
          >
            {subContent}
          </TaskCascadingFlyout>
        )}
      </div>
    </TaskMenuContext.Provider>,
    document.body
  );
};
