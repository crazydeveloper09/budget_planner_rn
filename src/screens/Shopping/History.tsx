import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View } from "react-native";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import type { AppColors } from "../../helpers/colors";
import { Text, TextInput } from "react-native-paper";
import type { Transaction } from "../../db/interfaces";
import type { ShoppingList, ShoppingSession } from "../../db/shopping";
import { shoppingMoneyDigits, toShoppingMinor } from "../../helpers/shoppingMoney";
import { useMoney } from "../../helpers/useMoney";
import { parsePickedDate } from "../../helpers/dates";
import { useLanguage } from "../../i18n/language";
import { useTranslation } from "../../i18n/messages";

export type HistoryFilters = { store: string; date: string };

type Props = {
  listId?: string;
  lists: ShoppingList[];
  sessions: ShoppingSession[];
  ledger: ReadonlyMap<string, Transaction>;
  filters: HistoryFilters;
  onFiltersChange: (filters: HistoryFilters) => void;
  onOpen: (listId: string) => void;
  busy: boolean;
};

export default function History({ listId, lists, sessions, ledger, filters, onFiltersChange, onOpen, busy }: Props) {
  const t = useTranslation();
  const { accent } = useAccent();
  const { locale } = useLanguage();
  const styles = useThemeStyles(createStyles);
  const { currency, formatMoney } = useMoney();
  const scale = 10 ** shoppingMoneyDigits(currency);
  const { store, date } = filters;
  const history = sessions.filter(session => (!listId || session.list_id === listId) &&
    (session.status === "recorded" || session.status === "voided"));
  if (listId && history.length === 0) return null;

  const storeQuery = store.trim().toLocaleLowerCase();
  const dateQuery = date.trim();
  const filtered = history.filter(session => session.store.toLocaleLowerCase().includes(storeQuery) &&
    (ledger.get(session.id)?.date ?? session.day).startsWith(dateQuery));
  const stores = new Map<string, { name: string; total: number; recorded: boolean; visits: ShoppingSession[] }>();
  for (const session of filtered) {
    const key = session.store.trim().toLocaleLowerCase();
    const group = stores.get(key) ?? { name: session.store, total: 0, recorded: false, visits: [] };
    const entry = ledger.get(session.id);
    if (entry && session.status === "recorded") {
      group.total += toShoppingMinor(entry.amount, currency);
      group.recorded = true;
    }
    group.visits.push(session);
    stores.set(key, group);
  }

  return <>
    <Text variant="titleLarge">{t("Historia zakupów")}</Text>
    <TextInput mode="outlined" style={styles.input} label={t("Filtruj według sklepu")} value={store}
      editable={!busy} onChangeText={value => onFiltersChange({ ...filters, store: value })} />
    <TextInput mode="outlined" style={styles.input} label={t("Filtruj według daty")} value={date}
      editable={!busy} onChangeText={value => onFiltersChange({ ...filters, date: value })} />
    {Array.from(stores, ([key, group]) => (
      <View key={key} style={styles.group}>
        <Text variant="titleMedium" accessibilityRole="header">
          {t(group.name)}{group.recorded ? ` · ${formatMoney(group.total / scale)}` : ""}
        </Text>
        {group.visits.map(session => {
          const entry = session.status === "recorded" ? ledger.get(session.id) : undefined;
          const listName = lists.find(item => item.id === session.list_id)?.name;
          return <Pressable key={session.id} accessibilityRole="button"
            accessibilityHint={t("Otwiera podsumowanie listy")} onPress={() => onOpen(session.list_id)} style={styles.entry}>
            <View style={styles.entryCopy}>
              <Text variant="labelLarge">{listName}</Text>
              <Text variant="bodySmall" style={styles.meta}>
                {parsePickedDate(entry?.date ?? session.day).toLocaleDateString(locale)} · {t(entry?.category ?? session.category)}
              </Text>
            </View>
            <Text variant="labelLarge">{entry ? formatMoney(entry.amount) : t("Anulowano wydatek")}</Text>
            <MaterialCommunityIcons name="chevron-right" size={18} color={accent} />
          </Pressable>;
        })}
      </View>
    ))}
  </>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  group: { gap: 8, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.outline, backgroundColor: colors.panel },
  input: { backgroundColor: colors.input },
  entry: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.divider },
  entryCopy: { flex: 1, gap: 3 },
  meta: { color: colors.muted },
});
