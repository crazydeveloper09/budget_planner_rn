import { useHeaderHeight } from "@react-navigation/elements";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import Constants from "expo-constants";
import { useRef, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, HelperText, Text, TextInput } from "react-native-paper";
import { api, apiErrorMessage } from "../../api/client";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import type { AppColors } from "../../helpers/colors";
import type { SettingsStackParams } from "../../navigators/Settings";
import { useTranslation } from "../../i18n/messages";

type Props = NativeStackScreenProps<SettingsStackParams, "Report Issue" | "Suggest Improvement">;

export default function FeedbackScreen({ route, navigation }: Props) {
  const kind = route.name === "Report Issue" ? "issue" : "suggestion";
  const version = Constants.expoConfig?.version ?? "1.0.0";
  const headerHeight = useHeaderHeight();
  const { bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);
  const descriptionHeight = expanded ? Math.max(230, Math.min(420, height * 0.48)) : 156;
  const styles = useThemeStyles(createStyles);
  const { accent, accentFill, surfaces } = useAccent();
  const t = useTranslation();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const pending = useRef(false);
  const contact = email.trim();
  const emailInvalid = Boolean(contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact));
  const canSend = Boolean(title.trim() && description.trim() && !emailInvalid);

  async function send() {
    if (!canSend || pending.current) return;
    pending.current = true;
    setSending(true);
    setError("");
    try {
      const platform = ["ios", "android", "web"].includes(Platform.OS) ? Platform.OS : "other";
      await api.post("/feedback", { kind, title: title.trim(), description: description.trim(), email: contact, version, platform },
        { headers: { Authorization: null } });
      if (navigation.isFocused()) {
        navigation.goBack();
        Alert.alert(t("Zgłoszenie wysłane"));
      }
    } catch (failure) {
      setError(apiErrorMessage(failure, t("Nie udało się wysłać zgłoszenia. Spróbuj ponownie."), t));
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}
    keyboardVerticalOffset={headerHeight}>
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: 92 + bottom }]}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      <TextInput mode="outlined" style={styles.input} label={t("Tytuł zgłoszenia")} value={title}
        onChangeText={setTitle} maxLength={120} editable={!sending} />
      <View style={styles.description}>
        <TextInput mode="outlined" style={[styles.input, { height: descriptionHeight }]} contentStyle={styles.textarea}
          label={t(kind === "issue" ? "Co nie działa?" : "Co można ulepszyć?")} value={description}
          onChangeText={setDescription} maxLength={3000} multiline editable={!sending} />
        <Button compact textColor={accent} style={styles.resize} icon={expanded ? "arrow-collapse" : "arrow-expand"}
          accessibilityState={{ expanded }} onPress={() => setExpanded(value => !value)}>
          {t(expanded ? "Zmniejsz pole opisu" : "Powiększ pole opisu")}
        </Button>
      </View>
      <TextInput mode="outlined" style={styles.input} label={t("E-mail kontaktowy (opcjonalnie)")} value={email}
        onChangeText={setEmail} maxLength={254} autoCapitalize="none" keyboardType="email-address" editable={!sending} error={emailInvalid} />
      {emailInvalid && <HelperText type="error" padding="none">{t("Podaj poprawny adres e-mail.")}</HelperText>}
      <Text variant="bodySmall" style={styles.note}>{t("Zgłoszenie, opcjonalny e-mail, wersja aplikacji i typ systemu trafią do ClickUp.")}</Text>
      {!!error && <HelperText type="error" padding="none" accessibilityRole="alert">{error}</HelperText>}
      <View style={[styles.actions, { borderTopColor: surfaces.border }]}>
        <Button mode="outlined" style={styles.button} textColor={accent} disabled={sending} onPress={() => navigation.goBack()}>{t("Anuluj")}</Button>
        <Button mode="contained" style={styles.button} buttonColor={accentFill} textColor="#fff"
          loading={sending} disabled={!canSend || sending} onPress={() => void send()}>{t("Wyślij zgłoszenie")}</Button>
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  content: { padding: 18, gap: 12, width: "100%", maxWidth: 620, alignSelf: "center" },
  description: { gap: 4 },
  textarea: { textAlignVertical: "top", paddingTop: 16 },
  resize: { alignSelf: "flex-end", borderRadius: 13 },
  input: { backgroundColor: colors.input },
  note: { color: colors.muted },
  actions: { paddingTop: 14, gap: 10, flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth },
  button: { flex: 1, borderRadius: 13 },
});
