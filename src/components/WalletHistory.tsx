import type { AppColors } from "../helpers/colors";
import { transactionLabel } from "../helpers/transactionLabel";
import { useLanguage } from "../i18n/language";
import { useTranslation } from "../i18n/messages";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, Text } from "react-native-paper";
import { Member, Transaction, User } from "../db/interfaces";
import { useAccent, useThemeStyles } from "../contexts/ThemeContext";
import { useMoney } from "../helpers/useMoney";
import { ownerLabel } from "../helpers/owners";
import { parsePickedDate } from "../helpers/dates";
import { walletHistoryDays } from "../helpers/walletHistory";

export default function WalletHistory({ profile, entries, members }: { profile: User | null; entries: Transaction[]; members: Member[] }) {
  const styles = useThemeStyles(createStyles);
  const { locale } = useLanguage();
  const t = useTranslation();
  const { formatMoney } = useMoney();
  const { accent, surfaces, colors } = useAccent();
  const [visibleDays, setVisibleDays] = useState(7);
  const days = walletHistoryDays(profile, entries);
  return <View style={styles.days}>
      <Text style={styles.hint}>{t("Wpływy, wydatki, korekty salda i usunięcia transakcji według dni. Zaplanowane przyszłe operacje pojawią się w swoim dniu. Historia transakcji odzwierciedla ich aktualne dane.")}</Text>
      <Text style={styles.hint}>{t("Ręczne korekty zapisujemy od wprowadzenia historii. Dla starszego portfela dostępny jest ostatni znany stan.")}</Text>
      {days.length ? days.slice(0, visibleDays).map(day => <View key={day.date} style={[styles.day, { borderColor: surfaces.border }]}>
        <Text style={styles.title}>{parsePickedDate(day.date).toLocaleDateString(locale)}</Text>
        {day.transactions.length ? <Text style={styles.hint}>{t("Wpływy: {income} · Wydatki: {expense}", { income: formatMoney(day.income), expense: formatMoney(day.expense) })}</Text> : null}
        {day.adjustments.some(item => item.before != null) ? <Text style={styles.hint}>{t("Zmiana przez korekty: {amount}", { amount: (day.correction > 0 ? "+" : "") + formatMoney(day.correction) })}</Text> : null}
        {day.adjustments.map(item => <View key={item.id} style={[styles.adjustment, { backgroundColor: surfaces.surfaceStrong }]}>
          <Text style={styles.title}>{item.reason === "transaction_updated" ? t("Edycja transakcji") : item.reason === "transaction_deleted" ? (item.deletedTransaction?.type === "income" ? t("Usunięcie wpływu") : t("Usunięcie wydatku")) : item.createdAt == null ? t("Ostatni znany stan") : item.before == null ? t("Ręczne ustawienie salda") : item.before === item.after ? t("Ręczny zapis salda bez zmiany") : t("Ręczna korekta salda")}</Text>
          {item.editedTransaction ? <Text style={styles.hint}>{item.editedTransaction.after.name || t(item.editedTransaction.after.category)}{" · "}{formatMoney(item.editedTransaction.before.amount)} → {formatMoney(item.editedTransaction.after.amount)}</Text> : null}
          {item.deletedTransaction ? <Text style={styles.hint}>{item.deletedTransaction.name || t(item.deletedTransaction.category)} · {parsePickedDate(item.deletedTransaction.date).toLocaleDateString(locale)}{" · "}{item.deletedTransaction.type === "expense" ? "+" : "−"}{formatMoney(item.deletedTransaction.amount)}</Text> : null}
          <Text style={[styles.amount, { color: accent }]}>{item.before == null ? formatMoney(item.after) : formatMoney(item.before) + " → " + formatMoney(item.after)}</Text>
          {item.createdAt ? <Text style={styles.hint}>{new Date(item.createdAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</Text> : null}
        </View>)}
        {day.transactions.map(item => <View key={item.id} style={styles.transaction}>
          <View style={styles.copy}>
            <Text style={styles.label}>{transactionLabel(item, t)}</Text>
            <Text style={styles.hint}>{t(item.category)}{profile?.accountType === "family" ? " · " + ownerLabel(item.memberId, members, t("Wspólny")) : ""}</Text>
          </View>
          <Text style={[styles.transactionAmount, { color: item.type === "income" ? colors.positive : colors.negative }]}>{item.type === "income" ? "+" : "−"}{formatMoney(item.amount)}</Text>
        </View>)}
      </View>) : <Text style={styles.hint}>{t("Brak zapisów w historii portfela.")}</Text>}
      {days.length > visibleDays ? <Button onPress={() => setVisibleDays(count => count + 7)} textColor={accent}>{t("Pokaż wcześniejsze dni")}</Button> : null}
  </View>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  title: { fontFamily: "MontserratSemiBold", fontSize: 14, color: colors.secondary, flexShrink: 1 },
  days: { gap: 20 },
  day: { borderTopWidth: 1, paddingTop: 20, gap: 14 },
  hint: { fontFamily: "PoppinsRegular", color: colors.muted, fontSize: 12, lineHeight: 19 },
  adjustment: { padding: 16, borderRadius: 14, gap: 10 },
  amount: { fontFamily: "MontserratSemiBold", fontSize: 19 },
  transaction: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 },
  copy: { flex: 1, gap: 4 },
  label: { fontFamily: "PoppinsRegular", fontSize: 14, color: colors.secondary },
  transactionAmount: { fontFamily: "MontserratSemiBold", fontSize: 14, flexShrink: 1 },
});
