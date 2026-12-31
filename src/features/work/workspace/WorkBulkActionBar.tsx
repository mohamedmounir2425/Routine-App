import React, { useMemo, useState } from 'react';
import {
  Archive,
  Calendar,
  ChevronDown,
  Code2,
  Copy,
  Download,
  FileArchive,
  Flag,
  FolderInput,
  Loader2,
  MoreHorizontal,
  Sun,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../../components/ui/dropdown-menu';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { useIsMobile } from '../../../hooks/useIsMobile';
import type { LifeProject, TaskPriority, TaskStatus, Workstream } from '../../../types';
import { CLICKUP_PRIORITIES } from '../design/clickupTokens';
import { ClickUpDateRangePicker } from './ClickUpDateRangePicker';
import { WorkAssigneePopover, type WorkAssigneeOption } from './WorkAssigneePopover';
import { WorkCompactSelect, type WorkCompactSelectOption } from './WorkCompactSelect';
import { WorkStatusIcon } from './WorkStatusIcon';
import { WorkTagsPopover } from './WorkTagsPopover';
import type { WorkCustomStatus } from './workStatusConfig';

export interface WorkBulkActionBarProps {
  dir?: 'ltr' | 'rtl';
  selectedCount: number;
  readOnly?: boolean;
  statusList: WorkCustomStatus[];
  assigneeOptions: WorkAssigneeOption[];
  availableTags: string[];
  projects: LifeProject[];
  workstreams: Workstream[];
  onClear: () => void;
  onBulkStatus: (status: WorkCustomStatus) => Promise<void>;
  onBulkAssignees: (selectedIds: string[]) => Promise<void>;
  onCreateExternalAssignee?: (name: string) => WorkAssigneeOption;
  onRemoveExternalAssignee?: (id: string) => void;
  onBulkDates: (dates: { startDate?: string; dueDate?: string }) => Promise<void>;
  onBulkTags: (tags: string[]) => Promise<void>;
  onBulkMove: (locationKey: string) => Promise<void>;
  onBulkDuplicate: () => Promise<void>;
  onBulkPriority: (priority: TaskPriority) => Promise<void>;
  onBulkArchive: () => Promise<void>;
  onBulkDelete: () => Promise<void>;
  allSelectedInDailyPlan?: boolean;
  onBulkToggleDailyPlan?: () => Promise<void>;
  selectedAttachmentCount?: number;
  onBulkCopyForAi?: () => Promise<void>;
  onBulkDownloadAttachments?: () => Promise<void>;
  onBulkDownloadAttachmentsZip?: () => Promise<void>;
}

export const WorkBulkActionBar: React.FC<WorkBulkActionBarProps> = ({
  dir = 'ltr',
  selectedCount,
  readOnly = false,
  statusList,
  assigneeOptions,
  availableTags,
  projects,
  workstreams,
  onClear,
  onBulkStatus,
  onBulkAssignees,
  onCreateExternalAssignee,
  onRemoveExternalAssignee,
  onBulkDates,
  onBulkTags,
  onBulkMove,
  onBulkDuplicate,
  onBulkPriority,
  onBulkArchive,
  onBulkDelete,
  allSelectedInDailyPlan = false,
  onBulkToggleDailyPlan,
  selectedAttachmentCount = 0,
  onBulkCopyForAi,
  onBulkDownloadAttachments,
  onBulkDownloadAttachmentsZip,
}) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [copyingAi, setCopyingAi] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);

  const handleCopyAi = async () => {
    if (!onBulkCopyForAi || copyingAi) return;
    setCopyingAi(true);
    try {
      await onBulkCopyForAi();
    } finally {
      setCopyingAi(false);
    }
  };

  const handleDownloadAll = async () => {
    if (!onBulkDownloadAttachments || downloadingAll || selectedAttachmentCount === 0) return;
    setDownloadingAll(true);
    try {
      await onBulkDownloadAttachments();
    } finally {
      setDownloadingAll(false);
    }
  };

  const handleDownloadZip = async () => {
    if (!onBulkDownloadAttachmentsZip || downloadingAll || selectedAttachmentCount === 0) return;
    setDownloadingAll(true);
    try {
      await onBulkDownloadAttachmentsZip();
    } finally {
      setDownloadingAll(false);
    }
  };

  const statusOptions = useMemo<WorkCompactSelectOption[]>(
    () =>
      statusList.map((s) => ({
        value: s.id,
        label: s.label,
        color: s.color,
        icon: <WorkStatusIcon category={s.category} color={s.color} size="sm" />,
        group:
          s.category === 'not_started'
            ? isRtl ? 'لم تبدأ' : 'Not started'
            : s.category === 'closed'
            ? isRtl ? 'مكتملة' : 'Closed'
            : isRtl ? 'نشطة' : 'Active',
      })),
    [statusList, isRtl]
  );

  const priorityOptions = useMemo<WorkCompactSelectOption[]>(
    () =>
      CLICKUP_PRIORITIES.map((p) => ({
        value: p.key,
        label: isRtl ? p.labelAr : p.labelEn,
        icon: <Flag className="w-3.5 h-3.5" style={{ color: p.color, fill: p.color }} />,
      })),
    [isRtl]
  );

  const moveOptions = useMemo<WorkCompactSelectOption[]>(() => {
    const out: WorkCompactSelectOption[] = [
      { value: 'unassigned', label: isRtl ? 'بدون تصنيف' : 'Unassigned' },
    ];
    for (const ws of workstreams) {
      out.push({
        value: `ws:${ws.id}`,
        label: ws.name,
        group: isRtl ? 'المساحات' : 'Spaces',
        color: ws.color,
      });
    }
    for (const p of projects) {
      out.push({
        value: `proj:${p.id}`,
        label: p.title,
        group: isRtl ? 'القوائم' : 'Lists',
        color: p.color,
      });
    }
    return out;
  }, [projects, workstreams, isRtl]);

  if (selectedCount === 0 || readOnly) return null;

  const btnCls =
    'min-h-11 md:min-h-8 px-2.5 rounded-md text-xs font-semibold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 whitespace-nowrap';

  return (
    <>
      <div
        dir={dir}
        data-work-popover="true"
        className="fixed inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom))] md:bottom-5 flex justify-center px-3 pointer-events-none z-[calc(var(--z-popover)-1)]"
      >
        <div className="pointer-events-auto max-w-full overflow-x-auto no-scrollbar rounded-xl bg-[var(--cu-bg-elevated)]/95 backdrop-blur-md text-[var(--cu-text-primary)] border border-[var(--cu-border-strong)] shadow-[0_14px_34px_-8px_rgba(15,23,42,0.22)] dark:shadow-[0_18px_40px_-8px_rgba(0,0,0,0.65)] ring-1 ring-[var(--cu-accent-border)]/40 px-2 py-1.5 flex items-center gap-1">
          {/* Selected count + Clear */}
          <button
            type="button"
            onClick={onClear}
            className="min-h-11 md:min-h-8 px-2.5 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 tabular-nums shadow-xs"
          >
            <span>
              {isRtl
                ? `${selectedCount} محددة`
                : `${selectedCount} ${selectedCount === 1 ? 'Task' : 'Tasks'} selected`}
            </span>
            <X className="w-3.5 h-3.5 opacity-90" />
          </button>

          <span aria-hidden="true" className="w-px h-5 bg-[var(--cu-border-strong)] mx-1 shrink-0" />

          {/* Add/Remove Today's List */}
          {onBulkToggleDailyPlan && (
            <button
              type="button"
              onClick={() => void onBulkToggleDailyPlan()}
              className={btnCls}
              title={
                allSelectedInDailyPlan
                  ? isRtl ? 'إزالة المحدد من قائمة اليوم' : "Remove selected from Today's List"
                  : isRtl ? 'إضافة المحدد لقائمة اليوم' : "Add selected to Today's List"
              }
            >
              <Sun className="w-3.5 h-3.5 text-amber-500" />
              <span>
                {allSelectedInDailyPlan
                  ? isRtl ? 'إزالة من اليوم' : 'Remove Today'
                  : isRtl ? 'لليوم' : 'Add to Today'}
              </span>
            </button>
          )}

          {/* Status */}
          <WorkCompactSelect
            dir={dir}
            value=""
            searchable={false}
            menuWidth={190}
            options={statusOptions}
            onChange={(id) => {
              const found = statusList.find((s) => s.id === id);
              if (found) void onBulkStatus(found);
            }}
            ariaLabel={isRtl ? 'تغيير الحالة' : 'Change status'}
            className="w-auto border-0 bg-transparent hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] min-h-11 md:min-h-8 px-2.5 shrink-0 whitespace-nowrap"
            renderTrigger={() => (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-inherit whitespace-nowrap">
                <WorkStatusIcon category="active" color="var(--cu-accent)" size="xs" />
                <span>{isRtl ? 'الحالة' : 'Status'}</span>
              </span>
            )}
          />

          {/* Desktop full controls */}
          {!isMobile && (
            <>
              <WorkAssigneePopover
                dir={dir}
                mode="multi"
                triggerVariant="filter"
                selectedIds={[]}
                options={assigneeOptions}
                onCreateExternal={onCreateExternalAssignee}
                onRemoveExternal={onRemoveExternalAssignee}
                onChangeIds={(ids) => void onBulkAssignees(ids)}
                ariaLabel={isRtl ? 'تعيين مسؤولين' : 'Assignees'}
                className="shrink-0"
                renderTrigger={() => (
                  <span className={btnCls}>
                    <Users className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'المسؤولون' : 'Assignees'}</span>
                  </span>
                )}
              />

              <ClickUpDateRangePicker
                dir={dir}
                compact
                displayLabel={isRtl ? 'التواريخ' : 'Dates'}
                onChange={(next) => void onBulkDates(next)}
                ariaLabel={isRtl ? 'تواريخ المهام' : 'Bulk dates'}
                className="min-h-8 md:h-8 px-2.5 rounded-md text-xs font-semibold !text-[var(--cu-text-secondary)] hover:!text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] shrink-0 whitespace-nowrap"
              />

              <WorkTagsPopover
                dir={dir}
                value={[]}
                availableTags={availableTags}
                onChange={(tags) => void onBulkTags(tags)}
                placeholder={isRtl ? 'الوسوم' : 'Tags'}
                className="p-0 border-0 bg-transparent shrink-0"
                renderTrigger={() => (
                  <span className={btnCls}>
                    <Tag className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'الوسوم' : 'Tags'}</span>
                  </span>
                )}
              />

              <WorkCompactSelect
                dir={dir}
                value=""
                searchable
                menuWidth={240}
                options={moveOptions}
                onChange={(loc) => void onBulkMove(loc)}
                ariaLabel={isRtl ? 'نقل' : 'Move'}
                className="w-auto border-0 bg-transparent hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] min-h-8 px-2.5 shrink-0 whitespace-nowrap"
                renderTrigger={() => (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-inherit whitespace-nowrap">
                    <FolderInput className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'نقل' : 'Move'}</span>
                  </span>
                )}
              />

              <button
                type="button"
                onClick={() => void onBulkDuplicate()}
                className={btnCls}
                title={isRtl ? 'نسخ المهام المحددة' : 'Duplicate selected tasks'}
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{isRtl ? 'نسخ' : 'Copy'}</span>
              </button>

              <WorkCompactSelect
                dir={dir}
                value=""
                searchable={false}
                menuWidth={160}
                options={priorityOptions}
                onChange={(p) => void onBulkPriority(p as TaskPriority)}
                ariaLabel={isRtl ? 'الأولوية' : 'Priority'}
                className="w-auto border-0 bg-transparent hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] min-h-8 px-2.5 shrink-0 whitespace-nowrap"
                renderTrigger={() => (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-inherit whitespace-nowrap">
                    <Flag className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'الأولوية' : 'Priority'}</span>
                  </span>
                )}
              />

              <button
                type="button"
                onClick={() => void onBulkArchive()}
                className={btnCls}
                title={isRtl ? 'أرشفة' : 'Archive'}
              >
                <Archive className="w-3.5 h-3.5" />
                <span>{isRtl ? 'أرشفة' : 'Archive'}</span>
              </button>

              {onBulkCopyForAi && (
                <button
                  type="button"
                  disabled={copyingAi}
                  onClick={() => void handleCopyAi()}
                  className={btnCls}
                  title={isRtl ? 'نسخ المهام المحددة كـ Markdown للـ AI' : 'Copy selected tasks for AI'}
                >
                  {copyingAi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--cu-accent)]" />
                  ) : (
                    <Code2 className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
                  )}
                  <span>{isRtl ? 'نسخ للـ AI' : 'Copy for AI'}</span>
                </button>
              )}

              {(onBulkDownloadAttachments || onBulkDownloadAttachmentsZip) && (
                <DropdownMenu dir={dir}>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      disabled={downloadingAll || selectedAttachmentCount === 0}
                      className={`${btnCls} disabled:opacity-40 disabled:cursor-default`}
                      title={
                        selectedAttachmentCount > 0
                          ? isRtl
                            ? `تحميل جميع المرفقات (${selectedAttachmentCount})`
                            : `Download all attachments (${selectedAttachmentCount})`
                          : isRtl
                          ? 'لا توجد مرفقات في المهام المحددة'
                          : 'No attachments in selected tasks'
                      }
                    >
                      {downloadingAll ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>{isRtl ? 'المرفقات' : 'Download'}</span>
                      {selectedAttachmentCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-bold tabular-nums leading-none">
                          {selectedAttachmentCount}
                        </span>
                      )}
                      <ChevronDown className="w-3 h-3 opacity-70" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    data-work-popover="true"
                    align="end"
                    side="top"
                    className="w-52 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-xl z-[var(--z-popover)]"
                  >
                    {onBulkDownloadAttachmentsZip && (
                      <DropdownMenuItem
                        disabled={downloadingAll || selectedAttachmentCount === 0}
                        onClick={() => void handleDownloadZip()}
                        className="cursor-pointer gap-2 text-xs font-medium"
                      >
                        <FileArchive className="w-3.5 h-3.5 text-[var(--cu-accent)]" />
                        <span>{isRtl ? 'تحميل كملف ZIP' : 'Download as ZIP'}</span>
                      </DropdownMenuItem>
                    )}
                    {onBulkDownloadAttachments && (
                      <DropdownMenuItem
                        disabled={downloadingAll || selectedAttachmentCount === 0}
                        onClick={() => void handleDownloadAll()}
                        className="cursor-pointer gap-2 text-xs font-medium"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isRtl ? 'تحميل ملفات منفردة' : 'Download individually'}</span>
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </>
          )}

          {/* Delete */}
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="min-h-11 md:min-h-8 px-2.5 rounded-md text-xs font-semibold text-danger-text hover:bg-danger-soft inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 whitespace-nowrap"
            title={isRtl ? 'حذف المحدد' : 'Delete selected'}
            aria-label={isRtl ? 'حذف المهام المحددة' : 'Delete selected tasks'}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isRtl ? 'حذف' : 'Delete'}</span>
          </button>

          {/* Mobile More Sheet Trigger */}
          {isMobile && (
            <button
              type="button"
              onClick={() => setMoreSheetOpen(true)}
              className={btnCls}
              aria-label={isRtl ? 'المزيد' : 'More'}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Mobile More Bottom Sheet */}
      {isMobile && (
        <ResponsiveOverlay
          open={moreSheetOpen}
          onOpenChange={setMoreSheetOpen}
          dir={dir}
          kind="details"
          title={isRtl ? `إجراءات (${selectedCount} مهمة)` : `Bulk actions (${selectedCount})`}
          bodyClassName="py-3 space-y-2"
        >
          <div className="grid grid-cols-1 gap-2">
            <WorkAssigneePopover
              dir={dir}
              mode="multi"
              triggerVariant="filter"
              selectedIds={[]}
              options={assigneeOptions}
              onCreateExternal={onCreateExternalAssignee}
              onRemoveExternal={onRemoveExternalAssignee}
              onChangeIds={(ids) => {
                setMoreSheetOpen(false);
                void onBulkAssignees(ids);
              }}
              className="w-full min-h-11 border border-[var(--cu-border)] rounded-md px-3 justify-start"
            />

            <div className="border border-[var(--cu-border)] rounded-md px-2 py-1 flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--cu-text-secondary)] flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5" />
                {isRtl ? 'التواريخ' : 'Dates'}
              </span>
              <ClickUpDateRangePicker
                dir={dir}
                compact
                placeholder={isRtl ? 'تحديد' : 'Set dates'}
                className="min-h-11"
                onChange={(next) => {
                  setMoreSheetOpen(false);
                  void onBulkDates(next);
                }}
              />
            </div>

            <div className="border border-[var(--cu-border)] rounded-md px-2 py-1 flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--cu-text-secondary)] flex items-center gap-2">
                <Tag className="w-3.5 h-3.5" />
                {isRtl ? 'الوسوم' : 'Tags'}
              </span>
              <WorkTagsPopover
                dir={dir}
                value={[]}
                availableTags={availableTags}
                className="min-h-11"
                onChange={(tags) => {
                  setMoreSheetOpen(false);
                  void onBulkTags(tags);
                }}
              />
            </div>

            <WorkCompactSelect
              dir={dir}
              value=""
              searchable={false}
              variant="bordered"
              options={priorityOptions}
              placeholder={isRtl ? 'تغيير الأولوية' : 'Set priority'}
              onChange={(p) => {
                setMoreSheetOpen(false);
                void onBulkPriority(p as TaskPriority);
              }}
              className="min-h-11"
            />

            <WorkCompactSelect
              dir={dir}
              value=""
              searchable
              variant="bordered"
              options={moveOptions}
              placeholder={isRtl ? 'نقل إلى...' : 'Move to...'}
              onChange={(loc) => {
                setMoreSheetOpen(false);
                void onBulkMove(loc);
              }}
              className="min-h-11"
            />

            {onBulkToggleDailyPlan && (
              <button
                type="button"
                onClick={() => {
                  setMoreSheetOpen(false);
                  void onBulkToggleDailyPlan();
                }}
                className="min-h-11 px-3 rounded-md border border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                <Sun className="w-4 h-4 text-amber-500" />
                <span>
                  {allSelectedInDailyPlan
                    ? isRtl ? 'إزالة المحدد من قائمة اليوم' : "Remove from Today's List"
                    : isRtl ? 'إضافة المحدد لقائمة اليوم' : "Add to Today's List"}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMoreSheetOpen(false);
                void onBulkDuplicate();
              }}
              className="min-h-11 px-3 rounded-md border border-[var(--cu-border)] text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              <span>{isRtl ? 'نسخ المهام' : 'Duplicate tasks'}</span>
            </button>

            {onBulkCopyForAi && (
              <button
                type="button"
                disabled={copyingAi}
                onClick={() => {
                  setMoreSheetOpen(false);
                  void handleCopyAi();
                }}
                className="min-h-11 px-3 rounded-md border border-[var(--cu-border)] text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Code2 className="w-4 h-4 text-[var(--cu-accent)]" />
                <span>{isRtl ? 'نسخ المهام للـ AI (Markdown)' : 'Copy selected tasks for AI'}</span>
              </button>
            )}

            {onBulkDownloadAttachmentsZip && (
              <button
                type="button"
                disabled={downloadingAll || selectedAttachmentCount === 0}
                onClick={() => {
                  setMoreSheetOpen(false);
                  void handleDownloadZip();
                }}
                className="min-h-11 px-3 rounded-md border border-[var(--cu-accent)]/40 bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-xs font-bold flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45"
              >
                <span className="flex items-center gap-2">
                  <FileArchive className="w-4 h-4" />
                  <span>{isRtl ? 'تحميل المرفقات كملف ZIP' : 'Download attachments as ZIP'}</span>
                </span>
                <span className="px-1.5 py-0.5 rounded bg-bg-surface/80 text-[10px] font-bold tabular-nums">
                  {selectedAttachmentCount}
                </span>
              </button>
            )}

            {onBulkDownloadAttachments && (
              <button
                type="button"
                disabled={downloadingAll || selectedAttachmentCount === 0}
                onClick={() => {
                  setMoreSheetOpen(false);
                  void handleDownloadAll();
                }}
                className="min-h-11 px-3 rounded-md border border-[var(--cu-border)] text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45"
              >
                <span className="flex items-center gap-2">
                  <Download className="w-4 h-4" />
                  <span>{isRtl ? 'تحميل ملفات منفردة' : 'Download individually'}</span>
                </span>
                <span className="px-1.5 py-0.5 rounded bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-bold tabular-nums">
                  {selectedAttachmentCount}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMoreSheetOpen(false);
                void onBulkArchive();
              }}
              className="min-h-11 px-3 rounded-md border border-[var(--cu-border)] text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Archive className="w-4 h-4" />
              <span>{isRtl ? 'أرشفة المهام' : 'Archive tasks'}</span>
            </button>
          </div>
        </ResponsiveOverlay>
      )}

      {/* Delete Confirmation */}
      <ConfirmOverlay
        open={confirmDeleteOpen}
        dir={dir}
        title={isRtl ? `حذف ${selectedCount} مهام؟` : `Delete ${selectedCount} tasks?`}
        description={
          isRtl
            ? 'يمكنك التراجع فوراً بالضغط على Ctrl+Z بعد الحذف.'
            : 'You can undo right after deleting using Ctrl+Z.'
        }
        confirmLabel={isRtl ? 'حذف' : 'Delete'}
        cancelLabel={isRtl ? 'إلغاء' : 'Cancel'}
        destructive
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          void onBulkDelete();
        }}
      />
    </>
  );
};

// Keep TaskStatus referenced for strict TS hygiene if needed externally
export type { TaskStatus };
