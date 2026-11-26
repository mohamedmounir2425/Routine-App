import { useEffect, useState, type ReactNode } from 'react';
import { ConfigProvider, theme } from 'antd';
import arEG from 'antd/locale/ar_EG';
import { useTranslation } from '../../i18n';
import { useHealthThemeColor } from '../../features/health/healthTheme';

/** Scoped Ant Design tokens for health forms; layout remains in Tailwind. */
export function HealthUIProvider({ children }: { children: ReactNode }) {
  const { language } = useTranslation();
  const { primaryColor } = useHealthThemeColor();
  const [light, setLight] = useState(() => document.documentElement.classList.contains('light'));
  useEffect(() => {
    const observer = new MutationObserver(() => setLight(document.documentElement.classList.contains('light')));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  return (
    <ConfigProvider
      direction={language === 'ar' ? 'rtl' : 'ltr'}
      locale={language === 'ar' ? arEG : undefined}
      theme={{
        algorithm: light ? theme.defaultAlgorithm : theme.darkAlgorithm,
        token: { colorPrimary: primaryColor, borderRadius: 12, controlHeight: 44, fontFamily: 'Tajawal, sans-serif' },
      }}
    >
      {children}
    </ConfigProvider>
  );
}
