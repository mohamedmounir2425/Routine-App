import { type ThemeConfig } from 'antd';
import { createApplicationTheme } from '../../shared/theme/applicationTheme';
import { resolveThemeTokens, type ThemePresetId } from '../../shared/theme/themeTokens';

/**
 * Delegates to the unified application theme factory with Home Space accent
 * and lightweight component overrides — zero duplicated color hexes.
 */
export function createHomeTheme(light: boolean, preset: ThemePresetId = 'default'): ThemeConfig {
  const mode = light ? 'light' : 'dark';
  const { neutrals, accent } = resolveThemeTokens(mode, 'home', preset);

  return createApplicationTheme(mode, 'home', {
    preset,
    components: {
      Checkbox: { controlInteractiveSize: 20 },
      Input: { activeShadow: `0 0 0 3px ${accent.soft}` },
      InputNumber: { activeShadow: `0 0 0 3px ${accent.soft}` },
      DatePicker: { activeShadow: `0 0 0 3px ${accent.soft}` },
      Select: {
        optionSelectedColor: accent.text,
        optionSelectedBg: accent.soft,
        optionSelectedFontWeight: 600,
      },
      Segmented: {
        trackBg: neutrals.bgSubtle,
        itemSelectedBg: neutrals.bgSurface,
        itemSelectedColor: neutrals.textPrimary,
        itemColor: neutrals.textMuted,
        borderRadius: 11,
        borderRadiusSM: 8,
      },
      Card: { colorBgContainer: neutrals.bgSurface },
      Drawer: { colorBgElevated: neutrals.bgSurfaceElevated, paddingLG: 20 },
      Tooltip: { borderRadius: 10 },
    },
  });
}
