import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Trash2, Calendar, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { HomeProject, ProjectStep, Workstream } from '../../../types';
import { createWorkProject, updateProject } from '../../../db/projectQueries';
import { WORKSTREAM_SWATCHES } from '../design/clickupTokens';

interface WorkProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProjectSaved: () => void;
  initialProject?: HomeProject | null;
  workstreams?: Workstream[];
  defaultWorkstreamId?: string;
}

export const WorkProjectModal: React.FC<WorkProjectModalProps> = ({
  isOpen,
  onClose,
  onProjectSaved,
  initialProject,
  workstreams = [],
  defaultWorkstreamId,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'backlog' | 'in_progress' | 'waiting' | 'completed'>('in_progress');
  const [startDate, setStartDate] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [workstreamId, setWorkstreamId] = useState<string>('');
  const [color, setColor] = useState<string>('');
  const [hourlyRate, setHourlyRate] = useState<string>('');
  const [steps, setSteps] = useState<Array<{ id: string; title: string; isCompleted: boolean; order: number }>>([]);
  const [newStepText, setNewStepText] = useState('');

  // Work Project Hub Dev Context
  const [showExtra, setShowExtra] = useState(false);
  const [isDevSetupExpanded, setIsDevSetupExpanded] = useState(false);
  const [repositoryUrl, setRepositoryUrl] = useState('');
  const [devUrl, setDevUrl] = useState('');
  const [apiUrl, setApiUrl] = useState('');
  const [branch, setBranch] = useState('');
  const [runCommand, setRunCommand] = useState('');
  const [requiresVpn, setRequiresVpn] = useState(false);
  const [setupNotes, setSetupNotes] = useState('');

  useEffect(() => {
    setShowExtra(false);
    setIsDevSetupExpanded(false);
    if (initialProject) {
      setTitle(initialProject.title);
      setDescription(initialProject.description || '');
      setStatus(initialProject.status);
      setStartDate(initialProject.startDate || '');
      setTargetDate(initialProject.targetDate || '');
      setWorkstreamId(initialProject.workstreamId || '');
      setColor(initialProject.color || '');
      setHourlyRate(
        typeof initialProject.hourlyRate === 'number' ? String(initialProject.hourlyRate) : ''
      );
      setSteps(initialProject.steps || []);
      setRepositoryUrl(initialProject.repositoryUrl || '');
      setDevUrl(initialProject.devUrl || '');
      setApiUrl(initialProject.apiUrl || '');
      setBranch(initialProject.branch || '');
      setRunCommand(initialProject.runCommand || '');
      setRequiresVpn(Boolean(initialProject.requiresVpn));
      setSetupNotes(initialProject.setupNotes || '');
    } else {
      setTitle('');
      setDescription('');
      setStatus('in_progress');
      setStartDate('');
      setTargetDate('');
      setWorkstreamId(defaultWorkstreamId || '');
      setColor('');
      setHourlyRate('');
      setSteps([
        { id: `step_${Date.now()}_1`, title: '', isCompleted: false, order: 1 },
      ]);
      setRepositoryUrl('');
      setDevUrl('');
      setApiUrl('');
      setBranch('');
      setRunCommand('');
      setRequiresVpn(false);
      setSetupNotes('');
    }
  }, [initialProject, isOpen, defaultWorkstreamId]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  if (!isOpen) return null;

  const handleAddStep = () => {
    if (!newStepText.trim()) return;
    const newStep: ProjectStep = {
      id: `step_${Date.now()}_${steps.length + 1}`,
      title: newStepText.trim(),
      isCompleted: false,
      order: steps.length + 1,
    };
    setSteps([...steps, newStep]);
    setNewStepText('');
  };

  const handleRemoveStep = (idx: number) => {
    setSteps(steps.filter((_, i) => i !== idx));
  };

  const handleStepTitleChange = (idx: number, val: string) => {
    const next = [...steps];
    next[idx].title = val;
    setSteps(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    // Filter out completely empty steps
    const validSteps: ProjectStep[] = steps
      .filter((s) => s.title.trim().length > 0)
      .map((s, idx) => ({ ...s, order: idx + 1 }));

    const devContext = {
      repositoryUrl: repositoryUrl.trim() || undefined,
      devUrl: devUrl.trim() || undefined,
      apiUrl: apiUrl.trim() || undefined,
      branch: branch.trim() || undefined,
      runCommand: runCommand.trim() || undefined,
      requiresVpn: requiresVpn || undefined,
      setupNotes: setupNotes.trim() || undefined,
    };

    const parsedRate = hourlyRate.trim() ? Number(hourlyRate.trim()) : undefined;
    const hierarchyMeta = {
      workstreamId: workstreamId || undefined,
      startDate: startDate || undefined,
      color: color || undefined,
      hourlyRate:
        parsedRate !== undefined && Number.isFinite(parsedRate) && parsedRate >= 0
          ? parsedRate
          : undefined,
    };

    if (initialProject) {
      await updateProject(initialProject.id, {
        title: title.trim(),
        description: description.trim() || undefined,
        status,
        targetDate: targetDate || undefined,
        steps: validSteps,
        ...hierarchyMeta,
        ...devContext,
      });
    } else {
      await createWorkProject({
        title: title.trim(),
        description: description.trim() || undefined,
        status,
        targetDate: targetDate || undefined,
        steps: validSteps,
        ...hierarchyMeta,
        ...devContext,
      });
    }

    onProjectSaved();
    onClose();
  };

  const optionalFilledCount = [
    description.trim(),
    targetDate,
    status !== 'in_progress' ? status : '',
    repositoryUrl || devUrl || apiUrl || branch || runCommand || requiresVpn || setupNotes ? 'dev' : '',
  ].filter(Boolean).length;

  const modalContent = (
    <div
      className="fixed inset-0 z-[var(--z-overlay)] flex items-end md:items-center justify-center p-0 md:p-4 bg-[var(--bg-overlay)] backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative z-[var(--z-modal)] w-full max-w-lg bg-bg-surface-elevated rounded-t-3xl rounded-b-none md:rounded-3xl border border-border-default shadow-[var(--shadow-elevated)] text-right max-h-[90dvh] md:max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden"
        dir="rtl"
      >
        {/* Header (Sticky / Non-scrolling) */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-border-default bg-bg-surface shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xl shrink-0">📂</span>
            <h2 className="text-base sm:text-lg font-black text-text-primary font-['Tajawal'] truncate">
              {initialProject ? 'تعديل مشروع عمل' : 'إنشاء مشروع عمل جديد'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-11 min-h-11 p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-subtle flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} id="work-project-form" className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Title */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
              <span>اسم المشروع</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: إطلاق النسخة التجريبية للمنصة"
              className="w-full min-h-11 px-4 py-2.5 rounded-xl bg-bg-subtle border border-border-default text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
            />
          </div>

          {/* ClickUp Hierarchy & Billing (compact row) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {workstreams.length > 0 && (
              <div>
                <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
                  جهة العمل (Workstream)
                </label>
                <select
                  value={workstreamId}
                  onChange={(e) => setWorkstreamId(e.target.value)}
                  className="w-full min-h-10 px-3 py-2 rounded-xl bg-bg-subtle border border-border-default text-xs text-text-primary focus:outline-none focus:border-space-primary"
                >
                  <option value="">بدون جهة عمل</option>
                  {workstreams.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.icon ? `${ws.icon} ` : ''}
                      {ws.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
                سعر الساعة للمشروع (اختياري)
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                placeholder="يتبع سعر جهة العمل إن تركته فارغاً"
                className="w-full min-h-10 px-3 py-2 rounded-xl bg-bg-subtle border border-border-default text-xs font-mono text-text-primary focus:outline-none focus:border-space-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
                تاريخ البداية (للـ Gantt)
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-h-10 px-3 py-2 rounded-xl bg-bg-subtle border border-border-default text-xs font-mono text-text-primary focus:outline-none focus:border-space-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
                لون المشروع
              </label>
              <div className="flex items-center gap-1.5 flex-wrap pt-1.5">
                {WORKSTREAM_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(color === swatch ? '' : swatch)}
                    className={cn(
                      'w-5 h-5 rounded-md cursor-pointer transition-transform',
                      color === swatch && 'ring-2 ring-offset-2 ring-offset-bg-surface-elevated ring-text-primary scale-105'
                    )}
                    style={{ backgroundColor: swatch }}
                    aria-label={swatch}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Project Steps / Sequential Actions */}
          <div className="p-4 rounded-2xl bg-bg-subtle border border-border-default space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-text-primary font-['Tajawal']">
                خطوات المشروع المتسلسلة (Next Actions)
              </span>
              <span className="text-[10px] text-text-muted">
                أول خطوة غير منجزة تظهر في Today
              </span>
            </div>

            <div className="space-y-2">
              {steps.map((step, idx) => (
                <div key={step.id || idx} className="flex items-center gap-2">
                  <span className="w-5 text-center text-xs font-mono font-bold text-space-text shrink-0">
                    {idx + 1}
                  </span>
                  <input
                    type="text"
                    value={step.title}
                    onChange={(e) => handleStepTitleChange(idx, e.target.value)}
                    placeholder={`خطوة ${idx + 1}...`}
                    className="flex-1 min-w-0 min-h-11 px-3 py-1.5 rounded-lg bg-bg-surface border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveStep(idx)}
                    className="min-w-11 min-h-11 p-2 rounded-lg text-text-muted hover:text-danger-text hover:bg-danger-soft flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Quick add step */}
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={newStepText}
                onChange={(e) => setNewStepText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddStep();
                  }
                }}
                placeholder="أضف خطوة تالية..."
                className="flex-1 min-w-0 min-h-11 px-3 py-1.5 rounded-lg bg-bg-surface border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
              />
              <button
                type="button"
                onClick={handleAddStep}
                className="min-w-11 min-h-11 px-3 py-1.5 rounded-lg bg-space-soft text-space-text border border-space-border text-xs font-bold hover:opacity-90 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Collapsible Optional Details */}
          <div className="overflow-hidden rounded-2xl border border-border-default bg-bg-subtle/50">
            <button
              type="button"
              onClick={() => setShowExtra(v => !v)}
              aria-expanded={showExtra}
              className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-start text-xs font-bold text-text-primary transition-colors hover:bg-bg-subtle cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <span>تفاصيل إضافية (اختياري)</span>
                {optionalFilledCount > 0 && (
                  <span className="rounded-full bg-space-soft px-2 py-0.5 text-[10px] font-bold text-space-text tabular-nums">
                    {optionalFilledCount}
                  </span>
                )}
              </span>
              <ChevronDown
                className={cn(
                  'size-4 text-text-muted transition-transform duration-200',
                  showExtra && 'rotate-180'
                )}
              />
            </button>

            {showExtra && (
              <div className="space-y-3.5 border-t border-border-default p-4">
                {/* Description */}
                <div>
                  <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
                    الوصف أو الهدف الأساسي
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="وصف مختصر لمخرجات المشروع..."
                    className="w-full px-4 py-2.5 rounded-xl bg-bg-surface border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary resize-none"
                  />
                </div>

                {/* Compact 2-Column Status & Target Date */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
                      حالة المشروع
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as 'backlog' | 'in_progress' | 'waiting' | 'completed')}
                      className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-surface border border-border-default text-xs text-text-primary focus:outline-none focus:border-space-primary"
                    >
                      <option value="in_progress">قيد التنفيذ 🚀</option>
                      <option value="backlog">مؤجل / انتظار ⏳</option>
                      <option value="completed">مكتمل ✓</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal'] flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-space-text" />
                      <span>تاريخ التسليم</span>
                    </label>
                    <input
                      type="date"
                      value={targetDate}
                      onChange={(e) => setTargetDate(e.target.value)}
                      className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-surface border border-border-default text-xs text-text-primary focus:outline-none focus:border-space-primary"
                    />
                  </div>
                </div>

                {/* Developer Work OS Setup Context (Collapsible) */}
                <div className="rounded-xl bg-bg-surface border border-border-default overflow-hidden text-right">
                  <button
                    type="button"
                    onClick={() => setIsDevSetupExpanded(!isDevSetupExpanded)}
                    className="w-full min-h-11 p-3.5 flex items-center justify-between gap-2 hover:bg-bg-subtle transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="shrink-0">💻</span>
                      <span className="text-xs font-bold text-text-primary font-['Tajawal'] truncate">
                        إعدادات وبيئة عمل المشروع (Dev Setup)
                      </span>
                      {(repositoryUrl || devUrl || apiUrl || branch || runCommand || requiresVpn || setupNotes) && (
                        <span className="w-2 h-2 rounded-full bg-space-primary shrink-0" />
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-text-muted text-xs shrink-0">
                      <span className="text-[10px]">
                        {isDevSetupExpanded ? 'إخفاء' : 'عرض'}
                      </span>
                      {isDevSetupExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </div>
                  </button>

                  {isDevSetupExpanded && (
                    <div className="p-4 pt-3 space-y-3 border-t border-border-subtle">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-text-muted mb-1">رابط المستودع (Repository)</label>
                          <input
                            type="url"
                            value={repositoryUrl}
                            onChange={(e) => setRepositoryUrl(e.target.value)}
                            placeholder="https://github.com/org/repo"
                            className="w-full min-h-11 px-3 py-1.5 rounded-lg bg-bg-subtle border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-text-muted mb-1">بيئة التطوير (Dev URL)</label>
                          <input
                            type="url"
                            value={devUrl}
                            onChange={(e) => setDevUrl(e.target.value)}
                            placeholder="http://localhost:3000"
                            className="w-full min-h-11 px-3 py-1.5 rounded-lg bg-bg-subtle border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-text-muted mb-1">API / Swagger URL</label>
                          <input
                            type="url"
                            value={apiUrl}
                            onChange={(e) => setApiUrl(e.target.value)}
                            placeholder="https://api.dev.domain/docs"
                            className="w-full min-h-11 px-3 py-1.5 rounded-lg bg-bg-subtle border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-text-muted mb-1">الفرع الحالي (Branch)</label>
                          <input
                            type="text"
                            value={branch}
                            onChange={(e) => setBranch(e.target.value)}
                            placeholder="main أو feature/xyz"
                            className="w-full min-h-11 px-3 py-1.5 rounded-lg bg-bg-subtle border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary font-mono"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-bold text-text-muted mb-1">أمر التشغيل (Run Command)</label>
                          <input
                            type="text"
                            value={runCommand}
                            onChange={(e) => setRunCommand(e.target.value)}
                            placeholder="npm run dev أو docker-compose up"
                            className="w-full min-h-11 px-3 py-1.5 rounded-lg bg-bg-subtle border border-border-default text-xs text-space-text placeholder:text-text-muted focus:outline-none focus:border-space-primary font-mono"
                          />
                        </div>

                        <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-bg-subtle border border-border-subtle">
                          <span className="text-xs text-text-secondary font-medium font-['Tajawal']">
                            يتطلب اتصال VPN للعمل؟
                          </span>
                          <label className="flex items-center gap-2 cursor-pointer text-xs text-text-muted min-h-11">
                            <input
                              type="checkbox"
                              checked={requiresVpn}
                              onChange={(e) => setRequiresVpn(e.target.checked)}
                              className="w-4 h-4 rounded border-border-strong accent-space-primary"
                            />
                            <span>نعم، يحتاج VPN 🔒</span>
                          </label>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-bold text-text-muted mb-1">ملاحظات الإعداد (Setup Notes)</label>
                          <textarea
                            rows={2}
                            value={setupNotes}
                            onChange={(e) => setSetupNotes(e.target.value)}
                            placeholder="متطلبات إضافية، خطوات تهيئة، أو اعتمادات محلية..."
                            className="w-full px-3 py-2 rounded-lg bg-bg-subtle border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary resize-none font-['Tajawal']"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </form>

        {/* Footer (Sticky / Non-scrolling) */}
        <div className="flex items-center justify-end gap-2.5 p-4 sm:p-5 border-t border-border-default bg-bg-surface shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-4 py-2 rounded-xl text-xs font-bold text-text-secondary hover:text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            form="work-project-form"
            className="min-h-11 px-5 py-2.5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black shadow-lg hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
          >
            {initialProject ? 'حفظ التعديلات' : 'إنشاء المشروع'}
          </button>
        </div>
      </div>
    </div>
  );

  return (!mounted || typeof document === 'undefined') ? null : createPortal(modalContent, document.body);
};
