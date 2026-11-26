import type { AppColors } from "../../helpers/colors";
import { useTranslation } from "../../i18n/messages";
import HeroCircles from "../../components/HeroCircles";
import { SCREEN_TOP_RADIUS } from "../../helpers/colors";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput as NativeInput,
  View,
} from "react-native";
import { Text, TextInput } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import * as Clipboard from "expo-clipboard";
import QRCode from "react-native-qrcode-svg";
import { CLOUD_PROFILE_MISMATCH, CLOUD_PROFILE_ALREADY_LINKED, apiErrorMessage, useAuth } from "../../contexts/AuthContext";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import { TotpSetup } from "../../api/types";

type Mode = "login" | "register";
type Step = "credentials" | "setup" | "verify";

type AuthScreenProps = {
  onCancel?: () => void;
};

const AuthScreen: React.FC<AuthScreenProps> = ({ onCancel }) => {
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { accent, surfaces, accentFill, colors } = useAccent();
  const navigation = useNavigation();
  const { user, login, register, confirmSetup, verifyLogin } = useAuth();
  const otpRef = useRef<React.ComponentRef<typeof NativeInput>>(null);
  const [mode, setMode] = useState<Mode>("login");
  const [step, setStep] = useState<Step>("credentials");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [code, setCode] = useState("");
  const [setupToken, setSetupToken] = useState("");
  const [challengeToken, setChallengeToken] = useState("");
  const [totp, setTotp] = useState<TotpSetup | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [keyCopied, setKeyCopied] = useState(false);

  const openedWithUser = useRef(Boolean(user));

  const close = () => {
    if (onCancel) {
      onCancel();
      return;
    }
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  useEffect(() => {
    if (user && !openedWithUser.current) close();
  }, [user]);

  const goMode = (next: Mode) => {
    setMode(next);
    setStep("credentials");
    setCode("");
    setTotp(null);
    setSetupToken("");
    setChallengeToken("");
    setKeyCopied(false);
  };

  const submitCredentials = async () => {
    if (busy) return;
    const trimmedUser = username.trim();
    const trimmedName = displayName.trim();
    const trimmedEmail = email.trim();
    const pass = password.trim();
    const passRepeat = passwordConfirm.trim();

    if (mode === "register") {
      if (trimmedName.length < 2) {
        Alert.alert(t("Uzupełnij dane"), t("Podaj imię."));
        return;
      }
      if (trimmedUser.length < 3) {
        Alert.alert(t("Uzupełnij dane"), t("Nazwa użytkownika musi mieć co najmniej 3 znaki."));
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        Alert.alert(t("Uzupełnij dane"), t("Podaj prawidłowy adres e-mail."));
        return;
      }
      if (pass.length < 8) {
        Alert.alert(t("Uzupełnij dane"), t("Hasło musi mieć co najmniej 8 znaków."));
        return;
      }
      if (pass !== passRepeat) {
        Alert.alert(t("Uzupełnij dane"), t("Hasła nie są takie same."));
        return;
      }
    } else if (trimmedUser.length < 3 || pass.length < 8) {
      Alert.alert(t("Uzupełnij dane"), t("Podaj nazwę użytkownika i hasło (min. 8 znaków)."));
      return;
    }

    setBusy(true);
    try {
      if (mode === "register") {
        const result = await register({
          username: trimmedUser,
          password: pass,
          passwordConfirm: passRepeat,
          email: trimmedEmail,
          displayName: trimmedName,
          inviteCode: inviteCode.trim() || undefined,
        });
        setSetupToken(result.setupToken);
        setTotp(result.totp);
        setStep("setup");
      } else {
        const result = await login({ username: trimmedUser, password: pass });
        if (result.requiresSetup) {
          setSetupToken(result.setupToken);
          setTotp(result.totp);
          setStep("setup");
        } else {
          setChallengeToken(result.challengeToken);
          setStep("verify");
        }
      }
    } catch (error) {
      Alert.alert(t("Nie udało się"), apiErrorMessage(error, t("Sprawdź dane i połączenie z serwerem."), t));
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async () => {
    setBusy(true);
    try {
      if (step === "setup") {
        await confirmSetup({
          setupToken,
          code,
          password: password.trim(),
          inviteCode: inviteCode.trim() || undefined,
        });
      } else {
        await verifyLogin({ challengeToken, code, password: password.trim() });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      const details = message === CLOUD_PROFILE_MISMATCH || message === CLOUD_PROFILE_ALREADY_LINKED
        ? t(message)
        : apiErrorMessage(error, t("Nieprawidłowy kod 2FA."), t);
      Alert.alert(t("Nie udało się"), details);
    } finally {
      setBusy(false);
    }
  };

  const passwordsMatch = password.trim() === passwordConfirm.trim();
  const canSubmitCode = /^\d{6}$/.test(code) && !busy;

  const headline =
    step === "setup"
      ? t("Zamek na budżet")
      : step === "verify"
        ? t("Sześć cyfr i jesteś w środku")
        : mode === "login"
          ? t("Wejdź do swoich liczb")
          : t("Nowe konto, ten sam spokój");

  const deck =
    step === "setup"
      ? t("Zeskanuj kod aplikacją Authenticator. Potem ten zamek otworzy tylko Twój telefon.")
      : step === "verify"
        ? t("Kod zmienia się co 30 sekund. Wpisz ten, który widzisz teraz.")
        : mode === "login"
          ? t("Jedno hasło i 2FA — dla Ciebie, rodziny albo firmy.")
          : t("Załóż konto albo wejdź kodem zaproszenia do budżetu rodziny lub firmy.");

  const iconName =
    step === "setup" || step === "verify" ? "shield-key-outline" : mode === "login" ? "key-variant" : "cloud-outline";

  return (
    <View style={[styles.root, { backgroundColor: accentFill }]}>
      <SafeAreaView style={styles.flex} edges={["top"]}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            bounces={false}
          >
            <View style={styles.hero}>
              <HeroCircles />
              <Pressable onPress={close} style={styles.backBtn} hitSlop={8}>
                <MaterialCommunityIcons name="arrow-left" size={20} color="#fff" />
              </Pressable>
              <View style={styles.heroIcon}>
                <MaterialCommunityIcons name={iconName} size={30} color="#fff" />
              </View>
              <Text style={styles.script}>Budget Planner</Text>
              <Text style={styles.heroTitle}>{headline}</Text>
              <Text style={styles.heroDeck}>{deck}</Text>
            </View>

            <View style={[styles.sheet, { backgroundColor: colors.panel }]}>
              {step === "credentials" ? (
                <>
                  <View style={[styles.segment, { backgroundColor: surfaces.surfaceStrong }]}>
                    <Pressable
                      onPress={() => goMode("login")}
                      style={[styles.segmentItem, mode === "login" && { backgroundColor: accentFill }]}
                    >
                      <Text style={[styles.segmentText, mode === "login" && styles.segmentTextOn]}>
                        {t("Logowanie")}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => goMode("register")}
                      style={[styles.segmentItem, mode === "register" && { backgroundColor: accentFill }]}
                    >
                      <Text style={[styles.segmentText, mode === "register" && styles.segmentTextOn]}>
                        {t("Nowe konto")}
                      </Text>
                    </Pressable>
                  </View>

                  <View style={styles.fieldBlock}>
                    {mode === "register" ? (
                      <TextInput
                        mode="outlined"
                        label={t("Imię")}
                        value={displayName}
                        onChangeText={setDisplayName}
                        autoCapitalize="words"
                        left={<TextInput.Icon icon="flower-outline" color={accent} />}
                        style={styles.input}
                        outlineColor={surfaces.border}
                        activeOutlineColor={accent}
                        outlineStyle={styles.outline}
                      />
                    ) : null}
                    <TextInput
                      mode="outlined"
                      label={t("Nazwa użytkownika")}
                      value={username}
                      onChangeText={setUsername}
                      autoCapitalize="none"
                      autoCorrect={false}
                      left={<TextInput.Icon icon="account-outline" color={accent} />}
                      style={styles.input}
                      outlineColor={surfaces.border}
                      activeOutlineColor={accent}
                      outlineStyle={styles.outline}
                    />
                    {mode === "register" ? (
                      <TextInput
                        mode="outlined"
                        label="E-mail"
                        value={email}
                        onChangeText={setEmail}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="email-address"
                        left={<TextInput.Icon icon="email-outline" color={accent} />}
                        style={styles.input}
                        outlineColor={surfaces.border}
                        activeOutlineColor={accent}
                        outlineStyle={styles.outline}
                      />
                    ) : null}
                    <TextInput
                      mode="outlined"
                      label={t("Hasło")}
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                      autoComplete="password-new"
                      textContentType="newPassword"
                      left={<TextInput.Icon icon="lock-outline" color={accent} />}
                      right={
                        <TextInput.Icon
                          icon={showPassword ? "eye-off-outline" : "eye-outline"}
                          color={accent}
                          onPress={() => setShowPassword((open) => !open)}
                        />
                      }
                      style={styles.input}
                      outlineColor={surfaces.border}
                      activeOutlineColor={accent}
                      outlineStyle={styles.outline}
                    />
                    {mode === "register" ? (
                      <>
                        <TextInput
                          mode="outlined"
                          label={t("Powtórz hasło")}
                          value={passwordConfirm}
                          onChangeText={setPasswordConfirm}
                          secureTextEntry={!showPassword}
                          autoComplete="off"
                          textContentType="none"
                          left={<TextInput.Icon icon="lock-outline" color={accent} />}
                          style={styles.input}
                          outlineColor={surfaces.border}
                          activeOutlineColor={accent}
                          outlineStyle={styles.outline}
                        />
                        {passwordConfirm.length > 0 && !passwordsMatch ? (
                          <Text style={styles.fieldError}>{t("Hasła nie są takie same")}</Text>
                        ) : null}
                        <TextInput
                          mode="outlined"
                          label={t("Kod zaproszenia (opcjonalnie)")}
                          placeholder={t("Gdy dołączasz do rodziny lub firmy")}
                          value={inviteCode}
                          onChangeText={setInviteCode}
                          autoCapitalize="characters"
                          autoCorrect={false}
                          left={<TextInput.Icon icon="ticket-outline" color={accent} />}
                          style={styles.input}
                          outlineColor={surfaces.border}
                          activeOutlineColor={accent}
                          outlineStyle={styles.outline}
                        />
                      </>
                    ) : null}
                  </View>

                  <Pressable
                    onPress={() => {
                      void submitCredentials();
                    }}
                    disabled={busy}
                    style={[styles.cta, { backgroundColor: accentFill, opacity: busy ? 0.7 : 1 }]}
                  >
                    <Text style={styles.ctaText}>
                      {busy ? "Chwila…" : mode === "login" ? t("Otwórz budżet") : t("Załóż konto")}
                    </Text>
                    <MaterialCommunityIcons name="arrow-right" size={20} color="#fff" />
                  </Pressable>
                </>
              ) : (
                <>
                  {step === "setup" && totp ? (
                    <View style={[styles.qrCard, { borderColor: surfaces.border, backgroundColor: surfaces.surface }]}>
                      <View style={styles.qrFrame}>
                        <QRCode value={totp.otpauthUrl} size={168} />
                      </View>
                      <Text style={styles.secretLabel}>{t("Klucz ręczny")}</Text>
                      <Text style={styles.secret}>{totp.secret}</Text>
                      <Pressable
                        onPress={() => {
                          void Clipboard.setStringAsync(totp.secret).then(() => {
                            setKeyCopied(true);
                            setTimeout(() => setKeyCopied(false), 2500);
                          });
                        }}
                        style={[
                          styles.copyBtn,
                          { borderColor: accent },
                          keyCopied && { backgroundColor: accentFill, borderColor: accent },
                        ]}
                      >
                        <MaterialCommunityIcons
                          name={keyCopied ? "check" : "content-copy"}
                          size={16}
                          color={keyCopied ? "#fff" : accent}
                        />
                        <Text style={[styles.copyText, { color: keyCopied ? "#fff" : accent }]}>
                          {keyCopied ? t("Skopiowano") : t("Kopiuj klucz")}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}

                  <Text style={styles.otpLabel}>{t("Kod z aplikacji")}</Text>
                  <Pressable onPress={() => otpRef.current?.focus()} style={styles.otpRow}>
                    {Array.from({ length: 6 }).map((_, index) => {
                      const filled = Boolean(code[index]);
                      const active = code.length === index;
                      return (
                        <View
                          key={index}
                          style={[
                            styles.otpBox,
                            { backgroundColor: surfaces.surface, borderColor: surfaces.border },
                            filled && { borderColor: accent, backgroundColor: surfaces.surfaceStrong },
                            active && { borderColor: accent },
                          ]}
                        >
                          <Text style={[styles.otpDigit, filled && { color: accent }]}>
                            {code[index] ?? ""}
                          </Text>
                        </View>
                      );
                    })}
                  </Pressable>
                  <NativeInput
                    ref={otpRef}
                    value={code}
                    onChangeText={(value) => setCode(value.replace(/[^\d]/g, "").slice(0, 6))}
                    keyboardType="number-pad"
                    maxLength={6}
                    caretHidden
                    style={styles.hiddenInput}
                    autoFocus
                  />

                  <Pressable
                    onPress={submitCode}
                    disabled={!canSubmitCode}
                    style={[styles.cta, { backgroundColor: canSubmitCode ? accentFill : surfaces.border }]}
                  >
                    <Text style={styles.ctaText}>{busy ? "Sprawdzam…" : t("Potwierdź kod")}</Text>
                    <MaterialCommunityIcons name="shield-check-outline" size={20} color="#fff" />
                  </Pressable>
                  <Pressable onPress={() => goMode(mode)} style={styles.textBack}>
                    <Text style={[styles.textBackLabel, { color: accent }]}>{t("Zmień dane logowania")}</Text>
                  </Pressable>
                </>
              )}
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
  sheet: {
    flexGrow: 1,
    borderTopLeftRadius: SCREEN_TOP_RADIUS,
    borderTopRightRadius: SCREEN_TOP_RADIUS,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 36,
    marginTop: -12,
  },
  segment: {
    flexDirection: "row",
    borderRadius: 16,
    padding: 4,
    marginBottom: 18,
  },
  segmentItem: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: "center",
  },
  segmentText: {
    fontFamily: "MontserratSemiBold",
    fontSize: 14,
    color: colors.text,
  },
  segmentTextOn: {
    color: "#fff",
  },
  fieldBlock: {
    gap: 2,
  },
  input: {
    backgroundColor: colors.input,
    marginBottom: 10,
  },
  outline: {
    borderRadius: 14,
  },
  fieldError: {
    fontFamily: "PoppinsRegular",
    fontSize: 12,
    color: colors.negative,
    marginTop: -4,
    marginBottom: 10,
  },
  cta: {
    marginTop: 10,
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
  qrCard: {
    borderWidth: 1.5,
    borderRadius: 22,
    padding: 18,
    alignItems: "center",
    marginBottom: 22,
  },
  qrFrame: {
    padding: 12,
    backgroundColor: "#fff",
    borderRadius: 16,
  },
  secretLabel: {
    fontFamily: "PoppinsRegular",
    fontSize: 12,
    color: colors.muted,
    marginTop: 14,
  },
  secret: {
    fontFamily: "MontserratSemiBold",
    fontSize: 16,
    letterSpacing: 2,
    color: colors.text,
    marginTop: 4,
  },
  copyBtn: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1.5,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  copyText: {
    fontFamily: "MontserratSemiBold",
    fontSize: 13,
  },
  otpLabel: {
    fontFamily: "MontserratSemiBold",
    fontSize: 13,
    color: colors.muted,
    marginBottom: 10,
  },
  otpRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  otpBox: {
    width: 46,
    height: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  otpDigit: {
    fontFamily: "MontserratSemiBold",
    fontSize: 22,
    color: colors.text,
  },
  hiddenInput: {
    position: "absolute",
    opacity: 0,
    height: 0,
    width: 0,
  },
  textBack: {
    alignItems: "center",
    marginTop: 14,
  },
  textBackLabel: {
    fontFamily: "MontserratSemiBold",
    fontSize: 14,
  },
});

export default AuthScreen;
