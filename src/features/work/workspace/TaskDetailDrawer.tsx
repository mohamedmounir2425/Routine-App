import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { computeElapsedSeconds } from './WorkLiveElapsedTimer';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  AtSign,
  Ban,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Code2,
  Columns2,
  Copy,
  Download,
  Eye,
  FileText,
  Flag,
  Folder,
  GitBranch,
  Hash,
  Image as ImageIcon,
  LayoutGrid,
  List,
  ListTree,
  Loader2,
  Maximize2,
  MessageSquare,
  Minus,
  MoreHorizontal,
  PanelRight,
  Paperclip,
  Plus,
  Repeat2,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Smile,
  Star,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { appFeedback } from '../../../shared/ui/appFeedback';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../../components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { useBackClose } from '../../../hooks/useBackClose';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { useVisualViewport } from '../../../hooks/useVisualViewport';
import {
  computeFileContentHash,
  formatFileSize,
  getAttachmentSignedUrl,
  isImageMimeType,
  removeTaskAttachmentFiles,
  uploadTaskAttachment,
} from '../../../db/taskAttachmentStorage';
import type {
  LifeProject,
  LifeTask,
  TaskAttachment,
  TaskFocusSession,
  TaskPriority,
  TaskStatus,
  TaskSubtask,
  WorkFolder,
  Workstream,
} from '../../../types';
import {
  CLICKUP_PRIORITIES,
  CLICKUP_STATUSES,
  CLICKUP_STATUS_MAP,
  computeBillableAmount,
  formatCurrencyCompact,
  formatMinutesCompact,
  getEffectiveHourlyRate,
} from '../design/clickupTokens';
import { deriveActualMinutesFromSessions, normalizeTaskStatus } from '../focus/focusEngine';
import { ClickUpDateRangePicker } from './ClickUpDateRangePicker';
import { ClickUpTrackTimePopover } from './ClickUpTrackTimePopover';
import {
  addTaskNote,
  deleteTaskActivityEntry,
  getTaskActivity,
  logTaskEvent,
  type TaskActivityAttachmentRef,
  type TaskActivityEntry,
} from './taskActivityStore';
import { useWorkPopoverDismiss } from './useWorkPopoverDismiss';
import { WorkCompactSelect } from './WorkCompactSelect';
import {
  addChecklist,
  addChecklistItem,
  buildProjectMap,
  buildWorkstreamMap,
  deleteChecklist,
  deleteChecklistItem,
  getBlockingTasks,
  getChecklistStats,
  getSubtaskStats,
  getTaskTrackedMinutes,
  renameChecklist,
  resolveTaskWorkstreamId,
  toggleChecklistItem,
} from './workWorkspaceEngine';
import {
  inferStatusCategory,
  resolveTaskStatusKey,
  type WorkCustomStatus,
  getContrastInkClass,
} from './workStatusConfig';
import { WorkStatusIcon } from './WorkStatusIcon';
import { WorkDurationPicker } from './WorkDurationPicker';
import { formatDurationLabel } from './workDuration';
import { formatTaskForAiPrompt } from './workAiPrompt';
import { downloadAllTaskAttachments, downloadTaskAttachment } from './workAttachmentDownload';
import { WorkImageLightbox, type LightboxImageItem } from './WorkImageLightbox';
import { WorkAssigneePopover, type WorkAssigneeOption } from './WorkAssigneePopover';
import { buildTaskAssigneePatch, resolveTaskAssignees } from './workAssignees';
import {
  TASK_DETAIL_FIELD_CATALOG,
  loadTaskDetailVisibleFields,
  saveTaskDetailVisibleFields,
  type TaskDetailFieldId,
} from './workViewPrefs';
import { WorkRichTextView } from './WorkRichTextView';
import { WorkSmartTextarea, type WorkImageMentionOption } from './WorkSmartTextarea';
import { toggleChecklistAtLine } from './workRichText';
import { WorkEntityIcon } from '../design/workIconRegistry';
import type { WorkPresenceMember } from '../sharing/workPresenceService';
import type { WorkFloatingWindowControls } from './WorkFloatingWindow';
import type { WorkSnapMode } from './workWindowMath';
import { WorkCustomFieldCell } from './WorkCustomFieldCell';
import type { WorkCustomFieldValue } from '../../../types';

type TaskDetailLayout = 'modal' | 'fullscreen' | 'sidebar';
type ComposerPopover = 'emoji' | 'task' | 'person' | null;

const LAYOUT_STORAGE_KEY = 'work_clickup_task_layout_v1';
const PANEL_COLLAPSED_KEY = 'work_clickup_task_panel_collapsed_v1';
const ATTACHMENT_VIEW_KEY = 'work_clickup_attachment_view_v1';

const EMOJI_LIST = [
  '👍', '✅', '🎉', '🔥', '🚀', '💡',
  '👀', '🙏', '❤️', '⭐', '⚡', '🎯',
  '📌', '📝', '🛠️', '⚠️', '🐛', '❓',
  '👏', '😊', '🤝', '⏱️', '📦', '✨',
];

function loadInitialLayout(): TaskDetailLayout {
  try {
    const saved = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (saved === 'modal' || saved === 'fullscreen' || saved === 'sidebar') return saved;
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined' && window.innerWidth < 768) {
    return 'fullscreen';
  }
  return 'modal';
}

function loadBoolKey(key: string, fallback: boolean): boolean {
  try {
    const saved = localStorage.getItem(key);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
  } catch {
    // ignore
  }
  return fallback;
}

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatActivityTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function normalizeDescValue(raw: string): string | undefined {
  return raw.trim() ? raw.trimEnd() : undefined;
}

interface TaskDetailDrawerProps {
  dir?: 'ltr' | 'rtl';
  task: LifeTask | null;
  allTasks: LifeTask[];
  projects: LifeProject[];
  folders?: WorkFolder[];
  workstreams: Workstream[];
  focusedTaskId: string | null;
  activeFocusStartedAt?: string | null;
  elapsedSeconds?: number;
  orderedTaskIds?: string[];
  ownerUserId?: string | null;
  collaboratorNames?: string[];
  assigneeOptions?: WorkAssigneeOption[];
  onCreateExternalAssignee?: (name: string) => WorkAssigneeOption;
  onRemoveExternalAssignee?: (id: string) => void;
  onSelectTask?: (taskId: string) => void;
  readOnly?: boolean;
  standalone?: boolean;
  floatingWindow?: WorkFloatingWindowControls;
  onExitStandalone?: () => void;
  onOpenShare?: () => void;
  liveViewers?: WorkPresenceMember[];
  onClose: () => void;
  statusList?: WorkCustomStatus[];
  taskStatusOverrides?: Record<string, string>;
  onChangeTaskStatus?: (taskId: string, status: WorkCustomStatus) => Promise<void>;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
  onAddSubtask: (
    taskId: string,
    title: string,
    meta?: { priority?: TaskPriority; dueDate?: string }
  ) => Promise<void>;
  onToggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  onUpdateSubtask?: (
    taskId: string,
    subtaskId: string,
    patch: Partial<TaskSubtask>
  ) => Promise<void>;
  onDeleteSubtask: (taskId: string, subtaskId: string) => Promise<void>;
}

const STATUS_SEQUENCE: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'WAITING', 'IN_REVIEW', 'DONE'];

const InlineAttachmentPreview: React.FC<{
  attachment: TaskActivityAttachmentRef;
  onPreview: (url: string) => void;
}> = ({ attachment, onPreview }) => {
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

  if (isImg) {
    return (
      <button
        type="button"
        onClick={() => url && onPreview(url)}
        className="mt-1.5 block rounded-md border border-[var(--cu-border)] overflow-hidden bg-[var(--cu-bg-app)] cursor-pointer max-w-[200px]"
        title={attachment.name}
      >
        {url ? (
          <img src={url} alt={attachment.name} className="w-full max-h-28 object-cover" />
        ) : (
          <div className="h-16 w-28 flex items-center justify-center text-[var(--cu-text-muted)]">
            <ImageIcon className="w-4 h-4 opacity-50" strokeWidth={1.75} />
          </div>
        )}
      </button>
    );
  }

  return (
    <a
      href={url || '#'}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-1 inline-flex items-center gap-1.5 h-6 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[11px] font-medium hover:border-[var(--cu-border-strong)] max-w-full"
    >
      <FileText className="w-3 h-3 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
      <span dir="auto" className="truncate">
        {attachment.name}
      </span>
    </a>
  );
};

function copyAttachmentName(name: string, dir: 'ltr' | 'rtl'): void {
  void (async () => {
    try {
      await navigator.clipboard.writeText(name);
      appFeedback.success(dir === 'rtl' ? 'تم نسخ اسم الصورة' : 'Image name copied');
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = name;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        appFeedback.success(dir === 'rtl' ? 'تم نسخ اسم الصورة' : 'Image name copied');
      } catch {
        appFeedback.error(dir === 'rtl' ? 'تعذر النسخ' : 'Copy failed');
      }
    }
  })();
}

const AttachmentItem: React.FC<{
  attachment: TaskAttachment;
  mode: 'list' | 'grid';
  readOnly: boolean;
  dir?: 'ltr' | 'rtl';
  onPreview: (url: string) => void;
  onToggleCover: () => void;
  onDelete: () => void;
}> = ({ attachment, mode, readOnly, dir = 'ltr', onPreview, onToggleCover, onDelete }) => {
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

  if (mode === 'grid' && isImg) {
    return (
      <div className="group relative rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden">
        <button
          type="button"
          onClick={() => url && onPreview(url)}
          className="block w-full h-24 bg-[var(--cu-bg-app)] cursor-pointer overflow-hidden"
          title={attachment.name}
        >
          {url ? (
            <img
              src={url}
              alt={attachment.name}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[var(--cu-text-muted)]">
              <ImageIcon className="w-5 h-5 opacity-50" strokeWidth={1.75} />
            </div>
          )}
        </button>

        {attachment.isCover && (
          <span className="absolute top-1.5 left-1.5 h-5 px-1.5 rounded-md bg-black/65 text-white text-[10px] font-semibold flex items-center">
            Cover
          </span>
        )}

        {!readOnly && (
          <div className="absolute top-1.5 end-1.5 flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={() => copyAttachmentName(attachment.name, dir)}
              className="min-w-9 min-h-9 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-md bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
              title={dir === 'rtl' ? 'نسخ الاسم' : 'Copy name'}
              aria-label={dir === 'rtl' ? 'نسخ اسم الصورة' : 'Copy image name'}
            >
              <Copy className="w-3.5 h-3.5 md:w-3 md:h-3" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => {
                void downloadTaskAttachment(attachment, url).then((ok) => {
                  if (!ok) appFeedback.error(dir === 'rtl' ? 'تعذر تحميل المرفق' : 'Failed to download attachment');
                });
              }}
              className="min-w-9 min-h-9 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-md bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
              title={dir === 'rtl' ? 'تحميل' : 'Download'}
              aria-label={dir === 'rtl' ? 'تحميل المرفق' : 'Download attachment'}
            >
              <Download className="w-3.5 h-3.5 md:w-3 md:h-3" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={onToggleCover}
              className={`min-h-9 md:min-h-6 md:h-6 px-2 md:px-1.5 rounded-md text-[10px] font-semibold cursor-pointer ${
                attachment.isCover
                  ? 'bg-[var(--cu-accent)] text-white'
                  : 'bg-black/65 text-white hover:bg-black/80'
              }`}
            >
              {attachment.isCover ? 'Unset' : 'Cover'}
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="min-w-9 min-h-9 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-md bg-black/65 hover:bg-red-600 text-white flex items-center justify-center cursor-pointer"
              aria-label={dir === 'rtl' ? 'حذف المرفق' : 'Delete attachment'}
            >
              <Trash2 className="w-3.5 h-3.5 md:w-3 md:h-3" strokeWidth={1.75} />
            </button>
          </div>
        )}
        {readOnly && (
          <div className="absolute top-1.5 end-1.5 flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={() => copyAttachmentName(attachment.name, dir)}
              className="min-w-9 min-h-9 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-md bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
              title={dir === 'rtl' ? 'نسخ الاسم' : 'Copy name'}
              aria-label={dir === 'rtl' ? 'نسخ اسم الصورة' : 'Copy image name'}
            >
              <Copy className="w-3.5 h-3.5 md:w-3 md:h-3" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => {
                void downloadTaskAttachment(attachment, url).then((ok) => {
                  if (!ok) appFeedback.error(dir === 'rtl' ? 'تعذر تحميل المرفق' : 'Failed to download attachment');
                });
              }}
              className="min-w-9 min-h-9 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-md bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
              title={dir === 'rtl' ? 'تحميل' : 'Download'}
              aria-label={dir === 'rtl' ? 'تحميل المرفق' : 'Download attachment'}
            >
              <Download className="w-3.5 h-3.5 md:w-3 md:h-3" strokeWidth={1.75} />
            </button>
          </div>
        )}

        <div className="px-2 py-1 flex items-center justify-between gap-1 text-[11px]">
          <span dir="auto" className="truncate text-[var(--cu-text-secondary)]">
            {attachment.name}
          </span>
          <span className="text-[10px] text-[var(--cu-text-muted)] shrink-0 tabular-nums">
            {formatFileSize(attachment.sizeBytes)}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="h-9 px-2.5 grid grid-cols-[1fr_64px_76px_54px] gap-2 items-center border-b last:border-b-0 border-[var(--cu-border)] hover:bg-black/[0.02] dark:hover:bg-white/[0.03] text-[12px]">
      <button
        type="button"
        onClick={() => {
          if (isImg && url) onPreview(url);
          else if (url) window.open(url, '_blank', 'noopener,noreferrer');
        }}
        className="flex items-center gap-2 min-w-0 text-start cursor-pointer hover:text-[#7b68ee]"
      >
        {isImg ? (
          url ? (
            <img
              src={url}
              alt=""
              className="w-5 h-5 rounded-[4px] object-cover shrink-0 border border-[var(--cu-border)]"
            />
          ) : (
            <ImageIcon className="w-4 h-4 text-[#7b68ee] shrink-0" strokeWidth={1.75} />
          )
        ) : (
          <FileText className="w-4 h-4 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
        )}
        <span dir="auto" className="truncate font-medium">
          {attachment.name}
        </span>
      </button>

      <span className="text-[11px] text-[var(--cu-text-muted)] text-right tabular-nums">
        {formatFileSize(attachment.sizeBytes)}
      </span>

      <span className="text-[11px] text-[var(--cu-text-muted)] text-right tabular-nums truncate">
        {formatRelativeTime(attachment.createdAt)}
      </span>

      <div className="flex items-center justify-end gap-0.5">
        {isImg && !readOnly && (
          <button
            type="button"
            onClick={onToggleCover}
            className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
              attachment.isCover
                ? 'text-amber-400'
                : 'text-[var(--cu-text-muted)] hover:text-amber-400 hover:bg-black/[0.04]'
            }`}
            title={attachment.isCover ? 'Remove cover' : 'Set as cover'}
            aria-label="Toggle cover"
          >
            <Star
              className={`w-3.5 h-3.5 ${attachment.isCover ? 'fill-amber-400' : ''}`}
              strokeWidth={1.75}
            />
          </button>
        )}

        <DropdownMenu dir={dir}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
              aria-label="Attachment options"
            >
              <MoreHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent data-work-popover="true" align="end" className="w-40 rounded-lg">
            <DropdownMenuItem onClick={() => copyAttachmentName(attachment.name, dir)}>
              <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{dir === 'rtl' ? 'نسخ الاسم' : 'Copy name'}</span>
            </DropdownMenuItem>
            {isImg && url && (
              <DropdownMenuItem onClick={() => onPreview(url)}>
                <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Preview</span>
              </DropdownMenuItem>
            )}
            {isImg && !readOnly && (
              <DropdownMenuItem onClick={onToggleCover}>
                <Star className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{attachment.isCover ? 'Remove cover' : 'Set as cover'}</span>
              </DropdownMenuItem>
            )}
            {url && (
              <DropdownMenuItem
                onClick={() => {
                  void downloadTaskAttachment(attachment, url).then((ok) => {
                    if (!ok) appFeedback.error(dir === 'rtl' ? 'تعذر تحميل المرفق' : 'Failed to download attachment');
                  });
                }}
              >
                <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{dir === 'rtl' ? 'تحميل' : 'Download'}</span>
              </DropdownMenuItem>
            )}
            {!readOnly && (
              <DropdownMenuItem destructive onClick={onDelete}>
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Delete</span>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
};

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = React.memo(({
  dir = 'ltr',
  task,
  allTasks,
  projects,
  folders = [],
  workstreams,
  focusedTaskId,
  activeFocusStartedAt = null,
  elapsedSeconds = 0,
  orderedTaskIds,
  ownerUserId,
  collaboratorNames = [],
  assigneeOptions = [],
  onCreateExternalAssignee,
  onRemoveExternalAssignee,
  onSelectTask,
  readOnly = false,
  standalone = false,
  floatingWindow,
  onExitStandalone,
  onOpenShare,
  liveViewers = [],
  onClose,
  statusList,
  taskStatusOverrides,
  onChangeTaskStatus,
  onPatchTask,
  onDeleteTask,
  onToggleFocus,
  onAddSubtask,
  onToggleSubtask,
  onUpdateSubtask,
  onDeleteSubtask,
}) => {
  const isRtl = dir === 'rtl';
  const isMobile = useIsMobile();
  const [visibleFields, setVisibleFields] = useState<TaskDetailFieldId[]>(loadTaskDetailVisibleFields);
  const [fieldsPopoverOpen, setFieldsPopoverOpen] = useState(false);
  const toggleDetailField = (fieldId: TaskDetailFieldId) => {
    setVisibleFields((prev) => {
      const next = prev.includes(fieldId)
        ? prev.filter((id) => id !== fieldId)
        : [...prev, fieldId];
      saveTaskDetailVisibleFields(next);
      return next;
    });
  };
  const { keyboardInset } = useVisualViewport(Boolean(task) && isMobile);
  const swipeStartXRef = useRef<number | null>(null);
  const swipeStartYRef = useRef<number | null>(null);
  const swipeDeltaYRef = useRef(0);
  useBackClose(Boolean(task), onClose, !standalone && !floatingWindow);

  const [layout, setLayout] = useState<TaskDetailLayout>(loadInitialLayout);
  const [panelCollapsed, setPanelCollapsed] = useState<boolean>(() =>
    loadBoolKey(PANEL_COLLAPSED_KEY, false)
  );
  const [attachmentViewMode, setAttachmentViewMode] = useState<'list' | 'grid'>(() => {
    try {
      return localStorage.getItem(ATTACHMENT_VIEW_KEY) === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });

  const [titleDraft, setTitleDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [activeTab, setActiveTab] = useState<'activity' | 'sessions'>('activity');
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [layoutPopoverOpen, setLayoutPopoverOpen] = useState(false);
  const [activityEntries, setActivityEntries] = useState<TaskActivityEntry[]>([]);

  // Comment composer state
  const [noteDraft, setNoteDraft] = useState('');
  const [pendingCommentAtts, setPendingCommentAtts] = useState<TaskActivityAttachmentRef[]>([]);
  const [composerPopover, setComposerPopover] = useState<ComposerPopover>(null);
  const [taskMentionQuery, setTaskMentionQuery] = useState('');
  const commentFileInputRef = useRef<HTMLInputElement | null>(null);
  const commentTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Refs for capture-phase popover dismissal
  const statusTriggerRef = useRef<HTMLButtonElement | null>(null);
  const statusMenuRef = useRef<HTMLDivElement | null>(null);
  const layoutTriggerRef = useRef<HTMLButtonElement | null>(null);
  const layoutMenuRef = useRef<HTMLDivElement | null>(null);
  const layoutHoverTimerRef = useRef<number | null>(null);
  const composerRef = useRef<HTMLDivElement | null>(null);

  const openLayoutPopoverOnHover = useCallback(() => {
    if (layoutHoverTimerRef.current !== null) {
      window.clearTimeout(layoutHoverTimerRef.current);
      layoutHoverTimerRef.current = null;
    }
    setLayoutPopoverOpen(true);
  }, []);

  const scheduleLayoutPopoverClose = useCallback(() => {
    if (layoutHoverTimerRef.current !== null) {
      window.clearTimeout(layoutHoverTimerRef.current);
    }
    layoutHoverTimerRef.current = window.setTimeout(() => {
      setLayoutPopoverOpen(false);
      layoutHoverTimerRef.current = null;
    }, 160);
  }, []);

  useEffect(() => {
    return () => {
      if (layoutHoverTimerRef.current !== null) {
        window.clearTimeout(layoutHoverTimerRef.current);
      }
    };
  }, []);

  useWorkPopoverDismiss(statusMenuOpen, () => setStatusMenuOpen(false), [
    statusTriggerRef,
    statusMenuRef,
  ]);
  useWorkPopoverDismiss(layoutPopoverOpen, () => setLayoutPopoverOpen(false), [
    layoutTriggerRef,
    layoutMenuRef,
  ]);
  useWorkPopoverDismiss(composerPopover !== null, () => setComposerPopover(null), [composerRef]);

  // Subtask inline creation row state
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [subtaskDraft, setSubtaskDraft] = useState('');
  const [subtaskPriority, setSubtaskPriority] = useState<TaskPriority>('medium');
  const [subtaskDue, setSubtaskDue] = useState<string | undefined>(undefined);

  // Description inline edit mode + long-description collapse
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [descOverflowing, setDescOverflowing] = useState(false);
  const descReadRef = useRef<HTMLDivElement | null>(null);
  const isEditingDescRef = useRef(false);
  useEffect(() => {
    isEditingDescRef.current = isEditingDesc;
  }, [isEditingDesc]);
  const taskId = task?.id ?? null;
  const taskDesc = task?.description;
  const taskTitle = task?.title;
  const isTaskFocused = Boolean(taskId && focusedTaskId === taskId);
  const [drawerElapsedSeconds, setDrawerElapsedSeconds] = useState<number>(() =>
    isTaskFocused && activeFocusStartedAt ? computeElapsedSeconds(activeFocusStartedAt) : elapsedSeconds
  );
  useEffect(() => {
    if (!isTaskFocused || !activeFocusStartedAt) {
      setDrawerElapsedSeconds(elapsedSeconds);
      return;
    }
    const tick = () => setDrawerElapsedSeconds(computeElapsedSeconds(activeFocusStartedAt));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [isTaskFocused, activeFocusStartedAt, elapsedSeconds]);

  const isSideLayout = floatingWindow
    ? floatingWindow.compactMode
    : !standalone && layout === 'sidebar';

  const bodySplitScrollRef = useRef<HTMLDivElement | null>(null);
  const mainContentScrollRef = useRef<HTMLDivElement | null>(null);
  const descTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pendingDescScrollTopRef = useRef<number | null>(null);
  const descAutosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const descLastSavedRef = useRef<string | undefined>(taskDesc);
  const descSessionChangedRef = useRef(false);
  const descDraftRef = useRef(descDraft);
  descDraftRef.current = descDraft;
  const onPatchTaskRef = useRef(onPatchTask);
  onPatchTaskRef.current = onPatchTask;
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;

  const clearDescAutosaveTimer = useCallback(() => {
    if (descAutosaveTimerRef.current !== null) {
      clearTimeout(descAutosaveTimerRef.current);
      descAutosaveTimerRef.current = null;
    }
  }, []);

  const persistDescDraft = useCallback(
    (targetTaskId: string, rawDraft: string, options?: { logActivity?: boolean }) => {
      if (readOnlyRef.current) return;
      const next = normalizeDescValue(rawDraft);
      if (next !== descLastSavedRef.current) {
        descLastSavedRef.current = next;
        descSessionChangedRef.current = true;
        void onPatchTaskRef.current(targetTaskId, { description: next });
      }
      if (options?.logActivity && descSessionChangedRef.current) {
        descSessionChangedRef.current = false;
        const entry = logTaskEvent(targetTaskId, 'Updated description');
        if (entry) setActivityEntries((prev) => [...prev, entry]);
      }
    },
    []
  );

  const enterDescEditMode = useCallback(() => {
    if (readOnly) return;
    const scrollEl = isSideLayout ? bodySplitScrollRef.current : mainContentScrollRef.current;
    pendingDescScrollTopRef.current = scrollEl ? scrollEl.scrollTop : null;
    descSessionChangedRef.current = false;
    isEditingDescRef.current = true;
    setIsEditingDesc(true);
  }, [isSideLayout, readOnly]);

  const exitDescEditMode = useCallback(() => {
    clearDescAutosaveTimer();
    if (taskId) {
      persistDescDraft(taskId, descDraftRef.current, { logActivity: true });
    }
    const ta = descTextareaRef.current;
    const isLong =
      (ta !== null && ta.scrollHeight > 220) ||
      descDraftRef.current.length > 250 ||
      descDraftRef.current.split('\n').length > 6;
    if (isLong) {
      setDescExpanded(true);
    }
    const scrollEl = isSideLayout ? bodySplitScrollRef.current : mainContentScrollRef.current;
    pendingDescScrollTopRef.current = scrollEl ? scrollEl.scrollTop : null;
    isEditingDescRef.current = false;
    setIsEditingDesc(false);
  }, [clearDescAutosaveTimer, isSideLayout, persistDescDraft, taskId]);

  useLayoutEffect(() => {
    if (pendingDescScrollTopRef.current === null) return;
    const targetScrollTop = pendingDescScrollTopRef.current;
    pendingDescScrollTopRef.current = null;
    const scrollEl = isSideLayout ? bodySplitScrollRef.current : mainContentScrollRef.current;
    if (scrollEl) {
      scrollEl.scrollTop = targetScrollTop;
    }
  }, [isEditingDesc, isSideLayout]);

  useEffect(() => {
    clearDescAutosaveTimer();
    if (!taskId || !isEditingDesc || readOnly) return;
    if (normalizeDescValue(descDraft) === descLastSavedRef.current) return;
    descAutosaveTimerRef.current = setTimeout(() => {
      descAutosaveTimerRef.current = null;
      persistDescDraft(taskId, descDraft, { logActivity: false });
    }, 800);
    return () => clearDescAutosaveTimer();
  }, [descDraft, isEditingDesc, taskId, readOnly, clearDescAutosaveTimer, persistDescDraft]);

  // Checklists inline drafts
  const [checklistItemDrafts, setChecklistItemDrafts] = useState<Record<string, string>>({});
  const [editingChecklistTitleId, setEditingChecklistTitleId] = useState<string | null>(null);
  const [checklistTitleDraft, setChecklistTitleDraft] = useState('');

  // Attachments state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inFlightUploadHashesRef = useRef<Set<string>>(new Set());
  const [uploading, setUploading] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [copyingAi, setCopyingAi] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [lightboxState, setLightboxState] = useState<{ items: LightboxImageItem[]; index: number } | null>(null);
  const [imageMentionUrls, setImageMentionUrls] = useState<Record<string, string>>({});

  // Pre-resolve signed URLs for task image attachments so @ mentions show thumbnails
  const taskImageAttsKey = useMemo(
    () =>
      (task?.attachments ?? [])
        .filter((a) => isImageMimeType(a.mimeType))
        .map((a) => a.storagePath)
        .join('|'),
    [task?.attachments]
  );

  useEffect(() => {
    const paths = taskImageAttsKey ? taskImageAttsKey.split('|').filter(Boolean) : [];
    if (paths.length === 0) {
      setImageMentionUrls({});
      return;
    }
    let cancelled = false;
    void Promise.all(
      paths.map(async (p) => [p, await getAttachmentSignedUrl(p)] as const)
    ).then((pairs) => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      for (const [p, u] of pairs) {
        if (u) next[p] = u;
      }
      setImageMentionUrls(next);
    });
    return () => {
      cancelled = true;
    };
  }, [taskImageAttsKey]);

  const imageMentionOptions = useMemo<WorkImageMentionOption[]>(() => {
    return (task?.attachments ?? [])
      .filter((a) => isImageMimeType(a.mimeType))
      .map((a) => ({
        id: a.id,
        name: a.name,
        thumbnailUrl: imageMentionUrls[a.storagePath] ?? null,
        sizeLabel: formatFileSize(a.sizeBytes),
      }));
  }, [task?.attachments, imageMentionUrls]);

  // Reset drawer transient state only when switching to a different task
  useEffect(() => {
    if (!taskId) return;
    const activeTaskId = taskId;
    setTitleDraft(taskTitle ?? '');
    setDescDraft(taskDesc || '');
    descLastSavedRef.current = taskDesc;
    descSessionChangedRef.current = false;
    isEditingDescRef.current = false;
    setIsEditingDesc(false);
    setDescExpanded(false);
    setTagDraft('');
    setStatusMenuOpen(false);
    setComposerPopover(null);
    setPendingCommentAtts([]);
    setAddingSubtask(false);
    setSubtaskDraft('');
    setSubtaskPriority('medium');
    setSubtaskDue(undefined);
    inFlightUploadHashesRef.current.clear();
    setActivityEntries(getTaskActivity(activeTaskId));

    return () => {
      if (descAutosaveTimerRef.current !== null) {
        clearTimeout(descAutosaveTimerRef.current);
        descAutosaveTimerRef.current = null;
      }
      if (isEditingDescRef.current && !readOnlyRef.current) {
        const next = normalizeDescValue(descDraftRef.current);
        if (next !== descLastSavedRef.current) {
          descLastSavedRef.current = next;
          descSessionChangedRef.current = true;
          void onPatchTaskRef.current(activeTaskId, { description: next });
        }
        if (descSessionChangedRef.current) {
          descSessionChangedRef.current = false;
          logTaskEvent(activeTaskId, 'Updated description');
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  // Measure whether read-mode description overflows the collapsed preview threshold
  useEffect(() => {
    const el = descReadRef.current;
    if (!el || isEditingDesc || !descDraft.trim()) {
      setDescOverflowing(false);
      return;
    }
    const measure = () => setDescOverflowing(el.scrollHeight > 224);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [descDraft, isEditingDesc, taskId]);

  // Keep description draft synced with external updates when not actively editing
  useEffect(() => {
    if (!taskId || isEditingDescRef.current) return;
    setDescDraft(taskDesc || '');
    descLastSavedRef.current = taskDesc;
  }, [taskId, taskDesc]);

  // Drawer Escape listener — yields to floating window manager, open popovers, or active description edit
  useEffect(() => {
    if (!task || floatingWindow) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (lightboxState) {
        setLightboxState(null);
        return;
      }
      if (
        statusMenuOpen ||
        layoutPopoverOpen ||
        composerPopover !== null ||
        document.querySelector('[data-work-popover="true"], [data-radix-popper-content-wrapper]')
      ) {
        return;
      }
      if (isEditingDescRef.current) {
        exitDescEditMode();
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task, onClose, statusMenuOpen, layoutPopoverOpen, composerPopover, lightboxState, exitDescEditMode]);

  const projectMap = useMemo(() => buildProjectMap(projects), [projects]);
  const workstreamMap = useMemo(() => buildWorkstreamMap(workstreams), [workstreams]);
  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  const taskMap = useMemo(() => new Map(allTasks.map((t) => [t.id, t])), [allTasks]);

  const workstreamOptions = useMemo(
    () =>
      workstreams.map((ws) => ({
        value: ws.id,
        label: ws.name,
        icon: (
          <span
            className={`w-4 h-4 rounded-[4px] inline-flex items-center justify-center shrink-0 ${getContrastInkClass(ws.color)}`}
            style={{ backgroundColor: ws.color }}
          >
            <WorkEntityIcon
              icon={ws.icon}
              fallbackLetter={ws.name.slice(0, 1)}
              className="w-2.5 h-2.5"
              strokeWidth={2.2}
            />
          </span>
        ),
      })),
    [workstreams]
  );

  const projectOptions = useMemo(() => {
    const filtered = task?.workstreamId
      ? projects.filter((p) => {
          if (p.id === task.projectId) return true;
          const wsId =
            p.workstreamId || (p.folderId ? folderMap.get(p.folderId)?.workstreamId : undefined);
          return !wsId || wsId === task.workstreamId;
        })
      : projects;
    return filtered.map((p) => ({
      value: p.id,
      label: p.title,
      color: p.color || '#3b82f6',
    }));
  }, [projects, task?.workstreamId, task?.projectId, folderMap]);

  const depOptions = useMemo(() => {
    if (!task) return [];
    const current = task.dependsOnTaskIds ?? [];
    return allTasks
      .filter((t) => t.id !== task.id && !current.includes(t.id))
      .map((t) => ({
        value: t.id,
        label: t.title,
        color: CLICKUP_STATUS_MAP[normalizeTaskStatus(t)].color,
      }));
  }, [allTasks, task]);

  const mentionableTasks = useMemo(() => {
    const q = taskMentionQuery.trim().toLowerCase();
    const list = allTasks.filter((t) => t.id !== task?.id);
    if (!q) return list.slice(0, 30);
    return list.filter((t) => t.title.toLowerCase().includes(q)).slice(0, 30);
  }, [allTasks, task?.id, taskMentionQuery]);

  const mentionablePeople = useMemo(() => {
    const seen = new Set<string>(['Me']);
    const out = ['Me'];
    for (const name of collaboratorNames) {
      const trimmed = name.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
      }
    }
    return out;
  }, [collaboratorNames]);

  const uploadFiles = useCallback(
    async (files: FileList | File[], attachToComment = false) => {
      if (!task || readOnly) return;
      if (!ownerUserId) {
        appFeedback.error('Please sign in to upload attachments.');
        return;
      }
      const list = Array.from(files);
      if (list.length === 0) return;

      setUploading(true);
      const batchHashes = new Set<string>();
      const addedHashes: string[] = [];
      try {
        const existing = task.attachments ?? [];
        const existingByHash = new Map<string, TaskAttachment>();
        for (const att of existing) {
          if (att.contentHash) existingByHash.set(att.contentHash, att);
        }
        const added: TaskAttachment[] = [];
        const usedNames = existing.map((a) => a.name);
        for (const file of list) {
          const contentHash = await computeFileContentHash(file).catch(() => undefined);
          if (contentHash) {
            const dup = existingByHash.get(contentHash);
            if (dup || inFlightUploadHashesRef.current.has(contentHash) || batchHashes.has(contentHash)) {
              const dupName = dup?.name;
              appFeedback.notify({
                type: 'warning',
                dir,
                title:
                  dir === 'rtl'
                    ? dupName
                      ? `الصورة مرفقة بالفعل (${dupName})`
                      : 'هذه الصورة مرفقة بالفعل أو قيد الرفع'
                    : dupName
                    ? `Image already attached (${dupName})`
                    : 'This image is already attached or uploading',
              });
              continue;
            }
            batchHashes.add(contentHash);
            inFlightUploadHashesRef.current.add(contentHash);
            addedHashes.push(contentHash);
          }
          const res = await uploadTaskAttachment(ownerUserId, task.id, file, {
            taskTitle: task.title,
            existingNames: usedNames,
            contentHash,
          });
          if (res.error) {
            appFeedback.notify({
              type: 'error',
              dir,
              title: dir === 'rtl' ? 'تعذر رفع المرفق' : 'Attachment upload failed',
              description: `${file.name}: ${res.error}`,
            });
          } else if (res.attachment) {
            usedNames.push(res.attachment.name);
            added.push(res.attachment);
          }
        }
        if (added.length > 0) {
          const hasCover = existing.some((a) => a.isCover);
          const withAutoCover = added.map((att, idx) =>
            !hasCover && idx === 0 && isImageMimeType(att.mimeType)
              ? { ...att, isCover: true }
              : att
          );
          await onPatchTask(task.id, { attachments: [...existing, ...withAutoCover] });
          const entry = logTaskEvent(
            task.id,
            `Uploaded ${added.length} file${added.length > 1 ? 's' : ''} (${added.map((a) => a.name).join(', ')})`
          );
          if (entry) setActivityEntries((prev) => [...prev, entry]);

          if (attachToComment) {
            setPendingCommentAtts((prev) => [
              ...prev,
              ...added.map((a) => ({
                id: a.id,
                name: a.name,
                storagePath: a.storagePath,
                mimeType: a.mimeType,
              })),
            ]);
          }
          appFeedback.success(`Uploaded ${added.length} file${added.length > 1 ? 's' : ''}`);
        }
      } finally {
        for (const h of addedHashes) {
          inFlightUploadHashesRef.current.delete(h);
        }
        setUploading(false);
      }
    },
    [task, readOnly, ownerUserId, onPatchTask, dir]
  );

  // Global Ctrl+V screenshot paste listener (only on the active floating window when multiple are open)
  useEffect(() => {
    if (!task || readOnly) return;
    const handleWindowPaste = (e: ClipboardEvent) => {
      if (floatingWindow && !floatingWindow.isActive) return;
      const items = Array.from(e.clipboardData?.items ?? []);
      const imageFiles = items
        .filter((item) => item.kind === 'file' && isImageMimeType(item.type))
        .map((item) => item.getAsFile())
        .filter((f): f is File => Boolean(f));
      if (imageFiles.length > 0) {
        e.preventDefault();
        const isInComment =
          document.activeElement &&
          commentTextareaRef.current &&
          document.activeElement === commentTextareaRef.current;
        void uploadFiles(imageFiles, Boolean(isInComment));
      }
    };
    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [task, readOnly, uploadFiles, floatingWindow]);

  if (!task || typeof document === 'undefined') return null;

  const status = normalizeTaskStatus(task);
  const statusMeta = CLICKUP_STATUS_MAP[status];
  const isDone = status === 'DONE';
  const isFocused = focusedTaskId === task.id;
  const project = task.projectId ? projectMap.get(task.projectId) : undefined;
  const folder = project?.folderId ? folderMap.get(project.folderId) : undefined;
  const wsId = resolveTaskWorkstreamId(task, projectMap);
  const workstream = wsId ? workstreamMap.get(wsId) : undefined;
  const subStats = getSubtaskStats(task);
  const clStats = getChecklistStats(task);
  const attachments = task.attachments ?? [];
  const checklists = task.checklists ?? [];
  const trackedMins = getTaskTrackedMinutes(task);
  const effectiveElapsedSeconds = isFocused && activeFocusStartedAt ? drawerElapsedSeconds : elapsedSeconds;
  const liveTotalMins = isFocused ? trackedMins + Math.round(effectiveElapsedSeconds / 60) : trackedMins;
  const rateInfo = getEffectiveHourlyRate(task, projectMap, workstreamMap);
  const billable = rateInfo ? computeBillableAmount(liveTotalMins, rateInfo.rate) : 0;

  const currentDeps = task.dependsOnTaskIds ?? [];
  const blockedByTasks = currentDeps
    .map((id) => taskMap.get(id))
    .filter((t): t is LifeTask => Boolean(t));
  const blockingTasks = getBlockingTasks(task, allTasks);
  const currentTags = task.tags ?? [];

  const navIndex = orderedTaskIds ? orderedTaskIds.indexOf(task.id) : -1;
  const prevTaskId = navIndex > 0 && orderedTaskIds ? orderedTaskIds[navIndex - 1] : null;
  const nextTaskId =
    orderedTaskIds && navIndex >= 0 && navIndex < orderedTaskIds.length - 1
      ? orderedTaskIds[navIndex + 1]
      : null;

  const handleChangeLayout = (next: TaskDetailLayout) => {
    setLayout(next);
    try {
      localStorage.setItem(LAYOUT_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    setLayoutPopoverOpen(false);
  };

  const togglePanelCollapsed = () => {
    setPanelCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PANEL_COLLAPSED_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const changeAttachmentViewMode = (mode: 'list' | 'grid') => {
    setAttachmentViewMode(mode);
    try {
      localStorage.setItem(ATTACHMENT_VIEW_KEY, mode);
    } catch {
      // ignore
    }
  };

  const recordEvent = (message: string) => {
    const entry = logTaskEvent(task.id, message);
    if (entry) setActivityEntries((prev) => [...prev, entry]);
  };

  const patchAndLog = async (patch: Partial<LifeTask>, logMsg?: string) => {
    if (readOnly) return;
    await onPatchTask(task.id, patch);
    if (logMsg) recordEvent(logMsg);
  };

  const activeCustomStatus =
    statusList && statusList.length > 0
      ? statusList.find((s) => s.id === resolveTaskStatusKey(task, statusList, taskStatusOverrides ?? {}))
      : undefined;
  const activeStatusLabel = activeCustomStatus?.label ?? statusMeta.labelAr;
  const activeStatusColor = activeCustomStatus?.color ?? statusMeta.color;

  const handleSetStatus = async (nextStatus: TaskStatus, custom?: WorkCustomStatus) => {
    if (readOnly) return;
    setStatusMenuOpen(false);
    if (custom && onChangeTaskStatus) {
      if (activeCustomStatus?.id === custom.id) return;
      await onChangeTaskStatus(task.id, custom);
      recordEvent(`Changed status from ${activeStatusLabel} to ${custom.label}`);
      return;
    }
    if (nextStatus === status) return;
    await patchAndLog(
      {
        status: nextStatus,
        isCompleted: nextStatus === 'DONE',
        completedAt: nextStatus === 'DONE' ? new Date().toISOString() : undefined,
      },
      `Changed status from ${activeStatusLabel} to ${CLICKUP_STATUS_MAP[nextStatus].labelAr}`
    );
  };

  const handleStepStatus = (delta: -1 | 1) => {
    if (statusList && statusList.length > 0 && activeCustomStatus) {
      const idx = statusList.findIndex((s) => s.id === activeCustomStatus.id);
      const next = statusList[(idx + delta + statusList.length) % statusList.length];
      void handleSetStatus(next.coreStatus, next);
      return;
    }
    const idx = STATUS_SEQUENCE.indexOf(status);
    void handleSetStatus(STATUS_SEQUENCE[(idx + delta + STATUS_SEQUENCE.length) % STATUS_SEQUENCE.length]);
  };

  const handleSaveTitle = () => {
    if (readOnly) return;
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== task.title) {
      void patchAndLog({ title: trimmed }, `Renamed task to "${trimmed}"`);
    } else {
      setTitleDraft(task.title);
    }
  };

  const handleToggleDescriptionChecklist = (lineIndex: number) => {
    if (readOnly) return;
    const base = descDraft || task.description || '';
    const updated = toggleChecklistAtLine(base, lineIndex);
    if (updated === base) return;
    descLastSavedRef.current = updated;
    setDescDraft(updated);
    void patchAndLog({ description: updated }, 'Updated description checklist');
  };

  const handleCopyForAi = async (includeLinks: boolean) => {
    if (!task || copyingAi) return;
    setCopyingAi(true);
    const buildMd = async (): Promise<string> => {
      let attachmentUrls: Record<string, string | null> | undefined;
      if (includeLinks && attachments.length > 0) {
        const pairs = await Promise.all(
          attachments.map(async (att) => [att.id, await getAttachmentSignedUrl(att.storagePath)] as const)
        );
        attachmentUrls = Object.fromEntries(pairs);
      }
      return formatTaskForAiPrompt({
        task,
        workstream,
        folder,
        project,
        statusLabel: activeStatusLabel,
        blockedByTasks,
        blockingTasks,
        attachmentUrls,
      });
    };

    try {
      // Preserve user gesture on Safari/iOS when resolving signed URLs before writing clipboard.
      if (includeLinks && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const blobPromise = buildMd().then((md) => new Blob([md], { type: 'text/plain' }));
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blobPromise })]);
      } else {
        const md = await buildMd();
        try {
          await navigator.clipboard.writeText(md);
        } catch {
          const ta = document.createElement('textarea');
          ta.value = md;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.focus();
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
      }
      appFeedback.success(
        includeLinks
          ? dir === 'rtl' ? 'تم نسخ تفاصيل المهمة بروابط المرفقات للـ AI' : 'Copied task context with links for AI'
          : dir === 'rtl' ? 'تم نسخ تفاصيل المهمة بصيغة Markdown للـ AI' : 'Copied task Markdown for AI'
      );
    } catch {
      appFeedback.error(dir === 'rtl' ? 'تعذر النسخ إلى الحافظة' : 'Failed to copy to clipboard');
    } finally {
      setCopyingAi(false);
    }
  };

  const handleDownloadAll = async () => {
    if (attachments.length === 0 || downloadingAll) return;
    setDownloadingAll(true);
    try {
      const { succeeded, failed } = await downloadAllTaskAttachments(attachments);
      if (failed === 0) {
        appFeedback.notify({
          type: 'success',
          dir,
          title: dir === 'rtl' ? `تم تحميل ${succeeded} ملفات` : `Downloaded ${succeeded} files`,
        });
      } else {
        appFeedback.notify({
          type: 'warning',
          dir,
          title: dir === 'rtl' ? 'اكتمل التحميل مع بعض الأخطاء' : 'Download partially completed',
          description:
            dir === 'rtl'
              ? `تم تحميل ${succeeded} وفشل ${failed}`
              : `Downloaded ${succeeded}, failed ${failed}`,
        });
      }
    } finally {
      setDownloadingAll(false);
    }
  };

  const openImageGallery = (clickedAtt: TaskAttachment, initialUrl?: string) => {
    const imageAtts = attachments.filter((a) => isImageMimeType(a.mimeType));
    const items: LightboxImageItem[] = imageAtts.map((a) => ({
      id: a.id,
      name: a.name,
      storagePath: a.storagePath,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      initialUrl:
        a.id === clickedAtt.id
          ? initialUrl ?? imageMentionUrls[a.storagePath]
          : imageMentionUrls[a.storagePath],
    }));
    const idx = Math.max(0, imageAtts.findIndex((a) => a.id === clickedAtt.id));
    setLightboxState({ items, index: idx });
  };

  const handleOpenImageByName = (rawName: string) => {
    const target = rawName.trim().toLowerCase();
    const imageAtts = attachments.filter((a) => isImageMimeType(a.mimeType));
    const matched =
      imageAtts.find((a) => a.name.trim().toLowerCase() === target) ??
      imageAtts.find((a) => a.name.trim().toLowerCase().includes(target));
    if (matched) {
      openImageGallery(matched);
    } else {
      appFeedback.notify({
        type: 'warning',
        dir,
        title:
          dir === 'rtl'
            ? `الصورة غير موجودة في المرفقات (${rawName})`
            : `Image not found in attachments (${rawName})`,
      });
    }
  };

  const handleCommitNewSubtask = async () => {
    if (readOnly) return;
    const trimmed = subtaskDraft.trim();
    if (!trimmed) return;
    await onAddSubtask(task.id, trimmed, {
      priority: subtaskPriority,
      dueDate: subtaskDue,
    });
    recordEvent(`Added subtask "${trimmed}"`);
    setSubtaskDraft('');
    setSubtaskPriority('medium');
    setSubtaskDue(undefined);
    setAddingSubtask(false);
  };

  const handleAddTag = () => {
    if (readOnly) return;
    const trimmed = tagDraft.trim().replace(/^#/, '');
    if (!trimmed) return;
    setTagDraft('');
    if (currentTags.some((t) => t.toLowerCase() === trimmed.toLowerCase())) return;
    void patchAndLog({ tags: [...currentTags, trimmed] }, `Added tag #${trimmed}`);
  };

  const handleRemoveTag = (tagToRemove: string) => {
    if (readOnly) return;
    const next = currentTags.filter((t) => t !== tagToRemove);
    void patchAndLog({ tags: next.length > 0 ? next : undefined }, `Removed tag #${tagToRemove}`);
  };

  const handleLogManualSession = async (session: TaskFocusSession) => {
    if (readOnly) return;
    const nextSessions = [...(task.focusSessions ?? []), session];
    const nextActual = deriveActualMinutesFromSessions(nextSessions);
    await patchAndLog(
      { focusSessions: nextSessions, actualMinutes: nextActual },
      `Logged ${formatMinutesCompact(session.durationMinutes)}${session.note ? `: ${session.note}` : ''}`
    );
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (readOnly) return;
    const existing = (task.focusSessions ?? []).find((s) => s.id === sessionId);
    const nextSessions = (task.focusSessions ?? []).filter((s) => s.id !== sessionId);
    const nextActual = deriveActualMinutesFromSessions(nextSessions);
    await patchAndLog(
      { focusSessions: nextSessions, actualMinutes: nextActual },
      existing
        ? `Deleted time entry (${existing.durationMinutes > 0 ? formatMinutesCompact(existing.durationMinutes) : '<1m'})`
        : 'Deleted time entry'
    );
  };

  const toggleDependency = (depId: string) => {
    if (readOnly) return;
    const depTitle = taskMap.get(depId)?.title || 'task';
    const removing = currentDeps.includes(depId);
    const next = removing ? currentDeps.filter((id) => id !== depId) : [...currentDeps, depId];
    void patchAndLog(
      { dependsOnTaskIds: next },
      removing ? `Removed dependency "${depTitle}"` : `Added dependency "${depTitle}"`
    );
  };

  const insertIntoComment = (snippet: string) => {
    setNoteDraft((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${snippet}`);
    setComposerPopover(null);
    requestAnimationFrame(() => commentTextareaRef.current?.focus());
  };

  const handleSendComment = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!noteDraft.trim() && pendingCommentAtts.length === 0) return;
    const entry = addTaskNote(task.id, noteDraft, pendingCommentAtts);
    if (entry) {
      setActivityEntries((prev) => [...prev, entry]);
      setNoteDraft('');
      setPendingCommentAtts([]);
      setComposerPopover(null);
    }
  };

  // Checklist actions
  const handleAddChecklist = () => {
    if (readOnly) return;
    const next = addChecklist(
      task,
      checklists.length === 0 ? 'Checklist' : `Checklist ${checklists.length + 1}`
    );
    void patchAndLog({ checklists: next.checklists }, 'Added checklist');
  };

  const handleAddChecklistItem = (checklistId: string) => {
    if (readOnly) return;
    const draft = (checklistItemDrafts[checklistId] ?? '').trim();
    if (!draft) return;
    setChecklistItemDrafts((prev) => ({ ...prev, [checklistId]: '' }));
    const next = addChecklistItem(task, checklistId, draft);
    void onPatchTask(task.id, { checklists: next.checklists });
  };

  const handleToggleCover = (attId: string) => {
    if (readOnly) return;
    const target = attachments.find((a) => a.id === attId);
    if (!target) return;
    const nextValue = !target.isCover;
    const nextAttachments = attachments.map((a) => ({
      ...a,
      isCover: a.id === attId ? nextValue : false,
    }));
    void onPatchTask(task.id, { attachments: nextAttachments });
  };

  const handleDeleteAttachment = (att: TaskAttachment) => {
    if (readOnly) return;
    const nextAttachments = attachments.filter((a) => a.id !== att.id);
    void patchAndLog(
      { attachments: nextAttachments.length > 0 ? nextAttachments : undefined },
      `Removed attachment "${att.name}"`
    );
    void removeTaskAttachmentFiles([att.storagePath]);
  };

  const layoutCardClass = standalone || floatingWindow
    ? 'w-full h-full rounded-none border-0'
    : layout === 'fullscreen'
    ? 'w-screen h-[100dvh] rounded-none border-0'
    : layout === 'sidebar'
    ? 'w-full max-w-[540px] h-[100dvh] rounded-none border-l border-[var(--cu-border-strong)] ml-auto'
    : 'w-full max-w-[1100px] h-[min(88dvh,820px)] rounded-[var(--cu-radius-xl)] border border-[var(--cu-border-strong)] mx-auto my-auto';

  const wrapperClass = standalone || floatingWindow
    ? 'flex-1 flex flex-col w-full h-full bg-[var(--cu-bg-elevated)] overflow-hidden'
    : layout === 'modal'
    ? 'fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-3 sm:p-6 bg-black/50 backdrop-blur-[2px]'
    : layout === 'sidebar'
    ? 'fixed inset-0 z-[var(--z-modal)] flex justify-end bg-black/25 backdrop-blur-[1px]'
    : 'fixed inset-0 z-[var(--z-modal)] flex bg-[var(--cu-bg-elevated)]';

  const priorityOptions = CLICKUP_PRIORITIES.map((p) => ({
    value: p.key,
    label: p.labelAr,
    icon: <Flag className="w-3.5 h-3.5" style={{ color: p.color, fill: p.color }} strokeWidth={1.75} />,
  }));

  const currentPriorityMeta =
    CLICKUP_PRIORITIES.find((p) => p.key === (task.priority || 'medium')) || CLICKUP_PRIORITIES[1];

  const activityPanelContent = (
    <div className="flex flex-col h-full bg-[var(--cu-bg-app)]/45 min-w-0">
      {/* Clean 2-tab Header: Activity | Focus */}
      <div className="h-10 px-3 flex items-center justify-between border-b border-[var(--cu-border)] shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('activity')}
            className={`h-7 px-2 rounded-md text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'activity'
                ? 'bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] border border-[var(--cu-border)]'
                : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Activity</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sessions')}
            className={`h-7 px-2 rounded-md text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'sessions'
                ? 'bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] border border-[var(--cu-border)]'
                : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Focus ({(task.focusSessions ?? []).length})</span>
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {activeTab === 'activity' &&
          (activityEntries.length === 0 ? (
            <div className="py-10 text-center text-[12px] text-[var(--cu-text-muted)]">
              No comments or activity yet.
            </div>
          ) : (
            activityEntries.map((entry) => (
              <div
                key={entry.id}
                className={`group text-[12px] ${
                  entry.kind === 'note'
                    ? 'p-2.5 rounded-lg bg-[var(--cu-bg-elevated)] border border-[var(--cu-border)]'
                    : 'px-1 py-0.5 text-[11.5px] text-[var(--cu-text-muted)]'
                }`}
              >
                {entry.kind === 'note' ? (
                  <>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-semibold text-[#7b68ee]">Me</span>
                      <div className="flex items-center gap-1">
                        <span className="text-[10.5px] text-[var(--cu-text-muted)] tabular-nums">
                          {formatActivityTime(entry.createdAt)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            deleteTaskActivityEntry(task.id, entry.id);
                            setActivityEntries((prev) => prev.filter((e) => e.id !== entry.id));
                          }}
                          className="opacity-0 group-hover:opacity-100 w-4 h-4 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-red-500 cursor-pointer"
                          aria-label="Delete comment"
                        >
                          <X className="w-3 h-3" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                    {entry.message && (
                      <WorkRichTextView
                        text={entry.message}
                        dir={dir}
                        compact
                        onSelectTask={onSelectTask}
                        onOpenImageByName={handleOpenImageByName}
                      />
                    )}
                    {entry.attachments?.map((att) => (
                      <InlineAttachmentPreview
                        key={att.id}
                        attachment={att}
                        onPreview={(url) =>
                          setLightboxState({
                            items: [
                              {
                                id: att.id,
                                name: att.name,
                                storagePath: att.storagePath,
                                mimeType: att.mimeType,
                                initialUrl: url,
                              },
                            ],
                            index: 0,
                          })
                        }
                      />
                    ))}
                  </>
                ) : (
                  <div className="flex items-baseline justify-between gap-2">
                    <span dir="auto" className="leading-snug">
                      {entry.message}
                    </span>
                    <span className="text-[10px] opacity-70 shrink-0 tabular-nums">
                      {formatActivityTime(entry.createdAt)}
                    </span>
                  </div>
                )}
              </div>
            ))
          ))}

        {activeTab === 'sessions' && (
          <div className="space-y-1.5">
            {liveTotalMins > 0 && (
              <div className="p-2.5 rounded-lg bg-[var(--cu-bg-elevated)] border border-[var(--cu-border)] flex items-center justify-between text-[12px]">
                <span className="text-[var(--cu-text-muted)] font-medium">Total tracked</span>
                <span className="font-mono font-bold text-[var(--cu-status-done)]">
                  {formatMinutesCompact(liveTotalMins)}
                  {billable > 0 && rateInfo
                    ? ` · ${formatCurrencyCompact(billable, rateInfo.currency)}`
                    : ''}
                </span>
              </div>
            )}
            {(task.focusSessions ?? []).length === 0 ? (
              <div className="py-10 text-center text-[12px] text-[var(--cu-text-muted)]">
                No focus sessions logged yet.
              </div>
            ) : (
              [...(task.focusSessions ?? [])]
                .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
                .map((sess) => (
                  <div
                    key={sess.id}
                    className="h-9 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-elevated)] flex items-center justify-between gap-2 text-[12px]"
                  >
                    <span className="font-medium truncate tabular-nums">
                      {formatActivityTime(sess.startedAt)}
                    </span>
                    <span className="font-mono font-semibold text-[var(--cu-status-done)] shrink-0">
                      {formatMinutesCompact(sess.durationMinutes)}
                    </span>
                  </div>
                ))
            )}
          </div>
        )}
      </div>

      {/* Rich Comment Composer Toolbar */}
      {activeTab === 'activity' && (
        <div
          ref={composerRef}
          className="relative p-2.5 border-t border-[var(--cu-border)] bg-[var(--cu-bg-elevated)] shrink-0"
        >
          {/* Floating Composer Popovers (Emoji / Task # / Person @) */}
          {composerPopover === 'emoji' && (
            <div
              data-work-popover="true"
              className="absolute bottom-[calc(100%-4px)] left-2.5 z-40 w-60 p-2 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg grid grid-cols-6 gap-1"
            >
              {EMOJI_LIST.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => insertIntoComment(em)}
                  className="h-8 rounded-md hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center justify-center text-base cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          )}

          {composerPopover === 'task' && (
            <div
              data-work-popover="true"
              className="absolute bottom-[calc(100%-4px)] left-2.5 z-40 w-[280px] p-1.5 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg space-y-1.5"
            >
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-[var(--cu-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                />
                <input
                  type="text"
                  autoFocus
                  dir={taskMentionQuery ? 'auto' : dir}
                  value={taskMentionQuery}
                  onChange={(e) => setTaskMentionQuery(e.target.value)}
                  placeholder={dir === 'rtl' ? 'ربط مهمة...' : 'Link a task...'}
                  className="w-full h-8 ps-8 pe-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[12.5px] focus:outline-none focus:border-[#7b68ee]"
                />
              </div>
              <div className="max-h-48 overflow-y-auto space-y-0.5">
                {mentionableTasks.length === 0 ? (
                  <div className="py-4 text-center text-[11.5px] text-[var(--cu-text-muted)]">
                    No matching tasks
                  </div>
                ) : (
                  mentionableTasks.map((mt) => (
                    <button
                      key={mt.id}
                      type="button"
                      onClick={() => {
                        insertIntoComment(`[[task:${mt.id}|${mt.title}]] `);
                        setTaskMentionQuery('');
                      }}
                      className="w-full h-8 px-2 rounded-md flex items-center gap-2 text-[12px] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer text-start"
                    >
                      <span
                        className="w-2 h-2 rounded-[2px] shrink-0"
                        style={{
                          backgroundColor: CLICKUP_STATUS_MAP[normalizeTaskStatus(mt)].color,
                        }}
                      />
                      <span dir="auto" className="truncate">
                        {mt.title}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {composerPopover === 'person' && (
            <div
              data-work-popover="true"
              className="absolute bottom-[calc(100%-4px)] left-2.5 z-40 w-52 p-1 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg space-y-0.5 max-h-48 overflow-y-auto"
            >
              {mentionablePeople.map((person) => (
                <button
                  key={person}
                  type="button"
                  onClick={() => insertIntoComment(`@${person.replace(/\s+/g, '_')} `)}
                  className="w-full h-8 px-2 rounded-md flex items-center gap-2 text-[12.5px] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer text-start"
                >
                  <span className="w-5 h-5 rounded-full bg-[#7b68ee]/15 text-[#7b68ee] text-[10px] font-bold flex items-center justify-center shrink-0">
                    {person.slice(0, 1).toUpperCase()}
                  </span>
                  <span dir="auto" className="truncate font-medium">
                    {person}
                  </span>
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={handleSendComment}
            className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] focus-within:border-[var(--cu-accent)] transition-colors"
          >
            {pendingCommentAtts.length > 0 && (
              <div className="px-2 pt-2 flex flex-wrap gap-1">
                {pendingCommentAtts.map((att) => (
                  <span
                    key={att.id}
                    className="h-6 px-2 rounded-md bg-[#7b68ee]/12 text-[#7b68ee] text-[11px] font-medium inline-flex items-center gap-1 max-w-full"
                  >
                    <Paperclip className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                    <span dir="auto" className="truncate max-w-[140px]">
                      {att.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingCommentAtts((prev) => prev.filter((p) => p.id !== att.id))
                      }
                      className="cursor-pointer opacity-75 hover:opacity-100"
                    >
                      <X className="w-3 h-3" strokeWidth={1.75} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <WorkSmartTextarea
              variant="composer"
              dir={dir}
              textareaRef={commentTextareaRef}
              value={noteDraft}
              onChange={setNoteDraft}
              showToolbar={false}
              enableSlashMenu
              imageMentions={imageMentionOptions}
              enterSubmitsOnPlainText
              onSubmit={() => handleSendComment()}
              onKeyDown={(e) => {
                if (e.key === '#') {
                  const el = e.currentTarget;
                  const pos = el.selectionStart ?? el.value.length;
                  const lineStart = el.value.lastIndexOf('\n', Math.max(0, pos - 1)) + 1;
                  const before = pos <= 0 ? '' : el.value.slice(lineStart, pos);
                  // Keep line-start `#` available for Markdown headings (`# `, `## `).
                  if (before.trim().length > 0 && !/^#{1,2}$/.test(before)) {
                    setComposerPopover('task');
                  }
                }
              }}
              minRows={2}
              maxHeight={140}
              placeholder={dir === 'rtl' ? 'اكتب تعليقاً... (- للقائمة، / للأوامر)' : 'Write a comment... (- bullet, / commands)'}
            />

            <div className="px-2 pb-1.5 flex items-center justify-between gap-1 rounded-b-lg">
              <div className="flex items-center gap-0.5">
                <input
                  ref={commentFileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      void uploadFiles(e.target.files, true);
                      e.target.value = '';
                    }
                  }}
                />
                <button
                  type="button"
                  disabled={readOnly || uploading}
                  onClick={() => commentFileInputRef.current?.click()}
                  className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer disabled:opacity-40"
                  title="Attach file"
                  aria-label="Attach file to comment"
                >
                  <Paperclip className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setComposerPopover((prev) => (prev === 'emoji' ? null : 'emoji'))
                  }
                  className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer ${
                    composerPopover === 'emoji'
                      ? 'bg-[#7b68ee]/15 text-[#7b68ee]'
                      : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                  }`}
                  title="Emoji"
                  aria-label="Insert emoji"
                >
                  <Smile className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setComposerPopover((prev) => (prev === 'task' ? null : 'task'))
                  }
                  className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer ${
                    composerPopover === 'task'
                      ? 'bg-[#7b68ee]/15 text-[#7b68ee]'
                      : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                  }`}
                  title="Mention task (#)"
                  aria-label="Link a task"
                >
                  <Hash className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setComposerPopover((prev) => (prev === 'person' ? null : 'person'))
                  }
                  className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer ${
                    composerPopover === 'person'
                      ? 'bg-[#7b68ee]/15 text-[#7b68ee]'
                      : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                  }`}
                  title="Mention person (@)"
                  aria-label="Mention person"
                >
                  <AtSign className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </div>

              <button
                type="submit"
                disabled={!noteDraft.trim() && pendingCommentAtts.length === 0}
                className="w-7 h-7 rounded-md bg-[#7b68ee] hover:bg-[#6c5ce7] text-white flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer transition-colors"
                aria-label="Send comment"
              >
                <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );

  const drawerContent = (
    <div
      dir={dir}
      className={wrapperClass}
      onClick={() => {
        if (!standalone && !floatingWindow && layout !== 'fullscreen') onClose();
      }}
    >
      <div
        className={`flex flex-col bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] ${standalone || floatingWindow ? '' : 'shadow-2xl'} overflow-hidden ${layoutCardClass}`}
        style={isMobile && keyboardInset > 0 ? { paddingBottom: keyboardInset } : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Bar */}
        <div
          className={`h-11 px-3 border-b border-[var(--cu-border)] flex items-center justify-between gap-2 shrink-0 bg-[var(--cu-bg-surface)] touch-none md:touch-auto relative ${
            floatingWindow ? 'cursor-grab active:cursor-grabbing select-none' : ''
          }`}
          onPointerDown={floatingWindow?.onHeaderPointerDown}
          onDoubleClick={floatingWindow ? () => floatingWindow.onToggleMaximize() : undefined}
          onTouchStart={(e) => {
            if (!isMobile || standalone) return;
            swipeStartXRef.current = e.touches[0]?.clientX ?? null;
            swipeStartYRef.current = e.touches[0]?.clientY ?? null;
            swipeDeltaYRef.current = 0;
          }}
          onTouchMove={(e) => {
            if (swipeStartYRef.current === null || swipeStartXRef.current === null) return;
            const x = e.touches[0]?.clientX ?? swipeStartXRef.current;
            const y = e.touches[0]?.clientY ?? swipeStartYRef.current;
            const dx = Math.abs(x - swipeStartXRef.current);
            const dy = y - swipeStartYRef.current;
            if (dx > Math.abs(dy)) {
              swipeDeltaYRef.current = 0;
              return;
            }
            swipeDeltaYRef.current = Math.max(0, dy);
          }}
          onTouchEnd={() => {
            if (swipeStartYRef.current !== null && swipeDeltaYRef.current >= 72) {
              onClose();
            }
            swipeStartXRef.current = null;
            swipeStartYRef.current = null;
            swipeDeltaYRef.current = 0;
          }}
          onTouchCancel={() => {
            swipeStartXRef.current = null;
            swipeStartYRef.current = null;
            swipeDeltaYRef.current = 0;
          }}
        >
          {isMobile && !standalone && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 h-1 w-9 rounded-full bg-[var(--cu-border-strong)]/80"
            />
          )}
          <div className="flex items-center gap-2 min-w-0">
            {standalone && (
              <button
                type="button"
                onClick={onExitStandalone ?? onClose}
                className="h-7 px-2.5 rounded-[var(--cu-radius-sm)] border border-[var(--cu-border)] bg-[var(--cu-bg-app)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[12px] font-semibold text-[var(--cu-text-primary)] flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
              >
                <ChevronRight className={`w-3.5 h-3.5 ${dir === 'rtl' ? '' : 'rotate-180'}`} />
                <span>Back to Workspace</span>
              </button>
            )}
            {!standalone && orderedTaskIds && onSelectTask && (
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={!prevTaskId}
                  onClick={() => prevTaskId && onSelectTask(prevTaskId)}
                  className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer"
                  title="Previous task"
                >
                  <ArrowUp className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  disabled={!nextTaskId}
                  onClick={() => nextTaskId && onSelectTask(nextTaskId)}
                  className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer"
                  title="Next task"
                >
                  <ArrowDown className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5 text-[12px] min-w-0 text-[var(--cu-text-muted)]">
              {workstream && (
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-4 h-4 rounded-[4px] text-[9px] font-bold flex items-center justify-center shrink-0 ${getContrastInkClass(workstream.color)}`}
                    style={{ backgroundColor: workstream.color }}
                  >
                    <WorkEntityIcon
                      icon={workstream.icon}
                      fallbackLetter={workstream.name.slice(0, 1)}
                      className="w-2.5 h-2.5"
                      strokeWidth={2.2}
                    />
                  </span>
                  <span dir="auto" className="truncate font-semibold text-[var(--cu-text-secondary)]">
                    {workstream.name}
                  </span>
                </span>
              )}
              {folder && (
                <>
                  {workstream && <span>/</span>}
                  <span className="flex items-center gap-1 min-w-0">
                    <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: folder.color }} strokeWidth={1.75} />
                    <span dir="auto" className="truncate">
                      {folder.name}
                    </span>
                  </span>
                </>
              )}
              {project && (
                <>
                  {(workstream || folder) && <span>/</span>}
                  <span className="flex items-center gap-1 min-w-0">
                    <List
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: project.color || workstream?.color || '#3b82f6' }}
                      strokeWidth={1.75}
                    />
                    <span dir="auto" className="truncate font-semibold text-[var(--cu-text-primary)]">
                      {project.title}
                    </span>
                  </span>
                </>
              )}
              {!workstream && !folder && !project && (
                <span className="font-semibold text-[var(--cu-text-secondary)]">Work Task</span>
              )}
            </div>
          </div>

          <div
            className="flex items-center gap-1 shrink-0"
            data-no-drag="true"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {liveViewers.length > 0 && (
              <span
                className="flex items-center -space-x-1.5 rtl:space-x-reverse me-1 shrink-0"
                title={`${dir === 'rtl' ? 'يشاهد المهمة الآن' : 'Viewing now'}: ${liveViewers.map((v) => v.name).join('، ')}`}
              >
                {liveViewers.slice(0, 3).map((viewer) => (
                  <span
                    key={viewer.userId}
                    className="relative w-6 h-6 rounded-full ring-2 ring-[var(--cu-bg-surface)] bg-[var(--cu-bg-column)] text-[var(--cu-text-secondary)] text-[9.5px] font-bold flex items-center justify-center shrink-0"
                  >
                    {viewer.avatarUrl ? (
                      <img src={viewer.avatarUrl} alt={viewer.name} className="w-full h-full object-cover rounded-full" />
                    ) : (
                      viewer.name.slice(0, 2).toUpperCase()
                    )}
                    <span
                      className="absolute -bottom-0.5 -end-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-[1.5px] ring-[var(--cu-bg-surface)]"
                      aria-hidden="true"
                    />
                  </span>
                ))}
                {liveViewers.length > 3 && (
                  <span className="w-6 h-6 rounded-full ring-2 ring-[var(--cu-bg-surface)] bg-[var(--cu-bg-column)] text-[var(--cu-text-secondary)] text-[9.5px] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                    +{liveViewers.length - 3}
                  </span>
                )}
              </span>
            )}
            {!readOnly && (
              <button
                type="button"
                onClick={() => void patchAndLog({ isFavorite: !task.isFavorite })}
                className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                  task.isFavorite
                    ? 'text-amber-400 hover:bg-amber-500/10'
                    : 'text-[var(--cu-text-muted)] hover:text-amber-400 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                }`}
                title="Favorite task"
              >
                <Star
                  className={`w-3.5 h-3.5 ${task.isFavorite ? 'fill-amber-400' : ''}`}
                  strokeWidth={1.75}
                />
              </button>
            )}

            {/* Copy for AI Split Action */}
            <div className="inline-flex items-center rounded-md border border-[var(--cu-border)] overflow-hidden shrink-0">
              <button
                type="button"
                disabled={copyingAi}
                onClick={() => void handleCopyForAi(false)}
                className="min-h-11 md:min-h-7 px-2 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                title={dir === 'rtl' ? 'نسخ المهمة كـ Markdown للـ AI Editor' : 'Copy task Markdown for AI editor'}
              >
                {copyingAi ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Code2 className="w-3.5 h-3.5 text-[var(--cu-accent)]" strokeWidth={1.75} />
                )}
                <span className="hidden sm:inline">{dir === 'rtl' ? 'نسخ للـ AI' : 'Copy for AI'}</span>
              </button>
              <DropdownMenu dir={dir}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    disabled={copyingAi}
                    className="min-h-11 md:min-h-7 min-w-10 md:min-w-0 md:w-5 border-s border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center justify-center cursor-pointer text-[var(--cu-text-muted)] disabled:opacity-50"
                    aria-label={dir === 'rtl' ? 'خيارات نسخ المهمة للـ AI' : 'Copy for AI options'}
                  >
                    <ChevronDown className="w-3 h-3" strokeWidth={2} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent data-work-popover="true" align="end" className="w-56 rounded-lg">
                  <DropdownMenuItem onClick={() => void handleCopyForAi(false)}>
                    <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{dir === 'rtl' ? 'نسخ Markdown (سريع)' : 'Copy Markdown (fast)'}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={attachments.length === 0}
                    onClick={() => void handleCopyForAi(true)}
                  >
                    <Paperclip className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>
                      {dir === 'rtl'
                        ? `نسخ مع روابط المرفقات (${attachments.length})`
                        : `Copy with attachment links (${attachments.length})`}
                    </span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            {onOpenShare && (
              <button
                type="button"
                onClick={onOpenShare}
                className="h-7 px-2 rounded-md border border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                title={isRtl ? 'مشاركة' : 'Share'}
              >
                <Users className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span className="hidden sm:inline">{isRtl ? 'مشاركة' : 'Share'}</span>
              </button>
            )}

            {!standalone && (
            <Popover open={layoutPopoverOpen} onOpenChange={setLayoutPopoverOpen}>
              <PopoverTrigger asChild>
                <button
                  ref={layoutTriggerRef}
                  type="button"
                  onMouseEnter={openLayoutPopoverOnHover}
                  onMouseLeave={scheduleLayoutPopoverClose}
                  className="w-7 h-7 rounded-md border border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[var(--cu-text-secondary)] flex items-center justify-center cursor-pointer transition-colors"
                  title={isRtl ? 'تغيير طريقة العرض' : 'Switch layout'}
                >
                  {layout === 'modal' ? (
                    <Columns2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  ) : layout === 'fullscreen' ? (
                    <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  ) : (
                    <PanelRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent
                ref={layoutMenuRef}
                data-work-popover="true"
                dir={dir}
                align="end"
                onMouseEnter={openLayoutPopoverOnHover}
                onMouseLeave={scheduleLayoutPopoverClose}
                className="w-64 p-2 rounded-lg shadow-lg space-y-2.5"
              >
                {floatingWindow ? (
                  <>
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-semibold text-[var(--cu-text-muted)]">
                        {isRtl ? 'تثبيت وتقسيم النافذة' : 'Snap & resize window'}
                      </span>
                      {floatingWindow.isModified && (
                        <button
                          type="button"
                          onClick={() => {
                            floatingWindow.onReset();
                            setLayoutPopoverOpen(false);
                          }}
                          className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--cu-accent)] hover:underline cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{isRtl ? 'استعادة' : 'Reset'}</span>
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1" dir="ltr">
                      {(
                        [
                          { mode: 'left' as WorkSnapMode, label: isRtl ? 'يسار ½' : 'Left ½', box: 'inset-y-0 left-0 w-1/2' },
                          { mode: 'maximized' as WorkSnapMode, label: isRtl ? 'ملء الشاشة' : 'Full', box: 'inset-0' },
                          { mode: 'right' as WorkSnapMode, label: isRtl ? 'يمين ½' : 'Right ½', box: 'inset-y-0 right-0 w-1/2' },
                          { mode: 'top-left' as WorkSnapMode, label: isRtl ? 'أعلى يسار' : 'Top L', box: 'top-0 left-0 w-1/2 h-1/2' },
                          { mode: 'top-right' as WorkSnapMode, label: isRtl ? 'أعلى يمين' : 'Top R', box: 'top-0 right-0 w-1/2 h-1/2' },
                          { mode: 'bottom-left' as WorkSnapMode, label: isRtl ? 'أسفل يسار' : 'Bot L', box: 'bottom-0 left-0 w-1/2 h-1/2' },
                        ]
                      ).map((opt) => (
                        <button
                          key={opt.mode}
                          type="button"
                          onClick={() => {
                            floatingWindow.onSnap(opt.mode);
                            setLayoutPopoverOpen(false);
                          }}
                          className={`p-1.5 rounded-md border flex flex-col items-center gap-1 text-[10px] font-semibold cursor-pointer transition-colors ${
                            floatingWindow.snapMode === opt.mode
                              ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                              : 'border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[var(--cu-text-secondary)]'
                          }`}
                        >
                          <span className="relative w-7 h-4 rounded-[3px] border border-current/40 overflow-hidden block">
                            <span className={`absolute bg-current/70 ${opt.box}`} />
                          </span>
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-1" dir="ltr">
                      <button
                        type="button"
                        onClick={() => {
                          floatingWindow.onSnap('bottom-right');
                          setLayoutPopoverOpen(false);
                        }}
                        className={`py-1 px-2 rounded-md border flex items-center justify-center gap-1.5 text-[10px] font-semibold cursor-pointer transition-colors ${
                          floatingWindow.snapMode === 'bottom-right'
                            ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                            : 'border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[var(--cu-text-secondary)]'
                        }`}
                      >
                        <span className="relative w-5 h-3.5 rounded-[2px] border border-current/40 overflow-hidden block shrink-0">
                          <span className="absolute bg-current/70 bottom-0 right-0 w-1/2 h-1/2" />
                        </span>
                        <span>{isRtl ? 'أسفل يمين' : 'Bottom R'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          floatingWindow.onReset();
                          setLayoutPopoverOpen(false);
                        }}
                        className="py-1 px-2 rounded-md border border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[var(--cu-text-secondary)] flex items-center justify-center gap-1 text-[10px] font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{isRtl ? 'عائمة وسط' : 'Center'}</span>
                      </button>
                    </div>
                    <div className="text-[10px] text-[var(--cu-text-muted)] text-center pt-1 border-t border-[var(--cu-border)]">
                      {isRtl ? 'اختصار: Alt + الأسهم' : 'Shortcut: Alt + Arrow keys'}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-[11px] font-semibold text-[var(--cu-text-muted)] px-1">
                      {isRtl ? 'تغيير طريقة العرض' : 'Switch layout'}
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { key: 'modal', label: isRtl ? 'نافذة' : 'Modal', icon: <Columns2 className="w-4 h-4" strokeWidth={1.75} /> },
                          { key: 'fullscreen', label: isRtl ? 'كامل' : 'Full', icon: <Maximize2 className="w-4 h-4" strokeWidth={1.75} /> },
                          { key: 'sidebar', label: isRtl ? 'جانبي' : 'Sidebar', icon: <PanelRight className="w-4 h-4" strokeWidth={1.75} /> },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => handleChangeLayout(opt.key)}
                          className={`p-2 rounded-md border flex flex-col items-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                            layout === opt.key
                              ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                              : 'border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[var(--cu-text-secondary)]'
                          }`}
                        >
                          {opt.icon}
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </PopoverContent>
            </Popover>
            )}

            {!readOnly && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(isRtl ? `حذف المهمة "${task.title}"؟` : `Delete task "${task.title}"?`)) {
                    void onDeleteTask(task.id).then(() => onClose());
                  }
                }}
                className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer transition-colors"
                title={isRtl ? 'حذف المهمة' : 'Delete task'}
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            )}

            {floatingWindow && (
              <button
                type="button"
                onClick={floatingWindow.onMinimize}
                className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer transition-colors"
                title={isRtl ? 'تصغير للشريط السفلي' : 'Minimize to dock'}
                aria-label={isRtl ? 'تصغير النافذة' : 'Minimize window'}
              >
                <Minus className="w-3.5 h-3.5" strokeWidth={2} />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer transition-colors"
              title={isRtl ? 'إغلاق' : 'Close'}
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Body Split */}
        <div
          ref={bodySplitScrollRef}
          className={`flex-1 min-h-0 flex ${
            isSideLayout ? 'flex-col overflow-y-auto' : 'flex-col md:flex-row overflow-hidden'
          }`}
        >
          {/* Main Content Column */}
          <div
            ref={mainContentScrollRef}
            className={`${
              isSideLayout ? 'p-4' : 'flex-1 min-w-0 overflow-y-auto px-6 py-5 sm:px-8 sm:py-6'
            } space-y-5`}
          >
            {/* Meta row + Borderless Title */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--cu-text-muted)] flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 h-6 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] font-medium text-[var(--cu-text-secondary)]">
                    <WorkStatusIcon
                      category={activeCustomStatus?.category ?? inferStatusCategory(status)}
                      color={activeStatusColor}
                      size="xs"
                    />
                    <span>{isRtl ? 'مهمة' : 'Task'}</span>
                  </span>
                  {subStats.total > 0 && (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <ListTree className="w-3.5 h-3.5" strokeWidth={1.75} />
                      {subStats.completed}/{subStats.total}
                    </span>
                  )}
                  {clStats.total > 0 && (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <CheckSquare className="w-3.5 h-3.5" strokeWidth={1.75} />
                      {clStats.completed}/{clStats.total}
                    </span>
                  )}
                  {attachments.length > 0 && (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Paperclip className="w-3.5 h-3.5" strokeWidth={1.75} />
                      {attachments.length}
                    </span>
                  )}
                </div>

                {/* Customize Visible Fields Popover */}
                <Popover open={fieldsPopoverOpen} onOpenChange={setFieldsPopoverOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="min-h-11 md:min-h-6 px-2.5 md:px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:border-[var(--cu-accent)] hover:text-[var(--cu-accent)] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <SlidersHorizontal className="w-3 h-3" strokeWidth={1.75} />
                      <span>{isRtl ? 'الحقول' : 'Fields'}</span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    data-work-popover="true"
                    dir={dir}
                    align="end"
                    className="w-52 p-1.5 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg z-[var(--z-popover)]"
                  >
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--cu-text-muted)]">
                      {isRtl ? 'إظهار / إخفاء الحقول' : 'Show / hide fields'}
                    </div>
                    <div className="space-y-0.5">
                      {TASK_DETAIL_FIELD_CATALOG.map((f) => {
                        const checked = visibleFields.includes(f.id);
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => toggleDetailField(f.id)}
                            className="w-full min-h-11 md:min-h-7 px-2 rounded-md flex items-center justify-between gap-2 text-xs hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer text-start"
                          >
                            <span className={checked ? 'font-semibold text-[var(--cu-text-primary)]' : 'text-[var(--cu-text-secondary)]'}>
                              {isRtl ? f.labelAr : f.labelEn}
                            </span>
                            {checked && <Check className="w-3.5 h-3.5 text-[var(--cu-accent)] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              <input
                type="text"
                dir={titleDraft ? 'auto' : dir}
                readOnly={readOnly}
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={handleSaveTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur();
                }}
                className={`w-full px-1.5 py-1 -mx-1.5 rounded-md border border-transparent hover:bg-black/[0.03] dark:hover:bg-white/[0.04] focus:border-[var(--cu-border-strong)] focus:bg-[var(--cu-bg-input)] focus:outline-none bg-transparent text-[21px] font-bold tracking-tight text-[var(--cu-text-primary)] transition-colors ${
                  isDone ? 'line-through opacity-60' : ''
                }`}
              />
            </div>

            {/* Borderless Property Grid */}
            <div
              className={`grid gap-x-8 gap-y-1 text-[13px] ${
                isSideLayout ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'
              }`}
            >
              {/* Status */}
              <div className="flex items-center gap-2 min-h-[32px]">
                <span className="w-[96px] text-[12px] text-[var(--cu-text-muted)] font-medium shrink-0 flex items-center gap-1.5">
                  <WorkStatusIcon
                    category={activeCustomStatus?.category ?? inferStatusCategory(status)}
                    color={activeStatusColor}
                    size="xs"
                  />
                  <span>{isRtl ? 'الحالة' : 'Status'}</span>
                </span>
                <div className="flex items-center gap-1">
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => handleStepStatus(-1)}
                      className="w-6 h-[26px] rounded-md border border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center justify-center cursor-pointer"
                      title={dir === 'rtl' ? 'الحالة السابقة' : 'Previous status'}
                      aria-label={dir === 'rtl' ? 'الحالة السابقة' : 'Previous status'}
                    >
                      {dir === 'rtl' ? (
                        <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                      ) : (
                        <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
                      )}
                    </button>
                  )}
                  <div className="relative">
                    <button
                      ref={statusTriggerRef}
                      type="button"
                      disabled={readOnly}
                      onClick={() => setStatusMenuOpen((prev) => !prev)}
                      className={`h-[26px] px-2.5 rounded-md text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-default ${getContrastInkClass(activeStatusColor)}`}
                      style={{ backgroundColor: activeStatusColor }}
                    >
                      <WorkStatusIcon
                        category={activeCustomStatus?.category ?? inferStatusCategory(status)}
                        onSolid
                        size="xs"
                      />
                      <span>{activeStatusLabel}</span>
                    </button>
                    {statusMenuOpen && !readOnly && (
                      <div
                        ref={statusMenuRef}
                        data-work-popover="true"
                        className="absolute top-8 start-0 z-30 w-44 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg p-1 space-y-0.5"
                      >
                        {statusList && statusList.length > 0
                          ? statusList.map((s) => {
                              const selected = activeCustomStatus?.id === s.id;
                              return (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => void handleSetStatus(s.coreStatus, s)}
                                  className={`w-full h-8 px-2 rounded-md text-[12.5px] font-medium flex items-center justify-between gap-2 cursor-pointer ${
                                    selected
                                      ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-semibold'
                                      : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <WorkStatusIcon category={s.category} color={s.color} size="sm" />
                                    <span dir="auto" className="truncate">{s.label}</span>
                                  </span>
                                  {selected && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />}
                                </button>
                              );
                            })
                          : CLICKUP_STATUSES.map((s) => (
                              <button
                                key={s.key}
                                type="button"
                                onClick={() => void handleSetStatus(s.key)}
                                className={`w-full h-8 px-2 rounded-md text-[12.5px] font-medium flex items-center justify-between gap-2 cursor-pointer ${
                                  status === s.key
                                    ? 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] font-semibold'
                                    : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                                }`}
                              >
                                <span className="flex items-center gap-2">
                                  <WorkStatusIcon category={inferStatusCategory(s.key)} color={s.color} size="sm" />
                                  <span>{s.labelAr}</span>
                                </span>
                                {status === s.key && <Check className="w-3.5 h-3.5" strokeWidth={2} />}
                              </button>
                            ))}
                      </div>
                    )}
                  </div>
                  {!readOnly && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleStepStatus(1)}
                        className="w-6 h-[26px] rounded-md border border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center justify-center cursor-pointer"
                        title={dir === 'rtl' ? 'الحالة التالية' : 'Next status'}
                        aria-label={dir === 'rtl' ? 'الحالة التالية' : 'Next status'}
                      >
                        {dir === 'rtl' ? (
                          <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSetStatus(isDone ? 'TODO' : 'DONE')}
                        className={`w-6 h-[26px] rounded-md border flex items-center justify-center cursor-pointer transition-colors ${
                          isDone
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-[var(--cu-border)] hover:border-emerald-500 hover:text-emerald-500'
                        }`}
                        title={isDone ? (isRtl ? 'إعادة فتح' : 'Reopen') : (isRtl ? 'تحديد كمكتمل' : 'Mark complete')}
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Assignee (multi-select + external name-only + avatars) */}
              {(visibleFields.includes('assignee') || (task.assignees?.length ?? 0) > 0 || Boolean(task.assignedUserId)) && (
                <div className="flex items-center gap-2 min-h-[32px]">
                  <span className="w-[96px] text-[12px] text-[var(--cu-text-muted)] font-medium shrink-0 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{isRtl ? 'المسؤولون' : 'Assignees'}</span>
                  </span>
                  <div className="flex-1 min-w-0">
                    {(() => {
                      const lookup = new Map(assigneeOptions.map((o) => [o.id, o]));
                      const resolved = resolveTaskAssignees(task, lookup);
                      return (
                        <WorkAssigneePopover
                          dir={dir}
                          mode="multi"
                          triggerVariant="avatars"
                          disabled={readOnly}
                          selectedIds={resolved.map((a) => a.id)}
                          options={assigneeOptions}
                          onCreateExternal={onCreateExternalAssignee}
                          onRemoveExternal={onRemoveExternalAssignee}
                          onChangeIds={(nextIds) => {
                            const nextPeople = nextIds
                              .map((id) => {
                                const opt = lookup.get(id);
                                if (opt) {
                                  return {
                                    id: opt.id,
                                    name: opt.label,
                                    avatarUrl: opt.avatarUrl,
                                    isExternal: opt.isExternal,
                                  };
                                }
                                return resolved.find((r) => r.id === id) ?? null;
                              })
                              .filter((x): x is NonNullable<typeof x> => Boolean(x));
                            void patchAndLog(
                              buildTaskAssigneePatch(nextPeople),
                              nextPeople.length > 0
                                ? `Assigned to ${nextPeople.map((p) => p.name).join(', ')}`
                                : 'Cleared assignees'
                            );
                          }}
                        />
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* Priority */}
              {(visibleFields.includes('priority') || Boolean(task.priority)) && (
              <div className="flex items-center gap-2 min-h-[32px]">
                <span className="w-[96px] text-[12px] text-[var(--cu-text-muted)] font-medium shrink-0 flex items-center gap-1.5">
                  <Flag className="w-3.5 h-3.5" style={{ color: currentPriorityMeta.color }} strokeWidth={1.75} />
                  <span>{isRtl ? 'الأولوية' : 'Priority'}</span>
                </span>
                <div className="inline-flex min-w-0">
                  <WorkCompactSelect
                    dir={dir}
                    value={task.priority || 'medium'}
                    onChange={(val) =>
                      void patchAndLog(
                        { priority: val as TaskPriority },
                        `Changed priority to ${val}`
                      )
                    }
                    options={priorityOptions}
                    searchable={false}
                    menuWidth={168}
                    disabled={readOnly}
                    className="w-fit min-w-[96px] gap-2"
                    ariaLabel={isRtl ? 'الأولوية' : 'Priority'}
                  />
                </div>
              </div>
              )}

              {/* Dates */}
              {(visibleFields.includes('dates') || Boolean(task.startDate || task.dueDate)) && (
              <div className="flex items-center gap-2 min-h-[32px]">
                <span className="w-[96px] text-[12px] text-[var(--cu-text-muted)] font-medium shrink-0 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{isRtl ? 'التواريخ' : 'Dates'}</span>
                </span>
                <div className="flex-1 min-w-0">
                  <ClickUpDateRangePicker
                    dir={dir}
                    startDate={task.startDate}
                    dueDate={task.dueDate}
                    disabled={readOnly}
                    placeholder={isRtl ? 'فارغ' : 'Empty'}
                    onChange={({ startDate, dueDate }) => {
                      const msg =
                        startDate || dueDate
                          ? `Updated dates (${startDate || '—'} → ${dueDate || '—'})`
                          : 'Cleared dates';
                      void patchAndLog({ startDate, dueDate }, msg);
                    }}
                  />
                </div>
              </div>
              )}

              {/* Deadline */}
              {(visibleFields.includes('deadline') || Boolean(task.deadlineAt)) && (
                <div className="flex items-center gap-2 min-h-[32px]">
                  <span className="w-[96px] text-[12px] text-[var(--cu-text-muted)] font-medium shrink-0 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{isRtl ? 'الموعد النهائي' : 'Deadline'}</span>
                  </span>
                  <div className="flex-1 min-w-0">
                    <ClickUpDateRangePicker
                      singleDate
                      dir={dir}
                      dueDate={task.deadlineAt ? task.deadlineAt.slice(0, 10) : undefined}
                      disabled={readOnly}
                      placeholder={isRtl ? 'فارغ' : 'Empty'}
                      ariaLabel={isRtl ? 'الموعد النهائي' : 'Deadline'}
                      onChange={({ dueDate }) =>
                        void patchAndLog(
                          { deadlineAt: dueDate },
                          dueDate ? `Set deadline to ${dueDate}` : 'Cleared deadline'
                        )
                      }
                    />
                  </div>
                </div>
              )}

              {/* Recurring */}
              {(visibleFields.includes('recurring') || Boolean(task.isRecurring)) && (
                <div className="flex items-center gap-2 min-h-[32px]">
                  <span className="w-[96px] text-[12px] text-[var(--cu-text-muted)] font-medium shrink-0 flex items-center gap-1.5">
                    <Repeat2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{isRtl ? 'التكرار' : 'Recurring'}</span>
                  </span>
                  <div className="inline-flex min-w-0">
                    <WorkCompactSelect
                      dir={dir}
                      value={task.isRecurring ? task.recurrenceRule || 'daily' : 'none'}
                      disabled={readOnly}
                      searchable={false}
                      menuWidth={160}
                      options={[
                        { value: 'none', label: isRtl ? 'لا يتكرر' : 'None' },
                        { value: 'daily', label: isRtl ? 'يومياً' : 'Daily' },
                        { value: 'weekdays', label: isRtl ? 'أيام العمل' : 'Weekdays' },
                        { value: 'weekly', label: isRtl ? 'أسبوعياً' : 'Weekly' },
                      ]}
                      onChange={(val) => {
                        if (val === 'none') {
                          void patchAndLog({ isRecurring: false, recurrenceRule: undefined }, 'Cleared recurrence');
                        } else {
                          void patchAndLog(
                            { isRecurring: true, recurrenceRule: val as 'daily' | 'weekdays' | 'weekly' },
                            `Set recurrence to ${val}`
                          );
                        }
                      }}
                      ariaLabel={isRtl ? 'التكرار' : 'Recurring'}
                    />
                  </div>
                </div>
              )}

              {/* Tags */}
              {(visibleFields.includes('tags') || currentTags.length > 0) && (
              <div className="flex items-center gap-2 min-h-[32px]">
                <span className="w-[96px] text-[12px] text-[var(--cu-text-muted)] font-medium shrink-0 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{isRtl ? 'الوسوم' : 'Tags'}</span>
                </span>
                <div className="flex-1 min-w-0 flex items-center gap-1 flex-wrap">
                  {currentTags.map((t) => (
                    <span
                      key={t}
                      className="h-[22px] px-1.5 rounded-md bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <span dir="auto">#{t}</span>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(t)}
                          className="opacity-70 hover:opacity-100 cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" strokeWidth={2} />
                        </button>
                      )}
                    </span>
                  ))}
                  {!readOnly && (
                    <input
                      type="text"
                      dir={tagDraft ? 'auto' : dir}
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          handleAddTag();
                        }
                      }}
                      placeholder={isRtl ? 'إضافة وسم...' : 'Empty'}
                      className="h-[26px] w-20 px-1.5 rounded-md bg-transparent text-[12.5px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] border border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06] focus:border-[var(--cu-border-strong)] focus:bg-[var(--cu-bg-input)] focus:outline-none transition-colors"
                    />
                  )}
                </div>
              </div>
              )}

              {/* ClickUp-Style Track Time Row */}
              {(visibleFields.includes('trackTime') || Boolean(task.estimatedMinutes) || trackedMins > 0) && (
              <div className="flex items-center gap-2 min-h-[32px]">
                <span className="w-[96px] text-[12px] text-[var(--cu-text-muted)] font-medium shrink-0 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{isRtl ? 'تتبع الوقت' : 'Track time'}</span>
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <ClickUpTrackTimePopover
                    task={task}
                    dir={dir}
                    isFocused={isFocused}
                    elapsedSeconds={effectiveElapsedSeconds}
                    readOnly={readOnly}
                    availableTags={Array.from(
                      new Set(allTasks.flatMap((t) => t.tags ?? []).filter(Boolean))
                    )}
                    onToggleFocus={onToggleFocus}
                    onLogManualSession={handleLogManualSession}
                    onDeleteSession={handleDeleteSession}
                  />
                  <WorkDurationPicker
                    dir={dir}
                    variant="bordered"
                    value={task.estimatedMinutes}
                    disabled={readOnly}
                    onChange={(mins) =>
                      void patchAndLog(
                        { estimatedMinutes: mins },
                        mins
                          ? `Set estimate to ${formatDurationLabel(mins)}`
                          : 'Cleared time estimate'
                      )
                    }
                    placeholder={isRtl ? 'الوقت المتوقع' : 'Estimate'}
                    ariaLabel={isRtl ? 'الوقت المتوقع' : 'Estimated duration'}
                  />
                </div>
              </div>
              )}

              {/* Location */}
              {visibleFields.includes('location') && (
              <div className={`flex items-center gap-2 min-h-[32px] ${!isSideLayout ? 'lg:col-span-2' : ''}`}>
                <span className="w-[96px] text-[12px] text-[var(--cu-text-muted)] font-medium shrink-0 flex items-center gap-1.5">
                  <List className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{isRtl ? 'الموقع' : 'Location'}</span>
                </span>
                <div className="flex-1 min-w-0 flex flex-wrap items-center gap-1.5">
                  <WorkCompactSelect
                    dir={dir}
                    fitContent
                    allowClear
                    className="max-w-[210px]"
                    value={task.workstreamId || ''}
                    onChange={(val) => {
                      const nextWs = val || undefined;
                      const currProj = task.projectId ? projectMap.get(task.projectId) : undefined;
                      const currProjWs =
                        currProj?.workstreamId ||
                        (currProj?.folderId ? folderMap.get(currProj.folderId)?.workstreamId : undefined);
                      const shouldClearProject = Boolean(task.projectId && nextWs !== currProjWs);
                      void patchAndLog(
                        {
                          workstreamId: nextWs,
                          ...(shouldClearProject ? { projectId: undefined, sourceType: 'manual' } : {}),
                        },
                        val ? 'Moved to Space' : 'Cleared Space'
                      );
                    }}
                    options={workstreamOptions}
                    placeholder={isRtl ? 'بدون مساحة' : 'No Space'}
                    emptyLabel={isRtl ? 'بدون مساحة' : 'No Space'}
                    menuWidth={260}
                    disabled={readOnly}
                    ariaLabel={isRtl ? 'المساحة' : 'Space'}
                  />
                  <WorkCompactSelect
                    dir={dir}
                    fitContent
                    allowClear
                    className="max-w-[230px]"
                    value={task.projectId || ''}
                    onChange={(val) => {
                      const targetProj = val ? projectMap.get(val) : undefined;
                      const targetWs =
                        targetProj?.workstreamId ||
                        (targetProj?.folderId ? folderMap.get(targetProj.folderId)?.workstreamId : undefined);
                      void patchAndLog(
                        {
                          projectId: val || undefined,
                          ...(val && targetWs ? { workstreamId: targetWs } : {}),
                          sourceType: val ? 'project' : 'manual',
                        },
                        val ? 'Moved to List' : 'Cleared List'
                      );
                    }}
                    options={projectOptions}
                    placeholder={isRtl ? 'بدون قائمة' : 'No List'}
                    emptyLabel={isRtl ? 'بدون قائمة' : 'No List'}
                    menuWidth={280}
                    disabled={readOnly}
                    ariaLabel={isRtl ? 'القائمة' : 'List'}
                  />
                </div>
              </div>
              )}
            </div>

            {/* Project Custom Fields Section */}
            {project?.customFields && project.customFields.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-[var(--cu-border)]">
                <div className="text-[11px] font-bold text-[var(--cu-text-muted)] uppercase tracking-wider">
                  {isRtl ? 'الحقول المخصصة' : 'Custom Fields'}
                </div>
                <div
                  className={`grid gap-x-6 gap-y-1 text-[12.5px] ${
                    isSideLayout ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'
                  }`}
                >
                  {project.customFields.map((cf) => (
                    <div
                      key={cf.id}
                      className="flex items-center gap-2 min-h-[32px] border-b border-[var(--cu-border)]/50"
                    >
                      <span
                        dir="auto"
                        className="w-[104px] text-[12px] text-[var(--cu-text-muted)] font-medium shrink-0 truncate"
                        title={cf.name}
                      >
                        {cf.name}
                      </span>
                      <div className="flex-1 min-w-0">
                        <WorkCustomFieldCell
                          field={cf}
                          value={task.customFieldValues?.[cf.id]}
                          allFields={project.customFields}
                          task={task}
                          dir={dir}
                          readOnly={readOnly}
                          onChange={(nextVal: WorkCustomFieldValue) => {
                            const prev = task.customFieldValues ?? {};
                            const next: Record<string, WorkCustomFieldValue> = { ...prev };
                            if (nextVal === null || nextVal === '') delete next[cf.id];
                            else next[cf.id] = nextVal;
                            void patchAndLog(
                              { customFieldValues: Object.keys(next).length > 0 ? next : undefined },
                              `Updated ${cf.name}`
                            );
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Blocking / Waiting-on Strip */}
            {(blockingTasks.length > 0 || blockedByTasks.length > 0) && (
              <div className="py-2 border-y border-[var(--cu-border)] space-y-1.5">
                {blockingTasks.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap text-[12px]">
                    <span className="w-[88px] text-red-500 font-semibold flex items-center gap-1 shrink-0">
                      <Ban className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Blocking</span>
                    </span>
                    {blockingTasks.map((bt) => (
                      <button
                        key={bt.id}
                        type="button"
                        onClick={() => onSelectTask?.(bt.id)}
                        className="h-6 px-2 rounded-md border border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: CLICKUP_STATUS_MAP[normalizeTaskStatus(bt)].color }}
                        />
                        <span dir="auto" className="truncate max-w-[180px]">
                          {bt.title}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {blockedByTasks.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap text-[12px]">
                    <span className="w-[88px] text-amber-500 font-semibold flex items-center gap-1 shrink-0">
                      <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Waiting on</span>
                    </span>
                    {blockedByTasks.map((bt) => (
                      <button
                        key={bt.id}
                        type="button"
                        onClick={() => onSelectTask?.(bt.id)}
                        className="h-6 px-2 rounded-md border border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: CLICKUP_STATUS_MAP[normalizeTaskStatus(bt)].color }}
                        />
                        <span dir="auto" className="truncate max-w-[180px]">
                          {bt.title}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ClickUp-style Rich Description */}
            {!readOnly && isEditingDesc ? (
              <WorkSmartTextarea
                variant="borderless"
                dir={dir}
                autoFocus
                imageMentions={imageMentionOptions}
                textareaRef={descTextareaRef}
                className="-mx-2"
                value={descDraft}
                onChange={setDescDraft}
                onBlur={() => {
                  clearDescAutosaveTimer();
                  if (!document.hasFocus() || document.hidden) {
                    persistDescDraft(task.id, descDraftRef.current, { logActivity: false });
                    return;
                  }
                  exitDescEditMode();
                }}
                showToolbar
                stickyToolbar
                enableSlashMenu
                minRows={3}
                placeholder={
                  dir === 'rtl'
                    ? 'أضف وصفاً... اكتب - ثم مسافة لقائمة نقطية أو / للأوامر'
                    : "Add description... Type '- ' for bullets or '/' for commands"
                }
              />
            ) : descDraft.trim() ? (
              <div className="space-y-1">
                <div
                  role={readOnly ? undefined : 'button'}
                  tabIndex={readOnly ? undefined : 0}
                  onClick={() => {
                    enterDescEditMode();
                  }}
                  onKeyDown={(e) => {
                    if (!readOnly && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      enterDescEditMode();
                    }
                  }}
                  className={`relative px-2 py-1.5 -mx-2 rounded-md border border-transparent transition-colors min-h-[60px] ${
                    !descExpanded && descOverflowing ? 'max-h-[220px] overflow-hidden' : ''
                  } ${
                    readOnly
                      ? ''
                      : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-text focus:outline-none focus:ring-1 focus:ring-[var(--cu-accent)]/40'
                  }`}
                >
                  <div ref={descReadRef}>
                    <WorkRichTextView
                      text={descDraft}
                      dir={dir}
                      readOnly={readOnly}
                      onToggleChecklistLine={handleToggleDescriptionChecklist}
                      onSelectTask={onSelectTask}
                      onOpenImageByName={handleOpenImageByName}
                    />
                  </div>
                  {!descExpanded && descOverflowing && (
                    <div
                      className="absolute inset-x-0 bottom-0 h-20 flex items-end justify-center pb-1.5 pointer-events-none backdrop-blur-[1px]"
                      style={{
                        background:
                          'linear-gradient(to top, var(--cu-bg-elevated) 28%, color-mix(in srgb, var(--cu-bg-elevated) 80%, transparent) 65%, transparent)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDescExpanded(true);
                        }}
                        className="pointer-events-auto min-h-11 md:min-h-7 px-3.5 md:px-3 rounded-full border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)]/95 backdrop-blur-sm shadow-sm text-[11.5px] font-semibold text-[var(--cu-text-primary)] hover:border-[var(--cu-accent)] hover:text-[var(--cu-accent)] cursor-pointer transition-colors"
                      >
                        {isRtl ? 'عرض الكل' : 'Show all'}
                      </button>
                    </div>
                  )}
                </div>
                {descExpanded && descOverflowing && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDescExpanded(false);
                    }}
                    className="min-h-11 md:min-h-6 px-2.5 md:px-2 -mx-2 rounded-md text-[11.5px] font-semibold text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer transition-colors"
                  >
                    {dir === 'rtl' ? 'عرض أقل' : 'Show less'}
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                disabled={readOnly}
                onClick={() => {
                  enterDescEditMode();
                }}
                className={`w-full px-2 py-2 -mx-2 rounded-md border border-transparent text-start text-[13px] text-[var(--cu-text-muted)] transition-colors flex flex-wrap items-center justify-between gap-2 ${
                  readOnly
                    ? 'cursor-default'
                    : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-text'
                }`}
              >
                <span>{dir === 'rtl' ? 'أضف وصفاً...' : 'Add description...'}</span>
                {!readOnly && (
                  <span className="text-[11px] opacity-70">
                    {dir === 'rtl' ? "اكتب '-' لقائمة نقطية أو '/' للأوامر" : "Type '-' for bullets or '/' for commands"}
                  </span>
                )}
              </button>
            )}

            {/* Subtasks Compact Table */}
            <div className="space-y-2 pt-3 border-t border-[var(--cu-border)]">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-bold flex items-center gap-1.5">
                  <ListTree className="w-3.5 h-3.5 text-[var(--cu-accent)]" strokeWidth={1.75} />
                  <span>{isRtl ? 'المهام الفرعية' : 'Subtasks'}</span>
                </span>
                {subStats.total > 0 && (
                  <>
                    <span className="text-[11px] font-medium text-[var(--cu-text-muted)] tabular-nums">
                      {isRtl ? `${subStats.total - subStats.completed} مفتوحة` : `${subStats.total - subStats.completed} open`}
                    </span>
                    <div className="w-20 h-1 rounded-full bg-[var(--cu-border)] overflow-hidden">
                      <div className="h-full bg-emerald-500 transition-all" style={{ width: `${subStats.percent}%` }} />
                    </div>
                  </>
                )}
              </div>

              {(subStats.total > 0 || addingSubtask) && (
                <div className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden">
                  <div className="h-7 px-2.5 grid grid-cols-[1fr_76px_96px_28px] gap-2 items-center border-b border-[var(--cu-border)] text-[11px] font-semibold text-[var(--cu-text-muted)] bg-[var(--cu-bg-app)]/60">
                    <span>{isRtl ? 'الاسم' : 'Name'}</span>
                    <span className="text-center">{isRtl ? 'الأولوية' : 'Priority'}</span>
                    <span className="text-center">{isRtl ? 'الاستحقاق' : 'Due'}</span>
                    <span />
                  </div>

                  {(task.subtasks ?? []).map((st) => {
                    const stPriority = st.priority || 'medium';
                    const stPMeta =
                      CLICKUP_PRIORITIES.find((p) => p.key === stPriority) || CLICKUP_PRIORITIES[1];
                    return (
                      <div
                        key={st.id}
                        className="group h-[34px] px-2.5 grid grid-cols-[1fr_76px_96px_28px] gap-2 items-center border-b last:border-b-0 border-[var(--cu-border)] hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            disabled={readOnly}
                            onClick={() => void onToggleSubtask(task.id, st.id)}
                            className={`w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 cursor-pointer disabled:cursor-default transition-colors ${
                              st.isCompleted
                                ? 'bg-emerald-500 border-emerald-500 text-white'
                                : 'border-[var(--cu-border-strong)] hover:border-emerald-500'
                            }`}
                          >
                            {st.isCompleted && <Check className="w-3 h-3" strokeWidth={2.5} />}
                          </button>
                          <span
                            dir="auto"
                            className={`text-[13px] truncate ${
                              st.isCompleted ? 'line-through text-[var(--cu-text-muted)]' : ''
                            }`}
                          >
                            {st.title}
                          </span>
                        </div>

                        <div className="flex justify-center">
                          <WorkCompactSelect
                            dir={dir}
                            value={stPriority}
                            onChange={(val) =>
                              void onUpdateSubtask?.(task.id, st.id, {
                                priority: val as TaskPriority,
                              })
                            }
                            options={priorityOptions}
                            searchable={false}
                            menuWidth={150}
                            align="center"
                            disabled={readOnly || !onUpdateSubtask}
                            className="h-6 px-1 justify-center"
                            ariaLabel="Subtask priority"
                          />
                        </div>

                        <div className="flex justify-center">
                          <ClickUpDateRangePicker
                            dir={dir}
                            compact
                            dueDate={st.dueDate}
                            disabled={readOnly || !onUpdateSubtask}
                            onChange={({ dueDate }) =>
                              void onUpdateSubtask?.(task.id, st.id, { dueDate })
                            }
                            align="end"
                          />
                        </div>

                        <div className="flex justify-center">
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => void onDeleteSubtask(task.id, st.id)}
                              className="opacity-0 group-hover:opacity-100 w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-red-500 cursor-pointer"
                              aria-label="Delete subtask"
                              title={stPMeta.labelAr}
                            >
                              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {addingSubtask && !readOnly && (
                    <div className="h-[36px] px-2.5 flex items-center gap-2 bg-[#7b68ee]/[0.04]">
                      <input
                        type="text"
                        autoFocus
                        dir={subtaskDraft ? 'auto' : dir}
                        value={subtaskDraft}
                        onChange={(e) => setSubtaskDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            void handleCommitNewSubtask();
                          } else if (e.key === 'Escape') {
                            setAddingSubtask(false);
                          }
                        }}
                        placeholder={dir === 'rtl' ? 'اسم المهمة الفرعية...' : 'Subtask name...'}
                        className="flex-1 min-w-0 bg-transparent text-[13px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const order: TaskPriority[] = ['low', 'medium', 'high'];
                          setSubtaskPriority(order[(order.indexOf(subtaskPriority) + 1) % order.length]);
                        }}
                        className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/[0.06] cursor-pointer"
                        title="Toggle priority"
                      >
                        <Flag
                          className="w-3.5 h-3.5"
                          style={{
                            color: CLICKUP_PRIORITIES.find((p) => p.key === subtaskPriority)?.color || '#f59e0b',
                          }}
                          strokeWidth={1.75}
                        />
                      </button>
                      <ClickUpDateRangePicker
                        dir={dir}
                        compact
                        dueDate={subtaskDue}
                        onChange={({ dueDate }) => setSubtaskDue(dueDate)}
                        align="end"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setAddingSubtask(false);
                          setSubtaskDraft('');
                        }}
                        className="h-6 px-2 rounded-md border border-[var(--cu-border)] text-[11px] font-medium hover:bg-black/[0.04] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!subtaskDraft.trim()}
                        onClick={() => void handleCommitNewSubtask()}
                        className="h-6 px-2.5 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-[11px] font-semibold disabled:opacity-45 cursor-pointer"
                      >
                        {isRtl ? 'حفظ' : 'Save'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {!readOnly && !addingSubtask && (
                <button
                  type="button"
                  onClick={() => setAddingSubtask(true)}
                  className="h-7 px-2 -mx-2 rounded-md text-[12px] font-medium text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{isRtl ? 'إضافة مهمة فرعية' : 'Add subtask'}</span>
                </button>
              )}
            </div>

            {/* Dependencies */}
            <div className="space-y-2 pt-3 border-t border-[var(--cu-border)]">
              <span className="text-[13px] font-bold flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" strokeWidth={1.75} />
                <span>{isRtl ? 'الاعتماديات' : 'Dependencies'}</span>
                {blockedByTasks.length > 0 && (
                  <span className="text-[11px] font-medium text-[var(--cu-text-muted)] tabular-nums">
                    {blockedByTasks.length}
                  </span>
                )}
              </span>

              {blockedByTasks.length > 0 && (
                <div className="space-y-1">
                  {blockedByTasks.map((bt) => (
                    <div
                      key={bt.id}
                      className="h-8 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] flex items-center justify-between gap-2 text-[12.5px]"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectTask?.(bt.id)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer hover:text-[#7b68ee]"
                      >
                        <span
                          className="w-2 h-2 rounded-[2px] shrink-0"
                          style={{ backgroundColor: CLICKUP_STATUS_MAP[normalizeTaskStatus(bt)].color }}
                        />
                        <span dir="auto" className="truncate">
                          {bt.title}
                        </span>
                      </button>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => toggleDependency(bt.id)}
                          className="w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-red-500 cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {!readOnly && depOptions.length > 0 && (
                <div className="max-w-[300px]">
                  <WorkCompactSelect
                    dir={dir}
                    value=""
                    onChange={(val) => {
                      if (val) toggleDependency(val);
                    }}
                    options={depOptions}
                    placeholder={isRtl ? '+ إضافة اعتمادية' : '+ Add dependency'}
                    searchable
                    menuWidth={310}
                    variant="bordered"
                    ariaLabel={isRtl ? 'إضافة اعتمادية' : 'Add dependency'}
                  />
                </div>
              )}
            </div>

            {/* Checklists */}
            <div className="space-y-2.5 pt-3 border-t border-[var(--cu-border)]">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-bold flex items-center gap-1.5">
                  <CheckSquare className="w-3.5 h-3.5 text-[var(--cu-accent)]" strokeWidth={1.75} />
                  <span>{isRtl ? 'قوائم التحقق' : 'Checklists'}</span>
                </span>
                {clStats.total > 0 && (
                  <>
                    <span className="text-[11px] font-medium text-[var(--cu-text-muted)] tabular-nums">
                      {isRtl ? `${clStats.open} مفتوحة` : `${clStats.open} open`}
                    </span>
                    <div className="w-20 h-1 rounded-full bg-[var(--cu-border)] overflow-hidden">
                      <div className="h-full bg-[#7b68ee] transition-all" style={{ width: `${clStats.percent}%` }} />
                    </div>
                  </>
                )}
              </div>

              {checklists.map((cl) => (
                <div
                  key={cl.id}
                  className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    {editingChecklistTitleId === cl.id && !readOnly ? (
                      <input
                        type="text"
                        autoFocus
                        dir={checklistTitleDraft ? 'auto' : dir}
                        value={checklistTitleDraft}
                        onChange={(e) => setChecklistTitleDraft(e.target.value)}
                        onBlur={() => {
                          const next = renameChecklist(task, cl.id, checklistTitleDraft);
                          void onPatchTask(task.id, { checklists: next.checklists });
                          setEditingChecklistTitleId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur();
                        }}
                        className="h-6 px-1.5 rounded-md border border-[#7b68ee] bg-[var(--cu-bg-input)] text-[12.5px] font-bold focus:outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        dir="auto"
                        disabled={readOnly}
                        onClick={() => {
                          setEditingChecklistTitleId(cl.id);
                          setChecklistTitleDraft(cl.title);
                        }}
                        className="text-[12.5px] font-bold text-[var(--cu-text-primary)] hover:text-[#7b68ee] cursor-pointer disabled:cursor-default truncate"
                      >
                        {cl.title}
                      </button>
                    )}

                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = deleteChecklist(task, cl.id);
                          void onPatchTask(task.id, { checklists: next.checklists });
                        }}
                        className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer shrink-0"
                        title="Delete checklist"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    )}
                  </div>

                  <div className="space-y-0.5">
                    {(cl.items ?? []).map((item) => (
                      <div
                        key={item.id}
                        className="group h-7 px-1 rounded-md flex items-center justify-between gap-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                      >
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={() => {
                            const next = toggleChecklistItem(task, cl.id, item.id);
                            void onPatchTask(task.id, { checklists: next.checklists });
                          }}
                          className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer disabled:cursor-default"
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                              item.isDone
                                ? 'bg-emerald-500 border-emerald-500 text-white'
                                : 'border-[var(--cu-border-strong)] hover:border-emerald-500'
                            }`}
                          >
                            {item.isDone && <Check className="w-2.5 h-2.5" strokeWidth={2.5} />}
                          </span>
                          <span
                            dir="auto"
                            className={`text-[12.5px] truncate ${
                              item.isDone ? 'line-through text-[var(--cu-text-muted)]' : ''
                            }`}
                          >
                            {item.title}
                          </span>
                        </button>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = deleteChecklistItem(task, cl.id, item.id);
                              void onPatchTask(task.id, { checklists: next.checklists });
                            }}
                            className="opacity-0 group-hover:opacity-100 w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-red-500 cursor-pointer shrink-0"
                          >
                            <X className="w-3 h-3" strokeWidth={1.75} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {!readOnly && (
                    <div className="flex items-center gap-1.5 pt-0.5 px-1">
                      <Plus className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
                      <input
                        type="text"
                        dir={(checklistItemDrafts[cl.id] ?? '') ? 'auto' : dir}
                        value={checklistItemDrafts[cl.id] ?? ''}
                        onChange={(e) =>
                          setChecklistItemDrafts((prev) => ({ ...prev, [cl.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            handleAddChecklistItem(cl.id);
                          }
                        }}
                        placeholder={dir === 'rtl' ? 'إضافة عنصر...' : 'Add item'}
                        className="flex-1 h-7 bg-transparent text-[12.5px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              ))}

              {!readOnly && (
                <button
                  type="button"
                  onClick={handleAddChecklist}
                  className="h-7 px-2 -mx-2 rounded-md text-[12px] font-medium text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{isRtl ? 'إضافة قائمة تحقق' : 'Add checklist'}</span>
                </button>
              )}
            </div>

            {/* Attachments Section (Drop files here or browse + List/Grid + Ctrl+V anywhere) */}
            <div className="space-y-2 pt-3 border-t border-[var(--cu-border)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-bold flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" strokeWidth={1.75} />
                  <span>{isRtl ? 'المرفقات' : 'Attachments'}</span>
                  {attachments.length > 0 && (
                    <span className="text-[11px] font-medium text-[var(--cu-text-muted)] tabular-nums">
                      {attachments.length}
                    </span>
                  )}
                </span>

                <div className="flex items-center gap-1">
                  {attachments.length > 1 && (
                    <button
                      type="button"
                      disabled={downloadingAll}
                      onClick={() => void handleDownloadAll()}
                      className="min-h-11 md:min-h-6 px-2.5 md:px-2 rounded-md border border-[var(--cu-border)] hover:border-[var(--cu-accent)] hover:text-[var(--cu-accent)] text-[11px] font-semibold text-[var(--cu-text-secondary)] inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                      title={dir === 'rtl' ? 'تحميل جميع المرفقات' : 'Download all attachments'}
                    >
                      {downloadingAll ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" strokeWidth={1.75} />
                      )}
                      <span>{dir === 'rtl' ? 'تحميل الكل' : 'Download all'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => changeAttachmentViewMode('list')}
                    className={`min-w-11 min-h-11 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-md flex items-center justify-center cursor-pointer ${
                      attachmentViewMode === 'list'
                        ? 'bg-black/[0.08] dark:bg-white/[0.12] text-[var(--cu-text-primary)]'
                        : 'text-[var(--cu-text-muted)] hover:bg-black/[0.04]'
                    }`}
                    title="List view"
                  >
                    <List className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => changeAttachmentViewMode('grid')}
                    className={`min-w-11 min-h-11 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-md flex items-center justify-center cursor-pointer ${
                      attachmentViewMode === 'grid'
                        ? 'bg-black/[0.08] dark:bg-white/[0.12] text-[var(--cu-text-primary)]'
                        : 'text-[var(--cu-text-muted)] hover:bg-black/[0.04]'
                    }`}
                    title="Grid view"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              {!readOnly && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        void uploadFiles(e.target.files, false);
                        e.target.value = '';
                      }
                    }}
                  />
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragOver(true);
                    }}
                    onDragLeave={() => setIsDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragOver(false);
                      if (e.dataTransfer?.files?.length) {
                        void uploadFiles(e.dataTransfer.files, false);
                      }
                    }}
                    className={`h-10 rounded-lg border border-dashed flex items-center justify-center gap-1.5 text-[12px] transition-colors ${
                      isDragOver
                        ? 'border-[#7b68ee] bg-[#7b68ee]/10 text-[#7b68ee]'
                        : 'border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-muted)]'
                    }`}
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
                        <span>{isRtl ? 'جاري الرفع...' : 'Uploading...'}</span>
                      </>
                    ) : (
                      <>
                        <span>{isRtl ? 'اسحب الملفات هنا أو' : 'Drop files here or'}</span>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="underline font-semibold text-[var(--cu-text-primary)] hover:text-[var(--cu-accent)] cursor-pointer"
                        >
                          {isRtl ? 'اختر ملفاً' : 'browse'}
                        </button>
                        <span className="hidden sm:inline text-[11px] opacity-75">
                          (or Ctrl+V to paste image)
                        </span>
                      </>
                    )}
                  </div>
                </>
              )}

              {attachments.length > 0 &&
                (attachmentViewMode === 'list' ? (
                  <div className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden">
                    <div className="h-7 px-2.5 grid grid-cols-[1fr_64px_76px_54px] gap-2 items-center border-b border-[var(--cu-border)] text-[11px] font-semibold text-[var(--cu-text-muted)] bg-[var(--cu-bg-app)]/60">
                      <span>Name</span>
                      <span className="text-end">Size</span>
                      <span className="text-end">Modified</span>
                      <span />
                    </div>
                    {attachments.map((att) => (
                      <AttachmentItem
                        key={att.id}
                        attachment={att}
                        mode="list"
                        readOnly={readOnly}
                        dir={dir}
                        onPreview={(url) => openImageGallery(att, url)}
                        onToggleCover={() => handleToggleCover(att.id)}
                        onDelete={() => handleDeleteAttachment(att)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {attachments.some((a) => isImageMimeType(a.mimeType)) && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {attachments
                          .filter((a) => isImageMimeType(a.mimeType))
                          .map((att) => (
                            <AttachmentItem
                              key={att.id}
                              attachment={att}
                              mode="grid"
                              readOnly={readOnly}
                              dir={dir}
                              onPreview={(url) => openImageGallery(att, url)}
                              onToggleCover={() => handleToggleCover(att.id)}
                              onDelete={() => handleDeleteAttachment(att)}
                            />
                          ))}
                      </div>
                    )}
                    {attachments
                      .filter((a) => !isImageMimeType(a.mimeType))
                      .map((att) => (
                        <AttachmentItem
                          key={att.id}
                          attachment={att}
                          mode="list"
                          readOnly={readOnly}
                          dir={dir}
                          onPreview={() => {}}
                          onToggleCover={() => {}}
                          onDelete={() => handleDeleteAttachment(att)}
                        />
                      ))}
                  </div>
                ))}
            </div>

            {isSideLayout && (
              <div className="pt-3 border-t border-[var(--cu-border)] -mx-4">
                <div className="h-[340px] flex flex-col">{activityPanelContent}</div>
              </div>
            )}
          </div>

          {/* Collapsible Right Icon Rail + Panel (Modal & Fullscreen) */}
          {!isSideLayout && (
            <div className="flex shrink-0 border-t md:border-t-0 md:border-s border-[var(--cu-border)] h-[280px] md:h-full">
              {/* Thin Icon Rail */}
              <div className="hidden md:flex flex-col items-center gap-1 w-[38px] py-2 border-e border-[var(--cu-border)] bg-[var(--cu-bg-surface)] shrink-0">
                <button
                  type="button"
                  onClick={togglePanelCollapsed}
                  className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                  title={panelCollapsed ? 'Expand panel' : 'Collapse panel'}
                  aria-label={panelCollapsed ? 'Expand panel' : 'Collapse panel'}
                >
                  {(dir === 'rtl' ? panelCollapsed : !panelCollapsed) ? (
                    <ChevronsRight className="w-4 h-4" strokeWidth={1.75} />
                  ) : (
                    <ChevronsLeft className="w-4 h-4" strokeWidth={1.75} />
                  )}
                </button>
                <div className="w-4 h-px bg-[var(--cu-border)] my-0.5" />
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('activity');
                    if (panelCollapsed) togglePanelCollapsed();
                  }}
                  className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                    !panelCollapsed && activeTab === 'activity'
                      ? 'bg-[#7b68ee]/15 text-[#7b68ee]'
                      : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                  }`}
                  title="Activity"
                >
                  <MessageSquare className="w-4 h-4" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('sessions');
                    if (panelCollapsed) togglePanelCollapsed();
                  }}
                  className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                    !panelCollapsed && activeTab === 'sessions'
                      ? 'bg-[#7b68ee]/15 text-[#7b68ee]'
                      : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                  }`}
                  title="Focus Sessions"
                >
                  <Clock className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>

              {!panelCollapsed && (
                <div className="w-full md:w-[310px] h-full flex flex-col">
                  {activityPanelContent}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Swipeable Fullscreen Lightbox */}
      {lightboxState && (
        <WorkImageLightbox
          items={lightboxState.items}
          index={lightboxState.index}
          dir={dir}
          onIndexChange={(nextIndex) =>
            setLightboxState((prev) => (prev ? { ...prev, index: nextIndex } : null))
          }
          onClose={() => setLightboxState(null)}
          onDownload={(item, activeUrl) => {
            void downloadTaskAttachment(item, activeUrl).then((ok) => {
              if (!ok) appFeedback.error(dir === 'rtl' ? 'تعذر تحميل الصورة' : 'Failed to download image');
            });
          }}
        />
      )}
    </div>
  );

  return standalone || floatingWindow ? drawerContent : createPortal(drawerContent, document.body);
});
TaskDetailDrawer.displayName = 'TaskDetailDrawer';
