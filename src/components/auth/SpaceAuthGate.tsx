import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, FlaskConical, Home, LayoutGrid, Lock, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export interface SpaceAuthGateProps {
  space: 'work' | 'home';
}

const SPACE_COPY: Record<
  'work' | 'home',
  {
    regionLabel: string;
    title: string;
    description: string;
    icon: React.ReactNode;
  }
> = {
  work: {
    regionLabel: 'تسجيل الدخول مطلوب لمساحة العمل',
    title: 'تسجيل الدخول مطلوب لمساحة العمل',
    description:
      'لحماية مهام الفريق ومنع اختلاط البيانات المحلية مع حسابك، يرجى تسجيل الدخول قبل الدخول إلى مساحة العمل. بعد أول تسجيل دخول ستستمر المساحة بالعمل محلياً حتى عند انقطاع الاتصال.',
    icon: <Lock className="w-6 h-6" strokeWidth={1.75} />,
  },
  home: {
    regionLabel: 'تسجيل الدخول مطلوب لمساحة المنزل والأسرة',
    title: 'تسجيل الدخول مطلوب لمساحة المنزل',
    description:
      'لحماية بيانات البيت والمشتريات والمشاركة العائلية ومنع اختلاط البيانات المحلية مع حسابك، يرجى تسجيل الدخول أولاً. بعد الدخول ستعمل المساحة محلياً حتى عند انقطاع الاتصال.',
    icon: <Home className="w-6 h-6" strokeWidth={1.75} />,
  },
};

export const SpaceAuthGate: React.FC<SpaceAuthGateProps> = ({ space }) => {
  const { openAuthModal, isDevDemoAvailable, enterDevDemoMode } = useAuth();
  const copy = SPACE_COPY[space];

  return (
    <div
      dir="rtl"
      className="min-h-[70dvh] w-full flex items-center justify-center p-4"
    >
      <section
        role="region"
        aria-label={copy.regionLabel}
        className="w-full max-w-md rounded-xl border border-border-default bg-bg-surface p-6 text-center shadow-sm space-y-4"
      >
        <div className="mx-auto w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
          {copy.icon}
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-text-primary">{copy.title}</h1>
          <p className="text-sm text-text-secondary leading-relaxed">
            {copy.description}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => openAuthModal('signin')}
            className="min-h-11 px-4 rounded-lg bg-primary text-primary-foreground hover:opacity-90 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity"
          >
            <LogIn className="w-4 h-4" strokeWidth={2} />
            <span>تسجيل الدخول</span>
          </button>
          <button
            type="button"
            onClick={() => openAuthModal('signup')}
            className="min-h-11 px-4 rounded-lg border border-border-strong bg-transparent hover:bg-bg-subtle text-text-primary text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <UserPlus className="w-4 h-4" strokeWidth={2} />
            <span>إنشاء حساب جديد</span>
          </button>
        </div>

        {import.meta.env.DEV && isDevDemoAvailable && (
          <div className="pt-3 border-t border-border-default space-y-2">
            <button
              type="button"
              onClick={enterDevDemoMode}
              className="w-full min-h-11 px-4 rounded-lg border border-warning-border bg-warning-soft hover:brightness-95 text-warning-text text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              <FlaskConical className="w-4 h-4" strokeWidth={2} />
              <span>دخول للتجربة (Dev Demo)</span>
            </button>
            <p className="text-[11px] text-text-muted leading-relaxed">
              بيانات تجريبية محلية معزولة (LifeOS_demo_v1) — بدون اتصال بـ Supabase.
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-border-default">
          <Link
            to="/today"
            className="min-h-10 px-3 rounded-lg text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-bg-subtle inline-flex items-center justify-center gap-1.5 no-underline transition-colors"
          >
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
            <span>العودة للصفحة الرئيسية</span>
          </Link>
          <Link
            to="/spaces"
            className="min-h-10 px-3 rounded-lg text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-bg-subtle inline-flex items-center justify-center gap-1.5 no-underline transition-colors"
          >
            <LayoutGrid className="w-3.5 h-3.5" strokeWidth={2} />
            <span>كل المساحات</span>
          </Link>
        </div>
      </section>
    </div>
  );
};
