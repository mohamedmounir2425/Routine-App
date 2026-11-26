import React from 'react';
import { Button, Modal } from 'antd';
import { Exercise } from '../../../types';
interface PlayerModalsProps {
  showExitConfirm: boolean; onCloseExitConfirm: () => void; onConfirmExit: () => void;
  onSavePartialExit?: () => void; completedExercisesCount?: number; totalExercisesCount?: number;
  showSwapModal: boolean; onCloseSwapModal: () => void; currentExerciseId?: string;
  availableExercises: Exercise[]; onSelectSwapExercise: (ex: Exercise) => void;
}
export const PlayerModals: React.FC<PlayerModalsProps> = ({ showExitConfirm, onCloseExitConfirm,
  onConfirmExit, onSavePartialExit, completedExercisesCount = 0, totalExercisesCount = 0,
  showSwapModal, onCloseSwapModal, currentExerciseId, availableExercises, onSelectSwapExercise }) => <>
  <Modal open={showExitConfirm} onCancel={onCloseExitConfirm} footer={null} centered zIndex={160}
    rootClassName="health-portal" title="التوقف عن التمرين">
    <div className="space-y-4" dir="rtl">
      <p className="health-muted">أنجزت {completedExercisesCount} من {totalExercisesCount}. يمكنك الاحتفاظ بموضعك والعودة لاحقًا، أو إنهاء الجلسة وتسجيل ما نفذته.</p>
      <Button type="primary" block onClick={onCloseExitConfirm}>متابعة التمرين</Button>
      <Button block onClick={onConfirmExit}>حفظ الموضع والخروج</Button>
      {onSavePartialExit && <Button type="text" block onClick={onSavePartialExit}>إنهاء وعرض ملخص التنفيذ</Button>}
    </div>
  </Modal>
  <Modal open={showSwapModal} onCancel={onCloseSwapModal} footer={null} centered zIndex={160}
    rootClassName="health-portal" title="استبدال التمرين">
    <div className="max-h-[60dvh] overflow-y-auto space-y-2" dir="rtl">
      <p className="health-muted mb-3">سيُحفظ البديل في سجل هذه الجلسة، وتبقى الخطة الأصلية كما هي.</p>
      {availableExercises.filter(ex => ex.id !== currentExerciseId).map(ex => <Button key={ex.id} block
        className="!h-auto !whitespace-normal !py-3 !justify-start" onClick={() => onSelectSwapExercise(ex)}>{ex.arabicName || ex.name}</Button>)}
    </div>
  </Modal>
</>;
