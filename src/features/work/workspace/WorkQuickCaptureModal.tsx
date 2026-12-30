import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Flag, List, PenLine, Tag } from 'lucide-react';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';
import type { LifeProject, TaskPriority, Workstream } from '../../../types';
import { CLICKUP_PRIORITY_MAP } from '../design/clickupTokens';
import { ClickUpDateRangePicker } from './ClickUpDateRangePicker';
import { WorkCompactSelect } from './WorkCompactSelect';
import { WorkTagsPopover } from './WorkTagsPopover';
import { buildPriorityOptions } from './workTaskCellHelpers';
import {
  deriveQuickTaskFields,
  handleBulletTextareaKeyDown,
} from './workQuickCapture';

export interface QuickCaptureSubmitPayload {
  title: string;
  description?: string;
  projectId?: string;
  workstreamId?: string;
  priority?: TaskPriority;
  startDate?: string;
  dueDate?: string;
  tags?: string[];
}

interface WorkQuickCaptureModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dir?: 'ltr' | 'rtl';
  projects: LifeProject[];
  workstreams: Workstream[];
  defaultProjectId?: string;
  defaultWorkstreamId?: string;
  availableTags: string[];
  onSubmit: (payload: QuickCaptureSubmitPayload) => Promise<void>;
}

export const WorkQuickCaptureModal: React.FC<WorkQuickCaptureModalProps> = ({
  open,
  onOpenChange,
  dir = 'rtl',
  projects,
  workstreams,
  defaultProjectId,
  defaultWorkstreamId,
  availableTags,
  onSubmit,
}) => {
  const isRtl = dir === 'rtl';
  const [details, setDetails] = useState('');
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [workstreamId, setWorkstreamId] = useState('');
  const [priority, setPriority] = useState<TaskPriority | undefined>(undefined);
  const [startDate, setStartDate] = useState<string | undefined>(undefined);
  const [dueDate, setDueDate] = useState<string | undefined>(undefined);
  const [tags, setTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const detailsRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setProjectId(defaultProjectId ?? '');
    setWorkstreamId(defaultWorkstreamId ?? '');
    setPriority(undefined);
    setStartDate(undefined);
    setDueDate(undefined);
    setTags([]);
    requestAnimationFrame(() => detailsRef.current?.focus());
  }, [open, defaultProjectId, defaultWorkstreamId]);

  const activeProjects = useMemo(
    () => projects.filter((p) => !p.isArchived),
    [projects]
  );
  const activeWorkstreams = useMemo(
    () => workstreams.filter((w) => !w.isArchived),
    [workstreams]
  );
  const priorityOptions = useMemo(() => buildPriorityOptions(dir), [dir]);
  const derivedPreview = useMemo(
    () => deriveQuickTaskFields(title, details),
    [title, details]
  );

  const projectOptions = useMemo(
    () =>
      activeProjects.map((p) => ({
        value: p.id,
        label: p.title,
        color: p.color || '#3b82f6',
      })),
    [activeProjects]
  );

  const workstreamOptions = useMemo(
    () =>
      activeWorkstreams.map((ws) => ({
        value: ws.id,
        label: ws.name,
        color: ws.color,
      })),
    [activeWorkstreams]
  );

  const submit = async (keepOpen: boolean) => {
    const fields = deriveQuickTaskFields(title, details);
    if (!fields || saving) return;
    setSaving(true);
    try {
      await onSubmit({
        title: fields.title,
        description: fields.description,
        projectId: projectId || undefined,
        workstreamId: workstreamId || undefined,
        priority,
        startDate,
        dueDate,
        tags: tags.length > 0 ? tags : undefined,
      });
      setDetails('');
      setTitle('');
      if (keepOpen) {
        requestAnimationFrame(() => detailsRef.current?.focus());
      } else {
        onOpenChange(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const pMeta = priority ? CLICKUP_PRIORITY_MAP[priority] : null;

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={onOpenChange}
      dir={dir}
      kind="form"
      title={
        <span className="inline-flex items-center gap-2">
          <PenLine className="w-4 h-4 text-[var(--cu-accent)]" />
          <span>{isRtl ? 'التقاط سريع (التفاصيل أولاً)' : 'Quick Capture (Details First)'}</span>
        </span>
      }
      description={
        isRtl
          ? 'اكتب أفكارك أو تفاصيلك مباشرة — العنوان يُولَّد تلقائياً من أول سطر إن تركته فارغاً.'
          : 'Write details first — the title is auto-generated from the first line if left empty.'
      }
      desktopClassName="max-w-lg rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-2xl"
      bodyClassName="py-3"
    >
      <div className="space-y-3">
        {/* Primary Details Textarea (auto-focused first!) */}
        <div className="space-y-1">
          <textarea
            ref={detailsRef}
            dir="auto"
            rows={5}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            onKeyDown={(e) => {
              if (handleBulletTextareaKeyDown(e, details, setDetails)) return;
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void submit(true);
              }
            }}
            placeholder={
              isRtl
                ? 'اكتب التفاصيل أو الفكرة أو النقاط هنا... (جرّب "- " + Space للتعداد، وCtrl+Enter لحفظ وإضافة أخرى)'
                : 'Dump your details, notes, or bullets here... (try "- " + Space for bullets, Ctrl+Enter to save & add another)'
            }
            className="w-full p-3 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-sm leading-relaxed text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/20 resize-y min-h-[120px]"
          />
        </div>

        {/* Optional Title Input with live auto-title preview */}
        <div className="space-y-1">
          <input
            type="text"
            dir="auto"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void submit(true);
              }
            }}
            placeholder={
              !title && derivedPreview
                ? isRtl
                  ? `عنوان تلقائي: ${derivedPreview.title}`
                  : `Auto title: ${derivedPreview.title}`
                : isRtl
                ? 'عنوان المهمة (اختياري)...'
                : 'Task title (optional)...'
            }
            className="w-full h-9 px-3 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-xs font-semibold text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] placeholder:font-normal focus:outline-none focus:border-[var(--cu-accent)]"
          />
        </div>

        {/* Compact Metadata Strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          {activeWorkstreams.length > 0 && (
            <WorkCompactSelect
              dir={dir}
              fitContent
              allowClear
              variant="bordered"
              value={workstreamId}
              onChange={(val) => setWorkstreamId(val)}
              options={workstreamOptions}
              placeholder={isRtl ? 'المساحة' : 'Space'}
              emptyLabel={isRtl ? 'بدون مساحة' : 'No Space'}
              ariaLabel={isRtl ? 'المساحة' : 'Space'}
              className="h-8 text-[11.5px] max-w-[160px]"
            />
          )}
          {activeProjects.length > 0 && (
            <WorkCompactSelect
              dir={dir}
              fitContent
              allowClear
              variant="bordered"
              value={projectId}
              onChange={(val) => {
                setProjectId(val);
                const found = activeProjects.find((p) => p.id === val);
                if (found?.workstreamId) setWorkstreamId(found.workstreamId);
              }}
              options={projectOptions}
              placeholder={isRtl ? 'القائمة' : 'List'}
              emptyLabel={isRtl ? 'بدون قائمة' : 'No List'}
              ariaLabel={isRtl ? 'القائمة' : 'List'}
              className="h-8 text-[11.5px] max-w-[180px]"
            />
          )}
          {!activeProjects.length && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--cu-text-muted)]">
              <List className="w-3.5 h-3.5" />
            </span>
          )}

          <WorkCompactSelect
            dir={dir}
            fitContent
            allowClear
            variant="bordered"
            value={priority ?? ''}
            onChange={(val) => setPriority(val ? (val as TaskPriority) : undefined)}
            options={priorityOptions}
            searchable={false}
            menuWidth={160}
            ariaLabel={isRtl ? 'الأولوية' : 'Priority'}
            className="h-8 text-[11.5px]"
            renderTrigger={() => (
              <span className="inline-flex items-center gap-1">
                <Flag
                  className="w-3.5 h-3.5"
                  style={pMeta ? { color: pMeta.color, fill: pMeta.color } : undefined}
                />
                <span>
                  {pMeta ? (isRtl ? pMeta.labelAr : pMeta.labelEn) : isRtl ? 'أولوية' : 'Priority'}
                </span>
              </span>
            )}
          />

          <ClickUpDateRangePicker
            dir={dir}
            compact
            startDate={startDate}
            dueDate={dueDate}
            onChange={({ startDate: s, dueDate: d }) => {
              setStartDate(s);
              setDueDate(d);
            }}
            ariaLabel={isRtl ? 'التاريخ' : 'Dates'}
            className={cn(
              'h-8 px-2 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)]',
              !startDate && !dueDate && 'text-[var(--cu-text-muted)]'
            )}
          />
          {!startDate && !dueDate && <Calendar className="hidden" />}

          <WorkTagsPopover
            dir={dir}
            align="end"
            value={tags}
            availableTags={availableTags}
            onChange={setTags}
            placeholder=""
            ariaLabel={isRtl ? 'الوسوم' : 'Tags'}
            className="h-8 px-2 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] inline-flex items-center gap-1"
            renderTrigger={({ tags: t }) => (
              <span className="inline-flex items-center gap-1 text-[11.5px]">
                <Tag className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
                {t.length > 0 && <span className="font-semibold text-[var(--cu-accent)]">{t.length}</span>}
              </span>
            )}
          />
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--cu-border)]">
          <button
            type="button"
            disabled={saving}
            onClick={() => onOpenChange(false)}
            className="min-h-10 md:min-h-8 px-3 rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-surface)] text-xs font-semibold text-[var(--cu-text-secondary)] cursor-pointer"
          >
            {isRtl ? 'إغلاق' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={!derivedPreview || saving}
            onClick={() => void submit(true)}
            className="min-h-10 md:min-h-8 px-3 rounded-lg border border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-xs font-bold cursor-pointer disabled:opacity-45"
          >
            {isRtl ? 'حفظ وإضافة أخرى' : 'Save & add another'}
          </button>
          <button
            type="button"
            disabled={!derivedPreview || saving}
            onClick={() => void submit(false)}
            className="min-h-10 md:min-h-8 px-4 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold cursor-pointer disabled:opacity-45"
          >
            {saving ? '...' : isRtl ? 'حفظ المهمة' : 'Save task'}
          </button>
        </div>
      </div>
    </ResponsiveOverlay>
  );
};
