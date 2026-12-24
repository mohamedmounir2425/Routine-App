import React from 'react';
import { Calendar, Clock, CheckCircle2, Play } from 'lucide-react';
import { PlanWeek, PlanSession } from '../../../../types';

interface FourWeekScheduleProps {
  selectedWeekNum: number;
  currentWeek: PlanWeek;
  completedSessions: string[];
  onViewSession: (session: PlanSession) => void;
  onLaunchSession: (session: PlanSession) => void;
}

export const FourWeekSchedule: React.FC<FourWeekScheduleProps> = ({
  selectedWeekNum,
  currentWeek,
  completedSessions,
  onViewSession,
  onLaunchSession,
}) => {
  const weekDays = [
    { dayNum: 6, dayNameAr: 'السبت', sessionCode: 'A' as const },
    { dayNum: 0, dayNameAr: 'الأحد', isRest: true, reason: 'راحة سلبية أو مشي خفيف (15–20 دقيقة) لتروية الأنسجة' },
    { dayNum: 1, dayNameAr: 'الاثنين', sessionCode: 'B' as const },
    { dayNum: 2, dayNameAr: 'الثلاثاء', isRest: true, reason: 'راحة واستشفاء للغضاريف وإعادة امتصاص السوائل' },
    { dayNum: 3, dayNameAr: 'الأربعاء', sessionCode: 'C' as const },
    { dayNum: 4, dayNameAr: 'الخميس', sessionCode: 'D' as const },
    { dayNum: 5, dayNameAr: 'الجمعة', isRest: true, reason: 'راحة تامة واستشفاء أسبوعي كامل' },
  ];

  const todayDay = new Date().getDay();

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-bold text-text-primary font-['Tajawal'] flex items-center gap-2">
        <Calendar className="w-4 h-4 text-space-text" />
        <span>جدول أيام الأسبوع {selectedWeekNum} (4 جلسات + 3 أيام تعافي)</span>
      </h3>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {weekDays.map(day => {
          const isToday = todayDay === day.dayNum;

          if (day.isRest) {
            return (
              <div
                key={day.dayNum}
                className={`rounded-2xl p-4 transition-all border shadow-[var(--shadow-card)] flex items-center justify-between gap-3 ${
                  isToday
                    ? 'bg-bg-surface border-space-primary'
                    : 'bg-bg-subtle border-border-subtle opacity-90 hover:opacity-100'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-success-soft border border-success-border flex items-center justify-center text-lg shrink-0">
                    🌿
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-black text-text-primary font-['Tajawal']">
                        {day.dayNameAr}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-success-soft text-success-text font-bold">
                        يوم راحة وتعافي
                      </span>
                      {isToday && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-space-soft text-space-text font-bold">
                          اليوم
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-text-muted mt-0.5">
                      {day.reason}
                    </p>
                  </div>
                </div>

                <span className="text-xs text-text-muted hidden sm:inline-block font-medium shrink-0">
                  استشفاء الأنسجة
                </span>
              </div>
            );
          }

          const session = currentWeek.sessions.find((s: PlanSession) => s.sessionCode === day.sessionCode)!;
          if (!session) return null;
          const isCompleted = completedSessions.includes(session.routineId);

          return (
            <div
              key={day.dayNum}
              className={`rounded-2xl p-4 sm:p-5 transition-all border shadow-[var(--shadow-card)] flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-surface ${
                isToday
                  ? 'border-space-primary'
                  : isCompleted
                  ? 'border-success-border'
                  : 'border-border-default hover:border-space-border'
              }`}
            >
              <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                <div className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex flex-col items-center justify-center font-bold font-mono shrink-0 shadow-sm ${
                  isCompleted
                    ? 'bg-success-base text-on-accent font-black'
                    : isToday
                    ? 'bg-space-primary text-space-primary-fg font-black'
                    : 'bg-space-soft text-space-text border border-space-border'
                }`}>
                  <span className="text-xs">جلسة</span>
                  <span className="text-sm font-black">{session.sessionCode}</span>
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-text-muted font-['Tajawal']">
                      {day.dayNameAr}
                    </span>
                    <span className="text-sm font-black text-text-primary font-['Tajawal']">
                      {session.title}
                    </span>
                    {isCompleted ? (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-success-soft text-success-text font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>تمت بنجاح</span>
                      </span>
                    ) : isToday ? (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-space-primary text-space-primary-fg font-black animate-pulse">
                        تمرين اليوم ▶
                      </span>
                    ) : null}
                  </div>

                  <p className="text-xs text-text-muted mt-1 line-clamp-1">
                    {session.description}
                  </p>

                  <div className="flex items-center gap-3 mt-2 text-[11px] text-text-muted">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-space-text" />
                      <span>{session.estimatedMinutes} دقيقة</span>
                    </span>
                    <span>•</span>
                    <span>{session.prescriptions.length} تمارين أساسية</span>
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                <button
                  onClick={() => onViewSession(session)}
                  className="min-h-11 px-3.5 py-2 rounded-xl border border-border-default bg-bg-subtle text-xs font-bold text-text-secondary hover:text-text-primary transition-colors"
                >
                  عرض التمارين
                </button>

                <button
                  onClick={() => onLaunchSession(session)}
                  className="min-h-11 px-4 py-2 rounded-xl bg-space-primary text-space-primary-fg font-black text-xs hover:bg-space-primary-hover active:scale-95 transition-all flex items-center gap-1.5 shadow-sm"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{isCompleted ? 'إعادة الجلسة' : 'بدء الجلسة'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
