import type { AppColors } from "../helpers/colors";
import { useTranslation } from "../i18n/messages";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { useAccent, useThemeStyles } from "../contexts/ThemeContext";
import { goalPriority } from "../helpers/goalAllocation";

export default function GoalPriorityPicker({ value, onChange }: { value?: number; onChange: (value: number) => void }) {
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { accent, accentFill, colors, surfaces } = useAccent();
  const light = surfaces.surface;
  const border = surfaces.border;
  return <View style={styles.root}>
    <Text style={styles.title}>{t("Priorytet oszczędzania")}</Text>
    <View style={styles.options}>{[{ value: 3, label: t("Wysoki") }, { value: 2, label: t("Standardowy") }, { value: 1, label: t("Niski") }].map(item => <Pressable key={item.value} accessibilityRole="radio" accessibilityState={{ checked: goalPriority(value) === item.value }} onPress={() => onChange(item.value)} style={[styles.option, { backgroundColor: goalPriority(value) === item.value ? accentFill : light, borderColor: goalPriority(value) === item.value ? accent : border }]}><Text style={[styles.label, { color: goalPriority(value) === item.value ? "#fff" : colors.secondary }]}>{item.label}</Text></Pressable>)}</View>
    <View style={[styles.note, { backgroundColor: light }]}><Text style={styles.hint}>{t("Wyższy priorytet otrzymuje nadwyżki jako pierwszy. Przy remisie decyduje kolejność dodania. Zmiana przeliczy podział szacowanych oszczędności.")}</Text></View>
  </View>;
}
const createStyles = (colors: AppColors) => StyleSheet.create({ root: { gap: 10, paddingVertical: 8 }, title: { fontFamily: "MontserratSemiBold", fontSize: 13, color: colors.secondary }, options: { flexDirection: "row", gap: 7 }, option: { flex: 1, borderRadius: 12, borderWidth: 1, paddingHorizontal: 5, paddingVertical: 12, alignItems: "center" }, label: { fontFamily: "PoppinsRegular", fontSize: 11 }, note: { borderRadius: 12, padding: 12 }, hint: { fontFamily: "PoppinsRegular", fontSize: 11, lineHeight: 18, color: colors.muted } });
