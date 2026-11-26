import type { AppColors } from "../../helpers/colors";
import { transactionLabel } from "../../helpers/transactionLabel";
import { useLanguage } from "../../i18n/language";
import { useTranslation } from "../../i18n/messages";
import { useBudgetGuard } from "../../components/useBudgetGuard";
import React, { useMemo, useState } from "react";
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
import CategoryPicker from "../../components/CategoryPicker";
import OwnerPicker from "../../components/OwnerPicker";
import ReceiptAttach from "../../components/ReceiptAttach";
import { useFinance } from "../../contexts/FinanceContext";
import { useProfile } from "../../contexts/ProfileContext";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import { parsePickedDate, toIsoDate } from "../../helpers/dates";
import { parseAmount } from "../../helpers/money";
import { useMoney } from "../../helpers/useMoney";
import { remainingAfterDay } from "../../helpers/wallet";
import { ownerLabel } from "../../helpers/owners";
import { Receipt } from "../../db/interfaces";

type AddReceiptModalProps = {
  visible: boolean;
  onClose: () => void;
  receipt?: Receipt;
};

function formatDay(iso: string, locale: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

const AddReceiptModal: React.FC<AddReceiptModalProps> = ({ visible, onClose, receipt }) => {
  const styles = useThemeStyles(createStyles);
  const { locale } = useLanguage();
  const t = useTranslation();
  const { formatMoney } = useMoney();
  const { accent, surfaces, colors, accentFill, isDark } = useAccent();
  const { confirmIfOverBudget, budgetGuardModal } = useBudgetGuard();
  const { profile, members } = useProfile();
  const { entries, addEntry, addReceiptsToEntry, addStandaloneReceipts, updateReceipt } = useFinance();
  const [standalone, setStandalone] = useState(true);
  const isFamily = profile?.accountType === "family";
  const [uris, setUris] = useState<string[]>([]);
  const [date, setDate] = useState(receipt?.date ?? toIsoDate(new Date()));
  const leftover = remainingAfterDay(profile, entries, date);
  const [dateOpen, setDateOpen] = useState(false);
  const [name, setName] = useState(receipt?.name ?? "");
  const [category, setCategory] = useState(receipt?.category ?? "");
  const [amount, setAmount] = useState(receipt ? String(receipt.amount).replace(".", ",") : "");
  const [memberId, setMemberId] = useState<number | null>(() =>
    receipt ? members.find((member) => ownerLabel(member.id, members) === receipt.ownerName)?.id ?? null : null
  );
  const [payerMemberId, setPayerMemberId] = useState<number | null>(null);
  const [ownerChanged, setOwnerChanged] = useState(false);
  const [linkId, setLinkId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const dayExpenses = useMemo(
    () =>
      entries.filter((entry) => !entry.regular && entry.type === "expense" && entry.date === date),
    [date, entries]
  );

  const reset = () => {
    setStandalone(true);
    setUris([]);
    setDate(toIsoDate(new Date()));
    setName("");
    setCategory("");
    setAmount("");
    setMemberId(null);
    setPayerMemberId(null);
    setOwnerChanged(false);
    setLinkId(null);
    setDateOpen(false);
  };

  const close = () => {
    reset();
    onClose();
  };

  const canSave =
    (Boolean(receipt) || uris.length > 0) &&
    ((!standalone && linkId !== null) ||
      (Boolean(category) && parseAmount(amount) !== null &&
        (standalone || !isFamily || members.some(member => member.id === payerMemberId))));

  const save = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      if (standalone) {
        const parsed = parseAmount(amount);
        if (!category || parsed === null) return;
        const owner = ownerLabel(memberId, members);
        const details = {
          date,
          name: name.trim(),
          category,
          amount: parsed,
          ownerName: receipt && !ownerChanged ? receipt.ownerName : owner === "Wspólny" ? null : owner,
        };
        if (receipt) await updateReceipt(receipt.id, details);
        else await addStandaloneReceipts(details, uris);
      } else if (linkId !== null) {
        const entry = dayExpenses.find((item) => item.id === linkId);
        if (!entry) {
          Alert.alert(t("Wydatek"), t("Wybierz wydatek z listy albo dodaj nowy."));
          return;
        }
        await addReceiptsToEntry(entry, uris);
      } else {
        const parsed = parseAmount(amount);
        if (!category || parsed === null) return;
        const ok = await confirmIfOverBudget({
          title: name.trim() || category,
          category,
          date,
          onReschedule: setDate,
          remaining: leftover,
          amount: parsed,
          isExpense: true,
        });
        if (!ok) return;
        await addEntry(
          {
            date,
            type: "expense",
            name: name.trim(),
            category,
            amount: parsed,
            regular: false,
            memberId,
            payerMemberId: isFamily ? payerMemberId : null,
          },
          { receiptUris: uris }
        );
      }
      close();
    } catch (error) {
      console.error(error);
      Alert.alert(t("Paragon"), t("Nie udało się zapisać. Spróbuj ponownie."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => { if (!saving) close(); }}>
      <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.head}>
          <Text style={styles.title}>{receipt ? t("Edytuj paragon") : t("Nowy paragon")}</Text>
          <Pressable onPress={close} disabled={saving} hitSlop={8} accessibilityLabel={t("Zamknij")}>
            <MaterialCommunityIcons name="close" size={22} color={colors.muted} />
          </Pressable>
        </View>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          {!receipt ? (
            <>
              <ReceiptAttach uris={uris} onChange={setUris} />
              <Text style={styles.fieldLabel}>{t("Sposób zapisu")}</Text>
              {[
                { value: false, label: t("W planie wydatków") },
                { value: true, label: t("Poza planem wydatków") },
              ].map((option) => (
                <Pressable
                  key={String(option.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: standalone === option.value }}
                  onPress={() => { setStandalone(option.value); setLinkId(null); }}
                  style={[
                    styles.linkChip,
                    { borderColor: surfaces.border },
                    standalone === option.value && { borderColor: accent, backgroundColor: surfaces.surfaceStrong },
                  ]}
                >
                  <Text style={[styles.linkChipText, standalone === option.value && { color: accent }]}>
                    {option.label}
                  </Text>
                </Pressable>
              ))}
              {standalone ? <Text style={styles.fieldLabel}>{t("Paragon zostanie zapisany bez dodawania wydatku i zmiany budżetu.")}</Text> : null}
            </>
          ) : null}
          <Text style={styles.fieldLabel}>{t("Data")}</Text>
          <Pressable
            onPress={() => setDateOpen(true)}
            style={[styles.dateBtn, { borderColor: surfaces.border, backgroundColor: surfaces.surface }]}
          >
            <MaterialCommunityIcons name="calendar" size={18} color={accent} />
            <Text style={styles.dateBtnText}>{formatDay(date, locale)}</Text>
          </Pressable>

          {!standalone && dayExpenses.length > 0 ? (
            <View style={styles.linkBlock}>
              <Text style={styles.fieldLabel}>{t("Powiąż z wydatkiem z tego dnia")}</Text>
              <Pressable
                onPress={() => setLinkId(null)}
                style={[
                  styles.linkChip,
                  { borderColor: surfaces.border },
                  linkId === null && { borderColor: accent, backgroundColor: surfaces.surfaceStrong },
                ]}
              >
                <Text style={[styles.linkChipText, linkId === null && { color: accent }]}>{t("Nowy wydatek")}</Text>
              </Pressable>
              {dayExpenses.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => setLinkId(item.id)}
                  style={[
                    styles.linkChip,
                    { borderColor: surfaces.border },
                    linkId === item.id && { borderColor: accent, backgroundColor: surfaces.surfaceStrong },
                  ]}
                >
                  <Text
                    style={[styles.linkChipText, linkId === item.id && { color: accent }]}
                    numberOfLines={1}
                  >
                    {transactionLabel(item, t)} · {formatMoney(item.amount)}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {standalone || linkId === null ? (
            <>
              {isFamily ? (
                <>
                  <OwnerPicker members={members} value={memberId} onChange={(id) => { setMemberId(id); setOwnerChanged(true); }} />
                  {!standalone ? (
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
              <TextInput
                mode="outlined"
                label={t("Nazwa (opcjonalnie)")}
                placeholder={t("np. {example}", { example: "Lidl" })}
                value={name}
                onChangeText={setName}
                style={styles.input}
                outlineColor={colors.outline}
                activeOutlineColor={accent}
              />
              <CategoryPicker type="expense" value={category} onChange={setCategory} />
            </>
          ) : null}

          <Button
            mode="contained"
            onPress={() => void save()}
            disabled={!canSave || saving}
            buttonColor={accentFill}
            textColor="#fff"
            style={styles.save}
          >
            {t("Zapisz paragon")}
          </Button>
        </ScrollView>
        <DateTimePickerModal themeVariant={isDark ? "dark" : "light"}
          isVisible={dateOpen}
          mode="date"
          date={parsePickedDate(date)}
          onConfirm={(picked) => {
            setDate(toIsoDate(picked));
            setLinkId(null);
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
  fieldLabel: {
    fontFamily: "MontserratSemiBold",
    fontSize: 13,
    color: colors.muted,
    marginTop: 8,
    marginBottom: 6,
  },
  dateBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  dateBtnText: {
    fontFamily: "PoppinsRegular",
    fontSize: 15,
    color: colors.text,
  },
  input: { backgroundColor: colors.input, marginBottom: 10 },
  linkBlock: { marginBottom: 8 },
  linkChip: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  linkChipText: {
    fontFamily: "PoppinsRegular",
    fontSize: 14,
    color: colors.text,
  },
  save: { borderRadius: 12, marginTop: 8 },
});

export default AddReceiptModal;
