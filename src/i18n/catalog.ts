import type { Language } from "./language";

// Catalog rows list Polish followed by English, German, French, Italian, Spanish and Albanian.
export function defineTranslations(rows: string): Record<Language, ReadonlyMap<string, string>> {
  const translations = {
    pl: new Map<string, string>(),
    en: new Map<string, string>(),
    de: new Map<string, string>(),
    fr: new Map<string, string>(),
    it: new Map<string, string>(),
    es: new Map<string, string>(),
    sq: new Map<string, string>(),
  } satisfies Record<Language, Map<string, string>>;

  for (const row of rows.trim().split("\n")) {
    const [pl, en, de, fr, it, es, sq] = row.split("|");
    translations.pl.set(pl, pl);
    translations.en.set(pl, en);
    translations.de.set(pl, de);
    translations.fr.set(pl, fr);
    translations.it.set(pl, it);
    translations.es.set(pl, es);
    translations.sq.set(pl, sq);
  }

  return translations;
}
