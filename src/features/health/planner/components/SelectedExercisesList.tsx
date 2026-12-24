import React from 'react';
import { ArrowUp, ArrowDown, Trash2 } from 'lucide-react';
import { Exercise } from '../../../../types';

interface SelectedExercisesListProps {
  selectedExerciseIds: string[];
  availableExercises: Exercise[];
  customConfigs: { [id: string]: { durationSeconds: number; restAfterSeconds: number } };
  onToggleExercise: (id: string) => void;
  onMoveExercise: (index: number, direction: 'up' | 'down') => void;
  onUpdateConfig: (id: string, field: 'durationSeconds' | 'restAfterSeconds', value: number) => void;
}

export const SelectedExercisesList: React.FC<SelectedExercisesListProps> = ({
  selectedExerciseIds,
  availableExercises,
  customConfigs,
  onToggleExercise,
  onMoveExercise,
  onUpdateConfig,
}) => {
  if (selectedExerciseIds.length === 0) return null;

  return (
    <div className="space-y-3">
      <h4 className="text-sm font-bold text-text-primary font-['Tajawal'] flex flex-wrap items-center justify-between gap-2">
        <span>التمارين المحددة وترتيبها ({selectedExerciseIds.length})</span>
        <span className="text-xs text-text-muted font-normal">استخدم الأسهم للترتيب، وعدل زمن التمرين والراحة</span>
      </h4>

      <div className="space-y-2.5">
        {selectedExerciseIds.map((exId, index) => {
          const ex = availableExercises.find(e => e.id === exId);
          if (!ex) return null;
          const cfg = customConfigs[exId] || {
            durationSeconds: ex.durationSeconds || 60,
            restAfterSeconds: ex.restAfterSeconds || 15,
          };

          return (
            <div
              key={exId}
              className="p-3 sm:p-3.5 rounded-2xl bg-bg-subtle border border-border-default flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 group hover:border-border-strong transition-colors"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-xl bg-space-soft text-space-text text-xs font-black flex items-center justify-center shrink-0">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-text-primary font-['Tajawal'] truncate">
                      {ex.arabicName}
                    </div>
                    <div className="text-[10px] text-text-muted truncate">{ex.name}</div>
                  </div>
                </div>

                {/* Remove button on mobile header */}
                <button
                  type="button"
                  onClick={() => onToggleExercise(exId)}
                  className="sm:hidden grid size-11 place-items-center rounded-xl bg-danger-soft text-danger-text border border-danger-border hover:bg-danger-base hover:text-on-accent transition-colors shrink-0"
                  title="حذف من الروتين"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Controls: duration, rest, reorder, delete */}
              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-3 pt-2 sm:pt-0 border-t border-border-subtle sm:border-0">
                <div className="flex items-center gap-1.5 bg-bg-surface px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-xl border border-border-default">
                  <span className="text-[10px] text-text-muted">التمرين:</span>
                  <input
                    type="number"
                    min="10"
                    max="300"
                    step="5"
                    value={cfg.durationSeconds}
                    onChange={e =>
                      onUpdateConfig(exId, 'durationSeconds', parseInt(e.target.value) || 30)
                    }
                    className="w-11 sm:w-12 bg-bg-subtle text-space-text text-xs font-bold text-center rounded border border-border-strong py-0.5"
                  />
                  <span className="text-[10px] text-text-muted">ث</span>
                </div>

                <div className="flex items-center gap-1.5 bg-bg-surface px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-xl border border-border-default">
                  <span className="text-[10px] text-text-muted">الراحة:</span>
                  <input
                    type="number"
                    min="5"
                    max="120"
                    step="5"
                    value={cfg.restAfterSeconds}
                    onChange={e =>
                      onUpdateConfig(exId, 'restAfterSeconds', parseInt(e.target.value) || 15)
                    }
                    className="w-11 sm:w-12 bg-bg-subtle text-space-text text-xs font-bold text-center rounded border border-border-strong py-0.5"
                  />
                  <span className="text-[10px] text-text-muted">ث</span>
                </div>

                {/* Order buttons */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => onMoveExercise(index, 'up')}
                    className="grid size-10 place-items-center rounded-lg border border-border-default bg-bg-surface text-text-muted hover:text-text-primary disabled:opacity-30 transition-colors"
                    title="تحريك لأعلى"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={index === selectedExerciseIds.length - 1}
                    onClick={() => onMoveExercise(index, 'down')}
                    className="grid size-10 place-items-center rounded-lg border border-border-default bg-bg-surface text-text-muted hover:text-text-primary disabled:opacity-30 transition-colors"
                    title="تحريك لأسفل"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Remove on desktop */}
                <button
                  type="button"
                  onClick={() => onToggleExercise(exId)}
                  className="hidden sm:grid size-10 place-items-center rounded-lg bg-danger-soft text-danger-text border border-danger-border hover:bg-danger-base hover:text-on-accent transition-colors"
                  title="حذف من الروتين"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
