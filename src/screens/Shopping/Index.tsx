import { useHeaderHeight } from "@react-navigation/elements";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { randomUUID } from "expo-crypto";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActivityIndicator } from "react-native-paper";
import { useFinance } from "../../contexts/FinanceContext";
import { useAuth } from "../../contexts/AuthContext";
import { boundProfileId } from "../../auth/profileSession";
import { sessionSignal } from "../../api/client";
import { syncShoppingLists } from "../../sync/shopping";
import { useProfile } from "../../contexts/ProfileContext";
import { useThemeStyles } from "../../contexts/ThemeContext";
import {
  cartTotal, changeShoppingItems, checkShoppingItem, parseScaled,
  readShopping, saveShoppingList, setShoppingCartItem,
} from "../../db/shopping";
import type { AppColors } from "../../helpers/colors";
import { dailyLimitAmount, leftoverOnDay } from "../../helpers/dailyLeftover";
import { parsePickedDate, toIsoDate } from "../../helpers/dates";
import { summarizeShoppingList } from "../../helpers/shoppingSummary";
import { shoppingMoneyDigits, toShoppingMinor } from "../../helpers/shoppingMoney";
import { useKeyboardVisible } from "../../helpers/useKeyboardVisible";
import { remainingAfterDay } from "../../helpers/wallet";
import { useLanguage } from "../../i18n/language";
import { hasTranslation, useTranslation } from "../../i18n/messages";
import CompletedSummary from "./CompletedSummary";
import HeaderAction from "../../navigators/HeaderAction";
import Detail from "./Detail";
import Editor, { type EditorState } from "./Editor";
import History, { type HistoryFilters } from "./History";
import List from "./List";
import Lists from "./Lists";

export type ShoppingRoute = { sessionId?: string } | undefined;
type Props = NativeStackScreenProps<{ "Shopping Lists": ShoppingRoute }, "Shopping Lists">;
type Data = Awaited<ReturnType<typeof readShopping>>;

const emptyData: Data = { lists: [], sessions: [] };
const emptyList = { kind: "list", name: "", date: "", budget: "" } as const;

export default function ShoppingScreen({ route, navigation }: Props) {
  const { profile } = useProfile();
  if (!profile) return null;
  return <ShoppingModule key={JSON.stringify([profile.id, profile.currency])} route={route} navigation={navigation} />;
}

function ShoppingModule({ route, navigation }: Props) {
  const { profile, members, ledgerStamp } = useProfile();
  const { household } = useAuth();
  const userId = profile!.id;
  const currency = profile!.currency;
  const digits = shoppingMoneyDigits(currency);
  const { entries, receipts, recordShopping, addReceiptsToEntry } = useFinance();
  const styles = useThemeStyles(createStyles);
  const headerHeight = useHeaderHeight();
  const { bottom } = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  const t = useTranslation();
  const { locale } = useLanguage();
  const [data, setData] = useState(emptyData);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState("active");
  const [listId, setListId] = useState<string | null>(null);
  const [historyListId, setHistoryListId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [historyFilters, setHistoryFilters] = useState<HistoryFilters>({ store: "", date: "" });
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  const reload = useCallback(async () => {
    setData(await readShopping(userId, currency));
    setReady(true);
  }, [userId, currency]);

  const sync = useCallback(async () => {
    if (household && boundProfileId() === userId && household.accountType === profile?.accountType) {
      await syncShoppingLists(userId, household.id, sessionSignal());
    }
  }, [household, profile?.accountType, userId]);

  useFocusEffect(useCallback(() => {
    void reload().catch(() => Alert.alert(t("Nie udało się wczytać list zakupów")));
    if (route.params?.sessionId) {
      setDetailId(route.params.sessionId);
      setHistoryListId(null);
      setListId(null);
      navigation.setParams({ sessionId: undefined });
    }
  }, [ledgerStamp, navigation, reload, route.params?.sessionId, t]));

  const ledger = useMemo(() => new Map(entries.flatMap(entry =>
    entry.shoppingSessionId ? [[entry.shoppingSessionId, entry] as const] : []
  )), [entries]);
  const list = data.lists.find(item => item.id === listId);
  const sessions = data.sessions.filter(item => item.list_id === listId);
  const historyList = data.lists.find(item => item.id === historyListId);
  const summaryList = historyList ?? (list && list.status !== "active" ? list : undefined);
  const summarySessions = historyList ? data.sessions.filter(item => item.list_id === historyList.id) : sessions;
  const checkout = editor?.kind === "checkout" ? editor : undefined;
  const checkoutIds = new Set(checkout?.carts.map(cart => cart.sessionId));
  const checkoutSessions = sessions.filter(session => checkoutIds.has(session.id));
  const priceSessionId = editor?.kind === "price" ? editor.sessionId : undefined;
  const open = sessions.find(item => item.id === priceSessionId && item.status === "in_progress");
  const detail = data.sessions.find(item => item.id === detailId);
  const detailEntry = ledger.get(detailId ?? "");
  const summary = list ? summarizeShoppingList(list, sessions, ledger) : undefined;
  const cartCost = checkoutSessions.reduce((total, session) => total + cartTotal(session.cart), 0);
  const adjustment = checkout?.carts.reduce((total, cart) => total + (parseScaled(cart.adjustment, digits) ?? 0), 0) ?? 0;
  const adjustedCart = cartCost + adjustment;
  const projectionDay = checkout?.date ?? toIsoDate(new Date());
  const pending = data.sessions.reduce((sum, item) => item.status === "in_progress" && item.day === projectionDay && !checkoutIds.has(item.id)
    ? sum + cartTotal(item.cart) : sum, 0);
  const linkedCost = checkoutSessions.reduce((sum, session) => {
    const cart = checkout?.carts.find(item => item.sessionId === session.id);
    return cart?.existingEntryId === undefined ? sum : sum + cartTotal(session.cart) + (parseScaled(cart.adjustment, digits) ?? 0);
  }, 0);
  const dailyLeft = toShoppingMinor(leftoverOnDay(entries.filter(entry => entry.date === projectionDay), dailyLimitAmount(profile, members)), currency);
  const unrecordedCart = adjustedCart - linkedCost;
  const projection = dailyLeft - pending - unrecordedCart;
  const wallet = remainingAfterDay(profile, entries, projectionDay);
  const walletShortfall = wallet !== null && toShoppingMinor(wallet, currency) - pending - unrecordedCart < 0;

  async function run(task: () => Promise<void>, close = true) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await task();
      if (close) setEditor(null);
      await reload();
      void sync().then(reload).catch(() => undefined);
    } catch (error) {
      Alert.alert(t(error instanceof Error && hasTranslation(error.message) ? error.message : "Nie udało się zapisać"));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function confirm(message: string, action: () => Promise<void>) {
    Alert.alert(t(message), undefined, [
      { text: t("Anuluj"), style: "cancel" },
      { text: t("Potwierdź"), style: "destructive", onPress: () => void run(action) },
    ]);
  }

  function openCheckout(sessionIds: string[]) {
    if (!sessionIds.length) return;
    setEditor({
      kind: "checkout", date: toIsoDate(new Date()), owner: null, payer: null,
      carts: sessionIds.map(sessionId => ({ sessionId, adjustment: "", receipts: [] })),
    });
  }

  function save() {
    if (!editor) return;
    if (editor.kind === "price") {
      const quantity = parseScaled(editor.quantity, 3);
      const price = parseScaled(editor.price, digits);
      if (!list || quantity === null || price === null || quantity <= 0 || price < 0) {
        Alert.alert(t("Sprawdź ilość i cenę."));
        return;
      }
      const shop = editor.shopName.trim() ? { name: editor.shopName.trim(), category: editor.shopCategory } : undefined;
      const apply = async () => {
        if (editor.sessionId) {
          await setShoppingCartItem(userId, editor.sessionId, editor.item.id, { quantity, total: price });
          return;
        }
        await checkShoppingItem(userId, list.id, editor.item.id, shop, toIsoDate(new Date()), { quantity, total: price });

      };
      if (price === 0) confirm("Zapisać pozycję za 0?", apply);
      else void run(apply);
      return;
    }
    void run(async () => {
      if (editor.kind === "list") {
        const budget = parseScaled(editor.budget, digits);
        if (editor.budget.trim() && budget === null) throw new Error("Sprawdź nazwę, datę i budżet.");
        setListId(await saveShoppingList(userId, list?.id ?? null, { name: editor.name, date: editor.date.trim(), budget }));
        setTab("active");
      } else if (editor.kind === "item" && list) {
        const quantity = parseScaled(editor.quantity, 3);
        const estimate = parseScaled(editor.estimate, digits);
        if (quantity === null || (editor.estimate.trim() && estimate === null)) throw new Error("Sprawdź ilość i cenę.");
        const item = { id: editor.id ?? randomUUID(), name: editor.name.trim(), quantity, unit: editor.unit.trim(), estimate, notes: editor.notes.trim(), productCategory: editor.productCategory };
        await changeShoppingItems(userId, list.id, items => editor.id ? items.map(old => old.id === editor.id ? { ...old, ...item } : old) : [...items, item]);
      } else if (editor.kind === "checkout") {
        const items = editor.carts.map(cart => {
          const adjustment = cart.adjustment.trim() ? parseScaled(cart.adjustment, digits) : 0;
          if (adjustment === null) throw new Error("Sprawdź datę i kwotę końcową.");
          return {
            sessionId: cart.sessionId, date: editor.date.trim(), adjustment,
            payerMemberId: editor.payer, memberId: editor.owner, existingEntryId: cart.existingEntryId,
          };
        });
        const saved = await recordShopping(items);
        let receiptFailed = false;
        for (const entry of saved) {
          const cart = editor.carts.find(item => item.sessionId === entry.shoppingSessionId);
          if (!cart?.receipts.length) continue;
          try {
            await addReceiptsToEntry(entry, cart.receipts);
          } catch {
            receiptFailed = true;
          }
        }
        setEditor(null);
        if (receiptFailed) Alert.alert(t("Wydatek zapisany. Paragon możesz dodać w historii."));
      }
    }, editor.kind !== "checkout");
  }

  const closeList = useCallback(() => {
    setListId(null);
  }, []);
  const hasLocalBack = Boolean(detailId || list || historyList);
  const localBackLabel = detailId || historyList ? "Wróć do list zakupów" : "Wszystkie listy";
  const showCreate = ready && !list && !detailId && !historyList && tab === "active";
  const headerList = ready && !detailId ? summaryList ?? list : undefined;
  const headerDate = headerList?.planned_date
    ? parsePickedDate(headerList.planned_date).toLocaleDateString(locale)
    : undefined;
  const headerName = headerList?.name ?? t("Listy zakupów");
  useLayoutEffect(() => {
    navigation.setOptions({
      title: headerName,
      headerTitle: headerDate ? ({ tintColor }) => (
        <View style={styles.headerTitle}>
          <Text numberOfLines={1} accessibilityRole="header" style={[styles.headerName, { color: tintColor ?? "white" }]}>
            {headerName}
          </Text>
          <Text numberOfLines={1} style={[styles.headerDate, { color: tintColor ?? "white" }]}>{headerDate}</Text>
        </View>
      ) : headerName,
      headerBackVisible: !hasLocalBack,
      headerLeft: hasLocalBack ? () => (
        <HeaderAction icon={Platform.OS === "ios" ? "chevron-left" : "arrow-left"} label={t(localBackLabel)}
          disabled={busy} onPress={detailId ? () => setDetailId(null) : historyList ? () => setHistoryListId(null) : closeList} />
      ) : undefined,
      headerRight: showCreate ? () => (
        <HeaderAction icon="plus" label={t("Nowa lista")}
          disabled={busy} onPress={() => setEditor(emptyList)} />
      ) : !summaryList && headerList?.status === "active" ? () => (
        <HeaderAction icon="pencil-outline" label={t("Edytuj listę")}
          disabled={busy} onPress={() => setEditor({
            kind: "list",
            name: headerList.name,
            date: headerList.planned_date ?? "",
            budget: headerList.budget_minor === null ? "" : String(headerList.budget_minor / 10 ** digits),
          })} />
      ) : undefined,
    });
  }, [busy, closeList, detailId, digits, hasLocalBack, headerDate, headerList, headerName, historyList, localBackLabel, navigation, showCreate, styles, summaryList, t]);

  const history = <History listId={list?.id} lists={data.lists} sessions={data.sessions} ledger={ledger} filters={historyFilters}
    onFiltersChange={setHistoryFilters} onOpen={setHistoryListId} busy={busy} />;

  return <>
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === "ios" ? "padding" : undefined}
      enabled={!editor} keyboardVerticalOffset={headerHeight}>
      <ScrollView
        key={detailId ? `purchase:${detailId}` : summaryList ? `summary:${summaryList.id}` : list ? `list:${list.id}` : "lists"}
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: keyboardVisible ? 24 : Math.max(bottom, 8) + 88 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        directionalLockEnabled
        showsVerticalScrollIndicator
      >
        {!ready ? <ActivityIndicator /> : detailId ? (
          <Detail detail={detail} detailEntry={detailEntry} receipts={receipts} />
        ) : summaryList ? (
          <CompletedSummary list={summaryList} sessions={summarySessions} ledger={ledger} />
        ) : list && summary ? (
          <List userId={userId} list={list} sessions={sessions} summary={summary}
            busy={busy} setEditor={setEditor} onCheckout={openCheckout}
            confirm={confirm} projection={projection} walletShortfall={walletShortfall}>
            {history}
          </List>
        ) : (
          <Lists tab={tab} setTab={setTab} lists={data.lists} sessions={data.sessions} ledger={ledger}
            onOpen={setListId}>
            {history}
          </Lists>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
    {editor && <Editor editor={editor} setEditor={setEditor} isEditingList={Boolean(list)} busy={busy}
      onSave={save} onRemoveCartItem={id => {
        if (open) void run(() => setShoppingCartItem(userId, open.id, id, null));
      }} open={open} checkoutSessions={checkoutSessions} entries={entries} cartCost={cartCost} adjustedCart={adjustedCart}
      projection={projection} walletShortfall={walletShortfall}
      overListBudget={list?.budget_minor != null && summary !== undefined && summary.total - cartCost + adjustedCart > list.budget_minor} />}
  </>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  headerTitle: { alignItems: "center", flexShrink: 1 },
  headerName: { fontFamily: "MontserratSemiBold", fontSize: 19, textAlign: "center" },
  headerDate: { fontFamily: "MontserratRegular", fontSize: 11, textAlign: "center", opacity: 0.85 },
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  content: { padding: 16, gap: 12 },
});
