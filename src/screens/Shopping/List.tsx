import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Button, IconButton, Text } from "react-native-paper";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import {
  archiveShoppingList, cancelListShopping, deleteShoppingList, cartTotal, changeShoppingItems, purchasedQuantity, quantityScale,
  type ShoppingItem,
  type ShoppingList, type ShoppingSession,
} from "../../db/shopping";
import type { AppColors } from "../../helpers/colors";
import { shoppingMoneyDigits } from "../../helpers/shoppingMoney";
import { useMoney } from "../../helpers/useMoney";
import { useTranslation } from "../../i18n/messages";
import type { ShoppingListSummary } from "../../helpers/shoppingSummary";
import { useLanguage } from "../../i18n/language";
import { defaultShoppingUnit, shoppingUnitLabel } from "./units";
import ListSummary from "./ListSummary";
import type { EditorState } from "./Editor";

type Props = {
  userId: number;
  list: ShoppingList;
  sessions: ShoppingSession[];
  summary: ShoppingListSummary;
  busy: boolean;
  setEditor: (editor: EditorState) => void;
  onCheckout: (sessionIds: string[]) => void;
  confirm: (message: string, action: () => Promise<void>) => void;
  projection: number;
  walletShortfall: boolean;
  children: ReactNode;
};

const valueText = (value: number | null, scale: number) => value === null ? "" : String(value / scale);

export default function List({
  userId, list, sessions, summary, busy, setEditor, onCheckout, confirm, projection, walletShortfall, children,
}: Props) {
  const t = useTranslation();
  const { locale } = useLanguage();
  const quantity = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
  const { accent, accentFill, colors, surfaces } = useAccent();
  const styles = useThemeStyles(createStyles);
  const { currency, formatMoney } = useMoney();
  const scale = 10 ** shoppingMoneyDigits(currency);
  const money = (minor: number) => formatMoney(minor / scale);
  const openCarts = sessions.filter(session => session.status === "in_progress" && session.cart.length > 0);
  const pendingItems = new Map(openCarts.flatMap(session => session.cart.map(item => [item.id, item] as const)));
  const [filter, setFilter] = useState<"all" | "missing" | "purchased">("all");
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const canEdit = list.status === "active";
  const cartCost = openCarts.reduce((sum, session) => sum + cartTotal(session.cart), 0);

  const missingItems = list.items.filter(item =>
    purchasedQuantity(sessions, item.id) + (pendingItems.get(item.id)?.quantity ?? 0) < item.quantity);
  const purchasedItems = list.items.filter(item => !pendingItems.has(item.id) && purchasedQuantity(sessions, item.id) >= item.quantity);
  const budgetRemaining = list.budget_minor === null ? null : list.budget_minor - summary.total;

  function sectionHeader(id: string, label: string, count: number, icon: "basket-outline" | "storefront-outline" | "check-circle-outline", purchased = false) {
    const expanded = !collapsed.has(id);
    return <Pressable style={[styles.sectionHeader, { backgroundColor: purchased ? colors.positiveSurface : surfaces.surface }]}
      accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setCollapsed(current => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      })}>
      <MaterialCommunityIcons name={icon} size={22} color={purchased ? colors.positive : accent} />
      <Text variant="titleMedium" style={styles.sectionTitle}>{label} ({count})</Text>
      <MaterialCommunityIcons name={expanded ? "chevron-up" : "chevron-down"} size={20} color={accent} />
    </Pressable>;
  }

  function renderItem(item: ShoppingItem) {
    const pending = pendingItems.get(item.id);
    const remaining = item.quantity - purchasedQuantity(sessions, item.id) - (pending?.quantity ?? 0);
    const editable = canEdit && !pending;
    const session = pending ? openCarts.find(cart => cart.cart.some(line => line.id === item.id)) : undefined;
    return <View style={[styles.productRow, styles.row]} key={item.id}>
      {canEdit && remaining > 0 && <IconButton icon="checkbox-blank-outline" accessibilityLabel={`${t("Odhacz")} ${item.name}`}
        onPress={() => setEditor({ kind: "price", item, sessionId: session?.id, quantity: valueText(pending?.quantity ?? remaining, quantityScale), price: pending ? valueText(pending.total, scale) : "", shopName: item.shop?.name ?? "", shopCategory: item.shop?.category ?? "" })} />}
      <View style={styles.grow}>
        <Text variant="titleSmall">{item.name}</Text>
        {item.productCategory && <Text variant="bodySmall" style={styles.meta}>{t(item.productCategory)}</Text>}
        {Boolean(item.notes) && <Text variant="bodySmall" style={styles.meta}>{item.notes}</Text>}
      </View>
      <View style={styles.quantity}>
        <Text variant="bodyMedium">{remaining > 0 ? `${quantity.format(remaining / quantityScale)} ${shoppingUnitLabel(item.unit, t)}` : t("Kupiono")}</Text>
        {item.estimate !== null && <Text variant="bodySmall" style={styles.meta}>{money(item.estimate)}</Text>}
      </View>
      {editable && <View style={styles.row}>
        <IconButton icon="pencil-outline" size={19} style={styles.itemAction} iconColor={accent} disabled={busy}
          accessibilityLabel={`${t("Edytuj produkt")} · ${item.name}`}
          onPress={() => setEditor({ ...item, kind: "item", quantity: valueText(item.quantity, quantityScale), estimate: valueText(item.estimate, scale) })} />
        <IconButton icon="delete-outline" size={19} style={styles.itemAction} iconColor={colors.muted} disabled={busy}
          accessibilityLabel={`${t("Usuń produkt")} · ${item.name}`}
          onPress={() => confirm("Usunąć produkt?", () => changeShoppingItems(userId, list.id, items => items.filter(old => old.id !== item.id)))} />
      </View>}
    </View>;
  }

  return <>
    <ListSummary summary={summary} budget={list.budget_minor} projection={projection} walletShortfall={openCarts.length > 0 && walletShortfall} />
    {canEdit && <Button icon="plus" mode="contained-tonal" textColor={accent} buttonColor={surfaces.surface} style={styles.addButton} contentStyle={styles.buttonContent} labelStyle={styles.addLabel} disabled={busy}
      onPress={() => setEditor({ kind: "item", name: "", quantity: "1", unit: defaultShoppingUnit, estimate: "", notes: "" })}>
      {t("Dodaj produkt")}
    </Button>}
    <View style={[styles.filters, { backgroundColor: surfaces.surface }]} accessibilityRole="tablist">
      {([
        ["all", "Wszystkie", summary.itemCount],
        ["missing", "Do kupienia", missingItems.length],
        ["purchased", "Kupione", summary.complete],
      ] as const).map(([id, label, count]) => <Pressable key={id} accessibilityRole="tab"
        accessibilityState={{ selected: filter === id }} onPress={() => setFilter(id)}
        style={[styles.filter, { backgroundColor: filter === id ? accentFill : "transparent" }]}>
        <Text variant="labelMedium" style={filter === id ? { color: "#fff" } : undefined}>{t(label)} ({count})</Text>
      </Pressable>)}
    </View>
    {filter !== "purchased" && (missingItems.length > 0 || openCarts.length > 0) && <View style={styles.section}>
      {sectionHeader("missing", t("Brakujące"), missingItems.length, "basket-outline")}
      {!collapsed.has("missing") && (missingItems.length ? missingItems.map(renderItem) :
        <Text variant="bodySmall" style={[styles.meta, styles.empty]}>{t("Wszystkie produkty odhaczone")}</Text>)}
    </View>}
    {filter !== "missing" && purchasedItems.length > 0 && <View style={styles.section}>
      {sectionHeader("purchased", t("Kupiono"), purchasedItems.length, "check-circle-outline", true)}
      {!collapsed.has("purchased") && purchasedItems.map(renderItem)}
    </View>}
    {filter !== "missing" && openCarts.map(session => {
      const shownItems = filter === "purchased"
        ? session.cart.filter(line => !missingItems.some(item => item.id === line.id))
        : session.cart;
      if (!shownItems.length) return null;
      return <View key={session.id} style={styles.section}>
        {sectionHeader(session.id, t(session.store), shownItems.length, "storefront-outline", true)}
        {!collapsed.has(session.id) && <View>
        {shownItems.map(line => {
          const item = list.items.find(item => item.id === line.id);
          const remaining = item ? item.quantity - purchasedQuantity(sessions, item.id) - line.quantity : 0;
          return <View key={line.id} style={[styles.productRow, styles.row]}>
            <IconButton icon="checkbox-marked" iconColor={colors.positive} accessibilityLabel={`${t("Edytuj produkt")} ${line.name}`}
              onPress={() => item && setEditor({ kind: "price", item, sessionId: session.id,
                quantity: valueText(line.quantity, quantityScale), price: valueText(line.total, scale), shopName: "", shopCategory: "" })} />
            <View style={styles.grow}>
              <Text variant="titleSmall">{line.name}</Text>
              {remaining > 0 && <Text variant="bodySmall" style={styles.meta}>{t("Pozostała ilość")} · {quantity.format(remaining / quantityScale)} {shoppingUnitLabel(line.unit, t)}</Text>}
            </View>
            <View style={styles.quantity}>
              <Text variant="bodyMedium">{quantity.format(line.quantity / quantityScale)} {shoppingUnitLabel(line.unit, t)}</Text>
              <Text variant="labelLarge">{money(line.total)}</Text>
            </View>
    
      </View>;
      })}
      </View>}
      <View style={[styles.subtotal, { backgroundColor: colors.positiveSurface }]}>
        <MaterialCommunityIcons name="cart-outline" size={17} color={colors.positive} />
        <Text variant="bodyMedium" style={styles.grow}>{t("Suma sklepu")}</Text>
        <Text variant="titleSmall">{money(cartTotal(session.cart))}</Text>
      </View>
      </View>;
    })}
    {openCarts.length > 0 && <View style={styles.checkoutActions}>
      <View style={styles.totalCard}>
        <View style={styles.totalRow}>
          <MaterialCommunityIcons name="cart-outline" size={25} color={accent} />
          <Text variant="titleMedium" style={styles.grow}>{t("Suma zakupów")}</Text>
          <Text variant="titleLarge" style={styles.totalValue}>{money(cartCost)}</Text>
        </View>
        {budgetRemaining !== null && <View style={[styles.budgetNote, { backgroundColor: budgetRemaining < 0 ? colors.negativeSurface : colors.positiveSurface }]}>
          <MaterialCommunityIcons name="piggy-bank-outline" size={19} color={budgetRemaining < 0 ? colors.negative : colors.positive} />
          <Text variant="labelMedium" style={styles.grow}>{t(budgetRemaining < 0 ? "Przekroczono budżet listy" : "W ramach budżetu")}</Text>
          <Text variant="labelLarge" style={{ color: budgetRemaining < 0 ? colors.negative : colors.positive }}>
            {money(Math.abs(budgetRemaining))}
          </Text>
        </View>}
      </View>
      <Button style={styles.button} contentStyle={styles.buttonContent} icon="check" buttonColor={accentFill} textColor="#fff" mode="contained" disabled={busy}
        onPress={() => onCheckout(openCarts.map(session => session.id))}>{t("Zakończ zakupy")}</Button>
      <Button style={styles.button} contentStyle={styles.buttonContent} icon="delete-outline" textColor={accent} mode="outlined" disabled={busy}
        onPress={() => confirm("Anulować bieżące zakupy?", () => cancelListShopping(userId, list.id))}>
        {t("Anuluj zakupy")}
      </Button>
    </View>}
    {canEdit && openCarts.length === 0 &&
      <Button style={styles.button} mode="outlined" onPress={() => confirm("Zamknąć listę zakupów?", () => archiveShoppingList(userId, list.id))}>{t("Zamknij listę")}</Button>}
    {canEdit && <Button style={styles.button} textColor={colors.negative} icon="delete-outline" disabled={busy}
      onPress={() => confirm("Usunąć listę i jej otwarte koszyki?", () => deleteShoppingList(userId, list.id))}>
      {t("Usuń listę")}
    </Button>}
    {children}
  </>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  checkoutActions: { gap: 8 },
  button: { borderRadius: 13 },
  addButton: { borderRadius: 13 },
  buttonContent: { minHeight: 44 },
  addLabel: { fontSize: 17, lineHeight: 23, fontFamily: "MontserratSemiBold" },
  itemAction: { margin: 0, width: 38, height: 44 },
  filters: { flexDirection: "row", gap: 6, padding: 4, borderRadius: 14 },
  filter: { flex: 1, minHeight: 40, justifyContent: "center", alignItems: "center", borderRadius: 10, paddingHorizontal: 3 },
  section: { borderRadius: 14, overflow: "hidden", backgroundColor: colors.panel, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.divider },
  sectionHeader: { flexDirection: "row", alignItems: "center", minHeight: 43, paddingHorizontal: 12, gap: 8 },
  sectionTitle: { flex: 1, fontWeight: "700" },
  empty: { padding: 12 },
  subtotal: { flexDirection: "row", alignItems: "center", margin: 8, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 12, gap: 6 },
  totalCard: { backgroundColor: colors.panel, borderRadius: 15, padding: 12, gap: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.divider },
  totalRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  totalValue: { fontWeight: "700" },
  budgetNote: { flexDirection: "row", alignItems: "center", gap: 6, padding: 8, borderRadius: 10 },
  productRow: { minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.divider, paddingRight: 8, gap: 4 },
  quantity: { alignItems: "flex-end", marginLeft: 8 },
  meta: { color: colors.muted },
  row: { flexDirection: "row", alignItems: "center" },
  grow: { flex: 1 },
});
