import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Calendar } from 'lucide-react';
import { GoalPlan, PlanCategory } from '../../../types';
import { createPlan, updatePlan } from '../../../db/goalPlanQueries';

interface PlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPlanSaved: () => void;
  initialPlan?: GoalPlan | null;
}

const CATEGORY_OPTIONS: Array<{ key: PlanCategory; label: string; icon: string }> = [
  { key: 'career', label: 'المسار المهني والعمل', icon: '💼' },
  { key: 'faith', label: 'الروحانيات والعبادات', icon: '🕌' },
  { key: 'health', label: 'الصحة والنشاط البدني', icon: '🏋️' },
  { key: 'finance', label: 'المالية والاستثمار', icon: '💰' },
  { key: 'personal', label: 'تطوير الذات والحياة الشخصية', icon: '🌱' },
];

export const PlanModal: React.FC<PlanModalProps> = ({
  isOpen,
  onClose,
  onPlanSaved,
  initialPlan,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PlanCategory>('career');
  const [description, setDescription] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [status, setStatus] = useState<'active' | 'paused' | 'completed'>('active');

  useEffect(() => {
    if (initialPlan) {
      setTitle(initialPlan.title);
      setCategory(initialPlan.category);
      setDescription(initialPlan.description || '');
      setTargetDate(initialPlan.targetDate || '');
      setStatus(initialPlan.status);
    } else {
      setTitle('');
      setCategory('career');
      setDescription('');
      setTargetDate('');
      setStatus('active');
    }
  }, [initialPlan, isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    if (initialPlan) {
      await updatePlan(initialPlan.id, {
        title: title.trim(),
        category,
        description: description.trim() || undefined,
        targetDate: targetDate || undefined,
        status,
      });
    } else {
      await createPlan({
        title: title.trim(),
        category,
        description: description.trim() || undefined,
        targetDate: targetDate || undefined,
        status,
      });
    }

    onPlanSaved();
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[var(--z-overlay)] flex items-end md:items-center justify-center p-0 md:p-4 bg-[var(--bg-overlay)] backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative z-[var(--z-modal)] w-full max-w-lg bg-bg-surface-elevated rounded-t-3xl rounded-b-none md:rounded-3xl border border-border-default shadow-[var(--shadow-elevated)] text-right font-['Tajawal'] max-h-[90dvh] md:max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden"
        dir="rtl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 p-4 sm:p-5 border-b border-border-default bg-bg-surface shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xl shrink-0">🎯</span>
            <h2 className="text-base sm:text-lg font-black text-text-primary truncate">
              {initialPlan ? 'تعديل الخطة الاستراتيجية' : 'إنشاء خطة استراتيجية جديدة'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-11 min-h-11 p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-subtle flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form id="plan-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Title */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">
              عنوان الخطة أو الهدف الكبير <span className="text-danger-text">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: إتقان .NET 9، حفظ 5 أجزاء من القرآن، شراء سيارة..."
              required
              className="w-full min-h-11 px-4 py-2.5 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-space-primary"
            />
          </div>

          {/* Category */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">
              مجال الخطة في حياتك
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CATEGORY_OPTIONS.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setCategory(cat.key)}
                  className={`min-h-11 py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-start gap-2 transition-all cursor-pointer ${
                    category === cat.key
                      ? 'bg-space-soft border-space-border text-space-text'
                      : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                  }`}
                >
                  <span className="text-sm shrink-0">{cat.icon}</span>
                  <span className="truncate">{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">
              لماذا هذه الخطة مهمة؟ وما هي النتيجة المرجوة؟ (اختياري)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="أكتب بوضوح الدافع وراء هذا الهدف طويل المدى..."
              rows={2}
              className="w-full px-4 py-2.5 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-xs focus:outline-none focus:border-space-primary resize-none"
            />
          </div>

          {/* Status & Target Date Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-text-secondary mb-1.5">
                حالة الخطة
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
                className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-subtle border border-border-default text-text-primary text-xs focus:outline-none focus:border-space-primary cursor-pointer"
              >
                <option value="active">نشطة ومستمرة (Active)</option>
                <option value="paused">معلقة مؤقتاً (Paused)</option>
                <option value="completed">مكتملة بالكامل (Completed)</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-text-secondary mb-1.5 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-space-text" />
                <span>الموعد المستهدف لتحقيقها</span>
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-subtle border border-border-default text-text-primary text-xs focus:outline-none focus:border-space-primary"
              />
            </div>
          </div>
        </form>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2.5 p-4 sm:p-5 border-t border-border-default bg-bg-surface shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-4 py-2 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary hover:bg-bg-subtle transition-colors cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            form="plan-form"
            className="min-h-11 px-5 py-2.5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black shadow-lg active:scale-[0.98] transition-all cursor-pointer"
          >
            {initialPlan ? 'حفظ التعديلات' : 'إنشاء الخطة'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
