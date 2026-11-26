import type { AppColors } from "../../helpers/colors";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Button, IconButton, List, Text } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import type { Transaction } from "../../db/interfaces";
import { parsePickedDate } from "../../helpers/dates";
import { formatMonthLabel } from "../../helpers/monthKey";
import { useLanguage } from "../../i18n/language";
import { useTranslation } from "../../i18n/messages";
import { formatDayHeading, groupHistoryDays } from "./helpers/history";

type Filter = "year" | "month";
type Props = {
  days: ReadonlyMap<string, Transaction[]>;
  today: string;
  renderDay: (date: string) => React.ReactNode;
};

export default function HistoryList({ days, today, renderDay }: Props) {
  const styles = useThemeStyles(createStyles);
  const { locale } = useLanguage();
  const t = useTranslation();
  const { accent, surfaces } = useAccent();
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [filter, setFilter] = useState<Filter | null>(null);
  const [expandedYear, setExpandedYear] = useState<string | null>();
  const [expandedMonth, setExpandedMonth] = useState<string | null>();
  const [expandedDay, setExpandedDay] = useState<string | null>();

  const allYears = useMemo(
    () => Array.from(new Set([today.slice(0, 4), ...Array.from(days.keys(), date => date.slice(0, 4))])).sort().reverse(),
    [days, today]
  );
  const monthOptions = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale, { month: "long" });
    return Array.from({ length: 12 }, (_, index) => ({
      value: String(index + 1).padStart(2, "0"),
      label: formatter.format(new Date(2024, index, 1)),
    }));
  }, [locale]);
  const groups = useMemo(() => groupHistoryDays(days.keys(), today, year, month), [days, today, year, month]);
  const showYears = groups.length > 1;
  const showMonths = showYears || (groups[0]?.months.length ?? 0) > 1;
  const todayYear = today.slice(0, 4);
  const todayMonth = today.slice(0, 7);
  const defaultYear = groups.find(group => group.key === todayYear)?.key ?? groups[0]?.key;
  const openYear = expandedYear === undefined ? defaultYear : expandedYear;
  const openDay = expandedDay === undefined ? today : expandedDay;

  const yearTitle = t("Rok");
  const monthTitle = t("Miesiąc");
  const allYearsLabel = t("Wszystkie lata");
  const allMonthsLabel = t("Wszystkie miesiące");
  const monthLabel = monthOptions.find(option => option.value === month)?.label ?? allMonthsLabel;
  const options = filter === "year"
    ? [{ value: "", label: allYearsLabel }, ...allYears.map(value => ({ value, label: value }))]
    : [{ value: "", label: allMonthsLabel }, ...monthOptions];

  const resetExpansion = () => {
    setExpandedYear(undefined);
    setExpandedMonth(undefined);
    setExpandedDay(undefined);
  };

  const applyFilter = (value: string) => {
    if (filter === "year") setYear(value);
    else setMonth(value);
    setFilter(null);
    resetExpansion();
  };

  const groupHeader = (label: string, open: boolean, onPress: () => void, isYear = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      style={[styles.group, isYear && { backgroundColor: surfaces.surfaceStrong }]}
    >
      <Text style={[styles.groupText, { color: accent }]}>{label}</Text>
      <MaterialCommunityIcons name={open ? "chevron-up" : "chevron-down"} size={20} color={accent} />
    </Pressable>
  );

  return (
    <View style={styles.history}>
      <View style={styles.filters}>
        {([
          ["year", yearTitle, year || allYearsLabel],
          ["month", monthTitle, monthLabel],
        ] as const).map(([key, title, value]) => (
          <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${title}, ${value}`}
            onPress={() => setFilter(key)} style={[styles.filter, { borderColor: surfaces.border }]}>
            <Text style={[styles.filterText, { color: accent }]}>{value}</Text>
            <MaterialCommunityIcons name="chevron-down" size={17} color={accent} />
          </Pressable>
        ))}
      </View>
      {groups.length === 0 ? <View style={styles.empty}>
        <Text>{t("Nic nie pasuje do filtrów.")}</Text>
        <Button textColor={accent} onPress={() => { setYear(""); setMonth(""); resetExpansion(); }}>{t("Wyczyść filtry")}</Button>
      </View> : null}
      {groups.map(yearGroup => {
        const yearOpen = !showYears || openYear === yearGroup.key;
        const defaultMonth = yearGroup.months.find(group => group.key === todayMonth)?.key ?? yearGroup.months[0].key;
        const openMonth = expandedMonth === undefined ? defaultMonth : expandedMonth;
        return (
          <View key={yearGroup.key} style={styles.groups}>
            {showYears ? groupHeader(yearGroup.key, yearOpen, () => {
              setExpandedYear(yearOpen ? null : yearGroup.key);
              setExpandedMonth(undefined);
            }, true) : null}
            {yearOpen ? yearGroup.months.map(monthGroup => {
              const monthOpen = !showMonths || openMonth === monthGroup.key;
              return (
                <View key={monthGroup.key} style={styles.groups}>
                  {showMonths ? groupHeader(formatMonthLabel(monthGroup.key, locale), monthOpen, () => {
                    setExpandedMonth(monthOpen ? null : monthGroup.key);
                  }) : null}
                  {monthOpen ? monthGroup.days.map(date => {
                    const todayDay = date === today;
                    const open = date === openDay;
                    const dateLabel = formatDayHeading(parsePickedDate(date), locale);
                    return (
                      <View key={date} style={[styles.day, { borderColor: open ? accent : surfaces.border }]}>
                        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
                          onPress={() => setExpandedDay(open ? null : date)}
                          style={[styles.dayHeader, { backgroundColor: open ? surfaces.surfaceStrong : surfaces.surface }]}>
                          <Text style={[styles.dayTitle, open && { color: accent }]}>
                            {todayDay ? `${t("Dzisiaj")} · ` : ""}{dateLabel}
                          </Text>
                          <MaterialCommunityIcons name={open ? "chevron-up" : "chevron-down"} size={22} color={accent} />
                        </Pressable>
                        {open ? <View style={styles.dayBody}>{renderDay(date)}</View> : null}
                      </View>
                    );
                  }) : null}
                </View>
              );
            }) : null}
          </View>
        );
      })}
      <Modal visible={filter !== null} transparent animationType="fade" onRequestClose={() => setFilter(null)}>
        <SafeAreaView style={styles.overlay}>
          <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={() => setFilter(null)} />
          <View accessibilityViewIsModal style={styles.dialog}>
            <View style={styles.dialogHeader}>
              <Text variant="titleLarge" accessibilityRole="header">{filter === "year" ? yearTitle : monthTitle}</Text>
              <IconButton icon="close" accessibilityLabel={t("Zamknij")} onPress={() => setFilter(null)} />
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              {options.map(option => {
                const selected = option.value === (filter === "year" ? year : month);
                return <List.Item key={option.value} title={option.label} onPress={() => applyFilter(option.value)}
                  accessibilityRole="radio" accessibilityState={{ checked: selected }}
                  right={() => <List.Icon icon={selected ? "radiobox-marked" : "radiobox-blank"} color={accent} />} />;
              })}
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  history: { gap: 12 },
  filters: { flexDirection: "row", gap: 8 },
  filter: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    gap: 6, minHeight: 44, paddingVertical: 7, paddingHorizontal: 10, borderWidth: 1, borderRadius: 12,
  },
  filterText: { flexShrink: 1, fontFamily: "MontserratSemiBold", fontSize: 13 },
  groups: { gap: 8 },
  group: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12,
  },
  groupText: { flexShrink: 1, fontFamily: "MontserratSemiBold", fontSize: 14 },
  day: { borderWidth: 1, borderRadius: 14, overflow: "hidden" },
  dayHeader: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    gap: 8, paddingHorizontal: 12, paddingVertical: 12,
  },
  dayTitle: { flex: 1, fontFamily: "MontserratSemiBold", fontSize: 15, color: colors.text },
  dayBody: { paddingHorizontal: 10, paddingBottom: 12 },
  empty: { alignItems: "center", paddingVertical: 14, gap: 6 },
  overlay: { flex: 1, padding: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.overlay },
  dialog: { width: "100%", maxWidth: 410, maxHeight: "85%", paddingBottom: 10, borderRadius: 20, backgroundColor: colors.panel },
  dialogHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 16, paddingRight: 4 },
});
