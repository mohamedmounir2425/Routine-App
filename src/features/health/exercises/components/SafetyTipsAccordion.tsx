import React, { useState } from 'react';
import { ShieldAlert, ChevronDown, ChevronUp } from 'lucide-react';
import { BACK_SAFETY_TIPS } from '../../../../db/seedData';

export const SafetyTipsAccordion: React.FC = () => {
  const [showTips, setShowTips] = useState(false);

  return (
    <div className="rounded-2xl border border-space-border bg-bg-surface p-4 sm:p-5 shadow-[var(--shadow-card)]">
      <button
        onClick={() => setShowTips(!showTips)}
        className="w-full min-h-11 flex items-center justify-between gap-3 text-right"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-text-primary font-['Tajawal']">
              7 إرشادات طبية ذهبية لحماية الظهر والديسك 🛡️
            </h3>
            <p className="text-[11px] text-text-muted">قواعد هامة قبل وأثناء ممارسة التمارين</p>
          </div>
        </div>
        <div className="text-text-muted p-1.5 rounded-lg bg-bg-subtle">
          {showTips ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {showTips && (
        <div className="mt-4 pt-4 border-t border-border-default grid grid-cols-1 sm:grid-cols-2 gap-3 animate-in fade-in">
          {BACK_SAFETY_TIPS.map(tip => (
            <div key={tip.id} className="bg-bg-subtle p-3 rounded-xl border border-border-subtle flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-space-soft text-space-text text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                {tip.id}
              </span>
              <div>
                <h4 className="text-xs font-bold text-space-text">{tip.title}</h4>
                <p className="text-[11px] text-text-muted mt-0.5 leading-relaxed">{tip.description}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
