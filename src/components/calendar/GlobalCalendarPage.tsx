import React, { Suspense, lazy, useCallback, useState } from 'react';
import type { LifeTask } from '../../types/tasks';
import { ClickUpCalendar } from './ClickUpCalendar';

const WorkTaskDetailHost = lazy(() =>
  import('../../features/work/ui').then((m) => ({ default: m.WorkTaskDetailHost }))
);

const HomeTaskDetailHost = lazy(() =>
  import('../../features/home/ui').then((m) => ({ default: m.HomeTaskDetailHost }))
);

export const GlobalCalendarPage: React.FC = () => {
  const [activeWorkTaskId, setActiveWorkTaskId] = useState<string | null>(null);
  const [activeHomeTask, setActiveHomeTask] = useState<LifeTask | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const handleTaskMutated = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const handleOpenTask = useCallback((task: LifeTask): boolean => {
    if (task.spaceId === 'work') {
      setActiveWorkTaskId(task.id);
      return true;
    }
    if (task.spaceId === 'home') {
      setActiveHomeTask(task);
      return true;
    }
    return false;
  }, []);

  return (
    <div className="w-full">
      <ClickUpCalendar
        mode="global"
        refreshKey={refreshKey}
        onOpenTask={handleOpenTask}
        onTasksChanged={handleTaskMutated}
        className="h-[calc(100vh-100px)]"
      />

      <Suspense fallback={null}>
        {activeWorkTaskId && (
          <WorkTaskDetailHost
            taskId={activeWorkTaskId}
            onClose={() => setActiveWorkTaskId(null)}
            onTaskMutated={handleTaskMutated}
          />
        )}
        {activeHomeTask && (
          <HomeTaskDetailHost
            task={activeHomeTask}
            onClose={() => setActiveHomeTask(null)}
            onTaskMutated={handleTaskMutated}
          />
        )}
      </Suspense>
    </div>
  );
};
