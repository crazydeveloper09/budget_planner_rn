import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ProgressBar, Text } from "react-native-paper";
import ViewTabs from "../../components/ViewTabs";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import type { AppColors } from "../../helpers/colors";
import type { Transaction } from "../../db/interfaces";
import type { ShoppingList, ShoppingSession } from "../../db/shopping";
import { parsePickedDate } from "../../helpers/dates";
import { shoppingBreakdown } from "../../helpers/shoppingBreakdown";
import { summarizeShoppingList } from "../../helpers/shoppingSummary";
import { shoppingMoneyDigits } from "../../helpers/shoppingMoney";
import { useMoney } from "../../helpers/useMoney";
import { useLanguage } from "../../i18n/language";
import { useTranslation } from "../../i18n/messages";

type Props = {
  tab: string;
  setTab: (tab: string) => void;
  lists: ShoppingList[];
  sessions: ShoppingSession[];
  ledger: ReadonlyMap<string, Transaction>;
  onOpen: (listId: string) => void;
  children: ReactNode;
};

export default function Lists({ tab, setTab, lists, sessions, ledger, onOpen, children }: Props) {
  const t = useTranslation();
  const { locale } = useLanguage();
  const { accent, colors, surfaces } = useAccent();
  const { currency, formatMoney } = useMoney();
  const scale = 10 ** shoppingMoneyDigits(currency);
  const money = (minor: number) => formatMoney(minor / scale);
  const styles = useThemeStyles(createStyles);
  const visibleLists = lists.filter(item => (item.status === "active") === (tab === "active"));

  return <>
    <ViewTabs value={tab} onChange={setTab} options={[
      ["active", "clipboard-list-outline", "Aktywne"],
      ["done", "clipboard-check-outline", "Zakończone"],
    ]} />
    {visibleLists.map(item => {
      const related = sessions.filter(session => session.list_id === item.id);
      if (item.status !== "active") {
        const { total, latestDate } = shoppingBreakdown(related, ledger, item.currency);
        const completed = item.status === "completed";
        const statusColor = completed ? colors.positive : colors.muted;
        return <Pressable key={item.id} accessibilityRole="button" onPress={() => onOpen(item.id)}
          accessibilityHint={t("Otwiera podsumowanie listy")}
          style={({ pressed }) => [styles.completedCard, pressed && { backgroundColor: surfaces.surfaceStrong }]}>
          <View style={styles.row}>
            <View style={[styles.icon, { backgroundColor: completed ? colors.positiveSurface : surfaces.surfaceStrong }]}>
              <MaterialCommunityIcons name={completed ? "check-circle-outline" : "archive-outline"} size={22} color={statusColor} />
            </View>
            <View style={styles.copy}>
              <Text variant="titleMedium" numberOfLines={2}>{item.name}</Text>
              <Text variant="labelMedium" style={{ color: statusColor }}>{t(completed ? "Zakończona" : "Zamknięta")}</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={20} color={accent} />
          </View>
          <View style={styles.completedMetrics}>
            <View style={styles.title}>
              <Text variant="bodySmall" style={styles.meta}>{t("Suma zakupów")}</Text>
              <Text variant="titleLarge">{money(total)}</Text>
            </View>
            {item.budget_minor !== null && <View style={styles.title}>
              <Text variant="bodySmall" style={styles.meta}>{t("Budżet listy")}</Text>
              <Text variant="titleMedium">{money(item.budget_minor)}</Text>
            </View>}
          </View>
          {latestDate && <Text variant="bodySmall" style={styles.meta}>
            {t("Ostatni zakup")} · {parsePickedDate(latestDate).toLocaleDateString(locale)}
          </Text>}
        </Pressable>;
      }
      const summary = summarizeShoppingList(item, related, ledger);
      const estimate = item.items.length > 0 && item.items.every(product => product.estimate !== null)
        ? item.items.reduce((total, product) => total + (product.estimate ?? 0), 0) : null;
      const showEstimate = !summary.hasPending && summary.complete === 0 && summary.total === 0 && estimate !== null;
      const progress = t("Skompletowane produkty: {count} z {total}", { count: summary.complete, total: summary.itemCount });
      return <Pressable key={item.id} accessibilityRole="button" onPress={() => onOpen(item.id)}
        style={({ pressed }) => [styles.card, pressed && { backgroundColor: surfaces.surfaceStrong }]}>
        <View style={[styles.icon, { backgroundColor: surfaces.surfaceStrong }]}>
          <MaterialCommunityIcons name="cart-outline" size={23} color={accent} />
        </View>
        <View style={styles.copy}>
          <View style={styles.row}>
            <Text variant="titleMedium" style={styles.title} numberOfLines={2}>{item.name}</Text>
            {item.budget_minor !== null && <Text variant="labelLarge" style={[styles.budget, { color: accent, backgroundColor: surfaces.surfaceStrong }]}
              accessibilityLabel={`${t("Budżet listy")} · ${money(item.budget_minor)}`}>{money(item.budget_minor)}</Text>}
          </View>
          <Text variant="bodySmall" style={{ color: colors.muted }}>
            {t(showEstimate ? "Szacunkowa kwota" : summary.hasPending ? "Wydano i w koszykach" : "Wydano")} · {money(showEstimate ? estimate : summary.total)}
          </Text>
          <View style={styles.row} accessible accessibilityLabel={progress}>
            <View style={styles.title}>
              <ProgressBar progress={summary.itemCount ? summary.complete / summary.itemCount : 0} color={accent}
                style={styles.progress} importantForAccessibility="no" />
            </View>
            <Text variant="labelMedium">{summary.complete} / {summary.itemCount}</Text>
          </View>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={20} color={accent} />
      </Pressable>;
    })}
    {visibleLists.length === 0 && <Text>{t("Brak list zakupów")}</Text>}
    {tab === "done" && children}
  </>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", padding: 12, gap: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.outline, backgroundColor: colors.panel },
  completedCard: { padding: 14, gap: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.outline, backgroundColor: colors.panel },
  completedMetrics: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.divider },
  meta: { color: colors.muted },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flex: 1 },
  budget: { borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4, overflow: "hidden" },
  progress: { height: 7, borderRadius: 7, backgroundColor: colors.track },
});
