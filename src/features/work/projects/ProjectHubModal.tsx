import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  X, 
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
  Copy
} from 'lucide-react';
import { LifeProject, LifeTask, TaskPriority } from '../../../types';
import { getTasksByProject, saveTask, toggleTaskCompletion } from '../../../db/taskQueries';
import { sounds } from '../../../utils/audio';

interface ProjectHubModalProps {
  isOpen: boolean;
  project: LifeProject | null;
  onClose: () => void;
  onEditProject?: (project: LifeProject) => void;
  onProjectUpdated?: () => void;
  onStartFocusTask?: (taskId: string) => void;
}

export const ProjectHubModal: React.FC<ProjectHubModalProps> = ({
  isOpen,
  project,
  onClose,
  onEditProject,
  onProjectUpdated,
  onStartFocusTask,
}) => {
  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);
  const [isCopiedCommand, setIsCopiedCommand] = useState(false);

  // Quick Add Task Form State
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskEstimatedMinutes, setTaskEstimatedMinutes] = useState<string>('');

  const loadProjectTasks = async () => {
    if (!project) return;
    setIsLoadingTasks(true);
    try {
      const list = await getTasksByProject(project.id);
      // Sort: incomplete first, then by priority / createdAt
      setTasks(
        list.sort((a, b) => {
          if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        })
      );
    } catch (err) {
      console.error('Failed to load tasks for project hub:', err);
    } finally {
      setIsLoadingTasks(false);
    }
  };

  useEffect(() => {
    if (isOpen && project) {
      loadProjectTasks();
      setIsAddingTask(false);
      setTaskTitle('');
      setTaskDueDate('');
      setTaskPriority('medium');
      setTaskEstimatedMinutes('');
    }
  }, [isOpen, project]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  if (!isOpen || !project) return null;

  const handleCopyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setIsCopiedCommand(true);
      setTimeout(() => setIsCopiedCommand(false), 2000);
    } catch (e) {
      console.warn('Failed to copy command to clipboard', e);
    }
  };

  const handleToggleTask = async (taskId: string) => {
    sounds.playGoChime();
    await toggleTaskCompletion(taskId);
    await loadProjectTasks();
    if (onProjectUpdated) onProjectUpdated();
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !project) return;

    const est = taskEstimatedMinutes.trim() ? parseInt(taskEstimatedMinutes.trim(), 10) : undefined;
    const newTask: LifeTask = {
      id: `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      spaceId: 'work',
      projectId: project.id,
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
    if (onProjectUpdated) onProjectUpdated();
  };

  const activeTasks = tasks.filter((t) => !t.isCompleted);
  const completedTasks = tasks.filter((t) => t.isCompleted);

  const modalContent = (
    <div
      className="fixed inset-0 z-[var(--z-overlay)] flex items-end md:items-center justify-center p-0 md:p-4 bg-[var(--bg-overlay)] backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative z-[var(--z-modal)] w-full max-w-2xl bg-bg-surface-elevated rounded-t-3xl rounded-b-none md:rounded-3xl border border-border-default shadow-[var(--shadow-elevated)] text-right max-h-[90dvh] md:max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden"
        dir="rtl"
      >
        {/* Header */}
        <div className="flex items-start justify-between p-4 sm:p-5 border-b border-border-default bg-bg-surface shrink-0 gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="w-3 h-3 rounded-full bg-space-primary shrink-0" />
              <h2 className="text-lg sm:text-xl font-black text-text-primary font-['Tajawal'] truncate">
                {project.title}
              </h2>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                project.status === 'completed'
                  ? 'bg-success-soft text-success-text border-success-border'
                  : 'bg-space-soft text-space-text border-space-border'
              }`}>
                {project.status === 'completed' ? 'مكتمل ✓' : 'قيد التنفيذ 🚀'}
              </span>
              {project.requiresVpn && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-warning-soft text-warning-text border border-warning-border flex items-center gap-1">
                  <ShieldAlert className="w-3 h-3" />
                  <span>يتطلب VPN</span>
                </span>
              )}
            </div>

            {project.description && (
              <p className="text-xs text-text-secondary font-['Tajawal'] line-clamp-2">
                {project.description}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onEditProject && (
              <button
                onClick={() => {
                  onClose();
                  onEditProject(project);
                }}
                className="min-w-11 min-h-11 p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-subtle flex items-center justify-center transition-colors cursor-pointer"
                title="تعديل المشروع"
              >
                <Edit3 className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={onClose}
              className="min-w-11 min-h-11 p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-subtle flex items-center justify-center transition-colors cursor-pointer"
              title="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Section 1: Developer Context Cards */}
          {(project.repositoryUrl || project.devUrl || project.apiUrl || project.branch || project.runCommand || project.setupNotes) ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-text-muted font-['Tajawal']">
                <span>بيئة التطوير والتشغيل (Dev Context)</span>
                {project.targetDate && (
                  <span className="text-[11px] text-space-text flex items-center gap-1 font-mono">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>التسليم: {project.targetDate}</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {/* Dev URL */}
                {project.devUrl && (
                  <a
                    href={project.devUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2.5 rounded-xl bg-space-soft border border-space-border hover:opacity-90 flex items-center justify-between gap-2 text-space-text transition-all group min-w-0"
                  >
                    <div className="flex items-center gap-2 truncate min-w-0">
                      <span className="text-base shrink-0">🌐</span>
                      <div className="truncate min-w-0">
                        <span className="text-[10px] text-text-muted block">بيئة العمل المحلية (Dev URL)</span>
                        <span className="font-mono text-xs font-bold truncate block">{project.devUrl}</span>
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover:opacity-100" />
                  </a>
                )}

                {/* Repo Link */}
                {project.repositoryUrl && (
                  <a
                    href={project.repositoryUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2.5 rounded-xl bg-bg-subtle border border-border-default hover:border-border-strong flex items-center justify-between gap-2 text-text-secondary transition-all group min-w-0"
                  >
                    <div className="flex items-center gap-2 truncate min-w-0">
                      <span className="text-base shrink-0">🐙</span>
                      <div className="truncate min-w-0">
                        <span className="text-[10px] text-text-muted block">مستودع الكود (Repository)</span>
                        <span className="font-mono text-xs truncate block">{project.repositoryUrl}</span>
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover:opacity-100" />
                  </a>
                )}

                {/* API / Swagger */}
                {project.apiUrl && (
                  <a
                    href={project.apiUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2.5 rounded-xl bg-bg-subtle border border-border-default hover:border-border-strong flex items-center justify-between gap-2 text-text-secondary transition-all group min-w-0"
                  >
                    <div className="flex items-center gap-2 truncate min-w-0">
                      <span className="text-base shrink-0">⚡</span>
                      <div className="truncate min-w-0">
                        <span className="text-[10px] text-text-muted block">توثيق الواجهة (API / Swagger)</span>
                        <span className="font-mono text-xs truncate block">{project.apiUrl}</span>
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover:opacity-100" />
                  </a>
                )}

                {/* Branch */}
                {project.branch && (
                  <div className="p-2.5 rounded-xl bg-bg-subtle border border-border-default flex items-center justify-between gap-2 text-text-secondary min-w-0">
                    <div className="flex items-center gap-2 truncate min-w-0">
                      <GitBranch className="w-4 h-4 text-info-text shrink-0" />
                      <div className="truncate min-w-0">
                        <span className="text-[10px] text-text-muted block">الفرع الحالي (Branch)</span>
                        <span className="font-mono text-xs font-bold text-text-primary truncate block">{project.branch}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Run Command */}
                {project.runCommand && (
                  <div className="sm:col-span-2 p-2.5 rounded-xl bg-bg-canvas border border-border-default flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 truncate flex-1 min-w-0">
                      <Terminal className="w-4 h-4 text-success-text shrink-0" />
                      <div className="truncate flex-1 min-w-0">
                        <span className="text-[10px] text-text-muted block">أمر التشغيل (Run Command)</span>
                        <code className="font-mono text-xs text-success-text font-bold select-all block truncate">
                          {project.runCommand}
                        </code>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyCommand(project.runCommand!)}
                      className="min-h-11 px-3 py-1.5 rounded-lg bg-bg-subtle hover:bg-bg-surface border border-border-default text-[11px] text-text-secondary hover:text-text-primary flex items-center gap-1.5 transition-all shrink-0 cursor-pointer"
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

                {/* Setup Notes */}
                {project.setupNotes && (
                  <div className="sm:col-span-2 p-3 rounded-xl bg-warning-soft border border-warning-border text-xs space-y-1">
                    <div className="flex items-center gap-1.5 text-warning-text font-bold text-[11px]">
                      <FileText className="w-3.5 h-3.5" />
                      <span>ملاحظات الإعداد والبيئة:</span>
                    </div>
                    <p className="text-text-secondary font-['Tajawal'] whitespace-pre-wrap break-words">
                      {project.setupNotes}
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-bg-subtle border border-border-subtle flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
              <span className="font-['Tajawal']">لم يتم إدخال إعدادات التطوير لهذا المشروع بعد.</span>
              {onEditProject && (
                <button
                  onClick={() => {
                    onClose();
                    onEditProject(project);
                  }}
                  className="min-h-11 text-space-text hover:opacity-80 font-bold text-xs cursor-pointer"
                >
                  + إضافة إعدادات Dev
                </button>
              )}
            </div>
          )}

          {/* Section 2: Tasks List & Quick Add */}
          <div className="space-y-3 pt-3 border-t border-border-default">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Folder className="w-4 h-4 text-space-text shrink-0" />
                <h3 className="text-sm font-bold text-text-primary font-['Tajawal']">
                  مهام المشروع ({tasks.length})
                </h3>
              </div>

              {!isAddingTask && (
                <button
                  type="button"
                  onClick={() => setIsAddingTask(true)}
                  className="min-h-11 flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg font-bold text-xs shadow-md active:scale-95 transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[3]" />
                  <span>+ إضافة مهمة (Add Task)</span>
                </button>
              )}
            </div>

            {/* Inline Quick Add Task Form */}
            {isAddingTask && (
              <form
                onSubmit={handleCreateTask}
                className="p-3.5 rounded-2xl bg-space-soft border border-space-border space-y-3 animate-in fade-in duration-150"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-text-primary font-['Tajawal']">إضافة مهمة جديدة للمشروع</span>
                  <button
                    type="button"
                    onClick={() => setIsAddingTask(false)}
                    className="min-h-11 px-2 text-text-muted hover:text-text-primary text-xs cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>

                <div>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="عنوان المهمة (مثال: بناء نموذج المصادقة)..."
                    className="w-full min-h-11 px-3.5 py-2 rounded-xl bg-bg-surface border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div>
                    <label className="block text-[10px] font-bold text-text-muted mb-1">تاريخ الاستحقاق</label>
                    <input
                      type="date"
                      value={taskDueDate}
                      onChange={(e) => setTaskDueDate(e.target.value)}
                      className="w-full min-h-11 px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border-default text-xs text-text-primary focus:outline-none focus:border-space-primary"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-text-muted mb-1">الأولوية</label>
                    <select
                      value={taskPriority}
                      onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                      className="w-full min-h-11 px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border-default text-xs text-text-primary focus:outline-none focus:border-space-primary"
                    >
                      <option value="low">منخفضة</option>
                      <option value="medium">متوسطة</option>
                      <option value="high">عالية ⚡</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-text-muted mb-1">الوقت المقدر (بالدقائق)</label>
                    <input
                      type="number"
                      min="1"
                      placeholder="مثال: 45"
                      value={taskEstimatedMinutes}
                      onChange={(e) => setTaskEstimatedMinutes(e.target.value)}
                      className="w-full min-h-11 px-2.5 py-1.5 rounded-lg bg-bg-surface border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsAddingTask(false)}
                    className="min-h-11 px-3 py-1.5 rounded-lg text-xs text-text-muted hover:text-text-primary cursor-pointer"
                  >
                    تراجع
                  </button>
                  <button
                    type="submit"
                    className="min-h-11 px-4 py-1.5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg font-bold text-xs shadow-md active:scale-95 transition-all cursor-pointer"
                  >
                    حفظ المهمة
                  </button>
                </div>
              </form>
            )}

            {/* Task Items */}
            {isLoadingTasks ? (
              <div className="text-center py-6 text-xs text-text-muted">جاري تحميل المهام...</div>
            ) : tasks.length === 0 ? (
              <div className="p-6 rounded-2xl bg-bg-subtle border border-border-subtle text-center space-y-2">
                <AlertCircle className="w-8 h-8 text-text-muted mx-auto" />
                <p className="text-xs text-text-muted font-['Tajawal']">
                  لا توجد مهام مسجلة لهذا المشروع حتى الآن.
                </p>
                <button
                  type="button"
                  onClick={() => setIsAddingTask(true)}
                  className="min-h-11 text-xs text-space-text font-bold hover:underline cursor-pointer"
                >
                  أضف أول مهمة الآن
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {/* Active Tasks */}
                {activeTasks.map((task) => (
                  <div
                    key={task.id}
                    className="p-3 rounded-xl bg-bg-subtle border border-border-default hover:border-border-strong flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 text-xs transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <button
                        onClick={() => handleToggleTask(task.id)}
                        className="w-6 h-6 rounded-md border border-border-strong hover:border-space-primary flex items-center justify-center shrink-0 cursor-pointer transition-all"
                        title="إنجاز المهمة"
                      />
                      <span className="truncate text-text-primary font-medium">{task.title}</span>
                      {task.priority === 'high' && (
                        <span className="px-1.5 py-0.5 rounded bg-danger-soft border border-danger-border text-danger-text text-[9px] font-bold shrink-0">
                          عالية ⚡
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-text-muted text-[11px]">
                      {onStartFocusTask && (
                        <button
                          onClick={() => {
                            onStartFocusTask(task.id);
                            onClose();
                          }}
                          className="min-h-11 px-2.5 py-1 rounded-lg bg-warning-soft hover:opacity-90 text-warning-text border border-warning-border text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                          title="بدء التركيز على هذه المهمة"
                        >
                          <span>تركيز</span>
                          <span>⚡</span>
                        </button>
                      )}
                      {task.estimatedMinutes && (
                        <span className="flex items-center gap-1 font-mono text-[10px]">
                          <Clock className="w-3 h-3 text-text-muted" />
                          <span>{task.estimatedMinutes}د</span>
                        </span>
                      )}
                      {task.dueDate && (
                        <span className="flex items-center gap-1 font-mono text-[10px] text-space-text">
                          <Calendar className="w-3 h-3" />
                          <span>{task.dueDate}</span>
                        </span>
                      )}
                    </div>
                  </div>
                ))}

                {/* Completed Tasks Accordion / List */}
                {completedTasks.length > 0 && (
                  <div className="pt-2 space-y-1.5">
                    <span className="text-[11px] font-bold text-text-muted block">
                      المهام المنجزة ({completedTasks.length})
                    </span>
                    {completedTasks.map((task) => (
                      <div
                        key={task.id}
                        className="p-2.5 rounded-xl bg-bg-subtle border border-border-subtle flex items-center justify-between gap-3 text-xs opacity-75 hover:opacity-100 transition-opacity"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <button
                            onClick={() => handleToggleTask(task.id)}
                            className="w-6 h-6 rounded-md bg-success-base border border-success-border text-on-accent flex items-center justify-center shrink-0 cursor-pointer"
                            title="إلغاء الإنجاز"
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </button>
                          <span className="truncate text-text-muted line-through">{task.title}</span>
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

        {/* Footer (Sticky / Non-scrolling) */}
        <div className="p-4 sm:p-5 border-t border-border-default bg-bg-surface flex items-center justify-between gap-3 shrink-0 text-xs">
          <span className="text-text-muted font-mono text-[11px]">
            {project.steps?.length || 0} خطوات متسلسلة • {tasks.length} مهام
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-4 py-2 rounded-xl bg-bg-subtle hover:bg-bg-surface-elevated border border-border-default text-text-secondary hover:text-text-primary font-bold transition-colors cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );

  return (!mounted || typeof document === 'undefined') ? null : createPortal(modalContent, document.body);
};
