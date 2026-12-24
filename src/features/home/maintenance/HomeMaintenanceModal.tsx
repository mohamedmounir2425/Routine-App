import { HomePanel } from '../components/HomeLayouts';
import { HomeButton } from '../components/HomeButton';
import { HomeInput as HomeTextField, HomeTextArea } from '../components/HomeInputs';
import { HomeWorkflowDialog } from '../HomeWorkflowDialog';
import React, { useState, useEffect } from 'react';
import { X, Wrench, Calendar, ChevronDown } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { LifeTask, TaskPriority } from '../../../types';
import { saveTask } from '../../../db/taskQueries';

export type MaintenanceCategory = 'ac' | 'plumbing' | 'electrical' | 'appliances' | 'furniture' | 'general';

interface HomeMaintenanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMaintenanceSaved: () => void;
  initialTask?: LifeTask | null;
  defaultCategory?: MaintenanceCategory;
}

const CATEGORY_LABELS: Record<MaintenanceCategory, { label: string; icon: string }> = {
  ac: { label: 'تكييف وتهوية', icon: '❄️' },
  plumbing: { label: 'سباكة ومياه', icon: '🚰' },
  electrical: { label: 'كهرباء وإضاءة', icon: '⚡' },
  appliances: { label: 'أجهزة منزلية', icon: '🔌' },
  furniture: { label: 'أثاث وترميمات', icon: '🔨' },
  general: { label: 'فحص دوري عام', icon: '🔍' },
};

export const HomeMaintenanceModal: React.FC<HomeMaintenanceModalProps> = ({
  isOpen,
  onClose,
  onMaintenanceSaved,
  initialTask,
  defaultCategory = 'ac',
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<MaintenanceCategory>(defaultCategory);
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceRule, setRecurrenceRule] = useState<'daily' | 'weekdays' | 'weekly'>('weekly');
  const [showExtra, setShowExtra] = useState(false);

  useEffect(() => {
    setShowExtra(false);
    if (initialTask) {
      // Parse category tag from title if present
      let cleanTitle = initialTask.title;
      for (const [catKey, catVal] of Object.entries(CATEGORY_LABELS)) {
        if (cleanTitle.startsWith(`[${catVal.label}]`)) {
          cleanTitle = cleanTitle.replace(`[${catVal.label}]`, '').trim();
          setCategory(catKey as MaintenanceCategory);
          break;
        }
      }
      setTitle(cleanTitle);
      setDescription(initialTask.description || '');
      setPriority(initialTask.priority);
      setDueDate(initialTask.dueDate || '');
      setIsRecurring(!!initialTask.isRecurring);
      setRecurrenceRule(initialTask.recurrenceRule || 'weekly');
    } else {
      setTitle('');
      setCategory(defaultCategory);
      setDescription('');
      setPriority('medium');
      setDueDate(new Date().toISOString().split('T')[0]);
      setIsRecurring(false);
      setRecurrenceRule('weekly');
    }
  }, [initialTask, isOpen, defaultCategory]);

  if (!isOpen) return null;

  const optionalFilledCount = [description.trim(), dueDate].filter(Boolean).length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const catInfo = CATEGORY_LABELS[category];
    const formattedTitle = `[${catInfo.label}] ${title.trim()}`;

    const taskToSave: LifeTask = {
      id: initialTask?.id || `task_maint_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      spaceId: 'home',
      title: formattedTitle,
      description: description.trim() || undefined,
      priority,
      dueDate: dueDate || undefined,
      isRecurring,
      recurrenceRule: isRecurring ? recurrenceRule : undefined,
      sourceType: 'manual',
      isCompleted: initialTask ? initialTask.isCompleted : false,
      completedAt: initialTask?.completedAt,
      recurringCompletionDates: initialTask?.recurringCompletionDates,
      createdAt: initialTask?.createdAt || new Date().toISOString(),
    };

    await saveTask(taskToSave);
    onMaintenanceSaved();
    onClose();
  };

  return (
    <HomeWorkflowDialog open={isOpen} onClose={onClose} title="صيانة المنزل">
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
            <Wrench className="w-5 h-5 text-home-accent" />
            <h2 className="text-lg font-black text-home-text">
              {initialTask ? 'تعديل مهمة صيانة' : 'إضافة صيانة منزلية'}
            </h2>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Title */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary mb-1.5">
              <span>موضوع الصيانة أو الإصلاح</span>
              <span className="font-bold text-danger-base" aria-hidden="true">*</span>
              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-danger-text">مطلوب</span>
            </label>
            <HomeTextField
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: تنظيف فلاتر التكييف، فحص خراطيم الغسالة..."
              required
              className="w-full"
            />
          </div>

          {/* Category selection */}
          <div>
            <label className="block text-xs font-bold text-text-primary mb-1.5">
              تصنيف الصيانة
            </label>
            <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-0.5">
              {(Object.keys(CATEGORY_LABELS) as MaintenanceCategory[]).map((catKey) => {
                const item = CATEGORY_LABELS[catKey];
                const active = category === catKey;
                return (
                  <button
                    key={catKey}
                    type="button"
                    onClick={() => setCategory(catKey)}
                    className={cn(
                      'snap-start shrink-0 min-h-10 px-3 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap',
                      active
                        ? 'bg-space-soft border-space-border text-space-text shadow-2xs'
                        : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                    )}
                  >
                    <span>{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact Single-Row Segmented Urgency / Priority */}
          <div>
            <label className="block text-xs font-bold text-text-primary mb-1.5">
              درجة العجلة
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-border-default bg-bg-subtle p-1">
              <button
                type="button"
                onClick={() => setPriority('high')}
                className={cn(
                  'min-h-[40px] rounded-lg px-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap',
                  priority === 'high'
                    ? 'bg-danger-soft border border-danger-border text-danger-text shadow-2xs'
                    : 'text-text-muted hover:text-text-primary border border-transparent'
                )}
              >
                🔴 عاجلة
              </button>
              <button
                type="button"
                onClick={() => setPriority('medium')}
                className={cn(
                  'min-h-[40px] rounded-lg px-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap',
                  priority === 'medium'
                    ? 'bg-warning-soft border border-warning-border text-warning-text shadow-2xs'
                    : 'text-text-muted hover:text-text-primary border border-transparent'
                )}
              >
                🟡 وقائية
              </button>
              <button
                type="button"
                onClick={() => setPriority('low')}
                className={cn(
                  'min-h-[40px] rounded-lg px-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap',
                  priority === 'low'
                    ? 'bg-space-soft border border-space-border text-space-text shadow-2xs'
                    : 'text-text-muted hover:text-text-primary border border-transparent'
                )}
              >
                🟢 مرنة
              </button>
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
                {/* Due date */}
                <div>
                  <label className="flex items-center gap-1 text-xs font-bold text-text-primary mb-1.5">
                    <Calendar className="w-3.5 h-3.5 text-space-text" />
                    <span>الموعد المحدد للصيانة</span>
                  </label>
                  <HomeTextField
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full"
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-bold text-text-primary mb-1.5">
                    ملاحظات أو مواصفات الفني
                  </label>
                  <HomeTextArea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="رقم الفني، قطع الغيار المطلوبة، أو ملاحظات الصيانة السابقة..."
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
              {initialTask ? 'حفظ التعديلات' : 'تسجيل الصيانة'}
            </HomeButton>
          </div>
        </form>
      </HomePanel>
    </HomeWorkflowDialog>
  );
};
