import { theme, type ThemeConfig } from 'antd';
import {
  Z_INDEX,
  resolveThemeTokens,
  type ThemeMode,
  type ThemePresetId,
  type ThemeSpaceId,
} from './themeTokens';

export interface CreateApplicationThemeOptions {
  preset?: ThemePresetId;
  components?: ThemeConfig['components'];
}

/**
 * Single unified Ant Design v6 theme factory.
 * Uses CSS variables (`cssVar: { key: 'routine-antd' }`) paired with exact synced
 * values from `themeTokens.ts` so AntD's color algorithms and portal layers match
 * `src/index.css` 1:1.
 */
export function createApplicationTheme(
  mode: ThemeMode,
  space?: ThemeSpaceId | null,
  options?: CreateApplicationThemeOptions
): ThemeConfig {
  const dark = mode === 'dark';
  const { neutrals, statuses, accent } = resolveThemeTokens(
    mode,
    space,
    options?.preset ?? 'default'
  );

  const baseComponents: ThemeConfig['components'] = {
    Button: {
      primaryColor: accent.primaryFg,
      primaryShadow: 'none',
      defaultBg: neutrals.bgSurface,
      defaultColor: neutrals.textPrimary,
      defaultBorderColor: neutrals.antdBorderDefault,
      fontWeight: 600,
    },
    Table: {
      cellPaddingBlock: 10,
      headerBg: neutrals.bgSubtle,
    },
    Modal: {
      contentBg: neutrals.bgSurfaceElevated,
      headerBg: neutrals.bgSurfaceElevated,
      borderRadiusLG: 18,
    },
    Drawer: {
      colorBgElevated: neutrals.bgSurfaceElevated,
    },
    Popover: {
      colorBgElevated: neutrals.bgSurfaceElevated,
      borderRadiusLG: 16,
    },
    Dropdown: {
      colorBgElevated: neutrals.bgSurfaceElevated,
      borderRadiusLG: 14,
      controlPaddingHorizontal: 12,
    },
  };

  return {
    cssVar: { key: 'routine-antd' },
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: accent.primary,
      colorPrimaryHover: accent.primaryHover,
      colorSuccess: statuses.success.base,
      colorWarning: statuses.warning.base,
      colorError: statuses.danger.base,
      colorInfo: statuses.info.base,
      colorBgBase: neutrals.bgCanvas,
      colorBgContainer: neutrals.bgSurface,
      colorBgElevated: neutrals.bgSurfaceElevated,
      colorBgLayout: neutrals.bgCanvas,
      colorText: neutrals.textPrimary,
      colorTextSecondary: neutrals.textMuted,
      colorTextPlaceholder: neutrals.textMuted,
      colorBorder: neutrals.antdBorderDefault,
      colorBorderSecondary: neutrals.antdBorderSubtle,
      fontFamily: "'Tajawal', 'Inter', system-ui, sans-serif",
      borderRadius: 12,
      borderRadiusLG: 18,
      controlHeight: 40,
      zIndexPopupBase: Z_INDEX.popover,
    },
    components: {
      ...baseComponents,
      ...options?.components,
    },
  };
}
