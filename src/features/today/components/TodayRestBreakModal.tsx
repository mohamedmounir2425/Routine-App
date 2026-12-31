import React, { useEffect, useState } from 'react';
import { Coffee, Pause, Play, Plus, RotateCcw, X } from 'lucide-react';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { getCustomRestIdeas, saveCustomRestIdeas } from '../todayPreferencesService';
import { celebrateCalmly } from '../../../utils/celebrate';
import { cn } from '../../../lib/utils';

export interface TodayRestBreakModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultMinutes: number;
  ar: boolean;
}

const DURATION_PRESETS = [10, 15, 20] as const;

export const TodayRestBreakModal: React.FC<TodayRestBreakModalProps> = ({
  open,
  onOpenChange,
  defaultMinutes,
  ar,
}) => {
  const safeDefault = DURATION_PRESETS.includes(defaultMinutes as 10 | 15 | 20)
    ? defaultMinutes
    : 15;
  const [selectedMinutes, setSelectedMinutes] = useState(safeDefault);
  const [remainingSeconds, setRemainingSeconds] = useState(safeDefault * 60);
  const [running, setRunning] = useState(false);
  const [ideas, setIdeas] = useState<string[]>(() => getCustomRestIdeas());
  const [selectedIdea, setSelectedIdea] = useState<string | null>(null);
  const [newIdea, setNewIdea] = useState('');

  useEffect(() => {
    if (!open) return;
    setSelectedMinutes(safeDefault);
    setRemainingSeconds(safeDefault * 60);
    setRunning(false);
    const loaded = getCustomRestIdeas();
    setIdeas(loaded);
    setSelectedIdea(loaded[0] ?? null);
    setNewIdea('');
  }, [open, safeDefault]);

  useEffect(() => {
    if (!open || !running) return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          setRunning(false);
          celebrateCalmly('milestone');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, running]);

  const handleSelectMinutes = (mins: number) => {
    setRunning(false);
    setSelectedMinutes(mins);
    setRemainingSeconds(mins * 60);
  };

  const handleAddIdea = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newIdea.trim();
    if (!clean) return;
    const next = Array.from(new Set([...ideas, clean]));
    setIdeas(next);
    setSelectedIdea(clean);
    saveCustomRestIdeas(next);
    setNewIdea('');
  };

  const handleRemoveIdea = (idea: string) => {
    const next = ideas.filter((i) => i !== idea);
    setIdeas(next);
    saveCustomRestIdeas(next);
    if (selectedIdea === idea) setSelectedIdea(next[0] ?? null);
  };

  const mm = String(Math.floor(remainingSeconds / 60)).padStart(2, '0');
  const ss = String(remainingSeconds % 60).padStart(2, '0');

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={onOpenChange}
      kind="details"
      desktopVariant="modal"
      title={ar ? 'استراحة قصيرة هادئة' : 'Calm short break'}
      description={
        ar
          ? 'افصل عن الشاشة والضغط لوقت محدد ثم عد بهدوء'
          : 'Step away for a bounded moment, then return calmly'
      }
      icon={
        <div className="size-10 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
          <Coffee className="size-5" />
        </div>
      }
      dir={ar ? 'rtl' : 'ltr'}
    >
      <div className="space-y-5 font-['Tajawal'] text-center">
        {/* Duration Preset Pills */}
        <div className="flex items-center justify-center gap-2">
          {DURATION_PRESETS.map((mins) => (
            <button
              key={mins}
              type="button"
              aria-pressed={selectedMinutes === mins}
              onClick={() => handleSelectMinutes(mins)}
              className={cn(
                'min-h-11 px-4 rounded-full border text-xs font-mono font-bold cursor-pointer transition-colors',
                selectedMinutes === mins
                  ? 'border-space-border bg-space-soft text-space-text'
                  : 'border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary'
              )}
            >
              {mins} {ar ? 'د' : 'min'}
            </button>
          ))}
        </div>

        {/* Big Monospace Countdown */}
        <div className="py-4 rounded-3xl border border-border-default bg-bg-subtle/60 space-y-2">
          <div
            dir="ltr"
            className="text-5xl font-black font-mono tabular-nums text-text-primary tracking-tight"
          >
            {mm}:{ss}
          </div>
          {selectedIdea && (
            <p className="text-xs font-bold text-text-secondary m-0 px-4">{selectedIdea}</p>
          )}
        </div>

        {/* Controls */}
        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (remainingSeconds === 0) setRemainingSeconds(selectedMinutes * 60);
              setRunning((v) => !v);
            }}
            className="min-h-11 px-6 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black inline-flex items-center gap-2 cursor-pointer"
          >
            {running ? <Pause className="size-4" /> : <Play className="size-4 fill-current" />}
            <span>
              {running
                ? ar
                  ? 'إيقاف مؤقت'
                  : 'Pause'
                : remainingSeconds === 0
                  ? ar
                    ? 'بدء من جديد'
                    : 'Restart'
                  : ar
                    ? 'ابدأ الاستراحة'
                    : 'Start break'}
            </span>
          </button>
          <button
            type="button"
            aria-label={ar ? 'إعادة المؤقت' : 'Reset timer'}
            onClick={() => {
              setRunning(false);
              setRemainingSeconds(selectedMinutes * 60);
            }}
            className="min-w-11 min-h-11 grid place-items-center rounded-xl border border-border-default bg-bg-subtle text-text-secondary hover:text-text-primary cursor-pointer"
          >
            <RotateCcw className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="min-h-11 px-4 rounded-xl border border-border-default bg-bg-subtle text-xs font-bold text-text-primary cursor-pointer"
          >
            {ar ? 'انتهيت' : 'Done'}
          </button>
        </div>

        {/* Customizable Break Ideas */}
        <div className="space-y-2.5 text-start border-t border-border-subtle pt-4">
          <div className="text-xs font-black text-text-secondary">
            {ar ? 'أفكار سريعة للاستراحة' : 'Quick break ideas'}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ideas.map((idea) => {
              const active = selectedIdea === idea;
              return (
                <div
                  key={idea}
                  className={cn(
                    'inline-flex items-center rounded-full border ps-3 pe-1 min-h-10 text-xs font-bold transition-colors',
                    active
                      ? 'border-space-border bg-space-soft text-space-text'
                      : 'border-border-default bg-bg-subtle text-text-secondary'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedIdea(idea)}
                    className="cursor-pointer py-1.5 pe-1.5"
                  >
                    {idea}
                  </button>
                  <button
                    type="button"
                    aria-label={ar ? `حذف ${idea}` : `Remove ${idea}`}
                    onClick={() => handleRemoveIdea(idea)}
                    className="grid size-7 place-items-center rounded-full text-text-muted hover:text-danger-text cursor-pointer"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAddIdea} className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={newIdea}
              onChange={(e) => setNewIdea(e.target.value)}
              placeholder={ar ? 'أضف فكرة استراحة تناسبك...' : 'Add your own break idea…'}
              className="flex-1 min-w-0 min-h-11 px-3 rounded-xl bg-bg-subtle border border-border-default text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-space-primary"
            />
            <button
              type="submit"
              disabled={!newIdea.trim()}
              className="min-h-11 px-3.5 rounded-xl border border-border-default bg-bg-surface hover:border-space-border text-xs font-bold text-text-primary inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Plus className="size-3.5" />
              <span>{ar ? 'إضافة' : 'Add'}</span>
            </button>
          </form>
        </div>
      </div>
    </ResponsiveOverlay>
  );
};
