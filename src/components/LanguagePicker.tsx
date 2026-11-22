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

const options = languages.map(([value, label]) => ({ value, label, flag: flags[value] }));

export default function LanguagePicker() {
  const { language, setLanguage } = useLanguage();
  const t = useTranslation();

  return (
    <View style={{ marginVertical: 14 }}>
      <FlagPicker
        title={t("Język aplikacji")}
        icon="translate"
        value={language}
        options={options}
        onChange={setLanguage}
      />
    </View>
  );
}
