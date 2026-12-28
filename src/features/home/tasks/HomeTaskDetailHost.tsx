import React, { useEffect, useState } from 'react';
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
  onClose: () => void;
  onTaskMutated: () => void;
}

export const HomeTaskDetailHost: React.FC<HomeTaskDetailHostProps> = ({
  task,
  onClose,
  onTaskMutated,
}) => {
  const [homeProjects, setHomeProjects] = useState<HomeProject[]>([]);

  useEffect(() => {
    if (!task) return;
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
  }, [task]);

  if (!task) return null;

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
          onClose={onClose}
          onRoutineSaved={handleSaved}
        />
      ) : isMaintenanceTask(task) ? (
        <HomeMaintenanceModal
          isOpen
          initialTask={task}
          onClose={onClose}
          onMaintenanceSaved={handleSaved}
        />
      ) : (
        <HomeTaskModal
          isOpen
          initialTask={task}
          homeProjects={homeProjects}
          onClose={onClose}
          onTaskSaved={handleSaved}
        />
      )}
    </HomeUIProvider>
  );
};
