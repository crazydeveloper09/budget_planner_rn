import { useCallback } from "react";
import { Language, useLanguage } from "./language";
import { componentTranslations } from "../components/translations";
import { commonTranslations } from "./translations";
import { mainTranslations } from "../navigators/translations";
import { notificationTranslations } from "../notifications/translations";
import { authTranslations } from "../screens/Auth/translations";
import { chatTranslations } from "../screens/Chat/translations";
import { familyPlanTranslations } from "../screens/Family/translations";
import { expensesTranslations } from "../screens/Expenses/translations";
import { loansTranslations } from "../screens/Loans/translations";
import { onboardingTranslations } from "../screens/Onboarding/translations";
import { receiptsTranslations } from "../screens/Receipts/translations";
import { settingsTranslations } from "../screens/Settings/translations";
import { shoppingTranslations } from "../screens/Shopping/translations";
import { userTranslations } from "../screens/User/translations";

const catalogs = [
  componentTranslations,
  commonTranslations,
  mainTranslations,
  notificationTranslations,
  authTranslations,
  chatTranslations,
  expensesTranslations,
  familyPlanTranslations,
  loansTranslations,
  onboardingTranslations,
  receiptsTranslations,
  settingsTranslations,
  shoppingTranslations,
  userTranslations,
];

type MessageValues = Record<string, string | number>;
export type Translator = (source: string, values?: MessageValues) => string;

export function hasTranslation(source: string): boolean {
  return catalogs.some(catalog => catalog.pl.has(source));
}

export function translate(language: Language, source: string, values?: MessageValues): string {
  const message = catalogs.find(catalog => catalog[language].has(source))?.[language].get(source) ?? source;
  return values
    ? message.replace(/\{(\w+)\}/g, (placeholder, key: string) => String(values[key] ?? placeholder))
    : message;
}

export function useTranslation(): Translator {
  const { language } = useLanguage();
  return useCallback((source, values) => translate(language, source, values), [language]);
}
