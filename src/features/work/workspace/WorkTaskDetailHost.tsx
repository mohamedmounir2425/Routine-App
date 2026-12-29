import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getWorkProjects } from '../../../db/projectQueries';
import { deleteTask, getTasksBySpace, saveTask } from '../../../db/taskQueries';
import { getWorkstreams } from '../../../db/workstreamQueries';
import type {
  LifeProject,
  LifeTask,
  TaskWaitingContext,
  Workstream,
} from '../../../types';
import { sounds } from '../../../utils/audio';
import {
  completeTaskWithFocus,
  getPersistedActiveFocusState,
  setTaskWaitingState,
  startTaskFocus,
  type ActiveFocusState,
} from '../focus/focusEngine';
import { useWorkTimerGuard } from './useWorkTimerGuard';
import { WorkTimerGuardModal } from './WorkTimerGuardModal';
import { loadWorkspaceDir } from './workViewPrefs';
import {
  addSubtask,
  deleteSubtask,
  toggleSubtask,
} from './workWorkspaceEngine';
import { TaskDetailDrawer } from './TaskDetailDrawer';
import { WaitingContextPopover } from './WaitingContextPopover';

interface WorkTaskDetailHostProps {
  taskId: string | null;
  onClose: () => void;
  onTaskMutated: () => void;
}

export const WorkTaskDetailHost: React.FC<WorkTaskDetailHostProps> = ({
  taskId,
  onClose,
  onTaskMutated,
}) => {
  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [projects, setProjects] = useState<LifeProject[]>([]);
  const [workstreams, setWorkstreams] = useState<Workstream[]>([]);
  const [activeFocus, setActiveFocus] = useState<ActiveFocusState>(() =>
    getPersistedActiveFocusState()
  );
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [waitingPromptTaskId, setWaitingPromptTaskId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [workTasks, workProjects, wsList] = await Promise.all([
      getTasksBySpace('work'),
      getWorkProjects(),
      getWorkstreams(),
    ]);
    setTasks(workTasks);
    setProjects(workProjects);
    setWorkstreams(wsList);
    setActiveFocus(getPersistedActiveFocusState());
  }, []);

  useEffect(() => {
    if (!taskId) return;
    void loadData();
  }, [taskId, loadData]);

  useEffect(() => {
    const onFocusChange = (e: Event) => {
      const detail = (e as CustomEvent<ActiveFocusState>).detail;
      setActiveFocus(detail ?? getPersistedActiveFocusState());
    };
    window.addEventListener('work_focus_state_changed', onFocusChange);
    return () => window.removeEventListener('work_focus_state_changed', onFocusChange);
  }, []);

  useEffect(() => {
    if (!activeFocus.focusedTaskId || !activeFocus.activeSession?.startedAt) {
      setElapsedSeconds(0);
      return;
    }
    const tick = () => {
      const startMs = new Date(activeFocus.activeSession!.startedAt).getTime();
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeFocus]);

  const selectedTask = useMemo(
    () => (taskId ? tasks.find((t) => t.id === taskId) ?? null : null),
    [tasks, taskId]
  );

  const waitingPromptTask = useMemo(
    () =>
      waitingPromptTaskId
        ? tasks.find((t) => t.id === waitingPromptTaskId) ?? null
        : null,
    [tasks, waitingPromptTaskId]
  );

  const handlePatchTask = useCallback(
    async (id: string, patch: Partial<LifeTask>, promptWaiting = false) => {
      const existing = tasks.find((t) => t.id === id);
      if (!existing) return;

      if (patch.status === 'DONE' && activeFocus.focusedTaskId === id) {
        const done = await completeTaskWithFocus(id);
        if (done) {
          setTasks((prev) => prev.map((t) => (t.id === id ? done : t)));
        }
        sounds.playGoChime();
        await loadData();
        onTaskMutated();
        return;
      }

      const updated: LifeTask = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
      await saveTask(updated);
      onTaskMutated();

      if (promptWaiting) {
        setWaitingPromptTaskId(id);
      }
    },
    [tasks, activeFocus.focusedTaskId, loadData, onTaskMutated]
  );

  const handleDeleteTask = useCallback(
    async (id: string) => {
      setTasks((prev) => prev.filter((t) => t.id !== id));
      await deleteTask(id);
      onTaskMutated();
      onClose();
    },
    [onTaskMutated, onClose]
  );

  const focusedTask = useMemo(
    () =>
      activeFocus.focusedTaskId
        ? tasks.find((t) => t.id === activeFocus.focusedTaskId) ?? null
        : null,
    [activeFocus.focusedTaskId, tasks]
  );

  const handleTimerMutated = useCallback(async () => {
    await loadData();
    onTaskMutated();
  }, [loadData, onTaskMutated]);

  const { requestStopFocus, guardModalProps } = useWorkTimerGuard({
    activeFocus,
    focusedTask,
    elapsedSeconds,
    onAfterMutate: handleTimerMutated,
  });

  const handleToggleFocus = useCallback(
    async (id: string) => {
      if (activeFocus.focusedTaskId === id) {
        await requestStopFocus();
        return;
      }
      await startTaskFocus(id);
      await loadData();
      onTaskMutated();
    },
    [activeFocus.focusedTaskId, requestStopFocus, loadData, onTaskMutated]
  );

  const handleSaveWaitingContext = useCallback(
    async (id: string, context: TaskWaitingContext) => {
      await setTaskWaitingState(id, context);
      setWaitingPromptTaskId(null);
      await loadData();
      onTaskMutated();
    },
    [loadData, onTaskMutated]
  );

  const handleAddSubtask = useCallback(
    async (id: string, title: string) => {
      const task = tasks.find((t) => t.id === id);
      if (!task) return;
      const updated = addSubtask(task, title);
      setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
      await saveTask(updated);
      onTaskMutated();
    },
    [tasks, onTaskMutated]
  );

  const handleToggleSubtask = useCallback(
    async (id: string, subtaskId: string) => {
      const task = tasks.find((t) => t.id === id);
      if (!task) return;
      const updated = toggleSubtask(task, subtaskId);
      setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
      await saveTask(updated);
      onTaskMutated();
    },
    [tasks, onTaskMutated]
  );

  const handleDeleteSubtask = useCallback(
    async (id: string, subtaskId: string) => {
      const task = tasks.find((t) => t.id === id);
      if (!task) return;
      const updated = deleteSubtask(task, subtaskId);
      setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
      await saveTask(updated);
      onTaskMutated();
    },
    [tasks, onTaskMutated]
  );

  return (
    <>
      <TaskDetailDrawer
        task={selectedTask}
        allTasks={tasks}
        projects={projects}
        workstreams={workstreams}
        focusedTaskId={activeFocus.focusedTaskId}
        elapsedSeconds={elapsedSeconds}
        onClose={onClose}
        onPatchTask={handlePatchTask}
        onDeleteTask={handleDeleteTask}
        onToggleFocus={handleToggleFocus}
        onAddSubtask={handleAddSubtask}
        onToggleSubtask={handleToggleSubtask}
        onDeleteSubtask={handleDeleteSubtask}
      />

      <WaitingContextPopover
        isOpen={Boolean(waitingPromptTask)}
        task={waitingPromptTask}
        onSave={handleSaveWaitingContext}
        onSkip={() => setWaitingPromptTaskId(null)}
      />

      <WorkTimerGuardModal {...guardModalProps} dir={loadWorkspaceDir()} />
    </>
  );
};
