import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet } from "react-native";

export default function HeaderAction({ icon, label, disabled, onPress }: {
  icon: ComponentProps<typeof MaterialCommunityIcons>["name"];
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
    hitSlop={6} onPress={onPress} style={({ pressed }) => [styles.action, (pressed || disabled) && styles.dimmed]}>
    <MaterialCommunityIcons name={icon} size={24} color="white" />
  </Pressable>;
}

const styles = StyleSheet.create({
  action: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  dimmed: { opacity: 0.6 },
});
