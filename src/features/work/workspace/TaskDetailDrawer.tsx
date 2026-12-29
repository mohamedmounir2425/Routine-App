import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  Check,
  Clock,
  Flag,
  GitBranch,
  Hourglass,
  ListTree,
  Pause,
  Play,
  Plus,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { DatePicker } from '../../../components/ui/date-picker';
import { FormSelectPicker } from '../../../components/ui/form-primitives';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import type {
  LifeProject,
  LifeTask,
  TaskPriority,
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
  buildProjectMap,
  buildWorkstreamMap,
  getSubtaskStats,
  getTaskTrackedMinutes,
  resolveTaskWorkstreamId,
} from './workWorkspaceEngine';

interface TaskDetailDrawerProps {
  dir?: 'ltr' | 'rtl';
  task: LifeTask | null;
  allTasks: LifeTask[];
  projects: LifeProject[];
  workstreams: Workstream[];
  focusedTaskId: string | null;
  elapsedSeconds: number;
  onClose: () => void;
  onPatchTask: (taskId: string, patch: Partial<LifeTask>, promptWaiting?: boolean) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onToggleFocus: (taskId: string) => Promise<void>;
  onAddSubtask: (taskId: string, title: string) => Promise<void>;
  onToggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  onDeleteSubtask: (taskId: string, subtaskId: string) => Promise<void>;
}

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({
  dir = 'ltr',
  task,
  allTasks,
  projects,
  workstreams,
  focusedTaskId,
  elapsedSeconds,
  onClose,
  onPatchTask,
  onDeleteTask,
  onToggleFocus,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
}) => {
  const [titleDraft, setTitleDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [subtaskInput, setSubtaskInput] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [activeTab, setActiveTab] = useState<'sessions' | 'waiting'>('sessions');
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);

  // Waiting context drafts
  const [waitingOn, setWaitingOn] = useState('');
  const [waitingReason, setWaitingReason] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');

  useEffect(() => {
    if (!task) return;
    setTitleDraft(task.title);
    setDescDraft(task.description || '');
    setTagDraft('');
    setWaitingOn(task.waitingContext?.waitingOn || '');
    setWaitingReason(task.waitingContext?.waitingReason || '');
    setFollowUpDate(task.waitingContext?.followUpDate || '');
    setStatusMenuOpen(false);
    if (normalizeTaskStatus(task) === 'WAITING') setActiveTab('waiting');
  }, [task]);

  useEffect(() => {
    if (!task) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [task, onClose]);

  const projectMap = useMemo(() => buildProjectMap(projects), [projects]);
  const workstreamMap = useMemo(() => buildWorkstreamMap(workstreams), [workstreams]);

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
      .slice(0, 40)
      .map((t) => ({ value: t.id, label: t.title }));
  }, [allTasks, task]);

  if (!task || typeof document === 'undefined') return null;

  const status = normalizeTaskStatus(task);
  const statusMeta = CLICKUP_STATUS_MAP[status];
  const isDone = status === 'DONE';
  const isFocused = focusedTaskId === task.id;
  const project = task.projectId ? projectMap.get(task.projectId) : undefined;
  const wsId = resolveTaskWorkstreamId(task, projectMap);
  const workstream = wsId ? workstreamMap.get(wsId) : undefined;
  const subStats = getSubtaskStats(task);
  const trackedMins = getTaskTrackedMinutes(task);
  const liveTotalMins = isFocused ? trackedMins + Math.round(elapsedSeconds / 60) : trackedMins;
  const rateInfo = getEffectiveHourlyRate(task, projectMap, workstreamMap);
  const billable = rateInfo ? computeBillableAmount(liveTotalMins, rateInfo.rate) : 0;

  const currentDeps = task.dependsOnTaskIds ?? [];
  const currentTags = task.tags ?? [];

  const handleSaveTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== task.title) {
      void onPatchTask(task.id, { title: trimmed });
    } else {
      setTitleDraft(task.title);
    }
  };

  const handleSaveDesc = () => {
    const next = descDraft.trim() || undefined;
    if (next !== task.description) {
      void onPatchTask(task.id, { description: next });
    }
  };

  const handleAddSubtask = async () => {
    const trimmed = subtaskInput.trim();
    if (!trimmed) return;
    setSubtaskInput('');
    await onAddSubtask(task.id, trimmed);
  };

  const handleAddTag = () => {
    const trimmed = tagDraft.trim().replace(/^#/, '');
    if (!trimmed) return;
    setTagDraft('');
    if (currentTags.some((t) => t.toLowerCase() === trimmed.toLowerCase())) return;
    void onPatchTask(task.id, { tags: [...currentTags, trimmed] });
  };

  const handleRemoveTag = (tagToRemove: string) => {
    const next = currentTags.filter((t) => t !== tagToRemove);
    void onPatchTask(task.id, { tags: next.length > 0 ? next : undefined });
  };

  const toggleDependency = (depId: string) => {
    const next = currentDeps.includes(depId)
      ? currentDeps.filter((id) => id !== depId)
      : [...currentDeps, depId];
    void onPatchTask(task.id, { dependsOnTaskIds: next });
  };

  const handleSaveWaiting = () => {
    void onPatchTask(task.id, {
      status: 'WAITING',
      isCompleted: false,
      waitingContext: {
        waitingOn: waitingOn.trim() || undefined,
        waitingReason: waitingReason.trim() || undefined,
        followUpDate: followUpDate || undefined,
        blockedSince: task.waitingContext?.blockedSince || new Date().toISOString(),
      },
    });
  };

  const handleClearWaiting = () => {
    setWaitingOn('');
    setWaitingReason('');
    setFollowUpDate('');
    void onPatchTask(task.id, {
      status: 'IN_PROGRESS',
      isCompleted: false,
      waitingContext: undefined,
    });
  };

  const handleDelete = async () => {
    if (!window.confirm('هل أنت متأكد من حذف هذه المهمة؟')) return;
    await onDeleteTask(task.id);
    onClose();
  };

  return createPortal(
    <div
      dir={dir}
      className="fixed inset-0 z-[var(--z-modal)] flex justify-end bg-black/50 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full sm:w-[560px] max-w-full h-full flex flex-col bg-[var(--cu-bg-surface)] border-s border-[var(--cu-border-strong)] text-[var(--cu-text-primary)] shadow-2xl overflow-hidden"
        onClick={(e) => {
          e.stopPropagation();
          if (statusMenuOpen) setStatusMenuOpen(false);
        }}
      >
        {/* Top Bar */}
        <div className="h-11 px-4 flex items-center justify-between gap-2 border-b border-[var(--cu-border)] bg-[var(--cu-bg-sidebar)] shrink-0">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--cu-text-muted)] min-w-0">
            {workstream ? (
              <span className="flex items-center gap-1 truncate font-semibold text-[var(--cu-text-secondary)]">
                <span
                  className="w-3.5 h-3.5 rounded text-[9px] flex items-center justify-center text-white shrink-0"
                  style={{ backgroundColor: workstream.color }}
                >
                  {workstream.icon || workstream.name.slice(0, 1)}
                </span>
                <span dir="auto" className="truncate">{workstream.name}</span>
              </span>
            ) : (
              <span>العمل</span>
            )}
            <span>/</span>
            <span dir="auto" className="truncate font-semibold text-[var(--cu-text-primary)]">
              {project ? project.title : 'مهمة عامة'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void onPatchTask(task.id, { isFavorite: !task.isFavorite })}
              aria-label={task.isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
              aria-pressed={Boolean(task.isFavorite)}
              className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                task.isFavorite
                  ? 'bg-amber-500/15 text-amber-500'
                  : 'text-[var(--cu-text-muted)] hover:text-amber-500 hover:bg-[var(--cu-bg-surface-hover)]'
              }`}
              title={task.isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
            >
              <Star className={`w-3.5 h-3.5 ${task.isFavorite ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => void onToggleFocus(task.id)}
              className={`h-7 px-2.5 rounded-md text-[11px] font-mono font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                isFocused
                  ? 'bg-[var(--cu-status-done)] text-white'
                  : 'border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-primary)] hover:border-[var(--cu-status-done)]'
              }`}
            >
              {isFocused ? (
                <>
                  <Pause className="w-3 h-3" />
                  <span className="tabular-nums">{formatElapsedTimer(elapsedSeconds)}</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3" />
                  <span>تركيز</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleDelete()}
              className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
              title="حذف المهمة"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
              title="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Status Pill + Complete button */}
          <div className="flex items-center justify-between gap-2">
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setStatusMenuOpen((v) => !v)}
                className="h-7 px-3 rounded-[5px] text-[11px] font-extrabold text-white flex items-center gap-2 cursor-pointer shadow-sm"
                style={{ backgroundColor: statusMeta.color }}
              >
                <span>{statusMeta.labelAr}</span>
                <span className="opacity-80 text-[10px]">▾</span>
              </button>

              {statusMenuOpen && (
                <div className="absolute top-8 start-0 z-[var(--z-popover)] w-44 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] shadow-[var(--cu-shadow-popover)] p-1 space-y-0.5">
                  {CLICKUP_STATUSES.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => {
                        setStatusMenuOpen(false);
                        void onPatchTask(
                          task.id,
                          {
                            status: s.key,
                            isCompleted: s.key === 'DONE',
                            completedAt:
                              s.key === 'DONE'
                                ? task.completedAt || new Date().toISOString()
                                : undefined,
                          },
                          s.key === 'WAITING' && status !== 'WAITING'
                        );
                      }}
                      className="w-full h-7 px-2 rounded flex items-center gap-2 text-xs font-bold text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer text-start"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-[3px]"
                        style={{ backgroundColor: s.color }}
                      />
                      <span className="flex-1">{s.labelAr}</span>
                      {status === s.key && <Check className="w-3 h-3 opacity-70" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                void onPatchTask(task.id, {
                  status: isDone ? 'TODO' : 'DONE',
                  isCompleted: !isDone,
                  completedAt: isDone ? undefined : new Date().toISOString(),
                })
              }
              className={`h-7 px-2.5 rounded-md border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                isDone
                  ? 'border-[var(--cu-status-done)] bg-[var(--cu-status-done-soft)] text-[var(--cu-status-done)]'
                  : 'border-[var(--cu-border-strong)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-status-done)] hover:border-[var(--cu-status-done)]'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isDone ? 'مكتملة' : 'تحديد كمكتملة'}</span>
            </button>
          </div>

          {/* Inline Editable Title */}
          <Input
            dir="auto"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={handleSaveTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            className="w-full h-auto px-0 py-1 rounded-none bg-transparent border-0 border-b border-transparent focus-visible:border-[var(--cu-accent)] focus-visible:ring-0 text-lg font-extrabold text-[var(--cu-text-primary)]"
          />

          {/* 2-Column ClickUp Properties Grid */}
          <div className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)]/50 p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {/* Workstream */}
            <div className="space-y-1">
              <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                المساحة (Workstream)
              </span>
              <FormSelectPicker
                value={task.workstreamId || ''}
                onChange={(val) =>
                  void onPatchTask(task.id, { workstreamId: val || undefined })
                }
                options={workstreamOptions}
                emptyLabel="حسب المشروع / بدون"
                title="اختر المساحة"
                ariaLabel="اختر المساحة"
                className="min-h-8 h-8 py-0 px-2 rounded-md border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] text-[var(--cu-text-primary)]"
              />
            </div>

            {/* Project */}
            <div className="space-y-1">
              <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                المشروع (List)
              </span>
              <FormSelectPicker
                value={task.projectId || ''}
                onChange={(val) =>
                  void onPatchTask(task.id, {
                    projectId: val || undefined,
                    sourceType: val ? 'project' : 'manual',
                  })
                }
                options={projectOptions}
                emptyLabel="بدون مشروع"
                title="اختر المشروع"
                ariaLabel="اختر المشروع"
                className="min-h-8 h-8 py-0 px-2 rounded-md border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] text-[var(--cu-text-primary)]"
              />
            </div>

            {/* Priority */}
            <div className="space-y-1 sm:col-span-2">
              <span className="flex items-center gap-1 text-[10px] font-bold text-[var(--cu-text-muted)]">
                <Flag className="w-3 h-3" />
                <span>الأولوية</span>
              </span>
              <div className="flex items-center gap-1.5">
                {CLICKUP_PRIORITIES.map((p) => {
                  const active = (task.priority || 'medium') === p.key;
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => void onPatchTask(task.id, { priority: p.key as TaskPriority })}
                      className={`h-7 px-2.5 rounded border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                        active
                          ? 'border-transparent text-[var(--cu-text-primary)]'
                          : 'border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
                      }`}
                      style={active ? { backgroundColor: p.softBg } : undefined}
                    >
                      <Flag className="w-3 h-3" style={{ color: p.color, fill: p.color }} />
                      <span>{p.labelAr}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dates */}
            <div className="space-y-1 sm:col-span-2">
              <span className="flex items-center gap-1 text-[10px] font-bold text-[var(--cu-text-muted)]">
                <Calendar className="w-3 h-3" />
                <span>تاريخ البداية</span>
              </span>
              <DatePicker
                value={task.startDate || null}
                onChange={(next) =>
                  void onPatchTask(task.id, { startDate: next || undefined })
                }
                placeholder="بدون تاريخ بداية"
                showExpiryPresets={false}
                ariaLabel="تاريخ البداية"
                className="h-8 text-[11px] rounded-md"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <span className="flex items-center gap-1 text-[10px] font-bold text-[var(--cu-text-muted)]">
                <Calendar className="w-3 h-3" />
                <span>تاريخ التسليم</span>
              </span>
              <DatePicker
                value={task.dueDate || null}
                onChange={(next) =>
                  void onPatchTask(task.id, { dueDate: next || undefined })
                }
                placeholder="بدون تاريخ تسليم"
                presetContext="schedule"
                ariaLabel="تاريخ التسليم"
                className="h-8 text-[11px] rounded-md"
              />
            </div>

            {/* Time Estimate / Tracked / Billable */}
            <div className="space-y-1">
              <span className="flex items-center gap-1 text-[10px] font-bold text-[var(--cu-text-muted)]">
                <Clock className="w-3 h-3" />
                <span>الوقت المتوقع (دقائق)</span>
              </span>
              <Input
                type="number"
                min={0}
                value={task.estimatedMinutes ?? ''}
                onChange={(e) => {
                  const val = e.target.value.trim();
                  const num = val ? Math.max(0, Math.round(Number(val))) : undefined;
                  void onPatchTask(task.id, {
                    estimatedMinutes: num && Number.isFinite(num) ? num : undefined,
                  });
                }}
                placeholder="مثال: 60"
                className="h-8 px-2 py-0 rounded-md border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-[11px] font-mono text-[var(--cu-text-primary)]"
              />
            </div>

            <div className="space-y-1">
              <span className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                الوقت المسجل / القيمة
              </span>
              <div className="h-8 px-2 rounded-md border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] flex items-center justify-between text-[11px] font-mono">
                <span className="font-bold text-[var(--cu-text-primary)]">
                  {formatMinutesCompact(liveTotalMins)}
                </span>
                {billable > 0 && rateInfo && (
                  <span className="text-[var(--cu-status-done)] font-bold">
                    {formatCurrencyCompact(billable, rateInfo.currency)}
                  </span>
                )}
              </div>
            </div>

            {/* Tags */}
            <div className="space-y-1.5 sm:col-span-2 pt-1 border-t border-[var(--cu-border)]">
              <span className="flex items-center gap-1 text-[10px] font-bold text-[var(--cu-text-muted)]">
                <Tag className="w-3 h-3" />
                <span>الوسوم (Tags)</span>
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {currentTags.map((tag) => (
                  <span
                    key={tag}
                    dir="auto"
                    className="h-6 px-2 rounded-full bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-[10px] font-bold inline-flex items-center gap-1"
                  >
                    <span>#{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="hover:text-red-400 cursor-pointer"
                      aria-label={`إزالة الوسم ${tag}`}
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ))}
                <div className="flex items-center gap-1 min-w-[140px] flex-1">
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
                    placeholder="+ إضافة وسم (Enter)"
                    className="h-6 px-2 py-0 rounded-md border-dashed border-[var(--cu-border-strong)] bg-transparent text-[10px] text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)]"
                  />
                </div>
              </div>
            </div>

            {/* Dependencies */}
            <div className="space-y-1.5 sm:col-span-2 pt-1 border-t border-[var(--cu-border)]">
              <span className="flex items-center gap-1 text-[10px] font-bold text-[var(--cu-text-muted)]">
                <GitBranch className="w-3 h-3" />
                <span>تعتمد على مهام (Dependencies)</span>
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {currentDeps.map((depId) => {
                  const dep = allTasks.find((t) => t.id === depId);
                  if (!dep) return null;
                  const depStatus = CLICKUP_STATUS_MAP[normalizeTaskStatus(dep)];
                  return (
                    <button
                      key={depId}
                      type="button"
                      onClick={() => toggleDependency(depId)}
                      className="h-6 px-2 rounded border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] text-[10px] font-semibold flex items-center gap-1.5 cursor-pointer hover:border-red-400/60"
                      title="انقر لإزالة الاعتمادية"
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: depStatus.color }}
                      />
                      <span dir="auto" className="truncate max-w-[180px]">{dep.title}</span>
                      <X className="w-2.5 h-2.5 opacity-60" />
                    </button>
                  );
                })}
                {depOptions.length > 0 && (
                  <FormSelectPicker
                    value=""
                    onChange={(val) => {
                      if (val) toggleDependency(val);
                    }}
                    options={depOptions}
                    placeholder="+ ربط بمهمة"
                    title="ربط بمهمة سابقة"
                    ariaLabel="ربط بمهمة سابقة"
                    className="min-h-6 h-6 py-0 px-2 rounded border-dashed border-[var(--cu-border-strong)] bg-transparent text-[10px] w-auto min-w-[110px] text-[var(--cu-text-secondary)]"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold text-[var(--cu-text-secondary)]">
              الوصف
            </label>
            <Textarea
              dir="auto"
              value={descDraft}
              onChange={(e) => setDescDraft(e.target.value)}
              onBlur={handleSaveDesc}
              rows={3}
              placeholder="أضف تفاصيل أو ملاحظات أو روابط للمهمة..."
              className="p-2.5 rounded-lg border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] resize-y min-h-[76px]"
            />
          </div>

          {/* Subtasks */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--cu-text-secondary)]">
                <ListTree className="w-3.5 h-3.5" />
                <span>المهام الفرعية (Subtasks)</span>
              </span>
              {subStats.total > 0 && (
                <span className="text-[10px] font-mono text-[var(--cu-text-muted)]">
                  {subStats.completed}/{subStats.total} ({subStats.percent}%)
                </span>
              )}
            </div>

            {subStats.total > 0 && (
              <div className="h-1.5 w-full rounded-full bg-[var(--cu-bg-app)] overflow-hidden">
                <div
                  className="h-full bg-[var(--cu-status-done)] transition-all duration-300"
                  style={{ width: `${subStats.percent}%` }}
                />
              </div>
            )}

            <div className="rounded-lg border border-[var(--cu-border)] divide-y divide-[var(--cu-border)] bg-[var(--cu-bg-app)]/40">
              {(task.subtasks ?? []).map((st) => (
                <div
                  key={st.id}
                  className="group/sub h-8 px-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => void onToggleSubtask(task.id, st.id)}
                      className={`w-4 h-4 rounded-[3px] border flex items-center justify-center shrink-0 cursor-pointer ${
                        st.isCompleted
                          ? 'bg-[var(--cu-status-done)] border-[var(--cu-status-done)] text-white'
                          : 'border-[var(--cu-border-strong)] hover:border-[var(--cu-accent)]'
                      }`}
                    >
                      {st.isCompleted && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </button>
                    <span
                      dir="auto"
                      className={`text-xs truncate ${
                        st.isCompleted
                          ? 'line-through text-[var(--cu-text-muted)]'
                          : 'text-[var(--cu-text-primary)]'
                      }`}
                    >
                      {st.title}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteSubtask(task.id, st.id)}
                    className="w-5 h-5 rounded opacity-0 group-hover/sub:opacity-100 flex items-center justify-center text-[var(--cu-text-muted)] hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
              <div className="h-8 px-2.5 flex items-center gap-2">
                <Plus className="w-3.5 h-3.5 text-[var(--cu-text-muted)] shrink-0" />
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
                  placeholder="أضف مهمة فرعية واضغط Enter..."
                  className="flex-1 h-7 px-0 py-0 border-0 bg-transparent text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus-visible:ring-0"
                />
              </div>
            </div>
          </div>

          {/* Bottom Tabs: Focus Sessions | Waiting Context */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-1 border-b border-[var(--cu-border)]">
              <button
                type="button"
                onClick={() => setActiveTab('sessions')}
                className={`relative h-8 px-3 text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'sessions'
                    ? 'text-[var(--cu-accent)]'
                    : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>جلسات التركيز ({task.focusSessions?.length ?? 0})</span>
                {activeTab === 'sessions' && (
                  <span className="absolute bottom-0 inset-x-1 h-[2px] bg-[var(--cu-accent)]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('waiting')}
                className={`relative h-8 px-3 text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'waiting'
                    ? 'text-[var(--cu-status-waiting)]'
                    : 'text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)]'
                }`}
              >
                <Hourglass className="w-3.5 h-3.5" />
                <span>سياق الانتظار</span>
                {activeTab === 'waiting' && (
                  <span className="absolute bottom-0 inset-x-1 h-[2px] bg-[var(--cu-status-waiting)]" />
                )}
              </button>
            </div>

            {activeTab === 'sessions' ? (
              <div className="space-y-1.5">
                {(task.focusSessions ?? []).length === 0 ? (
                  <p className="text-[11px] text-[var(--cu-text-muted)] py-2">
                    لم يتم تسجيل جلسات تركيز لهذه المهمة بعد. اضغط «تركيز» بالأعلى للبدء.
                  </p>
                ) : (
                  [...(task.focusSessions ?? [])].reverse().map((s) => (
                    <div
                      key={s.id}
                      className="h-8 px-2.5 rounded border border-[var(--cu-border)] bg-[var(--cu-bg-app)]/50 flex items-center justify-between text-[11px] font-mono"
                    >
                      <span className="text-[var(--cu-text-secondary)]">
                        {new Date(s.startedAt).toLocaleString('ar-EG', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span className="font-bold text-[var(--cu-status-done)]">
                        {formatMinutesCompact(s.durationMinutes)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="space-y-2.5 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)]/40 p-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                    مستني مين؟
                  </label>
                  <Input
                    dir="auto"
                    value={waitingOn}
                    onChange={(e) => setWaitingOn(e.target.value)}
                    placeholder="شخص / فريق / جهة"
                    className="h-8 px-2.5 py-0 rounded-md border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                    السبب
                  </label>
                  <Input
                    dir="auto"
                    value={waitingReason}
                    onChange={(e) => setWaitingReason(e.target.value)}
                    placeholder="تفاصيل الانتظار"
                    className="h-8 px-2.5 py-0 rounded-md border-[var(--cu-border)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-[var(--cu-text-muted)]">
                    تاريخ المتابعة
                  </label>
                  <DatePicker
                    value={followUpDate || null}
                    onChange={(next) => setFollowUpDate(next ?? '')}
                    placeholder="بدون تاريخ متابعة"
                    presetContext="schedule"
                    ariaLabel="تاريخ المتابعة"
                    className="h-8 text-xs rounded-md"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  {status === 'WAITING' && (
                    <button
                      type="button"
                      onClick={handleClearWaiting}
                      className="h-7 px-2.5 rounded border border-[var(--cu-border)] text-[11px] font-semibold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer"
                    >
                      إلغاء الانتظار
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveWaiting}
                    className="h-7 px-3 rounded bg-[var(--cu-status-waiting)] text-white text-[11px] font-bold cursor-pointer"
                  >
                    حفظ كـ في الانتظار
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
