import React, { useState } from 'react';
import { Dhikr } from '../../types';
import { Copy, Check, Headphones } from 'lucide-react';

interface Props {
  dhikr: Dhikr;
  onStartSingle?: (dhikr: Dhikr) => void;
}

export const AzkarCard: React.FC<Props> = ({ dhikr, onStartSingle }) => {
  const [copied, setCopied] = useState(false);
  const [countLeft, setCountLeft] = useState(dhikr.count);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(dhikr.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCountClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (countLeft > 0) {
      if ('vibrate' in navigator) {
        navigator.vibrate(40);
      }
      setCountLeft((prev) => prev - 1);
    }
  };

  return (
    <div className="worship-card rounded-3xl p-5 sm:p-6 border border-border-default hover:border-space-border shadow-[var(--shadow-card)] transition-all font-['Tajawal'] relative group">
      {/* Top Meta Bar */}
      <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-border-subtle text-xs text-text-muted">
        <span className="px-2.5 py-1 rounded-xl bg-bg-subtle border border-border-default font-bold text-text-secondary">
          {dhikr.categoryArabic}
        </span>

        <div className="flex items-center gap-2">
          {onStartSingle && (
            <button
              onClick={() => onStartSingle(dhikr)}
              className="min-h-10 min-w-10 px-2.5 py-1.5 rounded-lg bg-bg-subtle border border-border-default text-text-secondary hover:text-space-text transition-colors flex items-center justify-center gap-1 text-[11px] cursor-pointer"
              title="فتح في وضع التلاوة"
            >
              <Headphones className="w-3.5 h-3.5" />
              <span className="hidden sm:inline font-bold">تلاوة</span>
            </button>
          )}

          <button
            onClick={handleCopy}
            className="min-h-10 min-w-10 p-1.5 rounded-lg bg-bg-subtle border border-border-default text-text-secondary hover:text-space-text transition-colors flex items-center justify-center cursor-pointer"
            title="نسخ الذكر"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-success-text" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          <span className="px-2 py-0.5 rounded-full bg-space-soft text-space-text border border-space-border font-bold">
            التكرار: {dhikr.count}
          </span>
        </div>
      </div>

      {/* Main Dhikr Text */}
      <div className="my-4 text-center px-1">
        {dhikr.paragraphs.map((p, idx) => (
          <p
            key={idx}
            className="dhikr-text text-lg sm:text-xl md:text-2xl text-text-primary mb-3 last:mb-0 leading-[2.2] select-text"
          >
            {p}
          </p>
        ))}
      </div>

      {/* Description / Virtue */}
      {dhikr.description && (
        <div className="p-3 rounded-2xl bg-space-soft border border-space-border text-xs text-space-text text-center my-3 leading-relaxed">
          <span className="font-bold">الفضل: </span>
          <span>{dhikr.description}</span>
        </div>
      )}

      {/* Reference & Accordion */}
      {dhikr.reference && (
        <div className="text-[11px] text-text-muted text-center mt-2">
          {dhikr.reference}
        </div>
      )}

      {/* Interactive Quick Counter Button */}
      <div className="mt-4 pt-3 border-t border-border-subtle flex items-center justify-between gap-3">
        <button
          onClick={handleCountClick}
          disabled={countLeft === 0}
          className={`min-h-11 flex-1 py-2.5 px-4 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 cursor-pointer ${
            countLeft === 0
              ? 'bg-success-soft border border-success-border text-success-text'
              : 'bg-space-primary hover:bg-space-primary-hover text-space-primary-fg shadow-sm hover:scale-[1.02] active:scale-[0.98]'
          }`}
        >
          {countLeft === 0 ? (
            <>
              <Check className="w-4 h-4 stroke-[3]" />
              <span>تم الإكمال</span>
            </>
          ) : (
            <>
              <span>اضغط للعد</span>
              <span className="px-2 py-0.5 rounded-full bg-black/15 text-current font-black">
                {countLeft} متبقي
              </span>
            </>
          )}
        </button>

        {countLeft < dhikr.count && countLeft > 0 && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setCountLeft(dhikr.count);
            }}
            className="min-h-11 px-3 py-2.5 rounded-xl bg-bg-subtle border border-border-default text-xs text-text-muted hover:text-text-primary cursor-pointer"
            title="إعادة ضبط العداد"
          >
            إعادة
          </button>
        )}
      </div>
    </div>
  );
};
