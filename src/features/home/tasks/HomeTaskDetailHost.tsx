import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Eye, X } from 'lucide-react';
import { getHomeProjects } from '../../../db/projectQueries';
import type { HomeProject, LifeTask } from '../../../types';
import { HomeUIProvider } from '../HomeUIProvider';
import { isMaintenanceTask } from '../homeTasks';
import { HomeMaintenanceModal } from '../maintenance/HomeMaintenanceModal';
import { HomeRoutineModal } from '../routines/HomeRoutineModal';
import { HomeTaskModal } from './HomeTaskModal';
import '../home.css';

interface HomeTaskDetailHostProps {
  task: LifeTask | null;
  readOnly?: boolean;
  externalProjects?: HomeProject[];
  onSaveTaskOverride?: (task: LifeTask) => Promise<void>;
  onClose: () => void;
  onTaskMutated: () => void;
}

export const HomeTaskDetailHost: React.FC<HomeTaskDetailHostProps> = ({
  task,
  readOnly = false,
  externalProjects,
  onSaveTaskOverride,
  onClose,
  onTaskMutated,
}) => {
  const [homeProjects, setHomeProjects] = useState<HomeProject[]>([]);

  useEffect(() => {
    if (!task || readOnly) return;
    if (externalProjects) {
      setHomeProjects(externalProjects);
      return;
    }
    let active = true;
    getHomeProjects()
      .then((list) => {
        if (active) setHomeProjects(list);
      })
      .catch(() => {
        if (active) setHomeProjects([]);
      });
    return () => {
      active = false;
    };
  }, [task, readOnly, externalProjects]);

  if (!task) return null;

  if (readOnly) {
    const statusLabel =
      task.status === 'DONE' || task.isCompleted
        ? 'مكتملة'
        : task.status === 'IN_PROGRESS'
        ? 'قيد التنفيذ'
        : task.status === 'WAITING'
        ? 'في الانتظار'
        : task.status === 'IN_REVIEW'
        ? 'قيد المراجعة'
        : 'مطلوبة';
    const priorityLabel =
      task.priority === 'high' ? 'عاجلة' : task.priority === 'low' ? 'مرنة' : 'متوسطة';

    return (
      <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[210] bg-black/50 backdrop-blur-[2px]" />
          <Dialog.Content
            dir="rtl"
            className="fixed left-1/2 top-1/2 z-[215] w-[min(440px,calc(100vw-24px))] max-h-[85vh] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-home-border bg-home-panel text-home-text shadow-2xl font-home focus:outline-none"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-home-border">
              <div className="flex items-center gap-2 min-w-0">
                <Eye className="w-4 h-4 text-amber-500 shrink-0" />
                <Dialog.Title className="text-sm font-extrabold truncate">
                  تفاصيل المهمة (مشاهدة فقط)
                </Dialog.Title>
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="إغلاق"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-home-muted hover:text-home-text hover:bg-home-raised cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </Dialog.Close>
            </div>
            <div className="p-4 space-y-3">
              <h3 className="text-base font-extrabold leading-snug break-words">{task.title}</h3>
              {task.description && (
                <p className="rounded-xl border border-home-border bg-home-raised/60 p-3 text-xs leading-relaxed text-home-muted whitespace-pre-wrap">
                  {task.description}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-home-border bg-home-raised/60 px-3 py-2">
                  <span className="block text-[10px] font-bold text-home-muted">الحالة</span>
                  <span className="font-bold">{statusLabel}</span>
                </div>
                <div className="rounded-xl border border-home-border bg-home-raised/60 px-3 py-2">
                  <span className="block text-[10px] font-bold text-home-muted">الأولوية</span>
                  <span className="font-bold">{priorityLabel}</span>
                </div>
                {task.startDate && (
                  <div className="rounded-xl border border-home-border bg-home-raised/60 px-3 py-2">
                    <span className="block text-[10px] font-bold text-home-muted">البداية</span>
                    <span className="font-mono font-bold">{task.startDate}</span>
                  </div>
                )}
                {task.dueDate && (
                  <div className="rounded-xl border border-home-border bg-home-raised/60 px-3 py-2">
                    <span className="block text-[10px] font-bold text-home-muted">النهاية</span>
                    <span className="font-mono font-bold">{task.dueDate}</span>
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center justify-end px-4 py-3 border-t border-home-border bg-home-raised/40 rounded-b-2xl">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-4 rounded-lg border border-home-border bg-home-panel hover:bg-home-raised text-xs font-bold text-home-text cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }

  const handleSaved = () => {
    onTaskMutated();
    onClose();
  };

  return (
    <HomeUIProvider>
      {task.isRecurring ? (
        <HomeRoutineModal
          isOpen
          initialRoutine={task}
          onSaveTaskOverride={onSaveTaskOverride}
          onClose={onClose}
          onRoutineSaved={handleSaved}
        />
      ) : isMaintenanceTask(task) ? (
        <HomeMaintenanceModal
          isOpen
          initialTask={task}
          onSaveTaskOverride={onSaveTaskOverride}
          onClose={onClose}
          onMaintenanceSaved={handleSaved}
        />
      ) : (
        <HomeTaskModal
          isOpen
          initialTask={task}
          homeProjects={homeProjects}
          onSaveTaskOverride={onSaveTaskOverride}
          onClose={onClose}
          onTaskSaved={handleSaved}
        />
      )}
    </HomeUIProvider>
  );
};
