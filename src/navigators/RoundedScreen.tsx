import { SCREEN_TOP_RADIUS } from "../helpers/colors";
import { useAccent } from "../contexts/ThemeContext";
import React from "react";
import { StyleSheet, View } from "react-native";

export function roundedScreenLayout({ children }: { children: React.ReactNode }) {
  return <RoundedScreen>{children}</RoundedScreen>;
}

function RoundedScreen({ children }: { children: React.ReactNode }) {
  const { colors } = useAccent();
  return <View style={[styles.surface, { backgroundColor: colors.background }]}>{children}</View>;
}

const styles = StyleSheet.create({
  surface: {
    flex: 1,
    borderTopLeftRadius: SCREEN_TOP_RADIUS,
    borderTopRightRadius: SCREEN_TOP_RADIUS,
    overflow: "hidden",
  },
});
