import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { CURRENT_WORKSPACE } from '../../db/workspaceScope';
import { canAccessWorkSpace } from './workAuthGate';
import { SpaceAuthGate } from '../../components/auth/SpaceAuthGate';
import { WorkOverview } from './WorkOverview';
import { WorkTasksView } from './tasks/WorkTasksView';
import { WorkProjectsView } from './projects/WorkProjectsView';
import { WorkFocusView } from './focus/WorkFocusView';
import { WorkProgressView } from './progress/WorkProgressView';
import { WorkClickUpWorkspace } from './workspace/WorkClickUpWorkspace';
import { WorkspaceBootSkeleton } from '../../components/layout/WorkspaceBootSkeleton';

interface WorkSpaceProps {
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
}

export const WorkSpace: React.FC<WorkSpaceProps> = ({ theme, onToggleTheme }) => {
  const { user, isLoading, isConfigured, isOfflineWorkspace, isDemoMode } = useAuth();
  const canEnterWork = canAccessWorkSpace({
    isConfigured,
    hasUser: Boolean(user),
    isOfflineWorkspace,
    workspaceScope: CURRENT_WORKSPACE,
    isDemoMode,
  });

  if (isConfigured && isLoading) {
    return <WorkspaceBootSkeleton variant="work" />;
  }

  if (isConfigured && !canEnterWork) {
    return <SpaceAuthGate space="work" />;
  }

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
