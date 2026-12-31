import React, { useEffect, useRef, useState } from 'react';
import { useAuth, AuthModalMode } from '../../context/AuthContext';
import { ResponsiveOverlay } from '../ui/ResponsiveOverlay';
import {
  Mail,
  Lock,
  User as UserIcon,
  Sparkles,
  Cloud,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';

export const AuthModal: React.FC = () => {
  const {
    isAuthModalOpen,
    closeAuthModal,
    authModalMode,
    setAuthModalMode,
    signInWithEmail,
    signInWithGoogle,
    signUpWithEmail,
    resetPassword,
    isConfigured,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  if (!isAuthModalOpen) return null;

  const resetFormState = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(false);
  };

  const handleSwitchMode = (mode: AuthModalMode) => {
    resetFormState();
    setAuthModalMode(mode);
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsGoogleLoading(true);
    try {
      const { error } = await signInWithGoogle();
      if (error) {
        setErrorMsg(error.message || 'تعذر فتح تسجيل الدخول عبر Google');
        setIsGoogleLoading(false);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر الاتصال بحساب Google');
      setIsGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!email.trim()) {
      setErrorMsg('يرجى إدخال البريد الإلكتروني');
      return;
    }

    if (authModalMode !== 'forgot' && !password) {
      setErrorMsg('يرجى إدخال كلمة المرور');
      return;
    }

    if (authModalMode === 'signup' && password.length < 6) {
      setErrorMsg('كلمة المرور يجب أن لا تقل عن 6 أحرف أو أرقام');
      return;
    }

    setIsSubmitting(true);

    try {
      if (authModalMode === 'signin') {
        const { error } = await signInWithEmail(email.trim(), password);
        if (error) {
          if (error.message?.includes('Invalid login credentials')) {
            setErrorMsg('البريد الإلكتروني أو كلمة المرور غير صحيحة');
          } else if (error.message?.includes('Email not confirmed')) {
            setErrorMsg('يرجى تأكيد بريدك الإلكتروني من خلال الرابط المرسل إليك');
          } else {
            setErrorMsg(error.message || 'فشل تسجيل الدخول، يرجى المحاولة لاحقاً');
          }
        }
      } else if (authModalMode === 'signup') {
        const { error, data } = await signUpWithEmail(email.trim(), password, fullName.trim());
        if (error) {
          if (error.message?.includes('already registered')) {
            setErrorMsg('هذا البريد الإلكتروني مسجل بالفعل، يمكنك تسجيل الدخول');
          } else {
            setErrorMsg(error.message || 'فشل إنشاء الحساب');
          }
        } else if (data?.user && !data.session) {
          setSuccessMsg('تم إنشاء الحساب بنجاح! يرجى مراجعة بريدك الإلكتروني لتأكيد التسجيل.');
        } else {
          setSuccessMsg('تم إنشاء حسابك وتسجيل الدخول بنجاح!');
          if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
          closeTimerRef.current = window.setTimeout(() => {
            closeAuthModal();
          }, 1200);
        }
      } else if (authModalMode === 'forgot') {
        const { error } = await resetPassword(email.trim());
        if (error) {
          setErrorMsg(error.message || 'فشل إرسال رابط استعادة كلمة المرور');
        } else {
          setSuccessMsg('تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.');
        }
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'حدث خطأ غير متوقع');
    } finally {
      setIsSubmitting(false);
    }
  };

  const title =
    authModalMode === 'signin'
      ? 'تسجيل الدخول'
      : authModalMode === 'signup'
        ? 'إنشاء حساب جديد'
        : 'استعادة كلمة المرور';

  return (
    <ResponsiveOverlay
      open={isAuthModalOpen}
      onOpenChange={(next) => {
        if (!next) closeAuthModal();
      }}
      kind="form"
      dir="rtl"
      title={title}
      description="لمزامنة مساحات حياتك وخططك وبياناتك بأمان بين جميع أجهزتك"
      desktopClassName="max-w-md"
    >
      <div className="space-y-4 font-['Tajawal'] text-text-primary">
        <div className="flex justify-center">
          <div className="grid size-12 place-items-center rounded-2xl border border-space-border bg-space-soft text-space-text">
            <Cloud className="size-6" />
          </div>
        </div>

        {!isConfigured && (
          <div className="p-3 rounded-2xl bg-warning-soft border border-warning-border flex items-start gap-2.5 text-xs text-warning-text">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">المزامنة السحابية غير مفعلة حالياً</p>
              <p className="text-[11px] mt-0.5 opacity-90">
                {import.meta.env.DEV
                  ? 'أضف VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY في .env.local لتفعيل المزامنة.'
                  : 'بياناتك محفوظة محلياً على هذا الجهاز بأمان.'}
              </p>
            </div>
          </div>
        )}

        {authModalMode !== 'forgot' && (
          <div className="flex rounded-2xl bg-bg-subtle p-1 border border-border-default">
            <button
              type="button"
              onClick={() => handleSwitchMode('signin')}
              className={`flex-1 min-h-10 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                authModalMode === 'signin'
                  ? 'bg-space-primary text-space-primary-fg shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              تسجيل الدخول
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('signup')}
              className={`flex-1 min-h-10 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                authModalMode === 'signup'
                  ? 'bg-space-primary text-space-primary-fg shadow-xs'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              حساب جديد
            </button>
          </div>
        )}

        {errorMsg && (
          <div role="alert" className="p-3 rounded-2xl bg-danger-soft border border-danger-border flex items-start gap-2.5 text-xs text-danger-text">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div role="status" className="p-3 rounded-2xl bg-success-soft border border-success-border flex items-start gap-2.5 text-xs text-success-text">
            <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {authModalMode !== 'forgot' && (
          <div>
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={isSubmitting || isGoogleLoading || !isConfigured}
              className="w-full min-h-11 px-4 rounded-2xl border border-border-default bg-bg-surface hover:bg-bg-subtle text-text-primary font-bold text-xs sm:text-sm shadow-xs transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isGoogleLoading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                  <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                </svg>
              )}
              <span>المتابعة بحساب Google</span>
            </button>
            <div className="relative my-3.5 flex items-center">
              <div className="flex-1 border-t border-border-default" />
              <span className="px-3 text-[11px] font-medium text-text-muted">أو بالبريد الإلكتروني</span>
              <div className="flex-1 border-t border-border-default" />
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {authModalMode === 'signup' && (
            <div>
              <label className="block text-xs font-bold text-text-secondary mb-1.5">الاسم الكامل</label>
              <div className="relative">
                <div className="absolute inset-y-0 start-0 ps-3 flex items-center pointer-events-none text-text-muted">
                  <UserIcon className="size-4" />
                </div>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="الاسم الكامل"
                  className="w-full min-h-11 ps-10 pe-3 rounded-2xl bg-bg-subtle border border-border-default text-text-primary text-xs placeholder:text-text-muted focus:outline-none focus:border-space-primary transition-all"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1.5">البريد الإلكتروني</label>
            <div className="relative">
              <div className="absolute inset-y-0 start-0 ps-3 flex items-center pointer-events-none text-text-muted">
                <Mail className="size-4" />
              </div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                dir="ltr"
                className="w-full min-h-11 ps-10 pe-3 rounded-2xl bg-bg-subtle border border-border-default text-text-primary text-xs placeholder:text-text-muted focus:outline-none focus:border-space-primary transition-all text-left"
              />
            </div>
          </div>

          {authModalMode !== 'forgot' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-text-secondary">كلمة المرور</label>
                {authModalMode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => handleSwitchMode('forgot')}
                    className="text-[11px] font-bold text-space-text hover:underline cursor-pointer"
                  >
                    نسيت كلمة المرور؟
                  </button>
                )}
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 start-0 ps-3 flex items-center pointer-events-none text-text-muted">
                  <Lock className="size-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  dir="ltr"
                  className="w-full min-h-11 ps-10 pe-11 rounded-2xl bg-bg-subtle border border-border-default text-text-primary text-xs placeholder:text-text-muted focus:outline-none focus:border-space-primary transition-all text-left"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 end-0 w-11 flex items-center justify-center text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || !isConfigured}
            className="w-full min-h-11 mt-2 rounded-2xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg font-black text-xs sm:text-sm shadow-sm active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <>
                <Sparkles className="size-4" />
                <span>
                  {authModalMode === 'signin' && 'دخول والمزامنة'}
                  {authModalMode === 'signup' && 'إنشاء الحساب وبدء المزامنة'}
                  {authModalMode === 'forgot' && 'إرسال رابط الاستعادة'}
                </span>
              </>
            )}
          </button>
        </form>

        {authModalMode === 'forgot' && (
          <div className="text-center">
            <button
              type="button"
              onClick={() => handleSwitchMode('signin')}
              className="min-h-10 text-xs text-text-secondary hover:text-text-primary inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowRight className="size-3.5" />
              <span>العودة لتسجيل الدخول</span>
            </button>
          </div>
        )}

        <div className="pt-3 border-t border-border-default space-y-2 text-center">
          <p className="text-[11px] text-text-muted inline-flex items-center justify-center gap-1.5">
            <ShieldCheck className="size-3.5 text-success-text shrink-0" />
            <span>خصوصية كاملة: بياناتك تعمل محلياً أولاً وتُزامن فقط عند تسجيل الدخول.</span>
          </p>
          <div>
            <button
              type="button"
              onClick={closeAuthModal}
              className="min-h-10 text-xs font-bold text-text-secondary hover:text-text-primary transition-colors px-3 cursor-pointer"
            >
              المتابعة كضيف محلياً دون مزامنة
            </button>
          </div>
        </div>
      </div>
    </ResponsiveOverlay>
  );
};
