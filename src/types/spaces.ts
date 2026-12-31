import type { TranslationDictionary } from '../i18n/types';

export type LifeSpaceId = 'worship' | 'health' | 'work' | 'home' | 'plans' | 'finance' | 'marsa';

export interface SpaceNavigationItem {
  id: string;
  path: string;
  labelKey: keyof TranslationDictionary;
  iconName: string;
}

export interface LifeSpaceConfig {
  id: LifeSpaceId;
  titleKey: keyof TranslationDictionary;
  descriptionKey: keyof TranslationDictionary;
  icon: string;
  accentColor: string; // Tailwind color token or hex
  route: string;
  defaultEnabled: boolean;
  navigation: SpaceNavigationItem[];
}
