import React, { useEffect, useRef, useState } from 'react';
import { appFeedback } from '../../../shared/ui/appFeedback';
import {
  Check,
  CheckSquare,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Plus,
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import {
  formatFileSize,
  getAttachmentSignedUrl,
  isImageMimeType,
} from '../../../db/taskAttachmentStorage';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { cn } from '../../../lib/utils';
import type { LifeTask, TaskAttachment } from '../../../types';
import { downloadAllTaskAttachments, downloadTaskAttachment } from './workAttachmentDownload';
import { useWorkPopoverDismiss } from './useWorkPopoverDismiss';
import { getSubtaskStats } from './workWorkspaceEngine';

interface WorkSubtasksCellPopoverProps {
  task: LifeTask;
  dir: 'ltr' | 'rtl';
  readOnly?: boolean;
  onSelectTask?: (taskId: string) => void;
  onToggleSubtask?: (taskId: string, subtaskId: string) => Promise<void>;
  onAddSubtask?: (taskId: string, title: string) => Promise<void>;
}

export const WorkSubtasksCellPopover: React.FC<WorkSubtasksCellPopoverProps> = ({
  task,
  dir,
  readOnly = false,
  onSelectTask,
  onToggleSubtask,
  onAddSubtask,
}) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const stats = getSubtaskStats(task);
  const subtasks = task.subtasks ?? [];

  useWorkPopoverDismiss(open && !isMobile, () => setOpen(false), [triggerRef, contentRef]);

  const handleAdd = async () => {
    const trimmed = draft.trim();
    if (!trimmed || readOnly || !onAddSubtask || saving) return;
    setSaving(true);
    setDraft('');
    try {
      await onAddSubtask(task.id, trimmed);
    } catch {
      setDraft(trimmed);
      appFeedback.error(isRtl ? 'تعذر إضافة المهمة الفرعية' : 'Failed to add subtask');
    } finally {
      setSaving(false);
    }
  };

  const triggerNode = (
    <button
      ref={triggerRef}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (isMobile) setOpen(true);
      }}
      className={cn(
        'min-h-11 md:min-h-6 px-1.5 rounded-md inline-flex items-center gap-1 text-[11px] font-mono tabular-nums transition-colors cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06]',
        stats.total > 0 ? 'text-[var(--cu-text-secondary)]' : 'text-[var(--cu-text-muted)]'
      )}
      title={isRtl ? 'عرض المهام الفرعية' : 'View subtasks'}
    >
      <CheckSquare className="w-3 h-3 shrink-0" />
      <span>{stats.total > 0 ? `${stats.completed}/${stats.total}` : '—'}</span>
    </button>
  );

  const panelBody = (
    <div dir={dir} className="space-y-2">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="text-[11.5px] font-bold text-[var(--cu-text-primary)]">
          {isRtl ? 'المهام الفرعية' : 'Subtasks'}
        </span>
        {stats.total > 0 && (
          <span className="text-[10.5px] font-mono tabular-nums text-[var(--cu-text-muted)]">
            {stats.completed}/{stats.total}
          </span>
        )}
      </div>

      {subtasks.length === 0 ? (
        <div className="py-3 text-center text-[11.5px] text-[var(--cu-text-muted)]">
          {isRtl ? 'لا توجد مهام فرعية بعد' : 'No subtasks yet'}
        </div>
      ) : (
        <div className="max-h-52 overflow-y-auto space-y-0.5">
          {subtasks.map((st) => (
            <button
              key={st.id}
              type="button"
              disabled={readOnly || !onToggleSubtask}
              onClick={() => void onToggleSubtask?.(task.id, st.id)}
              className="w-full min-h-11 md:min-h-7 px-1.5 rounded-md flex items-center gap-2 text-start text-xs hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer disabled:cursor-default transition-colors"
            >
              <span
                className={cn(
                  'w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors',
                  st.isCompleted
                    ? 'bg-[var(--cu-status-done)] border-[var(--cu-status-done)] text-white'
                    : 'border-[var(--cu-border-strong)] bg-transparent'
                )}
              >
                {st.isCompleted && <Check className="w-3 h-3" strokeWidth={2.5} />}
              </span>
              <span
                dir="auto"
                className={cn(
                  'truncate flex-1',
                  st.isCompleted
                    ? 'line-through text-[var(--cu-text-muted)]'
                    : 'text-[var(--cu-text-primary)]'
                )}
              >
                {st.title}
              </span>
            </button>
          ))}
        </div>
      )}

      {!readOnly && onAddSubtask && (
        <div className="flex items-center gap-1.5 pt-1 border-t border-[var(--cu-border)]">
          <Plus className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" />
          <input
            type="text"
            dir="auto"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void handleAdd();
              }
            }}
            placeholder={isRtl ? 'إضافة مهمة فرعية...' : 'Add subtask...'}
            className="flex-1 min-w-0 min-h-11 md:min-h-0 md:h-7 bg-transparent text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
          />
          {draft.trim() && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleAdd()}
              className="min-h-11 md:min-h-6 px-2.5 md:px-2 rounded-md bg-[var(--cu-accent)] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
            >
              {isRtl ? 'إضافة' : 'Add'}
            </button>
          )}
        </div>
      )}

      {onSelectTask && (
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            onSelectTask(task.id);
          }}
          className="w-full min-h-11 md:min-h-7 px-2 rounded-md border border-[var(--cu-border)] text-[11.5px] font-semibold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <ExternalLink className="w-3 h-3" />
          <span>{isRtl ? 'فتح تفاصيل المهمة' : 'Open task details'}</span>
        </button>
      )}
    </div>
  );

  if (isMobile) {
    return (
      <>
        {triggerNode}
        <ResponsiveOverlay
          open={open}
          onOpenChange={setOpen}
          dir={dir}
          kind="details"
          title={isRtl ? 'المهام الفرعية' : 'Subtasks'}
          bodyClassName="pt-2 pb-3"
        >
          {panelBody}
        </ResponsiveOverlay>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{triggerNode}</PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        data-work-popover="true"
        data-work-nested-popover="true"
        align="start"
        sideOffset={6}
        onClick={(e) => e.stopPropagation()}
        className="w-[270px] p-2.5 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]"
      >
        {panelBody}
      </PopoverContent>
    </Popover>
  );
};

const AttachmentPreviewRow: React.FC<{
  attachment: TaskAttachment;
  dir: 'ltr' | 'rtl';
}> = ({ attachment, dir }) => {
  const isRtl = dir === 'rtl';
  const [url, setUrl] = useState<string | null>(null);
  const isImg = isImageMimeType(attachment.mimeType);

  useEffect(() => {
    let cancelled = false;
    void getAttachmentSignedUrl(attachment.storagePath).then((res) => {
      if (!cancelled) setUrl(res);
    });
    return () => {
      cancelled = true;
    };
  }, [attachment.storagePath]);

  return (
    <div className="min-h-11 md:min-h-9 px-1.5 py-1 rounded-md flex items-center gap-2 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors">
      <div className="w-8 h-8 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] overflow-hidden flex items-center justify-center shrink-0">
        {isImg && url ? (
          <img src={url} alt={attachment.name} className="w-full h-full object-cover" />
        ) : isImg ? (
          <ImageIcon className="w-4 h-4 text-[var(--cu-text-muted)]" />
        ) : (
          <FileText className="w-4 h-4 text-[var(--cu-text-muted)]" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div dir="auto" className="text-[11.5px] font-medium text-[var(--cu-text-primary)] truncate">
          {attachment.name}
        </div>
        <div className="text-[10px] text-[var(--cu-text-muted)] tabular-nums">
          {formatFileSize(attachment.sizeBytes)}
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          void downloadTaskAttachment(attachment, url).then((ok) => {
            if (!ok) appFeedback.error(isRtl ? 'تعذر تحميل المرفق' : 'Failed to download attachment');
          });
        }}
        className="min-w-11 min-h-11 md:min-w-7 md:min-h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-accent)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
        title={isRtl ? 'تحميل' : 'Download'}
        aria-label={isRtl ? 'تحميل المرفق' : 'Download attachment'}
      >
        <Download className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

interface WorkAttachmentsCellPopoverProps {
  task: LifeTask;
  dir: 'ltr' | 'rtl';
  onSelectTask?: (taskId: string) => void;
}

export const WorkAttachmentsCellPopover: React.FC<WorkAttachmentsCellPopoverProps> = ({
  task,
  dir,
  onSelectTask,
}) => {
  const isMobile = useIsMobile();
  const isRtl = dir === 'rtl';
  const [open, setOpen] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const attachments = task.attachments ?? [];

  useWorkPopoverDismiss(open && !isMobile, () => setOpen(false), [triggerRef, contentRef]);

  const handleDownloadAll = async () => {
    if (attachments.length === 0 || downloadingAll) return;
    setDownloadingAll(true);
    try {
      const { succeeded, failed } = await downloadAllTaskAttachments(attachments);
      if (failed === 0) {
        appFeedback.success(isRtl ? `تم تحميل ${succeeded} ملفات` : `Downloaded ${succeeded} files`);
      } else {
        appFeedback.warning(
          isRtl
            ? `تم تحميل ${succeeded} وفشل ${failed}`
            : `Downloaded ${succeeded}, failed ${failed}`
        );
      }
    } finally {
      setDownloadingAll(false);
    }
  };

  const triggerNode =
    attachments.length === 0 && !onSelectTask ? (
      <span className="min-h-11 md:min-h-6 px-1.5 inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-[var(--cu-text-muted)]">
        <Paperclip className="w-3 h-3 shrink-0" />
        <span>—</span>
      </span>
    ) : (
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (attachments.length === 0 && onSelectTask) {
            onSelectTask(task.id);
            return;
          }
          if (isMobile) setOpen(true);
        }}
        className={cn(
          'min-h-11 md:min-h-6 px-1.5 rounded-md inline-flex items-center gap-1 text-[11px] font-mono tabular-nums transition-colors cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06]',
          attachments.length > 0 ? 'text-[var(--cu-text-secondary)]' : 'text-[var(--cu-text-muted)]'
        )}
        title={isRtl ? 'عرض المرفقات' : 'View attachments'}
      >
        <Paperclip className="w-3 h-3 shrink-0" />
        <span>{attachments.length > 0 ? attachments.length : '—'}</span>
      </button>
    );

  const panelBody = (
    <div dir={dir} className="space-y-2">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="text-[11.5px] font-bold text-[var(--cu-text-primary)]">
          {isRtl ? 'المرفقات' : 'Attachments'} ({attachments.length})
        </span>
        {attachments.length > 1 && (
          <button
            type="button"
            disabled={downloadingAll}
            onClick={() => void handleDownloadAll()}
            className="min-h-11 md:min-h-6 px-2.5 md:px-2 rounded-md bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            {downloadingAll ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Download className="w-3 h-3" />
            )}
            <span>{isRtl ? 'تحميل الكل' : 'Download all'}</span>
          </button>
        )}
      </div>

      <div className="max-h-56 overflow-y-auto space-y-0.5">
        {attachments.map((att) => (
          <AttachmentPreviewRow key={att.id} attachment={att} dir={dir} />
        ))}
      </div>

      {onSelectTask && (
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            onSelectTask(task.id);
          }}
          className="w-full min-h-11 md:min-h-7 px-2 rounded-md border border-[var(--cu-border)] text-[11.5px] font-semibold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <ExternalLink className="w-3 h-3" />
          <span>{isRtl ? 'إدارة المرفقات في التفاصيل' : 'Manage in task details'}</span>
        </button>
      )}
    </div>
  );

  if (attachments.length === 0) {
    return triggerNode;
  }

  if (isMobile) {
    return (
      <>
        {triggerNode}
        <ResponsiveOverlay
          open={open}
          onOpenChange={setOpen}
          dir={dir}
          kind="details"
          title={isRtl ? 'المرفقات' : 'Attachments'}
          bodyClassName="pt-2 pb-3"
        >
          {panelBody}
        </ResponsiveOverlay>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{triggerNode}</PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        data-work-popover="true"
        data-work-nested-popover="true"
        align="start"
        sideOffset={6}
        onClick={(e) => e.stopPropagation()}
        className="w-[276px] p-2.5 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]"
      >
        {panelBody}
      </PopoverContent>
    </Popover>
  );
};
