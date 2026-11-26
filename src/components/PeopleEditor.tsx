import type { AppColors } from "../helpers/colors";
import { useTranslation } from "../i18n/messages";
import React, { useState } from "react";
import { Alert, Modal, Pressable, StyleSheet, View } from "react-native";
import { Button, Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAccent, useThemeStyles } from "../contexts/ThemeContext";
import { CloudFamilyPerson } from "../api/types";
import { AccountType, NewMember } from "../db/interfaces";
import { parseAmount, parseWalletAmount } from "../helpers/money";
import { useMoney } from "../helpers/useMoney";

type PeopleEditorProps = {
  accountType: Extract<AccountType, "family" | "business">;
  currency?: string;
  people: (NewMember & { id?: number })[];
  onAdd: (person: NewMember) => void;
  walletBalances?: readonly (number | null)[];
  onUpdateWalletBalance?: (id: number, amount: number) => Promise<void>;
  onUpdateDailySaldo?: (index: number, amount: number) => Promise<void>;
  onRemove: (index: number) => void;
  collapseForm?: boolean;
  readOnly?: boolean;
  canInvite?: boolean;
  inviteInfo?: CloudFamilyPerson[];
  onInvite?: (name: string) => void;
};

export default function PeopleEditor({
  accountType,
  currency,
  people,
  onAdd,
  onRemove,
  walletBalances,
  onUpdateWalletBalance,
  onUpdateDailySaldo,
  collapseForm = false,
  readOnly = false,
  canInvite = false,
  inviteInfo = [],
  onInvite,
}: PeopleEditorProps) {
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { formatMoney } = useMoney(currency);
  const { accent, surfaces, accentFill, colors } = useAccent();
  const isFamily = accountType === "family";
  const [formOpen, setFormOpen] = useState(!collapseForm);
  const [name, setName] = useState("");
  const [dailySaldo, setDailySaldo] = useState("");
  const [editor, setEditor] = useState<{ index: number; name: string; memberId?: number; wallet: boolean } | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [walletDraft, setWalletDraft] = useState("");
  const [salary, setSalary] = useState("");

  const title = isFamily ? t("Członkowie rodziny") : t("Pracownicy");
  const addLabel = isFamily ? t("Dodaj członka rodziny") : t("Dodaj pracownika");
  const emptyLabel = isFamily
    ? t("Nie dodano jeszcze członków rodziny")
    : t("Nie dodano jeszcze pracowników");

  const resetForm = () => {
    setName("");
    setDailySaldo("");
    setSalary("");
    setWalletDraft("");
  };

  const submit = () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) return;

    if (isFamily) {
      const saldo = parseAmount(dailySaldo);
      if (saldo === null) return;
      onAdd({
        name: trimmed,
        role: "family",
        dailySaldo: saldo,
        salary: null,
        walletBalance: parseWalletAmount(walletDraft),
      });
    } else {
      const pay = parseAmount(salary);
      if (pay === null) return;
      onAdd({
        name: trimmed,
        role: "employee",
        dailySaldo: null,
        salary: pay,
      });
    }

    resetForm();
    if (collapseForm) {
      setFormOpen(false);
    }
  };

  const canAdd = isFamily
    ? name.trim().length > 1 && parseAmount(dailySaldo) !== null && (!walletDraft.trim() || parseWalletAmount(walletDraft) !== null)
    : name.trim().length > 1 && parseAmount(salary) !== null;

  const openEditor = (index: number, value: number | null, wallet: boolean) => {
    const person = people[index];
    if (!person) return;
    setEditor({ index, name: person.name, memberId: person.id, wallet });
    setEditDraft(value == null ? "" : String(value).replace(".", ","));
  };
  const editAmount = editor?.wallet ? parseWalletAmount(editDraft) : parseAmount(editDraft);
  const editLabel = t(editor?.wallet ? "Saldo osobiste" : "Dzienny limit");

  return (
    <View>
      <Modal visible={editor !== null && !readOnly} transparent animationType="fade" onRequestClose={() => { if (!savingEdit) setEditor(null); }}>
        <View style={styles.modalBackdrop}>
          <View accessibilityViewIsModal style={[styles.modalCard, { backgroundColor: surfaces.surface }]}>
            <Text style={styles.sectionTitle}>{editLabel} · {editor?.name}</Text>
            <TextInput mode="outlined" label={editLabel} value={editDraft} onChangeText={setEditDraft}
              keyboardType={editor?.wallet ? "numbers-and-punctuation" : "decimal-pad"} disabled={savingEdit} style={styles.input} />
            <Button mode="contained" buttonColor={accentFill} textColor="#fff" loading={savingEdit}
              disabled={savingEdit || editAmount === null} onPress={async () => {
                if (!editor || editAmount == null || savingEdit) return;
                const save = editor.wallet ? onUpdateWalletBalance : onUpdateDailySaldo;
                const target = editor.wallet ? editor.memberId : editor.index;
                if (!save || target == null) return;
                setSavingEdit(true);
                try {
                  await save(target, editAmount);
                  setEditor(null);
                } catch {
                  Alert.alert(t(editor.wallet ? "Nie zapisano salda" : "Nie zapisano limitu"), t("Spróbuj ponownie."));
                } finally { setSavingEdit(false); }
              }}>{t("Zapisz")}</Button>
            <Button disabled={savingEdit} onPress={() => setEditor(null)}>{t("Anuluj")}</Button>
          </View>
        </View>
      </Modal>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {collapseForm && !readOnly ? (
          <Pressable onPress={() => setFormOpen((open) => !open)} hitSlop={8}>
            <MaterialCommunityIcons
              name={formOpen ? "minus" : "plus"}
              size={26}
              color={accent}
            />
          </Pressable>
        ) : null}
      </View>
      {formOpen && !readOnly ? (
        <>
      <TextInput
        mode="outlined"
        label={t("Imię")}
        placeholder={t("np. {example}", { example: "Kasia" })}
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        style={styles.input}
        outlineColor={colors.outline}
        activeOutlineColor={accent}
      />
      {isFamily ? (
        <>
        <TextInput
          mode="outlined"
          label={t("Dzienny limit")}
          placeholder={t("np. {example}", { example: "150" })}
          value={dailySaldo}
          onChangeText={setDailySaldo}
          keyboardType="decimal-pad"
          style={styles.input}
          outlineColor={colors.outline}
          activeOutlineColor={accent}
        />
        <TextInput mode="outlined" label={t("Saldo osobiste (opcjonalnie)")} value={walletDraft}
          onChangeText={setWalletDraft} keyboardType="numbers-and-punctuation" style={styles.input}
          outlineColor={colors.outline} activeOutlineColor={accent} />
        </>
      ) : (
        <TextInput
          mode="outlined"
          label={t("Wypłata")}
          placeholder={t("np. {example}", { example: "6800" })}
          value={salary}
          onChangeText={setSalary}
          keyboardType="decimal-pad"
          style={styles.input}
          outlineColor={colors.outline}
          activeOutlineColor={accent}
        />
      )}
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

      {people.length === 0 ? (
        <Text style={styles.empty}>{emptyLabel}</Text>
      ) : (
        <View style={styles.list}>
          {people.map((person, index) => {
            const balance = walletBalances ? walletBalances[index] : person.walletBalance;
            const cloud = inviteInfo.find((item) => item.name === person.name);
            return (
            <View key={`${person.name}-${index}`} style={[styles.row, { backgroundColor: surfaces.surface, borderColor: surfaces.border }]}>
              <View style={styles.rowCopy}>
                <Text style={styles.personName}>{person.name}</Text>
                {isFamily ? (
                  <Text style={styles.personMeta}>
                    {t("Limit")}{" "}{formatMoney(person.dailySaldo ?? 0)}{" "}{t("/ dzień")}{" "}
                    {cloud?.linked ? " · ma konto" : cloud?.inviteCode ? ` · kod ${cloud.inviteCode}` : ""}
                  </Text>
                ) : (
                  <Text style={styles.personMeta}>
                    {t("Wypłata")}{" "}{formatMoney(person.salary ?? 0)}
                    {cloud?.linked ? " · ma konto" : cloud?.inviteCode ? ` · kod ${cloud.inviteCode}` : ""}
                  </Text>
                )}
                {isFamily ? (
                  <Text style={styles.personMeta}>{t("Saldo osobiste: {amount}", {
                    amount: balance == null ? t("Nie ustawiono") : formatMoney(balance),
                  })}</Text>
                ) : null}
              </View>
              {canInvite && !cloud?.linked ? (
                <Pressable onPress={() => onInvite?.(person.name)} hitSlop={8}>
                  <MaterialCommunityIcons name="email-plus-outline" size={22} color={accent} />
                </Pressable>
              ) : null}
              {isFamily && !readOnly && onUpdateDailySaldo ? (
                <Pressable accessibilityRole="button" accessibilityLabel={t("Edytuj dzienny limit: {name}", { name: person.name })} onPress={() => openEditor(index, person.dailySaldo ?? 0, false)} hitSlop={8}>
                  <MaterialCommunityIcons name="pencil-outline" size={22} color={accent} />
                </Pressable>
              ) : null}
              {isFamily && !readOnly && onUpdateWalletBalance ? (
                <Pressable accessibilityRole="button" accessibilityLabel={t("Edytuj saldo osobiste: {name}", { name: person.name })}
                  onPress={() => openEditor(index, balance ?? null, true)} hitSlop={8}>
                  <MaterialCommunityIcons name="wallet-outline" size={22} color={accent} />
                </Pressable>
              ) : null}
              {readOnly ? null : (
              <Pressable onPress={() => onRemove(index)} hitSlop={8}>
                <MaterialCommunityIcons name="close-circle" size={22} color={colors.iconMuted} />
              </Pressable>
              )}
            </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  modalBackdrop: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: colors.overlay },
  modalCard: { borderRadius: 20, padding: 24, gap: 16 },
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
