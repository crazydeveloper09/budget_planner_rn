import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Appearance, Platform, useColorScheme } from "react-native";
import { PaperProvider } from "react-native-paper";
import { ACCENT_PALETTE, DEFAULT_ACCENT, buildTheme, createAppearance, type AppearancePreference, type AppColors } from "../helpers/colors";

const ACCENT_KEY = "accentColor";
const APPEARANCE_KEY = "appearancePreference";

type ThemeContextValue = ReturnType<typeof createAppearance> & {
  brand: string;
  isDark: boolean;
  appearancePreference: AppearancePreference;
  setAppearancePreference: (preference: AppearancePreference) => void;
  setAccent: (color: string) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useColorScheme();
  const [brand, setBrand] = useState(DEFAULT_ACCENT);
  const [appearancePreference, setPreference] = useState<AppearancePreference>("system");
  const accentChanged = useRef(false);
  const preferenceChanged = useRef(false);
  const isDark = appearancePreference === "system" ? systemScheme === "dark" : appearancePreference === "dark";

  useEffect(() => {
    let active = true;
    void Promise.all([AsyncStorage.getItem(ACCENT_KEY), AsyncStorage.getItem(APPEARANCE_KEY)]).then(([accent, preference]) => {
      if (!active) return;
      if (!accentChanged.current && accent && ACCENT_PALETTE.some(item => item.hex === accent)) setBrand(accent);
      if (!preferenceChanged.current && (preference === "dark" || preference === "light" || preference === "system")) {
        setPreference(preference);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (Platform.OS !== "web") {
      Appearance.setColorScheme(appearancePreference === "system" ? "auto" : appearancePreference);
    }
  }, [appearancePreference]);

  const setAccent = useCallback(async (color: string) => {
    accentChanged.current = true;
    setBrand(color);
    await AsyncStorage.setItem(ACCENT_KEY, color);
  }, []);

  const setAppearancePreference = useCallback((preference: AppearancePreference) => {
    preferenceChanged.current = true;
    setPreference(preference);
    void AsyncStorage.setItem(APPEARANCE_KEY, preference).catch(() => {});
  }, []);

  const appearance = useMemo(() => createAppearance(brand, isDark), [brand, isDark]);
  const theme = useMemo(() => buildTheme(isDark, appearance), [appearance, isDark]);
  const value = useMemo(() => ({
    ...appearance, brand, isDark, appearancePreference, setAppearancePreference, setAccent,
  }), [appearance, brand, isDark, appearancePreference, setAppearancePreference, setAccent]);

  return (
    <ThemeContext.Provider value={value}>
      <PaperProvider theme={theme}>{children}</PaperProvider>
    </ThemeContext.Provider>
  );
};

export function useAccent() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useAccent must be used within ThemeProvider");
  return context;
}

export function useThemeStyles<T>(createStyles: (colors: AppColors) => T): T {
  const { colors } = useAccent();
  return useMemo(() => createStyles(colors), [colors, createStyles]);
}
