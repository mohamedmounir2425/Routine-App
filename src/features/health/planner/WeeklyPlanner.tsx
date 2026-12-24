import React from 'react';
import { Clock, Play, Plus, Edit3, Trash2 } from 'lucide-react';
import { Routine, WeeklyScheduleItem, Exercise } from '../../../types';

interface Props {
  schedule: WeeklyScheduleItem[];
  routines: Routine[];
  exercises: Exercise[];
  onUpdateScheduleDay: (dayOfWeek: number, routineId: string | null) => void;
  onApplyPreset: (presetType: '3days' | '4days' | 'daily') => void;
  onStartRoutine: (routine: Routine) => void;
  onCreateCustomRoutine?: () => void;
  onEditRoutine?: (routine: Routine) => void;
  onDeleteRoutine?: (routineId: string) => void;
}

export const WeeklyPlanner: React.FC<Props> = ({
  schedule,
  routines,
  exercises,
  onUpdateScheduleDay,
  onApplyPreset,
  onStartRoutine,
  onCreateCustomRoutine,
  onEditRoutine,
  onDeleteRoutine,
}) => {
  const todayIndex = new Date().getDay();
  const orderedDays = [6, 0, 1, 2, 3, 4, 5];

  return (
    <div className="space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-black text-text-primary font-['Tajawal'] tracking-tight">
            جدول التمارين الأسبوعي 📅
          </h2>
          <p className="text-xs sm:text-sm text-text-muted mt-1">
            نظم أيام التمرين وأيام الراحة الموصى بها للاستشفاء ومنع إجهاد الفقرات.
          </p>
        </div>

        {/* Actions: Custom Routine + Quick presets */}
        <div className="flex flex-wrap items-center gap-2">
          {onCreateCustomRoutine && (
            <button
              onClick={onCreateCustomRoutine}
              className="flex min-h-11 items-center gap-1.5 px-4 py-2 rounded-xl bg-space-primary text-space-primary-fg font-black text-xs shadow-sm hover:bg-space-primary-hover active:scale-95 transition-all"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>إنشاء روتين مخصص</span>
            </button>
          )}

          {/* Quick Schedule Presets */}
          <div className="flex items-center gap-1.5 bg-bg-surface border border-border-default p-1.5 rounded-2xl shadow-sm">
            <span className="text-xs text-text-muted font-semibold px-2">اقتراح سريع:</span>
            <button
              type="button"
              onClick={() => onApplyPreset('3days')}
              className={`min-h-9 px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer select-none active:scale-95 ${
                schedule.filter(s => s.routineId !== null).length === 3
                  ? 'bg-space-primary text-space-primary-fg shadow-xs'
                  : 'bg-bg-subtle text-text-muted hover:text-text-primary'
              }`}
            >
              {schedule.filter(s => s.routineId !== null).length === 3 && (
                <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
              )}
              <span>3 أيام</span>
            </button>
            <button
              type="button"
              onClick={() => onApplyPreset('4days')}
              className={`min-h-9 px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer select-none active:scale-95 ${
                schedule.filter(s => s.routineId !== null).length === 4
                  ? 'bg-space-primary text-space-primary-fg shadow-xs'
                  : 'bg-bg-subtle text-text-muted hover:text-text-primary'
              }`}
            >
              {schedule.filter(s => s.routineId !== null).length === 4 && (
                <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
              )}
              <span>4 أيام</span>
            </button>
          </div>
        </div>
      </div>

      {/* Days Grid / List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {orderedDays.map(dayNum => {
          const item = schedule.find(s => s.dayOfWeek === dayNum) || {
            dayOfWeek: dayNum,
            dayNameAr: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][dayNum],
            routineId: null,
          };

          const assignedRoutine = routines.find(r => r.id === item.routineId);
          const isToday = todayIndex === dayNum;

          return (
            <div
              key={dayNum}
              className={`rounded-2xl p-3.5 sm:p-5 border shadow-[var(--shadow-card)] transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 ${
                isToday
                  ? 'bg-bg-surface border-space-primary'
                  : 'bg-bg-surface border-border-default hover:border-border-strong'
              }`}
            >
              {/* Day info */}
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex flex-col items-center justify-center font-bold font-['Tajawal'] shrink-0 ${
                  isToday
                    ? 'bg-space-primary text-space-primary-fg font-black'
                    : 'bg-bg-subtle text-text-secondary'
                }`}>
                  <span className="text-xs">{item.dayNameAr}</span>
                  {isToday && <span className="text-[8px] sm:text-[9px] font-black uppercase">اليوم</span>}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm sm:text-base font-bold text-text-primary font-['Tajawal'] truncate">
                      {assignedRoutine ? assignedRoutine.name : 'يوم راحة واستشفاء 🌿'}
                    </span>
                    {isToday && (
                      <span className="px-2 py-0.5 rounded-full bg-space-soft text-space-text border border-space-border text-[10px] font-bold shrink-0">
                        اليوم الحالي
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] sm:text-xs text-text-muted mt-0.5 truncate">
                    {assignedRoutine
                      ? `${assignedRoutine.totalEstimatedMinutes} دقيقة • ${assignedRoutine.exerciseIds.length} تمارين • ${assignedRoutine.tag}`
                      : 'فرصة لراحة العضلات والمفاصل'}
                  </p>
                </div>
              </div>

              {/* Selector & Actions */}
              <div className="flex items-center gap-2 w-full sm:w-auto pt-2 sm:pt-0 border-t border-border-subtle sm:border-0">
                <select
                  value={item.routineId || ''}
                  onChange={(e) => onUpdateScheduleDay(dayNum, e.target.value || null)}
                  className="min-h-11 bg-bg-subtle border border-border-strong rounded-xl px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-space-primary cursor-pointer flex-1 sm:flex-none min-w-0"
                >
                  <option value="">🌿 راحة (Rest)</option>
                  {routines.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.totalEstimatedMinutes} دقيقة)
                    </option>
                  ))}
                </select>

                {assignedRoutine && (
                  <button
                    onClick={() => onStartRoutine(assignedRoutine)}
                    className="size-11 rounded-xl bg-space-soft hover:bg-space-primary text-space-text hover:text-space-primary-fg border border-space-border transition-all shrink-0 grid place-items-center"
                    title="بدء هذا الروتين"
                  >
                    <Play className="w-4 h-4 fill-current" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Available Routines Overview */}
      <div className="mt-8 pt-6 border-t border-border-default">
        <h3 className="text-lg font-bold text-text-primary font-['Tajawal'] mb-3">
          الروتينات المتاحة للاختيار:
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {routines.map(r => {
            const exList = r.exerciseIds.map(id => exercises.find(e => e.id === id)).filter(Boolean);

            return (
              <div
                key={r.id}
                className="bg-bg-surface border border-border-default shadow-[var(--shadow-card)] rounded-2xl p-4 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        r.isCustom ? 'bg-info-soft text-info-text border border-info-border' : 'bg-bg-subtle text-text-secondary border border-border-subtle'
                      }`}>
                        {r.tag} {r.isCustom && '⭐'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs text-space-text font-semibold flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {r.totalEstimatedMinutes} دقيقة
                      </span>

                      {r.isCustom && (
                        <div className="flex items-center gap-1">
                          {onEditRoutine && (
                            <button
                              onClick={() => onEditRoutine(r)}
                              className="grid size-9 place-items-center rounded-lg border border-border-default bg-bg-subtle text-text-muted hover:text-text-primary transition-colors"
                              title="تعديل الروتين"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onDeleteRoutine && (
                            <button
                              onClick={() => {
                                if (confirm(`هل أنت متأكد من حذف الروتين "${r.name}"؟`)) {
                                  onDeleteRoutine(r.id);
                                }
                              }}
                              className="grid size-9 place-items-center rounded-lg bg-danger-soft text-danger-text border border-danger-border hover:bg-danger-base hover:text-on-accent transition-colors"
                              title="حذف الروتين"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <h4 className="text-sm font-bold text-text-primary font-['Tajawal']">{r.name}</h4>
                  <p className="text-xs text-text-muted mt-1 line-clamp-2">{r.description}</p>

                  <div className="mt-3 space-y-1">
                    <div className="text-[11px] font-semibold text-text-secondary">التمارين المتضمنة ({r.exerciseIds.length}):</div>
                    <div className="flex flex-wrap gap-1">
                      {exList.slice(0, 4).map((e, i) => (
                        <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-bg-subtle text-text-secondary border border-border-subtle">
                          {e?.arabicName.split('(')[0].trim()}
                        </span>
                      ))}
                      {exList.length > 4 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-bg-subtle text-text-muted">
                          +{exList.length - 4} أخرى
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => onStartRoutine(r)}
                  className="mt-4 w-full min-h-11 py-2.5 rounded-xl bg-bg-subtle border border-border-default hover:bg-space-primary text-text-primary hover:text-space-primary-fg hover:border-space-primary font-bold text-xs transition-all flex items-center justify-center gap-2"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>بدء هذا الروتين</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
