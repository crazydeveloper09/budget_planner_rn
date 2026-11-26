import type { AppColors } from "../helpers/colors";
import { useTranslation } from "../i18n/messages";
import React, { useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { Button, Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAccent, useThemeStyles } from "../contexts/ThemeContext";
import { Member, NewTransaction, Transaction, TransactionType } from "../db/interfaces";
import { parseAmount } from "../helpers/money";
import { useMoney } from "../helpers/useMoney";
import { ownerLabel } from "../helpers/owners";
import { recurringDate, recurringExpensePaid } from "../helpers/spendingPlan";
import CategoryPicker from "./CategoryPicker";
import EditEntryModal from "./EditEntryModal";
import OwnerPicker from "./OwnerPicker";

type RecurringEntriesEditorProps = {
  title: string;
  addLabel: string;
  emptyLabel: string;
  kind: TransactionType;
  items: Transaction[];
  members?: Member[];
  showOwnerPicker?: boolean;
  readOnly?: boolean;
  onAdd: (input: { name: string; category: string; amount: number; memberId: number | null; payerMemberId?: number | null; date: string }) => void;
  onUpdate: (id: number, input: NewTransaction) => void;
  entries?: Transaction[];
  onConfirmPayment?: (id: number, month: Date, payerMemberId?: number | null) => Promise<void>;
  onRemove: (id: number) => void;
};

export default function RecurringEntriesEditor({
  title,
  addLabel,
  emptyLabel,
  kind,
  items,
  members = [],
  showOwnerPicker = false,
  readOnly = false,
  onAdd,
  onUpdate,
  onRemove,
  entries = [],
  onConfirmPayment,
}: RecurringEntriesEditorProps) {
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { formatMoney } = useMoney();
  const { accent, surfaces, colors } = useAccent();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [memberId, setMemberId] = useState<number | null>(null);
  const [payerMemberId, setPayerMemberId] = useState<number | null>(null);

  const month = new Date();
  const [confirming, setConfirming] = useState<number | null>(null);
  const [paymentPayerId, setPaymentPayerId] = useState<number | null>(null);
  const [day, setDay] = useState("10");
  const validDay = /^\d{1,2}$/.test(day) && Number(day) >= 1 && Number(day) <= 31;
  const walletMemberId = kind === "expense" ? payerMemberId : memberId;
  const canAdd = validDay && category.length > 0 && parseAmount(amount) !== null &&
    (!showOwnerPicker || members.some(member => member.id === walletMemberId));

  const resetForm = () => {
    setName("");
    setCategory("");
    setAmount("");
    setMemberId(null);
    setPayerMemberId(null);
    setDay("10");
    setFormOpen(false);
  };

  const submit = () => {
    const parsed = parseAmount(amount);
    if (!category || parsed === null || !canAdd) return;
    onAdd({ name: name.trim(), category, amount: parsed, memberId, payerMemberId: showOwnerPicker && kind === "expense" ? payerMemberId : null, date: `2000-01-${day.padStart(2, "0")}` });
    resetForm();
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {readOnly ? null : (
        <Pressable
          onPress={() => {
            if (formOpen) resetForm();
            else setFormOpen(true);
          }}
          hitSlop={8}
        >
          <MaterialCommunityIcons
            name={formOpen ? "minus" : "plus"}
            size={26}
            color={accent}
          />
        </Pressable>
        )}
      </View>

      {formOpen && !readOnly ? (
        <>
          {showOwnerPicker ? (
            <>
              <OwnerPicker members={members} value={memberId} onChange={setMemberId} purpose={kind === "income" ? "income" : "owner"} />
              {kind === "expense" ? (
                <OwnerPicker members={members} value={payerMemberId} onChange={setPayerMemberId} purpose="payer" />
              ) : null}
            </>
          ) : null}
          <TextInput
            mode="outlined"
            label={t("Kwota")}
            placeholder={t("np. {example}", { example: 1800 })}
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
            placeholder={kind === "expense" ? t("np. Czynsz za mieszkanie") : t("np. Pensja Ani")}
            value={name}
            onChangeText={setName}
            style={styles.input}
            outlineColor={colors.outline}
            activeOutlineColor={accent}
          />
          <><TextInput mode="outlined" label={kind === "income" ? t("Dzień wpływu w miesiącu (1–31)") : t("Termin płatności (dzień miesiąca, 1–31)")} value={day} onChangeText={setDay} keyboardType="number-pad" maxLength={2} style={styles.input} /><Text>{t("W krótszym miesiącu: ostatni dzień miesiąca.")}</Text></>
          <CategoryPicker recurring type={kind} value={category} onChange={setCategory} />
          <Button
            mode="outlined"
            onPress={submit}
            disabled={!canAdd}
            textColor={accent}
            style={[styles.addButton, { borderColor: accent }]}
          >
            {addLabel}
          </Button>
        </>
      ) : null}

      {items.length === 0 ? (
        <Text style={styles.empty}>{emptyLabel}</Text>
      ) : (
        <View style={styles.list}>
          {items.map((item) => (
            <View key={item.id} style={[styles.row, { backgroundColor: surfaces.surface, borderColor: surfaces.border }]}>
              <View style={styles.rowCopy}>
                <Text style={styles.personName}>{item.name || t(item.category)}</Text>
                <Text style={styles.personMeta}>
                  {t(item.category)} · {formatMoney(item.amount)}{" "}{t("/ miesiąc")}{" "}
                  {` · ${t("Dzień miesiąca: {day}", { day: recurringDate(item, month).getDate() })}`}
                  {showOwnerPicker ? ` · ${ownerLabel(item.memberId, members, t("Wspólny"))}` : ""}
                </Text>
                {kind === "expense" && (
                  recurringExpensePaid(item, month, entries)
                    ? <Text style={styles.personMeta}>{t("Zapłacono w tym miesiącu")}</Text>
                    : !readOnly && onConfirmPayment && (
                      confirming === item.id ? (
                        <View>
                          <Text>{t("Czy ten stały wydatek został zapłacony?")}</Text>
                          {showOwnerPicker ? <OwnerPicker members={members} value={paymentPayerId}
                            onChange={setPaymentPayerId} purpose="payer" /> : null}
                          <Button onPress={() => setConfirming(null)}>{t("Jeszcze nie")}</Button>
                          <Button disabled={showOwnerPicker && !members.some(member => member.id === paymentPayerId)} onPress={() => {
                            setConfirming(null);
                            void onConfirmPayment(item.id, month, showOwnerPicker ? paymentPayerId : undefined).catch(() =>
                              Alert.alert(t("Nie udało się zapisać płatności"), t("Spróbuj ponownie.")));
                          }}>{t("Tak, zapłacono")}</Button>
                        </View>
                      ) : <Button onPress={() => {
                        setPaymentPayerId(item.payerMemberId ?? item.memberId);
                        setConfirming(item.id);
                      }}>{t("Potwierdź płatność")}</Button>
                    )
                )}
              </View>
              {readOnly ? null : (
                <>
                  <Pressable onPress={() => setEditing(item)} hitSlop={8}>
                    <MaterialCommunityIcons name="pencil-outline" size={22} color={accent} />
                  </Pressable>
                  <Pressable onPress={() => onRemove(item.id)} hitSlop={8}>
                    <MaterialCommunityIcons name="close-circle" size={22} color={colors.iconMuted} />
                  </Pressable>
                </>
              )}
            </View>
          ))}
        </View>
      )}

      <EditEntryModal
        entry={editing}
        showOwnerPicker={showOwnerPicker}
        onClose={() => setEditing(null)}
        onSave={async (input) => {
          if (!editing) return;
          onUpdate(editing.id, input);
        }}
      />
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  wrap: {
    marginTop: 28,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: {
    fontFamily: "MontserratSemiBold",
    fontSize: 18,
    color: colors.text,
    flex: 1,
    marginRight: 12,
  },
  input: {
    backgroundColor: colors.input,
    marginBottom: 12,
  },
  addButton: {
    borderRadius: 12,
    marginBottom: 16,
  },
  empty: {
    fontFamily: "PoppinsRegular",
    color: colors.muted,
    fontSize: 14,
  },
  list: {
    gap: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: 14,
    padding: 12,
    backgroundColor: colors.neutralSurface,
  },
  rowCopy: {
    flex: 1,
  },
  personName: {
    fontFamily: "MontserratSemiBold",
    fontSize: 16,
    color: colors.text,
  },
  personMeta: {
    fontFamily: "PoppinsRegular",
    fontSize: 13,
    color: colors.muted,
    marginTop: 2,
  },
});
