import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { PlansOverview } from './PlansOverview';
import { PlansListView } from './list/PlansListView';
import { PlansLearningView } from './learning/PlansLearningView';
import { PlansMasterTasksView } from './tasks/PlansMasterTasksView';
import { PlanRoadmapView } from './roadmap/PlanRoadmapView';

export const PlansSpace: React.FC = () => {
  return (
    <div className="w-full">
      <Routes>
        <Route index element={<PlansOverview />} />
        <Route path="list" element={<PlansListView />} />
        <Route path="roadmap/:planId" element={<PlanRoadmapView />} />
        <Route path="learning" element={<PlansLearningView />} />
        <Route path="tasks" element={<PlansMasterTasksView />} />
        <Route path="goals" element={<Navigate to="/plans/list" replace />} />
        <Route path="progress" element={<Navigate to="/plans" replace />} />
        <Route path="*" element={<Navigate to="/plans" replace />} />
      </Routes>
    </div>
  );
};
