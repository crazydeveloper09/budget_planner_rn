import type { AppColors } from "../../helpers/colors";
import { useLanguage } from "../../i18n/language";
import { useTranslation } from "../../i18n/messages";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useKeyboardVisible } from "../../helpers/useKeyboardVisible";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import React, { useMemo, useState } from "react";
import { Alert, FlatList, Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFinance } from "../../contexts/FinanceContext";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import ReceiptPreviewModal from "../../components/ReceiptPreviewModal";
import EditEntryModal from "../../components/EditEntryModal";
import { useProfile } from "../../contexts/ProfileContext";
import { Receipt } from "../../db/interfaces";
import { useMoney } from "../../helpers/useMoney";
import AddReceiptModal from "./AddReceiptModal";

function formatDay(iso: string, locale: string) {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  return new Date(year, month - 1, day).toLocaleDateString(locale);
}

function monthKey(iso: string) {
  return iso.slice(0, 7);
}

function monthLabel(key: string, locale: string) {
  const [year, month] = key.split("-").map(Number);
  if (!year || !month) return key;
  const label = new Date(year, month - 1, 1).toLocaleDateString(locale, {
    month: "long",
    year: "numeric",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

const ReceiptsIndexScreen: React.FC = () => {
  const styles = useThemeStyles(createStyles);
  const { locale } = useLanguage();
  const t = useTranslation();
  const { formatMoney } = useMoney();
  const { accent, surfaces, accentFill } = useAccent();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const keyboardVisible = useKeyboardVisible();
  const menuClearance = Math.max(tabBarHeight, Math.max(insets.bottom, 8) + 80);
  const { entries, receipts, removeReceipt, updateEntry } = useFinance();
  const { profile } = useProfile();
  const loanEntries = useMemo(() => new Set(entries.filter((entry) => entry.loanPaymentKey).map((entry) => entry.id)), [entries]);
  const [open, setOpen] = useState<Receipt | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Receipt | null>(null);
  const linkedEntry = editing?.entryId == null ? null : entries.find((entry) => entry.id === editing.entryId && entry.type === "expense") ?? null;
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState<string | null>(null);
  const [category, setCategory] = useState<string | null>(null);

  const thisMonth = monthKey(new Date().toISOString().slice(0, 10));
  const months = useMemo(() => {
    const keys = Array.from(new Set(receipts.map((item) => monthKey(item.date)))).sort().reverse();
    if (!keys.includes(thisMonth)) keys.unshift(thisMonth);
    return keys;
  }, [receipts, thisMonth]);
  const categories = useMemo(
    () => Array.from(new Set(receipts.map((item) => item.category).filter(Boolean)))
      .sort((a, b) => t(a).localeCompare(t(b), locale)),
    [locale, receipts, t]
  );

  const data = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return receipts.filter((item) => {
      if (month && monthKey(item.date) !== month) return false;
      if (category && item.category !== category) return false;
      if (!needle) return true;
      const hay = `${item.name} ${t(item.category)} ${item.category} ${item.ownerName ?? ""} ${item.amount}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [category, month, query, receipts, t]);

  const filtersOn = Boolean(query.trim() || month || category);

  const confirmDelete = (id: string) => {
    Alert.alert(t("Usunąć paragon?"), t("Zdjęcie zniknie z telefonu i z rodzinnego budżetu."), [
      { text: t("Anuluj"), style: "cancel" },
      {
        text: t("Usuń"),
        style: "destructive",
        onPress: () => {
          setOpen(null);
          void removeReceipt(id);
        },
      },
    ]);
  };

  return (
    <View style={styles.root}>
      <View style={styles.toolbar}>
        <TextInput
          mode="outlined"
          placeholder={t("Szukaj sklepu, kategorii, kwoty…")}
          value={query}
          onChangeText={setQuery}
          dense
          style={styles.search}
          outlineColor={surfaces.border}
          activeOutlineColor={accent}
          left={<TextInput.Icon icon="magnify" />}
          right={query ? <TextInput.Icon icon="close" onPress={() => setQuery("")} /> : undefined}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Pressable
            onPress={() => setMonth(null)}
            style={[styles.chip, { borderColor: surfaces.border }, !month && { borderColor: accent, backgroundColor: surfaces.surfaceStrong }]}
          >
            <Text style={[styles.chipText, !month && { color: accent }]}>{t("Wszystkie daty")}</Text>
          </Pressable>
          {months.map((key) => (
            <Pressable
              key={key}
              onPress={() => setMonth((current) => (current === key ? null : key))}
              style={[
                styles.chip,
                { borderColor: surfaces.border },
                month === key && { borderColor: accent, backgroundColor: surfaces.surfaceStrong },
              ]}
            >
              <Text style={[styles.chipText, month === key && { color: accent }]}>
                {key === thisMonth ? t("Ten miesiąc") : monthLabel(key, locale)}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
        {categories.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Pressable
              onPress={() => setCategory(null)}
              style={[styles.chip, { borderColor: surfaces.border }, !category && { borderColor: accent, backgroundColor: surfaces.surfaceStrong }]}
            >
              <Text style={[styles.chipText, !category && { color: accent }]}>{t("Wszystkie kategorie")}</Text>
            </Pressable>
            {categories.map((item) => (
              <Pressable
                key={item}
                onPress={() => setCategory((current) => (current === item ? null : item))}
                style={[
                  styles.chip,
                  { borderColor: surfaces.border },
                  category === item && { borderColor: accent, backgroundColor: surfaces.surfaceStrong },
                ]}
              >
                <Text style={[styles.chipText, category === item && { color: accent }]}>{t(item)}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
      </View>

      {receipts.length === 0 ? (
        <Text style={styles.empty}>
          {t("Tu zbierają się zdjęcia paragonów. Dodaj pierwsze plusem na dole albo przy wydatku w Podsumowaniu.")}
        </Text>
      ) : data.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.empty}>{t("Nic nie pasuje do filtrów.")}</Text>
          {filtersOn ? (
            <Pressable
              onPress={() => {
                setQuery("");
                setMonth(null);
                setCategory(null);
              }}
            >
              <Text style={[styles.clear, { color: accent }]}>{t("Wyczyść filtry")}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <FlatList
          data={data}
          keyExtractor={(item) => item.id}
          numColumns={2}
          contentContainerStyle={[styles.list, { paddingBottom: menuClearance + 96 }]}
          columnWrapperStyle={styles.row}
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: surfaces.surface, borderColor: surfaces.border }]}>
              <Pressable onPress={() => setOpen(item)} onLongPress={() => confirmDelete(item.id)}>
                <Image source={{ uri: item.uri }} style={styles.image} />
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {item.name || t(item.category)}
                </Text>
                {item.standalone ? <Text style={styles.meta}>{t("Poza planem wydatków")}</Text> : null}
                <Text style={[styles.meta, { color: accent }]} numberOfLines={2}>
                  {formatDay(item.date, locale)} · {formatMoney(item.amount)}
                </Text>
              </Pressable>
              {item.entryId === null || !loanEntries.has(item.entryId) ? <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("Edytuj paragon")}
                onPress={() => setEditing(item)}
                style={styles.editButton}
              >
                <MaterialCommunityIcons name="pencil-outline" size={18} color={accent} />
                <Text style={{ color: accent }}>{t("Edytuj")}</Text>
              </Pressable> : null}
            </View>
          )}
        />
      )}

      {!keyboardVisible ? <Pressable accessibilityRole="button" accessibilityLabel={t("Dodaj paragon")} onPress={() => setAdding(true)} style={[styles.fab, { backgroundColor: accentFill, bottom: menuClearance + 20 }]}>
        <MaterialCommunityIcons name="plus" size={28} color="#fff" />
      </Pressable> : null}

      <AddReceiptModal visible={adding} onClose={() => setAdding(false)} />
      {editing && editing.entryId === null ? (
        <AddReceiptModal key={editing.id} visible receipt={editing} onClose={() => setEditing(null)} />
      ) : null}
      <EditEntryModal
        entry={linkedEntry}
        showDate
        showOwnerPicker={profile?.accountType === "family"}
        onClose={() => setEditing(null)}
        onSave={async (input) => {
          if (linkedEntry) await updateEntry(linkedEntry.id, input);
        }}
      />
      <ReceiptPreviewModal
        receipt={open}
        onClose={() => setOpen(null)}
        onDelete={(id) => confirmDelete(id)}
      />
    </View>
  );
};

const createStyles = (colors: AppColors) => StyleSheet.create({
  editButton: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 44, paddingHorizontal: 10 },
  root: { flex: 1, backgroundColor: colors.background },
  toolbar: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
  },
  search: {
    backgroundColor: colors.input,
    marginBottom: 8,
  },
  chips: {
    gap: 8,
    paddingBottom: 8,
    paddingRight: 8,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: {
    fontFamily: "MontserratSemiBold",
    fontSize: 13,
    color: colors.muted,
  },
  emptyWrap: { padding: 20 },
  empty: {
    fontFamily: "PoppinsRegular",
    fontSize: 14,
    color: colors.muted,
    lineHeight: 20,
    padding: 20,
  },
  clear: {
    fontFamily: "MontserratSemiBold",
    fontSize: 15,
    paddingHorizontal: 20,
  },
  list: {
    padding: 12,
    paddingBottom: 96,
  },
  row: {
    gap: 10,
    marginBottom: 10,
  },
  card: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 16,
    overflow: "hidden",
    paddingBottom: 10,
  },
  image: {
    width: "100%",
    height: 150,
    backgroundColor: colors.divider,
  },
  cardTitle: {
    fontFamily: "MontserratSemiBold",
    fontSize: 14,
    color: colors.text,
    marginTop: 8,
    paddingHorizontal: 10,
  },
  meta: {
    fontFamily: "PoppinsRegular",
    fontSize: 12,
    marginTop: 2,
    paddingHorizontal: 10,
  },
  fab: {
    position: "absolute",
    right: 18,
    bottom: 22,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
    shadowColor: "#1f1220",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
});

export default ReceiptsIndexScreen;
