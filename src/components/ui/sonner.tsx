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
      visibleToasts={3}
      closeButton={false}
      style={{ zIndex: 9999 }}
      offset={{ top: 'max(12px, env(safe-area-inset-top))' }}
      className="toaster group font-['Tajawal']"
      icons={{
        success: (
          <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-emerald-500/14 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-4" strokeWidth={2.1} />
          </span>
        ),
        error: (
          <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-rose-500/14 text-rose-600 dark:text-rose-400">
            <XCircle className="size-4" strokeWidth={2.1} />
          </span>
        ),
        warning: (
          <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-amber-500/14 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="size-4" strokeWidth={2.1} />
          </span>
        ),
        info: (
          <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-sky-500/14 text-sky-600 dark:text-sky-400">
            <Info className="size-4" strokeWidth={2.1} />
          </span>
        ),
      }}
      toastOptions={{
        classNames: {
          toast: 'font-["Tajawal"]',
          title: 'text-[13px] font-semibold leading-snug',
          description: 'text-[11.5px] font-medium mt-0.5',
          icon: '!m-0 !w-6 !h-6 !shrink-0',
        },
      }}
      {...props}
    />
  );
}
