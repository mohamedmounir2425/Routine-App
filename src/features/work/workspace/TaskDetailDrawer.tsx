import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Ban,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Columns2,
  Flag,
  Folder,
  GitBranch,
  Hourglass,
  List,
  ListTree,
  Maximize2,
  MessageSquare,
  PanelRight,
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
import { DatePicker } from '../../../components/ui/date-picker';
import { FormSelectPicker } from '../../../components/ui/form-primitives';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { Textarea } from '../../../components/ui/textarea';
import type {
  LifeProject,
  LifeTask,
  TaskPriority,
  TaskStatus,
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
import {
  addTaskNote,
  deleteTaskActivityEntry,
  getTaskActivity,
  logTaskEvent,
  type TaskActivityEntry,
} from './taskActivityStore';
import {
  buildProjectMap,
  buildWorkstreamMap,
  getBlockingTasks,
  getSubtaskStats,
  getTaskTrackedMinutes,
  resolveTaskWorkstreamId,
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
  onSelectTask?: (taskId: string) => void;
  readOnly?: boolean;
  onOpenShare?: () => void;
  onClose: () => void;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
  onAddSubtask: (taskId: string, title: string) => Promise<void>;
  onToggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  onDeleteSubtask: (taskId: string, subtaskId: string) => Promise<void>;
}

const STATUS_SEQUENCE: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'WAITING', 'IN_REVIEW', 'DONE'];

function formatActivityTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({
  dir = 'ltr',
  task,
  allTasks,
  projects,
  folders = [],
  workstreams,
  focusedTaskId,
  elapsedSeconds,
  orderedTaskIds,
  onSelectTask,
  readOnly = false,
  onOpenShare,
  onClose,
  onPatchTask,
  onDeleteTask,
  onToggleFocus,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
}) => {
  const [layout, setLayout] = useState<TaskDetailLayout>(loadInitialLayout);
  const [titleDraft, setTitleDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [subtaskInput, setSubtaskInput] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [activeTab, setActiveTab] = useState<'activity' | 'sessions' | 'waiting'>('activity');
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [layoutPopoverOpen, setLayoutPopoverOpen] = useState(false);
  const [activityEntries, setActivityEntries] = useState<TaskActivityEntry[]>([]);
  const [noteDraft, setNoteDraft] = useState('');
  const [estimateDraft, setEstimateDraft] = useState('');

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
    setActivityEntries(getTaskActivity(task.id));
    if (normalizeTaskStatus(task) === 'WAITING') setActiveTab('waiting');
  }, [task]);

  useEffect(() => {
    if (!task) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (statusMenuOpen) setStatusMenuOpen(false);
        else if (layoutPopoverOpen) setLayoutPopoverOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [task, onClose, statusMenuOpen, layoutPopoverOpen]);

  const projectMap = useMemo(() => buildProjectMap(projects), [projects]);
  const workstreamMap = useMemo(() => buildWorkstreamMap(workstreams), [workstreams]);
  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  const taskMap = useMemo(() => new Map(allTasks.map((t) => [t.id, t])), [allTasks]);

  const workstreamOptions = useMemo(
    () =>
      workstreams.map((ws) => ({
        value: ws.id,
        label: ws.icon ? `${ws.icon} ${ws.name}` : ws.name,
      })),
    [workstreams]
  );

  const projectOptions = useMemo(
    () => projects.map((p) => ({ value: p.id, label: p.title })),
    [projects]
  );

  const depOptions = useMemo(() => {
    if (!task) return [];
    const current = task.dependsOnTaskIds ?? [];
    return allTasks
      .filter((t) => t.id !== task.id && !current.includes(t.id))
      .slice(0, 60)
      .map((t) => ({ value: t.id, label: t.title }));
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

  // Prev / Next task navigation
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
    if (entry) {
      setActivityEntries((prev) => [...prev, entry]);
    }
  };

  const patchAndLog = async (patch: Partial<LifeTask>, logMsg?: string, promptWaiting?: boolean) => {
    if (readOnly) return;
    await onPatchTask(task.id, patch, promptWaiting);
    if (logMsg) recordEvent(logMsg);
  };

  const handleSetStatus = async (nextStatus: TaskStatus) => {
    if (readOnly || nextStatus === status) return;
    setStatusMenuOpen(false);
    const nextLabel = CLICKUP_STATUS_MAP[nextStatus].labelAr;
    const prevLabel = statusMeta.labelAr;
    await patchAndLog(
      {
        status: nextStatus,
        isCompleted: nextStatus === 'DONE',
        completedAt: nextStatus === 'DONE' ? new Date().toISOString() : undefined,
      },
      `Changed status from ${prevLabel} to ${nextLabel}`,
      nextStatus === 'WAITING'
    );
  };

  const handleAdvanceStatus = () => {
    const idx = STATUS_SEQUENCE.indexOf(status);
    const next = STATUS_SEQUENCE[(idx + 1) % STATUS_SEQUENCE.length];
    void handleSetStatus(next);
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
      void patchAndLog({ estimatedMinutes: Math.round(parsed) }, `Set estimate to ${Math.round(parsed)}m`);
    }
  };

  const handleAddSubtask = async () => {
    if (readOnly) return;
    const trimmed = subtaskInput.trim();
    if (!trimmed) return;
    setSubtaskInput('');
    await onAddSubtask(task.id, trimmed);
    recordEvent(`Added subtask "${trimmed}"`);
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
    const next = removing
      ? currentDeps.filter((id) => id !== depId)
      : [...currentDeps, depId];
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

  const isSideLayout = layout === 'sidebar';

  const layoutCardClass =
    layout === 'fullscreen'
      ? 'w-screen h-[100dvh] rounded-none border-0'
      : layout === 'sidebar'
      ? 'w-full max-w-[540px] h-[100dvh] rounded-none border-s border-[var(--cu-border-strong)] ms-auto'
      : 'w-full max-w-[1060px] h-[min(88dvh,820px)] rounded-2xl border border-[var(--cu-border-strong)] mx-auto my-auto';

  const wrapperClass =
    layout === 'modal'
      ? 'fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-3 sm:p-6 bg-black/55 backdrop-blur-[2px]'
      : layout === 'sidebar'
      ? 'fixed inset-0 z-[var(--z-modal)] flex justify-end bg-black/30 backdrop-blur-[1px]'
      : 'fixed inset-0 z-[var(--z-modal)] flex bg-[var(--cu-bg-elevated)]';

  const priorityOptions = CLICKUP_PRIORITIES.map((p) => ({
    value: p.key,
    label: p.labelAr,
  }));

  const currentPriorityMeta =
    CLICKUP_PRIORITIES.find((p) => p.key === (task.priority || 'medium')) || CLICKUP_PRIORITIES[1];

  const activityPanel = (
    <div className="flex flex-col h-full bg-[var(--cu-bg-app)]/60">
      {/* Tabs header */}
      <div className="h-10 px-3 flex items-center justify-between border-b border-[var(--cu-border)] shrink-0">
        <div className="flex items-center gap-1">
          {(
            [
              { key: 'activity', label: 'Activity', icon: <MessageSquare className="w-3 h-3" /> },
              {
                key: 'sessions',
                label: `Focus (${(task.focusSessions ?? []).length})`,
                icon: <Clock className="w-3 h-3" />,
              },
              { key: 'waiting', label: 'Waiting', icon: <Hourglass className="w-3 h-3" /> },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`h-7 px-2 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                activeTab === tab.key
                  ? 'bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-xs border border-[var(--cu-border)]'
                  : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {activeTab === 'activity' && (
          <>
            {activityEntries.length === 0 ? (
              <div className="py-10 text-center text-[11.5px] text-[var(--cu-text-muted)]">
                No activity or notes yet. Add a note below.
              </div>
            ) : (
              activityEntries.map((entry) => (
                <div
                  key={entry.id}
                  className={`group text-xs ${
                    entry.kind === 'note'
                      ? 'p-2.5 rounded-xl bg-[var(--cu-bg-elevated)] border border-[var(--cu-border)] shadow-xs'
                      : 'px-1.5 py-1 text-[11px] text-[var(--cu-text-muted)] flex items-start justify-between gap-2'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    {entry.kind === 'note' ? (
                      <>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[10px] font-bold text-[#7b68ee]">Note</span>
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-[var(--cu-text-muted)] font-mono">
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
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <p dir="auto" className="text-xs text-[var(--cu-text-primary)] whitespace-pre-wrap leading-relaxed">
                          {entry.message}
                        </p>
                      </>
                    ) : (
                      <div className="flex items-baseline justify-between gap-2 w-full">
                        <span dir="auto" className="leading-snug">• {entry.message}</span>
                        <span className="text-[9.5px] font-mono opacity-75 shrink-0">
                          {formatActivityTime(entry.createdAt)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </>
        )}

        {activeTab === 'sessions' && (
          <div className="space-y-2">
            {(task.focusSessions ?? []).length === 0 ? (
              <div className="py-10 text-center text-[11.5px] text-[var(--cu-text-muted)]">
                No focus sessions logged yet. Click Start to track time.
              </div>
            ) : (
              [...(task.focusSessions ?? [])]
                .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
                .map((sess) => (
                  <div
                    key={sess.id}
                    className="p-2.5 rounded-xl border border-[var(--cu-border)] bg-[var(--cu-bg-elevated)] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{formatActivityTime(sess.startedAt)}</div>
                    </div>
                    <span className="font-mono font-bold text-[var(--cu-status-done)] shrink-0">
                      {formatMinutesCompact(sess.durationMinutes)}
                    </span>
                  </div>
                ))
            )}
          </div>
        )}

        {activeTab === 'waiting' && (
          <div className="space-y-3 p-1">
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">
                Waiting on
              </label>
              <Input
                dir="auto"
                disabled={readOnly}
                value={waitingOn}
                onChange={(e) => setWaitingOn(e.target.value)}
                placeholder="e.g. Client approval, backend team"
                className="h-8 text-xs bg-[var(--cu-bg-input)] border-[var(--cu-border-strong)]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">
                Reason / details
              </label>
              <Textarea
                dir="auto"
                disabled={readOnly}
                rows={3}
                value={waitingReason}
                onChange={(e) => setWaitingReason(e.target.value)}
                placeholder="What is needed to unblock this task?"
                className="text-xs bg-[var(--cu-bg-input)] border-[var(--cu-border-strong)] resize-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">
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
                className="w-full h-8 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                Save Waiting Context
              </button>
            )}
          </div>
        )}
      </div>

      {/* Note Composer (only on Activity tab) */}
      {activeTab === 'activity' && (
        <form
          onSubmit={handleAddNote}
          className="p-2.5 border-t border-[var(--cu-border)] bg-[var(--cu-bg-elevated)] shrink-0"
        >
          <div className="flex items-center gap-1.5 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] px-2.5 py-1.5 focus-within:border-[#7b68ee]">
            <Input
              dir="auto"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Write a note or update..."
              className="h-7 border-0 shadow-none bg-transparent text-xs px-0 focus-visible:ring-0"
            />
            <button
              type="submit"
              disabled={!noteDraft.trim()}
              className="w-7 h-7 rounded-lg bg-[#7b68ee] hover:bg-[#6c5ce7] text-white flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer transition-colors"
              aria-label="Send note"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      )}
    </div>
  );

  return createPortal(
    <div
      dir={dir}
      className={wrapperClass}
      onClick={() => {
        if (layout !== 'fullscreen') onClose();
      }}
    >
      <div
        className={`flex flex-col bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-[var(--cu-shadow-popover)] overflow-hidden ${layoutCardClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Bar */}
        <div className="h-11 px-3 border-b border-[var(--cu-border)] flex items-center justify-between gap-2 shrink-0 bg-[var(--cu-bg-surface)]">
          {/* Left: ↑ ↓ navigation + Breadcrumbs */}
          <div className="flex items-center gap-2 min-w-0">
            {orderedTaskIds && onSelectTask && (
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={!prevTaskId}
                  onClick={() => prevTaskId && onSelectTask(prevTaskId)}
                  className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] disabled:opacity-30 cursor-pointer"
                  title="Previous task"
                  aria-label="Previous task"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!nextTaskId}
                  onClick={() => nextTaskId && onSelectTask(nextTaskId)}
                  className="w-6 h-6 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] disabled:opacity-30 cursor-pointer"
                  title="Next task"
                  aria-label="Next task"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5 text-[11.5px] min-w-0 text-[var(--cu-text-muted)]">
              {workstream && (
                <span className="flex items-center gap-1 min-w-0">
                  <span
                    className="w-4 h-4 rounded text-[9px] text-white font-bold flex items-center justify-center shrink-0"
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
                    <Folder className="w-3 h-3 shrink-0" style={{ color: folder.color }} />
                    <span dir="auto" className="truncate">{folder.name}</span>
                  </span>
                </>
              )}
              {project && (
                <>
                  {(workstream || folder) && <span>/</span>}
                  <span className="flex items-center gap-1 min-w-0">
                    <List
                      className="w-3 h-3 shrink-0"
                      style={{ color: project.color || workstream?.color || '#3b82f6' }}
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

          {/* Right: Favorite, Share, Switch layout, Delete, Close */}
          <div className="flex items-center gap-1 shrink-0">
            {!readOnly && (
              <button
                type="button"
                onClick={() =>
                  void patchAndLog({ isFavorite: !task.isFavorite })
                }
                className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                  task.isFavorite
                    ? 'text-amber-400 hover:bg-amber-500/10'
                    : 'text-[var(--cu-text-muted)] hover:text-amber-400 hover:bg-[var(--cu-bg-surface-hover)]'
                }`}
                title="Favorite task"
                aria-label="Favorite task"
              >
                <Star className={`w-3.5 h-3.5 ${task.isFavorite ? 'fill-amber-400' : ''}`} />
              </button>
            )}

            {onOpenShare && (
              <button
                type="button"
                onClick={onOpenShare}
                className="h-7 px-2 rounded-md border border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                title="Share"
              >
                <Users className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Share</span>
              </button>
            )}

            {/* Switch Layout Popover */}
            <Popover open={layoutPopoverOpen} onOpenChange={setLayoutPopoverOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="h-7 px-2 rounded-md border border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors"
                  title="Switch layout"
                  aria-label="Switch layout"
                >
                  {layout === 'modal' ? (
                    <Columns2 className="w-3.5 h-3.5" />
                  ) : layout === 'fullscreen' ? (
                    <Maximize2 className="w-3.5 h-3.5" />
                  ) : (
                    <PanelRight className="w-3.5 h-3.5" />
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 p-2.5">
                <div className="text-[11px] font-bold text-[var(--cu-text-muted)] mb-2 px-1">
                  Switch layout
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { key: 'modal', label: 'Modal', icon: <Columns2 className="w-5 h-5" /> },
                      { key: 'fullscreen', label: 'Full screen', icon: <Maximize2 className="w-5 h-5" /> },
                      { key: 'sidebar', label: 'Sidebar', icon: <PanelRight className="w-5 h-5" /> },
                    ] as const
                  ).map((opt) => {
                    const active = layout === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => handleChangeLayout(opt.key)}
                        className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 text-[10.5px] font-bold cursor-pointer transition-colors ${
                          active
                            ? 'border-[#7b68ee] bg-[#7b68ee]/12 text-[#7b68ee]'
                            : 'border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)] text-[var(--cu-text-secondary)]'
                        }`}
                      >
                        {opt.icon}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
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
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
              title="Close"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body Split: Left Main Details + Right Activity (in Modal/Fullscreen) */}
        <div className={`flex-1 min-h-0 flex ${isSideLayout ? 'flex-col overflow-y-auto' : 'flex-col md:flex-row overflow-hidden'}`}>
          {/* Main Column */}
          <div className={`${isSideLayout ? 'p-4' : 'flex-1 min-w-0 overflow-y-auto p-5 sm:p-7'} space-y-5`}>
            {/* Type pill & Title */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 h-6 px-2 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] text-[11px] font-semibold text-[var(--cu-text-secondary)]">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: statusMeta.color }}
                  />
                  <span>Task</span>
                </span>
                {readOnly && (
                  <span className="h-6 px-2 rounded-md bg-amber-500/12 text-amber-600 dark:text-amber-300 text-[10.5px] font-bold inline-flex items-center">
                    Read only
                  </span>
                )}
                {subStats.total > 0 && (
                  <span className="text-[11px] font-mono text-[var(--cu-text-muted)]">
                    {subStats.completed}/{subStats.total} subtasks
                  </span>
                )}
              </div>

              <Input
                dir="auto"
                readOnly={readOnly}
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={handleSaveTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.currentTarget.blur();
                  }
                }}
                className={`h-auto px-2 py-1 -mx-2 rounded-lg border border-transparent hover:border-[var(--cu-border)] focus-visible:border-[#7b68ee] bg-transparent shadow-none text-xl sm:text-2xl font-extrabold tracking-tight ${
                  isDone ? 'line-through opacity-65' : ''
                }`}
              />
            </div>

            {/* Property Grid (2-col in Modal/Fullscreen, 1-col in Sidebar) */}
            <div
              className={`grid gap-x-6 gap-y-2.5 text-xs ${
                isSideLayout ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'
              }`}
            >
              {/* Status */}
              <div className="flex items-center gap-3 min-h-[30px]">
                <span className="w-24 text-[var(--cu-text-muted)] font-semibold shrink-0 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: statusMeta.color }} />
                  <span>Status</span>
                </span>
                <div className="flex items-center gap-1 flex-wrap relative">
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => setStatusMenuOpen((prev) => !prev)}
                    className="h-7 px-2.5 rounded-md text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-default shadow-xs"
                    style={{ backgroundColor: statusMeta.color }}
                  >
                    <span>{statusMeta.labelAr}</span>
                  </button>
                  {!readOnly && (
                    <>
                      <button
                        type="button"
                        onClick={handleAdvanceStatus}
                        className="w-6 h-7 rounded-md border border-[var(--cu-border)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center justify-center cursor-pointer"
                        title="Next status"
                        aria-label="Next status"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSetStatus(isDone ? 'TODO' : 'DONE')}
                        className={`w-6 h-7 rounded-md border flex items-center justify-center cursor-pointer transition-colors ${
                          isDone
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-[var(--cu-border)] hover:border-emerald-500 hover:text-emerald-500'
                        }`}
                        title={isDone ? 'Reopen' : 'Mark complete'}
                        aria-label={isDone ? 'Reopen' : 'Mark complete'}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  {statusMenuOpen && !readOnly && (
                    <div className="absolute top-8 start-0 z-30 w-44 rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-lg p-1 space-y-0.5">
                      {CLICKUP_STATUSES.map((s) => (
                        <button
                          key={s.key}
                          type="button"
                          onClick={() => void handleSetStatus(s.key)}
                          className={`w-full h-7 px-2 rounded-lg text-[11px] font-bold flex items-center justify-between gap-2 cursor-pointer ${
                            status === s.key
                              ? 'bg-[var(--cu-accent-soft)]'
                              : 'hover:bg-[var(--cu-bg-surface-hover)]'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-sm"
                              style={{ backgroundColor: s.color }}
                            />
                            <span>{s.labelAr}</span>
                          </span>
                          {status === s.key && <Check className="w-3 h-3" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Priority */}
              <div className="flex items-center gap-3 min-h-[30px]">
                <span className="w-24 text-[var(--cu-text-muted)] font-semibold shrink-0 flex items-center gap-1.5">
                  <Flag className="w-3.5 h-3.5" style={{ color: currentPriorityMeta.color }} />
                  <span>Priority</span>
                </span>
                <div className="flex-1 max-w-[180px]">
                  {readOnly ? (
                    <span className="h-7 px-2.5 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-xs font-semibold inline-flex items-center">
                      {currentPriorityMeta.labelAr}
                    </span>
                  ) : (
                    <FormSelectPicker
                      value={task.priority || 'medium'}
                      onChange={(val) =>
                        void patchAndLog(
                          { priority: val as TaskPriority },
                          `Changed priority to ${val}`
                        )
                      }
                      options={priorityOptions}
                    />
                  )}
                </div>
              </div>

              {/* Dates */}
              <div className="flex items-center gap-3 min-h-[30px]">
                <span className="w-24 text-[var(--cu-text-muted)] font-semibold shrink-0 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Dates</span>
                </span>
                <div className="flex items-center gap-1.5 flex-wrap flex-1 min-w-0">
                  <div className="w-[126px]">
                    <DatePicker
                      value={task.startDate || null}
                      onChange={(next) =>
                        void patchAndLog(
                          { startDate: next || undefined },
                          next ? `Set start date to ${next}` : 'Cleared start date'
                        )
                      }
                      placeholder="Start"
                      showExpiryPresets={false}
                      disabled={readOnly}
                      ariaLabel="Start date"
                    />
                  </div>
                  <span className="text-[var(--cu-text-muted)]">→</span>
                  <div className="w-[126px]">
                    <DatePicker
                      value={task.dueDate || null}
                      onChange={(next) =>
                        void patchAndLog(
                          { dueDate: next || undefined },
                          next ? `Set due date to ${next}` : 'Cleared due date'
                        )
                      }
                      placeholder="Due"
                      showExpiryPresets={false}
                      disabled={readOnly}
                      ariaLabel="Due date"
                    />
                  </div>
                </div>
              </div>

              {/* Tags */}
              <div className="flex items-start gap-3 min-h-[30px]">
                <span className="w-24 pt-1 text-[var(--cu-text-muted)] font-semibold shrink-0 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" />
                  <span>Tags</span>
                </span>
                <div className="flex-1 flex flex-wrap items-center gap-1">
                  {currentTags.map((t) => (
                    <span
                      key={t}
                      className="h-6 px-2 rounded-full bg-[var(--cu-bg-surface)] border border-[var(--cu-border)] text-[10.5px] font-semibold inline-flex items-center gap-1"
                    >
                      <span dir="auto">#{t}</span>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(t)}
                          className="text-[var(--cu-text-muted)] hover:text-red-500 cursor-pointer"
                          aria-label={`Remove tag ${t}`}
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </span>
                  ))}
                  {!readOnly && (
                    <Input
                      dir="auto"
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          handleAddTag();
                        }
                      }}
                      placeholder="+ Tag"
                      className="h-6 w-20 px-2 text-[10.5px] rounded-full bg-transparent border-dashed border-[var(--cu-border-strong)]"
                    />
                  )}
                </div>
              </div>

              {/* Track Time */}
              <div className="flex items-center gap-3 min-h-[30px]">
                <span className="w-24 text-[var(--cu-text-muted)] font-semibold shrink-0 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Track time</span>
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => void onToggleFocus(task.id)}
                    className={`h-7 px-2.5 rounded-full text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isFocused
                        ? 'bg-emerald-500 text-white'
                        : 'bg-[var(--cu-bg-surface)] border border-[var(--cu-border-strong)] hover:bg-[var(--cu-bg-surface-hover)]'
                    }`}
                  >
                    {isFocused ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{isFocused ? formatElapsedTimer(elapsedSeconds) : 'Start'}</span>
                  </button>
                  {liveTotalMins > 0 && (
                    <span className="font-mono text-[11px] font-semibold text-[var(--cu-text-secondary)]">
                      {formatMinutesCompact(liveTotalMins)}
                      {billable > 0 && rateInfo ? ` • ${formatCurrencyCompact(billable, rateInfo.currency)}` : ''}
                    </span>
                  )}
                  {!readOnly && (
                    <Input
                      type="number"
                      min={0}
                      value={estimateDraft}
                      onChange={(e) => setEstimateDraft(e.target.value)}
                      onBlur={handleSaveEstimate}
                      placeholder="est m"
                      className="h-6 w-16 px-1.5 text-[10.5px] font-mono bg-[var(--cu-bg-input)] border-[var(--cu-border)]"
                      title="Estimated minutes"
                    />
                  )}
                </div>
              </div>

              {/* Space / List Location */}
              <div className="flex items-center gap-3 min-h-[30px]">
                <span className="w-24 text-[var(--cu-text-muted)] font-semibold shrink-0 flex items-center gap-1.5">
                  <List className="w-3.5 h-3.5" />
                  <span>Location</span>
                </span>
                <div className="flex items-center gap-1.5 flex-1 min-w-0">
                  {readOnly ? (
                    <span className="text-xs font-semibold text-[var(--cu-text-secondary)] truncate">
                      {[workstream?.name, project?.title].filter(Boolean).join(' / ') || 'Unassigned'}
                    </span>
                  ) : (
                    <>
                      <div className="flex-1 min-w-[100px]">
                        <FormSelectPicker
                          value={task.workstreamId || ''}
                          onChange={(val) =>
                            void patchAndLog(
                              { workstreamId: val || undefined },
                              val ? `Moved to Space` : 'Cleared Space'
                            )
                          }
                          options={workstreamOptions}
                          emptyLabel="No Space"
                        />
                      </div>
                      <div className="flex-1 min-w-[100px]">
                        <FormSelectPicker
                          value={task.projectId || ''}
                          onChange={(val) =>
                            void patchAndLog(
                              {
                                projectId: val || undefined,
                                sourceType: val ? 'project' : 'manual',
                              },
                              val ? `Moved to List` : 'Cleared List'
                            )
                          }
                          options={projectOptions}
                          emptyLabel="No List"
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Blocking / Blocked By Alert Strip */}
            {(blockingTasks.length > 0 || blockedByTasks.length > 0) && (
              <div className="py-2.5 border-y border-[var(--cu-border)] space-y-1.5">
                {blockingTasks.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="w-24 text-red-500 font-bold flex items-center gap-1 shrink-0">
                      <Ban className="w-3.5 h-3.5" />
                      <span>Blocking</span>
                    </span>
                    {blockingTasks.map((bt) => (
                      <button
                        key={bt.id}
                        type="button"
                        onClick={() => onSelectTask?.(bt.id)}
                        className="h-6 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: CLICKUP_STATUS_MAP[normalizeTaskStatus(bt)].color }}
                        />
                        <span dir="auto" className="truncate max-w-[180px]">{bt.title}</span>
                      </button>
                    ))}
                  </div>
                )}
                {blockedByTasks.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="w-24 text-amber-500 font-bold flex items-center gap-1 shrink-0">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Waiting on</span>
                    </span>
                    {blockedByTasks.map((bt) => (
                      <button
                        key={bt.id}
                        type="button"
                        onClick={() => onSelectTask?.(bt.id)}
                        className="h-6 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: CLICKUP_STATUS_MAP[normalizeTaskStatus(bt)].color }}
                        />
                        <span dir="auto" className="truncate max-w-[180px]">{bt.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Description */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-[var(--cu-text-muted)] uppercase tracking-wide">
                Description
              </label>
              <Textarea
                dir="auto"
                readOnly={readOnly}
                rows={4}
                value={descDraft}
                onChange={(e) => setDescDraft(e.target.value)}
                onBlur={handleSaveDesc}
                placeholder="Add description, links, or acceptance criteria..."
                className="p-3 rounded-xl border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-xs leading-relaxed resize-y"
              />
            </div>

            {/* Subtasks */}
            <div className="space-y-2.5 pt-2 border-t border-[var(--cu-border)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold flex items-center gap-1.5">
                  <ListTree className="w-3.5 h-3.5 text-[#7b68ee]" />
                  <span>Subtasks</span>
                  <span className="text-[11px] font-mono text-[var(--cu-text-muted)]">
                    {subStats.completed}/{subStats.total}
                  </span>
                </span>
                {subStats.total > 0 && (
                  <div className="w-28 h-1.5 rounded-full bg-[var(--cu-border)] overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${subStats.percent}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1">
                {(task.subtasks ?? []).map((st) => (
                  <div
                    key={st.id}
                    className="group h-8 px-2 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => void onToggleSubtask(task.id, st.id)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer disabled:cursor-default"
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          st.isCompleted
                            ? 'bg-emerald-500 border-emerald-500 text-white'
                            : 'border-[var(--cu-border-strong)]'
                        }`}
                      >
                        {st.isCompleted && <Check className="w-3 h-3" />}
                      </span>
                      <span
                        dir="auto"
                        className={`text-xs truncate ${
                          st.isCompleted ? 'line-through text-[var(--cu-text-muted)]' : ''
                        }`}
                      >
                        {st.title}
                      </span>
                    </button>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => void onDeleteSubtask(task.id, st.id)}
                        className="opacity-0 group-hover:opacity-100 w-5 h-5 rounded flex items-center justify-center text-[var(--cu-text-muted)] hover:text-red-500 cursor-pointer"
                        aria-label="Delete subtask"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {!readOnly && (
                <div className="flex items-center gap-1.5">
                  <Input
                    dir="auto"
                    value={subtaskInput}
                    onChange={(e) => setSubtaskInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        void handleAddSubtask();
                      }
                    }}
                    placeholder="+ Add subtask..."
                    className="h-8 text-xs bg-[var(--cu-bg-input)] border-[var(--cu-border-strong)] flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddSubtask()}
                    disabled={!subtaskInput.trim()}
                    className="h-8 px-3 rounded-lg border border-[var(--cu-border-strong)] hover:bg-[var(--cu-bg-surface-hover)] text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              )}
            </div>

            {/* Dependencies */}
            <div className="space-y-2 pt-2 border-t border-[var(--cu-border)]">
              <span className="text-xs font-extrabold flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
                <span>Dependencies</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {blockedByTasks.map((bt) => (
                  <span
                    key={bt.id}
                    className="h-6 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[11px] font-semibold inline-flex items-center gap-1.5"
                  >
                    <span dir="auto" className="truncate max-w-[180px]">{bt.title}</span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => toggleDependency(bt.id)}
                        className="text-[var(--cu-text-muted)] hover:text-red-500 cursor-pointer"
                        aria-label="Remove dependency"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
              {!readOnly && depOptions.length > 0 && (
                <div className="max-w-xs">
                  <FormSelectPicker
                    value=""
                    onChange={(val) => {
                      if (val) toggleDependency(val);
                    }}
                    options={depOptions}
                    emptyLabel="+ Add dependency (waiting on)"
                  />
                </div>
              )}
            </div>

            {/* In Sidebar mode, render activity panel below */}
            {isSideLayout && (
              <div className="pt-3 border-t border-[var(--cu-border)] -mx-4 px-0">
                <div className="h-[360px] flex flex-col">{activityPanel}</div>
              </div>
            )}
          </div>

          {/* Right Column Activity Panel (Modal & Fullscreen only) */}
          {!isSideLayout && (
            <div className="w-full md:w-[340px] lg:w-[370px] shrink-0 border-t md:border-t-0 md:border-s border-[var(--cu-border)] flex flex-col h-[280px] md:h-full">
              {activityPanel}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
