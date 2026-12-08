import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

export default function HeaderAction({ icon, label, disabled, onPress, count }: {
  icon: ComponentProps<typeof MaterialCommunityIcons>["name"];
  label: string;
  disabled?: boolean;
  count?: number;
  onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityValue={count ? { text: String(count) } : undefined} disabled={disabled}
    hitSlop={6} onPress={onPress} style={({ pressed }) => [styles.action, (pressed || disabled) && styles.dimmed]}>
    <MaterialCommunityIcons name={icon} size={24} color="white" />
    {count && count > 0 ? (
      <View pointerEvents="none" style={styles.badge}>
        <Text style={styles.badgeText}>{count > 99 ? "99+" : count}</Text>
      </View>
    ) : null}
  </Pressable>;
}

const styles = StyleSheet.create({
  action: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute", top: 0, right: 0, minWidth: 18, minHeight: 18, borderRadius: 10,
    paddingHorizontal: 4, paddingVertical: 2, backgroundColor: "#fff", alignItems: "center", justifyContent: "center",
  },
  badgeText: { color: "#702963", fontSize: 11, fontWeight: "700", includeFontPadding: false, textAlign: "center" },
  dimmed: { opacity: 0.6 },
});
