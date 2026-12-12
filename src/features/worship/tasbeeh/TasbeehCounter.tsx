import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createWirdTarget,
  loadWorshipSnapshot,
  logWirdCompletion,
  updateWorshipSettings,
  type WorshipSnapshot,
} from '../data/worshipRepository';
import { getActiveWirdsForSeason } from '../data/worshipCalc';
import { ZenTasbeehTab } from '../components/ZenTasbeehTab';

export const TasbeehCounter: React.FC = () => {
  const [snapshot, setSnapshot] = useState<WorshipSnapshot | null>(null);

  const refresh = useCallback(async () => {
    const data = await loadWorshipSnapshot();
    setSnapshot(data);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const tasbeehTargets = useMemo(() => {
    if (!snapshot) return [];
    return getActiveWirdsForSeason(snapshot.wirdTargets, snapshot.activeSeason).filter(
      (w) => w.kind === 'tasbeeh'
    );
  }, [snapshot]);

  if (!snapshot) {
    return (
      <div className="max-w-xl mx-auto py-12 text-center text-xs" style={{ color: 'var(--w-text-muted)' }}>
        جاري تحميل السبحة الذكية...
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4 pb-8 animate-in fade-in duration-300">
      <div className="worship-card rounded-3xl p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <span className="text-xl">📿</span>
          <h1 className="text-lg sm:text-xl font-black font-['Tajawal']" style={{ color: 'var(--w-text)' }}>
            السبحة الذكية — وضع التركيز الكامل
          </h1>
        </div>
        <p className="text-xs mt-1" style={{ color: 'var(--w-text-muted)' }}>
          اضغط في أي مكان على الشاشة للتسبيح، مع مؤقت للجلسة واهتزاز خفيف وقائمة تشغيل تلقائية لأورادك.
        </p>
      </div>

      <ZenTasbeehTab
        todayStr={snapshot.todayStr}
        settings={snapshot.settings}
        tasbeehTargets={tasbeehTargets}
        wirdLogs={snapshot.wirdLogs}
        onLogTasbeeh={async (input) => {
          await logWirdCompletion({
            wirdId: input.wirdId,
            logDate: snapshot.todayStr,
            completedCount: input.completedCount,
            durationSeconds: input.durationSeconds,
            operationId: input.operationId,
          });
          await refresh();
        }}
        onAddTasbeehWird={async (title, targetCount) => {
          await createWirdTarget({
            title,
            kind: 'tasbeeh',
            timeSlot: 'anytime',
            targetCount,
            minTarget: Math.min(targetCount, 33),
          });
          await refresh();
        }}
        onToggleFullscreenPreference={async (enabled) => {
          await updateWorshipSettings({ tasbeehFullscreenTap: enabled });
          await refresh();
        }}
      />
    </div>
  );
};
