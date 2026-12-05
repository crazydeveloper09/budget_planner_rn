import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { Keyboard, Modal, ScrollView, StyleSheet, View } from "react-native";
import { Button, HelperText, List, Text, TextInput } from "react-native-paper";
import { useAccent, useThemeStyles } from "../contexts/ThemeContext";
import type { AppColors } from "../helpers/colors";
import { EXPENSE_CATEGORIES } from "../helpers/categories";
import { addShop, hasShop, readShops, suggestShops, type Shop } from "../helpers/shops";
import CategoryPicker from "./CategoryPicker";
import { useTranslation } from "../i18n/messages";

type Props = {
  profileId?: number;
  value: string;
  category: string;
  label?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  onSuggest: (shop: Shop) => void;
};

export default function ExpenseNameInput({
  profileId, value, category, label = "Nazwa (opcjonalnie)", disabled, onChange, onSuggest,
}: Props) {
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { accent, accentFill, surfaces } = useAccent();
  const [focused, setFocused] = useState(false);
  const [accepted, setAccepted] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ profileId: number; shops: Shop[] }>();
  const [draft, setDraft] = useState<Shop | null>(null);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);

  useFocusEffect(useCallback(() => {
    if (profileId === undefined) return;
    let active = true;
    void readShops(profileId).then(shops => {
      if (active) setLoaded({ profileId, shops });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [profileId]));

  const custom = loaded?.profileId === profileId ? loaded?.shops : undefined;
  const suggestions = focused && value !== accepted && !disabled ? suggestShops(custom ?? [], value) : [];
  const name = value.trim();
  const showAdd = Boolean(name && custom && !hasShop(custom, name));
  const openAddShop = () => {
    Keyboard.dismiss();
    setError(false);
    setDraft({ name, category: EXPENSE_CATEGORIES.some(option => option.label === category) ? category : "" });
  };
  const closeAddShop = () => {
    if (!pending.current) setDraft(null);
  };

  const save = async () => {
    if (profileId === undefined || !draft?.category || pending.current || disabled) return;
    pending.current = true;
    setSaving(true);
    setError(false);
    try {
      const shops = await addShop(profileId, draft);
      setLoaded({ profileId, shops });
      setAccepted(draft.name);
      setDraft(null);
      onSuggest(draft);
    } catch {
      setError(true);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return (
    <View style={styles.field}>
      <TextInput
        mode="outlined"
        accessibilityLabel={t(label)}
        testID="expense-shop-name"
        style={styles.input}
        label={t(label)}
        value={value}
        disabled={disabled || saving}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChangeText={text => {
          setAccepted(null);
          onChange(text);
        }}
      />
      {suggestions.map(shop => (
        <List.Item
          key={JSON.stringify([shop.category, shop.name])}
          title={shop.name}
          description={t(shop.category)}
          accessibilityRole="button"
          onPress={() => {
            setAccepted(shop.name);
            onSuggest(shop);
          }}
        />
      ))}
      {showAdd && (
        <Button mode="outlined" icon="plus" style={styles.addButton} onPress={openAddShop} disabled={disabled || saving}>
          {t("Dodaj do Moich sklepów")}
        </Button>
      )}
      <Modal visible={draft !== null} transparent animationType="fade" onRequestClose={closeAddShop}>
        {draft && <View style={styles.overlay}>
          <View style={styles.dialog} accessibilityViewIsModal>
            <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <Text variant="titleLarge" accessibilityRole="header">{t("Dodaj sklep")}</Text>
              <Text variant="titleMedium">{draft.name}</Text>
              <CategoryPicker type="expense" value={draft.category}
                onChange={category => { if (!pending.current) setDraft({ ...draft, category }); }} />
              {error && <HelperText type="error" padding="none" visible>{t("Nie udało się zapisać sklepu.")}</HelperText>}
            </ScrollView>
            <View style={[styles.actions, { borderTopColor: surfaces.border }]}>
              <Button mode="outlined" style={[styles.action, { borderColor: surfaces.border }]} contentStyle={styles.actionContent}
                textColor={accent} disabled={saving} onPress={closeAddShop}>{t("Anuluj")}</Button>
              <Button mode="contained" icon="check" style={styles.action} contentStyle={styles.actionContent}
                buttonColor={accentFill} textColor="#fff" disabled={!draft.category || disabled || saving}
                loading={saving} onPress={save}>{t("Zapisz")}</Button>
            </View>
          </View>
        </View>}
      </Modal>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  field: { marginBottom: 12 },
  input: { backgroundColor: colors.input },
  addButton: { borderRadius: 13, alignSelf: "flex-start", marginTop: 8 },
  overlay: { flex: 1, justifyContent: "center", alignItems: "center", padding: 14, backgroundColor: colors.overlay },
  dialog: { width: "100%", maxWidth: 500, maxHeight: "90%", backgroundColor: colors.panel, borderRadius: 26 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { padding: 18, gap: 8 },
  actions: { flexDirection: "row", gap: 10, padding: 14, borderTopWidth: 1 },
  action: { flex: 1, borderRadius: 13 },
  actionContent: { minHeight: 46 },
});
