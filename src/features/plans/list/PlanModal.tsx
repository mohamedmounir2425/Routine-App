import React, { useState, useEffect } from 'react';
import { Calendar, Target, Wallet } from 'lucide-react';
import { GoalPlan, PlanCategory } from '../../../types';
import { createPlan, updatePlan } from '../../../db/goalPlanQueries';
import {
  deletePlanFinancialMeta,
  getPlanFinancialMeta,
  savePlanFinancialMeta,
} from '../../../db/planMetaStore';
import { PLAN_STARTER_TEMPLATES, type PlanStarterTemplate } from '../planTemplates';
import { ResponsiveOverlay } from '../../../components/ui/ResponsiveOverlay';
import { cn } from '../../../lib/utils';

interface PlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPlanSaved: () => void;
  initialPlan?: GoalPlan | null;
}

const CATEGORY_OPTIONS: Array<{ key: PlanCategory; label: string; icon: string }> = [
  { key: 'faith', label: 'إيماني', icon: '🕌' },
  { key: 'career', label: 'مهني', icon: '💼' },
  { key: 'finance', label: 'مالي', icon: '💰' },
  { key: 'health', label: 'صحي', icon: '🏋️' },
  { key: 'personal', label: 'شخصي', icon: '🌱' },
];

export const PlanModal: React.FC<PlanModalProps> = ({
  isOpen,
  onClose,
  onPlanSaved,
  initialPlan,
}) => {
  const [planMode, setPlanMode] = useState<'roadmap' | 'financial'>('roadmap');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PlanCategory>('career');
  const [description, setDescription] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [status, setStatus] = useState<'active' | 'paused' | 'completed'>('active');
  const [targetAmount, setTargetAmount] = useState<string>('5000');
  const [currentAmount, setCurrentAmount] = useState<string>('0');
  const [currency, setCurrency] = useState<string>('ج.م');

  useEffect(() => {
    if (!isOpen) return;
    if (initialPlan) {
      setTitle(initialPlan.title);
      setCategory(initialPlan.category);
      setDescription(initialPlan.description || '');
      setTargetDate(initialPlan.targetDate || '');
      setStatus(initialPlan.status);
      const finMeta = getPlanFinancialMeta(initialPlan.id);
      if (finMeta) {
        setPlanMode('financial');
        setTargetAmount(String(finMeta.targetAmount));
        setCurrentAmount(String(finMeta.currentAmount));
        setCurrency(finMeta.currency || 'ج.م');
      } else {
        setPlanMode('roadmap');
        setTargetAmount('5000');
        setCurrentAmount('0');
        setCurrency('ج.م');
      }
    } else {
      setPlanMode('roadmap');
      setTitle('');
      setCategory('career');
      setDescription('');
      setTargetDate('');
      setStatus('active');
      setTargetAmount('5000');
      setCurrentAmount('0');
      setCurrency('ج.م');
    }
  }, [initialPlan, isOpen]);

  const handleApplyTemplate = async (tpl: PlanStarterTemplate) => {
    const target = new Date();
    target.setMonth(target.getMonth() + 3);
    await createPlan(
      {
        title: tpl.title,
        category: tpl.category,
        description: tpl.description,
        targetDate: target.toISOString().split('T')[0],
        status: 'active',
        color: tpl.color,
      },
      tpl.milestones
    );
    onPlanSaved();
    onClose();
  };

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
      if (planMode === 'financial' && Number(targetAmount) > 0) {
        savePlanFinancialMeta(initialPlan.id, {
          targetAmount: Number(targetAmount),
          currentAmount: Math.max(0, Number(currentAmount) || 0),
          currency: currency.trim() || 'ج.م',
        });
      } else {
        deletePlanFinancialMeta(initialPlan.id);
      }
    } else {
      const created = await createPlan({
        title: title.trim(),
        category,
        description: description.trim() || undefined,
        targetDate: targetDate || undefined,
        status,
      });
      if (planMode === 'financial' && Number(targetAmount) > 0) {
        savePlanFinancialMeta(created.id, {
          targetAmount: Number(targetAmount),
          currentAmount: Math.max(0, Number(currentAmount) || 0),
          currency: currency.trim() || 'ج.م',
        });
      }
    }

    onPlanSaved();
    onClose();
  };

  return (
    <ResponsiveOverlay
      open={isOpen}
      onOpenChange={(open) => !open && onClose()}
      kind="form"
      title={initialPlan ? 'تعديل الخطة' : 'خطة أو هدف جديد'}
      description="اختار نوع الهدف: خطة بمراحل أو هدف مالي للادخار"
      icon={
        <div className="size-10 rounded-xl bg-space-soft text-space-text flex items-center justify-center shrink-0">
          {planMode === 'financial' ? <Wallet className="size-5" /> : <Target className="size-5" />}
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-4 rounded-xl text-xs font-bold text-text-muted hover:text-text-primary hover:bg-bg-subtle cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            form="plan-form"
            className="min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black cursor-pointer"
          >
            {initialPlan ? 'حفظ التعديلات' : 'إنشاء الخطة'}
          </button>
        </div>
      }
    >
      <form id="plan-form" onSubmit={handleSubmit} className="space-y-4 font-['Tajawal']">
        {/* Plan Mode Switch */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setPlanMode('roadmap')}
            className={cn(
              'min-h-11 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer',
              planMode === 'roadmap'
                ? 'bg-space-soft border-space-border text-space-text'
                : 'bg-bg-subtle border-border-default text-text-muted'
            )}
          >
            <Target className="size-4" />
            <span>خطة بمراحل</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPlanMode('financial');
              setCategory('finance');
            }}
            className={cn(
              'min-h-11 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer',
              planMode === 'financial'
                ? 'bg-success-soft border-success-border text-success-text'
                : 'bg-bg-subtle border-border-default text-text-muted'
            )}
          >
            <Wallet className="size-4" />
            <span>هدف مالي للادخار</span>
          </button>
        </div>

        {/* Title */}
        <div>
          <label className="block text-xs font-bold text-text-secondary mb-1.5">
            عنوان الهدف <span className="text-danger-text">*</span>
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              planMode === 'financial'
                ? 'مثال: شراء عجلة، صندوق الطوارئ...'
                : 'مثال: حفظ سورة البقرة، تعلم ASP.NET Core...'
            }
            required
            className="w-full min-h-11 px-4 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-sm focus:outline-none focus:border-space-primary"
          />
        </div>

        {/* Financial Amount Inputs */}
        {planMode === 'financial' && (
          <div className="grid grid-cols-3 gap-2.5 rounded-2xl bg-success-soft/45 border border-success-border/70 p-3">
            <div>
              <label className="block text-[11px] font-bold text-text-secondary mb-1">المستهدف</label>
              <input
                type="number"
                min={1}
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                className="w-full min-h-10 px-2.5 rounded-xl bg-bg-surface border border-border-default text-xs font-mono text-text-primary focus:outline-none focus:border-success-base"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-text-secondary mb-1">الرصيد الحالي</label>
              <input
                type="number"
                min={0}
                value={currentAmount}
                onChange={(e) => setCurrentAmount(e.target.value)}
                className="w-full min-h-10 px-2.5 rounded-xl bg-bg-surface border border-border-default text-xs font-mono text-text-primary focus:outline-none focus:border-success-base"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-text-secondary mb-1">العملة</label>
              <input
                type="text"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full min-h-10 px-2.5 rounded-xl bg-bg-surface border border-border-default text-xs text-text-primary focus:outline-none focus:border-success-base"
              />
            </div>
          </div>
        )}

        {/* Category */}
        <div>
          <label className="block text-xs font-bold text-text-secondary mb-1.5">المجال</label>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_OPTIONS.map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setCategory(cat.key)}
                className={cn(
                  'min-h-10 px-3 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-all cursor-pointer',
                  category === cat.key
                    ? 'bg-space-soft border-space-border text-space-text'
                    : 'bg-bg-subtle border-border-default text-text-muted hover:text-text-primary'
                )}
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Status & Target Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">الحالة</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'active' | 'paused' | 'completed')}
              className="w-full min-h-11 px-3 rounded-xl bg-bg-subtle border border-border-default text-text-primary text-xs focus:outline-none focus:border-space-primary cursor-pointer"
            >
              <option value="active">نشطة الآن (التركيز)</option>
              <option value="paused">في الانتظار (Queue)</option>
              <option value="completed">مكتملة</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-text-secondary mb-1.5 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-space-text" />
              <span>موعد مستهدف (اختياري)</span>
            </label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full min-h-11 px-3 rounded-xl bg-bg-subtle border border-border-default text-text-primary text-xs focus:outline-none focus:border-space-primary"
            />
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="block text-xs font-bold text-text-secondary mb-1.5">
            ملاحظة أو دافع (اختياري)
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="ليه الهدف ده مهم ليك دلوقتي؟"
            rows={2}
            className="w-full px-4 py-2.5 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-xs focus:outline-none focus:border-space-primary resize-none"
          />
        </div>

        {/* Optional Templates when creating a new roadmap plan */}
        {!initialPlan && planMode === 'roadmap' && (
          <div className="pt-2 border-t border-border-subtle space-y-2">
            <span className="text-[11px] font-bold text-text-muted block">أو ابدأ من قالب جاهز بضغطة:</span>
            <div className="flex items-center gap-1.5 overflow-x-auto snap-x no-scrollbar pb-1">
              {PLAN_STARTER_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => void handleApplyTemplate(tpl)}
                  className="snap-start shrink-0 min-h-9 px-3 rounded-xl bg-bg-subtle hover:bg-space-soft border border-border-default hover:border-space-border text-[11px] font-bold text-text-secondary cursor-pointer inline-flex items-center gap-1"
                >
                  <span>{tpl.icon}</span>
                  <span>{tpl.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </form>
    </ResponsiveOverlay>
  );
};
