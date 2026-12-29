import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { WorkOverview } from './WorkOverview';
import { WorkTasksView } from './tasks/WorkTasksView';
import { WorkProjectsView } from './projects/WorkProjectsView';
import { WorkFocusView } from './focus/WorkFocusView';
import { WorkProgressView } from './progress/WorkProgressView';
import { WorkClickUpWorkspace } from './workspace/WorkClickUpWorkspace';

interface WorkSpaceProps {
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
}

export const WorkSpace: React.FC<WorkSpaceProps> = ({ theme, onToggleTheme }) => {
  return (
    <div className="w-full">
      <Routes>
        <Route index element={<WorkClickUpWorkspace theme={theme} onToggleTheme={onToggleTheme} />} />
        <Route path="overview" element={<WorkOverview />} />
        <Route path="tasks" element={<WorkTasksView />} />
        <Route path="board" element={<WorkClickUpWorkspace initialViewMode="board" theme={theme} onToggleTheme={onToggleTheme} />} />
        <Route path="calendar" element={<WorkClickUpWorkspace initialViewMode="calendar" theme={theme} onToggleTheme={onToggleTheme} />} />
        <Route path="gantt" element={<WorkClickUpWorkspace initialViewMode="gantt" theme={theme} onToggleTheme={onToggleTheme} />} />
        <Route path="projects" element={<WorkProjectsView />} />
        <Route path="focus" element={<WorkFocusView />} />
        <Route path="progress" element={<WorkProgressView />} />
        <Route path="*" element={<Navigate to="/work" replace />} />
      </Routes>
    </div>
  );
};
