import type { NameSet } from '../index';

/** Never load the all-locales entry. */
const languages = {
  'zh-TW': () => import('@faker-js/faker/locale/zh_TW'),
  en: () => import('@faker-js/faker/locale/en'),
  ja: () => import('@faker-js/faker/locale/ja'),
  ko: () => import('@faker-js/faker/locale/ko'),
  fr: () => import('@faker-js/faker/locale/fr'),
  de: () => import('@faker-js/faker/locale/de'),
  es: () => import('@faker-js/faker/locale/es'),
  it: () => import('@faker-js/faker/locale/it'),
};

export type NameLanguage = keyof typeof languages;

/** People's names, each in its language's own order, spacing and forms of address. */
export const LANGUAGE_NAME_SETS: readonly NameSet[] = Object.entries(languages).map(([id, load]) => ({
  id,
  roll: async (_locale, seed) => {
    const { faker } = await load();
    // No await between seed and draw: each call consumes its own deterministic sequence.
    faker.seed(seed);
    return faker.person.fullName();
  },
}));
