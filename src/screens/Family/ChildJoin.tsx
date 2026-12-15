import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { Button, Text, TextInput } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../../api/client";
import { useTranslation } from "../../i18n/messages";

export default function ChildJoin({ onJoin, onBack }: { onJoin: (token: string) => Promise<void>; onBack: () => void }) {
  const t = useTranslation();
  const { top, bottom } = useSafeAreaInsets();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const join = async () => {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      const response = await api.post<{ token: string }>("/family-child/join", { code: code.trim() }, {
        headers: { Authorization: null },
      });
      await onJoin(response.data.token);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return <ScrollView contentContainerStyle={[styles.content, { paddingTop: top + 24, paddingBottom: bottom + 24 }]}
    keyboardShouldPersistTaps="handled">
    <Text variant="headlineSmall">{t("Dołącz jako dziecko")}</Text>
    <Text>{t("Wpisz kod otrzymany od rodzica.")}</Text>
    <TextInput mode="outlined" outlineStyle={styles.button} label={t("Kod zaproszenia")} value={code}
      autoCapitalize="none" autoCorrect={false} onChangeText={setCode} />
    {error ? <Text>{t("Nie udało się użyć kodu. Sprawdź go lub poproś o nowy.")}</Text> : null}
    <Button mode="contained" style={styles.button} disabled={busy || !code.trim()} loading={busy} onPress={() => void join()}>{t("Dołącz")}</Button>
    <Button style={styles.button} onPress={onBack}>{t("Wstecz")}</Button>
  </ScrollView>;
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, gap: 14 },
  button: { borderRadius: 13 },
});
