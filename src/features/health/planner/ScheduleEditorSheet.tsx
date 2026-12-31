import { useState } from 'react';
import { Calendar, CalendarOff, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { TrainingPlan, TrainingRule, TrainingRun } from '../../../types/health';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { DatePicker } from '../../../components/ui/date-picker';
import {
  FormFocusSection,
  FormSectionLauncher,
  FormSelectPicker,
  FormSummaryPill,
  useFormFocusSection,
} from '../../../components/ui/form-primitives';
import { getLocalDateString, parseLocalDate } from '../../../utils/dateUtils';
import { localToday, newId, occurrencesForDate, startTrainingRun } from '../data/trainingRepository';

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export function nextRunDate(plan: TrainingPlan, run: TrainingRun, from = localToday()) {
  const date = parseLocalDate(from);
  for (let i = 0; i < 370; i++) {
    const key = getLocalDateString(date);
    if (occurrencesForDate(plan, run, key).length) return key;
    date.setDate(date.getDate() + 1);
  }
  return undefined;
}

export function ScheduleEditorSheet({
  plan,
  run,
  close,
}: {
  plan: TrainingPlan;
  run?: TrainingRun;
  close: () => void;
}) {
  const [rules, setRules] = useState<TrainingRule[]>(() =>
    run?.rules?.length
      ? structuredClone(run.rules)
      : [{ id: newId(), sessionId: plan.sessions[0].id, day: new Date().getDay() }]
  );
  const [start, setStart] = useState<string>(() => run?.startDate ?? localToday());
  const [end, setEnd] = useState<string>(() => run?.endDate ?? '');
  const [restDays, setRestDays] = useState<number[]>(() => run?.restDays ?? []);
  const [error, setError] = useState('');
  const [dateError, setDateError] = useState('');
  const [saving, setSaving] = useState(false);

  const focus = useFormFocusSection<'dates' | 'rest'>(null);

  const change = (id: string, update: Partial<TrainingRule>) =>
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...update } : r)));

  const cleanEnd = end.trim() || undefined;
  const preview: TrainingRun = {
    id: 'preview',
    planId: plan.id,
    effectiveFrom: start,
    startDate: start,
    endDate: cleanEnd,
    restDays,
    rules,
    pauses: [],
  };

  let last = '';
  if (cleanEnd && start && cleanEnd >= start) {
    const date = parseLocalDate(cleanEnd);
    for (let i = 0; i < 3700 && getLocalDateString(date) >= start; i++) {
      const key = getLocalDateString(date);
      if (occurrencesForDate(plan, preview, key).length) {
        last = key;
        break;
      }
      date.setDate(date.getDate() - 1);
    }
  }

  const first = nextRunDate(plan, preview, start);

  const toggleRestDay = (day: number) => {
    setRestDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  };

  const sessionOptions = plan.sessions.map((s) => ({
    value: s.id,
    label: s.name + (s.week ? ` · أسبوع ${s.week}` : ''),
  }));

  const dayOptions = DAYS.map((label, value) => ({ value: String(value), label }));

  const hasCustomDates = start !== localToday() || Boolean(cleanEnd);
  const showDates = hasCustomDates || focus.activeSection === 'dates';
  const hasRest = restDays.length > 0;
  const showRest = hasRest || focus.activeSection === 'rest';

  const launcherItems = [
    ...(!showDates
      ? [
          {
            key: 'dates',
            label: 'بداية ونهاية الخطة',
            icon: <Calendar />,
            onClick: () => focus.openSection('dates'),
          },
        ]
      : []),
    ...(!showRest
      ? [
          {
            key: 'rest',
            label: 'أيام راحة مخططة',
            icon: <CalendarOff />,
            onClick: () => focus.openSection('rest'),
          },
        ]
      : []),
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    setDateError('');
    if (!start) {
      setDateError('اختر تاريخ بداية الخطة');
      return;
    }
    if (cleanEnd && cleanEnd < start) {
      setDateError('تاريخ النهاية لا يمكن أن يسبق تاريخ البداية');
      setError('النهاية تسبق البداية');
      focus.openSection('dates');
      return;
    }
    if (cleanEnd && !last) {
      setDateError('لا توجد أيام مطابقة للمواعيد المختارة ضمن فترة البداية والنهاية');
      setError('لا توجد جلسات ضمن المدة المحددة');
      focus.openSection('dates');
      return;
    }
    setSaving(true);
    try {
      await startTrainingRun(plan, rules, start, cleanEnd, undefined, restDays);
      toast.success('تم حفظ الجدول وبدء المتابعة ✓');
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الحفظ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveOverlay
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      kind="form"
      title={`جدول الخطة · ${plan.name}`}
      description="المواعيد أسبوعية. حفظ الجدول يبدأ متابعة جديدة ويحفظ السجل السابق."
      desktopClassName="max-w-xl"
      footer={
        <button
          type="submit"
          form="health-schedule-form"
          disabled={saving || !rules.length}
          className="bg-[var(--h-primary)] text-[var(--h-on-primary)] transition-all hover:bg-[var(--h-primary-hover)] active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed min-h-11 w-full cursor-pointer rounded-xl px-5 text-sm font-black shadow-xs"
        >
          {saving ? 'جارٍ الحفظ…' : 'حفظ وبدء المتابعة'}
        </button>
      }
    >
      <form
        id="health-schedule-form"
        className="flex flex-col gap-4 pb-2 [&>*]:shrink-0"
        onSubmit={handleSubmit}
      >
        {error && (
          <p role="alert" className="rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-xs font-bold text-danger-text">
            {error}
          </p>
        )}

        {/* Weekly Rules */}
        <div className="space-y-2.5">
          {rules.map((r) => (
            <div
              key={r.id}
              className="shrink-0 space-y-2.5 rounded-2xl border border-border-default bg-bg-subtle/60 p-3"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]">
                <FormSelectPicker
                  value={r.sessionId}
                  onChange={(v) => change(r.id, { sessionId: v })}
                  options={sessionOptions}
                  ariaLabel="الجلسة"
                  title="اختر الجلسة"
                />
                <FormSelectPicker
                  value={String(r.day)}
                  onChange={(v) => change(r.id, { day: Number(v) })}
                  options={dayOptions}
                  ariaLabel="اليوم"
                  title="اختر اليوم"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    aria-label="وقت اختياري"
                    value={r.time ?? ''}
                    onChange={(e) => change(r.id, { time: e.target.value || undefined })}
                    className="min-h-11 flex-1 rounded-xl border border-border-default bg-bg-surface px-2.5 text-xs font-bold text-text-primary focus:border-space-primary focus:outline-none sm:w-28"
                  />
                  {rules.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setRules((prev) => prev.filter((x) => x.id !== r.id))}
                      aria-label="حذف الموعد"
                      className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl border border-danger-border/60 bg-danger-soft/60 text-danger-text transition-colors hover:bg-danger-soft"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              </div>
              {plan.sessions.some((s) => s.week) && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-text-muted">أسبوع محدد (اختياري):</span>
                  <input
                    type="number"
                    min={1}
                    max={520}
                    value={r.week ?? ''}
                    onChange={(e) =>
                      change(r.id, { week: e.target.value ? Number(e.target.value) : undefined })
                    }
                    placeholder="كل الأسابيع"
                    className="min-h-9 w-28 rounded-lg border border-border-default bg-bg-surface px-2.5 text-xs font-bold text-text-primary focus:border-space-primary focus:outline-none"
                  />
                </div>
              )}
            </div>
          ))}

          <button
            type="button"
            onClick={() =>
              setRules((prev) => [
                ...prev,
                { id: newId(), sessionId: plan.sessions[0].id, day: 0 },
              ])
            }
            className="flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-strong bg-transparent text-xs font-bold text-text-secondary transition-colors hover:border-space-border hover:bg-space-soft/40 hover:text-space-text"
          >
            <Plus className="size-4" />
            <span>إضافة موعد أسبوعي آخر</span>
          </button>
        </div>

        {/* Optional Sub-Sheets */}
        {showDates && (
          <FormFocusSection
            title="بداية ونهاية الخطة"
            icon={<Calendar />}
            open={focus.isOpen('dates')}
            onOpen={() => focus.openSection('dates')}
            onDone={() => focus.closeSection()}
            onClear={() => {
              setStart(localToday());
              setEnd('');
              setDateError('');
            }}
            isEmptyOptional={!hasCustomDates}
            summary={
              <div className="flex flex-wrap gap-1">
                <FormSummaryPill tone="primary">من {start}</FormSummaryPill>
                {cleanEnd && <FormSummaryPill tone="neutral">حتى {cleanEnd}</FormSummaryPill>}
              </div>
            }
          >
            <div className="space-y-4">
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-text-primary">تاريخ البداية</span>
                <DatePicker
                  value={start || null}
                  onChange={(v) => {
                    setStart(v ?? localToday());
                    setDateError('');
                  }}
                  presetContext="schedule"
                  ariaLabel="تاريخ البداية"
                />
              </div>
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-text-primary">تاريخ النهاية (اختياري)</span>
                <DatePicker
                  value={end || null}
                  onChange={(v) => {
                    setEnd(v ?? '');
                    setDateError('');
                  }}
                  presetContext="schedule"
                  placeholder="مستمرة بدون نهاية"
                  ariaLabel="تاريخ النهاية"
                />
              </div>
              {dateError && (
                <p role="alert" className="text-xs font-bold text-danger-text">
                  {dateError}
                </p>
              )}
            </div>
          </FormFocusSection>
        )}

        {showRest && (
          <FormFocusSection
            title="أيام راحة مخططة"
            icon={<CalendarOff />}
            open={focus.isOpen('rest')}
            onOpen={() => focus.openSection('rest')}
            onDone={() => focus.closeSection()}
            onClear={() => setRestDays([])}
            isEmptyOptional={!hasRest}
            hint="أيام الراحة المخططة لا تدخل في حساب الغياب أو نسبة الالتزام."
            summary={
              hasRest ? (
                <div className="flex flex-wrap gap-1">
                  {restDays.map((d) => (
                    <FormSummaryPill key={d} tone="neutral">
                      {DAYS[d]}
                    </FormSummaryPill>
                  ))}
                </div>
              ) : undefined
            }
          >
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {DAYS.map((label, idx) => {
                const active = restDays.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => toggleRestDay(idx)}
                    className={`min-h-11 cursor-pointer rounded-xl border text-xs font-bold transition-all ${
                      active
                        ? 'border-space-border bg-space-soft text-space-text'
                        : 'border-border-default bg-bg-subtle text-text-secondary hover:border-border-strong'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </FormFocusSection>
        )}

        <FormSectionLauncher items={launcherItems} />

        {/* Live Preview Strip */}
        <div
          role="status"
          className="shrink-0 rounded-2xl border border-border-subtle bg-bg-subtle px-4 py-3 text-xs leading-relaxed text-text-secondary"
        >
          <span>أول جلسة: </span>
          <strong className="text-text-primary">{first ?? 'لا توجد جلسات'}</strong>
          {cleanEnd && (
            <>
              <span> · نهاية الخطة: </span>
              <strong className="text-text-primary">{cleanEnd}</strong>
              <span> · آخر جلسة: </span>
              <strong className="text-text-primary">{last || 'لا توجد جلسات'}</strong>
            </>
          )}
        </div>
      </form>
    </ResponsiveOverlay>
  );
}
