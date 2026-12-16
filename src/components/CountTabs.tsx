import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { useAccent } from "../contexts/ThemeContext";
import { useTranslation } from "../i18n/messages";

export default function CountTabs<T extends string>({ value, onChange, options }: {
  value: T;
  onChange: (value: T) => void;
  options: readonly (readonly [T, string, number])[];
}) {
  const { accentFill, surfaces } = useAccent();
  const t = useTranslation();
  return <View style={[styles.filters, { backgroundColor: surfaces.surface }]} accessibilityRole="tablist">
    {options.map(([id, label, count]) => {
      const selected = id === value;
      return <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected }}
        onPress={() => onChange(id)} style={[styles.filter, selected && { backgroundColor: accentFill }]}>
        <Text variant="labelMedium" style={[styles.label, selected && { color: "#fff" }]}>{t(label)} ({count})</Text>
      </Pressable>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  filters: { flexDirection: "row", gap: 6, padding: 4, borderRadius: 14 },
  filter: { flex: 1, minHeight: 40, justifyContent: "center", alignItems: "center", borderRadius: 10, paddingHorizontal: 3 },
  label: { textAlign: "center" },
});
