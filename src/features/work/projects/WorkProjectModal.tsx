import React, { useState, useEffect, useMemo } from 'react';
import { appFeedback } from '../../../shared/ui/appFeedback';
import { Plus, Trash2, Calendar, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { HomeProject, ProjectStep, WorkFolder, Workstream } from '../../../types';
import { createWorkProject, updateProject } from '../../../db/projectQueries';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { DatePicker } from '../../../components/ui/date-picker';
import { WorkCompactSelect } from '../workspace/WorkCompactSelect';
import { WorkStatusesEditor } from '../workspace/WorkStatusesEditor';
import {
  DEFAULT_WORKSPACE_STATUSES,
  cloneStatuses,
  getNodeStatusConfig,
  makeNodeKey,
  saveNodeStatusConfig,
  type WorkNodeStatusConfig,
} from '../workspace/workStatusConfig';
import { WORK_LIST_PRESETS } from '../workspace/workSidebarPrefs';
import { Input } from '../../../components/ui/input';
import { WorkSmartTextarea } from '../workspace/WorkSmartTextarea';
import { WORKSTREAM_SWATCHES } from '../design/clickupTokens';
import { WorkEntityIcon } from '../design/workIconRegistry';

interface WorkProjectModalProps {
  dir?: 'ltr' | 'rtl';
  isOpen: boolean;
  onClose: () => void;
  onProjectSaved: () => void;
  initialProject?: HomeProject | null;
  workstreams?: Workstream[];
  folders?: WorkFolder[];
  defaultWorkstreamId?: string;
  defaultFolderId?: string | null;
}

const PROJECT_STATUS_OPTIONS = [
  { value: 'in_progress', label: 'قيد التنفيذ' },
  { value: 'backlog', label: 'مؤجل / انتظار' },
  { value: 'waiting', label: 'في الانتظار' },
  { value: 'completed', label: 'مكتمل' },
];

export const WorkProjectModal: React.FC<WorkProjectModalProps> = ({
  dir = 'rtl',
  isOpen,
  onClose,
  onProjectSaved,
  initialProject,
  workstreams = [],
  folders = [],
  defaultWorkstreamId,
  defaultFolderId,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'backlog' | 'in_progress' | 'waiting' | 'completed'>('in_progress');
  const [startDate, setStartDate] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [workstreamId, setWorkstreamId] = useState<string>('');
  const [folderId, setFolderId] = useState<string>('');
  const [color, setColor] = useState<string>('');
  const [hourlyRate, setHourlyRate] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [showStatuses, setShowStatuses] = useState(false);
  const [statusConfig, setStatusConfig] = useState<WorkNodeStatusConfig>({
    mode: 'inherit',
    statuses: cloneStatuses(DEFAULT_WORKSPACE_STATUSES),
  });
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
    setShowStatuses(false);
    setIsDevSetupExpanded(false);
    if (initialProject) {
      const savedStatus = getNodeStatusConfig(makeNodeKey('project', initialProject.id));
      setStatusConfig(
        savedStatus ?? { mode: 'inherit', statuses: cloneStatuses(DEFAULT_WORKSPACE_STATUSES) }
      );
      setTitle(initialProject.title);
      setDescription(initialProject.description || '');
      setStatus(initialProject.status);
      setStartDate(initialProject.startDate || '');
      setTargetDate(initialProject.targetDate || '');
      setWorkstreamId(initialProject.workstreamId || '');
      setFolderId(initialProject.folderId || '');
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
      setFolderId(defaultFolderId || '');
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
      setStatusConfig({ mode: 'inherit', statuses: cloneStatuses(DEFAULT_WORKSPACE_STATUSES) });
    }
  }, [initialProject, isOpen, defaultWorkstreamId, defaultFolderId]);

  const workstreamOptions = useMemo(
    () =>
      workstreams.map((ws) => ({
        value: ws.id,
        label: ws.name,
      })),
    [workstreams]
  );

  const folderOptions = useMemo(
    () =>
      folders
        .filter((f) => !workstreamId || f.workstreamId === workstreamId)
        .map((f) => ({
          value: f.id,
          label: f.name,
        })),
    [folders, workstreamId]
  );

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
    if (!title.trim() || saving) return;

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
    // Preserve an existing archived folder link when unchanged even if showArchived is false
    const unchangedExistingFolder =
      Boolean(initialProject) &&
      folderId === (initialProject?.folderId || '') &&
      workstreamId === (initialProject?.workstreamId || '');
    const validFolderId = unchangedExistingFolder
      ? initialProject?.folderId ?? null
      : folderId && folders.some((f) => f.id === folderId && (!workstreamId || f.workstreamId === workstreamId))
      ? folderId
      : null;
    const hierarchyMeta = {
      workstreamId: workstreamId || undefined,
      folderId: validFolderId,
      startDate: startDate || undefined,
      color: color || undefined,
      hourlyRate:
        parsedRate !== undefined && Number.isFinite(parsedRate) && parsedRate >= 0
          ? parsedRate
          : undefined,
    };

    setSaving(true);
    try {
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
        saveNodeStatusConfig(makeNodeKey('project', initialProject.id), statusConfig);
      } else {
        const created = await createWorkProject({
          title: title.trim(),
          description: description.trim() || undefined,
          status,
          targetDate: targetDate || undefined,
          steps: validSteps,
          ...hierarchyMeta,
          ...devContext,
        });
        if (statusConfig.mode === 'custom') {
          saveNodeStatusConfig(makeNodeKey('project', created.id), statusConfig);
        }
      }
      onProjectSaved();
      onClose();
    } catch (err) {
      console.error('Failed to save work project:', err);
      appFeedback.error(dir === 'rtl' ? 'تعذر حفظ المشروع' : 'Failed to save list');
    } finally {
      setSaving(false);
    }
  };

  const optionalFilledCount = [
    description.trim(),
    targetDate,
    status !== 'in_progress' ? status : '',
    repositoryUrl || devUrl || apiUrl || branch || runCommand || requiresVpn || setupNotes ? 'dev' : '',
  ].filter(Boolean).length;

  const applyPreset = (preset: (typeof WORK_LIST_PRESETS)[number]) => {
    setColor(preset.color);
    if (!description.trim()) setDescription(preset.description);
  };

  return (
    <ResponsiveOverlay
      open={isOpen}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      dir={dir}
      kind="form"
      title={initialProject ? 'تعديل مشروع عمل' : 'إنشاء مشروع / قائمة جديدة'}
      icon={<span className="text-lg shrink-0">📂</span>}
      desktopClassName="max-w-lg rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-lg"
      bodyClassName="py-4"
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 md:min-h-8 md:h-8 px-3 rounded-md border border-[var(--cu-border-strong)] text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            form="work-project-form"
            disabled={saving || !title.trim()}
            className="min-h-11 md:min-h-8 md:h-8 px-4 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-45"
          >
            {saving ? '...' : initialProject ? 'حفظ التعديلات' : 'إنشاء القائمة'}
          </button>
        </div>
      }
    >
      {/* Form Body */}
      <form onSubmit={handleSubmit} id="work-project-form" className="space-y-4">
          {/* Category / Preset Pills (new Lists only) */}
          {!initialProject && (
            <div className="flex flex-wrap items-center gap-1.5">
              {WORK_LIST_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={cn(
                    'min-h-11 md:min-h-7 px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors',
                    color === preset.color
                      ? 'border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)]'
                      : 'border-[var(--cu-border)] bg-[var(--cu-bg-app)] text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)]'
                  )}
                >
                  <WorkEntityIcon icon={preset.icon} className="w-3.5 h-3.5 shrink-0" />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Title */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
              <span>اسم المشروع</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
              <span className="rounded-md bg-danger-soft px-1.5 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
            </label>
            <Input
              required
              autoFocus
              dir="auto"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: إطلاق النسخة التجريبية للمنصة"
              className="min-h-11 md:min-h-9 rounded-md bg-bg-subtle"
            />
          </div>

          {/* ClickUp Hierarchy & Billing */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {workstreams.length > 0 && (
              <div>
                <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
                  المساحة (Workstream)
                </label>
                <WorkCompactSelect
                  dir={dir}
                  value={workstreamId}
                  onChange={(next) => {
                    setWorkstreamId(next);
                    if (folderId && !folders.some((f) => f.id === folderId && f.workstreamId === next)) {
                      setFolderId('');
                    }
                  }}
                  options={workstreamOptions}
                  placeholder="بدون مساحة"
                  emptyLabel="بدون مساحة"
                  variant="bordered"
                  ariaLabel="المساحة"
                />
              </div>
            )}
            {folderOptions.length > 0 && (
              <div>
                <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
                  المجلد (Folder)
                </label>
                <WorkCompactSelect
                  dir={dir}
                  value={folderId}
                  onChange={setFolderId}
                  options={folderOptions}
                  placeholder="مباشرة تحت المساحة"
                  emptyLabel="مباشرة تحت المساحة"
                  variant="bordered"
                  ariaLabel="المجلد"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
                سعر الساعة للمشروع (اختياري)
              </label>
              <Input
                type="number"
                min={0}
                step="any"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                placeholder="يتبع سعر المساحة إن تركته فارغاً"
                className="bg-bg-subtle text-xs font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
                تاريخ البداية (للـ Gantt)
              </label>
              <DatePicker
                value={startDate || null}
                onChange={(next) => setStartDate(next ?? '')}
                placeholder="اختر تاريخ البداية"
                showExpiryPresets={false}
                ariaLabel="تاريخ البداية"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
                لون المشروع
              </label>
              <div className="flex items-center gap-1 flex-wrap pt-1">
                {WORKSTREAM_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(color === swatch ? '' : swatch)}
                    className="min-w-11 min-h-11 md:min-w-6 md:min-h-6 rounded-md flex items-center justify-center cursor-pointer"
                    aria-label={swatch}
                  >
                    <span
                      className={cn(
                        'w-6 h-6 rounded-md transition-transform block',
                        color === swatch && 'ring-2 ring-offset-2 ring-offset-bg-surface-elevated ring-text-primary scale-105'
                      )}
                      style={{ backgroundColor: swatch }}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* ClickUp Statuses (Inherit from Folder/Space vs Custom) */}
          <div className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowStatuses((v) => !v)}
              className="w-full min-h-11 md:min-h-9 px-3 flex items-center justify-between text-xs font-bold text-[var(--cu-text-primary)] cursor-pointer hover:bg-[var(--cu-bg-surface-hover)]"
            >
              <span>{dir === 'rtl' ? 'حالات المهام (Statuses)' : 'Task statuses'}</span>
              <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-[var(--cu-text-muted)]">
                <span>{statusConfig.mode === 'custom' ? (dir === 'rtl' ? 'مخصصة' : 'Custom') : (dir === 'rtl' ? 'وراثة' : 'Inherit')}</span>
                <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', showStatuses && 'rotate-180')} />
              </span>
            </button>
            {showStatuses && (
              <div className="p-3 border-t border-[var(--cu-border)] bg-[var(--cu-bg-surface)]">
                <WorkStatusesEditor
                  dir={dir}
                  inheritLabel={
                    folderId
                      ? dir === 'rtl' ? 'وراثة من المجلد' : 'Inherit from Folder'
                      : workstreamId
                      ? dir === 'rtl' ? 'وراثة من المساحة' : 'Inherit from Space'
                      : dir === 'rtl' ? 'استخدام الحالات الافتراضية' : 'Use Workspace defaults'
                  }
                  value={statusConfig}
                  onChange={setStatusConfig}
                />
              </div>
            )}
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
                  <Input
                    dir="auto"
                    value={step.title}
                    onChange={(e) => handleStepTitleChange(idx, e.target.value)}
                    placeholder={`خطوة ${idx + 1}...`}
                    className="flex-1 min-w-0 text-xs"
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
              <Input
                dir="auto"
                value={newStepText}
                onChange={(e) => setNewStepText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddStep();
                  }
                }}
                placeholder="أضف خطوة تالية..."
                className="flex-1 min-w-0 text-xs"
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
          <div className="rounded-2xl border border-border-default bg-bg-subtle/50">
            <button
              type="button"
              onClick={() => setShowExtra((v) => !v)}
              aria-expanded={showExtra}
              className={cn(
                'flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-start text-xs font-bold text-text-primary transition-colors hover:bg-bg-subtle cursor-pointer',
                showExtra ? 'rounded-t-2xl' : 'rounded-2xl'
              )}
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
                  <WorkSmartTextarea
                    variant="bordered"
                    dir={dir}
                    value={description}
                    onChange={setDescription}
                    showToolbar
                    enableSlashMenu
                    minRows={2}
                    maxHeight={180}
                    placeholder="وصف مختصر لمخرجات المشروع..."
                  />
                </div>

                {/* Status & Target Date */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal']">
                      حالة المشروع
                    </label>
                    <WorkCompactSelect
                      dir={dir}
                      value={status}
                      onChange={(next) =>
                        setStatus(next as 'backlog' | 'in_progress' | 'waiting' | 'completed')
                      }
                      options={PROJECT_STATUS_OPTIONS}
                      searchable={false}
                      variant="bordered"
                      ariaLabel="حالة المشروع"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-text-secondary mb-1.5 font-['Tajawal'] flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-space-text" />
                      <span>تاريخ التسليم</span>
                    </label>
                    <DatePicker
                      value={targetDate || null}
                      onChange={(next) => setTargetDate(next ?? '')}
                      placeholder="بدون تاريخ تسليم"
                      presetContext="schedule"
                      ariaLabel="تاريخ التسليم"
                    />
                  </div>
                </div>

                {/* Developer Work OS Setup Context */}
                <div className="rounded-xl bg-bg-surface border border-border-default text-start">
                  <button
                    type="button"
                    onClick={() => setIsDevSetupExpanded(!isDevSetupExpanded)}
                    className={cn(
                      'w-full min-h-11 p-3.5 flex items-center justify-between gap-2 hover:bg-bg-subtle transition-colors cursor-pointer',
                      isDevSetupExpanded ? 'rounded-t-xl' : 'rounded-xl'
                    )}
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
                          <Input
                            type="url"
                            value={repositoryUrl}
                            onChange={(e) => setRepositoryUrl(e.target.value)}
                            placeholder="https://github.com/org/repo"
                            className="bg-bg-subtle text-xs font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-text-muted mb-1">بيئة التطوير (Dev URL)</label>
                          <Input
                            type="url"
                            value={devUrl}
                            onChange={(e) => setDevUrl(e.target.value)}
                            placeholder="http://localhost:3000"
                            className="bg-bg-subtle text-xs font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-text-muted mb-1">API / Swagger URL</label>
                          <Input
                            type="url"
                            value={apiUrl}
                            onChange={(e) => setApiUrl(e.target.value)}
                            placeholder="https://api.dev.domain/docs"
                            className="bg-bg-subtle text-xs font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-text-muted mb-1">الفرع الحالي (Branch)</label>
                          <Input
                            value={branch}
                            onChange={(e) => setBranch(e.target.value)}
                            placeholder="main أو feature/xyz"
                            className="bg-bg-subtle text-xs font-mono"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-bold text-text-muted mb-1">أمر التشغيل (Run Command)</label>
                          <Input
                            value={runCommand}
                            onChange={(e) => setRunCommand(e.target.value)}
                            placeholder="npm run dev أو docker-compose up"
                            className="bg-bg-subtle text-xs text-space-text font-mono"
                          />
                        </div>

                        <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-bg-subtle border border-border-subtle">
                          <span className="text-xs text-text-secondary font-medium font-['Tajawal']">
                            يتطلب اتصال VPN للعمل؟ 🔒
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={requiresVpn}
                            aria-label="يتطلب اتصال VPN"
                            onClick={() => setRequiresVpn((prev) => !prev)}
                            className={cn(
                              'w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center',
                              requiresVpn ? 'bg-space-primary justify-end' : 'bg-border-strong justify-start'
                            )}
                          >
                            <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                          </button>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-bold text-text-muted mb-1">ملاحظات الإعداد (Setup Notes)</label>
                          <WorkSmartTextarea
                            variant="bordered"
                            dir={dir}
                            value={setupNotes}
                            onChange={setSetupNotes}
                            showToolbar
                            enableSlashMenu
                            minRows={2}
                            maxHeight={180}
                            placeholder="متطلبات إضافية، خطوات تهيئة، أو اعتمادات محلية..."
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
    </ResponsiveOverlay>
  );
};
