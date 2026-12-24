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
      position="bottom-center"
      className="toaster group font-['Tajawal']"
      toastOptions={{
        classNames: {
          toast:
            'group toast group-[.toaster]:bg-card group-[.toaster]:text-card-foreground group-[.toaster]:border-border group-[.toaster]:shadow-[var(--shadow-elevated)] group-[.toaster]:rounded-2xl',
          description: 'group-[.toast]:text-muted-foreground',
          actionButton:
            'group-[.toast]:bg-primary group-[.toast]:text-primary-foreground group-[.toast]:rounded-lg group-[.toast]:font-semibold',
          cancelButton:
            'group-[.toast]:bg-muted group-[.toast]:text-muted-foreground group-[.toast]:rounded-lg',
        },
      }}
      {...props}
    />
  );
}
