import { useEffect, useState, type ComponentProps } from 'react';
import { Toaster as Sonner } from 'sonner';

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
      dir="auto"
      position="top-center"
      richColors
      closeButton
      offset={{ top: 'max(14px, env(safe-area-inset-top))' }}
      className="toaster group font-['Tajawal']"
      toastOptions={{
        classNames: {
          toast:
            'group toast rounded-2xl shadow-[var(--shadow-elevated)] font-["Tajawal"] text-sm font-semibold',
          description: 'text-xs opacity-90',
          actionButton:
            'rounded-lg font-semibold',
          cancelButton:
            'rounded-lg font-semibold',
        },
      }}
      {...props}
    />
  );
}
