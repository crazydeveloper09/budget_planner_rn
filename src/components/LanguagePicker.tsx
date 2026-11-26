import React from "react";
import { View } from "react-native";
import { Language, languages, useLanguage } from "../i18n/language";
import { useTranslation } from "../i18n/messages";
import FlagPicker from "./FlagPicker";

const flags: Record<Language, string> = {
  pl: "🇵🇱",
  en: "🇬🇧",
  de: "🇩🇪",
  fr: "🇫🇷",
  it: "🇮🇹",
  es: "🇪🇸",
  sq: "🇦🇱",
};

const languageOptions = languages.map(([value, label]) => ({ value, label, flag: flags[value] }));

export default function LanguagePicker() {
  const { language, languagePreference, setLanguage } = useLanguage();
  const t = useTranslation();
  const detectedLabel = languagePreference === "system"
    ? languageOptions.find(option => option.value === language)?.label
    : undefined;

  return (
    <View style={{ marginVertical: 14 }}>
      <FlagPicker
        title={t("Język aplikacji")}
        icon="translate"
        value={languagePreference}
        options={[{ value: "system", label: t("Automatycznie"), flag: "🌐", detail: detectedLabel }, ...languageOptions]}
        onChange={setLanguage}
      />
    </View>
  );
}
