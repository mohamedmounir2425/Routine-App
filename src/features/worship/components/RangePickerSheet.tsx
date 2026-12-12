import React, { useState } from 'react';
import { Button, Slider } from 'antd';
import { ChevronDown, ChevronLeft, Minus, Plus } from 'lucide-react';
import { WorshipBottomSheet } from './WorshipBottomSheet';

interface RangePickerSheetProps {
  label: string; // e.g., 'الآية' or 'صفحة'
  min: number;
  max: number;
  from: number;
  to: number;
  onChange: (nextFrom: number, nextTo: number) => void;
}

/**
 * Mobile-first Range Picker inspired by Ayah/Tarteel:
 * - Compact inline pills: [الآية 51 ▾] ‹ [الآية 75 ▾]
 * - Tapping either pill opens a bottom sheet with dual +/- vertical steppers + Ant Design Range Slider
 */
export const RangePickerSheet: React.FC<RangePickerSheetProps> = ({
  label,
  min,
  max,
  from,
  to,
  onChange,
}) => {
  const [sheetOpen, setSheetOpen] = useState(false);

  const clampFrom = (val: number) => {
    const next = Math.max(min, Math.min(max, val));
    onChange(next, Math.max(next, to));
  };

  const clampTo = (val: number) => {
    const next = Math.max(min, Math.min(max, val));
    onChange(Math.min(from, next), next);
  };

  return (
    <>
      {/* Inline Range Trigger Pills: Right = من, Left = إلى */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="flex-1 min-h-[44px] px-3.5 py-2 rounded-full flex items-center justify-between gap-2 text-xs sm:text-sm font-bold cursor-pointer transition-colors"
          style={{
            background: 'var(--w-surface)',
            border: '1.5px solid var(--w-emerald-border)',
            color: 'var(--w-text)',
          }}
        >
          <span className="text-[11px] font-semibold" style={{ color: 'var(--w-text-muted)' }}>
            من
          </span>
          <span className="font-mono font-black">
            {label} {from}
          </span>
          <ChevronDown size={14} style={{ color: 'var(--w-emerald)' }} />
        </button>

        <ChevronLeft size={16} className="shrink-0" style={{ color: 'var(--w-text-muted)' }} />

        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="flex-1 min-h-[44px] px-3.5 py-2 rounded-full flex items-center justify-between gap-2 text-xs sm:text-sm font-bold cursor-pointer transition-colors"
          style={{
            background: 'var(--w-surface)',
            border: '1.5px solid var(--w-emerald-border)',
            color: 'var(--w-text)',
          }}
        >
          <span className="text-[11px] font-semibold" style={{ color: 'var(--w-text-muted)' }}>
            إلى
          </span>
          <span className="font-mono font-black">
            {label} {to}
          </span>
          <ChevronDown size={14} style={{ color: 'var(--w-emerald)' }} />
        </button>
      </div>

      {/* Dual Stepper + Range Slider Bottom Sheet */}
      <WorshipBottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={
          <span className="font-mono text-base font-black flex items-center gap-2">
            <span>
              {label} {from}
            </span>
            <ChevronLeft size={16} style={{ color: 'var(--w-emerald)' }} />
            <span>
              {label} {to}
            </span>
          </span>
        }
        footer={
          <Button type="primary" block size="large" onClick={() => setSheetOpen(false)}>
            تم
          </Button>
        }
      >
        <div className="flex items-center justify-between gap-4 py-3">
          {/* Right Vertical Stepper (من / From) */}
          <div className="flex flex-col items-center gap-1.5">
            <span className="text-[11px] font-bold" style={{ color: 'var(--w-text-muted)' }}>
              من
            </span>
            <div
              className="flex flex-col items-center rounded-2xl overflow-hidden"
              style={{
                background: 'var(--w-surface-inset)',
                border: '1px solid var(--w-border)',
              }}
            >
              <button
                type="button"
                onClick={() => clampFrom(from + 1)}
                disabled={from >= max}
                aria-label="زيادة البداية"
                className="w-12 h-12 flex items-center justify-center cursor-pointer transition-colors hover:opacity-80 disabled:opacity-30"
                style={{ color: 'var(--w-text)' }}
              >
                <Plus size={18} />
              </button>
              <div className="w-7 h-px" style={{ background: 'var(--w-border)' }} />
              <button
                type="button"
                onClick={() => clampFrom(from - 1)}
                disabled={from <= min}
                aria-label="إنقاص البداية"
                className="w-12 h-12 flex items-center justify-center cursor-pointer transition-colors hover:opacity-80 disabled:opacity-30"
                style={{ color: 'var(--w-text)' }}
              >
                <Minus size={18} />
              </button>
            </div>
          </div>

          {/* Center Dual-Thumb Range Slider */}
          <div className="flex-1 px-1 space-y-2">
            <Slider
              range
              min={min}
              max={max}
              value={[from, to]}
              onChange={(vals) => {
                if (Array.isArray(vals) && vals.length === 2) {
                  onChange(vals[0], vals[1]);
                }
              }}
            />
            <div className="flex items-center justify-between text-[11px] font-mono" style={{ color: 'var(--w-text-muted)' }}>
              <span>{min}</span>
              <span>
                النطاق: {to - from + 1} {label}
              </span>
              <span>{max}</span>
            </div>
          </div>

          {/* Left Vertical Stepper (إلى / To) */}
          <div className="flex flex-col items-center gap-1.5">
            <span className="text-[11px] font-bold" style={{ color: 'var(--w-text-muted)' }}>
              إلى
            </span>
            <div
              className="flex flex-col items-center rounded-2xl overflow-hidden"
              style={{
                background: 'var(--w-surface-inset)',
                border: '1px solid var(--w-border)',
              }}
            >
              <button
                type="button"
                onClick={() => clampTo(to + 1)}
                disabled={to >= max}
                aria-label="زيادة النهاية"
                className="w-12 h-12 flex items-center justify-center cursor-pointer transition-colors hover:opacity-80 disabled:opacity-30"
                style={{ color: 'var(--w-text)' }}
              >
                <Plus size={18} />
              </button>
              <div className="w-7 h-px" style={{ background: 'var(--w-border)' }} />
              <button
                type="button"
                onClick={() => clampTo(to - 1)}
                disabled={to <= min}
                aria-label="إنقاص النهاية"
                className="w-12 h-12 flex items-center justify-center cursor-pointer transition-colors hover:opacity-80 disabled:opacity-30"
                style={{ color: 'var(--w-text)' }}
              >
                <Minus size={18} />
              </button>
            </div>
          </div>
        </div>
      </WorshipBottomSheet>
    </>
  );
};
