import type { AppColors } from "../helpers/colors";
import { useTranslation } from "../i18n/messages";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAccent, useThemeStyles } from "../contexts/ThemeContext";
import { Member } from "../db/interfaces";
import { SHARED_OWNER_ID } from "../helpers/owners";

type OwnerPickerProps = {
  members: Member[];
  value: number | null;
  onChange: (memberId: number | null) => void;
  purpose?: "owner" | "payer" | "income";
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function OwnerPicker({ members, value, onChange, purpose = "owner" }: OwnerPickerProps) {
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { accent, surfaces, accentFill } = useAccent();
  const selected = value ?? SHARED_OWNER_ID;
  const choosingPayer = purpose === "payer";
  const title = t(choosingPayer ? "Kto płacił?" : purpose === "income" ? "Do czyjego portfela?" : "Dla kogo");

  if (members.length === 0) {
    return purpose === "owner" ? null : (
      <View style={styles.wrap}>
        <Text style={styles.label}>{title}</Text>
        <Text style={styles.hint}>{t("Najpierw dodaj domownika w profilu.")}</Text>
      </View>
    );
  }

  const options = [
    ...(purpose === "owner" ? [
      { id: SHARED_OWNER_ID, label: t("Wspólny"), hint: t("Cała rodzina"), kind: "shared" as const },
    ] : []),
    ...members.map((member) => ({
      id: member.id,
      label: member.name,
      hint: t(purpose !== "owner"
        ? "Saldo osobiste"
        : member.role === "employee" ? "Pracownik" : "Członek rodziny"),
      kind: "person" as const,
    })),
  ];

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.list}>
        {options.map((option) => {
          const isSelected = option.id === selected;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: isSelected }}
              onPress={() => onChange(option.id === SHARED_OWNER_ID ? null : option.id)}
              style={[
                styles.card,
                { backgroundColor: surfaces.surface },
                isSelected && { borderColor: accent, backgroundColor: surfaces.surfaceStrong },
              ]}
            >
              {option.kind === "shared" ? (
                <View style={[styles.avatar, { backgroundColor: isSelected ? accentFill : surfaces.surfaceStrong }]}>
                  <MaterialCommunityIcons
                    name="home-heart"
                    size={22}
                    color={isSelected ? "#fff" : accent}
                  />
                </View>
              ) : (
                <View style={[styles.avatar, { backgroundColor: isSelected ? accentFill : surfaces.surfaceStrong }]}>
                  <Text style={[styles.initials, { color: isSelected ? "#fff" : accent }]}>
                    {initials(option.label)}
                  </Text>
                </View>
              )}
              <View style={styles.copy}>
                <Text numberOfLines={1} style={[styles.name, isSelected && { color: accent }]}>
                  {option.label}
                </Text>
                <Text numberOfLines={1} style={styles.hint}>
                  {option.hint}
                </Text>
              </View>
              {isSelected ? (
                <MaterialCommunityIcons name="check-circle" size={20} color={accent} />
              ) : (
                <View style={[styles.radio, { borderColor: surfaces.border }]} />
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  wrap: {
    marginBottom: 14,
  },
  label: {
    fontFamily: "MontserratSemiBold",
    fontSize: 13,
    color: colors.muted,
    marginBottom: 10,
  },
  list: {
    gap: 8,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: {
    fontFamily: "MontserratSemiBold",
    fontSize: 14,
  },
  copy: {
    flex: 1,
  },
  name: {
    fontFamily: "MontserratSemiBold",
    fontSize: 15,
    color: colors.text,
  },
  hint: {
    fontFamily: "PoppinsRegular",
    fontSize: 12,
    color: colors.muted,
    marginTop: 1,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
  },
});
