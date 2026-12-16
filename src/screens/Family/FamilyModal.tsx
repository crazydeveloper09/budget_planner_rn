import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { IconButton, Text } from "react-native-paper";
import { useAccent } from "../../contexts/ThemeContext";
import { useTranslation } from "../../i18n/messages";

export default function FamilyModal({ title, subtitle, icon, busy, onClose, children, actions }: {
  title: string;
  subtitle?: string;
  icon: ComponentProps<typeof MaterialCommunityIcons>["name"];
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
  actions: ReactNode;
}) {
  const { accent, colors, surfaces } = useAccent();
  const t = useTranslation();
  return <Modal transparent animationType="slide" onRequestClose={() => { if (!busy) onClose(); }}>
    <SafeAreaView style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: colors.panel }]}>
          <View style={[styles.header, { backgroundColor: colors.panel, borderBottomColor: surfaces.border }]}>
            <View style={[styles.icon, { backgroundColor: surfaces.surfaceStrong }]}>
              <MaterialCommunityIcons name={icon} size={24} color={accent} />
            </View>
            <View style={styles.heading}>
              <Text accessibilityRole="header" variant="titleLarge" style={[styles.title, { color: colors.text }]}>{title}</Text>
              {subtitle ? <Text variant="bodyMedium" style={{ color: colors.muted }}>{subtitle}</Text> : null}
            </View>
            <IconButton style={styles.close} icon="close" iconColor={accent} accessibilityLabel={t("Zamknij")} disabled={busy} onPress={onClose} />
          </View>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.fields} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          <View style={[styles.actions, { borderTopColor: surfaces.border, backgroundColor: colors.panel }]}>{actions}</View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  overlay: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, paddingVertical: 12 },
  sheet: { width: "100%", maxWidth: 500, maxHeight: "90%", borderRadius: 26, elevation: 16 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  heading: { flex: 1, gap: 2 },
  title: { fontFamily: "MontserratSemiBold" },
  icon: { width: 44, height: 44, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  close: { margin: 0 },

  scroll: { flexGrow: 0, flexShrink: 1 },
  fields: { padding: 18, gap: 14 },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 10, borderTopWidth: StyleSheet.hairlineWidth, padding: 14, borderBottomLeftRadius: 26, borderBottomRightRadius: 26 },
});
