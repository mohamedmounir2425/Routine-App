import { Component, type ErrorInfo, type ReactNode } from 'react';

interface SpaceBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  onEmergencyBackup?: () => void | Promise<void>;
}

interface SpaceBoundaryState {
  failed: boolean;
  message: string;
}

/** Keep a failed route inside the shell so navigation to other spaces still works. */
export class SpaceBoundary extends Component<SpaceBoundaryProps, SpaceBoundaryState> {
  state: SpaceBoundaryState = { failed: false, message: '' };

  static getDerivedStateFromError(error: Error): SpaceBoundaryState {
    return { failed: true, message: error?.message || '' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Space rendering failed:', error, info);
  }

  render() {
    if (this.state.failed) {
      return (
        this.props.fallback ?? (
          <section
            role="alert"
            dir="rtl"
            className="mx-auto my-8 max-w-lg space-y-4 rounded-3xl border border-danger-border bg-bg-surface p-6 text-center shadow-[var(--shadow-card)] font-['Tajawal']"
          >
            <h2 className="text-lg font-black text-text-primary">تعذر عرض هذه المساحة</h2>
            <p className="text-sm text-text-secondary leading-relaxed">
              بياناتك محفوظة بأمان على الجهاز. يمكنك إعادة المحاولة أو العودة إلى صفحة اليوم أو حفظ نسخة احتياطية.
            </p>
            {this.state.message && (
              <details className="text-start rounded-xl border border-border-default bg-bg-subtle p-3 text-xs text-text-muted">
                <summary className="cursor-pointer font-bold text-text-secondary">تفاصيل الخطأ</summary>
                <pre dir="ltr" className="mt-2 whitespace-pre-wrap break-words font-mono text-[11px]">
                  {this.state.message}
                </pre>
              </details>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                className="min-h-11 rounded-xl bg-space-primary px-4 text-xs font-black text-space-primary-fg cursor-pointer hover:bg-space-primary-hover"
                onClick={() => this.setState({ failed: false, message: '' })}
              >
                إعادة المحاولة
              </button>
              <button
                type="button"
                className="min-h-11 rounded-xl border border-border-default bg-bg-subtle px-4 text-xs font-bold text-text-primary cursor-pointer"
                onClick={() => {
                  window.location.href = '/today';
                }}
              >
                العودة إلى اليوم
              </button>
              {this.props.onEmergencyBackup && (
                <button
                  type="button"
                  className="min-h-11 rounded-xl border border-border-default bg-bg-subtle px-4 text-xs font-bold text-text-primary cursor-pointer"
                  onClick={() => void this.props.onEmergencyBackup?.()}
                >
                  تصدير نسخة احتياطية
                </button>
              )}
            </div>
          </section>
        )
      );
    }
    return this.props.children;
  }
}
