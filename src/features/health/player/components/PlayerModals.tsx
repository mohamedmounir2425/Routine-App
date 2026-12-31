import React, { useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { Exercise } from '../../../../types';
import { ConfirmOverlay, ResponsiveOverlay } from '../../../../components/ui/ResponsiveOverlay';
import { ExerciseAnimation } from './ExerciseAnimation';

interface PlayerModalsProps {
  showExitConfirm: boolean;
  onCloseExitConfirm: () => void;
  onConfirmExit: () => void;
  showSwapModal: boolean;
  onCloseSwapModal: () => void;
  currentExerciseId?: string;
  availableExercises: Exercise[];
  onSelectSwapExercise: (ex: Exercise) => void;
}

export const PlayerModals: React.FC<PlayerModalsProps> = ({
  showExitConfirm,
  onCloseExitConfirm,
  onConfirmExit,
  showSwapModal,
  onCloseSwapModal,
  currentExerciseId,
  availableExercises,
  onSelectSwapExercise,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return availableExercises
      .filter((ex) => ex.id !== currentExerciseId)
      .filter(
        (ex) =>
          !q ||
          ex.arabicName.toLowerCase().includes(q) ||
          ex.name.toLowerCase().includes(q)
      );
  }, [availableExercises, currentExerciseId, query]);

  return (
    <>
      <ConfirmOverlay
        open={showExitConfirm}
        onCancel={onCloseExitConfirm}
        tone="warning"
        title="إنهاء الجلسة مؤقتًا؟"
        description="يمكنك حفظ ما أنجزته كتنفيذ جزئي من ملخص الجلسة."
        confirmLabel="ملخص وحفظ"
        cancelLabel="متابعة التمرين"
        onConfirm={onConfirmExit}
      />

      <ResponsiveOverlay
        open={showSwapModal}
        onOpenChange={(open) => {
          if (!open) {
            setQuery('');
            onCloseSwapModal();
          }
        }}
        kind="details"
        title="استبدال التمرين"
        description="اختر بديلًا مناسبًا لمتابعة الجلسة دون انقطاع"
        icon={
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-space-soft text-space-text">
            <RefreshCw className="size-4" />
          </span>
        }
        desktopClassName="max-w-lg"
      >
        <div className="flex flex-col gap-3 pb-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث عن تمرين بديل..."
              className="min-h-11 w-full rounded-xl border border-border-default bg-bg-subtle pr-10 pl-3 text-sm text-text-primary placeholder:text-text-muted focus:border-space-primary focus:outline-none"
            />
          </div>

          <div className="max-h-[55vh] space-y-2 overflow-y-auto pe-1">
            {filtered.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => {
                  setQuery('');
                  onSelectSwapExercise(ex);
                }}
                className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-bg-subtle p-2.5 text-start transition-all hover:border-space-border hover:bg-space-soft/50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="size-11 shrink-0 overflow-hidden rounded-xl border border-border-subtle bg-bg-surface">
                    <ExerciseAnimation exercise={ex} thumbnail className="h-full w-full border-0 rounded-none" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-text-primary sm:text-sm">
                      {ex.arabicName}
                    </div>
                    <div className="truncate text-[11px] text-text-muted">
                      {ex.reps ? `${ex.reps} تكرار` : `${ex.durationSeconds} ثانية`}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-lg border border-border-default bg-bg-surface px-2.5 py-1 text-[11px] font-bold text-space-text">
                  اختيار
                </span>
              </button>
            ))}

            {filtered.length === 0 && (
              <p className="py-6 text-center text-xs text-text-muted">
                لا توجد تمارين مطابقة للبحث.
              </p>
            )}
          </div>
        </div>
      </ResponsiveOverlay>
    </>
  );
};
