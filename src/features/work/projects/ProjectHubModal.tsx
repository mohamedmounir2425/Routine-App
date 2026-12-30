import React, { useCallback, useEffect, useState } from 'react';
import { appFeedback } from '../../../shared/ui/appFeedback';
import {
  Plus,
  ExternalLink,
  GitBranch,
  Terminal,
  ShieldAlert,
  Calendar,
  Clock,
  Check,
  Folder,
  FileText,
  AlertCircle,
  Edit3,
  Copy,
  Zap,
} from 'lucide-react';
import { LifeProject, LifeTask, TaskPriority } from '../../../types';
import { getTasksByProject, saveTask, toggleTaskCompletion } from '../../../db/taskQueries';
import { sounds } from '../../../utils/audio';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { Input } from '../../../components/ui/input';
import { DatePicker } from '../../../components/ui/date-picker';
import { WorkCompactSelect } from '../workspace/WorkCompactSelect';
import { WorkDurationPicker } from '../workspace/WorkDurationPicker';
import { WorkRichTextView } from '../workspace/WorkRichTextView';

interface ProjectHubModalProps {
  dir?: 'ltr' | 'rtl';
  isOpen: boolean;
  project: LifeProject | null;
  onClose: () => void;
  onEditProject?: (project: LifeProject) => void;
  onProjectUpdated?: () => void;
  onStartFocusTask?: (taskId: string) => void;
}

export const ProjectHubModal: React.FC<ProjectHubModalProps> = ({
  dir = 'ltr',
  isOpen,
  project,
  onClose,
  onEditProject,
  onProjectUpdated,
  onStartFocusTask,
}) => {
  const isRtl = dir === 'rtl';
  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);
  const [isCopiedCommand, setIsCopiedCommand] = useState(false);

  // Quick Add Task Form State
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskEstimatedMinutes, setTaskEstimatedMinutes] = useState<string>('');
  const [savingTask, setSavingTask] = useState(false);

  const loadProjectTasks = useCallback(async () => {
    if (!project) return;
    setIsLoadingTasks(true);
    try {
      const list = await getTasksByProject(project.id);
      setTasks(
        list.sort((a, b) => {
          if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        })
      );
    } catch (err) {
      console.error('Failed to load tasks for project hub:', err);
      appFeedback.error(isRtl ? 'تعذر تحميل مهام المشروع' : 'Failed to load project tasks');
    } finally {
      setIsLoadingTasks(false);
    }
  }, [project, isRtl]);

  useEffect(() => {
    if (isOpen && project) {
      void loadProjectTasks();
      setIsAddingTask(false);
      setTaskTitle('');
      setTaskDueDate('');
      setTaskPriority('medium');
      setTaskEstimatedMinutes('');
    }
  }, [isOpen, project, loadProjectTasks]);

  if (!isOpen || !project) return null;

  const handleCopyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setIsCopiedCommand(true);
      setTimeout(() => setIsCopiedCommand(false), 2000);
    } catch (e) {
      console.warn('Failed to copy command to clipboard', e);
      appFeedback.error(isRtl ? 'تعذر نسخ الأمر' : 'Failed to copy command');
    }
  };

  const handleToggleTask = async (taskId: string) => {
    sounds.playGoChime();
    try {
      await toggleTaskCompletion(taskId);
      await loadProjectTasks();
      onProjectUpdated?.();
    } catch (err) {
      console.error('Failed to toggle task completion:', err);
      appFeedback.error(isRtl ? 'تعذر تحديث حالة المهمة' : 'Failed to update task status');
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !project || savingTask) return;

    setSavingTask(true);
    try {
      const est = taskEstimatedMinutes.trim() ? parseInt(taskEstimatedMinutes.trim(), 10) : undefined;
      const newTask: LifeTask = {
        id: `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        spaceId: 'work',
        projectId: project.id,
        workstreamId: project.workstreamId,
        title: taskTitle.trim(),
        priority: taskPriority,
        status: 'TODO',
        isCompleted: false,
        dueDate: taskDueDate.trim() || undefined,
        estimatedMinutes: Number.isFinite(est) && (est as number) > 0 ? est : undefined,
        actualMinutes: 0,
        focusSessions: [],
        sourceType: 'project',
        sourceId: project.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await saveTask(newTask);
      setTaskTitle('');
      setTaskDueDate('');
      setTaskEstimatedMinutes('');
      setIsAddingTask(false);
      await loadProjectTasks();
      onProjectUpdated?.();
    } catch (err) {
      console.error('Failed to create task in project hub:', err);
      appFeedback.error(isRtl ? 'تعذر إنشاء المهمة' : 'Failed to create task');
    } finally {
      setSavingTask(false);
    }
  };

  const activeTasks = tasks.filter((t) => !t.isCompleted);
  const completedTasks = tasks.filter((t) => t.isCompleted);

  return (
    <ResponsiveOverlay
      open={isOpen}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      dir={dir}
      kind="details"
      title={
        <div className="flex items-center justify-between gap-2 pe-6">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <span
              className="w-3 h-3 rounded-sm bg-[var(--cu-accent)] shrink-0"
              style={project.color ? { backgroundColor: project.color } : undefined}
            />
            <span dir="auto" className="text-base sm:text-lg font-extrabold text-[var(--cu-text-primary)] truncate">
              {project.title}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 ${
                project.status === 'completed'
                  ? 'bg-success-soft text-success-text border-success-border'
                  : 'bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] border-[var(--cu-accent)]/30'
              }`}
            >
              {project.status === 'completed' ? 'مكتمل' : 'قيد التنفيذ'}
            </span>
            {project.requiresVpn && (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-warning-soft text-warning-text border border-warning-border flex items-center gap-1 shrink-0">
                <ShieldAlert className="w-3 h-3" />
                <span>يتطلب VPN</span>
              </span>
            )}
          </div>
          {onEditProject && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditProject(project);
              }}
              className="min-w-11 min-h-11 md:min-w-8 md:min-h-8 p-2 rounded-md text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              title="تعديل المشروع"
              aria-label="تعديل المشروع"
            >
              <Edit3 className="w-4 h-4" />
            </button>
          )}
        </div>
      }
      description={
        project.description ? (
          <span dir="auto" className="line-clamp-2 text-start block">
            {project.description}
          </span>
        ) : undefined
      }
      desktopClassName="max-w-2xl rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-lg"
      bodyClassName="py-4"
      footer={
        <div className="flex w-full items-center justify-between gap-3 text-xs">
          <span className="text-[var(--cu-text-muted)] font-mono text-[11px]">
            {project.steps?.length || 0} خطوات متسلسلة • {tasks.length} مهام
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 md:min-h-8 md:h-8 px-4 rounded-md bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] border border-[var(--cu-border-strong)] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] font-bold transition-colors cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      }
    >
      <div className="space-y-5 text-start">
        {/* Section 1: Developer Context Cards */}
        {project.repositoryUrl ||
        project.devUrl ||
        project.apiUrl ||
        project.branch ||
        project.runCommand ||
        project.setupNotes ? (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[var(--cu-text-muted)]">
              <span>بيئة التطوير والتشغيل (Dev Context)</span>
              {project.targetDate && (
                <span className="text-[11px] text-[var(--cu-accent)] flex items-center gap-1 font-mono">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>التسليم: {project.targetDate}</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {project.devUrl && (
                <a
                  href={project.devUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2.5 rounded-lg bg-[var(--cu-accent-soft)] border border-[var(--cu-accent)]/25 hover:opacity-90 flex items-center justify-between gap-2 text-[var(--cu-accent)] transition-all group min-w-0"
                >
                  <div className="flex items-center gap-2 truncate min-w-0">
                    <span className="text-base shrink-0">🌐</span>
                    <div className="truncate min-w-0">
                      <span className="text-[10px] text-[var(--cu-text-muted)] block">
                        بيئة العمل المحلية (Dev URL)
                      </span>
                      <span dir="ltr" className="font-mono text-xs font-bold truncate block">
                        {project.devUrl}
                      </span>
                    </div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover:opacity-100" />
                </a>
              )}

              {project.repositoryUrl && (
                <a
                  href={project.repositoryUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2.5 rounded-lg bg-[var(--cu-bg-app)] border border-[var(--cu-border)] hover:border-[var(--cu-border-strong)] flex items-center justify-between gap-2 text-[var(--cu-text-secondary)] transition-all group min-w-0"
                >
                  <div className="flex items-center gap-2 truncate min-w-0">
                    <span className="text-base shrink-0">🐙</span>
                    <div className="truncate min-w-0">
                      <span className="text-[10px] text-[var(--cu-text-muted)] block">
                        مستودع الكود (Repository)
                      </span>
                      <span dir="ltr" className="font-mono text-xs truncate block">
                        {project.repositoryUrl}
                      </span>
                    </div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover:opacity-100" />
                </a>
              )}

              {project.apiUrl && (
                <a
                  href={project.apiUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2.5 rounded-lg bg-[var(--cu-bg-app)] border border-[var(--cu-border)] hover:border-[var(--cu-border-strong)] flex items-center justify-between gap-2 text-[var(--cu-text-secondary)] transition-all group min-w-0"
                >
                  <div className="flex items-center gap-2 truncate min-w-0">
                    <Zap className="w-4 h-4 text-amber-500 shrink-0" />
                    <div className="truncate min-w-0">
                      <span className="text-[10px] text-[var(--cu-text-muted)] block">
                        توثيق الواجهة (API / Swagger)
                      </span>
                      <span dir="ltr" className="font-mono text-xs truncate block">
                        {project.apiUrl}
                      </span>
                    </div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover:opacity-100" />
                </a>
              )}

              {project.branch && (
                <div className="p-2.5 rounded-lg bg-[var(--cu-bg-app)] border border-[var(--cu-border)] flex items-center justify-between gap-2 text-[var(--cu-text-secondary)] min-w-0">
                  <div className="flex items-center gap-2 truncate min-w-0">
                    <GitBranch className="w-4 h-4 text-info-text shrink-0" />
                    <div className="truncate min-w-0">
                      <span className="text-[10px] text-[var(--cu-text-muted)] block">
                        الفرع الحالي (Branch)
                      </span>
                      <span dir="ltr" className="font-mono text-xs font-bold text-[var(--cu-text-primary)] truncate block">
                        {project.branch}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {project.runCommand && (
                <div className="sm:col-span-2 p-2.5 rounded-lg bg-[var(--cu-bg-app)] border border-[var(--cu-border)] flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 truncate flex-1 min-w-0">
                    <Terminal className="w-4 h-4 text-success-text shrink-0" />
                    <div className="truncate flex-1 min-w-0">
                      <span className="text-[10px] text-[var(--cu-text-muted)] block">
                        أمر التشغيل (Run Command)
                      </span>
                      <code dir="ltr" className="font-mono text-xs text-success-text font-bold select-all block truncate">
                        {project.runCommand}
                      </code>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyCommand(project.runCommand!)}
                    className="min-h-11 md:min-h-8 px-3 py-1.5 rounded-md bg-[var(--cu-bg-surface)] hover:bg-[var(--cu-bg-surface-hover)] border border-[var(--cu-border)] text-[11px] text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] flex items-center gap-1.5 transition-all shrink-0 cursor-pointer"
                    title="نسخ الأمر"
                  >
                    {isCopiedCommand ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-success-text" />
                        <span className="text-success-text font-bold">تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {project.setupNotes && (
                <div className="sm:col-span-2 p-3 rounded-lg bg-warning-soft border border-warning-border text-xs space-y-1">
                  <div className="flex items-center gap-1.5 text-warning-text font-bold text-[11px]">
                    <FileText className="w-3.5 h-3.5" />
                    <span>ملاحظات الإعداد والبيئة:</span>
                  </div>
                  <WorkRichTextView text={project.setupNotes} compact />
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="p-3.5 rounded-lg bg-[var(--cu-bg-app)] border border-[var(--cu-border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--cu-text-muted)]">
            <span>لم يتم إدخال إعدادات التطوير لهذا المشروع بعد.</span>
            {onEditProject && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditProject(project);
                }}
                className="min-h-11 md:min-h-8 text-[var(--cu-accent)] hover:opacity-80 font-bold text-xs cursor-pointer"
              >
                + إضافة إعدادات Dev
              </button>
            )}
          </div>
        )}

        {/* Section 2: Tasks List & Quick Add */}
        <div className="space-y-3 pt-3 border-t border-[var(--cu-border)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Folder className="w-4 h-4 text-[var(--cu-accent)] shrink-0" />
              <h3 className="text-sm font-bold text-[var(--cu-text-primary)]">
                مهام المشروع ({tasks.length})
              </h3>
            </div>

            {!isAddingTask && (
              <button
                type="button"
                onClick={() => setIsAddingTask(true)}
                className="min-h-11 md:min-h-8 flex items-center gap-1 px-3 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white font-bold text-xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>إضافة مهمة</span>
              </button>
            )}
          </div>

          {/* Inline Quick Add Task Form */}
          {isAddingTask && (
            <form
              onSubmit={handleCreateTask}
              className="p-3.5 rounded-lg bg-[var(--cu-accent-soft)] border border-[var(--cu-accent)]/30 space-y-3 animate-in fade-in duration-150"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--cu-text-primary)]">
                  إضافة مهمة جديدة للمشروع
                </span>
                <button
                  type="button"
                  onClick={() => setIsAddingTask(false)}
                  className="min-h-11 md:min-h-7 px-2 text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] text-xs cursor-pointer"
                >
                  إلغاء
                </button>
              </div>

              <Input
                type="text"
                required
                autoFocus
                dir="auto"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="عنوان المهمة (مثال: بناء نموذج المصادقة)..."
                className="w-full min-h-11 md:min-h-9 rounded-md bg-[var(--cu-bg-input)] border-[var(--cu-border-strong)] text-xs text-[var(--cu-text-primary)]"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="block text-[10px] font-bold text-[var(--cu-text-muted)] mb-1">
                    تاريخ الاستحقاق
                  </label>
                  <DatePicker
                    value={taskDueDate || null}
                    onChange={(next) => setTaskDueDate(next ?? '')}
                    placeholder="بدون تاريخ"
                    presetContext="schedule"
                    ariaLabel="تاريخ الاستحقاق"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-[var(--cu-text-muted)] mb-1">
                    الأولوية
                  </label>
                  <WorkCompactSelect
                    dir={dir}
                    variant="bordered"
                    searchable={false}
                    value={taskPriority}
                    onChange={(val) => setTaskPriority(val as TaskPriority)}
                    options={[
                      { value: 'low', label: 'منخفضة' },
                      { value: 'medium', label: 'متوسطة' },
                      { value: 'high', label: 'عالية' },
                    ]}
                    ariaLabel="الأولوية"
                    className="min-h-11 md:min-h-9 rounded-md bg-[var(--cu-bg-input)] border-[var(--cu-border-strong)] text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-[var(--cu-text-muted)] mb-1">
                    {isRtl ? 'الوقت المتوقع' : 'Time estimate'}
                  </label>
                  <WorkDurationPicker
                    dir={dir}
                    variant="bordered"
                    value={
                      taskEstimatedMinutes.trim() && Number(taskEstimatedMinutes) > 0
                        ? Number(taskEstimatedMinutes)
                        : undefined
                    }
                    onChange={(mins) => setTaskEstimatedMinutes(mins ? String(mins) : '')}
                    placeholder={isRtl ? 'مثال: 30 أو 1.5h' : 'e.g. 30 or 1.5h'}
                    className="w-full min-h-11 md:min-h-9"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsAddingTask(false)}
                  className="min-h-11 md:min-h-8 px-3 rounded-md text-xs text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] cursor-pointer"
                >
                  تراجع
                </button>
                <button
                  type="submit"
                  disabled={savingTask || !taskTitle.trim()}
                  className="min-h-11 md:min-h-8 px-4 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white font-bold text-xs transition-colors cursor-pointer disabled:opacity-45"
                >
                  {savingTask ? '...' : 'حفظ المهمة'}
                </button>
              </div>
            </form>
          )}

          {/* Task Items */}
          {isLoadingTasks ? (
            <div className="text-center py-6 text-xs text-[var(--cu-text-muted)]">
              جاري تحميل المهام...
            </div>
          ) : tasks.length === 0 ? (
            <div className="p-6 rounded-lg bg-[var(--cu-bg-app)] border border-[var(--cu-border)] text-center space-y-2">
              <AlertCircle className="w-8 h-8 text-[var(--cu-text-muted)] mx-auto" />
              <p className="text-xs text-[var(--cu-text-muted)]">
                لا توجد مهام مسجلة لهذا المشروع حتى الآن.
              </p>
              <button
                type="button"
                onClick={() => setIsAddingTask(true)}
                className="min-h-11 md:min-h-8 text-xs text-[var(--cu-accent)] font-bold hover:underline cursor-pointer"
              >
                أضف أول مهمة الآن
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {activeTasks.map((task) => (
                <div
                  key={task.id}
                  className="p-2.5 rounded-lg bg-[var(--cu-bg-app)] border border-[var(--cu-border)] hover:border-[var(--cu-border-strong)] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs transition-colors"
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => void handleToggleTask(task.id)}
                      className="min-w-11 min-h-11 md:min-w-6 md:min-h-6 flex items-center justify-center shrink-0 cursor-pointer"
                      title="إنجاز المهمة"
                      aria-label="إنجاز المهمة"
                    >
                      <span className="w-5 h-5 rounded-md border border-[var(--cu-border-strong)] hover:border-[var(--cu-accent)] block transition-colors" />
                    </button>
                    <span dir="auto" className="truncate text-[var(--cu-text-primary)] font-medium">
                      {task.title}
                    </span>
                    {task.priority === 'high' && (
                      <span className="px-1.5 py-0.5 rounded-md bg-danger-soft border border-danger-border text-danger-text text-[9px] font-bold shrink-0">
                        عالية
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 text-[var(--cu-text-muted)] text-[11px]">
                    {onStartFocusTask && (
                      <button
                        type="button"
                        onClick={() => {
                          onStartFocusTask(task.id);
                          onClose();
                        }}
                        className="min-h-11 md:min-h-7 px-2.5 rounded-md bg-warning-soft hover:opacity-90 text-warning-text border border-warning-border text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                        title="بدء التركيز على هذه المهمة"
                      >
                        <span>تركيز</span>
                      </button>
                    )}
                    {task.estimatedMinutes && (
                      <span className="flex items-center gap-1 font-mono text-[10px]">
                        <Clock className="w-3 h-3 text-[var(--cu-text-muted)]" />
                        <span>{task.estimatedMinutes}د</span>
                      </span>
                    )}
                    {task.dueDate && (
                      <span className="flex items-center gap-1 font-mono text-[10px] text-[var(--cu-accent)]">
                        <Calendar className="w-3 h-3" />
                        <span>{task.dueDate}</span>
                      </span>
                    )}
                  </div>
                </div>
              ))}

              {completedTasks.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <span className="text-[11px] font-bold text-[var(--cu-text-muted)] block">
                    المهام المنجزة ({completedTasks.length})
                  </span>
                  {completedTasks.map((task) => (
                    <div
                      key={task.id}
                      className="p-2 rounded-lg bg-[var(--cu-bg-app)] border border-[var(--cu-border)] flex items-center justify-between gap-2 text-xs opacity-75 hover:opacity-100 transition-opacity"
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => void handleToggleTask(task.id)}
                          className="min-w-11 min-h-11 md:min-w-6 md:min-h-6 flex items-center justify-center shrink-0 cursor-pointer"
                          title="إلغاء الإنجاز"
                          aria-label="إلغاء الإنجاز"
                        >
                          <span className="w-5 h-5 rounded-md bg-success-base border border-success-border text-white flex items-center justify-center">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        </button>
                        <span dir="auto" className="truncate text-[var(--cu-text-muted)] line-through">
                          {task.title}
                        </span>
                      </div>
                      {task.actualMinutes ? (
                        <span className="text-[10px] text-success-text font-mono shrink-0">
                          {task.actualMinutes}د تركيز
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </ResponsiveOverlay>
  );
};
