import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || '' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('AppErrorBoundary caught:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <main
        dir="rtl"
        role="alert"
        className="min-h-screen bg-[#070b14] text-slate-100 flex items-center justify-center p-6 font-['Tajawal']"
      >
        <section className="max-w-md w-full rounded-3xl border border-slate-800 bg-slate-900/90 p-7 text-center space-y-4 shadow-2xl">
          <h1 className="text-xl font-black">حدث خطأ غير متوقع في التطبيق</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            بياناتك المحلية محفوظة على الجهاز بأمان. أعد تحميل الصفحة للمتابعة.
          </p>
          {this.state.message && (
            <details className="text-start rounded-xl border border-slate-700 bg-slate-950/70 p-3 text-xs text-slate-400">
              <summary className="cursor-pointer font-bold">تفاصيل الخطأ</summary>
              <pre dir="ltr" className="mt-2 whitespace-pre-wrap break-words font-mono text-[11px]">
                {this.state.message}
              </pre>
            </details>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-11 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-black cursor-pointer transition-colors"
            >
              إعادة تحميل الصفحة
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = '/today';
              }}
              className="min-h-11 px-5 rounded-xl border border-slate-700 bg-slate-800 text-slate-100 text-sm font-bold cursor-pointer"
            >
              العودة إلى اليوم
            </button>
          </div>
        </section>
      </main>
    );
  }
}
