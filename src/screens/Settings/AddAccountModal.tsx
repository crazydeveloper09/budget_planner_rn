import { useTranslation } from "../../i18n/messages";
import { defaultCurrencyByLanguage, useLanguage } from "../../i18n/language";
import React, { useRef, useState } from "react";
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  TextInput as NativeTextInput, View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Button, Text, TextInput } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import tinycolor from "tinycolor2";
import CurrencyPicker from "../../components/CurrencyPicker";
import { apiErrorMessage } from "../../contexts/AuthContext";
import { useAccent } from "../../contexts/ThemeContext";
import { AccountType } from "../../db/interfaces";
import { getAccountTypeConfig } from "../../helpers/accountTypes";
import { parseAmount } from "../../helpers/money";

type Props = {
  accountType: AccountType;
  onClose: () => void;
  onCreate: (input: { name: string; accountType: AccountType; currency: string; walletBalance: number }) => Promise<void>;
};

export default function AddAccountModal({ accountType, onClose, onCreate }: Props) {
  const t = useTranslation();
  const { language } = useLanguage();
  const { accent, surfaces } = useAccent();
  const insets = useSafeAreaInsets();
  const account = getAccountTypeConfig(accountType);
  const ink = tinycolor.mix(accent, "#1f1220", 48).toHexString();
  const [name, setName] = useState("");
  const [balance, setBalance] = useState("");
  const [selectedCurrency, setCurrency] = useState<string>();
  const currency = selectedCurrency ?? defaultCurrencyByLanguage[language];
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submission = useRef(false);
  const nameInput = useRef<React.ComponentRef<typeof NativeTextInput>>(null);
  const balanceInput = useRef<React.ComponentRef<typeof NativeTextInput>>(null);
  const walletBalance = parseAmount(balance);
  const invalidName = name.trim().length < 2;
  const invalidBalance = walletBalance === null || !Number.isFinite(walletBalance);

  const dismiss = () => {
    if (!submission.current) onClose();
  };

  const submit = async () => {
    if (submission.current) return;
    setAttempted(true);
    setError("");
    if (invalidName) {
      nameInput.current?.focus();
      return;
    }
    if (invalidBalance) {
      balanceInput.current?.focus();
      return;
    }
    submission.current = true;
    setSaving(true);
    try {
      await onCreate({ name: name.trim(), accountType, currency, walletBalance });
      onClose();
    } catch (cause) {
      setError(apiErrorMessage(cause, t("Nie udało się utworzyć konta. Spróbuj ponownie.")));
    } finally {
      submission.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
      <KeyboardAvoidingView
        style={[
          styles.overlay,
          { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 12) },
        ]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={dismiss} />
        <View style={styles.sheet} accessibilityViewIsModal>
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled">
            <View style={[styles.hero, { backgroundColor: surfaces.surfaceStrong }]}>
              <View style={[styles.emblem, { backgroundColor: ink }]}>
                <MaterialCommunityIcons name={account.icon} size={26} color="#fff" />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("Zamknij formularz")}
                accessibilityState={{ disabled: saving }}
                disabled={saving}
                onPress={dismiss}
                style={({ pressed }) => [styles.close, pressed && styles.pressed]}
              >
                <MaterialCommunityIcons name="close" size={22} color={ink} />
              </Pressable>
              <Text variant="headlineSmall" accessibilityRole="header" style={[styles.title, { color: ink }]}>
                {t(`Nowe ${account.title.toLowerCase()}`)}
              </Text>
              <Text style={styles.description}>{t(account.description)}</Text>
            </View>

            <View style={styles.form}>
              <View style={styles.field}>
                <TextInput
                  ref={nameInput}
                  mode="outlined"
                  label={t(account.nameLabel)}
                  accessibilityLabel={t(account.nameLabel)}
                  placeholder={t(account.namePlaceholder)}
                  value={name}
                  onChangeText={setName}
                  editable={!saving}
                  error={attempted && invalidName}
                  returnKeyType="next"
                  onSubmitEditing={() => balanceInput.current?.focus()}
                  style={styles.input}
                  outlineStyle={styles.outline}
                  outlineColor={surfaces.border}
                  activeOutlineColor={ink}
                />
                {attempted && invalidName && (
                  <Text accessibilityRole="alert" style={styles.error}>{t("Wpisz co najmniej 2 znaki.")}</Text>
                )}
              </View>

              <View style={styles.balanceFields}>
                <CurrencyPicker value={currency} onChange={setCurrency} disabled={saving} />
                <View style={styles.field}>
                  <TextInput
                    ref={balanceInput}
                    mode="outlined"
                    label={t("Saldo początkowe")}
                    accessibilityLabel={`${t("Saldo początkowe")} (${currency})`}
                    placeholder="0,00"
                    value={balance}
                    onChangeText={setBalance}
                    editable={!saving}
                    error={attempted && invalidBalance}
                    keyboardType="decimal-pad"
                    right={<TextInput.Affix text={currency} textStyle={styles.currency} />}
                    style={styles.input}
                    outlineStyle={styles.outline}
                    outlineColor={surfaces.border}
                    activeOutlineColor={ink}
                  />
                  <Text
                    accessibilityRole={attempted && invalidBalance ? "alert" : undefined}
                    style={attempted && invalidBalance ? styles.error : styles.hint}
                  >
                    {attempted && invalidBalance
                      ? t("Wpisz kwotę równą zero lub większą.")
                      : t("Wpisz dostępne środki. Możesz zacząć od zera.")}
                  </Text>
                </View>
              </View>

              {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

              <Button
                mode="contained"
                icon="arrow-right"
                buttonColor={ink}
                textColor="#fff"
                style={styles.action}
                contentStyle={styles.actionContent}
                labelStyle={styles.actionLabel}
                loading={saving}
                disabled={saving}
                onPress={submit}
              >
                {saving ? t("Tworzenie konta…") : t("Utwórz i przełącz")}
              </Button>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    alignItems: "center",
    paddingHorizontal: 12,
    backgroundColor: "rgba(28, 18, 31, 0.58)",
  },
  sheet: {
    width: "100%",
    maxWidth: 480,
    maxHeight: "100%",
    flexShrink: 1,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: "#fff",
  },
  hero: {
    padding: 22,
    gap: 4,
  },
  emblem: {
    width: 52,
    height: 52,
    borderTopLeftRadius: 17,
    borderTopRightRadius: 17,
    borderBottomLeftRadius: 17,
    borderBottomRightRadius: 5,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  close: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.72)",
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.65 },
  title: { fontFamily: "MontserratSemiBold" },
  description: { fontFamily: "PoppinsRegular", color: "#514353", fontSize: 13 },
  form: { padding: 20, gap: 16 },
  field: { gap: 5 },
  balanceFields: { gap: 10 },
  input: { backgroundColor: "#fff" },
  outline: { borderRadius: 14 },
  currency: { color: "#514353", fontFamily: "MontserratSemiBold" },
  hint: { color: "#635665", fontSize: 12, lineHeight: 18, marginHorizontal: 4 },
  error: { color: "#a12639", fontSize: 13, lineHeight: 19, marginHorizontal: 4 },
  action: { borderRadius: 15, marginTop: 2 },
  actionContent: { minHeight: 52, flexDirection: "row-reverse" },
  actionLabel: { fontFamily: "MontserratSemiBold", fontSize: 14 },
});
