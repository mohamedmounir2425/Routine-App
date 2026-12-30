import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Filter,
  GitBranch,
  Layers,
  ListOrdered,
  ListTree,
  Lock,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { cn } from '../../../lib/utils';
import { useWorkPopoverDismiss } from './useWorkPopoverDismiss';
import { WorkAssigneePopover, type WorkAssigneeOption } from './WorkAssigneePopover';
import { WorkFilterBuilderBody } from './WorkFilterBuilder';
import type { WorkCustomStatus } from './workStatusConfig';
import type { WorkCustomFieldDef } from '../../../types';
import {
  WORK_COLUMN_CATALOG,
  type WorkColumnId,
  type WorkSubtasksMode,
  type WorkViewConfig,
} from './workViewPrefs';
import {
  getActiveFilterCount,
  type WorkFilterState,
  type WorkListGroupBy,
} from './workWorkspaceEngine';

const GROUP_OPTIONS: Array<{ value: WorkListGroupBy; labelEn: string; labelAr: string }> = [
  { value: 'status', labelEn: 'Status', labelAr: 'الحالة' },
  { value: 'assignee', labelEn: 'Assignee', labelAr: 'المسؤول' },
  { value: 'priority', labelEn: 'Priority', labelAr: 'الأولوية' },
  { value: 'tags', labelEn: 'Tags', labelAr: 'الوسوم' },
  { value: 'dueDate', labelEn: 'Due date', labelAr: 'التاريخ' },
  { value: 'project', labelEn: 'List', labelAr: 'القائمة' },
  { value: 'workstream', labelEn: 'Space', labelAr: 'المساحة' },
  { value: 'none', labelEn: 'None', labelAr: 'بدون' },
];

const SUBTASKS_MODES: Array<{
  value: WorkSubtasksMode;
  labelEn: string;
  labelAr: string;
  subEn: string;
  subAr: string;
}> = [
  {
    value: 'collapsed',
    labelEn: 'Collapsed (default)',
    labelAr: 'مطوية (الافتراضي)',
    subEn: 'Show subtasks under parent when expanded',
    subAr: 'تظهر المهام الفرعية عند فتح المهمة',
  },
  {
    value: 'expanded',
    labelEn: 'Expanded',
    labelAr: 'مفتوحة دائماً',
    subEn: 'Display all subtasks beneath parents',
    subAr: 'عرض جميع المهام الفرعية أسفل مهامها',
  },
  {
    value: 'separate',
    labelEn: 'Separate',
    labelAr: 'منفصلة كصفوف',
    subEn: 'List subtasks independently with parent label',
    subAr: 'عرض المهام الفرعية كصفوف مستقلة',
  },
];

const MiniSwitch: React.FC<{ checked: boolean; disabled?: boolean; onToggle: () => void; label: string }> = ({
  checked,
  disabled = false,
  onToggle,
  label,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={onToggle}
    className={cn(
      'w-9 h-5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center disabled:opacity-45 disabled:cursor-default',
      checked ? 'bg-[var(--cu-accent)] justify-end' : 'bg-[var(--cu-border-strong)] justify-start'
    )}
  >
    <span className="w-4 h-4 rounded-full bg-white shadow-xs block" />
  </button>
);

// ============================================================================
// Reusable Searchable Columns / Fields Popover (Toolbar & Table '+' button)
// ============================================================================
interface WorkColumnsPopoverProps {
  dir?: 'ltr' | 'rtl';
  visibleColumns: WorkColumnId[];
  onToggleColumn: (colId: WorkColumnId) => void;
  customFields?: WorkCustomFieldDef[];
  hiddenCustomFieldIds?: string[];
  onToggleCustomField?: (fieldId: string) => void;
  onAddCustomField?: () => void;
  onEditCustomField?: (field: WorkCustomFieldDef) => void;
  canManageCustomFields?: boolean;
  trigger: React.ReactNode;
  align?: 'start' | 'center' | 'end';
}

export const WorkColumnsPopover: React.FC<WorkColumnsPopoverProps> = ({
  dir = 'ltr',
  visibleColumns,
  onToggleColumn,
  customFields = [],
  hiddenCustomFieldIds = [],
  onToggleCustomField,
  onAddCustomField,
  onEditCustomField,
  canManageCustomFields = false,
  trigger,
  align = 'end',
}) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  useWorkPopoverDismiss(open && !isMobile, () => setOpen(false), [triggerRef, contentRef]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return WORK_COLUMN_CATALOG;
    return WORK_COLUMN_CATALOG.filter(
      (c) => c.labelEn.toLowerCase().includes(q) || c.labelAr.toLowerCase().includes(q)
    );
  }, [query]);

  const body = (
    <div dir={dir} className="space-y-2">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          dir="auto"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isRtl ? 'ابحث في الأعمدة...' : 'Search fields...'}
          className="w-full min-h-11 md:min-h-8 md:h-8 ps-8 pe-7 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/20"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={isRtl ? 'مسح' : 'Clear'}
            className="w-7 h-7 md:w-5 md:h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] absolute end-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      <div className="max-h-64 overflow-y-auto space-y-0.5 pe-0.5">
        <div className="px-1.5 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
          <span>{isRtl ? 'الحقول المعروضة' : 'Shown'}</span>
          <span className="tabular-nums font-mono">{visibleColumns.length + 1}</span>
        </div>

        {/* Locked Task Name row */}
        <div className="min-h-11 md:min-h-8 px-2 rounded-md flex items-center justify-between gap-2 text-xs text-[var(--cu-text-muted)] bg-black/[0.02] dark:bg-white/[0.03]">
          <span className="flex items-center gap-2">
            <Lock className="w-3 h-3 shrink-0" />
            <span>{isRtl ? 'اسم المهمة' : 'Task Name'}</span>
          </span>
          <MiniSwitch checked disabled onToggle={() => {}} label="Task Name locked" />
        </div>

        <div className="my-1 mx-1 h-px bg-[var(--cu-border)]" role="separator" />

        {filtered.length === 0 ? (
          <p className="py-4 text-center text-[11px] text-[var(--cu-text-muted)]">
            {isRtl ? 'لا توجد حقول مطابقة' : 'No matching fields'}
          </p>
        ) : (
          filtered.map((col) => {
          const checked = visibleColumns.includes(col.id);
          return (
            <div
              key={col.id}
              onClick={() => onToggleColumn(col.id)}
              className="min-h-11 md:min-h-8 px-2 rounded-md flex items-center justify-between gap-2 text-xs text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
            >
              <span className="truncate font-medium">{isRtl ? col.labelAr : col.labelEn}</span>
              <span onClick={(e) => e.stopPropagation()}>
                <MiniSwitch
                  checked={checked}
                  onToggle={() => onToggleColumn(col.id)}
                  label={isRtl ? col.labelAr : col.labelEn}
                />
              </span>
            </div>
          );
        })
        )}

        {(customFields.length > 0 || (canManageCustomFields && onAddCustomField)) && (
          <div className="pt-2 mt-2 border-t border-[var(--cu-border)] space-y-0.5">
            <div className="px-1.5 py-0.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
              <span>{isRtl ? 'الحقول المخصصة' : 'Custom Fields'}</span>
              <span className="tabular-nums font-mono">{customFields.length}</span>
            </div>
            {customFields.map((cf) => {
              const cfActive = !hiddenCustomFieldIds.includes(cf.id);
              return (
                <div
                  key={cf.id}
                  onClick={() => onToggleCustomField?.(cf.id)}
                  className="min-h-11 md:min-h-8 px-2 rounded-md flex items-center justify-between gap-2 text-xs text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 min-w-0 flex-1">
                    {cf.type === 'formula' && (
                      <span className="text-[9px] font-mono font-bold px-1 py-0.5 rounded bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] leading-none shrink-0">
                        fx
                      </span>
                    )}
                    <span dir="auto" className="truncate font-medium">
                      {cf.name}
                    </span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    {canManageCustomFields && onEditCustomField && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onEditCustomField(cf);
                        }}
                        aria-label={isRtl ? 'تعديل الحقل' : 'Edit field'}
                        className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:bg-[var(--cu-accent-soft)] cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}
                    <MiniSwitch
                      checked={cfActive}
                      onToggle={() => onToggleCustomField?.(cf.id)}
                      label={cf.name}
                    />
                  </div>
                </div>
              );
            })}
            {canManageCustomFields && onAddCustomField && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onAddCustomField();
                }}
                className="w-full min-h-10 md:min-h-8 px-2 mt-1 rounded-md border border-dashed border-[var(--cu-accent)]/50 bg-[var(--cu-accent-soft)]/50 hover:bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isRtl ? 'إضافة حقل مخصص' : 'Add Custom Field'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <>
        <div ref={triggerRef} onClick={() => setOpen(true)} className="inline-flex">
          {trigger}
        </div>
        <ResponsiveOverlay
          open={open}
          onOpenChange={setOpen}
          dir={dir}
          kind="details"
          title={isRtl ? 'إظهار / إخفاء الأعمدة' : 'Show / Hide Columns'}
          bodyClassName="py-3"
        >
          {body}
        </ResponsiveOverlay>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <div ref={triggerRef} className="inline-flex">
          {trigger}
        </div>
      </PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        dir={dir}
        align={align}
        data-work-popover="true"
        className="w-64 p-2.5 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]"
      >
        {body}
      </PopoverContent>
    </Popover>
  );
};

// ============================================================================
// Main Unified Toolbar Controls (for List & Table views)
// ============================================================================
interface WorkViewToolbarControlsProps {
  dir?: 'ltr' | 'rtl';
  allowedGroupBy?: WorkListGroupBy[];
  viewConfig: WorkViewConfig;
  onChangeViewConfig: (patch: Partial<WorkViewConfig>) => void;
  onSaveViewConfig?: () => void;
  onResetViewConfig: () => void;
  hasUnsavedConfig?: boolean;
  filters: WorkFilterState;
  onChangeFilters: (patch: Partial<WorkFilterState>) => void;
  onClearFilters: () => void;
  assigneeOptions: WorkAssigneeOption[];
  unassignedCount: number;
  availableTags: string[];
  statusList?: WorkCustomStatus[];
  customFields?: WorkCustomFieldDef[];
  canPinDescription: boolean;
  isDescriptionPinned: boolean;
  onTogglePinDescription: () => void;
  showExecutionQueue: boolean;
  onToggleExecutionQueue?: () => void;
  executionQueueCount?: { ready: number; blocked: number; hasDeps: boolean };
  onOpenNewTask: () => void;
  hideAddButton?: boolean;
}

type MobileSheetStep =
  | 'root'
  | 'group'
  | 'subtasks'
  | 'columns'
  | 'closed'
  | 'assignee'
  | 'layout';

export const WorkViewToolbarControls: React.FC<WorkViewToolbarControlsProps> = ({
  dir = 'ltr',
  allowedGroupBy,
  viewConfig,
  onChangeViewConfig,
  onSaveViewConfig,
  onResetViewConfig,
  hasUnsavedConfig = false,
  filters,
  onChangeFilters,
  onClearFilters,
  assigneeOptions,
  unassignedCount,
  availableTags,
  statusList,
  customFields = [],
  canPinDescription,
  isDescriptionPinned,
  onTogglePinDescription,
  showExecutionQueue,
  onToggleExecutionQueue,
  executionQueueCount,
  onOpenNewTask,
  hideAddButton = false,
}) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [searchOpen, setSearchOpen] = useState(Boolean(filters.searchQuery));
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [customizeStep, setCustomizeStep] = useState<'root' | 'layout'>('root');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [mobileOptionsOpen, setMobileOptionsOpen] = useState(false);
  const [mobileStep, setMobileStep] = useState<MobileSheetStep>('root');

  useEffect(() => {
    if (!isMobile) return;
    const onOpenFilter = () => setMobileFilterOpen(true);
    const onOpenOptions = () => {
      setMobileStep('root');
      setMobileOptionsOpen(true);
    };
    window.addEventListener('work:open-mobile-filter', onOpenFilter);
    window.addEventListener('work:open-mobile-options', onOpenOptions);
    return () => {
      window.removeEventListener('work:open-mobile-filter', onOpenFilter);
      window.removeEventListener('work:open-mobile-options', onOpenOptions);
    };
  }, [isMobile]);

  const activeFilterCount = getActiveFilterCount(filters);
  const visibleGroupOptions = useMemo(
    () =>
      allowedGroupBy
        ? GROUP_OPTIONS.filter((g) => allowedGroupBy.includes(g.value))
        : GROUP_OPTIONS,
    [allowedGroupBy]
  );
  const groupableCustomFields = useMemo(
    () =>
      customFields.filter(
        (cf) => cf.type === 'dropdown' || cf.type === 'checkbox' || cf.type === 'text'
      ),
    [customFields]
  );
  const activeCustomGroupField =
    typeof viewConfig.groupBy === 'string' && viewConfig.groupBy.startsWith('cf:')
      ? customFields.find((cf) => cf.id === viewConfig.groupBy.slice(3))
      : undefined;
  const activeGroupMeta = activeCustomGroupField
    ? {
        value: viewConfig.groupBy,
        labelEn: activeCustomGroupField.name,
        labelAr: activeCustomGroupField.name,
      }
    : visibleGroupOptions.find((g) => g.value === viewConfig.groupBy) ??
      visibleGroupOptions[0] ??
      GROUP_OPTIONS[0];

  const handleToggleColumn = (colId: WorkColumnId) => {
    const exists = viewConfig.visibleColumns.includes(colId);
    const next = exists
      ? viewConfig.visibleColumns.filter((c) => c !== colId)
      : [...viewConfig.visibleColumns, colId];
    onChangeViewConfig({ visibleColumns: next });
  };

  const openSearch = () => {
    setSearchOpen(true);
    requestAnimationFrame(() => searchInputRef.current?.focus());
  };

  const filterPanelBody = (
    <WorkFilterBuilderBody
      dir={dir}
      filters={filters}
      onChangeFilters={onChangeFilters}
      onClearFilters={onClearFilters}
      statusList={statusList}
      availableTags={availableTags}
      assigneeOptions={assigneeOptions}
      customFields={customFields}
    />
  );

  const groupPanelBody = (
    <div dir={dir} className="space-y-1">
      <div className="px-2 pb-1 flex items-center justify-between border-b border-[var(--cu-border)]">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
          {isRtl ? 'تجميع حسب' : 'Group by'}
        </span>
        <button
          type="button"
          onClick={() =>
            onChangeViewConfig({
              groupDirection: viewConfig.groupDirection === 'asc' ? 'desc' : 'asc',
            })
          }
          className="min-h-9 md:min-h-6 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer hover:bg-[var(--cu-bg-surface-hover)]"
        >
          {viewConfig.groupDirection === 'asc' ? (
            <>
              <ArrowUp className="w-3 h-3" />
              <span>{isRtl ? 'تصاعدي' : 'Asc'}</span>
            </>
          ) : (
            <>
              <ArrowDown className="w-3 h-3" />
              <span>{isRtl ? 'تنازلي' : 'Desc'}</span>
            </>
          )}
        </button>
      </div>
      {visibleGroupOptions.map((opt) => {
        const active = viewConfig.groupBy === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChangeViewConfig({ groupBy: opt.value })}
            className={cn(
              'w-full min-h-11 md:min-h-8 px-2 rounded-md flex items-center justify-between gap-2 text-xs hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer text-start',
              active
                ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-bold'
                : 'text-[var(--cu-text-primary)]'
            )}
          >
            <span>{isRtl ? opt.labelAr : opt.labelEn}</span>
            {active && <Check className="w-3.5 h-3.5 shrink-0" />}
          </button>
        );
      })}
      {groupableCustomFields.length > 0 && (
        <div className="pt-1 mt-1 border-t border-[var(--cu-border)] space-y-0.5">
          <div className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
            {isRtl ? 'الحقول المخصصة' : 'Custom Fields'}
          </div>
          {groupableCustomFields.map((cf) => {
            const key = `cf:${cf.id}` as WorkListGroupBy;
            const active = viewConfig.groupBy === key;
            return (
              <button
                key={cf.id}
                type="button"
                onClick={() => onChangeViewConfig({ groupBy: key })}
                className={cn(
                  'w-full min-h-11 md:min-h-8 px-2 rounded-md flex items-center justify-between gap-2 text-xs hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer text-start',
                  active
                    ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-bold'
                    : 'text-[var(--cu-text-primary)]'
                )}
              >
                <span dir="auto" className="truncate">
                  {cf.name}
                </span>
                {active && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  const subtasksPanelBody = (
    <div dir={dir} className="space-y-0.5">
      <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)] border-b border-[var(--cu-border)]">
        {isRtl ? 'عرض المهام الفرعية' : 'Show subtasks'}
      </div>
      {SUBTASKS_MODES.map((mode) => {
        const active = viewConfig.subtasksMode === mode.value;
        return (
          <button
            key={mode.value}
            type="button"
            onClick={() => onChangeViewConfig({ subtasksMode: mode.value })}
            className={cn(
              'w-full min-h-11 md:min-h-10 px-2 py-1.5 rounded-md flex items-center justify-between gap-2 text-start hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer',
              active && 'bg-[var(--cu-accent-soft)]'
            )}
          >
            <div className="min-w-0">
              <div className={cn('text-xs font-semibold', active ? 'text-[var(--cu-accent)]' : 'text-[var(--cu-text-primary)]')}>
                {isRtl ? mode.labelAr : mode.labelEn}
              </div>
              <div className="text-[10.5px] text-[var(--cu-text-muted)] truncate">
                {isRtl ? mode.subAr : mode.subEn}
              </div>
            </div>
            {active && <Check className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />}
          </button>
        );
      })}
    </div>
  );

  const closedPanelBody = (
    <div dir={dir} className="space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-[var(--cu-text-primary)]">
          {isRtl ? 'المهام المكتملة' : 'Tasks'}
        </span>
        <MiniSwitch
          checked={filters.showCompleted}
          onToggle={() => onChangeFilters({ showCompleted: !filters.showCompleted })}
          label={isRtl ? 'المهام المكتملة' : 'Closed tasks'}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-[var(--cu-text-primary)]">
          {isRtl ? 'المهام الفرعية المكتملة' : 'Subtasks'}
        </span>
        <MiniSwitch
          checked={Boolean(filters.showClosedSubtasks)}
          onToggle={() => onChangeFilters({ showClosedSubtasks: !filters.showClosedSubtasks })}
          label={isRtl ? 'المهام الفرعية المكتملة' : 'Closed subtasks'}
        />
      </div>
    </div>
  );

  const renderLayoutOptions = (onBack: () => void) => (
    <div dir={dir} className="space-y-2.5 text-xs">
      <button
        type="button"
        onClick={onBack}
        className="w-full min-h-11 md:min-h-8 px-1.5 rounded-md flex items-center gap-1.5 font-bold text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] border-b border-[var(--cu-border)] cursor-pointer"
      >
        {dir === 'ltr' ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        <span>{isRtl ? 'خيارات التخطيط' : 'Layout options'}</span>
      </button>

      <div className="space-y-1.5">
        <span className="block px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
          {isRtl ? 'تخطيط الصفحة' : 'Page layout'}
        </span>
        <div className="flex items-center justify-between px-1 py-0.5">
          <span>{isRtl ? 'إظهار الحالات الفارغة' : 'Show empty statuses'}</span>
          <MiniSwitch
            checked={viewConfig.showEmptyStatuses}
            onToggle={() => onChangeViewConfig({ showEmptyStatuses: !viewConfig.showEmptyStatuses })}
            label="Show empty statuses"
          />
        </div>
        {canPinDescription && (
          <div className="flex items-center justify-between px-1 py-0.5">
            <span>{isRtl ? 'تثبيت وصف القائمة' : 'Pin description'}</span>
            <MiniSwitch
              checked={isDescriptionPinned}
              onToggle={onTogglePinDescription}
              label="Pin description"
            />
          </div>
        )}
        <div className="flex items-center justify-between px-1 py-0.5">
          <span>{isRtl ? 'التفاف النص' : 'Wrap text'}</span>
          <MiniSwitch
            checked={viewConfig.wrapText}
            onToggle={() => onChangeViewConfig({ wrapText: !viewConfig.wrapText })}
            label="Wrap text"
          />
        </div>
        <div className="flex items-center justify-between px-1 py-0.5">
          <span>{isRtl ? 'إظهار موقع المهمة' : 'Show task locations'}</span>
          <MiniSwitch
            checked={viewConfig.showTaskLocations}
            onToggle={() => onChangeViewConfig({ showTaskLocations: !viewConfig.showTaskLocations })}
            label="Show task locations"
          />
        </div>
      </div>

      <div className="my-1 h-px bg-[var(--cu-border)]" role="separator" />

      <div className="space-y-1.5">
        <span className="block px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
          {isRtl ? 'إظهار المهام' : 'Task visibility'}
        </span>
        <div className="flex items-center justify-between px-1 py-0.5">
          <span>{isRtl ? 'المهام المكتملة' : 'Show closed tasks'}</span>
          <MiniSwitch
            checked={filters.showCompleted}
            onToggle={() => onChangeFilters({ showCompleted: !filters.showCompleted })}
            label="Show closed tasks"
          />
        </div>
        <div className="flex items-center justify-between px-1 py-0.5">
          <span>{isRtl ? 'المهام الفرعية المكتملة' : 'Show closed subtasks'}</span>
          <MiniSwitch
            checked={Boolean(filters.showClosedSubtasks)}
            onToggle={() => onChangeFilters({ showClosedSubtasks: !filters.showClosedSubtasks })}
            label="Show closed subtasks"
          />
        </div>
      </div>

      <div className="my-1 h-px bg-[var(--cu-border)]" role="separator" />

      <div className="space-y-1.5">
        <span className="block px-1 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
          {isRtl ? 'إعدادات العرض' : 'View settings'}
        </span>
        <div className="flex items-center justify-between px-1 py-0.5">
          <span>{isRtl ? 'البدء بوضع مهامي' : 'Default to Me Mode'}</span>
          <MiniSwitch
            checked={viewConfig.defaultToMeMode}
            onToggle={() => onChangeViewConfig({ defaultToMeMode: !viewConfig.defaultToMeMode })}
            label="Default to Me Mode"
          />
        </div>
        <button
          type="button"
          onClick={onResetViewConfig}
          className="w-full min-h-11 md:min-h-8 px-2 rounded-md border border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center justify-center gap-1.5 text-xs font-semibold text-danger-text cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isRtl ? 'استعادة الافتراضي' : 'Reset view to defaults'}</span>
        </button>
      </div>
    </div>
  );

  const renderCustomizeRoot = (onOpenLayout: () => void) => (
    <div dir={dir} className="space-y-1.5 text-xs">
      <div className="px-1 pb-1 text-xs font-extrabold text-[var(--cu-text-primary)] border-b border-[var(--cu-border)]">
        {isRtl ? 'تخصيص العرض' : 'Customize view'}
      </div>

      <div className="flex items-center justify-between px-1 py-0.5">
        <span>{isRtl ? 'إظهار الحالات الفارغة' : 'Show empty statuses'}</span>
        <MiniSwitch
          checked={viewConfig.showEmptyStatuses}
          onToggle={() => onChangeViewConfig({ showEmptyStatuses: !viewConfig.showEmptyStatuses })}
          label="Show empty statuses"
        />
      </div>
      <div className="flex items-center justify-between px-1 py-0.5">
        <span>{isRtl ? 'التفاف النص' : 'Wrap text'}</span>
        <MiniSwitch
          checked={viewConfig.wrapText}
          onToggle={() => onChangeViewConfig({ wrapText: !viewConfig.wrapText })}
          label="Wrap text"
        />
      </div>
      <div className="flex items-center justify-between px-1 py-0.5">
        <span>{isRtl ? 'إظهار موقع المهمة' : 'Show task locations'}</span>
        <MiniSwitch
          checked={viewConfig.showTaskLocations}
          onToggle={() => onChangeViewConfig({ showTaskLocations: !viewConfig.showTaskLocations })}
          label="Show task locations"
        />
      </div>
      {canPinDescription && (
        <div className="flex items-center justify-between px-1 py-0.5">
          <span className="flex items-center gap-1.5">
            <Pin className="w-3 h-3 text-[var(--cu-text-muted)]" />
            <span>{isRtl ? 'تثبيت الوصف' : 'Pin description'}</span>
          </span>
          <MiniSwitch
            checked={isDescriptionPinned}
            onToggle={onTogglePinDescription}
            label="Pin description"
          />
        </div>
      )}

      <button
        type="button"
        onClick={onOpenLayout}
        className="w-full min-h-11 md:min-h-8 px-1.5 rounded-md flex items-center justify-between text-xs font-semibold text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
      >
        <span>{isRtl ? 'خيارات التخطيط' : 'Layout options'}</span>
        {dir === 'ltr' ? <ChevronRight className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" /> : <ChevronLeft className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />}
      </button>

      <div className="my-1 h-px bg-[var(--cu-border)]" role="separator" />

      <div className="flex items-center justify-between px-1 py-0.5">
        <span>{isRtl ? 'حفظ تلقائي' : 'Autosave view'}</span>
        <MiniSwitch
          checked={viewConfig.autosave}
          onToggle={() => onChangeViewConfig({ autosave: !viewConfig.autosave })}
          label="Autosave view"
        />
      </div>
      {!viewConfig.autosave && onSaveViewConfig && (
        <button
          type="button"
          onClick={onSaveViewConfig}
          disabled={!hasUnsavedConfig}
          className="w-full min-h-11 md:min-h-8 px-2 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{isRtl ? 'حفظ العرض' : 'Save view'}</span>
        </button>
      )}
      <button
        type="button"
        onClick={onResetViewConfig}
        className="w-full min-h-11 md:min-h-8 px-2 rounded-md hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center gap-1.5 text-xs font-semibold text-[var(--cu-text-secondary)] hover:text-danger-text cursor-pointer"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>{isRtl ? 'استعادة الافتراضي' : 'Reset view to defaults'}</span>
      </button>
    </div>
  );

  // Mobile (< md) compact toolbar -> Search + Filter + View Options sheet + Add
  if (isMobile) {
    return (
      <div className="flex items-center gap-1.5 w-full">
        {searchOpen || filters.searchQuery ? (
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              dir="auto"
              value={filters.searchQuery}
              onChange={(e) => onChangeFilters({ searchQuery: e.target.value })}
              placeholder={isRtl ? 'بحث...' : 'Search...'}
              className="w-full min-h-11 ps-8 pe-8 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
            />
            <button
              type="button"
              onClick={() => {
                onChangeFilters({ searchQuery: '' });
                setSearchOpen(false);
              }}
              aria-label={isRtl ? 'إغلاق البحث' : 'Close search'}
              className="min-w-9 min-h-9 rounded flex items-center justify-center text-[var(--cu-text-muted)] absolute end-1 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={openSearch}
            aria-label={isRtl ? 'بحث' : 'Search'}
            className="min-h-11 min-w-11 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] flex items-center justify-center cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setMobileFilterOpen(true)}
          className={cn(
            'min-h-11 px-3 rounded-md border text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0',
            activeFilterCount > 0
              ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
              : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)]'
          )}
        >
          <Filter className="w-3.5 h-3.5" />
          <span>{isRtl ? 'فلتر' : 'Filter'}</span>
          {activeFilterCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-sm bg-[var(--cu-accent)] text-white text-[10px] font-bold tabular-nums leading-none">
              {activeFilterCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileStep('root');
            setMobileOptionsOpen(true);
          }}
          className="min-h-11 px-3 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>{isRtl ? 'خيارات' : 'View'}</span>
        </button>

        {!hideAddButton && (
          <button
            type="button"
            onClick={onOpenNewTask}
            className="ms-auto min-h-11 min-w-11 px-3 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
          </button>
        )}

        <ResponsiveOverlay
          open={mobileFilterOpen}
          onOpenChange={setMobileFilterOpen}
          dir={dir}
          kind="details"
          title={isRtl ? 'تصفية المهام' : 'Filters'}
          bodyClassName="py-3"
        >
          {filterPanelBody}
        </ResponsiveOverlay>

        <ResponsiveOverlay
          open={mobileOptionsOpen}
          onOpenChange={setMobileOptionsOpen}
          dir={dir}
          kind="details"
          title={isRtl ? 'خيارات العرض' : 'View Options'}
          bodyClassName="py-3"
        >
          {mobileStep === 'root' && (
            <div dir={dir} className="space-y-1">
              {[
                { key: 'group' as const, icon: <Layers className="w-4 h-4" />, label: isRtl ? 'تجميع حسب' : 'Group by', val: isRtl ? activeGroupMeta.labelAr : activeGroupMeta.labelEn },
                { key: 'subtasks' as const, icon: <GitBranch className="w-4 h-4" />, label: isRtl ? 'المهام الفرعية' : 'Subtasks', val: viewConfig.subtasksMode },
                { key: 'columns' as const, icon: <Columns3 className="w-4 h-4" />, label: isRtl ? 'الأعمدة' : 'Columns', val: `${viewConfig.visibleColumns.length + 1}` },
                { key: 'closed' as const, icon: <CheckCircle2 className="w-4 h-4" />, label: isRtl ? 'المكتملة' : 'Closed', val: filters.showCompleted ? 'ON' : 'OFF' },
                { key: 'layout' as const, icon: <SlidersHorizontal className="w-4 h-4" />, label: isRtl ? 'تخصيص وتخطيط' : 'Customize & Layout', val: '' },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setMobileStep(item.key)}
                  className="w-full min-h-11 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <span className="text-[var(--cu-text-muted)]">{item.icon}</span>
                    <span>{item.label}</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-[var(--cu-text-muted)]">
                    {item.val && <span className="text-[11px] capitalize">{item.val}</span>}
                    {dir === 'ltr' ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                  </span>
                </button>
              ))}

              <div className="pt-2 flex items-center justify-between px-2">
                <span className="text-xs font-semibold">{isRtl ? 'وضع مهامي (Me Mode)' : 'Me Mode'}</span>
                <MiniSwitch
                  checked={Boolean(filters.meMode)}
                  onToggle={() => onChangeFilters({ meMode: !filters.meMode })}
                  label="Me Mode"
                />
              </div>

              {onToggleExecutionQueue && (
                <div className="flex items-center justify-between px-2">
                  <span className="text-xs font-semibold">{isRtl ? 'ترتيب التنفيذ' : 'Execution queue'}</span>
                  <MiniSwitch
                    checked={showExecutionQueue}
                    onToggle={onToggleExecutionQueue}
                    label="Execution queue"
                  />
                </div>
              )}

              <div className="pt-2 border-t border-[var(--cu-border)]">
                <WorkAssigneePopover
                  dir={dir}
                  mode="multi"
                  options={assigneeOptions}
                  unassignedCount={unassignedCount}
                  selectedIds={filters.assigneeIds ?? []}
                  onChangeIds={(nextIds) => onChangeFilters({ assigneeIds: nextIds })}
                  className="w-full justify-between px-2.5 border border-[var(--cu-border)] bg-[var(--cu-bg-surface)]"
                />
              </div>
            </div>
          )}

          {mobileStep !== 'root' && mobileStep !== 'layout' && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setMobileStep('root')}
                className="w-full min-h-11 px-1.5 rounded-md flex items-center gap-1.5 text-xs font-bold border-b border-[var(--cu-border)] cursor-pointer"
              >
                {dir === 'ltr' ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                <span>{isRtl ? 'رجوع' : 'Back'}</span>
              </button>
              {mobileStep === 'group' && groupPanelBody}
              {mobileStep === 'subtasks' && subtasksPanelBody}
              {mobileStep === 'closed' && closedPanelBody}
              {mobileStep === 'columns' && (
            <div className="space-y-1">
              <div className="min-h-11 px-2 rounded-md flex items-center justify-between gap-2 text-xs text-[var(--cu-text-muted)] bg-black/[0.02] dark:bg-white/[0.03]">
                <span className="flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>{isRtl ? 'اسم المهمة' : 'Task Name'}</span>
                </span>
                <MiniSwitch checked disabled onToggle={() => {}} label={isRtl ? 'اسم المهمة' : 'Task Name'} />
              </div>
              {WORK_COLUMN_CATALOG.map((col) => {
                const checked = viewConfig.visibleColumns.includes(col.id);
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => handleToggleColumn(col.id)}
                    className="w-full min-h-11 px-2 rounded-md flex items-center justify-between text-xs cursor-pointer"
                  >
                    <span>{isRtl ? col.labelAr : col.labelEn}</span>
                    <MiniSwitch
                      checked={checked}
                      onToggle={() => handleToggleColumn(col.id)}
                      label={isRtl ? col.labelAr : col.labelEn}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {mobileStep === 'layout' && (
        <div className="space-y-3">
          {renderLayoutOptions(() => setMobileStep('root'))}
          <div className="pt-2 border-t border-[var(--cu-border)] space-y-2 text-xs">
            <div className="flex items-center justify-between px-1 min-h-11">
              <span className="font-semibold">{isRtl ? 'حفظ تلقائي' : 'Autosave view'}</span>
              <MiniSwitch
                checked={viewConfig.autosave}
                onToggle={() => onChangeViewConfig({ autosave: !viewConfig.autosave })}
                label={isRtl ? 'حفظ تلقائي' : 'Autosave view'}
              />
            </div>
            {!viewConfig.autosave && onSaveViewConfig && (
              <button
                type="button"
                onClick={onSaveViewConfig}
                disabled={!hasUnsavedConfig}
                className="w-full min-h-11 px-3 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isRtl ? 'حفظ العرض' : 'Save view'}</span>
              </button>
            )}
          </div>
        </div>
      )}
        </ResponsiveOverlay>
      </div>
    );
  }

  // Desktop (>= md) ClickUp Row 3 Toolbar
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 w-full">
      {/* Start pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="h-7 px-2.5 rounded-md bg-[var(--cu-accent-soft)]/75 border border-[var(--cu-accent)]/25 text-[11px] font-bold text-[var(--cu-accent)] flex items-center gap-1.5 cursor-pointer hover:bg-[var(--cu-accent-soft)] transition-colors"
            >
              <Layers className="w-3 h-3 shrink-0" />
              <span>
                {isRtl ? `تجميع: ${activeGroupMeta.labelAr}` : `Group: ${activeGroupMeta.labelEn}`}
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-56 p-2 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]">
            {groupPanelBody}
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={cn(
                'h-7 px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors',
                viewConfig.subtasksMode !== 'collapsed'
                  ? 'border-[var(--cu-accent)]/40 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                  : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
              )}
            >
              <ListTree className="w-3 h-3 shrink-0" />
              <span>{isRtl ? 'المهام الفرعية' : 'Subtasks'}</span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-64 p-2 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]">
            {subtasksPanelBody}
          </PopoverContent>
        </Popover>

        {onToggleExecutionQueue && (
          <button
            type="button"
            aria-pressed={showExecutionQueue}
            onClick={onToggleExecutionQueue}
            className={cn(
              'h-7 px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors',
              showExecutionQueue
                ? 'border-[var(--cu-accent)]/40 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
            )}
          >
            <ListOrdered className="w-3 h-3 shrink-0" />
            <span>{isRtl ? 'ترتيب التنفيذ' : 'Queue'}</span>
            {executionQueueCount?.hasDeps && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold tabular-nums">
                <span className="rounded bg-success-soft px-1 text-success-text">
                  {executionQueueCount.ready}
                </span>
                {executionQueueCount.blocked > 0 && (
                  <span className="rounded bg-warning-soft px-1 text-warning-text">
                    {executionQueueCount.blocked}
                  </span>
                )}
              </span>
            )}
          </button>
        )}
      </div>

      {/* End controls */}
      <div className="flex flex-wrap items-center gap-1.5">
        <WorkColumnsPopover
          dir={dir}
          visibleColumns={viewConfig.visibleColumns}
          onToggleColumn={handleToggleColumn}
          trigger={
            <button
              type="button"
              className="h-7 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Columns3 className="w-3 h-3" />
              <span>{isRtl ? 'الأعمدة' : 'Columns'}</span>
            </button>
          }
        />

        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={cn(
                'h-7 px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors',
                activeFilterCount > 0
                  ? 'border-[var(--cu-accent)]/40 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                  : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
              )}
            >
              <Filter className="w-3 h-3" />
              <span>{isRtl ? 'فلتر' : 'Filter'}</span>
              {activeFilterCount > 0 && (
                <span className="px-1.5 rounded bg-[var(--cu-accent)] text-white text-[10px] font-bold tabular-nums leading-4">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            dir={dir}
            data-work-popover="true"
            onInteractOutside={(e) => {
              const target = e.target as HTMLElement | null;
              if (target?.closest('[data-work-popover="true"], [data-radix-popper-content-wrapper]')) {
                e.preventDefault();
              }
            }}
            className="w-[560px] max-w-[calc(100vw-24px)] p-3 rounded-[var(--cu-radius-lg)] border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]"
          >
            {filterPanelBody}
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={cn(
                'h-7 px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors',
                filters.showCompleted || filters.showClosedSubtasks
                  ? 'border-[var(--cu-status-done)]/40 bg-[var(--cu-status-done-soft)] text-[var(--cu-status-done)]'
                  : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
              )}
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>{isRtl ? 'المكتملة' : 'Closed'}</span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-52 p-3 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]">
            {closedPanelBody}
          </PopoverContent>
        </Popover>

        <WorkAssigneePopover
          dir={dir}
          mode="multi"
          align="end"
          options={assigneeOptions}
          unassignedCount={unassignedCount}
          selectedIds={filters.assigneeIds ?? []}
          onChangeIds={(nextIds) => onChangeFilters({ assigneeIds: nextIds })}
          className="border border-[var(--cu-border)] bg-[var(--cu-bg-app)] h-7"
        />

        {/* Quick Me Mode toggle */}
        <button
          type="button"
          aria-pressed={Boolean(filters.meMode)}
          onClick={() => onChangeFilters({ meMode: !filters.meMode })}
          title={isRtl ? 'مهامي فقط (Me Mode)' : 'Me Mode'}
          className={cn(
            'h-7 px-2 rounded-md border text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors',
            filters.meMode
              ? 'border-[var(--cu-accent)] bg-[var(--cu-accent)] text-white'
              : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)]'
          )}
        >
          <span>{isRtl ? 'أنا' : 'Me'}</span>
        </button>

        {/* Expandable Search */}
        {searchOpen || filters.searchQuery ? (
          <div className="relative w-44 sm:w-52">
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
              className="w-full h-7 ps-7 pe-6 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)]"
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
            className="w-7 h-7 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center justify-center cursor-pointer transition-colors"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Customize + Layout Options */}
        <Popover onOpenChange={(next) => { if (!next) setCustomizeStep('root'); }}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="h-7 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span className="hidden xl:inline">{isRtl ? 'تخصيص' : 'Customize'}</span>
              {hasUnsavedConfig && (
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--cu-accent)] shrink-0" />
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64 p-2.5 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]">
            {customizeStep === 'root'
              ? renderCustomizeRoot(() => setCustomizeStep('layout'))
              : renderLayoutOptions(() => setCustomizeStep('root'))}
          </PopoverContent>
        </Popover>

        {!hideAddButton && (
          <button
            type="button"
            onClick={onOpenNewTask}
            className="h-7 px-3 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-xs"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>{isRtl ? 'إضافة مهمة' : 'Add Task'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
