export type LearningItemType = 'course' | 'book';
export type LearningUnitLabel = 'lesson' | 'lecture' | 'page' | 'chapter';
export type LearningItemStatus = 'active' | 'later' | 'completed' | 'archived';

export interface LearningItem {
  id: string;
  spaceId: string; // e.g., 'worship', 'work', 'personal', 'plans'
  goalPlanId?: string | null;
  itemType: LearningItemType;
  title: string;
  authorOrTeacher?: string | null;
  totalUnits: number;
  completedUnits: number;
  unitLabel: LearningUnitLabel;
  status: LearningItemStatus;
  targetDailyUnits: number;
  lastStudiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LearningLog {
  id: string;
  learningItemId: string;
  logDate: string; // YYYY-MM-DD
  unitsCompleted: number;
  reflectionNote?: string | null;
  loggedAt: string;
}
