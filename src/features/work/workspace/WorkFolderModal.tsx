import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Folder, Lock, Trash2, X } from 'lucide-react';
import { WorkCompactSelect } from './WorkCompactSelect';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import type { WorkFolder, Workstream } from '../../../types';
import { WORKSTREAM_SWATCHES } from '../design/clickupTokens';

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

  useEffect(() => {
    if (!isOpen) return;
    if (initialFolder) {
      setName(initialFolder.name);
      setDescription(initialFolder.description || '');
      setWorkstreamId(initialFolder.workstreamId);
      setColor(initialFolder.color || WORKSTREAM_SWATCHES[0]);
      setIsPrivate(Boolean(initialFolder.isPrivate));
    } else {
      setName('');
      setDescription('');
      setWorkstreamId(defaultWorkstreamId || workstreams[0]?.id || '');
      setColor('#7b68ee');
      setIsPrivate(false);
    }
  }, [isOpen, initialFolder, defaultWorkstreamId, workstreams]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const spaceOptions = useMemo(
    () =>
      workstreams.map((ws) => ({
        value: ws.id,
        label: ws.icon ? `${ws.icon} ${ws.name}` : ws.name,
      })),
    [workstreams]
  );

  if (!isOpen || typeof document === 'undefined') return null;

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
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initialFolder || !onDelete || saving) return;
    if (
      !window.confirm(
        `Delete folder "${initialFolder.name}"? Lists inside it will stay directly under the Space.`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      await onDelete(initialFolder.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      dir={dir}
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] rounded-xl border border-[var(--cu-border-strong)] bg-[var(--cu-bg-elevated)] text-[var(--cu-text-primary)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[15px] font-extrabold tracking-tight flex items-center gap-2">
              <Folder className="w-4 h-4 shrink-0" style={{ color }} />
              <span>{initialFolder ? 'Edit Folder' : 'Create Folder'}</span>
            </h2>
            <p className="mt-1 text-[11.5px] text-[var(--cu-text-muted)]">
              Use Folders to organize your Lists, projects, and sprints.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--cu-text-muted)] hover:text-[var(--cu-text-primary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-5 pb-5 space-y-4">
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
              className="h-9 px-3 rounded-lg border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)]"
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
              className="px-3 py-2 rounded-lg border-[var(--cu-border-strong)] bg-[var(--cu-bg-input)] text-xs text-[var(--cu-text-primary)] placeholder:text-[var(--cu-text-muted)] resize-none"
            />
          </div>

          {/* Location (Space) */}
          <div className="space-y-1.5">
            <label className="block text-[11.5px] font-bold text-[var(--cu-text-secondary)]">
              Select a Location
            </label>
            <WorkCompactSelect
              value={workstreamId}
              onChange={setWorkstreamId}
              options={spaceOptions}
              placeholder="Select Space"
              variant="bordered"
              menuWidth={320}
              ariaLabel="Space location"
            />
          </div>

          {/* Color Swatches */}
          <div className="space-y-1.5">
            <label className="block text-[11.5px] font-bold text-[var(--cu-text-secondary)]">
              Folder color
            </label>
            <div className="flex items-center gap-1.5 flex-wrap">
              {WORKSTREAM_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  className={`w-6 h-6 rounded-md cursor-pointer transition-transform ${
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
              className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
                isPrivate ? 'bg-[#7b68ee]' : 'bg-[var(--cu-border-strong)]'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                  isPrivate ? 'translate-x-4.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between gap-2 pt-2">
            <div>
              {initialFolder && onDelete && (
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={saving}
                  className="h-8 px-2.5 rounded-lg text-xs font-semibold text-red-500 hover:bg-red-500/10 flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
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
                className="h-8 px-3 rounded-lg border border-[var(--cu-border-strong)] text-xs font-semibold text-[var(--cu-text-secondary)] hover:bg-[var(--cu-bg-surface-hover)] cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!name.trim() || !workstreamId || saving}
                className="h-8 px-4 rounded-lg bg-[#7b68ee] hover:bg-[#6c5ce7] text-white text-xs font-bold cursor-pointer disabled:opacity-45 transition-colors"
              >
                {saving ? 'Saving...' : initialFolder ? 'Save' : 'Create'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
