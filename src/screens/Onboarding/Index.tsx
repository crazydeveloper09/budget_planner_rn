import type { AppColors } from "../../helpers/colors";
import { useTranslation } from "../../i18n/messages";
import { defaultCurrencyByLanguage, useLanguage } from "../../i18n/language";
import HeroCircles from "../../components/HeroCircles";
import { SCREEN_TOP_RADIUS } from "../../helpers/colors";
import React, { useCallback, useRef, useState } from "react";
import {
  Alert,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import PeopleEditor from "../../components/PeopleEditor";
import CurrencyPicker from "../../components/CurrencyPicker";
import LanguagePicker from "../../components/LanguagePicker";
import { apiErrorMessage } from "../../contexts/AuthContext";
import { useProfile } from "../../contexts/ProfileContext";
import { AccountType, NewMember } from "../../db/interfaces";
import { ACCOUNT_TYPES, getAccountTypeConfig } from "../../helpers/accountTypes";
import { parseAmount } from "../../helpers/money";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";

type OnboardingScreenProps = {
  onLoginPress: () => void;
  onChildJoin: () => void;
};

const TYPE_PUNCH: Record<AccountType, string> = {
  personal: "Tylko Ty i Twoje liczby",
  family: "Jeden dach, jeden budżet",
  business: "Firma bez chaosu w Excelu",
};

const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ onLoginPress, onChildJoin }) => {
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { language } = useLanguage();
  const { accent, surfaces, accentFill } = useAccent();
  const navigation = useNavigation();
  const { completeOnboarding } = useProfile();

  const goLogin = () => {
    let current: { getState: () => unknown; navigate: (name: never) => void; getParent?: () => unknown } | undefined =
      navigation;
    while (current) {
      const names = (current.getState?.() as { routeNames?: string[] } | undefined)?.routeNames;
      if (names?.includes("Auth")) {
        current.navigate("Auth" as never);
        return;
      }
      current = current.getParent?.() as typeof current;
    }
    onLoginPress();
  };
  const [step, setStep] = useState(1);
  const [accountType, setAccountType] = useState<AccountType>("personal");
  const [names, setNames] = useState<Partial<Record<AccountType, string>>>({});
  const [membersByType, setMembersByType] = useState<Record<"family" | "business", NewMember[]>>({
    family: [],
    business: [],
  });
  const [wallet, setWallet] = useState("");
  const [selectedCurrency, setCurrency] = useState<string>();
  const currency = selectedCurrency ?? defaultCurrencyByLanguage[language];
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const selected = getAccountTypeConfig(accountType);
  const name = names[accountType] ?? "";
  const peopleType = accountType === "personal" ? null : accountType;
  const stepLabels = ["Typ konta", accountType === "personal" ? "Imię" : "Nazwa", accountType === "family" ? "Waluta" : "Saldo"];
  if (peopleType) stepLabels.push(peopleType === "family" ? "Rodzina" : "Zespół");
  const lastStep = stepLabels.length;
  const isLastStep = step === lastStep;

  const goToStep = useCallback((next: number) => {
    Keyboard.dismiss();
    scroll.current?.scrollTo({ y: 0, animated: false });
    setStep(next);
  }, []);

  useFocusEffect(useCallback(() => {
    if (step === 1 || Platform.OS !== "android") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!submitting.current) goToStep(step - 1);
      return true;
    });
    return () => subscription.remove();
  }, [goToStep, step]));

  const onContinue = async () => {
    if (submitting.current) return;
    const trimmedName = name.trim();
    if (step === 2 && trimmedName.length < 2) {
      Alert.alert(t("Uzupełnij dane"), t("Uzupełnij pole „{field}”.", { field: t(selected.nameLabel) }));
      return;
    }

    const walletBalance = step >= 3 && accountType !== "family" ? parseAmount(wallet) : null;
    if (step >= 3 && accountType !== "family" && walletBalance === null) {
      Alert.alert(t("Stan konta"), t("Podaj aktualny stan konta. Zero też wchodzi."));
      return;
    }

    if (!isLastStep) {
      goToStep(step + 1);
      return;
    }

    Keyboard.dismiss();
    submitting.current = true;
    setSaving(true);
    try {
      await completeOnboarding({
        name: trimmedName,
        accountType,
        currency,
        members: peopleType ? membersByType[peopleType] : [],
        walletBalance,
      });
    } catch (error) {
      Alert.alert(t("Nie udało się"), apiErrorMessage(error, t("Nie zapisano profilu."), t));
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  const heroTitle = step === 1
    ? t("Pieniądze lubią porządek")
    : step === 2
      ? t(selected.nameLabel)
      : step === 3
        ? t(accountType === "family" ? "Waluta" : "Aktualny stan konta")
        : t(accountType === "family" ? "Kto dzieli ten dach?" : "Kto kręci firmą?");
  const heroDeck = step === 1
    ? t("Wybierz tempo: sam, z rodziną albo z zespołem. Na razie wszystko zostaje w telefonie.")
    : step === 4
      ? t(accountType === "family"
        ? "Dodaj bliskich i ustaw ich dzienne limity. Możesz to zrobić także później w profilu."
        : "Dodaj pracowników i ich wypłaty. Możesz to zrobić także później w profilu.")
      : null;

  return (
    <View style={[styles.root, { backgroundColor: accentFill }]}>
      <SafeAreaView style={styles.flex} edges={["top"]}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            ref={scroll}
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            bounces={false}
          >
            <View style={styles.hero}>
              <HeroCircles />
              {step > 1 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("Wstecz")}
                  disabled={saving}
                  onPress={() => goToStep(step - 1)}
                  style={styles.backBtn}
                  hitSlop={8}
                >
                  <MaterialCommunityIcons name="arrow-left" size={20} color="#fff" />
                </Pressable>
              ) : (
                <View style={styles.heroIcon}>
                  <MaterialCommunityIcons name="wallet-outline" size={30} color="#fff" />
                </View>
              )}
              <Text style={styles.script}>Budget Planner</Text>
              <Text accessibilityRole="header" style={styles.heroTitle}>{heroTitle}</Text>
              {heroDeck ? <Text style={styles.heroDeck}>{heroDeck}</Text> : null}
              {step === 1 ? (
                <>
                  <Pressable onPress={goLogin} style={styles.loginPill} hitSlop={8}>
                    <MaterialCommunityIcons name="login" size={16} color="#fff" />
                    <Text style={styles.loginPillText}>{t("Mam już konto — zaloguj mnie")}</Text>
                  </Pressable>
                  <Pressable onPress={onChildJoin} style={styles.loginPill} hitSlop={8}>
                    <MaterialCommunityIcons name="account-child-outline" size={16} color="#fff" />
                    <Text style={styles.loginPillText}>{t("Dołącz jako dziecko")}</Text>
                  </Pressable>
                </>
              ) : null}
            </View>

            <View style={styles.sheet}>
              <View style={styles.steps}>
                {stepLabels.map((label, index) => {
                  const number = index + 1;
                  const active = number === step;
                  const complete = number < step;
                  const name = t(label);
                  return (
                    <React.Fragment key={number}>
                      {index > 0 ? (
                        <View style={[styles.stepConnector, { backgroundColor: active || complete ? accentFill : surfaces.border }]} />
                      ) : null}
                      <Pressable
                        accessible
                        accessibilityRole={complete ? "button" : undefined}
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={complete
                          ? t("{name}, ukończony", { name })
                          : `${t("Krok {step} z {total}", { step: number, total: lastStep })}. ${name}`}
                        disabled={!complete || saving}
                        hitSlop={7}
                        onPress={() => goToStep(number)}
                        style={[styles.stepMarker, active && { borderColor: accent }]}
                      >
                        <View style={[styles.stepCircle, {
                          backgroundColor: active ? accentFill : complete ? surfaces.surfaceStrong : surfaces.surface,
                          borderColor: active ? accent : surfaces.border,
                        }]}>
                          {complete
                            ? <MaterialCommunityIcons name="check" size={17} color={accent} />
                            : <Text style={[styles.stepNumber, active && styles.stepNumberActive]}>{number}</Text>}
                        </View>
                      </Pressable>
                    </React.Fragment>
                  );
                })}
              </View>
              {step === 1 ? (
                <>
                  <LanguagePicker />
                  <Text accessibilityRole="header" style={styles.sectionLabel}>{t("Jak liczysz?")}</Text>
                  <View style={styles.cards}>
                    {ACCOUNT_TYPES.map((item) => {
                      const isSelected = item.type === accountType;
                      return (
                        <Pressable
                          key={item.type}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: isSelected }}
                          onPress={() => setAccountType(item.type)}
                          style={[
                            styles.card,
                            { backgroundColor: surfaces.surface, borderColor: "transparent" },
                            isSelected && {
                              borderColor: accent,
                              backgroundColor: surfaces.surfaceStrong,
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.iconWrap,
                              { backgroundColor: isSelected ? accentFill : surfaces.surfaceStrong },
                            ]}
                          >
                            <MaterialCommunityIcons
                              name={item.icon}
                              size={26}
                              color={isSelected ? "#fff" : accent}
                            />
                          </View>
                          <View style={styles.cardCopy}>
                            <Text style={[styles.cardTitle, isSelected && { color: accent }]}>
                              {t(item.title)}
                            </Text>
                            <Text style={styles.cardPunch}>{t(TYPE_PUNCH[item.type])}</Text>
                          </View>
                          {isSelected ? (
                            <MaterialCommunityIcons name="check-circle" size={22} color={accent} />
                          ) : (
                            <View style={[styles.radio, { borderColor: surfaces.border }]} />
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}
              {step === 2 ? (
                <TextInput
                  mode="outlined"
                  label={t(selected.nameLabel)}
                  placeholder={t(selected.namePlaceholder)}
                  value={name}
                  onChangeText={value => setNames(current => ({ ...current, [accountType]: value }))}
                  autoCapitalize="words"
                  left={
                    <TextInput.Icon
                      icon={accountType === "family" ? "home-heart" : accountType === "business" ? "office-building" : "account"}
                      color={accent}
                    />
                  }
                  style={styles.input}
                  outlineColor={surfaces.border}
                  activeOutlineColor={accent}
                  outlineStyle={styles.outline}
                />
              ) : null}
              {step === 3 ? (
                <>
                  <CurrencyPicker value={currency} onChange={setCurrency} disabled={saving} />
                  {accountType !== "family" ? (
                    <TextInput
                      mode="outlined"
                      label={t("Ile masz teraz na koncie")}
                      placeholder={t("np. 2450")}
                      value={wallet}
                      onChangeText={setWallet}
                      keyboardType="decimal-pad"
                      left={<TextInput.Icon icon="wallet-outline" color={accent} />}
                      right={<TextInput.Affix text={currency} />}
                      style={[styles.input, styles.balanceInput]}
                      outlineColor={surfaces.border}
                      activeOutlineColor={accent}
                      outlineStyle={styles.outline}
                    />
                  ) : null}
                </>
              ) : null}
              {step === 4 && peopleType ? (
                <PeopleEditor
                  accountType={peopleType}
                  currency={currency}
                  people={membersByType[peopleType]}
                  onAdd={person => setMembersByType(current => ({
                    ...current,
                    [peopleType]: [...current[peopleType], person],
                  }))}
                  onRemove={index => setMembersByType(current => ({
                    ...current,
                    [peopleType]: current[peopleType].filter((_, itemIndex) => itemIndex !== index),
                  }))}
                />
              ) : null}

              <Pressable
                accessibilityRole="button"
                onPress={() => { void onContinue(); }}
                disabled={saving}
                style={[styles.cta, { backgroundColor: accentFill, opacity: saving ? 0.7 : 1 }]}
              >
                <Text style={styles.ctaText}>
                  {saving ? t("Zapisuję…") : isLastStep ? t("Dokończ konfigurację") : t("Dalej")}
                </Text>
                <MaterialCommunityIcons
                  name={isLastStep ? "check" : "arrow-right"}
                  size={20}
                  color="#fff"
                />
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

const createStyles = (colors: AppColors) => StyleSheet.create({
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
  },
  hero: {
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 36,
    overflow: "hidden",
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  heroIcon: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  script: {
    fontFamily: "SatisfyRegular",
    fontSize: 22,
    color: "rgba(255,255,255,0.88)",
    marginBottom: 6,
  },
  heroTitle: {
    fontFamily: "MontserratSemiBold",
    fontSize: 30,
    lineHeight: 36,
    color: "#fff",
    marginBottom: 8,
    maxWidth: 320,
  },
  heroDeck: {
    fontFamily: "PoppinsRegular",
    fontSize: 14,
    lineHeight: 21,
    color: "rgba(255,255,255,0.82)",
    maxWidth: 320,
  },
  loginPill: {
    alignSelf: "flex-start",
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 22,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  loginPillText: {
    fontFamily: "MontserratSemiBold",
    fontSize: 13,
    color: "#fff",
  },
  sheet: {
    flexGrow: 1,
    backgroundColor: colors.panel,
    borderTopLeftRadius: SCREEN_TOP_RADIUS,
    borderTopRightRadius: SCREEN_TOP_RADIUS,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 36,
    marginTop: -12,
  },
  steps: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  stepConnector: {
    flex: 1,
    height: 2,
    borderRadius: 1,
  },
  stepMarker: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  stepCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumber: {
    fontFamily: "MontserratSemiBold",
    fontSize: 13,
    color: colors.muted,
  },
  stepNumberActive: {
    color: "#fff",
  },
  sectionLabel: {
    fontFamily: "MontserratSemiBold",
    fontSize: 15,
    color: colors.muted,
    marginBottom: 10,
  },
  cards: {
    gap: 10,
    marginBottom: 22,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1.5,
    borderRadius: 18,
    padding: 14,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  cardCopy: {
    flex: 1,
  },
  cardTitle: {
    fontFamily: "MontserratSemiBold",
    fontSize: 16,
    color: colors.text,
  },
  cardPunch: {
    fontFamily: "PoppinsRegular",
    fontSize: 13,
    color: colors.muted,
    marginTop: 2,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
  },
  input: {
    backgroundColor: colors.input,
    marginBottom: 8,
  },
  balanceInput: {
    marginTop: 10,
  },
  outline: {
    borderRadius: 14,
  },
  cta: {
    marginTop: 18,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  ctaText: {
    fontFamily: "MontserratSemiBold",
    fontSize: 16,
    color: "#fff",
  },
});

export default OnboardingScreen;
