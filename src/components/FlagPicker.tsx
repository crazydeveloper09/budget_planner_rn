import type { AppColors } from "../helpers/colors";
import React, { useState } from "react";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccent, useThemeStyles } from "../contexts/ThemeContext";
import { useTranslation } from "../i18n/messages";

type Option<Value extends string> = {
  value: Value;
  label: string;
  flag: string;
  detail?: string;
};

type Props<Value extends string> = {
  title: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  value: string;
  options: readonly Option<Value>[];
  onChange: (value: Value) => void;
  disabled?: boolean;
};

export default function FlagPicker<Value extends string>({
  title, icon, value, options, onChange, disabled,
}: Props<Value>) {
  const styles = useThemeStyles(createStyles);
  const [open, setOpen] = useState(false);
  const { accent, surfaces, colors } = useAccent();
  const insets = useSafeAreaInsets();
  const t = useTranslation();
  const selected = options.find(option => option.value === value);
  const close = () => setOpen(false);

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${selected?.label ?? value}`}
        accessibilityState={{ expanded: open, disabled }}
        disabled={disabled}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
        style={({ pressed }) => [
          styles.field, disabled && styles.disabled,
          { borderColor: surfaces.border, backgroundColor: pressed ? surfaces.surface : colors.background },
        ]}
      >
        <View style={[styles.flagTile, { backgroundColor: surfaces.surface }]}>
          <Text style={styles.flag}>{selected?.flag ?? "💱"}</Text>
        </View>
        <View style={styles.fieldCopy}>
          <Text style={styles.label}>{title}</Text>
          <Text style={styles.selected}>{selected?.label ?? value}</Text>
          {selected?.detail ? <Text style={styles.detail}>{selected.detail}</Text> : null}
        </View>
        <MaterialCommunityIcons name="chevron-down" size={23} color={accent} />
      </Pressable>

      <Modal visible={open && !disabled} transparent animationType="fade" onRequestClose={close}>
        <View style={[
          styles.overlay,
          { paddingTop: Math.max(16, insets.top), paddingBottom: Math.max(12, insets.bottom) },
        ]}>
          <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={close} />
          <View style={styles.sheet} accessibilityViewIsModal>
            <View style={[styles.header, { backgroundColor: surfaces.surface }]}>
              <MaterialCommunityIcons name={icon} color={accent} size={24} />
              <Text accessibilityRole="header" style={styles.title}>{title}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("Zamknij")}
                onPress={close}
                style={({ pressed }) => [styles.close, pressed && { backgroundColor: surfaces.surfaceStrong }]}
              >
                <MaterialCommunityIcons name="close" size={22} color={colors.secondary} />
              </Pressable>
            </View>
            <ScrollView bounces={false} style={styles.list} contentContainerStyle={styles.options}>
              {options.map(option => {
                const checked = option.value === value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityLabel={option.detail ? `${option.label}, ${option.detail}` : option.label}
                    accessibilityState={{ checked }}
                    onPress={() => {
                      onChange(option.value);
                      close();
                    }}
                    style={({ pressed }) => [
                      styles.option,
                      {
                        borderColor: checked ? surfaces.border : "transparent",
                        backgroundColor: checked ? surfaces.surfaceStrong : pressed ? surfaces.surface : colors.background,
                      },
                    ]}
                  >
                    <View style={[styles.flagTile, { backgroundColor: checked ? colors.background : surfaces.surface }]}>
                      <Text style={styles.flag}>{option.flag}</Text>
                    </View>
                    <View style={styles.fieldCopy}>
                      <Text style={[styles.optionLabel, checked && styles.optionSelected]}>{option.label}</Text>
                      {option.detail ? <Text style={styles.detail}>{option.detail}</Text> : null}
                    </View>
                    <MaterialCommunityIcons
                      name={checked ? "check-circle" : "radiobox-blank"}
                      size={21}
                      color={checked ? accent : colors.iconMuted}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  disabled: { opacity: 0.6 },
  field: {
    minHeight: 68, flexDirection: "row", alignItems: "center", gap: 12,
    paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderRadius: 18,
  },
  flagTile: {
    width: 44, minHeight: 38, borderRadius: 12,
    alignItems: "center", justifyContent: "center",
  },
  flag: { fontSize: 22, textAlign: "center" },
  fieldCopy: { flex: 1, gap: 2 },
  detail: { fontFamily: "PoppinsRegular", fontSize: 12, color: colors.muted },
  label: { fontFamily: "PoppinsRegular", fontSize: 12, color: colors.muted },
  selected: { fontFamily: "MontserratSemiBold", fontSize: 16, color: colors.text },
  overlay: {
    flex: 1, justifyContent: "flex-end", alignItems: "center",
    paddingHorizontal: 12, backgroundColor: colors.overlay,
  },
  sheet: {
    width: "100%", maxWidth: 420, maxHeight: "85%", flexShrink: 1,
    overflow: "hidden", borderRadius: 26, backgroundColor: colors.background,
  },
  header: {
    flexDirection: "row", alignItems: "center", gap: 11,
    paddingVertical: 8, paddingLeft: 17, paddingRight: 10,
  },
  title: { flex: 1, fontFamily: "MontserratSemiBold", fontSize: 17, color: colors.text },
  close: {
    width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center",
  },
  list: { flexShrink: 1 },
  options: { padding: 9, gap: 3 },
  option: {
    flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 15, borderWidth: 1,
  },
  optionLabel: { fontFamily: "PoppinsRegular", fontSize: 14, color: colors.text },
  optionSelected: { fontFamily: "PoppinsSemiBold" },
});
