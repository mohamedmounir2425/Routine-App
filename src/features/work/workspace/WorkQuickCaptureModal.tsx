import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Flag, Image as ImageIcon, List, Maximize2, PenLine, Tag, X } from 'lucide-react';
import { isImageMimeType } from '../../../db/taskAttachmentStorage';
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
  pendingFiles?: File[];
  openInDetails?: boolean;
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
  const [stagedImages, setStagedImages] = useState<
    Array<{ id: string; file: File; previewUrl: string }>
  >([]);
  const [saving, setSaving] = useState(false);
  const detailsRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stagedImagesRef = useRef(stagedImages);
  stagedImagesRef.current = stagedImages;

  const clearStagedImages = useCallback(() => {
    setStagedImages((prev) => {
      for (const item of prev) URL.revokeObjectURL(item.previewUrl);
      return [];
    });
  }, []);

  useEffect(() => {
    return () => {
      for (const item of stagedImagesRef.current) URL.revokeObjectURL(item.previewUrl);
    };
  }, []);

  const stageImageFiles = useCallback((files: File[]) => {
    const imgs = files.filter((f) => isImageMimeType(f.type));
    if (imgs.length === 0) return;
    setStagedImages((prev) => {
      const seen = new Set(prev.map((p) => `${p.file.name}:${p.file.size}:${p.file.lastModified}`));
      const next = [...prev];
      for (const file of imgs) {
        const key = `${file.name}:${file.size}:${file.lastModified}`;
        if (seen.has(key)) continue;
        seen.add(key);
        next.push({
          id: `qcimg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          file,
          previewUrl: URL.createObjectURL(file),
        });
      }
      return next;
    });
  }, []);

  const removeStagedImage = useCallback((id: string) => {
    setStagedImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  }, []);

  useEffect(() => {
    if (!open) {
      clearStagedImages();
      return;
    }
    setProjectId(defaultProjectId ?? '');
    setWorkstreamId(defaultWorkstreamId ?? '');
    setPriority(undefined);
    setStartDate(undefined);
    setDueDate(undefined);
    setTags([]);
    requestAnimationFrame(() => detailsRef.current?.focus());
  }, [open, defaultProjectId, defaultWorkstreamId, clearStagedImages]);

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

  const canSubmit = Boolean(derivedPreview || stagedImages.length > 0);

  const submit = async (opts: { keepOpen?: boolean; openInDetails?: boolean }) => {
    const fields =
      deriveQuickTaskFields(title, details) ??
      (stagedImages.length > 0
        ? { title: isRtl ? 'صورة مرفقة' : 'Attached image', description: undefined }
        : null);
    if (!fields || saving) return;
    const pendingFiles = stagedImages.map((s) => s.file);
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
        ...(pendingFiles.length > 0 ? { pendingFiles } : {}),
        ...(opts.openInDetails ? { openInDetails: true } : {}),
      });
      setDetails('');
      setTitle('');
      clearStagedImages();
      if (opts.keepOpen) {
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
            onPaste={(e) => {
              const pastedImages = Array.from(e.clipboardData?.items ?? [])
                .filter((item) => item.kind === 'file' && isImageMimeType(item.type))
                .map((item) => item.getAsFile())
                .filter((f): f is File => Boolean(f));
              if (pastedImages.length > 0) {
                e.preventDefault();
                stageImageFiles(pastedImages);
              }
            }}
            onKeyDown={(e) => {
              if (handleBulletTextareaKeyDown(e, details, setDetails)) return;
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void submit({ keepOpen: true });
              }
            }}
            placeholder={
              isRtl
                ? 'اكتب التفاصيل أو الفكرة أو النقاط هنا... (Ctrl+V للصق الصور · "- " للتعداد · Ctrl+Enter لحفظ وإضافة أخرى)'
                : 'Dump your details, notes, or bullets here... (Ctrl+V for images · "- " for bullets · Ctrl+Enter to save & add another)'
            }
            className="w-full p-3 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-sm leading-relaxed text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] focus:outline-none focus:border-[var(--cu-accent)] focus:ring-2 focus:ring-[var(--cu-accent)]/20 resize-y min-h-[120px]"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = '';
              if (files.length > 0) stageImageFiles(files);
            }}
          />
          {stagedImages.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pt-1 no-scrollbar">
              {stagedImages.map((img) => (
                <div
                  key={img.id}
                  className="relative w-16 h-14 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-app)] overflow-hidden shrink-0"
                >
                  <img
                    src={img.previewUrl}
                    alt={img.file.name}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeStagedImage(img.id)}
                    aria-label={isRtl ? 'إزالة الصورة' : 'Remove image'}
                    className="absolute top-0.5 end-0.5 w-4 h-4 rounded-full bg-black/70 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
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
                void submit({ keepOpen: true });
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
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-8 px-2 rounded-md border border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-[11.5px] font-semibold text-[var(--cu-text-secondary)] hover:text-[var(--cu-text-primary)] inline-flex items-center gap-1 cursor-pointer"
            title={isRtl ? 'إرفاق صورة (أو Ctrl+V)' : 'Attach image (or Ctrl+V)'}
          >
            <ImageIcon className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
            <span>{isRtl ? 'صورة' : 'Image'}</span>
            {stagedImages.length > 0 && (
              <span className="font-bold text-[var(--cu-accent)]">({stagedImages.length})</span>
            )}
          </button>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--cu-border)]">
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
            disabled={!canSubmit || saving}
            onClick={() => void submit({ openInDetails: true })}
            className="min-h-10 md:min-h-8 px-3 rounded-lg border border-[var(--cu-border-strong)] bg-[var(--cu-bg-surface)] text-[var(--cu-text-primary)] hover:border-[var(--cu-accent)] hover:text-[var(--cu-accent)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>{isRtl ? 'حفظ وفتح التفاصيل' : 'Save & open'}</span>
          </button>
          <button
            type="button"
            disabled={!canSubmit || saving}
            onClick={() => void submit({ keepOpen: true })}
            className="min-h-10 md:min-h-8 px-3 rounded-lg border border-[var(--cu-accent)] bg-[var(--cu-accent-soft)] text-[var(--cu-accent)] text-xs font-bold cursor-pointer disabled:opacity-45"
          >
            {isRtl ? 'حفظ وإضافة أخرى' : 'Save & add another'}
          </button>
          <button
            type="button"
            disabled={!canSubmit || saving}
            onClick={() => void submit({})}
            className="min-h-10 md:min-h-8 px-4 rounded-lg bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold cursor-pointer disabled:opacity-45"
          >
            {saving ? '...' : isRtl ? 'حفظ المهمة' : 'Save task'}
          </button>
        </div>
      </div>
    </ResponsiveOverlay>
  );
};
