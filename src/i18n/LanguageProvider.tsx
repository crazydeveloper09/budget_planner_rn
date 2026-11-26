import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useRef, useState } from "react";
import { requireOptionalNativeModule } from "expo";
import { AppState, I18nManager, Platform, Settings } from "react-native";
import { LanguageContext, LanguagePreference, languages, matchPreferredLanguage } from "./language";

const storageKey = "uiLanguage";

function detectLanguage() {
  if (Platform.OS === "web" || requireOptionalNativeModule("ExpoLocalization")) {
    const { getLocales }: typeof import("expo-localization") = require("expo-localization");
    return matchPreferredLanguage(getLocales().map(locale => locale.languageTag));
  }

  // Older native builds can still load JS updates without Expo Localization.
  const appleLanguages: unknown = Platform.OS === "ios" ? Settings.get("AppleLanguages") : null;
  const primary = I18nManager.getConstants().localeIdentifier ?? Intl.DateTimeFormat().resolvedOptions().locale;
  return matchPreferredLanguage([
    ...(Array.isArray(appleLanguages) ? appleLanguages.filter(value => typeof value === "string") : []),
    primary,
  ]);
}

export default function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [detected, setDetected] = useState(detectLanguage);
  const [languagePreference, setPreference] = useState<LanguagePreference>("system");
  const language = languagePreference === "system" ? detected : languagePreference;
  const changed = useRef(false);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(storageKey).then(saved => {
      const match = languages.find(([code]) => code === saved);
      if (active && !changed.current && match) setPreference(match[0]);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (languagePreference !== "system") return;
    const refresh = () => setDetected(detectLanguage());
    refresh();
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") refresh();
    });
    return () => subscription.remove();
  }, [languagePreference]);

  return (
    <LanguageContext.Provider value={{
      language,
      locale: languages.find(([code]) => code === language)?.[2] ?? "pl-PL",
      languagePreference,
      setLanguage: selected => {
        changed.current = true;
        if (selected === "system") setDetected(detectLanguage());
        setPreference(selected);
        const write = selected === "system"
          ? AsyncStorage.removeItem(storageKey)
          : AsyncStorage.setItem(storageKey, selected);
        void write.catch(() => {});
      },
    }}>
      {children}
    </LanguageContext.Provider>
  );
}
