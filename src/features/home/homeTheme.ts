import { theme, type ThemeConfig } from 'antd';

/** Ant's color algorithms need resolved colors; Tailwind reads the same palette
 * directly. Namespaced root variables also reach dialogs rendered in body. */
export function createHomeTheme(light: boolean): ThemeConfig {
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string) => styles.getPropertyValue(`--home-${name}`).trim();
  const size = (name: string) => Number.parseFloat(token(name)) || 14;
  return {
    algorithm: light ? theme.defaultAlgorithm : theme.darkAlgorithm,
    token: {
      colorPrimary: token('button'),
      colorSuccess: token('green'),
      colorWarning: token('warn'),
      colorError: token('danger'),
      colorInfo: token('info'),
      colorBgContainer: token('input'),
      colorBgElevated: token('panel'),
      colorBgLayout: token('bg'),
      colorText: token('text'),
      colorTextSecondary: token('muted'),
      colorTextPlaceholder: token('muted'),
      colorBorder: token('border'),
      colorBorderSecondary: token('border'),
      borderRadius: size('radius-control'),
      borderRadiusLG: size('radius-panel'),
      controlHeight: size('control-height'),
      fontSize: size('font-size'),
      fontFamily: token('font-family'),
      zIndexPopupBase: 1300,
    },
    components: {
      Checkbox: { controlInteractiveSize: 20 },
      Button: {
        primaryColor: token('button-text'),
        primaryShadow: 'none',
        defaultBg: token('panel'),
        defaultColor: token('text'),
        defaultBorderColor: token('border'),
        fontWeight: 600,
      },
      Input: { activeShadow: `0 0 0 3px ${token('selection')}` },
      InputNumber: { activeShadow: `0 0 0 3px ${token('selection')}` },
      DatePicker: { activeShadow: `0 0 0 3px ${token('selection')}` },
      Select: {
        optionSelectedColor: token('selection-text'),
        optionSelectedBg: token('selection'),
        optionSelectedFontWeight: 600,
      },
      Segmented: {
        trackBg: token('raised'),
        itemSelectedBg: token('panel'),
        itemSelectedColor: token('text'),
        itemColor: token('muted'),
        borderRadius: 11,
        borderRadiusSM: 8,
      },
      Table: { headerBg: token('raised'), cellPaddingBlock: 10 },
      Card: { colorBgContainer: token('panel') },
      Modal: { contentBg: token('panel'), headerBg: token('panel'), borderRadiusLG: 18 },
      Drawer: { colorBgElevated: token('panel'), paddingLG: 20 },
      Popover: { colorBgElevated: token('panel'), borderRadiusLG: 16 },
      Dropdown: { colorBgElevated: token('panel'), borderRadiusLG: 14, controlPaddingHorizontal: 12 },
      Tooltip: { borderRadius: 10 },
    },
  };
}
