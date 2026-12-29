import React, { useEffect, useMemo, useState } from 'react';
import { Folder, Lock, Trash2 } from 'lucide-react';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import type { WorkFolder, Workstream } from '../../../types';
import { WORKSTREAM_SWATCHES } from '../design/clickupTokens';
import { WorkCompactSelect } from './WorkCompactSelect';
import { WorkStatusesEditor } from './WorkStatusesEditor';
import {
  DEFAULT_WORKSPACE_STATUSES,
  cloneStatuses,
  getNodeStatusConfig,
  makeNodeKey,
  saveNodeStatusConfig,
  type WorkNodeStatusConfig,
} from './workStatusConfig';

interface WorkFolderModalProps {
  dir?: 'ltr' | 'rtl';
  isOpen: boolean;
  workstreams: Workstream[];
  defaultWorkstreamId?: string;
  initialFolder?: WorkFolder | null;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    workstreamId: string;
    name: string;
    description?: string;
    color: string;
    isPrivate?: boolean;
  }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export const WorkFolderModal: React.FC<WorkFolderModalProps> = ({
  dir = 'ltr',
  isOpen,
  workstreams,
  defaultWorkstreamId,
  initialFolder,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [workstreamId, setWorkstreamId] = useState('');
  const [color, setColor] = useState(WORKSTREAM_SWATCHES[0]);
  const [isPrivate, setIsPrivate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showStatuses, setShowStatuses] = useState(false);
  const [statusConfig, setStatusConfig] = useState<WorkNodeStatusConfig>({
    mode: 'inherit',
    statuses: cloneStatuses(DEFAULT_WORKSPACE_STATUSES),
  });
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDeleteOpen(false);
    setShowStatuses(false);
    if (initialFolder) {
      const savedStatus = getNodeStatusConfig(makeNodeKey('folder', initialFolder.id));
      setStatusConfig(
        savedStatus ?? { mode: 'inherit', statuses: cloneStatuses(DEFAULT_WORKSPACE_STATUSES) }
      );
      setName(initialFolder.name);
      setDescription(initialFolder.description || '');
      setWorkstreamId(initialFolder.workstreamId);
      setColor(initialFolder.color || WORKSTREAM_SWATCHES[0]);
      setIsPrivate(Boolean(initialFolder.isPrivate));
    } else {
      setName('');
      setDescription('');
      setWorkstreamId(defaultWorkstreamId || workstreams[0]?.id || '');
      setColor(WORKSTREAM_SWATCHES[0]);
      setIsPrivate(false);
      setStatusConfig({ mode: 'inherit', statuses: cloneStatuses(DEFAULT_WORKSPACE_STATUSES) });
    }
  }, [isOpen, initialFolder, defaultWorkstreamId, workstreams]);

  const spaceOptions = useMemo(
    () =>
      workstreams.map((ws) => ({
        value: ws.id,
        label: ws.icon ? `${ws.icon} ${ws.name}` : ws.name,
      })),
    [workstreams]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !workstreamId || saving) return;
    setSaving(true);
    try {
      await onSave({
        id: initialFolder?.id,
        workstreamId,
        name: name.trim(),
        description: description.trim() || undefined,
        color,
        isPrivate,
      });
      if (initialFolder?.id) {
        saveNodeStatusConfig(makeNodeKey('folder', initialFolder.id), statusConfig);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!initialFolder || !onDelete || saving) return;
    setSaving(true);
    try {
      await onDelete(initialFolder.id);
      setConfirmDeleteOpen(false);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ResponsiveOverlay
        open={isOpen}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        dir={dir}
        kind="form"
        title={initialFolder ? 'Edit Folder' : 'Create Folder'}
        description="Use Folders to organize your Lists and projects."
        icon={<Folder className="w-5 h-5 shrink-0" style={{ color }} />}
        desktopClassName="max-w-md rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-lg"
        bodyClassName="py-4"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <div>
              {initialFolder && onDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  disabled={saving}
                  className="min-h-11 md:min-h-8 md:h-8 px-2.5 rounded-md text-xs font-semibold text-danger-text hover:bg-danger-soft flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 md:min-h-8 md:h-8 px-3 rounded-md border border-[var(--cu-border-strong)] text-xs font-semibold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="work-folder-form"
                disabled={!name.trim() || !workstreamId || saving}
                className="min-h-11 md:min-h-8 md:h-8 px-4 rounded-md bg-[var(--cu-accent)] hover:bg-[var(--cu-accent-hover)] text-white text-xs font-bold cursor-pointer disabled:opacity-45 transition-colors"
              >
                {saving ? 'Saving...' : initialFolder ? 'Save' : 'Create'}
              </button>
            </div>
          </div>
        }
      >
        <form id="work-folder-form" onSubmit={handleSubmit} className="space-y-4">
          {/* Name */}
          <div className="space-y-1.5">
            <label className="block text-[11.5px] font-bold text-[var(--cu-text-secondary)]">
              Name
            </label>
            <Input
              required
              autoFocus
              dir="auto"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Project, Client, Team"
              className="min-h-11 md:min-h-9 md:h-9 px-3 rounded-md border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)]"
            />
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="block text-[11.5px] font-bold text-[var(--cu-text-secondary)]">
              Description <span className="font-normal text-[var(--cu-text-muted)]">(optional)</span>
            </label>
            <Textarea
              dir="auto"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tell us a bit about your Folder (optional)"
              className="px-3 py-2 rounded-md border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] resize-none"
            />
          </div>

          {/* Location (Space) */}
          <div className="space-y-1.5">
            <label className="block text-[11.5px] font-bold text-[var(--cu-text-secondary)]">
              Select a Location
            </label>
            <WorkCompactSelect
              dir={dir}
              value={workstreamId}
              onChange={setWorkstreamId}
              options={spaceOptions}
              placeholder="Select Space"
              variant="bordered"
              menuWidth={320}
              ariaLabel="Space location"
              className="min-h-11 md:min-h-8"
            />
          </div>

          {/* Color Swatches */}
          <div className="space-y-1.5">
            <label className="block text-[11.5px] font-bold text-[var(--cu-text-secondary)]">
              Folder color
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              {WORKSTREAM_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  className={`min-w-9 min-h-9 md:min-w-6 md:min-h-6 md:w-6 md:h-6 rounded-md cursor-pointer transition-transform ${
                    color === swatch
                      ? 'ring-2 ring-offset-2 ring-offset-[var(--cu-bg-elevated)] ring-[var(--cu-text-primary)] scale-105'
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: swatch }}
                  aria-label={swatch}
                />
              ))}
            </div>
          </div>

          {/* Statuses (Inherit from Space vs Custom) */}
          {initialFolder && (
            <div className="rounded-lg border border-[var(--cu-border)] bg-[var(--cu-bg-app)] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowStatuses((v) => !v)}
                className="w-full min-h-11 md:min-h-9 px-3 flex items-center justify-between text-xs font-bold text-[var(--cu-text-primary)] cursor-pointer hover:bg-[var(--cu-bg-surface-hover)]"
              >
                <span>{dir === 'rtl' ? 'حالات المهام' : 'Task statuses'}</span>
                <span className="text-[10.5px] font-semibold text-[var(--cu-text-muted)]">
                  {statusConfig.mode === 'custom' ? (dir === 'rtl' ? 'مخصصة' : 'Custom') : (dir === 'rtl' ? 'وراثة' : 'Inherit')}
                </span>
              </button>
              {showStatuses && (
                <div className="p-3 border-t border-[var(--cu-border)] bg-[var(--cu-bg-surface)]">
                  <WorkStatusesEditor
                    dir={dir}
                    inheritLabel={dir === 'rtl' ? 'وراثة من المساحة' : 'Inherit from Space'}
                    value={statusConfig}
                    onChange={setStatusConfig}
                  />
                </div>
              )}
            </div>
          )}

          {/* Make private toggle */}
          <div className="pt-2 border-t border-[var(--cu-border)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--cu-text-primary)] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[var(--cu-text-muted)]" />
                <span>Make private</span>
              </div>
              <p className="text-[10.5px] text-[var(--cu-text-muted)] mt-0.5">
                Only you and invited members have access
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isPrivate}
              aria-label="Make private"
              onClick={() => setIsPrivate((prev) => !prev)}
              className={`w-11 h-6 md:w-9 md:h-5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center ${
                isPrivate ? 'bg-[var(--cu-accent)] justify-end' : 'bg-[var(--cu-border-strong)] justify-start'
              }`}
            >
              <span className="w-5 h-5 md:w-4 md:h-4 rounded-full bg-white shadow-xs block" />
            </button>
          </div>
        </form>
      </ResponsiveOverlay>

      <ConfirmOverlay
        open={confirmDeleteOpen}
        dir={dir}
        title={`Delete "${initialFolder?.name ?? 'Folder'}"?`}
        description="Lists inside this folder will stay directly under the Space."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        tone="danger"
        busy={saving}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
};
