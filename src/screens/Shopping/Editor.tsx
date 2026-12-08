import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import DateTimePickerModal from "react-native-modal-datetime-picker";
import { Button, IconButton, Text, TextInput } from "react-native-paper";
import ExpenseNameInput from "../../components/ExpenseNameInput";
import CategoryPicker, { CategoryTiles } from "../../components/CategoryPicker";
import OwnerPicker from "../../components/OwnerPicker";
import ReceiptAttach from "../../components/ReceiptAttach";
import { useProfile } from "../../contexts/ProfileContext";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import type { Transaction } from "../../db/interfaces";
import { cartTotal, parseScaled, quantityScale, type ShoppingItem, type ShoppingSession } from "../../db/shopping";
import { SHOPPING_PRODUCT_CATEGORIES } from "../../helpers/categories";
import type { AppColors } from "../../helpers/colors";
import { parsePickedDate, toIsoDate } from "../../helpers/dates";
import { shoppingMoneyDigits } from "../../helpers/shoppingMoney";
import { useMoney } from "../../helpers/useMoney";
import { useLanguage } from "../../i18n/language";
import { useTranslation } from "../../i18n/messages";

import { defaultShoppingUnit, shoppingUnitLabel } from "./units";

export type EditorState =
  | { kind: "list"; name: string; date: string; budget: string }
  | { kind: "item"; id?: string; name: string; quantity: string; unit: string; estimate: string; notes: string; productCategory?: string }
  | { kind: "price"; item: ShoppingItem; quantity: string; price: string; shopName: string; shopCategory: string; sessionId?: string }
  | { kind: "checkout"; carts: CheckoutCart[]; date: string; payer: number | null; owner: number | null };

export type CheckoutCart = { sessionId: string; adjustment: string; receipts: string[]; existingEntryId?: number };


type Props = {
  editor: EditorState;
  setEditor: (editor: EditorState | null) => void;
  isEditingList: boolean;
  busy: boolean;
  onSave: () => void;
  onRemoveCartItem: (id: string) => void;
  open: ShoppingSession | undefined;
  checkoutSessions: ShoppingSession[];
  entries: Transaction[];
  cartCost: number;
  adjustedCart: number;
  projection: number;
  walletShortfall: boolean;
  overListBudget: boolean;
};

export default function Editor({
  editor, setEditor, isEditingList, busy, onSave, onRemoveCartItem, open, checkoutSessions, entries,
  cartCost, adjustedCart, projection, walletShortfall, overListBudget,
}: Props) {
  const { profile, members } = useProfile();
  const { currency, formatMoney } = useMoney();
  const digits = shoppingMoneyDigits(currency);
  const scale = 10 ** digits;
  const money = (minor: number) => formatMoney(minor / scale);
  const { colors, accent, accentFill, surfaces, isDark } = useAccent();
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { locale } = useLanguage();
  const quantity = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
  const [plannedDateOpen, setPlannedDateOpen] = useState(false);
  const field = (label: string, value: string, onChangeText: (value: string) => void, decimal = false) => (
    <TextInput mode="outlined" style={styles.input} label={t(label)} value={value} onChangeText={onChangeText}
      outlineColor={colors.outline} activeOutlineColor={accent} keyboardType={decimal ? "decimal-pad" : "default"} editable={!busy} />
  );

  let body;
  let title: string;
  let primary = "Zapisz";
  switch (editor.kind) {
    case "list":
      title = isEditingList ? "Edytuj listę" : "Nowa lista";
      body = <>
        {field("Nazwa listy", editor.name, name => setEditor({ ...editor, name }))}
        <View style={styles.dateRow}>
          <Button style={styles.dateButton} mode="outlined" icon="calendar" disabled={busy}
            onPress={() => setPlannedDateOpen(true)}>
            {t("Planowana data")}{editor.date ? ` · ${parsePickedDate(editor.date).toLocaleDateString(locale)}` : ""}
          </Button>
          {editor.date ? <IconButton icon="close" accessibilityLabel={t("Wyczyść datę")} disabled={busy}
            onPress={() => setEditor({ ...editor, date: "" })} /> : null}
        </View>
        {field("Budżet listy", editor.budget, budget => setEditor({ ...editor, budget }), true)}
      </>;
      break;
    case "item":
      title = editor.id ? "Edytuj produkt" : "Dodaj produkt";
      body = <>
        {field("Nazwa produktu", editor.name, name => setEditor({ ...editor, name }))}
        {field("Ilość", editor.quantity, quantity => setEditor({ ...editor, quantity }), true)}
        {field("Jednostka", shoppingUnitLabel(editor.unit, t), unit => setEditor({ ...editor, unit: unit.trim() === t(defaultShoppingUnit) ? defaultShoppingUnit : unit }))}
        {field("Szacunkowa kwota", editor.estimate, estimate => setEditor({ ...editor, estimate }), true)}
        {field("Notatka", editor.notes, notes => setEditor({ ...editor, notes }))}
        <CategoryTiles label="Kategoria produktu" categories={SHOPPING_PRODUCT_CATEGORIES} value={editor.productCategory ?? "Inne"}
          onChange={productCategory => setEditor({ ...editor, productCategory })} />
      </>;
      break;
    case "price":
      title = editor.item.name;
      primary = "Zapisz i odhacz";
      body = <>
        {field("Rzeczywista ilość", editor.quantity, quantity => setEditor({ ...editor, quantity }), true)}
        {field("Końcowa cena produktu", editor.price, price => setEditor({ ...editor, price }), true)}
        {!editor.sessionId && <>
          <ExpenseNameInput profileId={profile?.id} value={editor.shopName} category={editor.shopCategory}
            label="Nazwa sklepu" disabled={busy}
            onChange={shopName => setEditor({ ...editor, shopName, shopCategory: "" })}
            onSuggest={shop => setEditor({ ...editor, shopName: shop.name, shopCategory: shop.category })} />
          {Boolean(editor.shopName.trim()) && <CategoryPicker type="expense" value={editor.shopCategory}
            onChange={shopCategory => setEditor({ ...editor, shopCategory })} />}
        </>}
        {editor.sessionId && open && <Text>{t(open.store)} · {t(open.category)}</Text>}
        {editor.sessionId && <Button
          onPress={() => onRemoveCartItem(editor.item.id)}>{t("Usuń z koszyka")}</Button>}
      </>;
      break;
    case "checkout": {
      const updateCart = (next: CheckoutCart) => setEditor({
        ...editor, carts: editor.carts.map(cart => cart.sessionId === next.sessionId ? next : cart),
      });
      title = "Zakończ zakupy";
      primary = editor.carts.length > 1 ? "Zapisz wydatki" : "Zapisz wydatek";
      body = <>
        {editor.carts.map(cart => {
          const session = checkoutSessions.find(item => item.id === cart.sessionId);
          if (!session) return null;
          const total = cartTotal(session.cart) + (parseScaled(cart.adjustment, digits) ?? 0);
          const matches = entries.filter(entry => entry.type === "expense" && !entry.regular && !entry.loanPaymentKey
            && !entry.recurringKey && !entry.shoppingSessionId && entry.date === editor.date.trim()
            && entry.amount === total / scale && entry.category === session.category &&
            !editor.carts.some(other => other.sessionId !== cart.sessionId && other.existingEntryId === entry.id));
          return <View key={session.id} style={styles.storeCard}>
            <Text variant="titleMedium">{t(session.store)} · {money(total)}</Text>
            <Text>{t(session.category)}</Text>
            {session.cart.map(item => <Text key={item.id}>{item.name} · {quantity.format(item.quantity / quantityScale)} {shoppingUnitLabel(item.unit, t)} · {money(item.total)}</Text>)}
            {field("Korekta paragonu (+/−)", cart.adjustment, adjustment => updateCart({ ...cart, adjustment, existingEntryId: undefined }))}
            {matches.map(entry => <Button key={entry.id} style={styles.button}
              mode={entry.id === cart.existingEntryId ? "contained-tonal" : "outlined"}
              onPress={() => updateCart({ ...cart, existingEntryId: entry.id === cart.existingEntryId ? undefined : entry.id })}>
              {t(entry.id === cart.existingEntryId ? "Powiązany wydatek" : "Powiąż istniejący wydatek")} · {entry.name || t(entry.category)}
            </Button>)}
            <ReceiptAttach uris={cart.receipts} onChange={receipts => updateCart({ ...cart, receipts })} />
          </View>;
        })}
        {field("Data zakupu (RRRR-MM-DD)", editor.date, date => setEditor({
          ...editor, date, carts: editor.carts.map(cart => ({ ...cart, existingEntryId: undefined })),
        }))}
        <Text>{t("Suma koszyka")} · {money(cartCost)}</Text>
        <Text variant="titleMedium">{t("Kwota końcowa")} · {money(adjustedCart)}</Text>
        <Text style={{ color: projection < 0 ? colors.negative : accent }}>{t("Przewidywany limit dzienny")} · {money(projection)}</Text>
        {walletShortfall && <Text style={{ color: colors.negative }}>{t("Zakupy przekroczą dostępne środki")}</Text>}
        {overListBudget && <Text style={{ color: colors.negative }}>{t("Przekroczono budżet listy")}</Text>}
        {profile?.accountType === "family" && editor.carts.some(cart => cart.existingEntryId === undefined) && <>
          <OwnerPicker members={members} value={editor.owner} onChange={owner => setEditor({ ...editor, owner })} />
          <OwnerPicker members={members} purpose="payer" value={editor.payer} onChange={payer => setEditor({ ...editor, payer })} />
        </>}
      </>;
      if (editor.carts.length === 1 && editor.carts[0].existingEntryId !== undefined) primary = "Potwierdź powiązanie";
      break;
    }
  }
  const tallForm = editor.kind === "checkout" || editor.kind === "price";
  return <Modal transparent animationType="slide" onRequestClose={() => { if (!busy) setEditor(null); }}>
    <SafeAreaView style={styles.backdrop}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={[styles.sheet, tallForm && styles.tallSheet]} accessibilityViewIsModal>
          <ScrollView
            key={editor.kind}
            style={tallForm ? styles.tallScroll : styles.scroll}
            contentContainerStyle={styles.fields}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            directionalLockEnabled
            showsVerticalScrollIndicator
          >
            <Text variant="headlineSmall">{editor.kind === "price" ? title : t(title)}</Text>
            {body}
          </ScrollView>
          <View style={[styles.actions, { borderTopColor: surfaces.border }]}>
            <Button mode="outlined" style={[styles.action, { borderColor: surfaces.border }]}
              contentStyle={styles.actionContent} disabled={busy} textColor={accent}
              onPress={() => setEditor(null)}>{t("Anuluj")}</Button>
            <Button mode="contained" icon="check" style={styles.action} contentStyle={styles.actionContent}
              buttonColor={accentFill} textColor="#fff" loading={busy}
              disabled={busy || (editor.kind === "checkout" && profile?.accountType === "family"
                && editor.carts.some(cart => cart.existingEntryId === undefined) && !members.some(member => member.role === "family" && member.id === editor.payer))}
              onPress={onSave}>{t(primary)}</Button>
          </View>
          {editor.kind === "list" && <DateTimePickerModal
            isVisible={plannedDateOpen}
            mode="date"
            themeVariant={isDark ? "dark" : "light"}
            date={editor.date ? parsePickedDate(editor.date) : new Date()}
            locale={locale}
            confirmTextIOS={t("Wybierz")}
            cancelTextIOS={t("Anuluj")}
            onCancel={() => setPlannedDateOpen(false)}
            onConfirm={date => {
              setPlannedDateOpen(false);
              setEditor({ ...editor, date: toIsoDate(date) });
            }}
          />}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  storeCard: { padding: 12, gap: 6, borderWidth: 1, borderColor: colors.outline, borderRadius: 14, backgroundColor: colors.neutralSurface },
  button: { borderRadius: 13 },
  action: { flex: 1, borderRadius: 13 },
  actions: { flexShrink: 0, flexDirection: "row", gap: 10, borderTopWidth: 1, padding: 14 },
  actionContent: { minHeight: 46 },
  input: { backgroundColor: colors.input },
  dateRow: { flexDirection: "row", alignItems: "center" },
  dateButton: { flex: 1, borderRadius: 13 },
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  overlay: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, paddingVertical: 12 },
  sheet: { width: "100%", maxWidth: 500, maxHeight: "90%", backgroundColor: colors.panel, borderRadius: 26, elevation: 16, shadowColor: "#1c1024", shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.24, shadowRadius: 30 },
  tallSheet: { height: "90%" },
  scroll: { flexGrow: 0, flexShrink: 1 },
  tallScroll: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 0 },
  fields: { padding: 18, paddingBottom: 14, gap: 10 },
});
