import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { WorkOverview } from './WorkOverview';
import { WorkTasksView } from './tasks/WorkTasksView';
import { WorkProjectsView } from './projects/WorkProjectsView';
import { WorkFocusView } from './focus/WorkFocusView';
import { WorkProgressView } from './progress/WorkProgressView';
import { WorkClickUpWorkspace } from './workspace/WorkClickUpWorkspace';

export const WorkSpace: React.FC = () => {
  return (
    <div className="w-full">
      <Routes>
        <Route index element={<WorkClickUpWorkspace />} />
        <Route path="overview" element={<WorkOverview />} />
        <Route path="tasks" element={<WorkTasksView />} />
        <Route path="board" element={<WorkClickUpWorkspace initialViewMode="board" />} />
        <Route path="calendar" element={<WorkClickUpWorkspace initialViewMode="calendar" />} />
        <Route path="gantt" element={<WorkClickUpWorkspace initialViewMode="gantt" />} />
        <Route path="projects" element={<WorkProjectsView />} />
        <Route path="focus" element={<WorkFocusView />} />
        <Route path="progress" element={<WorkProgressView />} />
        <Route path="*" element={<Navigate to="/work" replace />} />
      </Routes>
    </div>
  );
};
