import React, { useState } from 'react';
import { Dhikr } from '../../types';
import { Copy, Check, Headphones, RotateCcw } from 'lucide-react';
import { triggerHaptic } from '../../../../utils/haptics';

interface Props {
  dhikr: Dhikr;
  onStartSingle?: (dhikr: Dhikr) => void;
}

export const AzkarCard: React.FC<Props> = ({ dhikr, onStartSingle }) => {
  const [copied, setCopied] = useState(false);
  const [countLeft, setCountLeft] = useState(dhikr.count);
  const isDone = countLeft === 0;

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(dhikr.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCountClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (countLeft > 0) {
      triggerHaptic(40);
      setCountLeft((prev) => prev - 1);
    }
  };

  return (
    <div
      className="rounded-3xl p-5 sm:p-6 transition-all font-['Tajawal'] relative"
      style={{
        background: 'var(--w-surface)',
        border: `1px solid ${isDone ? 'var(--w-gold-border)' : 'var(--w-border)'}`,
        color: 'var(--w-text)',
      }}
    >
      {/* Top Meta Bar */}
      <div
        className="flex items-center justify-between gap-2 pb-3 mb-4 border-b text-xs"
        style={{ borderColor: 'var(--w-border)', color: 'var(--w-text-muted)' }}
      >
        <span
          className="px-2.5 py-1 rounded-xl font-bold"
          style={{
            background: 'var(--w-surface-inset)',
            border: '1px solid var(--w-border)',
            color: 'var(--w-text-secondary)',
          }}
        >
          {dhikr.categoryArabic}
        </span>

        <div className="flex items-center gap-2">
          {onStartSingle && (
            <button
              type="button"
              onClick={() => onStartSingle(dhikr)}
              className="p-1.5 px-2.5 rounded-xl transition-colors flex items-center gap-1 text-[11px] font-bold cursor-pointer"
              style={{
                background: 'var(--w-surface-inset)',
                border: '1px solid var(--w-border)',
                color: 'var(--w-text-secondary)',
              }}
              title="فتح في وضع التلاوة"
            >
              <Headphones size={14} strokeWidth={1.75} />
              <span className="hidden sm:inline">تلاوة</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="p-1.5 rounded-xl transition-colors cursor-pointer"
            style={{
              background: 'var(--w-surface-inset)',
              border: '1px solid var(--w-border)',
              color: copied ? 'var(--w-emerald-ink)' : 'var(--w-text-secondary)',
            }}
            title="نسخ الذكر"
          >
            {copied ? (
              <Check size={14} strokeWidth={2} />
            ) : (
              <Copy size={14} strokeWidth={1.75} />
            )}
          </button>

          <span
            className="px-2.5 py-0.5 rounded-full font-bold font-mono text-[11px]"
            style={{
              background: isDone ? 'var(--w-gold-soft)' : 'var(--w-emerald-soft)',
              color: isDone ? 'var(--w-gold-ink)' : 'var(--w-emerald-ink)',
            }}
          >
            التكرار: {dhikr.count}
          </span>
        </div>
      </div>

      {/* Main Dhikr Text — Solid background, high contrast, generous line-height for tashkeel */}
      <div className="my-4 text-center px-1">
        {dhikr.paragraphs.map((p, idx) => (
          <p
            key={idx}
            className="dhikr-text text-lg sm:text-xl md:text-[22px] mb-3 last:mb-0 leading-[2] select-text"
            style={{ color: 'var(--w-text)' }}
          >
            {p}
          </p>
        ))}
      </div>

      {/* Description / Virtue */}
      {dhikr.description && (
        <div
          className="p-3 rounded-2xl text-xs text-center my-3 leading-relaxed"
          style={{
            background: 'var(--w-surface-inset)',
            border: '1px solid var(--w-border)',
            color: 'var(--w-text-secondary)',
          }}
        >
          <span className="font-bold" style={{ color: 'var(--w-emerald-ink)' }}>
            الفضل:{' '}
          </span>
          <span>{dhikr.description}</span>
        </div>
      )}

      {/* Reference */}
      {dhikr.reference && (
        <div className="text-[11px] text-center mt-2" style={{ color: 'var(--w-text-muted)' }}>
          {dhikr.reference}
        </div>
      )}

      {/* Interactive Quick Counter Button — Primary when counting, Gold Accent on completion */}
      <div
        className="mt-4 pt-3 border-t flex items-center justify-between gap-2.5"
        style={{ borderColor: 'var(--w-border)' }}
      >
        <button
          type="button"
          onClick={handleCountClick}
          disabled={isDone}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] ${
            isDone ? '' : 'worship-btn-primary'
          }`}
          style={
            isDone
              ? {
                  background: 'var(--w-gold-soft)',
                  border: '1px solid var(--w-gold-border)',
                  color: 'var(--w-gold-ink)',
                }
              : undefined
          }
        >
          {isDone ? (
            <>
              <Check size={15} strokeWidth={2.25} />
              <span>تم الإكمال ({dhikr.count}/{dhikr.count})</span>
            </>
          ) : (
            <>
              <span>اضغط للعد</span>
              <span
                className="px-2 py-0.5 rounded-full font-mono font-black text-[11px]"
                style={{ background: 'rgba(0, 0, 0, 0.16)', color: 'var(--w-on-primary)' }}
              >
                {countLeft} متبقي
              </span>
            </>
          )}
        </button>

        {countLeft < dhikr.count && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setCountLeft(dhikr.count);
            }}
            className="h-9 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
            style={{
              background: 'var(--w-surface-inset)',
              border: '1px solid var(--w-border)',
              color: 'var(--w-text-secondary)',
            }}
            title="إعادة ضبط العداد"
          >
            <RotateCcw size={13} strokeWidth={1.75} />
            <span>إعادة</span>
          </button>
        )}
      </div>
    </div>
  );
};
