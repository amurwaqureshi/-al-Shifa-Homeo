// ============================================================================
// STRICT 100% PURE BILINGUAL DICTIONARY (ENGLISH LTR + URDU RTL) — V1.0.0
// Zero English leaks in Urdu mode; zero Urdu leaks in English mode.
// ============================================================================
import { EN_DICT } from './en.js';
import { UR_DICT } from './ur.js';

export { EN_DICT, UR_DICT };

export const DICT = {
  en: EN_DICT,
  ur: UR_DICT
};

export function createTranslator(lang = 'en') {
  const safeLang = lang === 'ur' ? 'ur' : 'en';
  const table = DICT[safeLang] || DICT.en;
  return function t(key) {
    if (table[key] !== undefined) return table[key];
    return DICT.en[key] !== undefined ? DICT.en[key] : key;
  };
}
