import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { CURRENT_WORKSPACE } from '../../db/workspaceScope';
import { canAccessWorkSpace } from './workAuthGate';
import { SpaceAuthGate } from '../../components/auth/SpaceAuthGate';
import { WorkspaceBootSkeleton } from '../../components/layout/WorkspaceBootSkeleton';

const WorkOverview = lazy(() => import('./WorkOverview').then((m) => ({ default: m.WorkOverview })));
const WorkTasksView = lazy(() => import('./tasks/WorkTasksView').then((m) => ({ default: m.WorkTasksView })));
const WorkProjectsView = lazy(() => import('./projects/WorkProjectsView').then((m) => ({ default: m.WorkProjectsView })));
const WorkFocusView = lazy(() => import('./focus/WorkFocusView').then((m) => ({ default: m.WorkFocusView })));
const WorkProgressView = lazy(() => import('./progress/WorkProgressView').then((m) => ({ default: m.WorkProgressView })));
const WorkClickUpWorkspace = lazy(() => import('./workspace/WorkClickUpWorkspace').then((m) => ({ default: m.WorkClickUpWorkspace })));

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
      <Suspense fallback={<WorkspaceBootSkeleton variant="work" compact />}>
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
      </Suspense>
    </div>
  );
};
