// tr('Texte français') → the English version when the app is in English.
// The French text is the key (no key naming); translations live in
// locales/en.strings.ts. Missing entries fall back to French.
// Placeholders: tr('Solde : {0}', { 0: amount }).
import i18n from './index';
import EN from './locales/en.strings';

export function tr(fr: string, vars?: Record<string | number, unknown>): string {
  let out = fr;
  if (i18n.language === 'en') {
    const core = fr.trim();
    const hit = EN[core];
    if (hit !== undefined) {
      const lead = fr.slice(0, fr.length - fr.trimStart().length);
      const trail = fr.slice(fr.trimEnd().length);
      out = lead + hit + trail;
    }
  }
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k] ?? '') : m));
  return out;
}

export const currentLanguage = () => (i18n.language === 'en' ? 'en' : 'fr');
/** Locale for dates and numbers */
export const locale = () => (currentLanguage() === 'en' ? 'en-GB' : 'fr-FR');
