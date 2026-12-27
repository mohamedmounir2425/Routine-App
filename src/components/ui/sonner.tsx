import { useEffect, useState, type ComponentProps } from 'react';
import { Toaster as Sonner } from 'sonner';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

export type ToasterProps = ComponentProps<typeof Sonner>;

function detectDocumentTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.classList.contains('light') ? 'light' : 'dark';
}

export function Toaster({ theme, ...props }: ToasterProps) {
  const [activeTheme, setActiveTheme] = useState<'light' | 'dark'>(detectDocumentTheme);

  useEffect(() => {
    if (theme && theme !== 'system') return;
    const root = document.documentElement;
    const observer = new MutationObserver(() => setActiveTheme(detectDocumentTheme()));
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, [theme]);

  const resolvedTheme = theme && theme !== 'system' ? theme : activeTheme;

  return (
    <Sonner
      theme={resolvedTheme}
      dir="rtl"
      position="top-center"
      duration={3200}
      closeButton
      visibleToasts={3}
      style={{ zIndex: 9999 }}
      offset={{ top: 'max(14px, env(safe-area-inset-top))' }}
      className="toaster group font-['Tajawal']"
      icons={{
        success: (
          <span className="grid size-7 shrink-0 place-items-center rounded-xl bg-emerald-500/18 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-4" strokeWidth={2.25} />
          </span>
        ),
        error: (
          <span className="grid size-7 shrink-0 place-items-center rounded-xl bg-rose-500/18 text-rose-600 dark:text-rose-400">
            <XCircle className="size-4" strokeWidth={2.25} />
          </span>
        ),
        warning: (
          <span className="grid size-7 shrink-0 place-items-center rounded-xl bg-amber-500/18 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="size-4" strokeWidth={2.25} />
          </span>
        ),
        info: (
          <span className="grid size-7 shrink-0 place-items-center rounded-xl bg-sky-500/18 text-sky-600 dark:text-sky-400">
            <Info className="size-4" strokeWidth={2.25} />
          </span>
        ),
      }}
      toastOptions={{
        classNames: {
          toast:
            'group toast !rounded-2xl !border !border-[var(--border-strong)] !bg-[var(--bg-surface-elevated)] !text-[var(--text-primary)] !px-3.5 !py-3 !gap-3 !shadow-[0_18px_40px_-10px_rgba(0,0,0,0.45),0_4px_12px_-2px_rgba(0,0,0,0.2)] font-["Tajawal"] text-[13px] font-bold',
          title: '!text-[var(--text-primary)] !font-bold !text-[13px] !leading-snug',
          description: '!text-[var(--text-secondary)] !text-xs !font-medium !mt-0.5',
          icon: '!m-0 !w-7 !h-7 !shrink-0',
          success: '!border-s-4 !border-s-emerald-500',
          error: '!border-s-4 !border-s-rose-500',
          warning: '!border-s-4 !border-s-amber-500',
          info: '!border-s-4 !border-s-sky-500',
          closeButton:
            '!bg-[var(--bg-subtle)] !border !border-[var(--border-default)] !text-[var(--text-muted)] hover:!text-[var(--text-primary)]',
          actionButton:
            '!rounded-xl !font-bold !text-xs !bg-[var(--space-primary,var(--primary))] !text-white !px-3 !py-1.5',
          cancelButton:
            '!rounded-xl !font-semibold !text-xs !bg-[var(--bg-subtle)] !text-[var(--text-primary)] !px-3 !py-1.5',
        },
      }}
      {...props}
    />
  );
}
