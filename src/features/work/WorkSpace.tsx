import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Lock, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { CURRENT_WORKSPACE } from '../../db/workspaceScope';
import { canAccessWorkSpace } from './workAuthGate';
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
  const { user, isLoading, isConfigured, isOfflineWorkspace, openAuthModal } = useAuth();
  const canEnterWork = canAccessWorkSpace({
    isConfigured,
    hasUser: Boolean(user),
    isOfflineWorkspace,
    workspaceScope: CURRENT_WORKSPACE,
  });

  if (isConfigured && isLoading) {
    return (
      <div className="min-h-[60dvh] w-full flex items-center justify-center p-6">
        <div className="w-7 h-7 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
      </div>
    );
  }

  if (isConfigured && !canEnterWork) {
    return (
      <div
        dir="rtl"
        className="min-h-[70dvh] w-full flex items-center justify-center p-4"
      >
        <section
          role="region"
          aria-label="تسجيل الدخول مطلوب لمساحة العمل"
          className="w-full max-w-md rounded-xl border border-border-default bg-bg-surface p-6 text-center shadow-sm space-y-4"
        >
          <div className="mx-auto w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Lock className="w-6 h-6" strokeWidth={1.75} />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-text-primary">
              تسجيل الدخول مطلوب لمساحة العمل
            </h1>
            <p className="text-sm text-text-secondary leading-relaxed">
              لحماية مهام الفريق ومنع اختلاط البيانات المحلية مع حسابك، يرجى تسجيل الدخول قبل الدخول إلى مساحة العمل. بعد أول تسجيل دخول ستستمر المساحة بالعمل محلياً حتى عند انقطاع الاتصال.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="min-h-11 px-4 rounded-lg bg-primary text-primary-foreground hover:opacity-90 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity"
            >
              <LogIn className="w-4 h-4" strokeWidth={2} />
              <span>تسجيل الدخول</span>
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('signup')}
              className="min-h-11 px-4 rounded-lg border border-border-strong bg-transparent hover:bg-bg-subtle text-text-primary text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <UserPlus className="w-4 h-4" strokeWidth={2} />
              <span>إنشاء حساب جديد</span>
            </button>
          </div>
        </section>
      </div>
    );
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
