import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronLeft, Utensils } from 'lucide-react';
import { toast } from 'sonner';
import { triggerHaptic } from '../../../utils/haptics';
import { useHealthRecords } from '../hooks/useHealthRecords';
import { logNutrition } from '../data/nutritionRepository';

const STATUS_OPTIONS = [
  { key: 'yes' as const, label: 'التزمت' },
  { key: 'partial' as const, label: 'جزئيًا' },
  { key: 'no' as const, label: 'لم ألتزم' },
];

export function NutritionCard() {
  const { rows, date } = useHealthRecords();
  const preferences = rows('preferences')[0];
  const plan = rows('nutrition').find((p) => p.id === preferences?.activeNutritionId);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!plan) {
    return (
      <section className="rounded-2xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-success-soft text-success-text">
              <Utensils className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-black text-text-primary">التغذية</h2>
              <p className="mt-0.5 text-xs text-text-muted">احفظ نظامك الغذائي للرجوع إليه بسهولة.</p>
            </div>
          </div>
          <Link
            to="/health/nutrition?new=1"
            className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-space-border bg-space-soft px-4 text-xs font-bold text-space-text no-underline transition-colors hover:opacity-90"
          >
            + إضافة نظامي
          </Link>
        </div>
      </section>
    );
  }

  const todayLog = rows('nutritionLog').find(
    (l) => l.planId === plan.id && l.trackingId === plan.trackingId && l.date === date
  );

  const handleLog = async (status: 'yes' | 'partial' | 'no', label: string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await logNutrition(plan, status, todayLog?.note ?? '', date);
      triggerHaptic(12);
      toast.success(`تم تسجيل اليوم: ${label}`);
    } catch {
      setError('تعذر حفظ تسجيل اليوم');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-border-default bg-bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-success-soft text-success-text">
            <Utensils className="size-5" />
          </span>
          <div className="min-w-0">
            <span className="block text-[11px] font-bold text-text-muted">نظامي الغذائي</span>
            <h2 className="truncate text-sm font-black text-text-primary sm:text-base">{plan.name}</h2>
          </div>
        </div>
        <Link
          to="/health/nutrition"
          className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl bg-bg-subtle px-3 text-xs font-bold text-text-secondary no-underline transition-colors hover:text-space-text"
        >
          <span>عرض</span>
          <ChevronLeft className="size-3.5" />
        </Link>
      </div>

      {plan.tracking && (
        <div className="mt-3.5 grid grid-cols-3 gap-2">
          {STATUS_OPTIONS.map((opt) => {
            const active = todayLog?.status === opt.key;
            const activeClasses =
              opt.key === 'yes'
                ? 'border-success-border bg-success-soft text-success-text'
                : opt.key === 'partial'
                  ? 'border-warning-border bg-warning-soft text-warning-text'
                  : 'border-danger-border bg-danger-soft text-danger-text';
            return (
              <button
                key={opt.key}
                type="button"
                disabled={busy}
                onClick={() => void handleLog(opt.key, opt.label)}
                className={`flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-bold transition-all active:scale-[0.98] disabled:opacity-60 ${
                  active
                    ? activeClasses
                    : 'border-border-default bg-bg-subtle/60 text-text-secondary hover:border-border-strong hover:text-text-primary'
                }`}
              >
                {active && <Check className="size-3.5 shrink-0" strokeWidth={2.5} />}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2.5 rounded-xl border border-danger-border bg-danger-soft px-3 py-2 text-xs font-semibold text-danger-text">
          {error}
        </p>
      )}
    </section>
  );
}
