import { HomePanel } from '../components/HomeLayouts';
import { HomeButton } from '../components/HomeButton';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import { HomeWorkflowDialog } from '../HomeWorkflowDialog';
import { ConfirmOverlay } from '../../../components/ui/ResponsiveOverlay';
import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, Calendar, Folder, StickyNote } from 'lucide-react';
import { DatePicker } from '../../../components/ui/date-picker';
import {
  HomeFocusSection,
  HomeSectionLauncher,
  HomeSegmentedControl,
  HomeSummaryPill,
  useFormFocusSection,
} from '../components/HomeFormPrimitives';
import { HomeProject, ProjectStep } from '../../../types';
import { createHomeProject, updateProject, advanceToNextAction } from '../../../db/projectQueries';

interface HomeProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProjectSaved: () => void;
  initialProject?: HomeProject | null;
  onSaveProjectOverride?: (project: HomeProject, isNew: boolean) => Promise<void>;
}

export const HomeProjectModal: React.FC<HomeProjectModalProps> = ({
  isOpen,
  onClose,
  onProjectSaved,
  initialProject,
  onSaveProjectOverride,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'backlog' | 'in_progress' | 'waiting' | 'completed'>('in_progress');
  const [targetDate, setTargetDate] = useState('');
  const [reviewDate, setReviewDate] = useState('');
  const [steps, setSteps] = useState<Array<{ id: string; title: string; isCompleted: boolean; order: number }>>([]);
  const [newStepText, setNewStepText] = useState('');
  const focus = useFormFocusSection<'steps' | 'timeline' | 'desc'>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    setConfirmDiscard(false);
    focus.resetFocus(null);
    if (initialProject) {
      setTitle(initialProject.title);
      setDescription(initialProject.description || '');
      setStatus(initialProject.status);
      setTargetDate(initialProject.targetDate || '');
      setReviewDate(initialProject.reviewDate || '');
      setSteps(initialProject.steps || []);
    } else {
      setTitle('');
      setDescription('');
      setStatus('in_progress');
      setTargetDate('');
      setReviewDate('');
      setSteps([
        { id: `step_${Date.now()}_1`, title: '', isCompleted: false, order: 1 },
      ]);
    }
  }, [initialProject, isOpen]);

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

    const validSteps: ProjectStep[] = steps
      .filter((s) => s.title.trim().length > 0)
      .map((s, idx) => ({ ...s, order: idx + 1 }));

    if (onSaveProjectOverride) {
      if (initialProject) {
        const updated = advanceToNextAction({
          ...initialProject,
          title: title.trim(),
          description: description.trim() || undefined,
          status,
          targetDate: targetDate || undefined,
          reviewDate: reviewDate || undefined,
          steps: validSteps,
        });
        await onSaveProjectOverride(updated, false);
      } else {
        const created = advanceToNextAction({
          id: `proj_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          spaceId: 'home',
          title: title.trim(),
          description: description.trim() || undefined,
          status,
          targetDate: targetDate || undefined,
          reviewDate: reviewDate || undefined,
          steps: validSteps,
          createdAt: new Date().toISOString(),
        });
        await onSaveProjectOverride(created, true);
      }
    } else if (initialProject) {
      await updateProject(initialProject.id, {
        title: title.trim(),
        description: description.trim() || undefined,
        status,
        targetDate: targetDate || undefined,
        reviewDate: reviewDate || undefined,
        steps: validSteps,
      });
    } else {
      await createHomeProject({
        title: title.trim(),
        description: description.trim() || undefined,
        status,
        targetDate: targetDate || undefined,
        reviewDate: reviewDate || undefined,
        steps: validSteps,
      });
    }

    onProjectSaved();
    onClose();
  };

  const dirty = initialProject
    ? (
        title !== initialProject.title ||
        description !== (initialProject.description || '') ||
        status !== initialProject.status ||
        targetDate !== (initialProject.targetDate || '') ||
        reviewDate !== (initialProject.reviewDate || '') ||
        JSON.stringify(steps) !== JSON.stringify(initialProject.steps || [])
      )
    : Boolean(title.trim() || description.trim() || targetDate || reviewDate || newStepText.trim() || steps.some(s => s.title.trim()));

  const requestClose = () => {
    if (dirty) setConfirmDiscard(true);
    else onClose();
  };

  return (
    <>
    <HomeWorkflowDialog open={isOpen} onClose={requestClose} title="مشروع منزلي">
      <HomePanel className="home-form-surface relative min-h-0 flex-1 max-w-lg touch-pan-y overflow-y-auto overscroll-contain p-4 sm:p-6 text-right no-scrollbar w-full border-0 bg-home-panel font-home text-home-text shadow-none">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-home-border mb-5">
          <HomeButton icon={<X className="w-5 h-5" />}
            aria-label="إغلاق النافذة"
            onClick={requestClose}
            className="p-2 rounded-xl text-home-muted hover:text-home-text hover:bg-home-selection transition-colors cursor-pointer"
          >
          </HomeButton>
          <div className="flex items-center gap-2">
            <span className="text-xl">🏠</span>
            <h2 className="text-lg font-black text-home-text">
              {initialProject ? 'تعديل مشروع منزلي' : 'مشروع منزلي جديد'}
            </h2>
          </div>
        </div>

        {/* Form */}
        <form id="home-project-form" onSubmit={handleSubmit} className="flex flex-col gap-4 [&>*]:shrink-0">
          {/* Title */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary mb-1.5">
              <span>اسم المشروع المنزلي</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
            </label>
            <Input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: تجديد دهان غرفة المعيشة، تركيب شفاط المطبخ..."
              required
              className="w-full"
            />
          </div>

          {(() => {
            const filledSteps = steps.filter(s => s.title.trim());
            const hasTimeline = status !== 'in_progress' || Boolean(targetDate || reviewDate);
            const hasDesc = Boolean(description.trim());
            const showTimeline = hasTimeline || focus.activeSection === 'timeline';
            const showDesc = hasDesc || focus.activeSection === 'desc';
            const statusLabel =
              status === 'in_progress'
                ? 'قيد التنفيذ'
                : status === 'backlog'
                  ? 'لاحقًا'
                  : status === 'waiting'
                    ? 'معلق'
                    : 'مكتمل';

            return (
              <>
                <HomeFocusSection
                  title="خطوات المشروع المتسلسلة"
                  icon={<Folder />}
                  badge={filledSteps.length > 0 ? filledSteps.length : undefined}
                  desktopMaxWidth="max-w-lg"
                  open={focus.isOpen('steps')}
                  onOpen={() => focus.openSection('steps')}
                  onDone={() => focus.closeSection('steps')}
                  emptySummary="لم تُضف خطوات بعد"
                  summary={
                    filledSteps.length > 0 ? (
                      <>
                        <HomeSummaryPill tone="primary">
                          {filledSteps.length} خطوات
                        </HomeSummaryPill>
                        <HomeSummaryPill className="max-w-[180px]">
                          {filledSteps[0].title.trim()}
                        </HomeSummaryPill>
                      </>
                    ) : undefined
                  }
                >
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1 no-scrollbar">
                    {steps.map((step, idx) => (
                      <div key={step.id || idx} data-focus-card className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-space-soft text-space-text border border-space-border text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {idx + 1}
                        </span>
                        <Input
                          type="text"
                          value={step.title}
                          onChange={(e) => handleStepTitleChange(idx, e.target.value)}
                          placeholder={`الخطوة ${idx + 1}...`}
                          className="h-10 w-full"
                        />
                        {steps.length > 1 && (
                          <HomeButton icon={<Trash2 className="w-3.5 h-3.5" />}
                            type="button"
                            onClick={() => handleRemoveStep(idx)}
                            className="p-1.5 rounded-lg text-text-muted hover:text-danger-text hover:bg-danger-soft transition-colors cursor-pointer"
                          >
                          </HomeButton>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <Input
                      type="text"
                      value={newStepText}
                      onChange={(e) => setNewStepText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddStep();
                        }
                      }}
                      placeholder="أضف خطوة جديدة…"
                      className="h-10 w-full"
                    />
                    <HomeButton
                      type="button"
                      onClick={handleAddStep}
                      className="px-3.5 py-2 rounded-xl bg-space-soft hover:opacity-90 text-space-text border border-space-border text-xs font-bold flex items-center gap-1 cursor-pointer transition-all shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة</span>
                    </HomeButton>
                  </div>
                </HomeFocusSection>

                {showTimeline && (
                  <HomeFocusSection
                    title="الحالة والمواعيد"
                    icon={<Calendar />}
                    desktopMaxWidth="max-w-lg"
                    open={focus.isOpen('timeline')}
                    onOpen={() => focus.openSection('timeline')}
                    onDone={() => focus.closeSection('timeline')}
                    onClear={() => {
                      setStatus('in_progress');
                      setTargetDate('');
                      setReviewDate('');
                    }}
                    isEmptyOptional={!hasTimeline}
                    summary={
                      <>
                        <HomeSummaryPill
                          tone={
                            status === 'completed'
                              ? 'success'
                              : status === 'backlog'
                                ? 'warning'
                                : 'primary'
                          }
                        >
                          {statusLabel}
                        </HomeSummaryPill>
                        {targetDate && <HomeSummaryPill>{targetDate}</HomeSummaryPill>}
                        {reviewDate && (
                          <HomeSummaryPill>مراجعة: {reviewDate}</HomeSummaryPill>
                        )}
                      </>
                    }
                  >
                    <HomeSegmentedControl
                      label="حالة المشروع"
                      value={status}
                      onChange={setStatus}
                      options={[
                        { value: 'in_progress', label: 'قيد التنفيذ', tone: 'primary' },
                        { value: 'backlog', label: 'لاحقًا', tone: 'warning' },
                        { value: 'waiting', label: 'معلق', tone: 'info' },
                        { value: 'completed', label: 'مكتمل', tone: 'success' },
                      ]}
                    />

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="flex flex-col gap-1.5">
                        <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary">
                          <Calendar className="w-3.5 h-3.5 text-space-text" />
                          <span>الموعد المستهدف</span>
                        </label>
                        <DatePicker
                          ariaLabel="الموعد المستهدف"
                          presetContext="schedule"
                          value={targetDate || null}
                          onChange={val => setTargetDate(val ?? '')}
                          placeholder="اختر الموعد المستهدف…"
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary">
                          <Calendar className="w-3.5 h-3.5 text-space-text" />
                          <span>تاريخ المراجعة الدورية</span>
                        </label>
                        <DatePicker
                          ariaLabel="تاريخ المراجعة الدورية"
                          presetContext="schedule"
                          value={reviewDate || null}
                          onChange={val => setReviewDate(val ?? '')}
                          placeholder="اختر تاريخ المراجعة…"
                        />
                      </div>
                    </div>
                  </HomeFocusSection>
                )}

                {showDesc && (
                  <HomeFocusSection
                    title="وصف المشروع وهدفه"
                    icon={<StickyNote />}
                    open={focus.isOpen('desc')}
                    onOpen={() => focus.openSection('desc')}
                    onDone={() => focus.closeSection('desc')}
                    onClear={() => setDescription('')}
                    isEmptyOptional={!hasDesc}
                    summary={
                      <HomeSummaryPill className="max-w-[220px]">
                        {description.trim()}
                      </HomeSummaryPill>
                    }
                  >
                    <Textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="ما هي النتيجة المرجوة من هذا المشروع المنزلي؟"
                      rows={2}
                      className="w-full"
                    />
                  </HomeFocusSection>
                )}

                <HomeSectionLauncher
                  title="إضافة تفاصيل للمشروع:"
                  items={[
                    ...(!showTimeline
                      ? [{ key: 'timeline', label: 'الحالة والمواعيد', onOpen: () => focus.openSection('timeline') }]
                      : []),
                    ...(!showDesc
                      ? [{ key: 'desc', label: 'وصف المشروع وهدفه', onOpen: () => focus.openSection('desc') }]
                      : []),
                  ]}
                />
              </>
            );
          })()}

        </form>
      </HomePanel>
      <footer className="flex shrink-0 items-center justify-end gap-2.5 border-t border-home-border bg-home-panel px-4 py-3 sm:px-6">
        <HomeButton
          type="button"
          onClick={requestClose}
          className="px-4 py-2 rounded-xl text-xs font-bold text-home-muted hover:text-home-text hover:bg-home-raised transition-colors cursor-pointer"
        >
          إلغاء
        </HomeButton>
        <HomeButton
          variant="primary"
          type="submit"
          form="home-project-form"
          className="shrink-0"
        >
          {initialProject ? 'حفظ التعديلات' : 'إنشاء المشروع'}
        </HomeButton>
      </footer>
    </HomeWorkflowDialog>
    <ConfirmOverlay
      open={confirmDiscard}
      title="تغييرات غير محفوظة"
      description="لديك تعديلات لم تُحفظ بعد. هل تريد تجاهلها وإغلاق النافذة؟"
      confirmLabel="تجاهل وإغلاق"
      cancelLabel="متابعة التعديل"
      tone="warning"
      onCancel={() => setConfirmDiscard(false)}
      onConfirm={() => {
        setConfirmDiscard(false);
        onClose();
      }}
    />
    </>
  );
};
