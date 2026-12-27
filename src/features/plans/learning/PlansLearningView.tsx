import React from 'react';
import { SpaceShell } from '../../../components/layout/SpaceShell';
import { UnifiedLearningHub } from '../../../components/learning/UnifiedLearningHub';

export const PlansLearningView: React.FC = () => {
  return (
    <SpaceShell
      icon="🎓"
      title="الدورات والكتب الموحدة"
      subtitle="كل مسارات التعلم في حياتك (إيمانية، مهنية، وشخصية) مرتبطة تلقائياً بخططك ومساحاتك"
    >
      <div className="pb-20">
        <UnifiedLearningHub />
      </div>
    </SpaceShell>
  );
};
