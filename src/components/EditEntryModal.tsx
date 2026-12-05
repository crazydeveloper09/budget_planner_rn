import type { AppColors } from "../helpers/colors";
import { useLanguage } from "../i18n/language";
import { useTranslation } from "../i18n/messages";
import { useBudgetGuard } from "./useBudgetGuard";
import React, { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import DateTimePickerModal from "react-native-modal-datetime-picker";
import { useProfile } from "../contexts/ProfileContext";
import { useFinance } from "../contexts/FinanceContext";
import { useAccent, useThemeStyles } from "../contexts/ThemeContext";
import { NewTransaction, Transaction } from "../db/interfaces";
import { parsePickedDate, toIsoDate } from "../helpers/dates";
import { parseAmount } from "../helpers/money";
import { remainingAfterDay } from "../helpers/wallet";
import ExpenseNameInput from "./ExpenseNameInput";
import CategoryPicker from "./CategoryPicker";
import OwnerPicker from "./OwnerPicker";

type EditEntryModalProps = {
  entry: Transaction | null;
  showOwnerPicker?: boolean;
  showDate?: boolean;
  onClose: () => void;
  onSave: (input: NewTransaction) => Promise<void>;
};

function formatDay(iso: string, locale: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

const EditEntryModal: React.FC<EditEntryModalProps> = ({
  entry,
  showOwnerPicker = false,
  showDate = false,
  onClose,
  onSave,
}) => {
  const styles = useThemeStyles(createStyles);
  const { locale } = useLanguage();
  const t = useTranslation();
  const { accent, colors, accentFill, isDark } = useAccent();
  const { confirmIfOverBudget, budgetGuardModal } = useBudgetGuard();
  const { profile, members } = useProfile();
  const { entries } = useFinance();
  const [date, setDate] = useState(toIsoDate(new Date()));
  const [dateOpen, setDateOpen] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [memberId, setMemberId] = useState<number | null>(null);
  const [payerMemberId, setPayerMemberId] = useState<number | null>(null);
  const [day, setDay] = useState("10");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!entry) return;
    setDate(entry.date);
    setDay(entry.date.startsWith("2000-01-") ? String(Number(entry.date.slice(8, 10))) : "10");
    setName(entry.name);
    setCategory(entry.category);
    setAmount(String(entry.amount).replace(".", ","));
    setMemberId(entry.memberId);
    setPayerMemberId(entry.payerMemberId ?? (entry.type === "expense" ? entry.memberId : null));
    setDateOpen(false);
  }, [entry]);

  const leftover = remainingAfterDay(profile, entries, date);
  const extra = entry && entry.type === "expense" && entry.date === date ? entry.amount : 0;
  const validDay = /^\d{1,2}$/.test(day) && Number(day) >= 1 && Number(day) <= 31;
  const type = entry?.type ?? "expense";
  const walletMemberId = type === "expense" ? payerMemberId : memberId;
  const canSave = (!entry?.regular || validDay) && Boolean(category) && parseAmount(amount) !== null &&
    (!showOwnerPicker || members.some(member => member.id === walletMemberId));
  const title =
    type === "expense"
      ? entry?.regular
        ? t("Edytuj stały wydatek")
        : t("Edytuj wydatek")
      : entry?.regular
        ? t("Edytuj stały wpływ")
        : t("Edytuj wpływ");

  const save = async () => {
    const parsed = parseAmount(amount);
    if (!entry || !canSave || parsed === null) return;
    const ok = await confirmIfOverBudget({
      title: name.trim() || category,
      category,
      date,
      excludeEntryId: entry.id,
      onReschedule: setDate,
      remaining: leftover == null ? null : leftover + extra,
      amount: parsed,
      isExpense: type === "expense" && !entry.regular,
    });
    if (!ok) return;
    setSaving(true);
    try {
      await onSave({
        date: entry.regular ? `2000-01-${day.padStart(2, "0")}` : date,
        type: entry.type,
        name: name.trim(),
        category,
        amount: parsed,
        regular: entry.regular,
        memberId,
        payerMemberId: showOwnerPicker && type === "expense" ? payerMemberId : undefined,
      });
      onClose();
    } catch (error) {
      console.error(error);
      Alert.alert(t("Nie udało się zapisać"), t("Spróbuj ponownie."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={Boolean(entry)} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.head}>
            <Text style={styles.title}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <MaterialCommunityIcons name="close" size={22} color={colors.muted} />
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
          >
            {showDate ? (
              <Pressable style={[styles.dateBtn, { borderColor: colors.outline }]} onPress={() => setDateOpen(true)}>
                <MaterialCommunityIcons name="calendar" size={20} color={accent} />
                <Text style={styles.dateBtnText}>{formatDay(date, locale)}</Text>
              </Pressable>
            ) : null}

            {showOwnerPicker ? (
              <>
                <OwnerPicker members={members} value={memberId} onChange={setMemberId} purpose={type === "income" ? "income" : "owner"} />
                {type === "expense" ? (
                  <OwnerPicker members={members} value={payerMemberId} onChange={setPayerMemberId} purpose="payer" />
                ) : null}
              </>
            ) : null}

            <TextInput
              mode="outlined"
              label={t("Kwota")}
              placeholder={t("np. {example}", { example: "45" })}
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              style={styles.input}
              outlineColor={colors.outline}
              activeOutlineColor={accent}
            />
            {type === "expense" ? (
              <ExpenseNameInput key={entry?.id} profileId={profile?.id} value={name} category={category} disabled={saving}
                onChange={setName} onSuggest={shop => { setName(shop.name); setCategory(shop.category); }} />
            ) : (
              <TextInput mode="outlined" label={t("Nazwa (opcjonalnie)")} placeholder="np. Pensja" value={name}
                onChangeText={setName} style={styles.input} outlineColor={colors.outline} activeOutlineColor={accent} />
            )}
            {entry?.regular ? <TextInput mode="outlined" label={type === "income" ? t("Dzień wpływu w miesiącu (1–31)") : t("Termin płatności (dzień miesiąca, 1–31)")} value={day} onChangeText={setDay} keyboardType="number-pad" maxLength={2} style={styles.input} /> : null}
            <CategoryPicker recurring={entry?.regular} type={type} value={category} onChange={setCategory} />
            <Button
              mode="contained"
              onPress={() => void save()}
              disabled={!canSave || saving}
              buttonColor={accentFill}
              textColor="#fff"
              style={styles.save}
            >
              {t("Zapisz zmiany")}
            </Button>
          </ScrollView>
          <DateTimePickerModal themeVariant={isDark ? "dark" : "light"}
            isVisible={dateOpen}
            mode="date"
            date={parsePickedDate(date)}
            onConfirm={(picked) => {
              setDate(toIsoDate(picked));
              setDateOpen(false);
            }}
            onCancel={() => setDateOpen(false)}
            locale={locale} confirmTextIOS={t("Wybierz")}
            cancelTextIOS={t("Anuluj")}
          />
        {budgetGuardModal}
    </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const createStyles = (colors: AppColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  head: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  title: {
    fontFamily: "MontserratSemiBold",
    fontSize: 20,
    color: colors.text,
  },
  content: { padding: 16, paddingBottom: 40 },
  dateBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  dateBtnText: {
    fontFamily: "PoppinsRegular",
    fontSize: 15,
    color: colors.text,
  },
  input: { backgroundColor: colors.input, marginBottom: 10 },
  save: { borderRadius: 12, marginTop: 8 },
});

export default EditEntryModal;
