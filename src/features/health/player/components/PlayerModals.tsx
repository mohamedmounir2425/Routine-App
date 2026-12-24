import React from 'react';
import { X, RefreshCw } from 'lucide-react';
import { Exercise } from '../../../../types';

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
  return (
    <>
      {/* Exit Confirmation Modal */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-[var(--z-popover)] flex items-center justify-center p-4 bg-[var(--bg-overlay)] backdrop-blur-sm">
          <div className="bg-bg-surface-elevated border border-border-default text-text-primary rounded-2xl p-6 max-w-sm w-full text-center shadow-[var(--shadow-elevated)]">
            <h3 className="text-lg font-bold text-text-primary mb-2 font-['Tajawal']">هل تريد إنهاء الجلسة؟</h3>
            <p className="text-xs text-text-muted mb-6">
              يمكنك حفظ ما أكملته كتنفيذ جزئي من ملخص الجلسة.
            </p>
            <div className="flex gap-3">
              <button
                onClick={onCloseExitConfirm}
                className="flex-1 min-h-11 py-2.5 rounded-xl border border-border-default bg-bg-subtle text-xs font-bold text-text-secondary hover:text-text-primary transition-colors"
              >
                متابعة التمرين
              </button>
              <button
                onClick={onConfirmExit}
                className="flex-1 min-h-11 py-2.5 rounded-xl bg-danger-base text-on-accent text-xs font-bold hover:opacity-90 transition-opacity"
              >
                ملخص وحفظ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Swap / Replace Exercise Modal */}
      {showSwapModal && (
        <div className="fixed inset-0 z-[var(--z-popover)] flex items-center justify-center p-4 max-md:items-end max-md:p-0 bg-[var(--bg-overlay)] backdrop-blur-md">
          <div className="bg-bg-surface-elevated border border-border-default text-text-primary rounded-2xl max-md:rounded-t-3xl max-md:rounded-b-none p-5 sm:p-6 max-w-lg w-full max-h-[80dvh] flex flex-col shadow-[var(--shadow-elevated)]">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-border-default">
              <div>
                <h3 className="text-base font-bold text-text-primary font-['Tajawal'] flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-space-text" />
                  <span>استبدال التمرين ببديل مناسب</span>
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  اختر تمريناً بديلاً أكثر راحة لظهرك لمتابعة الجلسة دون انقطاع
                </p>
              </div>
              <button
                onClick={onCloseSwapModal}
                aria-label="إغلاق"
                className="grid size-11 shrink-0 place-items-center rounded-xl border border-border-default bg-bg-subtle text-text-muted hover:text-text-primary transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-3 overflow-y-auto space-y-2 flex-1 custom-scrollbar">
              {availableExercises
                .filter(ex => ex.id !== currentExerciseId)
                .map(ex => (
                  <div
                    key={ex.id}
                    onClick={() => onSelectSwapExercise(ex)}
                    className="min-h-11 p-3 rounded-xl bg-bg-subtle border border-border-subtle hover:border-space-border hover:bg-space-soft cursor-pointer flex items-center justify-between gap-3 transition-all group"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-text-primary font-['Tajawal'] group-hover:text-space-text transition-colors truncate">
                        {ex.arabicName}
                      </div>
                      <div className="text-[10px] text-text-muted truncate">{ex.name} • {ex.durationSeconds} ثانية</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-bg-surface border border-border-default group-hover:bg-space-primary group-hover:border-space-primary group-hover:text-space-primary-fg text-space-text text-[10px] font-bold transition-all shrink-0">
                      اختيار البديل
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
