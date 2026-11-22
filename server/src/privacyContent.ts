import { readFileSync } from "node:fs";

interface PrivacyTranslation {
  name: string;
  locale: string;
  title: string;
  updatedLabel: string;
  contentsLabel: string;
  languageLabel: string;
  contactLabel: string;
  credit: string;
  intro: string;
  sections: { title: string; paragraphs: string[] }[];
}

export const privacyPolicy = JSON.parse(
  readFileSync(new URL("../privacy-policy.json", import.meta.url), "utf8"),
) as {
  updatedOn: string;
  email: string;
  translations: Record<string, PrivacyTranslation>;
};
