import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { useAccent } from "../contexts/ThemeContext";
import { useTranslation } from "../i18n/messages";

type Props<T extends string> = {
  value: T;
  onChange: (value: T) => void;
  options: readonly (readonly [T, ComponentProps<typeof MaterialCommunityIcons>["name"], string])[];
};

export default function ViewTabs<T extends string>({ value, onChange, options }: Props<T>) {
  const { accent, accentFill, surfaces } = useAccent();
  const t = useTranslation();
  return <View style={[styles.picker, { backgroundColor: surfaces.surface }]} accessibilityRole="tablist">
    {options.map(([option, icon, label]) => {
      const selected = value === option;
      const color = selected ? "#fff" : accent;
      return <Pressable key={option} accessibilityRole="tab" accessibilityState={{ selected }}
        onPress={() => onChange(option)} style={[styles.tab, selected && { backgroundColor: accentFill }]}>
        <MaterialCommunityIcons name={icon} size={20} color={color} />
        <Text style={[styles.label, { color }]}>{t(label)}</Text>
      </Pressable>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  picker: { flexDirection: "row", gap: 6, borderRadius: 14, padding: 4 },
  tab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 40, borderRadius: 10 },
  label: { fontFamily: "MontserratSemiBold", fontSize: 14 },
});
