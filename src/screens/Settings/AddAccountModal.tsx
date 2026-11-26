import type { AppColors } from "../../helpers/colors";
import { useTranslation } from "../../i18n/messages";
import { defaultCurrencyByLanguage, useLanguage } from "../../i18n/language";
import React, { useRef, useState } from "react";
import {
  Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  TextInput as NativeTextInput, View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Button, Checkbox, Text, TextInput } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import CurrencyPicker from "../../components/CurrencyPicker";
import PeopleEditor from "../../components/PeopleEditor";
import { apiErrorMessage } from "../../contexts/AuthContext";
import type { AddAccountInput } from "../../contexts/ProfileContext";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import type { AccountType, NewMember } from "../../db/interfaces";
import { getAccountTypeConfig } from "../../helpers/accountTypes";
import { parseAmount } from "../../helpers/money";

type Props = {
  accountType: AccountType;
  signedIn: boolean;
  canLinkCloud: boolean;
  onClose: () => void;
  onCreate: (input: AddAccountInput) => Promise<void>;
};

export default function AddAccountModal({ accountType, signedIn, canLinkCloud, onClose, onCreate }: Props) {
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { language } = useLanguage();
  const { accent, accentFill, surfaces, colors } = useAccent();
  const insets = useSafeAreaInsets();
  const account = getAccountTypeConfig(accountType);
  const peopleType = accountType === "personal" ? null : accountType;
  const [step, setStep] = useState<1 | 2>(1);
  const [linkCloud, setLinkCloud] = useState(false);
  const [cloudPassword, setCloudPassword] = useState("");
  const [people, setPeople] = useState<NewMember[]>([]);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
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
  const isFamily = accountType === "family";
  const invalidBalance = !isFamily && walletBalance === null;

  const dismiss = () => {
    if (!submission.current) onClose();
  };

  const goToStep = (next: 1 | 2) => {
    if (submission.current) return;
    Keyboard.dismiss();
    scroll.current?.scrollTo({ y: 0, animated: false });
    setError("");
    setStep(next);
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
    if (peopleType && step === 1) {
      goToStep(2);
      return;
    }
    if (linkCloud && !cloudPassword.trim()) return;
    submission.current = true;
    setSaving(true);
    try {
      await onCreate({ name: name.trim(), accountType, currency, walletBalance: isFamily ? null : walletBalance, members: people, cloudPassword: linkCloud ? cloudPassword.trim() : undefined });
      onClose();
    } catch (cause) {
      setError(apiErrorMessage(cause, t("Nie udało się utworzyć konta. Spróbuj ponownie."), t));
    } finally {
      submission.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => step === 2 ? goToStep(1) : dismiss()}>
      <KeyboardAvoidingView
        style={[
          styles.overlay,
          { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 12) },
        ]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={dismiss} />
        <View style={styles.sheet} accessibilityViewIsModal>
          <ScrollView ref={scroll} bounces={false} keyboardShouldPersistTaps="handled">
            <View style={[styles.hero, { backgroundColor: surfaces.surfaceStrong }]}>
              <View style={[styles.emblem, { backgroundColor: accentFill }]}>
                <MaterialCommunityIcons name={account.icon} size={26} color="#fff" />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("Zamknij formularz")}
                accessibilityState={{ disabled: saving }}
                disabled={saving}
                onPress={dismiss}
                style={({ pressed }) => [
                  styles.close,
                  { backgroundColor: pressed ? surfaces.border : surfaces.surface },
                ]}
              >
                <MaterialCommunityIcons name="close" size={22} color={accent} />
              </Pressable>
              {peopleType ? <Text style={styles.step}>{t("Krok {step} z {total}", { step, total: 2 })}</Text> : null}
              <Text variant="headlineSmall" accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
                {t(`Nowe ${account.title.toLowerCase()}`)}
              </Text>
              <Text style={styles.description}>{t(account.description)}</Text>
            </View>

            <View style={styles.form}>
              {step === 1 ? (
                <>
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
                      returnKeyType={isFamily ? "done" : "next"}
                      onSubmitEditing={isFamily ? undefined : () => balanceInput.current?.focus()}
                      style={styles.input}
                      outlineStyle={styles.outline}
                      outlineColor={surfaces.border}
                      activeOutlineColor={accent}
                    />
                    {attempted && invalidName && (
                      <Text accessibilityRole="alert" style={styles.error}>{t("Wpisz co najmniej 2 znaki.")}</Text>
                    )}
                  </View>

                  <View style={styles.balanceFields}>
                    <CurrencyPicker value={currency} onChange={setCurrency} disabled={saving} />
                    {!isFamily ? (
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
                          activeOutlineColor={accent}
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
                    ) : null}
                  </View>
                </>
              ) : peopleType ? (
                <>
                  <Text style={styles.description}>{t(peopleType === "family"
                    ? "Dodaj bliskich i ustaw ich dzienne limity. Możesz to zrobić także później w profilu."
                    : "Dodaj pracowników i ich wypłaty. Możesz to zrobić także później w profilu.")}</Text>
                  <PeopleEditor
                    accountType={peopleType}
                    currency={currency}
                    people={people}
                    readOnly={saving}
                    onAdd={person => setPeople(current => [...current, person])}
                    onRemove={index => setPeople(current => current.filter((_, itemIndex) => itemIndex !== index))}
                  />
                </>
              ) : null}

              {canLinkCloud && (!peopleType || step === 2) ? (
                <>
                  <Checkbox.Item
                    label={t("Dopisz do aktualnego konta w chmurze")}
                    status={linkCloud ? "checked" : "unchecked"}
                    onPress={() => setLinkCloud(checked => !checked)}
                    disabled={saving}
                    color={accent}
                  />
                  {linkCloud ? (
                    <TextInput
                      mode="outlined"
                      label={t("Hasło do aktualnego konta w chmurze")}
                      value={cloudPassword}
                      onChangeText={setCloudPassword}
                      secureTextEntry
                      autoCapitalize="none"
                      autoComplete="current-password"
                      editable={!saving}
                      error={attempted && !cloudPassword.trim()}
                      outlineColor={surfaces.border}
                      activeOutlineColor={accent}
                    />
                  ) : null}
                </>
              ) : null}
              {signedIn && !linkCloud && (!peopleType || step === 2) ? (
                <Text style={styles.hint}>{t("Nowy budżet otworzy się bez zalogowanej chmury. Możesz zalogować go osobno.")}</Text>
              ) : null}

              {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

              <Button
                mode="contained"
                icon="arrow-right"
                buttonColor={accentFill}
                textColor="#fff"
                style={styles.action}
                contentStyle={styles.actionContent}
                labelStyle={styles.actionLabel}
                loading={saving}
                disabled={saving}
                onPress={submit}
              >
                {saving ? t("Tworzenie konta…") : t(peopleType && step === 1 ? "Dalej" : "Utwórz i przełącz")}
              </Button>
              {step === 2 ? <Button onPress={() => goToStep(1)} disabled={saving} textColor={accent}>{t("Wstecz")}</Button> : null}
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    alignItems: "center",
    paddingHorizontal: 12,
    backgroundColor: colors.overlay,
  },
  sheet: {
    width: "100%",
    maxWidth: 480,
    maxHeight: "100%",
    flexShrink: 1,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: colors.background,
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
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontFamily: "MontserratSemiBold" },
  step: { fontFamily: "MontserratSemiBold", color: colors.muted, fontSize: 12 },
  description: { fontFamily: "PoppinsRegular", color: colors.secondary, fontSize: 13 },
  form: { padding: 20, gap: 16 },
  field: { gap: 5 },
  balanceFields: { gap: 10 },
  input: { backgroundColor: colors.input },
  outline: { borderRadius: 14 },
  currency: { color: colors.secondary, fontFamily: "MontserratSemiBold" },
  hint: { color: colors.muted, fontSize: 12, lineHeight: 18, marginHorizontal: 4 },
  error: { color: colors.negative, fontSize: 13, lineHeight: 19, marginHorizontal: 4 },
  action: { borderRadius: 15, marginTop: 2 },
  actionContent: { minHeight: 52, flexDirection: "row-reverse" },
  actionLabel: { fontFamily: "MontserratSemiBold", fontSize: 14 },
});
