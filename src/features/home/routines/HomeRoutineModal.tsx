import { HomePanel } from '../components/HomeLayouts';
import { HomeButton } from '../components/HomeButton';
import { HomeInput as HomeTextField, HomeTextArea } from '../components/HomeInputs';
import { HomeWorkflowDialog } from '../HomeWorkflowDialog';
import React, { useState, useEffect } from 'react';
import { X, Sparkles, Clock, Sun, Moon, ChevronDown } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { LifeTask } from '../../../types';
import { saveTask } from '../../../db/taskQueries';

interface HomeRoutineModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRoutineSaved: () => void;
  initialRoutine?: LifeTask | null;
}

export const HomeRoutineModal: React.FC<HomeRoutineModalProps> = ({
  isOpen,
  onClose,
  onRoutineSaved,
  initialRoutine,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [timeOfDay, setTimeOfDay] = useState<'morning' | 'evening' | 'any'>('morning');
  const [scheduledTime, setScheduledTime] = useState('');
  const [recurrenceRule, setRecurrenceRule] = useState<'daily' | 'weekdays' | 'weekly'>('daily');
  const [showExtra, setShowExtra] = useState(false);

  useEffect(() => {
    setShowExtra(false);
    if (initialRoutine) {
      setTitle(initialRoutine.title);
      setDescription(initialRoutine.description || '');
      setScheduledTime(initialRoutine.scheduledTime || '');
      setRecurrenceRule(initialRoutine.recurrenceRule || 'daily');
      if (initialRoutine.title.includes('صباح') || initialRoutine.scheduledTime && initialRoutine.scheduledTime < '12:00') {
        setTimeOfDay('morning');
      } else if (initialRoutine.title.includes('مساء') || initialRoutine.title.includes('نوم') || initialRoutine.scheduledTime && initialRoutine.scheduledTime >= '18:00') {
        setTimeOfDay('evening');
      } else {
        setTimeOfDay('any');
      }
    } else {
      setTitle('');
      setDescription('');
      setTimeOfDay('morning');
      setScheduledTime('');
      setRecurrenceRule('daily');
    }
  }, [initialRoutine, isOpen]);

  if (!isOpen) return null;

  const optionalFilledCount = [description.trim(), scheduledTime].filter(Boolean).length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const routineToSave: LifeTask = {
      id: initialRoutine?.id || `routine_home_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      spaceId: 'home',
      title: title.trim(),
      description: description.trim() || undefined,
      priority: 'medium',
      scheduledTime: scheduledTime || undefined,
      isCompleted: false,
      isRecurring: true,
      recurrenceRule,
      sourceType: 'routine',
      recurringCompletionDates: initialRoutine?.recurringCompletionDates || [],
      createdAt: initialRoutine?.createdAt || new Date().toISOString(),
    };

    await saveTask(routineToSave);
    onRoutineSaved();
    onClose();
  };

  return (
    <HomeWorkflowDialog open={isOpen} onClose={onClose} title="روتين منزلي">
      <HomePanel className="home-form-surface relative max-w-lg p-6 sm:p-7 text-right [.home-modal-content>&]:overflow-y-auto w-full border-0 bg-home-panel font-home text-home-text shadow-none">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-home-border mb-5">
          <HomeButton icon={<X className="w-5 h-5" />}
            aria-label="إغلاق النافذة"
            onClick={onClose}
            className="p-2 rounded-xl text-home-muted hover:text-home-text hover:bg-home-selection transition-colors cursor-pointer"
          >

          </HomeButton>
          <div className="flex items-center gap-2">
            <span className="text-xl">✨</span>
            <h2 className="text-lg font-black text-home-text">
              {initialRoutine ? 'تعديل الروتين المنزلي' : 'إضافة روتين منزلي جديد'}
            </h2>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Title */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary mb-1.5">
              <span>عنوان الروتين المنزلي</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
            </label>
            <HomeTextField
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: تهوية البيت، سقي النباتات، جرد الثلاجة..."
              required
              className="w-full"
            />
          </div>

          {/* Compact Single-Row Segmented Period Selector */}
          <div>
            <label className="block text-xs font-bold text-text-primary mb-1.5">
              فترة الروتين
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-border-default bg-bg-subtle p-1">
              <button
                type="button"
                onClick={() => setTimeOfDay('morning')}
                className={cn(
                  'min-h-[40px] rounded-lg px-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap',
                  timeOfDay === 'morning'
                    ? 'bg-warning-soft border border-warning-border text-warning-text shadow-2xs'
                    : 'text-text-muted hover:text-text-primary border border-transparent'
                )}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>صباحي</span>
              </button>
              <button
                type="button"
                onClick={() => setTimeOfDay('evening')}
                className={cn(
                  'min-h-[40px] rounded-lg px-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap',
                  timeOfDay === 'evening'
                    ? 'bg-info-soft border border-info-border text-info-text shadow-2xs'
                    : 'text-text-muted hover:text-text-primary border border-transparent'
                )}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>مسائي</span>
              </button>
              <button
                type="button"
                onClick={() => setTimeOfDay('any')}
                className={cn(
                  'min-h-[40px] rounded-lg px-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap',
                  timeOfDay === 'any'
                    ? 'bg-success-soft border border-success-border text-success-text shadow-2xs'
                    : 'text-text-muted hover:text-text-primary border border-transparent'
                )}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>مرن</span>
              </button>
            </div>
          </div>

          {/* Compact Single-Row Segmented Recurrence Rule */}
          <div>
            <label className="block text-xs font-bold text-text-primary mb-1.5">
              تكرار الروتين
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-border-default bg-bg-subtle p-1">
              {(
                [
                  { id: 'daily', label: 'يومياً' },
                  { id: 'weekdays', label: 'أيام العمل' },
                  { id: 'weekly', label: 'أسبوعياً' },
                ] as const
              ).map(rule => (
                <button
                  key={rule.id}
                  type="button"
                  onClick={() => setRecurrenceRule(rule.id)}
                  className={cn(
                    'min-h-[40px] rounded-lg px-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap',
                    recurrenceRule === rule.id
                      ? 'bg-space-soft border border-space-border text-space-text shadow-2xs'
                      : 'text-text-muted hover:text-text-primary border border-transparent'
                  )}
                >
                  {rule.label}
                </button>
              ))}
            </div>
          </div>

          {/* Collapsible Optional Details */}
          <div className="overflow-hidden rounded-2xl border border-border-default bg-bg-subtle/50">
            <button
              type="button"
              onClick={() => setShowExtra(v => !v)}
              aria-expanded={showExtra}
              className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-2.5 text-start text-xs font-bold text-text-primary transition-colors hover:bg-bg-subtle cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <span>تفاصيل إضافية (اختياري)</span>
                {optionalFilledCount > 0 && (
                  <span className="rounded-full bg-space-soft px-2 py-0.5 text-[10px] font-bold text-space-text tabular-nums">
                    {optionalFilledCount}
                  </span>
                )}
              </span>
              <ChevronDown
                className={cn(
                  'size-4 text-text-muted transition-transform duration-200',
                  showExtra && 'rotate-180'
                )}
              />
            </button>

            {showExtra && (
              <div className="space-y-3.5 border-t border-border-default p-4">
                {/* Time input */}
                <div>
                  <label className="flex items-center gap-1 text-xs font-bold text-text-primary mb-1.5">
                    <Clock className="w-3.5 h-3.5 text-space-text" />
                    <span>وقت التذكير</span>
                  </label>
                  <HomeTextField
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="w-full"
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-bold text-text-primary mb-1.5">
                    تفاصيل أو إرشادات
                  </label>
                  <HomeTextArea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="أي تفاصيل خاصة بتنفيذ هذا الروتين..."
                    rows={2}
                    className="w-full"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-home-border">
            <HomeButton
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-home-muted hover:text-home-text hover:bg-home-raised transition-colors cursor-pointer"
            >
              إلغاء
            </HomeButton>
            <HomeButton variant="primary"
              type="submit"
              className="shrink-0"
            >
              {initialRoutine ? 'حفظ التعديلات' : 'إضافة الروتين'}
            </HomeButton>
          </div>
        </form>
      </HomePanel>
    </HomeWorkflowDialog>
  );
};
