import { useCallback, useState } from "react";
import { Alert, AppState, Linking, Platform, ScrollView, StyleSheet, View } from "react-native";
import { Button, Checkbox, RadioButton, Text } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import Constants from "expo-constants";
import * as Clipboard from "expo-clipboard";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useProfile } from "../../contexts/ProfileContext";
import { useAccent } from "../../contexts/ThemeContext";
import { getAccountTypeConfig } from "../../helpers/accountTypes";
import { useLanguage } from "../../i18n/language";
import { useTranslation } from "../../i18n/messages";
import type { ExpensesStackParams } from "../../navigators/Expense";
import { paymentLabels, paymentRuleKey, type PaymentDraft } from "../../payments/draft";
import { androidPayments, dismissPayment, getPaymentRules, listPaymentDrafts, onPaymentInboxChange, setPaymentRule } from "../../payments/inbox";

export default function PaymentInbox({ navigation }: NativeStackScreenProps<ExpensesStackParams, "Payment Inbox">) {
  const t = useTranslation();
  const { locale } = useLanguage();
  const { bottom } = useSafeAreaInsets();
  const bottomClearance = Math.max(bottom, 8) + 88;
  const { accent, accentFill, colors, surfaces } = useAccent();
  const { profile, profiles, switchAccount } = useProfile();
  const [drafts, setDrafts] = useState<PaymentDraft[]>([]);
  const [rules, setRules] = useState<Record<string, number>>({});
  const [access, setAccess] = useState(false);
  const [selection, setSelection] = useState<{ draft: PaymentDraft; profileId?: number }>();
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [nextDrafts, nextRules, allowed] = await Promise.all([
        listPaymentDrafts(), getPaymentRules(), androidPayments?.hasAccess(),
      ]);
      setDrafts(nextDrafts);
      setRules(nextRules);
      setAccess(allowed === true);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void refresh();
    const unsubscribe = onPaymentInboxChange(() => void refresh());
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") void refresh();
    });
    const timer = androidPayments ? setInterval(() => {
      if (AppState.currentState === "active") void refresh();
    }, 4000) : undefined;
    return () => {
      unsubscribe();
      subscription.remove();
      clearInterval(timer);
    };
  }, [refresh]));

  const eligible = selection ? profiles.filter(item => item.currency === selection.draft.currency) : [];

  const review = async () => {
    const target = eligible.find(item => item.id === selection?.profileId);
    if (!target || !selection || busy) return;
    setBusy(true);
    try {
      if (target.id !== profile?.id) await switchAccount(target.id);
      if (remember) await setPaymentRule(paymentRuleKey(selection.draft), target.id);
      navigation.popTo("Expenses Index", { paymentDraft: selection.draft, paymentProfileId: target.id });
      setSelection(undefined);
    } catch {
      Alert.alert(t("Nie udało się"));
    } finally {
      setBusy(false);
    }
  };

  const discard = async (draft: PaymentDraft) => {
    try {
      await dismissPayment(draft);
      setSelection(current => current?.draft.id === draft.id ? undefined : current);
      await refresh();
    } catch {
      Alert.alert(t("Nie udało się"));
    }
  };

  const enablePaymentAlerts = async () => {
    try {
      const notifications = await import("expo-notifications");
      await notifications.setNotificationChannelAsync("recognized-payments", {
        name: t("Powiadomienia o rozpoznanych wydatkach"),
        importance: notifications.AndroidImportance.DEFAULT,
      });
      const permission = await notifications.getPermissionsAsync();
      if (permission.granted || !permission.canAskAgain) {
        await Linking.openSettings();
      } else {
        await notifications.requestPermissionsAsync();
      }
    } catch {
      Alert.alert(t("Nie udało się"));
    }
  };

  const scheme = Constants.expoConfig?.scheme ?? "budgetplanner";
  const appleTemplate = `${scheme}://payment?amount=12.34&currency=${profile?.currency ?? "PLN"}&card=karta1`;

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: bottomClearance }]}
      scrollIndicatorInsets={{ bottom: bottomClearance }}
    >
      {failed || drafts.length === 0 ? (
        <View style={[styles.empty, { backgroundColor: surfaces.surface, borderColor: surfaces.border }]}>
          <View style={[styles.iconTile, { backgroundColor: surfaces.surfaceStrong }]}>
            <MaterialCommunityIcons name="credit-card-check-outline" size={24} color={accent} />
          </View>
          <Text variant="titleMedium" style={[styles.emptyText, { color: colors.text }]}>
            {t(failed ? "Nie udało się" : "Brak płatności do sprawdzenia.")}
          </Text>
        </View>
      ) : null}
      {drafts.map(draft => {
        const selected = selection?.draft.id === draft.id;
        const amount = new Intl.NumberFormat(locale, { style: "currency", currency: draft.currency }).format(draft.amount);
        return (
          <View key={draft.id} style={[styles.card, { backgroundColor: surfaces.surface, borderColor: surfaces.border }]}>
            <View style={styles.paymentRow}>
              <View style={[styles.iconTile, { backgroundColor: surfaces.surfaceStrong }]}>
                <MaterialCommunityIcons name={draft.demo ? "bell-outline" : "credit-card-outline"} size={22} color={accent} />
              </View>
              <View style={styles.paymentDetails}>
                <Text variant="titleMedium" style={{ color: colors.text }}>{draft.merchant || paymentLabels[draft.source]}</Text>
                <Text variant="bodySmall" style={{ color: colors.muted }}>
                  {draft.demo ? t("Płatność testowa") : paymentLabels[draft.source]} · {new Date(draft.time).toLocaleDateString(locale)}{draft.card ? ` · ${draft.card}` : ""}
                </Text>
              </View>
              <Text variant="titleMedium" style={[styles.amount, { color: colors.text }]}>{amount}</Text>
            </View>
            {selected ? (
              <>
                <Text variant="titleSmall" style={{ color: colors.text }}>{t("Wybierz budżet")}</Text>
                {eligible.length === 0 ? <Text style={{ color: colors.text }}>{t("Brak budżetu w walucie tej płatności.")}</Text> : null}
                <RadioButton.Group value={String(selection.profileId ?? "")} onValueChange={id => setSelection({ draft, profileId: Number(id) })}>
                  {eligible.map(item => (
                    <RadioButton.Item key={item.id} value={String(item.id)}
                      label={`${item.name} · ${t(getAccountTypeConfig(item.accountType).title)}`} />
                  ))}
                </RadioButton.Group>
                {eligible.length > 0 && !draft.demo ? <Checkbox.Item label={t(draft.card ? "Zapamiętaj budżet dla tej karty" : "Ustaw domyślny budżet dla tego źródła i waluty")}
                  status={remember ? "checked" : "unchecked"} onPress={() => setRemember(value => !value)} /> : null}
              </>
            ) : null}
            <View style={[styles.actions, { borderTopColor: surfaces.border }]}>
              <Button style={styles.button} textColor={accent} disabled={busy} onPress={() => Alert.alert(t("Odrzuć płatność"), amount, [
                { text: t("Anuluj"), style: "cancel" },
                { text: t("Odrzuć"), style: "destructive", onPress: () => void discard(draft) },
              ])}>{t("Odrzuć")}</Button>
              <Button style={styles.button} mode="contained" buttonColor={accentFill} textColor="#fff" disabled={busy || (selected && !eligible.some(item => item.id === selection.profileId))}
                onPress={() => {
                  if (selected) {
                    void review();
                    return;
                  }
                  setRemember(false);
                  setSelection({ draft, profileId: rules[paymentRuleKey(draft)] });
                }}>{t(selected ? "Otwórz formularz wydatku" : "Sprawdź płatność")}</Button>
            </View>
          </View>
        );
      })}
      {Platform.OS !== "web" ? (
        <View style={[styles.card, { backgroundColor: surfaces.surface, borderColor: surfaces.border }]}>
          <View style={styles.setupHeading}>
            <MaterialCommunityIcons name="cog-outline" size={20} color={accent} />
            <Text variant="titleMedium" style={{ color: colors.text }}>{t("Konfiguracja importu")}</Text>
          </View>
          {Platform.OS === "android" ? (
            <View style={styles.section}>
              <Text variant="bodyMedium" style={{ color: colors.muted }}>{t("Płatności z Google Wallet i Curve Pay mogą pojawić się tutaj po włączeniu dostępu do powiadomień.")}</Text>
              {androidPayments ? (
                <Button style={[styles.button, { borderColor: surfaces.border }]} textColor={accent} mode="outlined" onPress={() => void androidPayments?.openSettings().catch(() => Alert.alert(t("Nie udało się")))}>
                  {t(access ? "Zarządzaj dostępem do powiadomień" : "Włącz dostęp do powiadomień")}
                </Button>
              ) : <Text variant="bodyMedium" style={{ color: colors.muted }}>{t("Import wymaga nowej wersji aplikacji na Androida.")}</Text>}
              {androidPayments && access ? (
                <Button style={[styles.button, { borderColor: surfaces.border }]} textColor={accent} mode="outlined"
                  onPress={() => void enablePaymentAlerts()}>{t("Powiadomienia o rozpoznanych wydatkach")}</Button>
              ) : null}
            </View>
          ) : Platform.OS === "ios" ? (
            <View style={styles.section}>
              {[
                ["Utwórz automatyzację", "Otwórz Skróty → Automatyzacja → + → Transakcja. Wybierz kartę z Portfela. Jeśli widzisz opcję Uruchom natychmiast, zaznacz ją."],
                ["Dodaj akcję Otwórz adresy URL", "Skopiuj link poniżej i wklej go w polu adresu URL akcji."],
                ["Podstaw kwotę transakcji", "Zaznacz 12.34 po amount= i wstaw pole Kwota z danych wejściowych automatyzacji. Po currency= wpisz trzyliterowy kod waluty, np. PLN. Po card= wpisz własny pseudonim karty, np. karta1."],
                ["Zapisz i sprawdź po płatności", "Stuknij Gotowe. Po płatności sprawdź szkic w Imporcie płatności. Jeśli używasz kilku kart, ustaw osobną automatyzację i inny pseudonim dla każdej z nich."],
              ].map(([title, description], index) => (
                <View key={title} style={styles.instruction}>
                  <Text style={[styles.stepNumber, { color: accent, backgroundColor: surfaces.surfaceStrong }]}>{index + 1}</Text>
                  <View style={styles.instructionCopy}>
                    <Text variant="titleSmall" style={{ color: colors.text }}>{t(title)}</Text>
                    <Text variant="bodyMedium" style={{ color: colors.muted }}>{t(description)}</Text>
                  </View>
                </View>
              ))}
              <Button style={[styles.button, { borderColor: surfaces.border }]} textColor={accent} mode="outlined" onPress={() => void Clipboard.setStringAsync(appleTemplate).catch(() => Alert.alert(t("Nie udało się")))}>
                {t("Kopiuj link")}
              </Button>
            </View>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 16, gap: 14 },
  section: { gap: 10 },
  card: { padding: 14, gap: 12, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  empty: { alignItems: "center", gap: 12, padding: 24, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  emptyText: { textAlign: "center" },
  iconTile: { width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  paymentRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  paymentDetails: { flex: 1, gap: 3 },
  amount: { fontWeight: "700" },
  setupHeading: { flexDirection: "row", alignItems: "center", gap: 8 },
  instruction: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  instructionCopy: { flex: 1, gap: 3 },
  stepNumber: { minWidth: 26, paddingVertical: 3, paddingHorizontal: 5, borderRadius: 7, textAlign: "center", fontWeight: "700" },
  button: { borderRadius: 13 },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 6, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
});
