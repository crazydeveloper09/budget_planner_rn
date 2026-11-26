import { createContext, useContext } from "react";

export const languages = [
  ["pl", "Polski", "pl-PL"],
  ["en", "English", "en-GB"],
  ["de", "Deutsch", "de-DE"],
  ["fr", "Français", "fr-FR"],
  ["it", "Italiano", "it-IT"],
  ["es", "Español", "es-ES"],
  ["sq", "Shqip", "sq-AL"],
] as const;

export type Language = (typeof languages)[number][0];
export type LanguagePreference = Language | "system";

export function matchPreferredLanguage(languageTags: readonly string[]): Language {
  for (const tag of languageTags) {
    const base = tag.trim().toLowerCase().split(/[-_]/)[0];
    const match = languages.find(([code]) => code === base);
    if (match) return match[0];
  }
  return "pl";
}

export const defaultCurrencyByLanguage: Readonly<Record<Language, string>> = {
  pl: "PLN",
  en: "GBP",
  de: "EUR",
  fr: "EUR",
  it: "EUR",
  es: "EUR",
  sq: "ALL",
};

export const LanguageContext = createContext<{
  language: Language;
  locale: string;
  languagePreference: LanguagePreference;
  setLanguage: (preference: LanguagePreference) => void;
}>({ language: "pl", locale: "pl-PL", languagePreference: "system", setLanguage: () => {} });

export function useLanguage() {
  return useContext(LanguageContext);
}
