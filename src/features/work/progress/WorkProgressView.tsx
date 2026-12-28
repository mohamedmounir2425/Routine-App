import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, Sparkles, Folder, Target, Award, Flame } from 'lucide-react';
import { LifeTask, HomeProject } from '../../../types';
import { getTasksBySpace } from '../../../db/taskQueries';
import { getWorkProjects } from '../../../db/projectQueries';
import { SpaceShell } from '../../../components/layout/SpaceShell';
import { getFocusStats, FocusStats } from '../focus/focusService';

export const WorkProgressView: React.FC = () => {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<LifeTask[]>([]);
  const [projects, setProjects] = useState<HomeProject[]>([]);
  const [focusStats, setFocusStats] = useState<FocusStats>(getFocusStats());

  useEffect(() => {
    Promise.all([
      getTasksBySpace('work'),
      getWorkProjects(),
    ]).then(([taskList, projectList]) => {
      setTasks(taskList);
      setProjects(projectList);
      setFocusStats(getFocusStats());
    });
  }, []);

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.isCompleted).length;
  const taskCompletionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const highPriorityTasks = tasks.filter((t) => t.priority === 'high');
  const completedHighTasks = highPriorityTasks.filter((t) => t.isCompleted).length;

  const totalProjects = projects.length;
  const completedProjects = projects.filter((p) => p.status === 'completed').length;
  const activeProjects = projects.filter((p) => p.status !== 'completed').length;

  let totalSteps = 0;
  let completedSteps = 0;
  projects.forEach((p) => {
    (p.steps || []).forEach((s) => {
      totalSteps += 1;
      if (s.isCompleted) completedSteps += 1;
    });
  });

  return (
    <SpaceShell
      icon="💼"
      title="سجل تقدم العمل والإنتاجية"
      subtitle="مؤشرات إنجاز المهام، تطور المشاريع، وتاريخ جلسات التركيز العميق"
      backTo="/work"
      backLabel="العودة لمساحة العمل"
      actions={
        <button
          type="button"
          onClick={() => navigate('/work')}
          className="hidden md:inline-flex min-h-10 items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-bg-subtle hover:bg-bg-surface-elevated border border-border-default text-xs font-bold text-text-secondary hover:text-text-primary cursor-pointer transition-colors"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>العودة لمساحة العمل</span>
        </button>
      }
      badge={
        <div className="px-3 py-1.5 rounded-xl bg-space-soft border border-space-border text-xs font-bold text-space-text flex items-center gap-1.5">
          <Award className="w-4 h-4 shrink-0" />
          <span>معدل الإنجاز: {taskCompletionRate}%</span>
        </div>
      }
    >
      <div className="space-y-6 pb-20">
        {/* KPI Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          {/* 1. Tasks Done */}
          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 sm:p-5 border border-space-border space-y-2 min-w-0">
            <div className="flex items-center justify-between gap-2 text-xs text-text-muted">
              <span className="font-bold font-['Tajawal'] truncate">المهام المنجزة</span>
              <CheckCircle2 className="w-4 h-4 text-space-text shrink-0" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-text-primary font-mono">
              {completedTasks} <span className="text-xs text-text-muted font-sans">/ {totalTasks}</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-bg-subtle overflow-hidden">
              <div
                className="h-full bg-space-primary transition-all duration-500"
                style={{ width: `${taskCompletionRate}%` }}
              />
            </div>
          </div>

          {/* 2. Focus Time */}
          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 sm:p-5 border border-warning-border space-y-2 min-w-0">
            <div className="flex items-center justify-between gap-2 text-xs text-text-muted">
              <span className="font-bold font-['Tajawal'] truncate">وقت التركيز العميق</span>
              <Clock className="w-4 h-4 text-warning-text shrink-0" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-warning-text font-mono">
              {focusStats.totalFocusMinutes} <span className="text-xs text-text-muted font-sans">دقيقة</span>
            </div>
            <p className="text-[10px] text-text-muted">
              {focusStats.completedSessions} جلسات مكتملة · اليوم: {focusStats.todayMinutes}د
            </p>
          </div>

          {/* 3. High Priority Focus */}
          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 sm:p-5 border border-danger-border space-y-2 min-w-0">
            <div className="flex items-center justify-between gap-2 text-xs text-text-muted">
              <span className="font-bold font-['Tajawal'] truncate">المهام الحرجة</span>
              <Flame className="w-4 h-4 text-danger-text shrink-0" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-danger-text font-mono">
              {completedHighTasks} <span className="text-xs text-text-muted font-sans">/ {highPriorityTasks.length}</span>
            </div>
            <p className="text-[10px] text-text-muted">
              أولويات اليوم والمهام عالية الأهمية
            </p>
          </div>

          {/* 4. Active Projects */}
          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-2xl p-4 sm:p-5 border border-info-border space-y-2 min-w-0">
            <div className="flex items-center justify-between gap-2 text-xs text-text-muted">
              <span className="font-bold font-['Tajawal'] truncate">المشاريع النشطة</span>
              <Folder className="w-4 h-4 text-info-text shrink-0" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-info-text font-mono">
              {activeProjects} <span className="text-xs text-text-muted font-sans">نشط ({completedProjects} مكتمل)</span>
            </div>
            <p className="text-[10px] text-text-muted">
              {completedSteps} من {totalSteps} خطوات منجزة
            </p>
          </div>
        </div>

        {/* 2 Columns: Recent Focus History & Projects Overview */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {/* Recent Focus Sessions */}
          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-3xl p-5 sm:p-6 border border-border-default space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-text-primary font-['Tajawal'] flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-warning-text shrink-0" />
                <span className="truncate">سجل جلسات التركيز الأخيرة</span>
              </h3>
              <span className="text-xs text-text-muted font-mono shrink-0">{focusStats.completedSessions} جلسات</span>
            </div>

            {focusStats.history.length === 0 ? (
              <div className="text-center py-8 text-xs text-text-muted">
                لم تسجل أي جلسات بومودورو بعد. ابدأ جلستك الأولى من قسم التركيز!
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {focusStats.history.slice(0, 10).map((session) => (
                  <div
                    key={session.id}
                    className="p-3 rounded-xl bg-bg-subtle border border-border-subtle flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-text-primary truncate">
                        {session.taskTitle || 'جلسة تركيز عام'}
                      </div>
                      <div className="text-[10px] text-text-muted font-mono">
                        {new Date(session.date).toLocaleString('ar-EG', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-warning-soft border border-warning-border text-warning-text font-bold font-mono shrink-0">
                      {session.minutes} دقيقة
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Project Progress Summary */}
          <div className="bg-bg-surface shadow-[var(--shadow-card)] rounded-3xl p-5 sm:p-6 border border-border-default space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-text-primary font-['Tajawal'] flex items-center gap-2 min-w-0">
                <Target className="w-4 h-4 text-space-text shrink-0" />
                <span className="truncate">مشاريع العمل ومحطات الإنجاز</span>
              </h3>
              <span className="text-xs text-text-muted shrink-0">{totalProjects} مشاريع</span>
            </div>

            {projects.length === 0 ? (
              <div className="text-center py-8 text-xs text-text-muted">
                لا توجد مشاريع عمل مسجلة بعد.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {projects.map((proj) => {
                  const pSteps = proj.steps || [];
                  const pDone = pSteps.filter((s) => s.isCompleted).length;
                  const pct = pSteps.length > 0 ? Math.round((pDone / pSteps.length) * 100) : 0;

                  return (
                    <div key={proj.id} className="p-3 rounded-xl bg-bg-subtle border border-border-subtle space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-text-primary truncate">{proj.title}</span>
                        <span className="font-mono text-space-text font-bold shrink-0">{pct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-bg-canvas overflow-hidden">
                        <div
                          className="h-full bg-space-primary transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-text-muted">
                        <span>الخطوات: {pDone} / {pSteps.length}</span>
                        {proj.nextActionTitle && (
                          <span className="text-space-text truncate max-w-[200px]">
                            التالي: {proj.nextActionTitle}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </SpaceShell>
  );
};
