import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { GlobalProgressOverview } from './overview/GlobalProgressOverview';

const DailyPerformanceView = lazy(() =>
  import('./today/DailyPerformanceView').then((m) => ({ default: m.DailyPerformanceView }))
);
const WeeklyTrendsView = lazy(() =>
  import('./week/WeeklyTrendsView').then((m) => ({ default: m.WeeklyTrendsView }))
);
const SpaceComparisonView = lazy(() =>
  import('./spaces/SpaceComparisonView').then((m) => ({ default: m.SpaceComparisonView }))
);
const StrategicPlansProgressView = lazy(() =>
  import('./plans/StrategicPlansProgressView').then((m) => ({ default: m.StrategicPlansProgressView }))
);

export const GlobalProgressSpace: React.FC = () => {
  return (
    <div className="w-full">
      <Suspense fallback={<div className="min-h-[40vh]" />}>
        <Routes>
          <Route index element={<GlobalProgressOverview />} />
          <Route path="today" element={<DailyPerformanceView />} />
          <Route path="week" element={<WeeklyTrendsView />} />
          <Route path="spaces" element={<SpaceComparisonView />} />
          <Route path="plans" element={<StrategicPlansProgressView />} />
          <Route path="*" element={<Navigate to="/progress" replace />} />
        </Routes>
      </Suspense>
    </div>
  );
};
