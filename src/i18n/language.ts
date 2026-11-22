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
  setLanguage: (language: Language) => void;
}>({ language: "pl", locale: "pl-PL", setLanguage: () => {} });

export function useLanguage() {
  return useContext(LanguageContext);
}
