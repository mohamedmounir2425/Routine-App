import React, { useState } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import * as Popover from '@radix-ui/react-popover';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  FileCode2,
  Filter,
  Flame,
  Image as ImageIcon,
  Layers,
  ListTree,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RotateCcw,
  Save,
  Scan,
  Search,
  SlidersHorizontal,
  Undo2,
  User,
  Users,
  X,
} from 'lucide-react';
import { useIsMobile } from '../../hooks/useIsMobile';
import type {
  GanttBaselineSnapshot,
  GanttDirection,
  GanttFilterState,
  GanttGroupBy,
  GanttSortBy,
  GanttViewConfig,
  GanttZoomScale,
} from '../../shared/gantt/ganttTypes';
import type { TaskPriority, TaskStatus } from '../../types/tasks';
import {
  CAL_PRIORITY_LIST,
  CAL_STATUS_LIST,
  type GanttDataSource,
  type GanttSpaceId,
} from './ganttAdapter';

const ZOOM_LABELS: Record<GanttZoomScale, string> = {
  day: 'يوم',
  week: 'أسبوع',
  month: 'شهر',
  quarter: 'ربع',
};

const GROUP_LABELS: Record<GanttGroupBy, string> = {
  project: 'المشروع',
  workstream: 'جهة العمل',
  milestone: 'المرحلة',
  status: 'الحالة',
  priority: 'الأولوية',
  none: 'بدون تجميع',
};

const SORT_LABELS: Record<GanttSortBy, string> = {
  manual: 'يدوي',
  startDate: 'تاريخ البدء',
  dueDate: 'الاستحقاق',
  priority: 'الأولوية',
  title: 'الاسم',
};

const ASSIGNEE_LABELS: Record<GanttFilterState['assigneeMode'], string> = {
  all: 'الكل',
  me: 'مهامي',
  unassigned: 'غير مسند',
};

interface GanttToolbarProps {
  spaceId: GanttSpaceId;
  dataSource?: GanttDataSource;
  config: GanttViewConfig;
  isDirty: boolean;
  readOnly?: boolean;
  isFullScreen?: boolean;
  timelineDirection?: GanttDirection;
  activeBaseline?: GanttBaselineSnapshot | null;
  taskCount?: number;
  onOpenMobileTasks?: () => void;
  onToggleFullScreen?: () => void;
  onClearBaseline?: () => void;
  onGoToday: () => void;
  onChangeZoom: (zoom: GanttZoomScale) => void;
  onAutoFit: () => void;
  onExportPng: () => void;
  onExportSvg: () => void;
  onToggleCriticalPath: () => void;
  onChangeGroupBy: (groupBy: GanttGroupBy) => void;
  onChangeSort: (sortBy: GanttSortBy) => void;
  onToggleSortDir: () => void;
  onChangeFilters: (next: GanttFilterState) => void;
  onResetFilters: () => void;
  onToggleClosed: () => void;
  onSaveView: () => void;
  onDiscardView: () => void;
  onOpenCustomize: () => void;
  onOpenCreate: () => void;
  onToggleSidebar: () => void;
}

export const GanttToolbar: React.FC<GanttToolbarProps> = ({
  spaceId,
  dataSource = 'tasks',
  config,
  isDirty,
  readOnly,
  isFullScreen = false,
  timelineDirection,
  activeBaseline = null,
  taskCount,
  onOpenMobileTasks,
  onToggleFullScreen,
  onClearBaseline,
  onGoToday,
  onChangeZoom,
  onAutoFit,
  onExportPng,
  onExportSvg,
  onToggleCriticalPath,
  onChangeGroupBy,
  onChangeSort,
  onToggleSortDir,
  onChangeFilters,
  onResetFilters,
  onToggleClosed,
  onSaveView,
  onDiscardView,
  onOpenCustomize,
  onOpenCreate,
  onToggleSidebar,
}) => {
  const isMobile = useIsMobile(768);
  const isPortfolio = dataSource === 'plans-portfolio';
  const effectiveDirection = timelineDirection ?? config.timelineDirection;
  const [searchOpen, setSearchOpen] = useState(Boolean(config.filters.searchQuery));

  const groupOptions: GanttGroupBy[] = (() => {
    if (spaceId === 'plans') return ['milestone', 'status', 'priority', 'none'];
    if (spaceId === 'work') return ['project', 'workstream', 'status', 'priority', 'none'];
    return ['project', 'status', 'priority', 'none'];
  })();

  const activeFilterCount =
    config.filters.priorities.length + config.filters.statuses.length;

  const togglePriority = (key: TaskPriority) => {
    const exists = config.filters.priorities.includes(key);
    onChangeFilters({
      ...config.filters,
      priorities: exists
        ? config.filters.priorities.filter((p) => p !== key)
        : [...config.filters.priorities, key],
    });
  };

  const toggleStatus = (key: TaskStatus) => {
    const exists = config.filters.statuses.includes(key);
    onChangeFilters({
      ...config.filters,
      statuses: exists
        ? config.filters.statuses.filter((s) => s !== key)
        : [...config.filters.statuses, key],
    });
  };

  if (isMobile) {
    return (
      <div
        data-gantt-export-ignore="true"
        className="bg-[var(--cu-bg-surface)] border-b border-[var(--cu-border)] shrink-0 select-none"
      >
        <div className="min-h-[46px] px-2.5 flex items-center justify-between gap-1.5">
          {/* Start cluster: Tasks Drawer trigger + Today */}
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={onOpenMobileTasks ?? onToggleSidebar}
              className="h-8 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)] active:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-primary)] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              <ListTree className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />
              <span>{isPortfolio ? 'الخطط' : 'المهام'}</span>
              {typeof taskCount === 'number' && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-mono font-extrabold flex items-center justify-center leading-none">
                  {taskCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onGoToday}
              className="h-8 px-2 rounded-lg text-[11px] font-extrabold text-[var(--cu-accent)] active:bg-[var(--cu-accent-soft)] cursor-pointer shrink-0 transition-colors"
            >
              اليوم
            </button>
          </div>

          {/* End cluster: Zoom dropdown, Auto-fit, Customize, + Add */}
          <div className="flex items-center gap-1 shrink-0">
            <DropdownMenu.Root modal={false} dir={effectiveDirection}>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className="h-8 px-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[11px] font-bold text-[var(--cu-text-primary)] flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <span>{ZOOM_LABELS[config.zoomScale]}</span>
                  <ChevronDown className="w-3 h-3 text-[var(--cu-text-muted)]" />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={6}
                  className="z-[230] min-w-[116px] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1 font-['Tajawal']"
                >
                  {(['day', 'week', 'month', 'quarter'] as GanttZoomScale[]).map((scale) => (
                    <DropdownMenu.Item
                      key={scale}
                      onSelect={() => onChangeZoom(scale)}
                      className={`h-8 px-2.5 rounded-lg text-xs font-bold flex items-center justify-between cursor-pointer outline-none ${
                        config.zoomScale === scale
                          ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                          : 'hover:bg-[var(--cu-bg-surface-hover)]'
                      }`}
                    >
                      <span>{ZOOM_LABELS[scale]}</span>
                      {config.zoomScale === scale && <Check className="w-3.5 h-3.5" />}
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>

            <button
              type="button"
              onClick={onAutoFit}
              title="ملاءمة"
              aria-label="ملاءمة تلقائية"
              className="w-8 h-8 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)] active:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-secondary)] flex items-center justify-center cursor-pointer shrink-0"
            >
              <Scan className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onOpenCustomize}
              title="تخصيص"
              aria-label="تخصيص"
              className="w-8 h-8 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)] active:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-secondary)] flex items-center justify-center cursor-pointer shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>

            {!readOnly && !isPortfolio && (
              <button
                type="button"
                onClick={onOpenCreate}
                aria-label="إضافة مهمة"
                className="w-8 h-8 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-[var(--space-primary-fg,#ffffff)] flex items-center justify-center cursor-pointer shadow-xs shrink-0 active:scale-95 transition-all"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
              </button>
            )}
          </div>
        </div>

        {/* Slim dirty bar when autosave disabled */}
        {!config.autosave && isDirty && (
          <div className="px-2.5 py-1 border-t border-amber-500/40 bg-amber-500/12 flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold text-amber-700 dark:text-amber-300 truncate">
              تغييرات غير محفوظة في العرض
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onDiscardView}
                className="h-6 px-2 rounded-md text-[10px] font-bold text-amber-700 dark:text-amber-300 hover:bg-black/10 inline-flex items-center gap-1 cursor-pointer"
              >
                <Undo2 className="w-3 h-3" />
                <span>تراجع</span>
              </button>
              <button
                type="button"
                onClick={onSaveView}
                className="h-6 px-2.5 rounded-md bg-[var(--cu-accent)] text-[var(--space-primary-fg,#ffffff)] text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Save className="w-3 h-3" />
                <span>حفظ</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      data-gantt-export-ignore="true"
      className="bg-[var(--cu-bg-surface)] border-b border-[var(--cu-border)] px-2.5 sm:px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0 select-none"
    >
      {/* Start cluster: Sidebar toggle, Today, Zoom, Auto-fit, Export, Critical path */}
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          title={config.sidebarCollapsed ? 'إظهار قائمة المهام' : 'إخفاء قائمة المهام'}
          aria-label={config.sidebarCollapsed ? 'إظهار قائمة المهام' : 'إخفاء قائمة المهام'}
          className="h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-primary)] flex items-center gap-1 cursor-pointer transition-colors"
        >
          {effectiveDirection === 'ltr' ? (
            config.sidebarCollapsed ? (
              <PanelLeftOpen className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
            ) : (
              <PanelLeftClose className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
            )
          ) : config.sidebarCollapsed ? (
            <PanelRightOpen className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
          ) : (
            <PanelRightClose className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
          )}
          <span className="hidden sm:inline">المهام</span>
        </button>

        <button
          type="button"
          onClick={onGoToday}
          className="h-7 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:border-[var(--cu-accent-border)] hover:text-[var(--cu-accent)] text-[11px] font-extrabold text-[var(--cu-text-primary)] cursor-pointer transition-colors"
        >
          اليوم
        </button>

        {/* Zoom dropdown */}
        <DropdownMenu.Root modal={false} dir={effectiveDirection}>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              className="h-7 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-primary)] flex items-center gap-1 cursor-pointer"
            >
              <span>{ZOOM_LABELS[config.zoomScale]}</span>
              <ChevronDown className="w-3 h-3 text-[var(--cu-text-muted)]" />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="start"
              sideOffset={6}
              className="z-[230] min-w-[120px] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1 font-['Tajawal']"
            >
              {(['day', 'week', 'month', 'quarter'] as GanttZoomScale[]).map((scale) => (
                <DropdownMenu.Item
                  key={scale}
                  onSelect={() => onChangeZoom(scale)}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-between cursor-pointer outline-none ${
                    config.zoomScale === scale
                      ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                      : 'hover:bg-[var(--cu-bg-surface-hover)]'
                  }`}
                >
                  <span>{ZOOM_LABELS[scale]}</span>
                  {config.zoomScale === scale && <Check className="w-3 h-3" />}
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>

        <button
          type="button"
          onClick={onAutoFit}
          title="ملاءمة كل المهام داخل الشاشة"
          className="h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center gap-1 cursor-pointer transition-colors"
        >
          <Scan className="w-3 h-3" />
          <span className="hidden md:inline">ملاءمة تلقائية</span>
        </button>

        {/* Export dropdown */}
        <DropdownMenu.Root modal={false} dir={effectiveDirection}>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              className="h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span className="hidden lg:inline">تصدير</span>
              <ChevronDown className="w-3 h-3 text-[var(--cu-text-muted)]" />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="start"
              sideOffset={6}
              className="z-[230] min-w-[148px] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1 font-['Tajawal']"
            >
              <DropdownMenu.Item
                onSelect={onExportPng}
                className="h-8 px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-2 cursor-pointer outline-none hover:bg-[var(--cu-bg-surface-hover)]"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
                <span>تصدير PNG</span>
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={onExportSvg}
                className="h-8 px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-2 cursor-pointer outline-none hover:bg-[var(--cu-bg-surface-hover)]"
              >
                <FileCode2 className="w-3.5 h-3.5 text-emerald-500" />
                <span>تصدير SVG</span>
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>

        {/* Critical Path Toggle */}
        <button
          type="button"
          onClick={onToggleCriticalPath}
          className={`h-7 px-2 rounded-md border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
            config.toggles.showCriticalPath
              ? 'border-[var(--cu-gantt-critical)] bg-[var(--cu-gantt-critical-soft)] text-[var(--cu-gantt-critical)]'
              : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
          }`}
        >
          <Flame className="w-3 h-3" />
          <span className="hidden sm:inline">المسار الحرج</span>
        </button>

        <span className="hidden xl:block w-px h-4 bg-[var(--cu-border)] mx-0.5" />

        {/* Group By Dropdown (hidden in portfolio mode where plans are always groups) */}
        {!isPortfolio && (
          <DropdownMenu.Root modal={false} dir={effectiveDirection}>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className="h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center gap-1 cursor-pointer"
              >
                <Layers className="w-3 h-3 text-[var(--cu-accent)]" />
                <span className="hidden md:inline text-[var(--cu-text-muted)]">تجميع:</span>
                <span className="text-[var(--cu-text-primary)]">
                  {GROUP_LABELS[config.groupBy]}
                </span>
                <ChevronDown className="w-3 h-3 text-[var(--cu-text-muted)]" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="start"
                sideOffset={6}
                className="z-[230] min-w-[144px] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1 font-['Tajawal']"
              >
                {groupOptions.map((opt) => (
                  <DropdownMenu.Item
                    key={opt}
                    onSelect={() => onChangeGroupBy(opt)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-between cursor-pointer outline-none ${
                      config.groupBy === opt
                        ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                        : 'hover:bg-[var(--cu-bg-surface-hover)]'
                    }`}
                  >
                    <span>{GROUP_LABELS[opt]}</span>
                    {config.groupBy === opt && <Check className="w-3 h-3" />}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        )}

        {/* Sort Dropdown */}
        <DropdownMenu.Root modal={false} dir={effectiveDirection}>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              className="h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center gap-1 cursor-pointer"
            >
              <ArrowUpDown className="w-3 h-3" />
              <span className="hidden lg:inline">{SORT_LABELS[config.sortBy]}</span>
              <ChevronDown className="w-3 h-3 text-[var(--cu-text-muted)]" />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="start"
              sideOffset={6}
              className="z-[230] min-w-[152px] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1 font-['Tajawal']"
            >
              {(['manual', 'startDate', 'dueDate', 'priority', 'title'] as GanttSortBy[]).map(
                (sortOpt) => (
                  <DropdownMenu.Item
                    key={sortOpt}
                    onSelect={() => onChangeSort(sortOpt)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-between cursor-pointer outline-none ${
                      config.sortBy === sortOpt
                        ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                        : 'hover:bg-[var(--cu-bg-surface-hover)]'
                    }`}
                  >
                    <span>{SORT_LABELS[sortOpt]}</span>
                    {config.sortBy === sortOpt && <Check className="w-3 h-3" />}
                  </DropdownMenu.Item>
                )
              )}
              <DropdownMenu.Separator className="my-1 h-px bg-[var(--cu-border)]" />
              <DropdownMenu.Item
                onSelect={onToggleSortDir}
                className="h-7 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-between cursor-pointer outline-none hover:bg-[var(--cu-bg-surface-hover)]"
              >
                <span>{config.sortDir === 'asc' ? 'تصاعدي' : 'تنازلي'}</span>
                {config.sortDir === 'asc' ? (
                  <ArrowUp className="w-3 h-3 text-[var(--cu-accent)]" />
                ) : (
                  <ArrowDown className="w-3 h-3 text-[var(--cu-accent)]" />
                )}
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>

        {/* Filter Popover (hidden in portfolio mode where category pills handle filtering) */}
        {!isPortfolio && (
          <Popover.Root modal={false}>
            <Popover.Trigger asChild>
              <button
                type="button"
                className={`h-7 px-2 rounded-md border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                  activeFilterCount > 0
                    ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                }`}
              >
                <Filter className="w-3 h-3" />
                <span className="hidden sm:inline">تصفية</span>
                {activeFilterCount > 0 && (
                  <span className="min-w-[16px] h-4 px-1 rounded-full bg-[var(--cu-accent)] text-white text-on-accent text-[9px] font-mono font-extrabold flex items-center justify-center">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                dir={effectiveDirection}
                align="start"
                sideOffset={6}
                collisionPadding={12}
                className="z-[235] w-[260px] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-3 space-y-3 font-['Tajawal'] focus:outline-none"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold">تصفية المهام</span>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={onResetFilters}
                      className="text-[10px] font-bold text-[var(--cu-accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      مسح الكل
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold text-[var(--cu-text-muted)]">
                    الأولوية
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CAL_PRIORITY_LIST.map((pr) => {
                      const active = config.filters.priorities.includes(pr.key);
                      return (
                        <button
                          key={pr.key}
                          type="button"
                          onClick={() => togglePriority(pr.key)}
                          className={`h-7 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                            active
                              ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-text-primary)]'
                              : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)]'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: pr.color }}
                          />
                          <span>{pr.labelAr}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold text-[var(--cu-text-muted)]">
                    الحالة
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CAL_STATUS_LIST.map((st) => {
                      const active = config.filters.statuses.includes(st.key);
                      return (
                        <button
                          key={st.key}
                          type="button"
                          onClick={() => toggleStatus(st.key)}
                          className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                            active
                              ? 'ring-1 ring-[var(--cu-accent)]'
                              : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-secondary)]'
                          }`}
                          style={
                            active
                              ? {
                                  backgroundColor: st.softBg,
                                  borderColor: st.color,
                                  color: st.color,
                                }
                              : undefined
                          }
                        >
                          <span
                            className="w-2 h-2 rounded-[2px]"
                            style={{ backgroundColor: st.color }}
                          />
                          <span>{st.labelAr}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}

        {/* Closed toggle */}
        <button
          type="button"
          onClick={onToggleClosed}
          className={`h-7 px-2 rounded-md border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
            config.toggles.showClosed
              ? 'border-[var(--cu-status-done)]/40 bg-[var(--cu-status-done-soft)] text-[var(--cu-status-done)]'
              : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
          }`}
        >
          <CheckCircle2 className="w-3 h-3" />
          <span className="hidden sm:inline">{isPortfolio ? 'المكتملة' : 'المغلقة'}</span>
        </button>

        {/* Assignee popover (hidden in portfolio mode) */}
        {!isPortfolio && (
          <Popover.Root modal={false}>
            <Popover.Trigger asChild>
              <button
                type="button"
                className={`h-7 px-2 rounded-md border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                  config.filters.assigneeMode !== 'all'
                    ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                    : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
                }`}
              >
                {config.filters.assigneeMode === 'all' ? (
                  <Users className="w-3 h-3" />
                ) : (
                  <User className="w-3 h-3" />
                )}
                <span className="hidden lg:inline">
                  {config.filters.assigneeMode === 'all'
                    ? 'المسؤول'
                    : ASSIGNEE_LABELS[config.filters.assigneeMode]}
                </span>
              </button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                dir={effectiveDirection}
                align="start"
                sideOffset={6}
                className="z-[235] w-[164px] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] p-1 font-['Tajawal'] focus:outline-none"
              >
                {(['all', 'me', 'unassigned'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() =>
                      onChangeFilters({ ...config.filters, assigneeMode: mode })
                    }
                    className={`w-full h-8 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-between cursor-pointer ${
                      config.filters.assigneeMode === mode
                        ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                        : 'hover:bg-[var(--cu-bg-surface-hover)]'
                    }`}
                  >
                    <span>{ASSIGNEE_LABELS[mode]}</span>
                    {config.filters.assigneeMode === mode && (
                      <Check className="w-3 h-3" />
                    )}
                  </button>
                ))}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}

        {/* Active Baseline pill */}
        {activeBaseline && (
          <div className="h-7 ps-2 pe-1 rounded-md border border-[var(--cu-accent-border)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10.5px] font-extrabold flex items-center gap-1 max-w-[170px]">
            <span className="truncate">الأساس: {activeBaseline.name}</span>
            {onClearBaseline && (
              <button
                type="button"
                aria-label="إخفاء خط الأساس"
                onClick={onClearBaseline}
                className="w-4 h-4 rounded hover:bg-[var(--cu-accent)]/20 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* End cluster: Search, Save dirty banner, Customize, + Task CTA */}
      <div className="flex flex-wrap items-center gap-1.5">
        {searchOpen ? (
          <div className="relative flex items-center">
            <Search className="w-3 h-3 text-[var(--cu-text-muted)] absolute start-2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={config.filters.searchQuery}
              onChange={(e) =>
                onChangeFilters({ ...config.filters, searchQuery: e.target.value })
              }
              placeholder="بحث..."
              className="w-32 sm:w-40 h-7 ps-6 pe-6 rounded-md border border-[var(--cu-accent)] bg-[var(--cu-bg-input)] text-[11px] font-semibold text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
            />
            <button
              type="button"
              aria-label="إغلاق البحث"
              onClick={() => {
                onChangeFilters({ ...config.filters, searchQuery: '' });
                setSearchOpen(false);
              }}
              className="w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] absolute end-1 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            title="بحث"
            className="h-7 w-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center justify-center cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        )}

        {!config.autosave && isDirty && (
          <div className="flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5">
            <button
              type="button"
              onClick={onSaveView}
              className="h-6 px-2 rounded bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-on-accent text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <Save className="w-3 h-3" />
              <span>حفظ العرض</span>
            </button>
            <button
              type="button"
              onClick={onDiscardView}
              className="h-6 px-1.5 rounded text-[10px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] inline-flex items-center gap-0.5 cursor-pointer"
            >
              <Undo2 className="w-3 h-3" />
              <span>تراجع</span>
            </button>
          </div>
        )}

        {onToggleFullScreen && (
          <button
            type="button"
            onClick={onToggleFullScreen}
            title={isFullScreen ? 'إغلاق ملء الشاشة' : 'ملء الشاشة'}
            aria-label={isFullScreen ? 'إغلاق ملء الشاشة' : 'ملء الشاشة'}
            className={`h-7 w-7 rounded-md border flex items-center justify-center cursor-pointer transition-colors ${
              isFullScreen
                ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
            }`}
          >
            {isFullScreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenCustomize}
          className="h-7 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center gap-1 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">تخصيص</span>
        </button>

        {!readOnly && !isPortfolio && (
          <button
            type="button"
            onClick={onOpenCreate}
            className="h-7 px-2.5 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-[var(--space-primary-fg,#ffffff)] text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shadow-xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>مهمة</span>
          </button>
        )}
      </div>
    </div>
  );
};
