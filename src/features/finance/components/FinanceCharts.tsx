import { useEffect, useId, useMemo, useState } from 'react';
import { cn } from '../../../lib/utils';
import {
  computeCycleBurnup,
  type CategoryBreakdownItem,
  type CycleHistoryPoint,
  type CycleSnapshot,
} from '../financeEngine';
import {
  getFinanceCategory,
  type CustomFinanceCategory,
  type FinanceCategoryId,
} from '../financeModel';
import { MoneyValue } from './FinanceUI';

/* =========================================================================
   Motion Hooks (respect prefers-reduced-motion; subtle 400–600ms ease-out)
   ========================================================================= */

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return reduced;
}

function useAnimatedTrigger(resetKey: string): { animated: boolean; reduced: boolean } {
  const reduced = usePrefersReducedMotion();
  const [ready, setReady] = useState(reduced);

  useEffect(() => {
    if (reduced) {
      setReady(true);
      return;
    }
    setReady(false);
    let innerRaf = 0;
    const outerRaf = requestAnimationFrame(() => {
      innerRaf = requestAnimationFrame(() => setReady(true));
    });
    return () => {
      cancelAnimationFrame(outerRaf);
      if (innerRaf) cancelAnimationFrame(innerRaf);
    };
  }, [resetKey, reduced]);

  return { animated: ready, reduced };
}

/* =========================================================================
   1. SalaryAllocationBar — Slim 4-segment breakdown of cycle income
   ========================================================================= */

export function SalaryAllocationBar({
  snapshot,
  currency,
  hideBalances,
}: {
  snapshot: CycleSnapshot;
  currency: string;
  hideBalances: boolean;
}) {
  const { animated, reduced } = useAnimatedTrigger(snapshot.cycle.cycleKey);
  const totalIncome = Math.max(0, snapshot.totalIncome);
  if (totalIncome <= 0) return null;

  const fixedBills = Math.max(0, snapshot.totalCommitments - snapshot.gameyaSavingsMonthly);
  const safeRemaining = Math.max(0, snapshot.safeToSpend);
  const totalBasis = Math.max(
    totalIncome,
    snapshot.trueMonthlySavings + fixedBills + snapshot.variableSpent + safeRemaining
  );

  const segments = [
    {
      key: 'savings',
      label: 'ادخار وجمعيات',
      value: snapshot.trueMonthlySavings,
      barClass: 'bg-space-primary',
      dotClass: 'bg-space-primary',
    },
    {
      key: 'bills',
      label: 'فواتير وثوابت',
      value: fixedBills,
      barClass: 'bg-slate-400 dark:bg-slate-500',
      dotClass: 'bg-slate-400 dark:bg-slate-500',
    },
    {
      key: 'spent',
      label: 'مصروف متغير',
      value: snapshot.variableSpent,
      barClass: snapshot.safeToSpend < 0 ? 'bg-danger-base' : 'bg-sky-500/80',
      dotClass: snapshot.safeToSpend < 0 ? 'bg-danger-base' : 'bg-sky-500/80',
    },
    {
      key: 'safe',
      label: 'متاح آمن',
      value: safeRemaining,
      barClass: 'bg-emerald-500/35 dark:bg-emerald-400/30',
      dotClass: 'bg-emerald-500/60 dark:bg-emerald-400/55',
    },
  ];

  return (
    <section className="rounded-2xl border border-border-default bg-bg-surface p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-text-primary">تقسيمة دخلك في هذه الدورة</h3>
        <MoneyValue amount={totalIncome} currency={currency} hidden={hideBalances} size="xs" tone="muted" />
      </div>

      {/* Segmented horizontal bar */}
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-bg-subtle gap-0.5">
        {segments.map((seg, idx) => {
          const pct = totalBasis > 0 ? Math.max(0, (seg.value / totalBasis) * 100) : 0;
          if (pct <= 0) return null;
          return (
            <div
              key={seg.key}
              className={cn(
                'h-full rounded-full ease-out',
                reduced ? '' : 'transition-[width] duration-500',
                seg.barClass
              )}
              style={{
                width: animated ? `${pct}%` : '0%',
                transitionDelay: reduced ? '0ms' : `${idx * 45}ms`,
              }}
            />
          );
        })}
      </div>

      {/* Compact legend */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-2 pt-0.5">
        {segments.map((seg) => {
          const pct = totalIncome > 0 ? Math.round((seg.value / totalIncome) * 100) : 0;
          return (
            <div key={seg.key} className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={cn('size-2 rounded-full shrink-0', seg.dotClass)} />
                <span className="text-[11px] font-medium text-text-secondary truncate">{seg.label}</span>
              </div>
              <div className="flex items-baseline gap-1 shrink-0">
                <span className="text-[10.5px] text-text-muted tabular-nums">
                  {hideBalances ? '••%' : `${pct}%`}
                </span>
                <MoneyValue amount={seg.value} currency={currency} hidden={hideBalances} size="xs" />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* =========================================================================
   2. SpendingBurnupChart — Cumulative spend vs. ideal pace with draw-in SVG
   ========================================================================= */

export function SpendingBurnupChart({
  snapshot,
  currency,
  hideBalances,
}: {
  snapshot: CycleSnapshot;
  currency: string;
  hideBalances: boolean;
}) {
  const gradId = useId().replace(/:/g, '');
  const points = useMemo(() => computeCycleBurnup(snapshot), [snapshot]);
  const { animated, reduced } = useAnimatedTrigger(
    `${snapshot.cycle.cycleKey}-${snapshot.variableSpent}-${snapshot.spendableBudget}`
  );
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const elapsedPoints = points.filter((p) => !p.isFuture);
  const activePoint =
    hoverIdx !== null && elapsedPoints[hoverIdx]
      ? elapsedPoints[hoverIdx]
      : elapsedPoints[elapsedPoints.length - 1] ?? points[0];

  const width = 360;
  const height = 152;
  const pad = { top: 14, right: 10, bottom: 24, left: 10 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxY = Math.max(
    snapshot.spendableBudget,
    ...points.map((p) => Math.max(p.cumulativeSpent, p.idealSpent)),
    100
  );
  const niceMaxY = maxY * 1.1;

  const xFor = (dayIdx1: number) =>
    pad.left + ((dayIdx1 - 1) / Math.max(1, points.length - 1)) * plotW;
  const yFor = (val: number) => pad.top + plotH - (Math.max(0, val) / niceMaxY) * plotH;

  const idealPath = `M ${xFor(1).toFixed(1)} ${yFor(0).toFixed(1)} L ${xFor(points.length).toFixed(1)} ${yFor(snapshot.spendableBudget).toFixed(1)}`;
  const actualCoords = elapsedPoints.map((p) => ({
    x: xFor(p.dayIndex),
    y: yFor(p.cumulativeSpent),
    p,
  }));
  const actualPath = actualCoords.length
    ? actualCoords
        .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
        .join(' ')
    : '';
  const areaPath =
    actualCoords.length > 0
      ? `${actualPath} L ${actualCoords[actualCoords.length - 1].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${actualCoords[0].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`
      : '';

  const strokeColor =
    snapshot.pacingStatus === 'overspent'
      ? 'var(--danger-base)'
      : snapshot.pacingStatus === 'fast' || snapshot.pacingStatus === 'watch'
        ? 'var(--warning-base)'
        : 'var(--space-primary)';

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!elapsedPoints.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const dayFloat = 1 + ((relX - pad.left) / plotW) * Math.max(1, points.length - 1);
    const clampedIdx = Math.max(0, Math.min(elapsedPoints.length - 1, Math.round(dayFloat - 1)));
    setHoverIdx(clampedIdx);
  };

  const formatShortDate = (d: string) => {
    const [, m, day] = d.split('-');
    return `${Number(day)}/${Number(m)}`;
  };

  const midPoint = points[Math.floor((points.length - 1) / 2)];
  const activeX = activePoint ? xFor(activePoint.dayIndex) : pad.left;
  const activeY = activePoint ? yFor(activePoint.cumulativeSpent) : pad.top + plotH;

  return (
    <section className="rounded-2xl border border-border-default bg-bg-surface p-4 flex flex-col gap-3 min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[13px] font-bold text-text-primary">وتيرة الصرف التراكمي</h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-text-muted mt-0.5 tabular-nums">
            <span>{activePoint ? formatShortDate(activePoint.date) : ''}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-baseline gap-1">
              <span>تراكمي</span>
              <MoneyValue
                amount={activePoint?.cumulativeSpent ?? 0}
                currency={currency}
                hidden={hideBalances}
                size="xs"
              />
            </span>
            {activePoint && activePoint.daySpent > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-baseline gap-1">
                  <span>اليوم</span>
                  <MoneyValue
                    amount={activePoint.daySpent}
                    currency={currency}
                    hidden={hideBalances}
                    size="xs"
                    tone="muted"
                  />
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 text-[10.5px] text-text-muted shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: strokeColor }} />
            <span>الفعلي</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0 w-3 border-t border-dashed border-text-muted/70" />
            <span>المثالي</span>
          </span>
        </div>
      </div>

      <div className="w-full" dir="ltr">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block select-none touch-none"
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerMove}
          onPointerLeave={() => setHoverIdx(null)}
          role="img"
          aria-label="منحنى وتيرة الصرف التراكمي مقابل المسار المثالي"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.16" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal gridlines */}
          {[0, 0.5, 1].map((t) => {
            const y = pad.top + plotH * (1 - t);
            return (
              <line
                key={t}
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="var(--border-subtle)"
                strokeWidth="1"
              />
            );
          })}

          {/* Budget ceiling subtle reference line */}
          {snapshot.spendableBudget > 0 && (
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={yFor(snapshot.spendableBudget)}
              y2={yFor(snapshot.spendableBudget)}
              stroke="var(--border-default)"
              strokeWidth="1"
              strokeDasharray="2 3"
            />
          )}

          {/* Ideal pace diagonal */}
          <path
            d={idealPath}
            fill="none"
            stroke="var(--text-muted)"
            strokeOpacity="0.45"
            strokeWidth="1.4"
            strokeDasharray="4 4"
          />

          {/* Soft translucent area fill */}
          {areaPath && (
            <path
              d={areaPath}
              fill={`url(#${gradId})`}
              style={{
                opacity: animated ? 1 : 0,
                transition: reduced ? 'none' : 'opacity 500ms ease-out 120ms',
              }}
            />
          )}

          {/* Cumulative actual line with smooth draw-in animation */}
          {actualPath && (
            <path
              d={actualPath}
              pathLength={100}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{
                strokeDasharray: 100,
                strokeDashoffset: animated ? 0 : 100,
                transition: reduced
                  ? 'none'
                  : 'stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          )}

          {/* Active hover / current-day hairline & dot */}
          {activePoint && !activePoint.isFuture && (
            <>
              <line
                x1={activeX}
                x2={activeX}
                y1={pad.top}
                y2={pad.top + plotH}
                stroke="var(--border-strong)"
                strokeWidth="1"
                strokeDasharray="2 2"
                opacity={hoverIdx !== null ? 0.8 : 0.35}
              />
              <circle
                cx={activeX}
                cy={activeY}
                r={hoverIdx !== null ? 4.5 : 3.5}
                fill={strokeColor}
                stroke="var(--bg-surface)"
                strokeWidth="1.75"
                style={{
                  opacity: animated ? 1 : 0,
                  transition: reduced ? 'none' : 'opacity 250ms ease-out 380ms',
                }}
              />
            </>
          )}

          {/* X-axis start / mid / end labels */}
          {points.length > 0 && (
            <>
              <text
                x={pad.left}
                y={height - 6}
                fill="var(--text-muted)"
                fontSize="9.5"
                textAnchor="start"
                className="tabular-nums"
              >
                {formatShortDate(points[0].date)}
              </text>
              {midPoint && (
                <text
                  x={xFor(midPoint.dayIndex)}
                  y={height - 6}
                  fill="var(--text-muted)"
                  fontSize="9.5"
                  textAnchor="middle"
                  className="tabular-nums"
                >
                  {formatShortDate(midPoint.date)}
                </text>
              )}
              <text
                x={width - pad.right}
                y={height - 6}
                fill="var(--text-muted)"
                fontSize="9.5"
                textAnchor="end"
                className="tabular-nums"
              >
                {formatShortDate(points[points.length - 1].date)}
              </text>
            </>
          )}
        </svg>
      </div>
    </section>
  );
}

/* =========================================================================
   3. CategoryDonutChart — Interactive slim donut with soft expand animation
   ========================================================================= */

const DONUT_PALETTE = [
  'var(--space-primary)',
  '#0284c7',
  '#d97706',
  '#7c3aed',
  '#db2777',
  '#64748b',
] as const;

interface DonutSlice {
  id: string;
  label: string;
  amount: number;
  pct: number;
  color: string;
  filterableCategoryId?: FinanceCategoryId;
}

export function CategoryDonutChart({
  breakdown,
  variableSpent,
  currency,
  hideBalances,
  customCategories,
  selectedCategoryId,
  onSelectCategory,
}: {
  breakdown: CategoryBreakdownItem[];
  variableSpent: number;
  currency: string;
  hideBalances: boolean;
  customCategories?: readonly CustomFinanceCategory[];
  selectedCategoryId: 'all' | FinanceCategoryId;
  onSelectCategory: (next: 'all' | FinanceCategoryId) => void;
}) {
  const spentItems = useMemo(() => breakdown.filter((b) => b.spent > 0), [breakdown]);
  const animKey = useMemo(
    () => `${variableSpent}-${spentItems.map((i) => `${i.categoryId}:${i.spent}`).join(',')}`,
    [variableSpent, spentItems]
  );
  const { animated, reduced } = useAnimatedTrigger(animKey);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (spentItems.length === 0 || variableSpent <= 0) return null;

  const top = spentItems.slice(0, 5);
  const rest = spentItems.slice(5);
  const slices: DonutSlice[] = top.map((item, idx) => ({
    id: item.categoryId,
    label: getFinanceCategory(item.categoryId, customCategories).labelAr,
    amount: item.spent,
    pct: Math.round((item.spent / variableSpent) * 100),
    color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
    filterableCategoryId: item.categoryId,
  }));

  if (rest.length > 0) {
    const restAmount = rest.reduce((s, r) => s + r.spent, 0);
    slices.push({
      id: '__rest__',
      label: `أخرى (${rest.length})`,
      amount: restAmount,
      pct: Math.round((restAmount / variableSpent) * 100),
      color: DONUT_PALETTE[5],
    });
  }

  const activeSlice =
    slices.find((s) => s.id === hoveredId) ??
    slices.find((s) => s.filterableCategoryId === selectedCategoryId) ??
    null;

  const radius = 56;
  const cx = 80;
  const cy = 80;
  const gap = slices.length > 1 ? 0.9 : 0;

  let cumulativePct = 0;
  const sliceGeometry = slices.map((slice) => {
    const rawArc = Math.max(0, (slice.amount / variableSpent) * 100);
    const arc = Math.max(0.8, rawArc - gap);
    const offset = -cumulativePct;
    cumulativePct += rawArc;
    return { slice, arc, offset };
  });

  const handleToggleSlice = (slice: DonutSlice) => {
    if (!slice.filterableCategoryId) return;
    onSelectCategory(
      selectedCategoryId === slice.filterableCategoryId ? 'all' : slice.filterableCategoryId
    );
  };

  return (
    <div className="px-4 py-4 border-b border-border-subtle grid grid-cols-1 sm:grid-cols-[172px_1fr] gap-4 items-center">
      {/* Donut SVG */}
      <div className="relative mx-auto size-[160px] shrink-0">
        <svg viewBox="0 0 160 160" className="size-full -rotate-90 block">
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="var(--bg-subtle)"
            strokeWidth="14"
          />
          {sliceGeometry.map(({ slice, arc, offset }, idx) => {
            const isHighlighted =
              hoveredId === slice.id ||
              (slice.filterableCategoryId !== undefined &&
                selectedCategoryId === slice.filterableCategoryId);
            const isDimmed =
              (hoveredId !== null && hoveredId !== slice.id) ||
              (hoveredId === null &&
                selectedCategoryId !== 'all' &&
                slice.filterableCategoryId !== selectedCategoryId);

            return (
              <circle
                key={slice.id}
                cx={cx}
                cy={cy}
                r={radius}
                pathLength={100}
                fill="none"
                stroke={slice.color}
                strokeWidth={isHighlighted ? 18 : 14}
                strokeLinecap="butt"
                strokeDashoffset={offset}
                className={slice.filterableCategoryId ? 'cursor-pointer' : undefined}
                style={{
                  strokeDasharray: animated ? `${arc} 100` : '0 100',
                  opacity: isDimmed ? 0.32 : 1,
                  transition: reduced
                    ? 'none'
                    : `stroke-dasharray 500ms ease-out ${idx * 45}ms, stroke-width 180ms ease-out, opacity 180ms ease-out`,
                }}
                onPointerEnter={() => setHoveredId(slice.id)}
                onPointerLeave={() => setHoveredId(null)}
                onClick={() => handleToggleSlice(slice)}
              />
            );
          })}
        </svg>

        {/* Center Metric */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
          <span className="text-[10.5px] font-medium text-text-muted truncate max-w-full">
            {activeSlice ? activeSlice.label : 'إجمالي المتغير'}
          </span>
          <MoneyValue
            amount={activeSlice ? activeSlice.amount : variableSpent}
            currency={currency}
            hidden={hideBalances}
            size="sm"
            className="mt-0.5"
          />
          {activeSlice && (
            <span className="text-[10px] font-semibold text-text-muted tabular-nums mt-0.5">
              {hideBalances ? '••%' : `${activeSlice.pct}%`}
            </span>
          )}
        </div>
      </div>

      {/* Interactive Legend */}
      <div className="grid grid-cols-1 gap-1.5 min-w-0">
        {slices.map((slice) => {
          const isSelected =
            slice.filterableCategoryId !== undefined &&
            selectedCategoryId === slice.filterableCategoryId;
          return (
            <button
              key={slice.id}
              type="button"
              disabled={!slice.filterableCategoryId}
              onPointerEnter={() => setHoveredId(slice.id)}
              onPointerLeave={() => setHoveredId(null)}
              onClick={() => handleToggleSlice(slice)}
              className={cn(
                'w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-start transition-colors',
                slice.filterableCategoryId ? 'cursor-pointer' : 'cursor-default',
                isSelected
                  ? 'border-space-border bg-space-soft/70'
                  : 'border-transparent hover:bg-bg-subtle/70'
              )}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className="size-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="text-xs font-medium text-text-primary truncate">{slice.label}</span>
              </span>
              <span className="flex items-baseline gap-2 shrink-0">
                <span className="text-[11px] text-text-muted tabular-nums">
                  {hideBalances ? '••%' : `${slice.pct}%`}
                </span>
                <MoneyValue
                  amount={slice.amount}
                  currency={currency}
                  hidden={hideBalances}
                  size="xs"
                />
              </span>
            </button>
          );
        })}
        {selectedCategoryId !== 'all' && (
          <button
            type="button"
            onClick={() => onSelectCategory('all')}
            className="self-start mt-1 px-2 text-[11px] font-semibold text-space-text hover:underline cursor-pointer"
          >
            عرض جميع التصنيفات
          </button>
        )}
      </div>
    </div>
  );
}

/* =========================================================================
   4. CycleComparisonChart — Paired vertical bars for last 4–6 cycles
   ========================================================================= */

export function CycleComparisonChart({
  history,
  activeCycleKey,
  currency,
  hideBalances,
  onSelectCycle,
}: {
  history: CycleHistoryPoint[];
  activeCycleKey: string;
  currency: string;
  hideBalances: boolean;
  onSelectCycle: (cycleKey: string) => void;
}) {
  const animKey = useMemo(
    () => history.map((h) => `${h.cycleKey}:${h.variableSpent}:${h.trueMonthlySavings}`).join('|'),
    [history]
  );
  const { animated, reduced } = useAnimatedTrigger(animKey);
  const [hoverKey, setHoverKey] = useState<string | null>(null);

  const activePoint =
    history.find((h) => h.cycleKey === hoverKey) ??
    history.find((h) => h.cycleKey === activeCycleKey) ??
    history[history.length - 1];

  const maxVal = Math.max(
    ...history.map((h) => Math.max(h.variableSpent, h.trueMonthlySavings)),
    100
  );

  return (
    <section className="rounded-2xl border border-border-default bg-bg-surface p-4 flex flex-col gap-3 min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[13px] font-bold text-text-primary">مقارنة الدورات</h3>
          {activePoint && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-text-muted mt-0.5 tabular-nums">
              <span>{activePoint.labelShort}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-baseline gap-1">
                <span>صرف</span>
                <MoneyValue
                  amount={activePoint.variableSpent}
                  currency={currency}
                  hidden={hideBalances}
                  size="xs"
                />
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-baseline gap-1">
                <span>ادخار</span>
                <MoneyValue
                  amount={activePoint.trueMonthlySavings}
                  currency={currency}
                  hidden={hideBalances}
                  size="xs"
                  tone="accent"
                />
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 text-[10.5px] text-text-muted shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-xs bg-sky-500/75" />
            <span>المصروف</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-xs bg-space-primary" />
            <span>الادخار</span>
          </span>
        </div>
      </div>

      {/* Bars Container */}
      <div className="flex-1 flex items-end justify-center gap-2 sm:gap-3 pt-2 min-h-[144px]">
        {history.map((point, idx) => {
          const isActive = point.cycleKey === activeCycleKey;
          const spentH = Math.max(
            point.variableSpent > 0 ? 6 : 0,
            Math.round((point.variableSpent / maxVal) * 100)
          );
          const saveH = Math.max(
            point.trueMonthlySavings > 0 ? 6 : 0,
            Math.round((point.trueMonthlySavings / maxVal) * 100)
          );

          return (
            <button
              key={point.cycleKey}
              type="button"
              onClick={() => onSelectCycle(point.cycleKey)}
              onPointerEnter={() => setHoverKey(point.cycleKey)}
              onPointerLeave={() => setHoverKey(null)}
              className={cn(
                'flex-1 max-w-24 flex flex-col items-center gap-2 rounded-xl border p-2 transition-colors cursor-pointer',
                isActive
                  ? 'border-space-border bg-space-soft/45'
                  : 'border-transparent hover:border-border-default hover:bg-bg-subtle/60'
              )}
            >
              <div className="w-full h-24 flex items-end justify-center gap-1.5 border-b border-border-subtle pb-1">
                <div
                  className={cn(
                    'w-3 sm:w-3.5 rounded-t-md bg-sky-500/75 ease-out',
                    reduced ? '' : 'transition-[height] duration-500'
                  )}
                  style={{
                    height: animated ? `${spentH}%` : '0%',
                    transitionDelay: reduced ? '0ms' : `${idx * 45}ms`,
                  }}
                />
                <div
                  className={cn(
                    'w-3 sm:w-3.5 rounded-t-md bg-space-primary ease-out',
                    reduced ? '' : 'transition-[height] duration-500'
                  )}
                  style={{
                    height: animated ? `${saveH}%` : '0%',
                    transitionDelay: reduced ? '0ms' : `${idx * 45 + 60}ms`,
                  }}
                />
              </div>
              <span
                className={cn(
                  'text-[11px] font-semibold leading-none',
                  isActive ? 'text-space-text' : 'text-text-muted'
                )}
              >
                {point.labelShort}
              </span>
            </button>
          );
        })}
      </div>

      {history.length < 2 && (
        <p className="text-[11px] text-text-muted text-center">
          ستظهر مقارنة الشهور تلقائياً مع اكتمال دورتين
        </p>
      )}
    </section>
  );
}
