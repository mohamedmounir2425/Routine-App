import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Ban,
  Calendar,
  Check,
  CheckSquare,
  ChevronRight,
  Clock,
  Columns2,
  Download,
  FileText,
  Flag,
  Folder,
  GitBranch,
  Hourglass,
  Image as ImageIcon,
  List,
  ListTree,
  Loader2,
  Maximize2,
  MessageSquare,
  PanelRight,
  Paperclip,
  Pause,
  Play,
  Plus,
  Send,
  Star,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { DatePicker } from '../../../components/ui/date-picker';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import {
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
  formatElapsedTimer,
  formatMinutesCompact,
  getEffectiveHourlyRate,
} from '../design/clickupTokens';
import { normalizeTaskStatus } from '../focus/focusEngine';
import { ClickUpDateRangePicker } from './ClickUpDateRangePicker';
import {
  addTaskNote,
  deleteTaskActivityEntry,
  getTaskActivity,
  logTaskEvent,
  type TaskActivityEntry,
} from './taskActivityStore';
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

type TaskDetailLayout = 'modal' | 'fullscreen' | 'sidebar';

const LAYOUT_STORAGE_KEY = 'work_clickup_task_layout_v1';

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

function saveLayout(layout: TaskDetailLayout): void {
  try {
    localStorage.setItem(LAYOUT_STORAGE_KEY, layout);
  } catch {
    // ignore
  }
}

interface TaskDetailDrawerProps {
  dir?: 'ltr' | 'rtl';
  task: LifeTask | null;
  allTasks: LifeTask[];
  projects: LifeProject[];
  folders?: WorkFolder[];
  workstreams: Workstream[];
  focusedTaskId: string | null;
  elapsedSeconds: number;
  orderedTaskIds?: string[];
  ownerUserId?: string | null;
  onSelectTask?: (taskId: string) => void;
  readOnly?: boolean;
  onOpenShare?: () => void;
  onClose: () => void;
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

const AttachmentThumbnail: React.FC<{
  attachment: TaskAttachment;
  readOnly: boolean;
  onPreview: (url: string) => void;
  onToggleCover: () => void;
  onDelete: () => void;
}> = ({ attachment, readOnly, onPreview, onToggleCover, onDelete }) => {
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
          <div className="absolute top-1.5 right-1.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={onToggleCover}
              className={`h-6 px-1.5 rounded-md text-[10px] font-semibold cursor-pointer backdrop-blur-xs transition-colors ${
                attachment.isCover
                  ? 'bg-[#7b68ee] text-white'
                  : 'bg-black/65 text-white hover:bg-black/80'
              }`}
              title={attachment.isCover ? 'Remove cover' : 'Set as cover'}
            >
              {attachment.isCover ? 'Unset' : 'Cover'}
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="w-6 h-6 rounded-md bg-black/65 hover:bg-red-600 text-white flex items-center justify-center cursor-pointer backdrop-blur-xs transition-colors"
              title="Delete attachment"
              aria-label="Delete attachment"
            >
              <Trash2 className="w-3 h-3" strokeWidth={1.75} />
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
    <div className="group h-9 px-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] flex items-center justify-between gap-2 text-[12px]">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <FileText className="w-4 h-4 text-[var(--cu-text-muted)] shrink-0" strokeWidth={1.75} />
        <span dir="auto" className="truncate font-medium text-[var(--cu-text-primary)]">
          {attachment.name}
        </span>
        <span className="text-[11px] text-[var(--cu-text-muted)] shrink-0 tabular-nums">
          {formatFileSize(attachment.sizeBytes)}
        </span>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
            title="Download"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
          </a>
        )}
        {!readOnly && (
          <button
            type="button"
            onClick={onDelete}
            className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
            title="Delete attachment"
            aria-label="Delete attachment"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        )}
      </div>
    </div>
  );
};

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({
  task,
  allTasks,
  projects,
  folders = [],
  workstreams,
  focusedTaskId,
  elapsedSeconds,
  orderedTaskIds,
  ownerUserId,
  onSelectTask,
  readOnly = false,
  onOpenShare,
  onClose,
  onPatchTask,
  onDeleteTask,
  onToggleFocus,
  onAddSubtask,
  onToggleSubtask,
  onUpdateSubtask,
  onDeleteSubtask,
}) => {
  const [layout, setLayout] = useState<TaskDetailLayout>(loadInitialLayout);
  const [titleDraft, setTitleDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [activeTab, setActiveTab] = useState<'activity' | 'sessions' | 'waiting'>('activity');
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [layoutPopoverOpen, setLayoutPopoverOpen] = useState(false);
  const [activityEntries, setActivityEntries] = useState<TaskActivityEntry[]>([]);
  const [noteDraft, setNoteDraft] = useState('');
  const [estimateDraft, setEstimateDraft] = useState('');

  // Subtask inline creation row state
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [subtaskDraft, setSubtaskDraft] = useState('');
  const [subtaskPriority, setSubtaskPriority] = useState<TaskPriority>('medium');
  const [subtaskDue, setSubtaskDue] = useState<string | undefined>(undefined);

  // Checklists inline drafts
  const [checklistItemDrafts, setChecklistItemDrafts] = useState<Record<string, string>>({});
  const [editingChecklistTitleId, setEditingChecklistTitleId] = useState<string | null>(null);
  const [checklistTitleDraft, setChecklistTitleDraft] = useState('');

  // Attachments state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Waiting context drafts
  const [waitingOn, setWaitingOn] = useState('');
  const [waitingReason, setWaitingReason] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');

  useEffect(() => {
    if (!task) return;
    setTitleDraft(task.title);
    setDescDraft(task.description || '');
    setTagDraft('');
    setEstimateDraft(task.estimatedMinutes ? String(task.estimatedMinutes) : '');
    setWaitingOn(task.waitingContext?.waitingOn || '');
    setWaitingReason(task.waitingContext?.waitingReason || '');
    setFollowUpDate(task.waitingContext?.followUpDate || '');
    setStatusMenuOpen(false);
    setAddingSubtask(false);
    setSubtaskDraft('');
    setSubtaskPriority('medium');
    setSubtaskDue(undefined);
    setActivityEntries(getTaskActivity(task.id));
    if (normalizeTaskStatus(task) === 'WAITING') setActiveTab('waiting');
  }, [task]);

  useEffect(() => {
    if (!task) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxUrl) setLightboxUrl(null);
        else if (statusMenuOpen) setStatusMenuOpen(false);
        else if (layoutPopoverOpen) setLayoutPopoverOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [task, onClose, statusMenuOpen, layoutPopoverOpen, lightboxUrl]);

  const projectMap = useMemo(() => buildProjectMap(projects), [projects]);
  const workstreamMap = useMemo(() => buildWorkstreamMap(workstreams), [workstreams]);
  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  const taskMap = useMemo(() => new Map(allTasks.map((t) => [t.id, t])), [allTasks]);

  const workstreamOptions = useMemo(
    () =>
      workstreams.map((ws) => ({
        value: ws.id,
        label: ws.name,
        color: ws.color,
        icon: ws.icon ? (
          <span className="text-[11px] leading-none">{ws.icon}</span>
        ) : undefined,
      })),
    [workstreams]
  );

  const projectOptions = useMemo(
    () =>
      projects.map((p) => ({
        value: p.id,
        label: p.title,
        color: p.color || '#3b82f6',
      })),
    [projects]
  );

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
  const liveTotalMins = isFocused ? trackedMins + Math.round(elapsedSeconds / 60) : trackedMins;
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
    saveLayout(next);
    setLayoutPopoverOpen(false);
  };

  const recordEvent = (message: string) => {
    const entry = logTaskEvent(task.id, message);
    if (entry) setActivityEntries((prev) => [...prev, entry]);
  };

  const patchAndLog = async (patch: Partial<LifeTask>, logMsg?: string, promptWaiting?: boolean) => {
    if (readOnly) return;
    await onPatchTask(task.id, patch, promptWaiting);
    if (logMsg) recordEvent(logMsg);
  };

  const handleSetStatus = async (nextStatus: TaskStatus) => {
    if (readOnly || nextStatus === status) return;
    setStatusMenuOpen(false);
    await patchAndLog(
      {
        status: nextStatus,
        isCompleted: nextStatus === 'DONE',
        completedAt: nextStatus === 'DONE' ? new Date().toISOString() : undefined,
      },
      `Changed status from ${statusMeta.labelAr} to ${CLICKUP_STATUS_MAP[nextStatus].labelAr}`,
      nextStatus === 'WAITING'
    );
  };

  const handleAdvanceStatus = () => {
    const idx = STATUS_SEQUENCE.indexOf(status);
    void handleSetStatus(STATUS_SEQUENCE[(idx + 1) % STATUS_SEQUENCE.length]);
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

  const handleSaveDesc = () => {
    if (readOnly) return;
    const next = descDraft.trim() || undefined;
    if (next !== task.description) {
      void patchAndLog({ description: next }, 'Updated description');
    }
  };

  const handleSaveEstimate = () => {
    if (readOnly) return;
    const trimmed = estimateDraft.trim();
    if (!trimmed) {
      if (task.estimatedMinutes !== undefined) {
        void patchAndLog({ estimatedMinutes: undefined }, 'Cleared time estimate');
      }
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed > 0 && parsed !== task.estimatedMinutes) {
      void patchAndLog(
        { estimatedMinutes: Math.round(parsed) },
        `Set estimate to ${Math.round(parsed)}m`
      );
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

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteDraft.trim();
    if (!trimmed) return;
    const entry = addTaskNote(task.id, trimmed);
    if (entry) {
      setActivityEntries((prev) => [...prev, entry]);
      setNoteDraft('');
    }
  };

  const handleSaveWaiting = () => {
    if (readOnly) return;
    void patchAndLog(
      {
        status: 'WAITING',
        isCompleted: false,
        waitingContext: {
          waitingOn: waitingOn.trim() || undefined,
          waitingReason: waitingReason.trim() || undefined,
          followUpDate: followUpDate || undefined,
        },
      },
      `Updated waiting details${waitingOn.trim() ? ` (${waitingOn.trim()})` : ''}`
    );
  };

  // Checklist actions
  const handleAddChecklist = () => {
    if (readOnly) return;
    const next = addChecklist(task, checklists.length === 0 ? 'Checklist' : `Checklist ${checklists.length + 1}`);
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

  // Attachment actions
  const handleUploadFiles = async (files: FileList | File[]) => {
    if (readOnly) return;
    if (!ownerUserId) {
      toast.error('Please sign in to upload attachments.');
      return;
    }
    const list = Array.from(files);
    if (list.length === 0) return;

    setUploading(true);
    try {
      const added: TaskAttachment[] = [];
      for (const file of list) {
        const res = await uploadTaskAttachment(ownerUserId, task.id, file);
        if (res.error) {
          toast.error(`${file.name}: ${res.error}`);
        } else if (res.attachment) {
          added.push(res.attachment);
        }
      }
      if (added.length > 0) {
        const hasCover = attachments.some((a) => a.isCover);
        const withAutoCover = added.map((att, idx) =>
          !hasCover && idx === 0 && isImageMimeType(att.mimeType) ? { ...att, isCover: true } : att
        );
        const nextAttachments = [...attachments, ...withAutoCover];
        await patchAndLog(
          { attachments: nextAttachments },
          `Attached ${added.length} file${added.length > 1 ? 's' : ''}`
        );
        toast.success(`Uploaded ${added.length} attachment${added.length > 1 ? 's' : ''}`);
      }
    } finally {
      setUploading(false);
    }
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

  const handlePaste = (e: React.ClipboardEvent) => {
    if (readOnly) return;
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageFiles = items
      .filter((item) => item.kind === 'file' && isImageMimeType(item.type))
      .map((item) => item.getAsFile())
      .filter((f): f is File => Boolean(f));
    if (imageFiles.length > 0) {
      e.preventDefault();
      void handleUploadFiles(imageFiles);
    }
  };

  const isSideLayout = layout === 'sidebar';

  const layoutCardClass =
    layout === 'fullscreen'
      ? 'w-screen h-[100dvh] rounded-none border-0'
      : layout === 'sidebar'
      ? 'w-full max-w-[540px] h-[100dvh] rounded-none border-l border-[var(--cu-border-strong)] ml-auto'
      : 'w-full max-w-[1060px] h-[min(88dvh,820px)] rounded-xl border border-[var(--cu-border-strong)] mx-auto my-auto';

  const wrapperClass =
    layout === 'modal'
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

  const activityPanel = (
    <div className="flex flex-col h-full bg-[var(--cu-bg-app)]/50">
      <div className="h-10 px-3 flex items-center gap-1 border-b border-[var(--cu-border)] shrink-0">
        {(
          [
            { key: 'activity', label: 'Activity', icon: <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.75} /> },
            {
              key: 'sessions',
              label: `Focus (${(task.focusSessions ?? []).length})`,
              icon: <Clock className="w-3.5 h-3.5" strokeWidth={1.75} />,
            },
            { key: 'waiting', label: 'Waiting', icon: <Hourglass className="w-3.5 h-3.5" strokeWidth={1.75} /> },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`h-7 px-2 rounded-md text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === tab.key
                ? 'bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] border border-[var(--cu-border)]'
                : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {activeTab === 'activity' &&
          (activityEntries.length === 0 ? (
            <div className="py-10 text-center text-[12px] text-[var(--cu-text-muted)]">
              No activity yet. Add a note below.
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
                      <span className="text-[11px] font-semibold text-[#7b68ee]">Note</span>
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
                          aria-label="Delete note"
                        >
                          <X className="w-3 h-3" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                    <p
                      dir="auto"
                      className="text-[12.5px] text-[var(--cu-text-primary)] whitespace-pre-wrap leading-relaxed"
                    >
                      {entry.message}
                    </p>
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

        {activeTab === 'waiting' && (
          <div className="space-y-2.5 p-0.5">
            <div className="space-y-1">
              <label className="block text-[12px] font-semibold text-[var(--cu-text-secondary)]">
                Waiting on
              </label>
              <input
                type="text"
                dir="auto"
                disabled={readOnly}
                value={waitingOn}
                onChange={(e) => setWaitingOn(e.target.value)}
                placeholder="e.g. Client approval"
                className="w-full h-8 px-2.5 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-[13px] focus:outline-none focus:border-[#7b68ee]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[12px] font-semibold text-[var(--cu-text-secondary)]">
                Reason / details
              </label>
              <textarea
                dir="auto"
                disabled={readOnly}
                rows={3}
                value={waitingReason}
                onChange={(e) => setWaitingReason(e.target.value)}
                placeholder="What is needed to unblock?"
                className="w-full p-2.5 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-[13px] resize-none focus:outline-none focus:border-[#7b68ee]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[12px] font-semibold text-[var(--cu-text-secondary)]">
                Follow-up date
              </label>
              <DatePicker
                value={followUpDate || null}
                onChange={(next) => setFollowUpDate(next ?? '')}
                placeholder="Pick follow-up date"
                showExpiryPresets={false}
                disabled={readOnly}
                ariaLabel="Follow-up date"
              />
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={handleSaveWaiting}
                className="w-full h-8 rounded-md bg-amber-500 hover:bg-amber-600 text-white text-[12.5px] font-semibold cursor-pointer transition-colors"
              >
                Save Waiting Context
              </button>
            )}
          </div>
        )}
      </div>

      {activeTab === 'activity' && (
        <form
          onSubmit={handleAddNote}
          className="p-2.5 border-t border-[var(--cu-border)] bg-[var(--cu-bg-elevated)] shrink-0"
        >
          <div className="flex items-end gap-1.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-input)] px-2.5 py-2 focus-within:border-[#7b68ee] transition-colors">
            <textarea
              dir="auto"
              rows={2}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  handleAddNote(e);
                }
              }}
              placeholder="Write a comment..."
              className="flex-1 bg-transparent text-[13px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none resize-none leading-snug"
            />
            <button
              type="submit"
              disabled={!noteDraft.trim()}
              className="w-7 h-7 rounded-md bg-[#7b68ee] hover:bg-[#6c5ce7] text-white flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer transition-colors"
              aria-label="Send note"
            >
              <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </form>
      )}
    </div>
  );

  return createPortal(
    <div
      dir="ltr"
      className={wrapperClass}
      onPaste={handlePaste}
      onClick={() => {
        if (layout !== 'fullscreen') onClose();
      }}
    >
      <div
        className={`flex flex-col bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-2xl overflow-hidden ${layoutCardClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Bar */}
        <div className="h-11 px-3 border-b border-[var(--cu-border)] flex items-center justify-between gap-2 shrink-0 bg-[var(--cu-bg-surface)]">
          <div className="flex items-center gap-2 min-w-0">
            {orderedTaskIds && onSelectTask && (
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={!prevTaskId}
                  onClick={() => prevTaskId && onSelectTask(prevTaskId)}
                  className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer"
                  title="Previous task"
                  aria-label="Previous task"
                >
                  <ArrowUp className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  disabled={!nextTaskId}
                  onClick={() => nextTaskId && onSelectTask(nextTaskId)}
                  className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer"
                  title="Next task"
                  aria-label="Next task"
                >
                  <ArrowDown className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5 text-[12px] min-w-0 text-[var(--cu-text-muted)]">
              {workstream && (
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-4 h-4 rounded-[4px] text-[9px] text-white font-bold flex items-center justify-center shrink-0"
                    style={{ backgroundColor: workstream.color }}
                  >
                    {workstream.icon || workstream.name.slice(0, 1)}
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
                    <span dir="auto" className="truncate">{folder.name}</span>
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

          <div className="flex items-center gap-1 shrink-0">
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
                aria-label="Favorite task"
              >
                <Star className={`w-3.5 h-3.5 ${task.isFavorite ? 'fill-amber-400' : ''}`} strokeWidth={1.75} />
              </button>
            )}

            {onOpenShare && (
              <button
                type="button"
                onClick={onOpenShare}
                className="h-7 px-2 rounded-md border border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Share"
              >
                <Users className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span className="hidden sm:inline">Share</span>
              </button>
            )}

            <Popover open={layoutPopoverOpen} onOpenChange={setLayoutPopoverOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="w-7 h-7 rounded-md border border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[var(--cu-text-secondary)] flex items-center justify-center cursor-pointer transition-colors"
                  title="Switch layout"
                  aria-label="Switch layout"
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
              <PopoverContent dir="ltr" align="end" className="w-60 p-2 rounded-lg shadow-lg">
                <div className="text-[11px] font-semibold text-[var(--cu-text-muted)] mb-1.5 px-1">
                  Switch layout
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { key: 'modal', label: 'Modal', icon: <Columns2 className="w-4 h-4" strokeWidth={1.75} /> },
                      { key: 'fullscreen', label: 'Full', icon: <Maximize2 className="w-4 h-4" strokeWidth={1.75} /> },
                      { key: 'sidebar', label: 'Sidebar', icon: <PanelRight className="w-4 h-4" strokeWidth={1.75} /> },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleChangeLayout(opt.key)}
                      className={`p-2 rounded-md border flex flex-col items-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                        layout === opt.key
                          ? 'border-[#7b68ee] bg-[#7b68ee]/12 text-[#7b68ee]'
                          : 'border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[var(--cu-text-secondary)]'
                      }`}
                    >
                      {opt.icon}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>

            {!readOnly && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Delete task "${task.title}"?`)) {
                    void onDeleteTask(task.id).then(() => onClose());
                  }
                }}
                className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer transition-colors"
                title="Delete task"
                aria-label="Delete task"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer transition-colors"
              title="Close"
              aria-label="Close"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Body Split */}
        <div
          className={`flex-1 min-h-0 flex ${
            isSideLayout ? 'flex-col overflow-y-auto' : 'flex-col md:flex-row overflow-hidden'
          }`}
        >
          {/* Main Content Column */}
          <div
            className={`${
              isSideLayout ? 'p-4' : 'flex-1 min-w-0 overflow-y-auto px-6 py-5 sm:px-8 sm:py-6'
            } space-y-5`}
          >
            {/* Meta row + Borderless Title */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[12px] text-[var(--cu-text-muted)]">
                <span className="inline-flex items-center gap-1.5 h-6 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] font-medium text-[var(--cu-text-secondary)]">
                  <span
                    className="w-2 h-2 rounded-[2px]"
                    style={{ backgroundColor: statusMeta.color }}
                  />
                  <span>Task</span>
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
                {readOnly && (
                  <span className="h-5 px-1.5 rounded-md bg-amber-500/12 text-amber-600 dark:text-amber-300 text-[11px] font-semibold inline-flex items-center">
                    Read only
                  </span>
                )}
              </div>

              <input
                type="text"
                dir="auto"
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

            {/* Borderless Property Grid (30px–34px rows) */}
            <div
              className={`grid gap-x-8 gap-y-1 text-[13px] ${
                isSideLayout ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'
              }`}
            >
              {/* Status */}
              <div className="flex items-center gap-2 min-h-[32px]">
                <span className="w-[88px] text-[12px] text-[var(--cu-text-muted)] font-medium shrink-0 flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: statusMeta.color }}
                  />
                  <span>Status</span>
                </span>
                <div className="flex items-center gap-1 relative">
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => setStatusMenuOpen((prev) => !prev)}
                    className="h-[26px] px-2.5 rounded-md text-white text-[12px] font-semibold flex items-center cursor-pointer disabled:cursor-default"
                    style={{ backgroundColor: statusMeta.color }}
                  >
                    <span>{statusMeta.labelAr}</span>
                  </button>
                  {!readOnly && (
                    <>
                      <button
                        type="button"
                        onClick={handleAdvanceStatus}
                        className="w-6 h-[26px] rounded-md border border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex items-center justify-center cursor-pointer"
                        title="Next status"
                      >
                        <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSetStatus(isDone ? 'TODO' : 'DONE')}
                        className={`w-6 h-[26px] rounded-md border flex items-center justify-center cursor-pointer transition-colors ${
                          isDone
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-[var(--cu-border)] hover:border-emerald-500 hover:text-emerald-500'
                        }`}
                        title={isDone ? 'Reopen' : 'Mark complete'}
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    </>
                  )}
                  {statusMenuOpen && !readOnly && (
                    <div className="absolute top-8 left-0 z-30 w-44 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg p-1 space-y-0.5">
                      {CLICKUP_STATUSES.map((s) => (
                        <button
                          key={s.key}
                          type="button"
                          onClick={() => void handleSetStatus(s.key)}
                          className={`w-full h-8 px-2 rounded-md text-[12.5px] font-medium flex items-center justify-between gap-2 cursor-pointer ${
                            status === s.key
                              ? 'bg-[#7b68ee]/12 text-[#7b68ee] font-semibold'
                              : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-[3px]"
                              style={{ backgroundColor: s.color }}
                            />
                            <span>{s.labelAr}</span>
                          </span>
                          {status === s.key && <Check className="w-3.5 h-3.5" strokeWidth={2} />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Priority */}
              <div className="flex items-center gap-2 min-h-[32px]">
                <span className="w-[88px] text-[12px] text-[var(--cu-text-muted)] font-medium shrink-0 flex items-center gap-1.5">
                  <Flag
                    className="w-3.5 h-3.5"
                    style={{ color: currentPriorityMeta.color }}
                    strokeWidth={1.75}
                  />
                  <span>Priority</span>
                </span>
                <div className="flex-1 min-w-0 max-w-[210px]">
                  <WorkCompactSelect
                    value={task.priority || 'medium'}
                    onChange={(val) =>
                      void patchAndLog(
                        { priority: val as TaskPriority },
                        `Changed priority to ${val}`
                      )
                    }
                    options={priorityOptions}
                    searchable={false}
                    menuWidth={180}
                    disabled={readOnly}
                    ariaLabel="Priority"
                  />
                </div>
              </div>

              {/* Unified Date Range Picker */}
              <div className="flex items-center gap-2 min-h-[32px]">
                <span className="w-[88px] text-[12px] text-[var(--cu-text-muted)] font-medium shrink-0 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Dates</span>
                </span>
                <div className="flex-1 min-w-0">
                  <ClickUpDateRangePicker
                    startDate={task.startDate}
                    dueDate={task.dueDate}
                    disabled={readOnly}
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

              {/* Tags */}
              <div className="flex items-center gap-2 min-h-[32px]">
                <span className="w-[88px] text-[12px] text-[var(--cu-text-muted)] font-medium shrink-0 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Tags</span>
                </span>
                <div className="flex-1 min-w-0 flex items-center gap-1 flex-wrap">
                  {currentTags.map((t) => (
                    <span
                      key={t}
                      className="h-[22px] px-1.5 rounded-md bg-[#7b68ee]/12 text-[#7b68ee] text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <span dir="auto">#{t}</span>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(t)}
                          className="opacity-70 hover:opacity-100 cursor-pointer"
                          aria-label={`Remove tag ${t}`}
                        >
                          <X className="w-2.5 h-2.5" strokeWidth={2} />
                        </button>
                      )}
                    </span>
                  ))}
                  {!readOnly && (
                    <input
                      type="text"
                      dir="auto"
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          handleAddTag();
                        }
                      }}
                      placeholder="Empty"
                      className="h-[26px] w-20 px-1.5 rounded-md bg-transparent text-[12.5px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] border border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06] focus:border-[var(--cu-border-strong)] focus:bg-[var(--cu-bg-input)] focus:outline-none transition-colors"
                    />
                  )}
                </div>
              </div>

              {/* Track Time */}
              <div className="flex items-center gap-2 min-h-[32px]">
                <span className="w-[88px] text-[12px] text-[var(--cu-text-muted)] font-medium shrink-0 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Track time</span>
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => void onToggleFocus(task.id)}
                    className={`h-[26px] px-2 rounded-md text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isFocused
                        ? 'bg-emerald-500 text-white'
                        : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[var(--cu-text-secondary)]'
                    }`}
                  >
                    {isFocused ? (
                      <Pause className="w-3.5 h-3.5" strokeWidth={1.75} />
                    ) : (
                      <Play className="w-3.5 h-3.5" strokeWidth={1.75} />
                    )}
                    <span className="tabular-nums">
                      {isFocused ? formatElapsedTimer(elapsedSeconds) : 'Start'}
                    </span>
                  </button>
                  {liveTotalMins > 0 && (
                    <span className="font-mono text-[12px] text-[var(--cu-text-secondary)]">
                      {formatMinutesCompact(liveTotalMins)}
                      {billable > 0 && rateInfo
                        ? ` · ${formatCurrencyCompact(billable, rateInfo.currency)}`
                        : ''}
                    </span>
                  )}
                  {!readOnly && (
                    <input
                      type="number"
                      min={0}
                      value={estimateDraft}
                      onChange={(e) => setEstimateDraft(e.target.value)}
                      onBlur={handleSaveEstimate}
                      placeholder="Est (m)"
                      className="h-[26px] w-20 px-1.5 rounded-md bg-transparent border border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06] focus:border-[var(--cu-border-strong)] focus:bg-[var(--cu-bg-input)] focus:outline-none text-[12px] font-mono placeholder:text-[var(--cu-text-muted)]"
                    />
                  )}
                </div>
              </div>

              {/* Location (Space / List) — Vertical Searchable Select */}
              <div className="flex items-center gap-2 min-h-[32px]">
                <span className="w-[88px] text-[12px] text-[var(--cu-text-muted)] font-medium shrink-0 flex items-center gap-1.5">
                  <List className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Location</span>
                </span>
                <div className="flex-1 min-w-0 grid grid-cols-2 gap-1">
                  <WorkCompactSelect
                    value={task.workstreamId || ''}
                    onChange={(val) =>
                      void patchAndLog(
                        { workstreamId: val || undefined },
                        val ? 'Moved to Space' : 'Cleared Space'
                      )
                    }
                    options={workstreamOptions}
                    placeholder="No Space"
                    emptyLabel="No Space"
                    menuWidth={260}
                    disabled={readOnly}
                    ariaLabel="Space"
                  />
                  <WorkCompactSelect
                    value={task.projectId || ''}
                    onChange={(val) =>
                      void patchAndLog(
                        {
                          projectId: val || undefined,
                          sourceType: val ? 'project' : 'manual',
                        },
                        val ? 'Moved to List' : 'Cleared List'
                      )
                    }
                    options={projectOptions}
                    placeholder="No List"
                    emptyLabel="No List"
                    menuWidth={280}
                    disabled={readOnly}
                    ariaLabel="List"
                  />
                </div>
              </div>
            </div>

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
                          style={{
                            backgroundColor: CLICKUP_STATUS_MAP[normalizeTaskStatus(bt)].color,
                          }}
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
                          style={{
                            backgroundColor: CLICKUP_STATUS_MAP[normalizeTaskStatus(bt)].color,
                          }}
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

            {/* Borderless Description */}
            <textarea
              dir="auto"
              readOnly={readOnly}
              rows={3}
              value={descDraft}
              onChange={(e) => setDescDraft(e.target.value)}
              onBlur={handleSaveDesc}
              placeholder="Add description..."
              className="w-full px-2 py-1.5 -mx-2 rounded-md border border-transparent hover:bg-black/[0.03] dark:hover:bg-white/[0.04] focus:border-[var(--cu-border)] focus:bg-[var(--cu-bg-input)] focus:outline-none bg-transparent text-[13px] leading-relaxed text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] resize-y transition-colors"
            />

            {/* Subtasks Compact Table (Name | Priority | Due) */}
            <div className="space-y-2 pt-3 border-t border-[var(--cu-border)]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-bold flex items-center gap-1.5">
                    <ListTree className="w-3.5 h-3.5 text-[#7b68ee]" strokeWidth={1.75} />
                    <span>Subtasks</span>
                  </span>
                  {subStats.total > 0 && (
                    <span className="text-[11px] font-medium text-[var(--cu-text-muted)] tabular-nums">
                      {subStats.total - subStats.completed} open
                    </span>
                  )}
                  {subStats.total > 0 && (
                    <div className="w-20 h-1 rounded-full bg-[var(--cu-border)] overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{ width: `${subStats.percent}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>

              {(subStats.total > 0 || addingSubtask) && (
                <div className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] overflow-hidden">
                  {/* Table Header */}
                  <div className="h-7 px-2.5 grid grid-cols-[1fr_76px_96px_28px] gap-2 items-center border-b border-[var(--cu-border)] text-[11px] font-semibold text-[var(--cu-text-muted)] bg-[var(--cu-bg-app)]/60">
                    <span>Name</span>
                    <span className="text-center">Priority</span>
                    <span className="text-center">Due</span>
                    <span />
                  </div>

                  {/* Rows */}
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
                            aria-label="Toggle subtask"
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
                          <Popover>
                            <PopoverTrigger asChild>
                              <button
                                type="button"
                                disabled={readOnly || !onUpdateSubtask}
                                className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer disabled:cursor-default"
                                title={stPMeta.labelAr}
                              >
                                <Flag
                                  className="w-3.5 h-3.5"
                                  style={{ color: stPMeta.color, fill: stPMeta.color }}
                                  strokeWidth={1.75}
                                />
                              </button>
                            </PopoverTrigger>
                            <PopoverContent dir="ltr" align="center" className="w-36 p-1 rounded-lg shadow-lg">
                              {CLICKUP_PRIORITIES.map((p) => (
                                <button
                                  key={p.key}
                                  type="button"
                                  onClick={() =>
                                    void onUpdateSubtask?.(task.id, st.id, { priority: p.key })
                                  }
                                  className="w-full h-7 px-2 rounded-md flex items-center gap-2 text-[12px] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                                >
                                  <Flag
                                    className="w-3 h-3"
                                    style={{ color: p.color, fill: p.color }}
                                    strokeWidth={1.75}
                                  />
                                  <span>{p.labelAr}</span>
                                </button>
                              ))}
                            </PopoverContent>
                          </Popover>
                        </div>

                        <div className="flex justify-center">
                          <ClickUpDateRangePicker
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
                            >
                              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Inline Add Subtask Row */}
                  {addingSubtask && !readOnly && (
                    <div className="h-[36px] px-2.5 flex items-center gap-2 bg-[#7b68ee]/[0.04]">
                      <input
                        type="text"
                        autoFocus
                        dir="auto"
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
                        placeholder="Subtask name..."
                        className="flex-1 min-w-0 bg-transparent text-[13px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const order: TaskPriority[] = ['low', 'medium', 'high'];
                          const idx = order.indexOf(subtaskPriority);
                          setSubtaskPriority(order[(idx + 1) % order.length]);
                        }}
                        className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/[0.06] cursor-pointer"
                        title="Toggle priority"
                      >
                        <Flag
                          className="w-3.5 h-3.5"
                          style={{
                            color:
                              CLICKUP_PRIORITIES.find((p) => p.key === subtaskPriority)?.color ||
                              '#f59e0b',
                          }}
                          strokeWidth={1.75}
                        />
                      </button>
                      <ClickUpDateRangePicker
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
                        className="h-6 px-2.5 rounded-md bg-[#7b68ee] hover:bg-[#6c5ce7] text-white text-[11px] font-semibold disabled:opacity-45 cursor-pointer"
                      >
                        Save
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
                  <span>Add subtask</span>
                </button>
              )}
            </div>

            {/* Dependencies — Clean Vertical Searchable Dropdown */}
            <div className="space-y-2 pt-3 border-t border-[var(--cu-border)]">
              <span className="text-[13px] font-bold flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" strokeWidth={1.75} />
                <span>Dependencies</span>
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
                          style={{
                            backgroundColor: CLICKUP_STATUS_MAP[normalizeTaskStatus(bt)].color,
                          }}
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
                          aria-label="Remove dependency"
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
                    value=""
                    onChange={(val) => {
                      if (val) toggleDependency(val);
                    }}
                    options={depOptions}
                    placeholder="+ Add dependency"
                    searchable
                    menuWidth={310}
                    variant="bordered"
                    ariaLabel="Add dependency"
                  />
                </div>
              )}
            </div>

            {/* Checklists Section */}
            <div className="space-y-2.5 pt-3 border-t border-[var(--cu-border)]">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-bold flex items-center gap-1.5">
                  <CheckSquare className="w-3.5 h-3.5 text-[#7b68ee]" strokeWidth={1.75} />
                  <span>Checklists</span>
                </span>
                {clStats.total > 0 && (
                  <>
                    <span className="text-[11px] font-medium text-[var(--cu-text-muted)] tabular-nums">
                      {clStats.open} open
                    </span>
                    <div className="w-20 h-1 rounded-full bg-[var(--cu-border)] overflow-hidden">
                      <div
                        className="h-full bg-[#7b68ee] transition-all"
                        style={{ width: `${clStats.percent}%` }}
                      />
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
                        dir="auto"
                        value={checklistTitleDraft}
                        onChange={(e) => setChecklistTitleDraft(e.target.value)}
                        onBlur={() => {
                          const next = renameChecklist(task, cl.id, checklistTitleDraft);
                          void onPatchTask(task.id, { checklists: next.checklists });
                          setEditingChecklistTitleId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.currentTarget.blur();
                          }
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
                            aria-label="Delete item"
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
                        dir="auto"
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
                        placeholder="Add item"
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
                  <span>Add checklist</span>
                </button>
              )}
            </div>

            {/* Attachments Section (Drag & Drop + Paste + Image Compression + Cover) */}
            <div
              className={`space-y-2.5 pt-3 border-t border-[var(--cu-border)] rounded-lg transition-colors ${
                isDragOver ? 'bg-[#7b68ee]/10 ring-1 ring-[#7b68ee] p-2 -mx-2' : ''
              }`}
              onDragOver={(e) => {
                if (readOnly) return;
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                if (readOnly) return;
                e.preventDefault();
                setIsDragOver(false);
                if (e.dataTransfer?.files?.length) {
                  void handleUploadFiles(e.dataTransfer.files);
                }
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-bold flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" strokeWidth={1.75} />
                  <span>Attachments</span>
                  {attachments.length > 0 && (
                    <span className="text-[11px] font-medium text-[var(--cu-text-muted)] tabular-nums">
                      {attachments.length}
                    </span>
                  )}
                </span>

                {!readOnly && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.length) {
                          void handleUploadFiles(e.target.files);
                          e.target.value = '';
                        }
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="h-7 px-2.5 rounded-md border border-[var(--cu-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[12px] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {uploading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
                      ) : (
                        <Paperclip className="w-3.5 h-3.5" strokeWidth={1.75} />
                      )}
                      <span>{uploading ? 'Uploading...' : 'Attach file'}</span>
                    </button>
                  </>
                )}
              </div>

              {attachments.length > 0 ? (
                <div className="space-y-2">
                  {/* Image Grid */}
                  {attachments.some((a) => isImageMimeType(a.mimeType)) && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {attachments
                        .filter((a) => isImageMimeType(a.mimeType))
                        .map((att) => (
                          <AttachmentThumbnail
                            key={att.id}
                            attachment={att}
                            readOnly={readOnly}
                            onPreview={(url) => setLightboxUrl(url)}
                            onToggleCover={() => handleToggleCover(att.id)}
                            onDelete={() => handleDeleteAttachment(att)}
                          />
                        ))}
                    </div>
                  )}

                  {/* Non-image Files */}
                  {attachments
                    .filter((a) => !isImageMimeType(a.mimeType))
                    .map((att) => (
                      <AttachmentThumbnail
                        key={att.id}
                        attachment={att}
                        readOnly={readOnly}
                        onPreview={() => {}}
                        onToggleCover={() => {}}
                        onDelete={() => handleDeleteAttachment(att)}
                      />
                    ))}
                </div>
              ) : (
                !readOnly && (
                  <p className="text-[11.5px] text-[var(--cu-text-muted)]">
                    Drop files here, paste an image (Ctrl+V), or click Attach file. Images are
                    automatically compressed before upload (max 5 MB for other files).
                  </p>
                )
              )}
            </div>

            {isSideLayout && (
              <div className="pt-3 border-t border-[var(--cu-border)] -mx-4">
                <div className="h-[340px] flex flex-col">{activityPanel}</div>
              </div>
            )}
          </div>

          {/* Slimmer Activity Right Column */}
          {!isSideLayout && (
            <div className="w-full md:w-[310px] shrink-0 border-t md:border-t-0 md:border-l border-[var(--cu-border)] flex flex-col h-[260px] md:h-full">
              {activityPanel}
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[220] bg-black/85 flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setLightboxUrl(null);
          }}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="fixed top-4 right-4 w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            aria-label="Close preview"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
          <img
            src={lightboxUrl}
            alt="Preview"
            className="max-w-full max-h-[90dvh] rounded-lg object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>,
    document.body
  );
};
