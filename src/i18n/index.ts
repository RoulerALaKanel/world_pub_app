// i18n: French (source language) and English.
// Two mechanisms coexist:
//   - t('key')  (react-i18next) for the few keyed strings in locales/{fr,en}.ts
//   - tr('Texte français') (src/i18n/tr.ts) everywhere else: the French text is
//     the key, English comes from locales/en.strings.ts.
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import fr from './locales/fr';
import en from './locales/en';

export const SUPPORTED_LANGUAGES = ['fr', 'en'] as const;
export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];
const STORAGE_KEY = 'app_language';

const isSupported = (l: unknown): l is AppLanguage => SUPPORTED_LANGUAGES.includes(l as AppLanguage);

/**
 * The language must be known synchronously: some translated labels are built
 * when a module loads. Web reads localStorage (AsyncStorage's web backend);
 * native starts from the device language, then applies the stored choice.
 */
function initialLanguage(): AppLanguage {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (isSupported(stored)) return stored;
    } catch { /* storage unavailable */ }
  }
  const device = Localization.getLocales()[0]?.languageCode;
  return isSupported(device) ? device : 'fr';
}

i18n.use(initReactI18next).init({
  resources: { fr: { translation: fr }, en: { translation: en } },
  lng: initialLanguage(),
  fallbackLng: 'fr',
  interpolation: { escapeValue: false },
});

if (Platform.OS !== 'web') {
  AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
    if (isSupported(stored) && stored !== i18n.language) i18n.changeLanguage(stored);
  });
}

export default i18n;

export const changeLanguage = async (lng: string): Promise<void> => {
  if (!isSupported(lng)) return;
  await AsyncStorage.setItem(STORAGE_KEY, lng);
  await i18n.changeLanguage(lng);
  // Reload so labels computed at module load are rebuilt in the new language
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.reload();
};
