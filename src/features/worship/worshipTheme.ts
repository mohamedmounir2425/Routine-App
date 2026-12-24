import { type ThemeConfig } from 'antd';
import { createApplicationTheme } from '../../shared/theme/applicationTheme';
import { resolveThemeTokens, type ThemePresetId } from '../../shared/theme/themeTokens';

export type WorshipPalette = 'olive' | 'teal';

/**
 * Delegates to the unified application theme factory with Worship Space accent
 * and lightweight component overrides — zero conflicting hardcoded hexes.
 */
export function createWorshipTheme(
  light: boolean,
  _palette: WorshipPalette,
  preset: ThemePresetId = 'default'
): ThemeConfig {
  const mode = light ? 'light' : 'dark';
  const { neutrals, accent } = resolveThemeTokens(mode, 'worship', preset);

  return createApplicationTheme(mode, 'worship', {
    preset,
    components: {
      Button: {
        primaryColor: accent.primaryFg,
        fontWeight: 700,
        primaryShadow: 'none',
      },
      Slider: {
        trackBg: accent.primary,
        trackHoverBg: accent.primaryHover,
        handleColor: accent.primary,
        handleActiveColor: accent.primaryHover,
        dotActiveBorderColor: accent.primary,
        railBg: neutrals.bgSubtle,
        railSize: 6,
        handleSize: 18,
        handleSizeHover: 20,
      },
      Segmented: {
        trackBg: neutrals.bgSubtle,
        itemSelectedBg: neutrals.bgSurface,
        itemSelectedColor: accent.primary,
        itemColor: neutrals.textMuted,
        borderRadius: 12,
      },
      Select: {
        optionSelectedBg: accent.soft,
        optionSelectedColor: accent.text,
        optionSelectedFontWeight: 700,
      },
    },
  });
}
