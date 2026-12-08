import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { ExpensesStackParams } from "../../navigators/Expense";
import type { PaymentDraft } from "../../payments/draft";
import { dismissPayment } from "../../payments/inbox";
import type { AppColors } from "../../helpers/colors";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { transactionLabel } from "../../helpers/transactionLabel";
import { useTranslation } from "../../i18n/messages";
import { useHeaderHeight } from "@react-navigation/elements";
import { useKeyboardVisible } from "../../helpers/useKeyboardVisible";
import { CommonActions, useNavigation } from "@react-navigation/native";
import { useBudgetGuard } from "../../components/useBudgetGuard";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Image,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import CalendarPicker from "react-native-calendar-picker";
import { Button, IconButton, Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { months as polishMonths, weekdays as polishWeekdays } from "../../../defaultData";
import { useLanguage } from "../../i18n/language";
import { useFinance } from "../../contexts/FinanceContext";
import { useProfile } from "../../contexts/ProfileContext";
import { Receipt, Transaction, TransactionType } from "../../db/interfaces";
import { pickReceiptImage } from "../../helpers/receiptFiles";
import { parsePickedDate, toIsoDate } from "../../helpers/dates";
import { parseAmount } from "../../helpers/money";
import { useMoney } from "../../helpers/useMoney";
import ViewTabs from "../../components/ViewTabs";
import ExpenseNameInput from "../../components/ExpenseNameInput";
import CategoryPicker from "../../components/CategoryPicker";
import OwnerPicker from "../../components/OwnerPicker";
import ReceiptAttach from "../../components/ReceiptAttach";
import ReceiptPreviewModal from "../../components/ReceiptPreviewModal";
import EditEntryModal from "../../components/EditEntryModal";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import { ownerLabel } from "../../helpers/owners";
import { remainingAfterDay } from "../../helpers/wallet";
import { totalExpenses, totalIncomings } from "./helpers/countSum";
import { formatDayHeading, indexHistoryDays } from "./helpers/history";
import HistoryList from "./HistoryList";

const viewPreferenceKey = "expenseHistoryView";
type HistoryView = "calendar" | "list";
const emptyEntries: Transaction[] = [];

type DayEntryRowProps = {
  item: Transaction;
  receipts: Receipt[];
  accent: string;
  surface: string;
  border: string;
  isFamily: boolean;
  members: ReturnType<typeof useProfile>["members"];
  onOpenReceipt: (receipt: Receipt) => void;
  onAddReceipt: (item: Transaction) => void;
  onOpenShopping: (sessionId: string) => void;
  onEdit: (item: Transaction) => void;
  onRemove: (id: number) => void;
};

const DayEntryRow: React.FC<DayEntryRowProps> = ({
  item,
  receipts,
  accent,
  surface,
  border,
  isFamily,
  members,
  onOpenReceipt,
  onAddReceipt,
  onOpenShopping,
  onEdit,
  onRemove,
}) => {
  const { colors } = useAccent();
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { formatMoney } = useMoney();
  const itemReceipts = receipts.filter((receipt) => receipt.entryId === item.id);
  const firstReceipt = itemReceipts[0];
  const isExpense = item.type === "expense";
  const amountColor = isExpense ? colors.negative : colors.positive;
  const meta = [
    item.name ? t(item.category) : null,
    isFamily ? ownerLabel(item.memberId, members, t("Wspólny")) : null,
    itemReceipts.length > 1 ? t("Paragony: {count}", { count: itemReceipts.length }) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={[styles.row, { backgroundColor: surface, borderColor: border }]}>
      {firstReceipt ? (
        <Pressable onPress={() => onOpenReceipt(firstReceipt)}>
          <Image source={{ uri: firstReceipt.uri }} style={styles.rowThumb} />
        </Pressable>
      ) : (
        <View style={[styles.rowIcon, { backgroundColor: isExpense ? colors.negativeSurface : colors.positiveSurface }]}>
          <MaterialCommunityIcons
            name={isExpense ? "arrow-bottom-left" : "arrow-top-right"}
            size={18}
            color={amountColor}
          />
        </View>
      )}
      <View style={styles.rowCopy}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {transactionLabel(item, t)}
        </Text>
        {meta ? (
          <Text style={styles.rowMeta} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      <Text style={[styles.rowAmount, { color: amountColor }]}>
        {isExpense ? "−" : "+"}
        {formatMoney(item.amount)}
      </Text>
      {item.shoppingSessionId ? <Pressable
        accessibilityRole="button" accessibilityLabel={t("Szczegóły zakupów")}
        onPress={() => onOpenShopping(item.shoppingSessionId!)} hitSlop={8}>
        <MaterialCommunityIcons name="cart-outline" size={22} color={accent} />
      </Pressable> : null}
      {!item.loanPaymentKey ? <Pressable onPress={() => onEdit(item)} hitSlop={8}>
        <MaterialCommunityIcons name="pencil-outline" size={22} color={accent} />
      </Pressable> : null}
      {isExpense ? (
        <Pressable onPress={() => onAddReceipt(item)} hitSlop={8}>
          <MaterialCommunityIcons name="camera-plus-outline" size={22} color={accent} />
        </Pressable>
      ) : null}
      {!item.loanPaymentKey ? <Pressable onPress={() => onRemove(item.id)} hitSlop={8}>
        <MaterialCommunityIcons name="close-circle" size={22} color={colors.iconMuted} />
      </Pressable> : null}
    </View>
  );
};

const ExpensesIndexScreen = ({ route, navigation: stackNavigation }: NativeStackScreenProps<ExpensesStackParams, "Expenses Index">) => {
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { locale } = useLanguage();
  const { months, weekdays } = useMemo(() => {
    if (locale === "pl-PL") return { months: polishMonths, weekdays: polishWeekdays };
    const monthFormat = new Intl.DateTimeFormat(locale, { month: "long" });
    const weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: "short" });
    return {
      months: polishMonths.map((_, index) => monthFormat.format(new Date(2024, index, 1))),
      weekdays: polishWeekdays.map((_, index) => weekdayFormat.format(new Date(2024, 0, index + 1))),
    };
  }, [locale]);
  const { formatMoney } = useMoney();
  const navigation = useNavigation();
  const headerHeight = useHeaderHeight();
  const keyboardVisible = useKeyboardVisible();
  const { accent, surfaces, colors, accentFill } = useAccent();
  const { profile, members } = useProfile();
  const { confirmIfOverBudget, budgetGuardModal } = useBudgetGuard();
  const { entries, receipts, addEntry, updateEntry, removeEntry, addReceiptsToEntry, removeReceipt } = useFinance();
  const [selectedStartDate, setSelectedStartDate] = useState<Date>(new Date());
  const [historyView, setHistoryView] = useState<HistoryView>("calendar");
  const viewChanged = useRef(false);
  const [form, setForm] = useState<{ type: TransactionType; date: string; payment?: PaymentDraft; profileId?: number } | null>(null);
  const formType = form?.type ?? null;
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [memberId, setMemberId] = useState<number | null>(null);
  const [payerMemberId, setPayerMemberId] = useState<number | null>(null);
  const [pendingReceipts, setPendingReceipts] = useState<string[]>([]);
  const [openReceipt, setOpenReceipt] = useState<Receipt | null>(null);
  const isFamily = profile?.accountType === "family";

  useEffect(() => {
    const draft = route.params?.paymentDraft;
    const target = route.params?.paymentProfileId;
    if (!draft || target === undefined || profile?.id !== target) return;
    stackNavigation.setParams({ paymentDraft: undefined, paymentProfileId: undefined });
    setCategory("");
    setMemberId(null);
    setPayerMemberId(null);
    setPendingReceipts([]);
    setName(draft.merchant);
    setAmount(String(draft.amount));
    const date = new Date(draft.time);
    setSelectedStartDate(date);
    setForm({ type: "expense", date: toIsoDate(date), payment: draft, profileId: target });
  }, [profile?.id, route.params?.paymentDraft, route.params?.paymentProfileId, stackNavigation]);

  const openShopping = (sessionId: string) =>
    navigation.dispatch(CommonActions.navigate({ name: "Shopping Lists", params: { sessionId } }));

  const today = toIsoDate(new Date());
  const calendarDate = toIsoDate(selectedStartDate);
  const entriesByDay = useMemo(() => indexHistoryDays(entries), [entries]);
  const customDatesStyles = useCallback(
    (date: Date): { dotColor?: string; containerStyle?: ViewStyle } =>
      entriesByDay.has(toIsoDate(date)) ? { dotColor: accent } : {},
    [accent, entriesByDay]
  );

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(viewPreferenceKey).then(saved => {
      if (active && !viewChanged.current && (saved === "calendar" || saved === "list")) {
        setHistoryView(saved);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const changeView = (view: HistoryView) => {
    viewChanged.current = true;
    setHistoryView(view);
    void AsyncStorage.setItem(viewPreferenceKey, view).catch(() => {});
  };

  const walletMemberId = formType === "expense" ? payerMemberId : memberId;
  const canSave = Boolean(formType && category) && (!form?.payment || (form.profileId === profile?.id && form.payment.currency === profile?.currency)) && parseAmount(amount) !== null &&
    (!isFamily || members.some(member => member.id === walletMemberId));

  const resetForm = () => {
    setName("");
    setCategory("");
    setAmount("");
    setMemberId(null);
    setPayerMemberId(null);
    setForm(null);
    setPendingReceipts([]);
  };

  const saveEntry = async () => {
    const parsed = parseAmount(amount);
    if (saving || !form || !canSave || parsed === null) return;
    const entryName = name.trim();
    setSaving(true);
    try {
      if (form.payment?.demo) {
        await dismissPayment(form.payment);
        resetForm();
        return;
      }
      const ok = await confirmIfOverBudget({
        title: entryName || category,
        category,
        date: form.date,
        onReschedule: (value) => {
          setForm(current => current ? { ...current, date: value } : current);
          if (historyView === "calendar") setSelectedStartDate(parsePickedDate(value));
        },
        remaining: remainingAfterDay(profile, entries, form.date),
        amount: parsed,
        isExpense: formType === "expense",
      });
      if (!ok) return;
      await addEntry(
        {
          date: form.date,
          type: form.type,
          name: entryName,
          category,
          amount: parsed,
          regular: false,
          memberId,
          payerMemberId: isFamily && form.type === "expense" ? payerMemberId : null,
        },
        { receiptUris: formType === "expense" ? pendingReceipts : undefined, paymentDraftId: form.payment?.id }
      );
      resetForm();
      if (form.payment) {
        await dismissPayment(form.payment).catch(() => Alert.alert(t("Wydatek zapisany. Odrzuć szkic w imporcie płatności.")));
      }
    } catch (error) {
      console.error(error);
      Alert.alert(t("Nie udało się zapisać"), t("Spróbuj zapisać jeszcze raz."));
    } finally {
      setSaving(false);
    }
  };

  const renderDay = (date: string, showHeading = false) => {
    const dayEntries = entriesByDay.get(date) ?? emptyEntries;
    const expenses = dayEntries.filter(entry => entry.type === "expense");
    const incomes = dayEntries.filter(entry => entry.type === "income");
    const spent = totalExpenses(dayEntries);
    const incoming = totalIncomings(dayEntries);
    const isToday = date === today;
    const leftover = remainingAfterDay(profile, entries, date);
    const leftoverLabel = t(isToday ? "Po dzisiejszym dniu zostanie" : "Po tym dniu zostanie");
    const dailyBudgetLink = (
      <Pressable accessibilityRole="button" accessibilityLabel={t("Dzienny limit i oszczędności")}
        onPress={() => navigation.dispatch(CommonActions.navigate({ name: "User", params: { screen: "DailyBudget" } }))}
        style={styles.dailyLink}>
        <MaterialCommunityIcons name="piggy-bank-outline" size={25} color={accent} />
      </Pressable>
    );

    return (
      <>
        <View style={styles.actions}>
          <Pressable
            style={[styles.actionButton, formType === "expense" && { borderColor: accent, backgroundColor: surfaces.surfaceStrong }]}
            onPress={() => setForm({ type: "expense", date })}
          >
            <MaterialCommunityIcons name="minus-circle-outline" size={20} color={accent} />
            <Text style={[styles.actionLabel, { color: accent }]}>{t("Wydatek")}</Text>
          </Pressable>
          <Pressable
            style={[styles.actionButton, formType === "income" && { borderColor: accent, backgroundColor: surfaces.surfaceStrong }]}
            onPress={() => setForm({ type: "income", date })}
          >
            <MaterialCommunityIcons name="plus-circle-outline" size={20} color={accent} />
            <Text style={[styles.actionLabel, { color: accent }]}>{t("Wpływ")}</Text>
          </Pressable>
          {!showHeading ? dailyBudgetLink : null}
        </View>


        <View style={[styles.summaryContainer, !showHeading && styles.accordionSummary]}>
          {showHeading ? (
            <View style={styles.dayHeadingRow}>
              <Text style={styles.dayHeading}>{isToday ? `${t("Dzisiaj")} · ` : ""}{formatDayHeading(parsePickedDate(date), locale)}</Text>
              {dailyBudgetLink}
            </View>
          ) : null}

          <View style={styles.totals}>
            <View style={[styles.totalCard, { backgroundColor: colors.negativeSurface, borderColor: colors.negativeBorder }]}>
              <Text style={styles.totalLabel}>{t("Wydatki")}</Text>
              <Text style={[styles.totalValue, { color: colors.negative }]}>{formatMoney(spent)}</Text>
            </View>
            <View style={[styles.totalCard, { backgroundColor: colors.positiveSurface, borderColor: colors.positiveBorder }]}>
              <Text style={styles.totalLabel}>{t("Wpływy")}</Text>
              <Text style={[styles.totalValue, { color: colors.positive }]}>{formatMoney(incoming)}</Text>
            </View>
          </View>

          {leftover == null ? (
            <Text style={styles.summaryLine}>{t("Stan konta ustawisz w Profilu")}</Text>
          ) : (
            <View style={[styles.totalCard, { flex: 0, backgroundColor: leftover < 0 ? colors.negativeSurface : surfaces.surface, borderColor: leftover < 0 ? colors.negativeBorder : surfaces.border }]}>
              <Text style={styles.totalLabel}>{leftoverLabel}</Text>
              <Text style={[styles.totalValue, { color: leftover < 0 ? colors.negative : accent }]}>{formatMoney(leftover)}</Text>
            </View>
          )}

          {dayEntries.length === 0 ? (
            <Text style={styles.empty}>{t("Brak wydatków i wpływów w tym dniu")}</Text>
          ) : (
            ([
              { label: "Wydatki", items: expenses, color: colors.negative },
              { label: "Wpływy", items: incomes, color: colors.positive },
            ] as const).map(({ label, items, color }) => items.length > 0 && (
              <View key={label} style={styles.section}>
                <View style={styles.sectionHead}>
                  <Text style={styles.sectionTitle}>{t(label)}</Text>
                  <Text style={[styles.sectionCount, { color }]}>{items.length}</Text>
                </View>
                <View style={styles.list}>
                  {items.map(item => (
                    <DayEntryRow
                      key={item.id}
                      item={item}
                      receipts={receipts}
                      accent={accent}
                      surface={surfaces.surface}
                      border={surfaces.border}
                      isFamily={isFamily}
                      members={members}
                      onOpenReceipt={setOpenReceipt}
                      onAddReceipt={async entry => {
                        const uri = await pickReceiptImage();
                        if (uri) await addReceiptsToEntry(entry, [uri]);
                      }}
                      onOpenShopping={openShopping}
                      onEdit={setEditing}
                      onRemove={id => {
                        if (!item.shoppingSessionId) {
                          void removeEntry(id);
                          return;
                        }
                        Alert.alert(t("Anulować zaksięgowanie zakupów?"), undefined, [
                          { text: t("Anuluj"), style: "cancel" },
                          { text: t("Potwierdź"), style: "destructive", onPress: () => {
                            void removeEntry(id).catch(() => Alert.alert(t("Nie udało się zapisać")));
                          } },
                        ]);
                      }}
                    />
                  ))}
                </View>
              </View>
            ))
          )}
        </View>
      </>
    );
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={headerHeight}>
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, keyboardVisible && { paddingBottom: 24 }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <View style={styles.viewPicker}>
        <ViewTabs value={historyView} onChange={changeView} options={[
          ["calendar", "calendar-month-outline", "Kalendarz"],
          ["list", "format-list-bulleted", "Lista"],
        ]} />
      </View>
      {historyView === "calendar" ? (
        <>
          <CalendarPicker
            key={accent}
            startFromMonday={true}
            selectedDayColor={surfaces.selectedDay}
            selectedDayTextColor={surfaces.selectedDayText}
            todayBackgroundColor={surfaces.today}
            months={months}
            weekdays={weekdays}
            selectMonthTitle={months[selectedStartDate.getMonth()] + " " + selectedStartDate.getFullYear()}
            previousTitle={"←"}
            nextTitle={"→"}
            initialDate={selectedStartDate}
            selectedStartDate={selectedStartDate}
            onDateChange={(date) => {
              if (date) setSelectedStartDate(parsePickedDate(date));
            }}
            customDatesStyles={customDatesStyles}
            nextTitleStyle={{ fontSize: 20 }}
            previousTitleStyle={{ fontSize: 20 }}
            monthTitleStyle={{ fontSize: 18 }}
            yearTitleStyle={{ fontSize: 18 }}
            selectedDayTextStyle={{ fontSize: 14 }}
            textStyle={{ fontSize: 14, color: colors.text }}
          />
          {renderDay(calendarDate, true)}
        </>
      ) : (
        <HistoryList days={entriesByDay} today={today} renderDay={renderDay} />
      )}
    </ScrollView>
    <Modal visible={formType !== null} transparent animationType="fade" statusBarTranslucent onRequestClose={() => { if (!saving) resetForm(); }}>
      <SafeAreaView style={styles.formOverlay}>
        <KeyboardAvoidingView style={styles.formCenter} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          {formType ? (
            <View accessibilityViewIsModal style={styles.formDialog}>
              <View style={styles.formHeader}>
                <Text style={styles.formTitle}>
                  {formType === "expense" ? t("Nowy wydatek") : t("Nowy wpływ")}
                </Text>
                <IconButton icon="close" size={25} accessibilityLabel={t("Zamknij")} disabled={saving} onPress={resetForm} />
              </View>
              {form ? (
                <Text style={styles.formDate}>
                  {parsePickedDate(form.date).toLocaleDateString(locale, { year: "numeric", month: "long", day: "numeric" })}
                </Text>
              ) : null}
              <ScrollView style={styles.formScroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
                {isFamily ? (
                  <>
                    <OwnerPicker members={members} value={memberId} onChange={setMemberId} purpose={formType === "income" ? "income" : "owner"} />
                    {formType === "expense" ? (
                      <OwnerPicker members={members} value={payerMemberId} onChange={setPayerMemberId} purpose="payer" />
                    ) : null}
                  </>
                ) : null}
                <TextInput
                  mode="outlined"
                  label={t("Kwota")}
                  placeholder="45"
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                  style={styles.input}
                  outlineColor={colors.outline}
                  activeOutlineColor={accent}
                />
                {formType === "expense" ? (
                  <ExpenseNameInput
                    key={profile?.id}
                    profileId={profile?.id}
                    category={category}
                    disabled={saving}
                    value={name}
                    onChange={setName}
                    onSuggest={shop => {
                      setName(shop.name);
                      setCategory(shop.category);
                    }}
                  />
                ) : (
                  <TextInput mode="outlined" label={t("Nazwa (opcjonalnie)")} value={name} onChangeText={setName} style={styles.input} />
                )}
                <CategoryPicker type={formType} value={category} onChange={setCategory} />
                {formType === "expense" ? (
                  <ReceiptAttach uris={pendingReceipts} onChange={setPendingReceipts} />
                ) : null}
              </ScrollView>
              <View style={[styles.formActions, { borderTopColor: surfaces.border }]}>
                <Button mode="outlined" style={[styles.formButton, { borderColor: surfaces.border }]} contentStyle={styles.formButtonContent} onPress={resetForm} disabled={saving} textColor={accent}>{t("Anuluj")}</Button>
                <Button
                  mode="contained"
                  icon="check"
                  onPress={saveEntry}
                  disabled={!canSave || saving}
                  loading={saving}
                  buttonColor={accentFill}
                  textColor="#fff"
                  style={styles.formButton}
                  contentStyle={styles.formButtonContent}
                >
                  {t(form?.payment?.demo ? "Zakończ test" : "Zapisz")}
                </Button>
              </View>
            </View>
          ) : null}
        </KeyboardAvoidingView>
        {budgetGuardModal}
      </SafeAreaView>
    </Modal>
    <EditEntryModal
      entry={editing}
      showOwnerPicker={isFamily}
      showDate
      onClose={() => setEditing(null)}
      onSave={async (input) => {
        if (!editing) return;
        await updateEntry(editing.id, input);
      }}
    />
    <ReceiptPreviewModal
      receipt={openReceipt}
      onClose={() => setOpenReceipt(null)}
      onDelete={(id) => {
        Alert.alert(t("Usunąć paragon?"), t("Zdjęcie zniknie z wydatku i z zakładki Paragony."), [
          { text: t("Anuluj"), style: "cancel" },
          {
            text: t("Usuń"),
            style: "destructive",
            onPress: () => {
              setOpenReceipt(null);
              void removeReceipt(id);
            },
          },
        ]);
      }}
    />
    </KeyboardAvoidingView>
  );
};

const createStyles = (colors: AppColors) => StyleSheet.create({
  dayHeadingRow: { flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  dailyLink: { width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  flex: { flex: 1, backgroundColor: colors.background },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 15,
    paddingBottom: 120,
  },
  viewPicker: { marginBottom: 12 },
  accordionSummary: { paddingVertical: 0, paddingTop: 12 },
  formDate: { marginHorizontal: 18, marginBottom: 10, color: colors.muted, fontFamily: "PoppinsRegular" },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1.5,
    borderColor: colors.divider,
    borderRadius: 14,
    paddingVertical: 12,
    backgroundColor: colors.background,
  },
  actionLabel: {
    fontFamily: "MontserratSemiBold",
    fontSize: 15,
  },
  formOverlay: { flex: 1, backgroundColor: colors.overlay },
  formCenter: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, paddingVertical: 12 },
  formDialog: { width: "100%", maxWidth: 500, maxHeight: "100%", backgroundColor: colors.panel, borderRadius: 26, elevation: 16, shadowColor: "#1c1024", shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.24, shadowRadius: 30 },
  formHeader: { flexDirection: "row", alignItems: "center", paddingLeft: 18, paddingRight: 4, paddingTop: 4 },
  formScroll: { flexGrow: 0, flexShrink: 1 },
  form: { paddingHorizontal: 18, paddingBottom: 14 },
  formActions: { flexDirection: "row", gap: 10, borderTopWidth: 1, padding: 14 },
  formButton: { flex: 1, borderRadius: 13 },
  formButtonContent: { minHeight: 46 },
  formTitle: {
    flex: 1,
    fontFamily: "MontserratSemiBold",
    fontSize: 23,
    color: colors.text,
  },
  input: {
    backgroundColor: colors.input,
    marginBottom: 10,
  },
  summaryContainer: {
    paddingVertical: 20,
  },
  dayHeading: {
    flex: 1,
    fontFamily: "MontserratSemiBold",
    fontSize: 18,
    color: colors.text,
  },
  totals: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 12,
  },
  totalCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  totalLabel: {
    fontFamily: "PoppinsRegular",
    fontSize: 13,
    color: colors.muted,
    marginBottom: 2,
  },
  totalValue: {
    fontFamily: "MontserratSemiBold",
    fontSize: 18,
  },
  summaryLine: {
    fontFamily: "PoppinsRegular",
    fontSize: 14,
    color: colors.text,
    marginBottom: 4,
  },
  summaryWarn: {
    color: colors.negative,
  },
  empty: {
    fontFamily: "PoppinsRegular",
    color: colors.muted,
    marginTop: 16,
  },
  section: {
    marginTop: 18,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  sectionTitle: {
    fontFamily: "MontserratSemiBold",
    fontSize: 16,
    color: colors.text,
  },
  sectionCount: {
    fontFamily: "MontserratSemiBold",
    fontSize: 14,
  },
  list: {
    gap: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: 14,
    padding: 12,
    backgroundColor: colors.neutralSurface,
  },
  rowThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.divider,
  },
  rowIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontFamily: "MontserratSemiBold",
    fontSize: 16,
    color: colors.text,
  },
  rowMeta: {
    fontFamily: "PoppinsRegular",
    fontSize: 13,
    color: colors.muted,
    marginTop: 2,
  },
  rowAmount: {
    fontFamily: "MontserratSemiBold",
    fontSize: 14,
  },
});

export default ExpensesIndexScreen;
