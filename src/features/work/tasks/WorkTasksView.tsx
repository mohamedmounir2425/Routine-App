import React, { useState, useEffect } from 'react';
import { Plus, Check, Trash2, Edit3, Calendar, Clock, Sparkles, Folder, CheckSquare, Search } from 'lucide-react';
import { LifeTask, HomeProject } from '../../../types';
import { getTasksBySpace, toggleTaskCompletion, deleteTask } from '../../../db/taskQueries';
import { getWorkProjects } from '../../../db/projectQueries';
import { SpaceShell } from '../../../components/layout/SpaceShell';
import { EmptyState } from '../../../components/common/EmptyState';
import { WorkTaskModal } from './WorkTaskModal';

export const WorkTasksView: React.FC = () => {
  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [projects, setProjects] = useState<HomeProject[]>([]);
  const [filter, setFilter] = useState<'all' | 'today' | 'high' | 'pending' | 'completed' | 'recurring'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<LifeTask | null>(null);

  const loadData = async () => {
    const [taskList, projectList] = await Promise.all([
      getTasksBySpace('work'),
      getWorkProjects(),
    ]);
    setTasks(taskList);
    setProjects(projectList);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleToggle = async (taskId: string) => {
    await toggleTaskCompletion(taskId);
    await loadData();
  };

  const handleDelete = async (taskId: string) => {
    if (window.confirm('هل أنت متأكد من حذف هذه المهمة؟')) {
      await deleteTask(taskId);
      await loadData();
    }
  };

  const todayStr = new Date().toISOString().split('T')[0];

  const filteredTasks = tasks.filter((t) => {
    if (searchQuery.trim()) {
      const matchTitle = t.title.toLowerCase().includes(searchQuery.toLowerCase());
      const matchDesc = t.description?.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchTitle && !matchDesc) return false;
    }

    const isDone = t.isRecurring
      ? Array.isArray(t.recurringCompletionDates) && t.recurringCompletionDates.includes(todayStr)
      : t.isCompleted;

    switch (filter) {
      case 'today':
        return t.dueDate === todayStr || t.isRecurring;
      case 'high':
        return t.priority === 'high';
      case 'pending':
        return !isDone;
      case 'completed':
        return isDone;
      case 'recurring':
        return !!t.isRecurring;
      case 'all':
      default:
        return true;
    }
  });

  const completedCount = tasks.filter((t) =>
    t.isRecurring
      ? Array.isArray(t.recurringCompletionDates) && t.recurringCompletionDates.includes(todayStr)
      : t.isCompleted
  ).length;

  return (
    <SpaceShell
      icon="💼"
      title="مهام العمل والأولويات"
      subtitle="إدارة وتتبع مهام العمل اليومية والمشاريع المتزامنة"
      actions={
        <button
          onClick={() => {
            setEditingTask(null);
            setIsModalOpen(true);
          }}
          className="min-h-11 flex items-center gap-1.5 px-4 py-2 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg font-black text-xs transition-all shadow-lg active:scale-95 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>إضافة مهمة عمل</span>
        </button>
      }
    >
      <div className="space-y-5 pb-20">
        {/* Search & Filter Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث في مهام العمل..."
              className="w-full min-h-11 pl-3 pr-9 py-2 rounded-xl bg-bg-surface border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
            />
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-1 no-scrollbar text-xs">
            <button
              onClick={() => setFilter('all')}
              className={`min-h-11 px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                filter === 'all'
                  ? 'bg-space-soft text-space-text border-space-border'
                  : 'border-transparent text-text-muted hover:bg-bg-subtle hover:text-text-primary'
              }`}
            >
              الكل ({tasks.length})
            </button>
            <button
              onClick={() => setFilter('pending')}
              className={`min-h-11 px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                filter === 'pending'
                  ? 'bg-space-soft text-space-text border-space-border'
                  : 'border-transparent text-text-muted hover:bg-bg-subtle hover:text-text-primary'
              }`}
            >
              قيد الانتظار ({tasks.length - completedCount})
            </button>
            <button
              onClick={() => setFilter('today')}
              className={`min-h-11 px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                filter === 'today'
                  ? 'bg-space-soft text-space-text border-space-border'
                  : 'border-transparent text-text-muted hover:bg-bg-subtle hover:text-text-primary'
              }`}
            >
              اليوم 📅
            </button>
            <button
              onClick={() => setFilter('high')}
              className={`min-h-11 px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                filter === 'high'
                  ? 'bg-danger-soft text-danger-text border-danger-border'
                  : 'border-transparent text-text-muted hover:bg-bg-subtle hover:text-text-primary'
              }`}
            >
              أولوية عالية 🔴
            </button>
            <button
              onClick={() => setFilter('recurring')}
              className={`min-h-11 px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                filter === 'recurring'
                  ? 'bg-warning-soft text-warning-text border-warning-border'
                  : 'border-transparent text-text-muted hover:bg-bg-subtle hover:text-text-primary'
              }`}
            >
              المتكررة 🔄
            </button>
            <button
              onClick={() => setFilter('completed')}
              className={`min-h-11 px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                filter === 'completed'
                  ? 'bg-success-soft text-success-text border-success-border'
                  : 'border-transparent text-text-muted hover:bg-bg-subtle hover:text-text-primary'
              }`}
            >
              المنجزة ({completedCount}) ✓
            </button>
          </div>
        </div>

        {/* Task List */}
        <div className="space-y-2.5">
          {filteredTasks.length === 0 ? (
            <EmptyState
              icon={<CheckSquare className="w-7 h-7 text-text-muted" />}
              title="لا توجد مهام تطابق هذا التصنيف"
              description="يمكنك إضافة مهمة جديدة أو تغيير فلاتر البحث الحالية"
              actionLabel="+ إضافة مهمة عمل"
              onAction={() => {
                setEditingTask(null);
                setIsModalOpen(true);
              }}
            />
          ) : (
            filteredTasks.map((task) => {
              const isDone = task.isRecurring
                ? Array.isArray(task.recurringCompletionDates) && task.recurringCompletionDates.includes(todayStr)
                : task.isCompleted;

              const project = projects.find((p) => p.id === task.projectId);

              return (
                <div
                  key={task.id}
                  className={`shadow-[var(--shadow-card)] rounded-2xl p-4 flex items-center justify-between gap-3 border transition-all min-w-0 ${
                    isDone
                      ? 'border-space-border bg-space-soft/40 text-text-muted'
                      : 'bg-bg-surface border-border-default hover:border-border-strong text-text-primary'
                  }`}
                >
                  <div className="flex items-center gap-3.5 flex-1 min-w-0">
                    {/* Toggle Button */}
                    <button
                      onClick={() => handleToggle(task.id)}
                      className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer transition-all ${
                        isDone
                          ? 'bg-space-primary border-space-primary text-space-primary-fg shadow-md'
                          : 'border-border-strong hover:border-space-primary'
                      }`}
                    >
                      {isDone && <Check className="w-4 h-4 stroke-[3]" />}
                    </button>

                    {/* Content */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-xs sm:text-sm font-bold truncate ${isDone ? 'line-through opacity-70 text-text-muted' : 'text-text-primary'}`}>
                          {task.title}
                        </span>

                        {/* Priority Badge */}
                        {task.priority === 'high' && (
                          <span className="px-2 py-0.5 rounded-md bg-danger-soft border border-danger-border text-danger-text text-[10px] font-bold">
                            عالية
                          </span>
                        )}

                        {/* Recurring Badge */}
                        {task.isRecurring && (
                          <span className="px-2 py-0.5 rounded-md bg-warning-soft border border-warning-border text-warning-text text-[10px] font-bold flex items-center gap-1">
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>متكررة</span>
                          </span>
                        )}

                        {/* Linked Project Badge */}
                        {project && (
                          <span className="px-2 py-0.5 rounded-md bg-space-soft border border-space-border text-space-text text-[10px] font-bold flex items-center gap-1">
                            <Folder className="w-2.5 h-2.5" />
                            <span>{project.title}</span>
                          </span>
                        )}
                      </div>

                      {task.description && (
                        <p className="text-[11px] text-text-muted mt-0.5 truncate">
                          {task.description}
                        </p>
                      )}

                      {/* Meta: Due Date & Scheduled Time */}
                      <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[10px] text-text-muted">
                        {task.dueDate && (
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-space-text" />
                            <span>{task.dueDate}</span>
                          </span>
                        )}
                        {task.scheduledTime && (
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-space-text" />
                            <span className="font-mono">{task.scheduledTime}</span>
                          </span>
                        )}
                        {task.estimatedMinutes && (
                          <span>{task.estimatedMinutes} دقيقة</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => {
                        setEditingTask(task);
                        setIsModalOpen(true);
                      }}
                      className="min-w-11 min-h-11 p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-subtle flex items-center justify-center transition-colors cursor-pointer"
                      title="تعديل المهمة"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(task.id)}
                      className="min-w-11 min-h-11 p-2 rounded-xl text-text-muted hover:text-danger-text hover:bg-danger-soft flex items-center justify-center transition-colors cursor-pointer"
                      title="حذف المهمة"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Task Modal */}
      <WorkTaskModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingTask(null);
        }}
        onTaskSaved={loadData}
        initialTask={editingTask}
        workProjects={projects}
      />
    </SpaceShell>
  );
};
