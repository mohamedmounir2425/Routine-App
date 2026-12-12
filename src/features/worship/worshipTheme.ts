import { theme, type ThemeConfig } from 'antd';

export type WorshipPalette = 'olive' | 'teal';

export function createWorshipTheme(light: boolean, palette: WorshipPalette): ThemeConfig {
  const isOlive = palette === 'olive';

  const primary = isOlive
    ? light
      ? '#567330'
      : '#7ca04f'
    : light
      ? '#136f63'
      : '#17a88e';

  const gold = isOlive
    ? light
      ? '#a67c2e'
      : '#d4ad54'
    : light
      ? '#b8841e'
      : '#f5b727';

  const bgContainer = isOlive
    ? light
      ? '#fffdf8'
      : '#16221b'
    : light
      ? '#ffffff'
      : '#0f252a';

  const bgElevated = isOlive
    ? light
      ? '#fbf8f0'
      : '#152019'
    : light
      ? '#ffffff'
      : '#0c1f23';

  const bgLayout = isOlive
    ? light
      ? '#f5f1e8'
      : '#0c120e'
    : light
      ? '#f1f6f5'
      : '#071316';

  const text = isOlive
    ? light
      ? '#1f241b'
      : '#f5f2ea'
    : light
      ? '#112423'
      : '#f4f8f8';

  const textSecondary = isOlive
    ? light
      ? '#767465'
      : '#938e7f'
    : light
      ? '#617c7a'
      : '#849e9f';

  const border = isOlive
    ? light
      ? 'rgba(94, 84, 62, 0.16)'
      : 'rgba(235, 226, 204, 0.12)'
    : light
      ? 'rgba(15, 76, 70, 0.14)'
      : 'rgba(255, 255, 255, 0.11)';

  return {
    algorithm: light ? theme.defaultAlgorithm : theme.darkAlgorithm,
    token: {
      colorPrimary: primary,
      colorSuccess: primary,
      colorWarning: gold,
      colorInfo: primary,
      colorBgContainer: bgContainer,
      colorBgElevated: bgElevated,
      colorBgLayout: bgLayout,
      colorText: text,
      colorTextSecondary: textSecondary,
      colorBorder: border,
      colorBorderSecondary: border,
      borderRadius: 12,
      borderRadiusLG: 18,
      controlHeight: 40,
      fontSize: 13,
      fontFamily: "'Tajawal', 'Inter', system-ui, sans-serif",
      zIndexPopupBase: 1400,
    },
    components: {
      Button: {
        fontWeight: 700,
        primaryShadow: 'none',
      },
      Slider: {
        trackBg: primary,
        trackHoverBg: primary,
        handleColor: primary,
        handleActiveColor: primary,
        dotActiveBorderColor: primary,
        railBg: light ? 'rgba(94, 84, 62, 0.18)' : 'rgba(255, 255, 255, 0.14)',
        railSize: 6,
        handleSize: 18,
        handleSizeHover: 20,
      },
      Segmented: {
        trackBg: light ? 'rgba(94, 84, 62, 0.08)' : 'rgba(255, 255, 255, 0.06)',
        itemSelectedBg: bgContainer,
        itemSelectedColor: primary,
        itemColor: textSecondary,
        borderRadius: 12,
      },
      Select: {
        optionSelectedBg: light ? 'rgba(86, 115, 48, 0.12)' : 'rgba(124, 160, 79, 0.18)',
        optionSelectedFontWeight: 700,
      },
      Drawer: {
        colorBgElevated: bgElevated,
      },
      Dropdown: {
        colorBgElevated: bgElevated,
      },
    },
  };
}
