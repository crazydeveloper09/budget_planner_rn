import { isAxiosError } from "axios";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { Alert, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from "react-native";
import { ActivityIndicator, Button, IconButton, ProgressBar, Text, TextInput } from "react-native-paper";
import CalendarPicker from "react-native-calendar-picker";
import { useIsFocused } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { familyLevel, occursOn, type FamilyPlanView, type PlanItem } from "../../../server/src/lib/familyPlan";
import { api, sessionSignal } from "../../api/client";
import { useAuth } from "../../contexts/AuthContext";
import { useAccent } from "../../contexts/ThemeContext";
import { parsePickedDate, toIsoDate } from "../../helpers/dates";
import { useLanguage } from "../../i18n/language";
import { useTranslation } from "../../i18n/messages";

type FormKind = PlanItem["kind"] | "reward";
const emptyForm = (kind: FormKind, date: string) => ({
  kind, date, title: "", time: "", memberId: "", repeat: "none", xp: "10", level: "2",
});

export default function FamilyPlanScreen({ token, onExit }: { token?: string; onExit?: () => void } = {}) {
  const t = useTranslation();
  const { colors, surfaces, accent, accentFill } = useAccent();
  const { locale } = useLanguage();
  const { width } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const { household, user } = useAuth();
  const focused = useIsFocused();
  const householdId = household?.id;
  const userId = user?.id;
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [day, setDay] = useState(toIsoDate(new Date()));
  const [calendar, showCalendar] = useState(false);
  const [plan, setPlan] = useState<FamilyPlanView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [memberId, setMemberId] = useState("");
  const [form, setForm] = useState<ReturnType<typeof emptyForm>>();
  const path = token ? "/family-child" : "/family-plan";
  const request = useCallback(() => token
    ? { headers: { Authorization: null, "X-Family-Session": token } }
    : { signal: sessionSignal() }, [token]);

  useEffect(() => {
    setPlan(null);
    setForm(undefined);
    setMemberId("");
    setError(null);
  }, [householdId, userId, token]);

  useEffect(() => {
    if ((!token && (!householdId || !userId)) || !focused) return;
    let active = true;
    const load = async () => {
      try {
        const response = await api.get<FamilyPlanView>(path, request());
        if (active) {
          setPlan(response.data);
          setError(null);
        }
      } catch (failure) {
        if (!active) return;
        const response = isAxiosError(failure) ? failure.response : undefined;
        if (response?.status === 404) {
          setError("Serwer nie udostępnia jeszcze kalendarza rodzinnego.");
        } else if (response?.status === 401 || response?.status === 403) {
          setError(token ? "Sprawdź u rodzica, czy masz dostęp do kalendarza." : "Sprawdź, czy jesteś zalogowany do profilu rodzinnego.");
        } else {
          setError(isAxiosError(failure) && !response
            ? "Brak połączenia z serwerem."
            : "Nie udało się pobrać kalendarza rodzinnego.");
        }
      }
    };
    void load();
    const timer = setInterval(() => void load(), 12000);
    return () => { active = false; clearInterval(timer); };
  }, [focused, householdId, userId, token, path, request, retry]);

  const post = async (data: Record<string, unknown>, after?: (response: { code?: string }) => void) => {
    if (busy) return;
    setBusy(true);
    try {
      const response = await api.post<{ code?: string }>(path, data, request());
      after?.(response.data);
      const refreshed = await api.get<FamilyPlanView>(path, request());
      setPlan(refreshed.data);
      setError(null);
    } catch {
      Alert.alert(t("Nie udało się"));
    } finally {
      setBusy(false);
    }
  };

  const currentDay = toIsoDate(new Date());
  const person = plan?.person ?? plan?.people.find(person => person.id === memberId) ?? plan?.people[0];
  const xp = plan?.completions.filter(item => item.memberId === person?.id).reduce((sum, item) => sum + item.xp, 0) ?? 0;
  const level = familyLevel(xp);
  const rewards = plan?.rewards.filter(item => item.memberId === person?.id) ?? [];
  const items = (plan?.items ?? []).filter(item => occursOn(item, day)).sort((a, b) => a.time.localeCompare(b.time));
  const card = [styles.card, { backgroundColor: surfaces.surface, borderColor: surfaces.border }];
  const button = (label: string, action: () => void, primary = false, disabled = false) => (
    <Button style={styles.button} mode={primary ? "contained" : "outlined"}
      buttonColor={primary ? accentFill : undefined} textColor={primary ? "#fff" : accent}
      disabled={busy || disabled} onPress={action}>{t(label)}</Button>
  );
  const remove = (action: string, id: string) => Alert.alert(t("Usunąć?"), undefined, [
    { text: t("Anuluj"), style: "cancel" }, { text: t("Usuń"), style: "destructive", onPress: () => void post({ action, id }) },
  ]);
  const start = (kind: FormKind) => {
    setForm({ ...emptyForm(kind, day), memberId: kind === "event" ? "" : person?.id ?? "" });
    if (kind === "reward") scrollRef.current?.scrollTo({ y: 0 });
  };
  const save = () => {
    if (!form) return;
    void post({
      ...form, action: form.kind === "reward" ? "reward" : "item",
      memberId: form.memberId || null, xp: Number(form.xp), level: Number(form.level),
    }, () => setForm(undefined));
  };
  const selectDay = (date: string) => {
    setDay(date);
    setForm(current => current ? { ...current, date } : undefined);
  };
  const changeDay = (delta: number) => {
    const next = parsePickedDate(day);
    next.setDate(next.getDate() + delta);
    selectDay(toIsoDate(next));
  };

  return (
    <ScrollView ref={scrollRef} style={[styles.root, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: onExit ? Math.max(top, 12) + 10 : 16, paddingBottom: bottom + (onExit ? 24 : 96) }]}
      keyboardShouldPersistTaps="handled">
      {onExit ? <View style={styles.row}>
        <Text style={styles.grow} variant="headlineSmall">{t("Kalendarz i obowiązki")}</Text>
        <IconButton icon="logout" accessibilityLabel={t("Wyloguj")} onPress={onExit} />
      </View> : null}
      {!token && !household ? <Text>{t("Połącz profil rodzinny z chmurą w Ustawieniach.")}</Text> : null}
      {!plan && !error && (token || household) ? <ActivityIndicator color={accent} /> : null}
      {error ? <View style={card}>
        <Text style={{ color: colors.negative }}>{t(error)}</Text>
        {button("Spróbuj ponownie.", () => { setError(null); setRetry(value => value + 1); })}
      </View> : null}
      {plan ? <>
        <View style={card}>
          <View style={styles.actions}>
            {button("Dzisiaj", () => { selectDay(currentDay); showCalendar(false); }, !calendar)}
            {button("Kalendarz", () => showCalendar(true), calendar)}
          </View>
          {calendar ? <CalendarPicker width={Math.max(240, width - 62)} selectedStartDate={parsePickedDate(day)} initialDate={parsePickedDate(day)}
            startFromMonday selectedDayColor={accentFill} selectedDayTextColor="#fff"
            weekdays={Array.from({ length: 7 }, (_, index) => new Date(2024, 0, index + 1).toLocaleDateString(locale, { weekday: "short" }))}
            months={Array.from({ length: 12 }, (_, index) => new Date(2024, index, 1).toLocaleDateString(locale, { month: "long" }))}
            previousTitle="‹" nextTitle="›" textStyle={{ color: colors.text }}
            onDateChange={value => { if (value) selectDay(toIsoDate(parsePickedDate(value))); }} /> : null}
          <View style={styles.row}>
            <IconButton icon="chevron-left" accessibilityLabel={t("Poprzedni dzień")} onPress={() => changeDay(-1)} />
            <Text variant="titleMedium" style={[styles.grow, styles.center]}>
              {parsePickedDate(day).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}
            </Text>
            <IconButton icon="chevron-right" accessibilityLabel={t("Następny dzień")} onPress={() => changeDay(1)} />
          </View>
        </View>

        {plan.admin ? <View style={styles.actions}>
          {button("Dodaj wydarzenie", () => start("event"), true)}
          {button("Dodaj obowiązek", () => start("task"), true)}
        </View> : null}

        {form ? <View style={card}>
          <Text variant="titleMedium">{t(form.kind === "event" ? "Dodaj wydarzenie" : form.kind === "task" ? "Dodaj obowiązek" : "Dodaj nagrodę")}</Text>
          <TextInput mode="outlined" outlineStyle={styles.button} label={t("Nazwa")} value={form.title}
            maxLength={120} onChangeText={title => setForm({ ...form, title })} />
          {form.kind !== "reward" ? <>
            <Text>{parsePickedDate(form.date).toLocaleDateString(locale)}</Text>
            <TextInput mode="outlined" outlineStyle={styles.button} label={t("Godzina (opcjonalnie)")} placeholder="08:00"
              value={form.time} maxLength={5} onChangeText={time => setForm({ ...form, time })} />
            <View style={styles.actions}>
              {([["none", "Jednorazowo"], ["daily", "Codziennie"], ["weekly", "Co tydzień"]] as const)
                .map(([repeat, label]) => <View key={repeat}>{button(label, () => setForm({ ...form, repeat }), form.repeat === repeat)}</View>)}
            </View>
          </> : null}
          <Text variant="titleSmall">{t("Dla kogo")}</Text>
          <View style={styles.actions}>
            {form.kind === "event" ? button("Cała rodzina", () => setForm({ ...form, memberId: "" }), !form.memberId) : null}
            {plan.people.map(item => <Button key={item.id} style={styles.button}
              mode={item.id === form.memberId ? "contained" : "outlined"} onPress={() => setForm({ ...form, memberId: item.id })}>{item.name}</Button>)}
          </View>
          {form.kind === "task" ? <TextInput mode="outlined" outlineStyle={styles.button} keyboardType="number-pad"
            label="XP" value={form.xp} onChangeText={value => setForm({ ...form, xp: value })} /> : null}
          {form.kind === "reward" ? <TextInput mode="outlined" outlineStyle={styles.button} keyboardType="number-pad"
            label={t("Wymagany poziom")} value={form.level} onChangeText={value => setForm({ ...form, level: value })} /> : null}
          <View style={styles.actions}>
            {button("Anuluj", () => setForm(undefined))}
            {button("Zapisz", save, true, !form.title.trim() || (form.kind !== "event" && !form.memberId))}
          </View>
        </View> : null}

        <View style={card}>
          {items.length === 0 ? <Text>{t("Brak wydarzeń i obowiązków w tym dniu.")}</Text> : items.map(item => {
            const done = plan.completions.some(entry => entry.itemId === item.id && entry.date === day);
            return <View style={[styles.row, styles.item]} key={item.id}>
              <IconButton icon={item.kind === "event" ? "calendar-outline" : done ? "checkbox-marked" : "checkbox-blank-outline"}
                iconColor={accent} accessibilityLabel={t(done ? "Wykonano" : "Odhacz obowiązek")}
                disabled={item.kind !== "task" || done || day !== currentDay || busy}
                onPress={() => void post({ action: "complete", id: item.id, date: day, memberId: item.memberId })} />
              <View style={styles.grow}>
                <Text variant="titleMedium">{item.title}</Text>
                <Text style={{ color: colors.muted }}>{[
                  item.time, plan.people.find(person => person.id === item.memberId)?.name,
                  item.kind === "task" ? `+${item.xp} XP` : t("Wydarzenie"),
                ].filter(Boolean).join(" · ")}</Text>
              </View>
              {plan.admin ? <IconButton icon="trash-can-outline" accessibilityLabel={t("Usuń")} onPress={() => remove("deleteItem", item.id)} /> : null}
            </View>;
          })}
        </View>

        {person ? <View style={card}>
          <Text variant="titleMedium">{person.name} · {t("Poziom")} {level}</Text>
          <ProgressBar progress={(xp % 100) / 100} color={accent} style={styles.progress} />
          <Text>{xp} XP · {100 - xp % 100} XP {t("do następnego poziomu")}</Text>
          <Text variant="titleMedium">{t("Nagrody")}</Text>
          {rewards.map(reward => <View style={styles.row} key={reward.id}>
            <View style={styles.grow}><Text>{reward.title}</Text><Text style={{ color: colors.muted }}>
              {reward.claimed ? t("Odebrano") : `${t("Poziom")} ${reward.level}`}
            </Text></View>
            {token && !reward.claimed && level >= reward.level ? button("Odbierz", () => void post({ action: "claim", id: reward.id })) : null}
            {plan.admin ? <IconButton icon="trash-can-outline" accessibilityLabel={t("Usuń")} onPress={() => remove("deleteReward", reward.id)} /> : null}
          </View>)}
          {plan.admin ? <>
            <View style={styles.actions}>{plan.people.map(item => (
              <Button key={item.id} style={styles.button} mode={person.id === item.id ? "contained" : "outlined"}
                onPress={() => setMemberId(item.id)}>{item.name}</Button>
            ))}</View>
            <View style={styles.actions}>
              {button("Dodaj nagrodę", () => start("reward"))}
              {button("Zaproś dziecko", () => void post({ action: "invite", memberId: person.id }, ({ code }) => {
                if (code) void Share.share({ message: `${t("Kod zaproszenia dla dziecka")}\n${code}` }).catch(() => Alert.alert(t("Kod zaproszenia dla dziecka"), code));
              }))}
              {plan.childAccess.includes(person.id) ? button("Cofnij dostęp", () => Alert.alert(t("Cofnąć dostęp dziecka?"), undefined, [
                { text: t("Anuluj"), style: "cancel" },
                { text: t("Cofnij dostęp"), style: "destructive", onPress: () => void post({ action: "revoke", memberId: person.id }) },
              ])) : null}
            </View>
          </> : null}
        </View> : plan.admin ? <Text>{t("Najpierw dodaj domownika w profilu.")}</Text> : null}
      </> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, gap: 14 },
  card: { padding: 14, gap: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  item: { minHeight: 52 },
  grow: { flex: 1 },
  center: { textAlign: "center" },
  actions: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  button: { borderRadius: 13 },
  progress: { height: 8, borderRadius: 4 },
});
