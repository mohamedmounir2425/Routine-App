import React from 'react';
import {
  BookOpenText,
  Briefcase,
  Coins,
  Heartbeat,
  Plant,
} from '@phosphor-icons/react';
import type { PlanCategory } from '../../../types';

interface PlanCategoryIconProps {
  category: PlanCategory;
  className?: string;
}

export const PlanCategoryIcon: React.FC<PlanCategoryIconProps> = ({
  category,
  className = 'size-4',
}) => {
  switch (category) {
    case 'faith':
      return <BookOpenText className={className} weight="duotone" />;
    case 'career':
      return <Briefcase className={className} weight="duotone" />;
    case 'health':
      return <Heartbeat className={className} weight="duotone" />;
    case 'finance':
      return <Coins className={className} weight="duotone" />;
    case 'personal':
    default:
      return <Plant className={className} weight="duotone" />;
  }
};
