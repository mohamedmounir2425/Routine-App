import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Milestone, Calendar } from 'lucide-react';
import { PlanMilestone, GoalPlan } from '../../../types';
import { saveMilestone } from '../../../db/goalPlanQueries';

interface MilestoneModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMilestoneSaved: () => void;
  plans: GoalPlan[];
  defaultPlanId?: string;
  initialMilestone?: PlanMilestone | null;
}

export const MilestoneModal: React.FC<MilestoneModalProps> = ({
  isOpen,
  onClose,
  onMilestoneSaved,
  plans,
  defaultPlanId,
  initialMilestone,
}) => {
  const [planId, setPlanId] = useState('');
  const [title, setTitle] = useState('');
  const [order, setOrder] = useState<number>(1);
  const [targetDate, setTargetDate] = useState('');
  const [isCompleted, setIsCompleted] = useState(false);

  useEffect(() => {
    if (initialMilestone) {
      setPlanId(initialMilestone.planId);
      setTitle(initialMilestone.title);
      setOrder(initialMilestone.order);
      setTargetDate(initialMilestone.targetDate || '');
      setIsCompleted(initialMilestone.isCompleted);
    } else {
      setPlanId(defaultPlanId || (plans[0]?.id || ''));
      setTitle('');
      setOrder(1);
      setTargetDate('');
      setIsCompleted(false);
    }
  }, [initialMilestone, isOpen, defaultPlanId, plans]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !planId) return;

    await saveMilestone({
      id: initialMilestone?.id,
      planId,
      title: title.trim(),
      order,
      startDate: initialMilestone?.startDate,
      targetDate: targetDate || undefined,
      isCompleted,
      completedAt: isCompleted ? (initialMilestone?.completedAt || new Date().toISOString()) : undefined,
      dependsOnMilestoneIds: initialMilestone?.dependsOnMilestoneIds,
    });

    onMilestoneSaved();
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
        className="relative z-[var(--z-modal)] w-full max-w-md bg-bg-surface-elevated rounded-t-3xl rounded-b-none md:rounded-3xl border border-border-default shadow-[var(--shadow-elevated)] text-right font-['Tajawal'] max-h-[90dvh] md:max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden"
        dir="rtl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 p-4 sm:p-5 border-b border-border-default bg-bg-surface shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Milestone className="w-5 h-5 text-space-text shrink-0" />
            <h2 className="text-base sm:text-lg font-black text-text-primary truncate">
              {initialMilestone ? 'تعديل المرحلة' : 'إضافة مرحلة أو هدف مرحلي'}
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
        <form id="milestone-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Plan selector */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">
              الخطة التابعة لها هذه المرحلة <span className="text-danger-text">*</span>
            </label>
            <select
              value={planId}
              onChange={(e) => setPlanId(e.target.value)}
              required
              className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-subtle border border-border-default text-text-primary text-xs focus:outline-none focus:border-space-primary cursor-pointer"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          {/* Title */}
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">
              عنوان المرحلة (Milestone) <span className="text-danger-text">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: إتمام بناء الـ API ونظام الصلاحيات..."
              required
              className="w-full min-h-11 px-4 py-2.5 rounded-xl bg-bg-subtle border border-border-default text-text-primary placeholder:text-text-muted text-xs focus:outline-none focus:border-space-primary"
            />
          </div>

          {/* Order & Target Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-text-secondary mb-1.5">
                الترتيب في الخارطة
              </label>
              <input
                type="number"
                min={1}
                value={order}
                onChange={(e) => setOrder(Number(e.target.value))}
                className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-subtle border border-border-default text-text-primary text-xs focus:outline-none focus:border-space-primary"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-text-secondary mb-1.5 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-space-text" />
                <span>الموعد المستهدف</span>
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full min-h-11 px-3 py-2 rounded-xl bg-bg-subtle border border-border-default text-text-primary text-xs focus:outline-none focus:border-space-primary"
              />
            </div>
          </div>

          {/* Completed Checkbox */}
          <label className="flex items-center justify-between gap-2 min-h-11 p-3 rounded-2xl bg-bg-subtle border border-border-default cursor-pointer">
            <span className="text-xs font-bold text-text-secondary">
              تعليم المرحلة كمنجزة بالكامل؟
            </span>
            <input
              type="checkbox"
              checked={isCompleted}
              onChange={(e) => setIsCompleted(e.target.checked)}
              className="w-5 h-5 rounded accent-space-primary border-border-strong focus:ring-0 cursor-pointer"
            />
          </label>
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
            form="milestone-form"
            className="min-h-11 px-5 py-2.5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs font-black shadow-lg active:scale-[0.98] transition-all cursor-pointer"
          >
            {initialMilestone ? 'حفظ التعديلات' : 'إضافة المرحلة'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
