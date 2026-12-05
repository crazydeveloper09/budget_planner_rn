import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import { ProgressBar, Text } from "react-native-paper";
import Svg, { Circle } from "react-native-svg";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import type { ShoppingListSummary } from "../../helpers/shoppingSummary";
import type { AppColors } from "../../helpers/colors";
import { shoppingMoneyDigits } from "../../helpers/shoppingMoney";
import { useMoney } from "../../helpers/useMoney";
import { useLanguage } from "../../i18n/language";
import { useTranslation } from "../../i18n/messages";

const ringLength = 2 * Math.PI * 12;

export default function ListSummary({ summary, budget, projection, walletShortfall }: {
  summary: ShoppingListSummary;
  budget: number | null;
  projection: number;
  walletShortfall: boolean;
}) {
  const { accent, colors } = useAccent();
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { locale } = useLanguage();
  const { currency, formatMoney } = useMoney();
  const scale = 10 ** shoppingMoneyDigits(currency);
  const remaining = budget === null ? null : budget - summary.total;
  const budgetRatio = budget && budget > 0 ? summary.total / budget : null;
  const productRatio = summary.itemCount ? summary.complete / summary.itemCount : 0;
  const limitColor = projection < 0 ? colors.negative : colors.text;
  const progress = t("Skompletowane produkty: {count} z {total}", { count: summary.complete, total: summary.itemCount });

  return <View style={styles.summary}>
    <View style={styles.row}>
      {budget !== null && <View style={[styles.metric, styles.divider]}>
        <MaterialCommunityIcons name="cash-multiple" size={23} color={accent} />
        <View style={styles.copy}>
          <Text variant="bodySmall" style={styles.meta}>{t("Budżet listy")}</Text>
          <Text variant="titleLarge" style={styles.value}>{formatMoney(budget / scale)}</Text>
        </View>
      </View>}
      <View style={styles.metric}>
        <MaterialCommunityIcons name="cart-outline" size={23} color={accent} />
        <View style={styles.copy}>
          <Text variant="bodySmall" style={styles.meta}>{t(summary.hasPending ? "Wydano i w koszykach" : "Wydano")}</Text>
          <Text variant="titleLarge" style={styles.value}>{formatMoney(summary.total / scale)}</Text>
        </View>
      </View>
    </View>
    {budgetRatio !== null && <View style={styles.row}>
      <View style={styles.copy}>
        <ProgressBar progress={Math.min(1, budgetRatio)} color={remaining !== null && remaining < 0 ? colors.negative : accent}
          style={styles.progress} accessibilityLabel={t("Wykorzystanie budżetu")} />
      </View>
      <Text variant="labelLarge">{new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(budgetRatio)}</Text>
    </View>}
    <View style={styles.row}>
      <View style={[styles.metric, styles.divider]}>
        <MaterialCommunityIcons name="bullseye-arrow" size={22} color={accent} />
        <View style={styles.copy}>
          <Text variant="bodySmall" style={styles.meta}>{t("Dzienny limit (szac.)")}</Text>
          <Text variant="titleMedium" style={[styles.value, { color: limitColor }]}>{formatMoney(projection / scale)}</Text>
        </View>
      </View>
      <View style={styles.metric} accessible accessibilityLabel={progress}>
        <MaterialCommunityIcons name="shopping-outline" size={22} color={accent} />
        <View style={styles.copy}>
          <Text variant="bodySmall" style={styles.meta}>{t("Produkty")}</Text>
          <Text variant="titleMedium" style={styles.value}>{summary.complete} / {summary.itemCount}</Text>
        </View>
        <Svg width={30} height={30} viewBox="0 0 30 30">
          <Circle cx={15} cy={15} r={12} stroke={colors.track} strokeWidth={4} fill="none" />
          {productRatio > 0 && <Circle cx={15} cy={15} r={12} stroke={accent} strokeWidth={4} fill="none"
            strokeDasharray={[ringLength * productRatio, ringLength]} rotation={-90} origin="15, 15" />}
        </Svg>
      </View>
    </View>
    {walletShortfall && <Text variant="bodySmall" style={{ color: colors.negative }}>
      {t("Zakupy przekroczą dostępne środki")}
    </Text>}
  </View>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  summary: { padding: 14, gap: 12, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.outline, backgroundColor: colors.panel },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  metric: { flex: 1, flexDirection: "row", alignItems: "center", gap: 7 },
  divider: { borderRightWidth: StyleSheet.hairlineWidth, borderColor: colors.divider, paddingRight: 8 },
  copy: { flex: 1 },
  meta: { color: colors.muted },
  value: { fontWeight: "700" },
  progress: { height: 8, borderRadius: 8, backgroundColor: colors.track },
});
