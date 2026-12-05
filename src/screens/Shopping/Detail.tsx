import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { Button, Text } from "react-native-paper";
import ReceiptPreviewModal from "../../components/ReceiptPreviewModal";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import type { Receipt, Transaction } from "../../db/interfaces";
import { cartTotal, quantityScale, type ShoppingSession } from "../../db/shopping";
import type { AppColors } from "../../helpers/colors";
import { parsePickedDate } from "../../helpers/dates";
import { shoppingMoneyDigits, toShoppingMinor } from "../../helpers/shoppingMoney";
import { useMoney } from "../../helpers/useMoney";
import { useLanguage } from "../../i18n/language";
import { useTranslation } from "../../i18n/messages";

import { shoppingUnitLabel } from "./units";

type Props = {
  detail: ShoppingSession | undefined;
  detailEntry: Transaction | undefined;
  receipts: Receipt[];
};

const perforations = Array.from({ length: 18 }, (_, index) => index);

export default function Detail({ detail, detailEntry, receipts }: Props) {
  const { currency, formatMoney } = useMoney();
  const { accent, colors } = useAccent();
  const styles = useThemeStyles(createStyles);
  const { locale } = useLanguage();
  const t = useTranslation();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const scale = 10 ** shoppingMoneyDigits(currency);
  const money = (minor: number) => formatMoney(minor / scale);
  const quantity = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
  const total = detail ? cartTotal(detail.cart) : 0;
  const adjustment = detail && detailEntry ? toShoppingMinor(detailEntry.amount, currency) - total : 0;
  const linkedReceipts = detailEntry ? receipts.filter(item => item.entryId === detailEntry.id) : [];

  if (!detail && !detailEntry) return <Text>{t("Szczegóły zakupów są niedostępne.")}</Text>;

  const date = detailEntry?.date ?? detail?.day;
  const category = detailEntry?.category ?? detail?.category ?? "";

  return <>
    <View style={styles.paper}>
      <View style={styles.heading}>
        <View style={styles.icon}>
          <MaterialCommunityIcons name="receipt-text-outline" size={25} color={accent} />
        </View>
        <Text variant="headlineSmall" accessibilityRole="header" style={styles.store}>
          {detail?.store === "Inny sklep" ? t("Inny sklep") : detail?.store || detailEntry?.name || t(category)}
        </Text>
        <Text variant="bodySmall" style={styles.meta}>
          {[t(category), date && parsePickedDate(date).toLocaleDateString(locale)].filter(Boolean).join(" · ")}
        </Text>
      </View>
      {detail && detail.cart.length > 0 && <>
        <Separator style={styles.separator} mark={styles.dash} />
        <View style={styles.items}>
        {detail.cart.map(item => (
          <View key={item.id} style={styles.row}>
            <View style={styles.copy}>
              <Text variant="bodyMedium" style={styles.itemName}>{item.name}</Text>
              <Text variant="bodySmall" style={styles.meta}>{quantity.format(item.quantity / quantityScale)} {shoppingUnitLabel(item.unit, t)}</Text>
            </View>
            <Text variant="bodyMedium" style={styles.amount}>{money(item.total)}</Text>
          </View>
        ))}
        </View>
      </>}
      <Separator style={styles.separator} mark={styles.dash} />
      <View style={styles.totals}>
        {(adjustment !== 0 || !detailEntry) && detail && <View style={styles.row}>
          <Text style={styles.copy}>{t("Suma koszyka")}</Text>
          <Text style={styles.amount}>{money(total)}</Text>
        </View>}
        {adjustment !== 0 && <View style={styles.row}>
          <Text style={styles.copy}>{t("Korekta paragonu (+/−)")}</Text>
          <Text style={styles.amount}>{money(adjustment)}</Text>
        </View>}
        {detailEntry ? <View style={styles.row}>
          <Text variant="titleMedium" style={[styles.copy, styles.itemName]}>{t("Kwota końcowa")}</Text>
          <Text variant="headlineSmall" style={[styles.amount, styles.total, { color: accent }]}>
            {formatMoney(detailEntry.amount)}
          </Text>
        </View> : <Text variant="labelLarge" style={{ color: colors.negative }}>{t("Anulowano wydatek")}</Text>}
      </View>
      <View style={styles.perforation} pointerEvents="none" accessible={false}>
        {perforations.map(index => <View key={index} style={styles.hole} />)}
      </View>
    </View>
    {linkedReceipts.map(item => (
      <Button key={item.id} icon="receipt" mode="outlined" style={styles.button} onPress={() => setReceipt(item)}>
        {t("Paragon")}
      </Button>
    ))}
    <ReceiptPreviewModal receipt={receipt} onClose={() => setReceipt(null)} />
  </>;
}

function Separator({ style, mark }: { style: ViewStyle; mark: ViewStyle }) {
  return <View style={style} accessible={false} pointerEvents="none">
    {perforations.map(index => <View key={index} style={mark} />)}
  </View>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  paper: { position: "relative", padding: 18, paddingBottom: 24, borderRadius: 16, backgroundColor: colors.panel, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.outline },
  heading: { alignItems: "center", gap: 5, paddingBottom: 16 },
  icon: { width: 42, height: 42, borderRadius: 12, marginBottom: 4, backgroundColor: colors.neutralSurface, alignItems: "center", justifyContent: "center" },
  store: { textAlign: "center", fontFamily: "MontserratSemiBold" },
  meta: { color: colors.muted },
  separator: { flexDirection: "row", gap: 4 },
  dash: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.divider },
  items: { paddingVertical: 13, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  copy: { flex: 1 },
  itemName: { fontWeight: "600" },
  totals: { gap: 9, paddingTop: 13 },
  amount: { fontVariant: ["tabular-nums"], textAlign: "right" },
  total: { fontFamily: "MontserratSemiBold" },
  perforation: { position: "absolute", bottom: -5, left: 10, right: 10, height: 10, flexDirection: "row", justifyContent: "space-around" },
  hole: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.background },
  button: { borderRadius: 13 },
});
