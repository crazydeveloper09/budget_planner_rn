import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useRef, useState } from "react";
import { Language, LanguageContext, languages } from "./language";

const storageKey = "uiLanguage";

export default function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setSelected] = useState<Language>("pl");
  const changed = useRef(false);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(storageKey).then(saved => {
      const match = languages.find(([code]) => code === saved);
      if (active && !changed.current && match) setSelected(match[0]);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  return (
    <LanguageContext.Provider value={{
      language,
      locale: languages.find(([code]) => code === language)?.[2] ?? "pl-PL",
      setLanguage: selected => {
        changed.current = true;
        setSelected(selected);
        void AsyncStorage.setItem(storageKey, selected).catch(() => {});
      },
    }}>
      {children}
    </LanguageContext.Provider>
  );
}
