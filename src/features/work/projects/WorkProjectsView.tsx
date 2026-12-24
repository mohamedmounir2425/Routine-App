import React, { useState, useEffect } from 'react';
import { Plus, Check, Trash2, Edit3, Calendar, Folder, ArrowRight } from 'lucide-react';
import { HomeProject } from '../../../types';
import { getWorkProjects, completeProjectStep, deleteProject } from '../../../db/projectQueries';
import { SpaceShell } from '../../../components/layout/SpaceShell';
import { WorkProjectModal } from './WorkProjectModal';
import { ProjectHubModal } from './ProjectHubModal';

export const WorkProjectsView: React.FC = () => {
  const [projects, setProjects] = useState<HomeProject[]>([]);
  const [filter, setFilter] = useState<'all' | 'in_progress' | 'completed'>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<HomeProject | null>(null);
  const [selectedHubProject, setSelectedHubProject] = useState<HomeProject | null>(null);
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);

  const loadProjects = async () => {
    const list = await getWorkProjects();
    setProjects(list);
  };

  useEffect(() => {
    loadProjects();
  }, []);

  const handleCompleteStep = async (projectId: string, stepId: string) => {
    await completeProjectStep(projectId, stepId);
    await loadProjects();
  };

  const handleDelete = async (projectId: string) => {
    if (window.confirm('هل أنت متأكد من حذف هذا المشروع وكافة خطواته؟')) {
      await deleteProject(projectId);
      await loadProjects();
    }
  };

  const filteredProjects = projects.filter((p) => {
    if (filter === 'in_progress') return p.status !== 'completed';
    if (filter === 'completed') return p.status === 'completed';
    return true;
  });

  return (
    <SpaceShell
      icon="💼"
      title="مشاريع العمل والخطط التنفيذية"
      subtitle="تفكيك المشاريع المعقدة إلى خطوات متسلسلة وتصعيد الخطوة القادمة فوراً"
      actions={
        <button
          onClick={() => {
            setEditingProject(null);
            setIsModalOpen(true);
          }}
          className="min-h-11 flex items-center gap-1.5 px-4 py-2 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg font-black text-xs transition-all shadow-lg active:scale-95 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>مشروع جديد</span>
        </button>
      }
    >
      <div className="space-y-5 pb-20">
        {/* Filter Tabs */}
        <div className="flex items-center gap-2 text-xs overflow-x-auto max-w-full pb-1 no-scrollbar">
          <button
            onClick={() => setFilter('all')}
            className={`min-h-11 px-3.5 py-2 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
              filter === 'all'
                ? 'bg-space-soft text-space-text border-space-border'
                : 'border-transparent text-text-muted hover:bg-bg-subtle hover:text-text-primary'
            }`}
          >
            جميع المشاريع ({projects.length})
          </button>
          <button
            onClick={() => setFilter('in_progress')}
            className={`min-h-11 px-3.5 py-2 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
              filter === 'in_progress'
                ? 'bg-space-soft text-space-text border-space-border'
                : 'border-transparent text-text-muted hover:bg-bg-subtle hover:text-text-primary'
            }`}
          >
            قيد التنفيذ ({projects.filter((p) => p.status !== 'completed').length}) 🚀
          </button>
          <button
            onClick={() => setFilter('completed')}
            className={`min-h-11 px-3.5 py-2 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
              filter === 'completed'
                ? 'bg-success-soft text-success-text border-success-border'
                : 'border-transparent text-text-muted hover:bg-bg-subtle hover:text-text-primary'
            }`}
          >
            المكتملة ({projects.filter((p) => p.status === 'completed').length}) ✓
          </button>
        </div>

        {/* Projects List */}
        <div className="space-y-4">
          {filteredProjects.length === 0 ? (
            <div className="bg-bg-surface shadow-[var(--shadow-card)] border border-border-default rounded-3xl p-10 sm:p-12 text-center space-y-3">
              <Folder className="w-12 h-12 text-text-muted mx-auto" />
              <p className="text-sm font-bold text-text-muted font-['Tajawal']">
                لا توجد مشاريع عمل مسجلة في هذا التصنيف. ابدأ بإنشاء أول مشروع!
              </p>
            </div>
          ) : (
            filteredProjects.map((project) => {
              const steps = project.steps || [];
              const completedSteps = steps.filter((s) => s.isCompleted).length;
              const progressPct = steps.length > 0 ? Math.round((completedSteps / steps.length) * 100) : 0;
              const isExpanded = expandedProjectId === project.id;

              return (
                <div
                  key={project.id}
                  className="bg-bg-surface shadow-[var(--shadow-card)] rounded-3xl p-5 sm:p-6 border border-border-default space-y-4 transition-all hover:border-border-strong min-w-0"
                >
                  {/* Top: Header & Status */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="w-2.5 h-2.5 rounded-full bg-space-primary shrink-0" />
                        <button
                          type="button"
                          onClick={() => setSelectedHubProject(project)}
                          className="text-base sm:text-lg font-black text-text-primary font-['Tajawal'] hover:text-space-text transition-colors text-right cursor-pointer flex items-center gap-1.5 group min-w-0"
                          title="فتح لوحة المشروع (Project Hub)"
                        >
                          <span className="truncate">{project.title}</span>
                          <span className="text-xs px-2 py-0.5 rounded-lg bg-space-soft text-space-text opacity-85 group-hover:opacity-100 font-normal shrink-0">
                            Hub ⚡
                          </span>
                        </button>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                          project.status === 'completed'
                            ? 'bg-success-soft text-success-text border-success-border'
                            : 'bg-space-soft text-space-text border-space-border'
                        }`}>
                          {project.status === 'completed' ? 'مكتمل ✓' : 'قيد التنفيذ 🚀'}
                        </span>
                      </div>

                      {project.description && (
                        <p className="text-xs text-text-muted break-words">
                          {project.description}
                        </p>
                      )}
                    </div>

                    {/* Meta & Actions */}
                    <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto shrink-0">
                      {project.targetDate && (
                        <span className="px-2.5 py-1.5 rounded-xl bg-bg-subtle border border-border-default text-[11px] text-text-secondary flex items-center gap-1.5 font-mono">
                          <Calendar className="w-3.5 h-3.5 text-space-text shrink-0" />
                          <span>{project.targetDate}</span>
                        </span>
                      )}

                      <button
                        onClick={() => setSelectedHubProject(project)}
                        className="min-h-11 px-3 py-1.5 rounded-xl bg-space-soft hover:opacity-90 text-space-text border border-space-border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                        title="فتح Project Hub"
                      >
                        <Folder className="w-3.5 h-3.5 shrink-0" />
                        <span>لوحة المشروع</span>
                      </button>

                      <button
                        onClick={() => {
                          setEditingProject(project);
                          setIsModalOpen(true);
                        }}
                        className="min-w-11 min-h-11 p-2.5 rounded-xl bg-bg-subtle border border-border-default text-text-muted hover:text-text-primary flex items-center justify-center transition-colors cursor-pointer"
                        title="تعديل المشروع"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => handleDelete(project.id)}
                        className="min-w-11 min-h-11 p-2.5 rounded-xl bg-bg-subtle border border-border-default text-text-muted hover:text-danger-text hover:border-danger-border flex items-center justify-center transition-colors cursor-pointer"
                        title="حذف المشروع"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-text-muted">
                      <span>إنجاز الخطوات: {completedSteps} من {steps.length}</span>
                      <span className="font-mono font-bold text-space-text">{progressPct}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-bg-subtle overflow-hidden">
                      <div
                        className="h-full bg-space-primary transition-all duration-500"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Highlighted Next Action Banner */}
                  {project.nextActionTitle && project.nextActionId && (
                    <div className="p-3.5 rounded-2xl bg-space-soft border border-space-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="px-2 py-0.5 rounded-md bg-bg-surface border border-space-border text-space-text font-bold text-[10px] shrink-0">
                          الخطوة التالية (Next Action)
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-text-primary break-words">
                          {project.nextActionTitle}
                        </span>
                      </div>

                      <button
                        onClick={() => handleCompleteStep(project.id, project.nextActionId!)}
                        className="min-h-11 flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg font-bold text-xs shadow-md active:scale-95 transition-all cursor-pointer self-end sm:self-auto shrink-0"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                        <span>إنجاز الخطوة</span>
                      </button>
                    </div>
                  )}

                  {/* Steps Checklist Toggle */}
                  <div className="pt-1">
                    <button
                      onClick={() => setExpandedProjectId(isExpanded ? null : project.id)}
                      className="min-h-11 text-xs font-bold text-space-text hover:opacity-80 flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>{isExpanded ? 'إخفاء تفاصيل الخطوات' : `عرض جميع الخطوات (${steps.length})`}</span>
                      <ArrowRight className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-90' : 'rtl:-scale-x-100'}`} />
                    </button>

                    {isExpanded && (
                      <div className="mt-2 space-y-2 border-r-2 border-space-border pr-3 animate-in fade-in duration-200">
                        {steps.map((step, idx) => (
                          <div
                            key={step.id || idx}
                            className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                              step.isCompleted
                                ? 'bg-bg-subtle border-border-subtle text-text-muted line-through'
                                : 'bg-bg-canvas border-border-default text-text-primary'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 flex-1 min-w-0">
                              <button
                                onClick={() => handleCompleteStep(project.id, step.id)}
                                disabled={step.isCompleted}
                                className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-all ${
                                  step.isCompleted
                                    ? 'bg-space-primary border-space-primary text-space-primary-fg cursor-default'
                                    : 'border-border-strong hover:border-space-primary cursor-pointer'
                                }`}
                              >
                                {step.isCompleted && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                              </button>
                              <span className="truncate">{step.title}</span>
                            </div>

                            {step.completedAt && (
                              <span className="text-[10px] text-text-muted font-mono shrink-0">
                                {new Date(step.completedAt).toLocaleDateString('ar-EG')}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Project Modal (Edit / Create) */}
      <WorkProjectModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingProject(null);
        }}
        onProjectSaved={loadProjects}
        initialProject={editingProject}
      />

      {/* Project Hub Modal */}
      <ProjectHubModal
        isOpen={Boolean(selectedHubProject)}
        project={selectedHubProject}
        onClose={() => setSelectedHubProject(null)}
        onEditProject={(p) => {
          setEditingProject(p);
          setIsModalOpen(true);
        }}
        onProjectUpdated={loadProjects}
      />
    </SpaceShell>
  );
};
