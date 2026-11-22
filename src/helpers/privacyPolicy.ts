import privacy from "../../server/privacy-policy.json";
import type { Language } from "../i18n/language";

export function getPrivacyPolicy(language: Language) {
  const document = privacy.translations[language];
  const updatedAt = new Intl.DateTimeFormat(document.locale, {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(privacy.updatedOn));
  return { ...document, updatedAt };
}
