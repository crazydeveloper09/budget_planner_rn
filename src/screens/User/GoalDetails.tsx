import type { AppColors } from "../../helpers/colors";
import { useLanguage } from "../../i18n/language";
import { useTranslation } from "../../i18n/messages";
import GoalPriorityPicker from "../../components/GoalPriorityPicker";
import GoalCategoryPicker, { goalCategoryIcon } from "../../components/GoalCategoryPicker";
import { SafeAreaView } from "react-native-safe-area-context";
import DateTimePickerModal from "react-native-modal-datetime-picker";
import React, { useEffect, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Button, IconButton, Text, TextInput } from "react-native-paper";
import { FinanceDisclosure } from "../../components/FinanceDisclosure";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useProfile } from "../../contexts/ProfileContext";
import { useFinance } from "../../contexts/FinanceContext";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import { dateAfterDays, daysBetween, goalLimitScenario, goalPlan } from "../../helpers/goalPlan";
import { parseAmount } from "../../helpers/money";
import { useMoney } from "../../helpers/useMoney";
import { parsePickedDate, toIsoDate } from "../../helpers/dates";

type Routes = { GoalDetails: { goalId: string } };
export default function GoalDetailsScreen() {
  const styles = useThemeStyles(createStyles);
  const { locale } = useLanguage();
  const t = useTranslation();
  const { currency, formatMoney } = useMoney();
  const { params } = useRoute<RouteProp<Routes, "GoalDetails">>();
  const navigation = useNavigation();
  const { profile, members, goals, updateGoal, canAdmin } = useProfile();
  const { entries } = useFinance();
  const { accent, surfaces, colors, accentFill, isDark } = useAccent();
  const planTint = surfaces.surface;
  const appearance = { divider: surfaces.border };
  const insets = useSafeAreaInsets();
  const goal = goals.find(item => item.id === params.goalId);
  const [limitDraft, setLimitDraft] = useState<string | null>(null);
  const [cuts, setCuts] = useState<string[]>([]);
  const [panel, setPanel] = useState<"edit" | "simulation" | "advice" | null>(null);
  const [cadence, setCadence] = useState<"month" | "week" | "day">("month");
  const [titleDraft, setTitleDraft] = useState("");
  const [targetDraft, setTargetDraft] = useState("");
  const [priorityDraft, setPriorityDraft] = useState(2);
  const [categoryDraft, setCategoryDraft] = useState("Inne");
  const [deadlineDraft, setDeadlineDraft] = useState<string | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { navigation.setOptions({ headerTitle: t("Plan celu") }); }, [navigation, t]);
  const dateLabel = (date: string | null) => date
    ? parsePickedDate(date).toLocaleDateString(locale)
    : t("Brak prognozy");
  if (!goal) return <View style={styles.content}><Text style={styles.hint}>{t("Ten cel jest niedostępny lub został usunięty.")}</Text></View>;
  const plan = goalPlan(goal, profile, members, entries, toIsoDate(new Date()), goals);
  const suggestion = goalLimitScenario(plan.limit, plan.averageDailySpent, plan.fundingNeeded, plan.limit, plan.overdue ? null : plan.requiredDaily);
  const candidate = limitDraft == null ? suggestion.suggestedLimit : parseAmount(limitDraft);
  const limitScenario = candidate == null ? null : goalLimitScenario(plan.limit, plan.averageDailySpent, plan.fundingNeeded, candidate, plan.overdue ? null : plan.requiredDaily);
  const extraDaily = plan.suggestions.filter(item => cuts.includes(item.category)).reduce((sum, item) => sum + item.dailyCut, 0);
  const scenarioDaily = (plan.dailySaving ?? 0) + extraDaily;
  const scenarioDays = scenarioDaily > 0 ? Math.ceil(plan.fundingNeeded / scenarioDaily) : null;
  const scenarioDate = plan.remaining === 0 ? toIsoDate(new Date()) : scenarioDays == null ? null : dateAfterDays(toIsoDate(new Date()), scenarioDays);
  const progress = goal.targetAmount > 0 ? Math.min(1, Math.max(0, plan.saved / goal.targetAmount)) : 1;
  const today = toIsoDate(new Date());
  const deadlineDays = goal.deadline ? daysBetween(today, goal.deadline) : null;
  const scale = cadence === "month" ? 30 : cadence === "week" ? 7 : 1;
  const cadenceLabels = { month: t("Miesięcznie"), week: t("Tygodniowo"), day: t("Dziennie") };
  const cadenceLabel = cadenceLabels[cadence].toLocaleLowerCase(locale);
  const cadenceUnit = t(cadence === "month" ? "/ mies." : cadence === "week" ? "/ tydz." : "/ dzień");
  const priority = t(goal.priority === 3 ? "Wysoki" : goal.priority === 1 ? "Niski" : "Standardowy");
  const required = plan.requiredDaily == null ? null : Math.ceil(plan.requiredDaily * scale * 100) / 100;
  const pace = plan.dailySaving == null ? null : plan.dailySaving * scale;
  const onTrack = !plan.overdue && plan.requiredDaily != null && plan.dailySaving != null && plan.dailySaving >= plan.requiredDaily;
  const statusColor = plan.remaining === 0 || onTrack ? colors.positive : colors.warning;
  const openEditor = () => { setTitleDraft(goal.title); setTargetDraft(String(goal.targetAmount).replace(".", ",")); setDraft(String(goal.savedAmount).replace(".", ",")); setCategoryDraft(goal.category ?? "Inne"); setPriorityDraft(goal.priority ?? 2); setDeadlineDraft(goal.deadline); setPanel("edit"); };
  const row = (icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"], label: string, value: string, color?: string) => <View key={label} style={[styles.planRow, { borderBottomColor: surfaces.border }]}><MaterialCommunityIcons name={icon} size={22} color={accent} /><Text style={styles.rowLabel}>{label}</Text><Text style={[styles.rowValue, color ? { color } : null]}>{value}</Text></View>;
  return <View style={styles.screen}>
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) + 104 }]}>
      <View style={[styles.summary, { backgroundColor: surfaces.surface, borderColor: surfaces.border }]}>
        <View style={styles.summaryTop}>
          <View style={[styles.goalIcon, { backgroundColor: surfaces.surfaceStrong }]}><MaterialCommunityIcons name={goalCategoryIcon(goal.category)} size={43} color={accent} /></View>
          <View style={styles.summaryCopy}><Text style={styles.heroTitle}>{goal.title}</Text><Text style={styles.hint}>{t("Cel oszczędnościowy")}</Text><Text style={styles.targetValue}>{formatMoney(goal.targetAmount)}</Text></View>
          {canAdmin ? <IconButton icon="pencil-outline" iconColor={accent} containerColor={surfaces.surfaceStrong} size={21} accessibilityLabel={t("Edytuj cel")} onPress={openEditor} /> : null}
        </View>
        <View style={styles.progressRow}><View style={[styles.progressTrack, { backgroundColor: surfaces.border }]} accessibilityRole="progressbar" accessibilityLabel={t("Szacowany postęp celu")} accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}><View style={[styles.progressFill, { backgroundColor: accentFill, width: `${progress * 100}%` }]} /></View><Text style={styles.percent}>{Math.round(progress * 100)}%</Text></View>
        <View style={styles.summaryFooter}><Text style={styles.footerValue}>{t("Odłożone:")}{" "}<Text style={styles.bold}>{formatMoney(plan.saved)}</Text></Text><Text style={styles.footerValue}>{t("Pozostało:")}{" "}<Text style={styles.bold}>{formatMoney(plan.remaining)}</Text></Text></View>
        <Text style={styles.small}>{t("Postęp obejmuje szacunek z niewykorzystanych limitów.")}</Text>
      </View>
      <Text style={styles.sectionTitle}>{t("Plan osiągnięcia celu")}</Text>
      <View style={[styles.queueNotice, { backgroundColor: planTint }]}><MaterialCommunityIcons name="sort-variant" size={21} color={accent} /><Text style={styles.queueText}>
        {t("Priorytet: {priority}.", { priority })}{" "}
        {plan.aheadCount > 0 && plan.remaining > 0
          ? t("Przed tym celem: {count} · pozostało do sfinansowania {amount}. Prognoza uwzględnia tę kolejkę.", { count: plan.aheadCount, amount: formatMoney(plan.aheadAmount) })
          : t("Ten cel nie czeka na sfinansowanie innych celów.")}
      </Text></View>
      <View style={styles.cadences}>{(["month", "week", "day"] as const).map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: cadence === value }} onPress={() => setCadence(value)} style={[styles.cadence, { backgroundColor: cadence === value ? accentFill : planTint }]}><MaterialCommunityIcons name="calendar-outline" size={18} color={cadence === value ? "#fff" : accent} /><Text style={[styles.cadenceText, { color: cadence === value ? "#fff" : colors.secondary }]}>{cadenceLabels[value]}</Text></Pressable>)}</View>
      <View style={[styles.callout, { backgroundColor: planTint }]}><MaterialCommunityIcons name="bullseye-arrow" size={36} color={accent} /><Text style={styles.calloutText}>
        {plan.remaining === 0 ? t("Według zapisanego postępu cel jest osiągnięty.")
          : plan.overdue ? t("Termin celu minął. Ustaw nową datę, aby przeliczyć plan.")
          : required != null
            ? t("Odkładaj {amount} {cadence}, aby osiągnąć cel do {date}.", { amount: formatMoney(required), cadence: cadenceLabel, date: dateLabel(goal.deadline) })
            : t("Dodaj termin celu, aby wyliczyć wymaganą kwotę odkładania.")}
      </Text></View>
      <View>
        {row("calendar-check-outline", t("Wybrany termin"), goal.deadline ? dateLabel(goal.deadline) : t("Nie ustawiono"))}
        {row("clock-outline", t("Pozostały czas"), deadlineDays == null ? "—" : deadlineDays < 0 ? t("Termin minął") : deadlineDays === 0 ? t("Dzisiaj") : t("Dni: {count}", { count: deadlineDays }))}
        {row("database-outline", t(plan.aheadCount > 0 ? "Wymagane dla kolejki" : "Wymagane odkładanie"), plan.overdue || required == null ? "—" : `${formatMoney(required)} ${cadenceUnit}`)}
        {row("chart-bar", t("Tempo wspólnej puli"), pace == null ? t("Brak danych") : `${formatMoney(pace)} ${cadenceUnit}`, onTrack ? colors.positive : undefined)}
      </View>
      <View style={[styles.status, { backgroundColor: plan.remaining === 0 || onTrack ? colors.positiveSurface : colors.warningSurface }]}><MaterialCommunityIcons name={plan.remaining === 0 || onTrack ? "rocket-launch-outline" : "information-outline"} size={29} color={statusColor} /><View style={styles.summaryCopy}><Text style={[styles.title, { color: statusColor }]}>{plan.remaining === 0 ? t("Cel osiągnięty według szacunku") : onTrack ? t("Tempo wystarcza do terminu") : plan.overdue ? t("Plan wymaga nowego terminu") : plan.dailySaving == null ? t("Potrzebujemy historii wydatków") : goal.deadline ? t("Sprawdź plan oszczędzania") : t("Ustal termin swojego celu")}</Text><Text style={styles.hint}>{plan.remaining === 0 ? t("Sprawdź rzeczywisty stan odłożonych pieniędzy.") : plan.estimatedDate ? t("Przy obecnym tempie przewidywany termin to {date}.", { date: dateLabel(plan.estimatedDate) }) : t("Prognoza pojawi się, gdy zapisane wydatki pozwolą wyliczyć dodatnie tempo oszczędzania.")}</Text></View></View>
      <FinanceDisclosure><Text style={styles.hint}>
        {[
          t("Odłożone ręcznie: {saved}. Szacunek z limitów: {estimated}.", { saved: formatMoney(goal.savedAmount), estimated: formatMoney(plan.autoSaved) }),
          t("To nie jest potwierdzony stan oszczędności. Szacowana nadwyżka jest dzielona raz, według priorytetu i kolejności dodania."),
          t("Tempo wynika z zapisów: {count} dni od {date}. Dni bez zapisów obniżają średnie wydatki.", { count: plan.observedDays, date: dateLabel(plan.from) }),
          t("Miesiąc w przeliczeniu oznacza 30 dni, tydzień 7 dni. Prognoza zakłada podobne wydatki i nie gwarantuje dostępności pieniędzy."),
        ].join(" ")}
      </Text></FinanceDisclosure>
      <View style={styles.bottomActions}><Button mode="outlined" icon={({ color }) => <MaterialCommunityIcons name="calculator-variant-outline" size={22} color={color} />} style={[styles.bottomButton, { borderColor: accent }]} textColor={accent} compact labelStyle={styles.bottomButtonLabel} contentStyle={styles.buttonContent} onPress={() => setPanel("simulation")}>{t("Symulacja")}</Button><Button mode="contained" icon={({ color }) => <MaterialCommunityIcons name="lightbulb-outline" size={22} color={color} />} style={styles.bottomButton} buttonColor={accentFill} textColor="#fff" compact labelStyle={styles.bottomButtonLabel} contentStyle={styles.buttonContent} onPress={() => setPanel("advice")}>{t("Porady")}</Button></View>
    </ScrollView>
    <Modal visible={panel != null} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => { if (!saving) { setDateOpen(false); setPanel(null); } }}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.modalHeader}><Text style={styles.sectionTitle}>{panel === "edit" ? t("Edytuj cel") : panel === "simulation" ? t("Symulacja oszczędzania") : t("Porady dla Twojego celu")}</Text><IconButton icon="close" iconColor={accent} accessibilityLabel={t("Zamknij")} disabled={saving} onPress={() => { setDateOpen(false); setPanel(null); }} /></View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) + 24 }]}>
          {panel === "edit" ? <View style={styles.group}>
            <TextInput mode="outlined" label={t("Nazwa celu")} value={titleDraft} onChangeText={setTitleDraft} disabled={saving} />
            <GoalCategoryPicker value={categoryDraft} onChange={setCategoryDraft} />
            <GoalPriorityPicker value={priorityDraft} onChange={setPriorityDraft} />
            <TextInput mode="outlined" label={`${t("Kwota docelowa")} (${currency})`} value={targetDraft} onChangeText={setTargetDraft} keyboardType="decimal-pad" disabled={saving} />
            <TextInput mode="outlined" label={`${t("Ręcznie odłożone")} (${currency})`} value={draft} onChangeText={setDraft} keyboardType="decimal-pad" disabled={saving} />
            <Button mode="outlined" icon="calendar-outline" textColor={accent} disabled={saving} onPress={() => setDateOpen(true)}>{deadlineDraft ? dateLabel(deadlineDraft) : t("Ustaw termin celu")}</Button>
            {deadlineDraft ? <Button disabled={saving} onPress={() => setDeadlineDraft(null)}>{t("Usuń termin")}</Button> : null}
            <Button mode="contained" buttonColor={accentFill} textColor="#fff" loading={saving} disabled={saving || !titleDraft.trim() || parseAmount(targetDraft) == null || (parseAmount(targetDraft) ?? 0) <= 0 || parseAmount(draft) == null} onPress={async () => {
              const target = parseAmount(targetDraft), saved = parseAmount(draft); if (target == null || target <= 0 || saved == null || saving) return;
              setSaving(true); try { await updateGoal(goal.id, { title: titleDraft.trim(), category: categoryDraft, priority: priorityDraft, targetAmount: target, savedAmount: saved, deadline: deadlineDraft }); setPanel(null); } catch { Alert.alert(t("Nie zapisano celu"), t("Spróbuj ponownie.")); } finally { setSaving(false); }
            }}>{t("Zapisz zmiany")}</Button>
          </View> : null}
          {panel === "simulation" ? <>
    {plan.remaining > 0 ? <View style={[styles.card, { borderColor: appearance.divider }]}>
      <View style={styles.sectionHeading}><Text style={styles.title}>{profile?.accountType === "family" ? t("Limit rodziny") : t("Zmiana dziennego limitu")}</Text></View>
      <Text style={styles.hint}>{t("Obecny limit: {amount} / dzień.", { amount: formatMoney(plan.limit) })}{" "}{plan.averageDailySpent != null ? t("Średnie wydatki: {amount} / dzień.", { amount: formatMoney(plan.averageDailySpent) }) : t("Brak historii — poniżej pokazujemy wyłącznie wariant budżetu.")}</Text>
      <Text style={styles.hint}>{plan.requiredDaily != null && !plan.overdue ? t("Aby odkładać wymaganą kwotę do terminu, na codzienne wydatki powinno zostawać najwyżej:") : t("Sprawdź wariant wydawania o 20% mniej niż dotychczas:")}</Text>
      <Text style={[styles.value, { color: accent }]}>{formatMoney(suggestion.suggestedLimit)}{" "}{t("/ dzień")}</Text>
      {suggestion.impossible ? <Text style={styles.hint}>{t("Sam niższy limit nie wystarczy do terminu. Nawet przy zerowych wydatkach brakuje {amount} dziennie. Rozważ późniejszy termin, tańszy cel lub dodatkowe środki.", { amount: formatMoney(suggestion.shortfall) })}</Text> : null}
      <TextInput outlineStyle={styles.inputOutline} style={{ backgroundColor: surfaces.surface }} outlineColor={surfaces.border} activeOutlineColor={accent} mode="outlined" label={t(profile?.accountType === "family" ? "Sprawdź wspólny limit rodziny ({currency}/dzień)" : "Sprawdź inny limit ({currency}/dzień)", { currency })} keyboardType="decimal-pad" value={limitDraft ?? String(suggestion.suggestedLimit).replace(".", ",")} onChangeText={setLimitDraft} />
      {limitScenario ? <View style={[styles.scenario, { backgroundColor: planTint }]} accessibilityLiveRegion="polite">
        <Text style={styles.title}>{t("Przy takim limicie")}</Text>
        <Text style={[styles.value, { color: accent }]}>{dateLabel(limitScenario.date)}</Text>
        <Text style={styles.hint}>{t("Możliwe odkładanie: {amount} dziennie.", { amount: formatMoney(limitScenario.dailySaving) })}{" "}{limitScenario.days != null ? t("Około {count} dni do celu.", { count: limitScenario.days }) : t("Ten wariant nie daje nadwyżki.")}</Text>
        {limitScenario.meetsDeadline != null ? <Text style={styles.hint}>{limitScenario.meetsDeadline ? t("Ten wariant pozwala zdążyć do terminu przy przyjętych założeniach.") : t("Ten wariant nie wystarczy do wybranego terminu.")}</Text> : null}
      </View> : <Text style={styles.hint}>{t("Wpisz poprawną kwotę limitu.")}</Text>}
      <FinanceDisclosure title={t("Założenia symulacji")}><Text style={styles.hint}>{t("Symulacja zachowuje obecny postęp i dotychczasowy budżet jako punkt odniesienia. Zakłada rzeczywiste ograniczenie wydatków do nowego limitu. Samo wpisanie niższego limitu nie odkłada pieniędzy. Scenariusze kategorii w poradach liczymy osobno.")}</Text></FinanceDisclosure>
      {canAdmin ? <Button style={[styles.button, { borderColor: accent }]} mode="outlined" textColor={accent} disabled={candidate == null} onPress={() => { setPanel(null); navigation.navigate({ name: "DailyBudget", params: { suggestedLimit: candidate } } as never); }}>{profile?.accountType === "family" ? t("Przejdź do limitów rodziny") : t("Przejdź do zmiany limitu")}</Button> : null}
    </View> : null}
            {plan.remaining === 0 ? <Text style={styles.hint}>{t("Według zapisanego postępu cel został osiągnięty. Symulacja nie jest potrzebna.")}</Text> : null}
          </> : null}
          {panel === "advice" ? <>
    <View style={[styles.card, { borderColor: appearance.divider }]}>
      <View style={styles.sectionHeading}><Text style={styles.title}>{t("Gdzie ograniczyć wydatki")}</Text></View>
      <Text style={styles.hint}>{t("Wybierz kategorie, w których możesz ograniczyć wydatki o 20%. To symulacja — nie zmienia Twoich limitów ani zapisanych operacji.")}</Text>
      {plan.suggestions.length ? plan.suggestions.map(item => <Pressable key={item.category} accessibilityRole="checkbox" accessibilityState={{ checked: cuts.includes(item.category) }} accessibilityLabel={t("{category}, oszczędność {amount} dziennie", { category: t(item.category), amount: formatMoney(item.dailyCut) })} onPress={() => setCuts(current => current.includes(item.category) ? current.filter(value => value !== item.category) : [...current, item.category])} style={[styles.category, { borderColor: appearance.divider }]}>
        <MaterialCommunityIcons name={cuts.includes(item.category) ? "checkbox-marked" : "checkbox-blank-outline"} size={23} color={cuts.includes(item.category) ? accent : colors.iconMuted} />
        <View style={styles.categoryCopy}><Text style={styles.title}>{t(item.category)}</Text><Text style={styles.hint}>{t("−20% z {amount}", { amount: formatMoney(item.amount) })}</Text></View>
        <View style={styles.categoryAmount}><Text style={[styles.categoryValue, { color: accent }]}>+{formatMoney(item.dailyCut)}</Text><Text style={styles.hint}>{cadenceLabels.day.toLocaleLowerCase(locale)}</Text></View>
      </Pressable>) : <Text style={styles.hint}>{t("Brak wydatków w kategoriach do porównania. Sugestie pojawią się po zapisaniu codziennych zakupów.")}</Text>}
      {extraDaily > 0 ? <View style={[styles.scenario, { backgroundColor: planTint }]} accessibilityLiveRegion="polite">
        <Text style={styles.title}>{t("Wynik wybranych zmian")}</Text>
        <Text style={[styles.value, { color: accent }]}>{dateLabel(scenarioDate)}</Text>
        <Text style={styles.hint}>{t("Tempo: {amount} dziennie.", { amount: formatMoney(scenarioDaily) })}{plan.days != null && scenarioDays != null ? " " + t("Około {count} dni szybciej.", { count: Math.max(0, plan.days - scenarioDays) }) : ""}</Text>
      </View> : null}
    </View>

            <Text style={styles.hint}>{t("Jeśli ograniczenie wydatków nie wystarczy, rozważ późniejszy termin lub niższą kwotę celu. Wybrane warianty nie zmieniają automatycznie Twojego budżetu.")}</Text>
          </> : null}
        </ScrollView>
        <DateTimePickerModal themeVariant={isDark ? "dark" : "light"} isVisible={dateOpen} mode="date" date={deadlineDraft ? parsePickedDate(deadlineDraft) : new Date()} onConfirm={date => { setDeadlineDraft(toIsoDate(date)); setDateOpen(false); }} onCancel={() => setDateOpen(false)} confirmTextIOS={t("Wybierz")} cancelTextIOS={t("Anuluj")} locale={locale} />
      </SafeAreaView>
    </Modal>
  </View>;
}
const createStyles = (colors: AppColors) => StyleSheet.create({
  queueNotice: { flexDirection: "row", gap: 10, padding: 12, borderRadius: 12, alignItems: "flex-start" },
  queueText: { flex: 1, fontFamily: "PoppinsRegular", fontSize: 11, lineHeight: 18, color: colors.secondary },
  summary: { padding: 16, borderRadius: 22, borderWidth: 1, gap: 14, shadowColor: "#45243f", shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.07, shadowRadius: 5, elevation: 2 },
  summaryTop: { flexDirection: "row", gap: 12, alignItems: "center" },
  goalIcon: { width: 72, height: 72, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  summaryCopy: { flex: 1, gap: 6 },
  targetValue: { fontFamily: "MontserratSemiBold", fontSize: 25, color: colors.text, fontVariant: ["tabular-nums"] },
  progressRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  percent: { fontFamily: "MontserratSemiBold", fontSize: 14, color: colors.text },
  summaryFooter: { flexDirection: "row", justifyContent: "space-between", gap: 10, flexWrap: "wrap" },
  footerValue: { fontFamily: "PoppinsRegular", fontSize: 12, color: colors.secondary },
  bold: { fontFamily: "MontserratSemiBold", color: colors.text },
  small: { fontFamily: "PoppinsRegular", fontSize: 10, lineHeight: 16, color: colors.iconMuted },
  sectionTitle: { fontFamily: "MontserratSemiBold", fontSize: 19, lineHeight: 26, color: colors.text, flexShrink: 1 },
  cadences: { flexDirection: "row", gap: 7 },
  cadence: { flex: 1, paddingVertical: 13, paddingHorizontal: 5, borderRadius: 12, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 5 },
  cadenceText: { fontFamily: "PoppinsRegular", fontSize: 11 },
  callout: { borderRadius: 17, padding: 16, flexDirection: "row", gap: 14, alignItems: "center" },
  calloutText: { fontFamily: "PoppinsRegular", fontSize: 14, lineHeight: 23, color: colors.secondary, flex: 1 },
  planRow: { flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, paddingVertical: 14, flexWrap: "wrap" },
  rowLabel: { flex: 1, fontFamily: "PoppinsRegular", fontSize: 12, color: colors.secondary, minWidth: 100 },
  rowValue: { fontFamily: "MontserratSemiBold", fontSize: 13, color: colors.text, maxWidth: "60%", textAlign: "right" },
  status: { borderRadius: 18, padding: 18, flexDirection: "row", gap: 13, alignItems: "flex-start" },
  bottomActions: { flexDirection: "row", gap: 12, paddingTop: 8, flexWrap: "wrap" },
  bottomButton: { flex: 1, minWidth: 120, borderRadius: 12 },
  buttonContent: { paddingVertical: 1, minHeight: 42 },
  bottomButtonLabel: { fontSize: 12, marginVertical: 9, marginHorizontal: 10 },
  modalHeader: { paddingLeft: 20, paddingRight: 10, paddingTop: 8, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  button: { borderRadius: 12 },
  inputOutline: { borderRadius: 12 },
  sectionHeading: { flexDirection: "row", alignItems: "center", gap: 12 },
  screen: { flex: 1, backgroundColor: colors.background },
  heroTitle: { fontFamily: "MontserratSemiBold", fontSize: 20, lineHeight: 27, color: colors.text },
  progressTrack: { flex: 1, height: 10, borderRadius: 4, backgroundColor: colors.track, overflow: "hidden", marginTop: 8 },
  progressFill: { height: "100%", borderRadius: 4 },
  content: { padding: 16, gap: 18, width: "100%", maxWidth: 640, alignSelf: "center" }, card: { borderTopWidth: 1, paddingTop: 24, paddingBottom: 4, gap: 16 },
  title: { fontFamily: "MontserratSemiBold", fontSize: 16, lineHeight: 24, color: colors.text, flexShrink: 1 },
  hero: { fontFamily: "MontserratSemiBold", fontSize: 40, lineHeight: 54, letterSpacing: -1.5, color: colors.text, fontVariant: ["tabular-nums"] },
  value: { fontFamily: "MontserratSemiBold", fontSize: 21, lineHeight: 30, color: colors.text },
  hint: { fontFamily: "PoppinsRegular", fontSize: 13, lineHeight: 21, color: colors.muted },
  categoryCopy: { flex: 1, gap: 4 },
  categoryAmount: { alignItems: "flex-end", gap: 4 },
  categoryValue: { fontFamily: "MontserratSemiBold", fontSize: 16 },
  group: { gap: 14 }, category: { borderTopWidth: 1, paddingVertical: 16, flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" }, scenario: { borderRadius: 12, padding: 18, gap: 10 },
});
