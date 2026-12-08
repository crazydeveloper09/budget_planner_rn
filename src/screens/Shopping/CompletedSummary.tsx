import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import Svg, { Circle } from "react-native-svg";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import type { Transaction } from "../../db/interfaces";
import type { ShoppingList, ShoppingSession } from "../../db/shopping";
import { getCategoryOption, SHOPPING_PRODUCT_CATEGORIES } from "../../helpers/categories";
import type { AppColors } from "../../helpers/colors";
import { parsePickedDate } from "../../helpers/dates";
import { shoppingBreakdown } from "../../helpers/shoppingBreakdown";
import { shoppingMoneyDigits } from "../../helpers/shoppingMoney";
import { useMoney } from "../../helpers/useMoney";
import { useLanguage } from "../../i18n/language";
import { useTranslation } from "../../i18n/messages";

const radius = 48;
const circumference = 2 * Math.PI * radius;

export default function CompletedSummary({ list, sessions, ledger }: {
  list: ShoppingList;
  sessions: ShoppingSession[];
  ledger: ReadonlyMap<string, Transaction>;
}) {
  const { accent, colors } = useAccent();
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { locale } = useLanguage();
  const { formatMoney } = useMoney(list.currency);
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
  const scale = 10 ** shoppingMoneyDigits(list.currency);
  const money = (minor: number) => formatMoney(minor / scale);
  const { total, latestDate, stores, categories, productCategories } = shoppingBreakdown(sessions, ledger, list.currency);
  const remaining = list.budget_minor === null ? null : list.budget_minor - total;
  const withinBudget = remaining !== null && remaining >= 0;
  const budgetColor = withinBudget ? colors.positive : colors.negative;
  let offset = 0;
  const segments = categories.map((item, index) => {
    const fraction = total > 0 ? item.amount / total : 0;
    const length = circumference * fraction;
    const color = index === 0 ? accent : getCategoryOption(item.name, "expense")?.tint ?? colors.muted;
    const segment = { ...item, color, fraction, length, offset };
    offset += length;
    return segment;
  });

  return <>
    <View style={[styles.row, styles.statusRow]}>
      <View style={[styles.status, { backgroundColor: list.status === "completed" ? colors.positiveSurface : colors.neutralSurface }]}>
        <MaterialCommunityIcons name={list.status === "completed" ? "check-circle" : list.status === "archived" ? "archive-outline" : "clipboard-list-outline"}
          size={17} color={list.status === "completed" ? colors.positive : colors.muted} />
        <Text variant="labelLarge">{t(list.status === "completed" ? "Zakończona" : list.status === "archived" ? "Zamknięta" : "Aktywna")}</Text>
      </View>
      {latestDate && <Text variant="bodySmall" style={styles.meta}>
        {t("Ostatni zakup")} · {parsePickedDate(latestDate).toLocaleDateString(locale)}
      </Text>}
    </View>
    <View style={styles.card}>
      <View style={styles.row}>
        <MaterialCommunityIcons name="cart-outline" size={25} color={accent} />
        <Text variant="titleMedium">{t("Podsumowanie zakupów")}</Text>
      </View>
      <View style={styles.totals}>
        <View style={styles.metric}>
          <Text variant="bodySmall" style={styles.meta}>{t("Suma zakupów")}</Text>
          <Text variant="headlineSmall">{money(total)}</Text>
        </View>
        {list.budget_minor !== null && <View style={[styles.metric, styles.budgetMetric]}>
          <Text variant="bodySmall" style={styles.meta}>{t("Budżet listy")}</Text>
          <Text variant="headlineSmall">{money(list.budget_minor)}</Text>
        </View>}
      </View>
      {remaining !== null && <View style={[styles.status, { backgroundColor: withinBudget ? colors.positiveSurface : colors.negativeSurface }]}>
        <MaterialCommunityIcons name="cash-multiple" size={24} color={budgetColor} />
        <View style={styles.metric}>
          <Text variant="labelLarge" style={{ color: budgetColor }}>
            {t(withinBudget ? "W ramach budżetu" : "Przekroczono budżet listy")}
          </Text>
          <Text variant="bodySmall">
            {t(withinBudget ? "Pozostały budżet listy" : "Powyżej budżetu")} · {money(Math.abs(remaining))}
            {list.budget_minor !== null && list.budget_minor > 0 ? ` (${percent.format(Math.abs(remaining) / list.budget_minor)})` : ""}
          </Text>
        </View>
      </View>}
    </View>
    {stores.length > 0 && <View style={styles.card}>
      <Text variant="titleMedium">{t("Wydatki według sklepów")}</Text>
      {stores.map(store => <View key={store.name} style={styles.storeRow}>
        <MaterialCommunityIcons name="storefront-outline" size={20} color={accent} />
        <Text style={styles.metric}>{t(store.name)}</Text>
        <Text variant="labelLarge">{money(store.amount)}</Text>
        {total > 0 && <Text variant="bodySmall" style={styles.meta}>{percent.format(store.amount / total)}</Text>}
      </View>)}
    </View>}
    {segments.length > 0 && <View style={styles.card}>
      <Text variant="titleMedium">{t("Wydatki według kategorii sklepów")}</Text>
      <View style={styles.breakdown}>
        {total > 0 && <View style={styles.chart} accessible accessibilityLabel={`${t("Suma zakupów")} · ${money(total)}`}>
          <Svg width={120} height={120} viewBox="0 0 120 120">
            <Circle cx={60} cy={60} r={radius} fill="none" stroke={colors.track} strokeWidth={14} />
            {segments.filter(segment => segment.length > 0).map(segment => (
              <Circle key={segment.name} cx={60} cy={60} r={radius} fill="none" stroke={segment.color} strokeWidth={14}
                strokeDasharray={[segment.length, circumference]} strokeDashoffset={-segment.offset} rotation={-90} origin="60, 60" />
            ))}
          </Svg>
          <View style={styles.chartTotal} pointerEvents="none">
            <Text variant="labelLarge" numberOfLines={1} adjustsFontSizeToFit>{money(total)}</Text>
          </View>
        </View>}
        <View style={styles.legend}>
          {segments.map(segment => <View key={segment.name} style={styles.row}>
            <View style={[styles.dot, { backgroundColor: segment.color }]} />
            <Text style={styles.metric}>{t(segment.name)}</Text>
            <Text variant="labelLarge">{total > 0 ? percent.format(segment.fraction) : money(segment.amount)}</Text>
          </View>)}
        </View>
      </View>
    </View>}
    {productCategories.length > 0 && <View style={styles.card}>
      <Text variant="titleMedium">{t("Wydatki według kategorii produktów")}</Text>
      <Text variant="bodySmall" style={styles.meta}>{t("Ceny produktów przed korektami paragonów")}</Text>
      {productCategories.map(category => {
        const option = SHOPPING_PRODUCT_CATEGORIES.find(item => item.label === category.name);
        return <View key={category.name} style={styles.storeRow}>
          <MaterialCommunityIcons name={option?.icon ?? "tag-outline"} size={20} color={accent} />
          <Text style={styles.metric}>{t(category.name)}</Text>
          <Text variant="labelLarge">{money(category.amount)}</Text>
        </View>;
      })}
    </View>}
  </>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  statusRow: { flexWrap: "wrap", justifyContent: "space-between" },
  status: { flexDirection: "row", alignItems: "center", gap: 8, padding: 8, borderRadius: 10 },
  card: { padding: 14, gap: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.outline, backgroundColor: colors.panel },
  meta: { color: colors.muted },
  totals: { flexDirection: "row", gap: 12 },
  metric: { flex: 1 },
  budgetMetric: { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: colors.outline, paddingLeft: 12 },
  storeRow: { flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.divider, paddingTop: 10 },
  breakdown: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 },
  legend: { flexGrow: 1, flexBasis: 160, gap: 8 },
  chart: { alignSelf: "center", width: 120, height: 120, justifyContent: "center" },
  chartTotal: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", paddingHorizontal: 22 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
