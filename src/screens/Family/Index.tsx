import { boundProfileId } from "../../auth/profileSession";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { deviceEventTime, isEventOn, useDeviceCalendar, type DeviceCalendar } from "./deviceCalendar";
import CountTabs from "../../components/CountTabs";
import FamilyAvatar, { FAMILY_AVATAR_SIZE } from "./FamilyAvatar";
import { hexToRGB } from "../../helpers/colors";
import DateTimePickerModal from "react-native-modal-datetime-picker";
import * as Clipboard from "expo-clipboard";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { ChoicePicker } from "../../components/OwnerPicker";
import ViewTabs from "../../components/ViewTabs";
import { digestStringAsync, CryptoDigestAlgorithm } from "expo-crypto";
import { useOfflinePlan } from "./useOfflinePlan";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { Alert, Linking, Modal, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from "react-native";
import { ActivityIndicator, Button, IconButton, ProgressBar, Text, TextInput } from "react-native-paper";
import Svg, { Circle } from "react-native-svg";
import CalendarPicker from "react-native-calendar-picker";
import { useIsFocused } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { familyLevel, occursOn, type FamilyPlanView, type Person, type PlanItem } from "../../../server/src/lib/familyPlan";
import { api, sessionSignal } from "../../api/client";
import FamilyModal from "./FamilyModal";
import { useProfile } from "../../contexts/ProfileContext";
import { useAuth } from "../../contexts/AuthContext";
import { useAccent } from "../../contexts/ThemeContext";
import { parsePickedDate, toIsoDate } from "../../helpers/dates";
import { useLanguage } from "../../i18n/language";
import { useTranslation } from "../../i18n/messages";

type FormKind = PlanItem["kind"] | "reward";
const emptyForm = (kind: FormKind, date: string) => ({
  kind, date, id: undefined as string | undefined, title: "", time: "", memberId: "", repeat: "none" as PlanItem["repeat"], xp: "10", level: "2",
});

const levelProgress = (xp: number) => xp / (familyLevel(xp) * 100);

function findNextEvent(items: PlanItem[], now: Date) {
  const today = toIsoDate(now);
  const clock = now.toTimeString().slice(0, 5);
  let nearest: { item: PlanItem; date: string; key: string } | undefined;
  for (const item of items) {
    if (item.kind !== "event") continue;
    const candidate = parsePickedDate(item.date > today ? item.date : today);
    for (let offset = 0; offset < 8; offset++, candidate.setDate(candidate.getDate() + 1)) {
      const date = toIsoDate(candidate);
      if (!occursOn(item, date) || (date === today && item.time && item.time < clock)) continue;
      const key = `${date} ${item.time}`;
      if (!nearest || key < nearest.key) nearest = { item, date, key };
      break;
    }
  }
  return nearest;
}

function childPreview(plan: FamilyPlanView, person: Person): FamilyPlanView {
  return {
    admin: false, person, people: [], childAccess: [],
    items: plan.items.filter(item => item.memberId === null || item.memberId === person.id),
    completions: plan.completions.filter(entry => entry.memberId === person.id),
    rewards: plan.rewards.filter(reward => reward.memberId === person.id),
  };
}

function applyPreviewAction(plan: FamilyPlanView, action: Record<string, unknown>, today: string): FamilyPlanView {
  const person = plan.person;
  if (!person) return plan;
  if (action.action === "complete" && action.date === today) {
    const task = plan.items.find(item => item.id === action.id && item.memberId === person.id && item.kind === "task");
    if (task && occursOn(task, today) && !plan.completions.some(entry => entry.itemId === task.id && entry.date === today)) {
      return { ...plan, completions: [...plan.completions, { itemId: task.id, memberId: person.id, date: today, xp: task.xp }] };
    }
  }
  if (action.action === "claim") {
    const level = familyLevel(plan.completions.reduce((total, entry) => total + entry.xp, 0));
    return { ...plan, rewards: plan.rewards.map(reward =>
      reward.id === action.id && reward.memberId === person.id && level >= reward.level
        ? { ...reward, claimed: true } : reward) };
  }
  return plan;
}

export default function FamilyPlanScreen({ token, onExit, preview }: { token?: string; onExit?: () => void; preview?: FamilyPlanView } = {}) {
  const t = useTranslation();
  const { colors, surfaces, accent, accentFill, isDark } = useAccent();
  const { locale } = useLanguage();
  const { width } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const { household, user, pushBudget } = useAuth();
  const { profile, members, addMember } = useProfile();
  const focused = useIsFocused();
  const accountType = token || preview ? "family" : household?.accountType ?? profile?.accountType;
  const personal = accountType === "personal";
  const business = accountType === "business";
  const family = accountType === "family";
  const householdId = household?.id;
  const userId = user?.id;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [day, setDay] = useState(toIsoDate(new Date()));
  const [tab, setTab] = useState<"today" | "calendar" | "progress">("today");
  const [agendaFilter, setAgendaFilter] = useState<"all" | PlanItem["kind"]>("all");
  const device = useDeviceCalendar(token || preview ? undefined : profile?.id, day, focused);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarSelection, setCalendarSelection] = useState<{ calendars: DeviceCalendar[]; ids: string[]; denied?: boolean }>();
  const [agendaMember, setAgendaMember] = useState("");
  const calendar = tab === "calendar";
  const [previewPlan, setPreviewPlan] = useState(preview);
  const [childKey, setChildKey] = useState<{ token: string; key: string }>();
  const [activePreview, setActivePreview] = useState<FamilyPlanView>();
  const [busy, setBusy] = useState(false);
  const [memberId, setMemberId] = useState("");
  const [pickingAvatar, setPickingAvatar] = useState(false);
  const [copied, setCopied] = useState(false);
  const [invite, setInvite] = useState<{ name: string; code?: string }>();
  const [formDateOpen, setFormDateOpen] = useState(false);
  const [form, setForm] = useState<ReturnType<typeof emptyForm>>();
  const path = token ? "/family-child" : "/family-plan";
  const request = useCallback(() => token
    ? { headers: { Authorization: null, "X-Family-Session": token } }
    : { signal: sessionSignal() }, [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    void digestStringAsync(CryptoDigestAlgorithm.SHA256, token).then(hash => {
      if (active) setChildKey({ token, key: `family-plan.child.${hash}` });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [token]);

  const childStorage = childKey?.token === token ? childKey?.key : undefined;
  const storageKey = preview ? null : token ? childStorage ?? null : profile ? `family-plan.profile.${profile.id}` : null;
  const binding = token ? childStorage : householdId && userId && profile?.id === boundProfileId() ? `${householdId}:${userId}` : undefined;
  const owner = !token && user?.role !== "member";
  const initial: FamilyPlanView = {
    admin: owner, person: null, childAccess: [], completions: [], items: [], rewards: [],
    people: owner ? [
      ...(!family && profile ? [{ id: "local:self", name: user?.displayName || profile.name }] : []),
      ...(!personal ? members.filter(member => member.role === (business ? "employee" : "family"))
        .map(member => ({ id: `local:${member.id}`, name: member.name })) : []),
    ] : [],
  };
  const offline = useOfflinePlan({ key: storageKey, binding, initial, path, request, enabled: focused });
  const plan = preview ? previewPlan : offline.plan;
  const error = offline.error === 404 ? "Serwer nie udostępnia jeszcze kalendarza rodzinnego."
    : offline.error === 401 || offline.error === 403
      ? token ? "Sprawdź u rodzica, czy masz dostęp do kalendarza." : "Sprawdź, czy jesteś zalogowany do tego profilu."
      : offline.error === "offline" ? "Brak połączenia z serwerem."
        : offline.error ? "Nie udało się zsynchronizować kalendarza." : null;

  useEffect(() => {
    if (preview) return;
    setForm(undefined);
    setInvite(undefined);
    setCalendarSelection(undefined);
    setMemberId("");
    setAgendaMember("");
    setActivePreview(undefined);
  }, [householdId, userId, profile?.id, token, preview]);

  const post = async (data: Record<string, unknown>, after?: (response: { code?: string }) => void) => {
    if (preview) {
      setPreviewPlan(current => current ? applyPreviewAction(current, data, toIsoDate(new Date())) : current);
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      if (data.action === "revoke") {
        await api.post(path, data, request());
        void offline.sync();
      } else if (plan && await offline.enqueue(data, plan)) {
        after?.({});
      }
    } catch {
      Alert.alert(t("Nie udało się"));
    } finally {
      setBusy(false);
    }
  };

  const currentDay = toIsoDate(new Date());
  const person = plan?.person ?? plan?.people.find(person => person.id === memberId) ?? plan?.people[0];
  const experience = (plan?.completions ?? []).reduce((totals, entry) =>
    totals.set(entry.memberId, (totals.get(entry.memberId) ?? 0) + entry.xp), new Map<string, number>());
  const xp = person ? experience.get(person.id) ?? 0 : 0;
  const level = familyLevel(xp);
  const rewards = personal ? [] : plan?.rewards.filter(item => item.memberId === person?.id) ?? [];
  const canClaimReward = Boolean(token || preview || (business && (!plan?.admin || person?.id === userId)));
  const selectedDate = parsePickedDate(day);
  const deviceItems = device.events.map(event => {
    const date = isEventOn(event, selectedDate) ? day : toIsoDate(event.start);
    const startDay = parsePickedDate(toIsoDate(event.start));
    const item: PlanItem & { calendarLabel: string; allDay: boolean } = {
      id: `device:${event.id}`, title: event.title || t("Wydarzenie bez tytułu"), kind: "event",
      date, time: deviceEventTime(event, parsePickedDate(date)), memberId: null, repeat: "none", xp: 0,
      calendarLabel: device.calendars.find(calendar => calendar.id === event.calendarId)?.title || t("Kalendarz telefonu"),
      allDay: event.allDay,
    };
    return { event, item, next: { ...item, date: toIsoDate(event.start), time: deviceEventTime(event, startDay) } };
  });
  const externalById = new Map(deviceItems.map(({ item }) => [item.id, item]));
  const items = [
    ...(plan?.items ?? []).filter(item => occursOn(item, day)),
    ...deviceItems.filter(({ event }) => isEventOn(event, selectedDate)).map(({ item }) => item),
  ].sort((a, b) => a.time.localeCompare(b.time));
  const completedTasks = new Set(plan?.completions.filter(entry => entry.date === day)
    .map(entry => `${entry.itemId}:${entry.memberId}`));
  const selectedMember = plan?.people.some(member => member.id === agendaMember) ? agendaMember : "";
  const memberAgenda = items.filter(item => !selectedMember ||
    (!externalById.has(item.id) && (item.memberId === null || item.memberId === selectedMember)));
  const agenda = memberAgenda.filter(item => agendaFilter === "all" || item.kind === agendaFilter);
  const filterCounts = {
    all: memberAgenda.length,
    task: memberAgenda.filter(item => item.kind === "task").length,
    event: memberAgenda.filter(item => item.kind === "event").length,
  };
  const nextEvent = findNextEvent([...(plan?.items ?? []), ...deviceItems.map(({ next }) => next)], new Date());
  const tasks = items.filter(item => item.kind === "task");
  const doneCount = tasks.filter(item => completedTasks.has(`${item.id}:${item.memberId}`)).length;
  const ratio = tasks.length ? doneCount / tasks.length : 0;
  const nextLevelXp = xp + (100 - xp % 100);
  const cardBackground = isDark ? surfaces.surface : colors.background;
  const softAccent = isDark ? surfaces.surfaceStrong : hexToRGB(accent, 0.065);
  const card = [styles.card, { backgroundColor: cardBackground, borderColor: colors.divider }];
  const button = (label: string, action: () => void, primary = false, disabled = false) => (
    <Button style={styles.button} mode={primary ? "contained" : "outlined"}
      buttonColor={primary ? accentFill : undefined} textColor={primary ? "#fff" : accent}
      disabled={busy || disabled} onPress={action}>{t(label)}</Button>
  );
  const remove = (action: string, id: string) => Alert.alert(t("Usunąć?"), undefined, [
    { text: t("Anuluj"), style: "cancel" }, { text: t("Usuń"), style: "destructive", onPress: () => void post({ action, id }) },
  ]);
  const start = (kind: FormKind) => {
    setForm({ ...emptyForm(kind, day), memberId: kind === "event" && !personal ? "" : person?.id ?? "" });
  };
  const edit = (item: PlanItem) => setForm({
    ...emptyForm(item.kind, item.date), id: item.id, title: item.title, time: item.time,
    repeat: item.repeat, memberId: item.memberId ?? "", xp: String(item.xp),
  });
  const closeForm = () => {
    setFormDateOpen(false);
    setForm(undefined);
  };
  const save = () => {
    if (!form) return;
    const validTime = !form.time || /^([01]\d|2[0-3]):[0-5]\d$/.test(form.time);
    const validXp = /^\d+$/.test(form.xp) && Number(form.xp) <= 100;
    const validLevel = /^\d+$/.test(form.level) && Number(form.level) >= 1 && Number(form.level) <= 1000;
    if ((form.kind !== "reward" && !validTime) || (form.kind === "task" && !validXp) || (form.kind === "reward" && !validLevel)) {
      Alert.alert(t("Sprawdź godzinę, XP lub poziom nagrody."));
      return;
    }
    void post({
      ...form, action: form.kind === "reward" ? "reward" : form.id ? "editItem" : "item",
      memberId: form.memberId || null, xp: Number(form.xp), level: Number(form.level),
    }, closeForm);
  };
  const prepareInvite = async () => {
    const name = invite?.name.trim();
    if (!name || name.length < 2 || busy || !plan?.admin) return;
    if (!binding) { Alert.alert(t("Zaproszenie wymaga połączenia z chmurą.")); return; }
    setBusy(true);
    try {
      const sameName = (candidate: { name: string }) =>
        candidate.name.normalize("NFC").toLowerCase() === name.normalize("NFC").toLowerCase();
      let recipient = plan.people.find(person => !person.id.startsWith("local:") && sameName(person));
      if (!recipient) {
        const existing = members.find(sameName);
        if (!existing) await addMember({ name, role: "family", dailySaldo: null, salary: null });
        await pushBudget();
        const refreshed = await api.get<FamilyPlanView>(path, request());
        recipient = refreshed.data.people.find(sameName);
      }
      if (!recipient) throw new Error("Missing family member after sync");
      const response = await api.post<{ code: string }>(path, { action: "invite", memberId: recipient.id }, request());
      setInvite({ name: recipient.name, code: response.data.code });
      setMemberId(recipient.id);
      void offline.sync();
    } catch {
      Alert.alert(t("Nie udało się"));
    } finally {
      setBusy(false);
    }
  };
  const inviteMessage = invite?.code ? t(
    "{name}, dołącz do rodzinnego kalendarza w Budget Planner. Zainstaluj Budget Planner na swoim telefonie, jeśli jeszcze go nie masz. Otwórz aplikację i na ekranie startowym wybierz „Dołącz jako dziecko”. Wpisz kod {code} i stuknij „Dołącz”. Zobaczysz swoje obowiązki, wydarzenia i nagrody. Kod jest jednorazowy i ważny przez 7 dni.",
    { name: invite.name, code: invite.code },
  ) : null;
  const pickAvatar = async (target: string) => {
    if (busy || pickingAvatar) return;
    setPickingAvatar(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1],
      });
      if (result.canceled) return;
      const photo = await ImageManipulator.manipulateAsync(result.assets[0].uri, [{ resize: { width: 144 } }], {
        format: ImageManipulator.SaveFormat.JPEG, compress: 0.65, base64: true,
      });
      if (!photo.base64 || photo.base64.length > 48_000) throw new Error("Avatar exceeds upload limit");
      await post({ action: "avatar", memberId: target, image: photo.base64 });
    } catch {
      Alert.alert(t("Nie udało się"));
    } finally {
      setPickingAvatar(false);
    }
  };

  const copyInviteCode = async (code: string) => {
    try {
      await Clipboard.setStringAsync(code);
      setCopied(true);
    } catch {
      Alert.alert(t("Nie udało się"));
    }
  };
  const selectDay = (date: string) => {
    setDay(date);
  };
  const configureCalendars = async () => {
    if (calendarLoading) return;
    setCalendarLoading(true);
    try {
      const calendars = await device.open();
      setCalendarSelection({ calendars: calendars ?? [], ids: device.ids, denied: calendars === null });
    } catch {
      Alert.alert(t("Nie udało się otworzyć kalendarzy telefonu."));
    } finally {
      setCalendarLoading(false);
    }
  };
  const saveCalendars = async () => {
    if (!calendarSelection) return;
    try {
      await device.save(calendarSelection.ids);
      setCalendarSelection(undefined);
    } catch {
      Alert.alert(t("Nie udało się"));
    }
  };
  const openTab = (next: typeof tab) => {
    setTab(next);
    if (next === "today") selectDay(currentDay);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const openInvite = (name = "") => {
    setCopied(false);
    setInvite({ name });
  };
  const changeDay = (delta: number) => {
    const next = parsePickedDate(day);
    next.setDate(next.getDate() + delta);
    selectDay(toIsoDate(next));
  };

  return (
    <>
      <ScrollView ref={scroll} style={[styles.root, { backgroundColor: isDark ? colors.background : colors.neutralSurface }]}
        contentContainerStyle={[styles.content, { paddingTop: onExit ? Math.max(top, 12) + 10 : 16, paddingBottom: bottom + (onExit ? 24 : 96) }]}
        keyboardShouldPersistTaps="handled">
        {onExit ? <View style={styles.row}>
          <Text style={styles.grow} variant="headlineSmall">{t("Kalendarz i obowiązki")}</Text>
          <IconButton icon={preview ? "close" : "logout"} accessibilityLabel={t(preview ? "Zamknij podgląd" : "Wyloguj")} onPress={onExit} />
        </View> : null}
        {preview ? <View style={[styles.nextEvent, { backgroundColor: softAccent }]}>
          <MaterialCommunityIcons name="account-child-outline" size={22} color={accent} />
          <View style={styles.grow}>
            <Text variant="titleSmall">{t("Podgląd konta dziecka")}</Text>
            <Text variant="bodySmall" style={{ color: colors.muted }}>{t("Zmiany w podglądzie są tymczasowe.")}</Text>
          </View>
        </View> : null}
        {!plan && !error ? <ActivityIndicator color={accent} /> : null}
        {!preview && (offline.pending > 0 || error) ? <View style={card}>
          <Text style={{ color: error && offline.error !== "offline" ? colors.negative : colors.muted }}>
            {error && (!plan || offline.error !== "offline") ? t(error)
              : offline.pending ? t("Zmiany zapisane na tym urządzeniu: {total}", { total: offline.pending }) : t("Tryb offline")}
          </Text>
          {binding && error ? button("Spróbuj ponownie.", () => void offline.sync()) : null}
        </View> : null}
        {plan ? <>
          <ViewTabs value={tab} options={[
            ["today", "calendar-today", "Dzisiaj"],
            ["calendar", "calendar-month-outline", "Kalendarz"],
            ["progress", "chart-bar", "Postępy"],
          ]} onChange={openTab} />
          {tab !== "progress" ? <>
          {device.available ? <Button icon="calendar-sync-outline" compact style={styles.button} mode="outlined"
            textColor={accent} loading={calendarLoading} disabled={calendarLoading} onPress={() => void configureCalendars()}>
            {t("Kalendarze telefonu")}
          </Button> : null}
          <View style={card}>
            {calendar ? <CalendarPicker width={Math.max(240, width - 62)} selectedStartDate={parsePickedDate(day)} initialDate={parsePickedDate(day)}
              startFromMonday selectedDayColor={accentFill} selectedDayTextColor="#fff"
              weekdays={Array.from({ length: 7 }, (_, index) => new Date(2024, 0, index + 1).toLocaleDateString(locale, { weekday: "short" }))}
              months={Array.from({ length: 12 }, (_, index) => new Date(2024, index, 1).toLocaleDateString(locale, { month: "long" }))}
              previousTitle="‹" nextTitle="›" textStyle={{ color: colors.text }}
              onDateChange={value => { if (value) selectDay(toIsoDate(parsePickedDate(value))); }} /> : null}
            <View style={styles.row}>
              <View style={[styles.dateTile, { backgroundColor: softAccent }]}>
                <Text style={{ color: accent }} variant="headlineSmall">{selectedDate.getDate()}</Text>
                <Text style={{ color: accent }} variant="labelSmall">{selectedDate.toLocaleDateString(locale, { month: "short" })}</Text>
              </View>
              <View style={styles.grow}>
                <Text variant="titleMedium" style={{ color: colors.text }}>{t("Plan dnia")}</Text>
                <View style={styles.summaryLine}>
                  <MaterialCommunityIcons name="checkbox-marked-outline" size={16} color={accent} />
                  <Text variant="bodySmall" style={{ color: colors.muted }}>
                    {t("Wykonano {done} z {total} zadań", { done: doneCount, total: tasks.length })}
                  </Text>
                </View>
                <View style={styles.summaryLine}>
                  <MaterialCommunityIcons name="calendar-outline" size={16} color={accent} />
                  <Text variant="bodySmall" style={{ color: colors.muted }}>
                    {t("Wydarzenia: {total}", { total: items.length - tasks.length })}
                  </Text>
                </View>
              </View>
              <View style={styles.ring} accessibilityLabel={`${Math.round(ratio * 100)}%`}>
                <Svg width={64} height={64} viewBox="0 0 64 64">
                  <Circle cx={32} cy={32} r={26} fill="none" stroke={colors.track} strokeWidth={7} />
                  {ratio > 0 ? <Circle cx={32} cy={32} r={26} fill="none" stroke={accent} strokeWidth={7}
                    strokeDasharray={2 * Math.PI * 26} strokeDashoffset={2 * Math.PI * 26 * (1 - ratio)}
                    strokeLinecap="round" rotation={-90} originX={32} originY={32} /> : null}
                </Svg>
                <Text variant="labelLarge" style={[styles.ringLabel, { color: colors.text }]}>{Math.round(ratio * 100)}%</Text>
              </View>
            </View>
            <View style={styles.dateNavigation}>
              <IconButton style={styles.arrow} icon="chevron-left" iconColor={accent} accessibilityLabel={t("Poprzedni dzień")} onPress={() => changeDay(-1)} />
              <Text variant="labelMedium" style={{ color: colors.muted }}>{selectedDate.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}</Text>
              <IconButton style={styles.arrow} icon="chevron-right" iconColor={accent} accessibilityLabel={t("Następny dzień")} onPress={() => changeDay(1)} />
            </View>
            {nextEvent ? <Pressable accessibilityRole="button"
              onPress={() => { selectDay(nextEvent.date); openTab("calendar"); setAgendaFilter("event"); setAgendaMember(""); }}
              style={[styles.nextEvent, { backgroundColor: softAccent }]}>
              <MaterialCommunityIcons name="calendar-clock-outline" size={24} color={accent} />
              <View style={styles.grow}>
                <Text variant="labelSmall" style={{ color: accent }}>{t("Najbliższe wydarzenie")}</Text>
                <Text variant="titleSmall" style={{ color: colors.text }}>{nextEvent.item.title}</Text>
                <Text variant="bodySmall" style={{ color: colors.muted }}>
                  {[nextEvent.date === currentDay ? t("Dzisiaj") : parsePickedDate(nextEvent.date).toLocaleDateString(locale), nextEvent.item.time].filter(Boolean).join(" · ")}
                </Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color={accent} />
            </Pressable> : null}
          </View>

          {plan.admin ? <View style={styles.actions}>
            <Button style={[styles.button, styles.addButton]} mode="contained" icon="plus" buttonColor={accentFill} textColor="#fff"
              disabled={busy} onPress={() => start("task")}>{t("Dodaj obowiązek")}</Button>
            <Button style={[styles.button, styles.addButton]} mode="outlined" icon="plus" textColor={accent}
              disabled={busy} onPress={() => start("event")}>{t("Dodaj wydarzenie")}</Button>
          </View> : null}
          {plan.admin && !personal && plan.people.length > 0 ? <View style={card}>
            <View style={styles.sectionHeading}>
              <MaterialCommunityIcons name="account-group-outline" size={20} color={accent} />
              <Text variant="titleMedium" style={styles.grow}>{t(business ? "Zespół" : "Członkowie rodziny")}</Text>
              <Pressable accessibilityRole="button" style={styles.summaryLine} onPress={() => openTab("progress")}>
                <Text variant="labelMedium" style={{ color: accent }}>{t("Postępy")}</Text>
                <MaterialCommunityIcons name="chevron-right" size={18} color={accent} />
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.people}>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: selectedMember === "" }}
                style={styles.person} onPress={() => setAgendaMember("")}>
                <View style={[styles.avatar, { backgroundColor: selectedMember ? surfaces.surfaceStrong : accentFill }]}>
                  <MaterialCommunityIcons name="account-group" size={22} color={selectedMember ? accent : "#fff"} />
                </View>
                <Text variant="labelMedium">{t("Wszyscy")}</Text>
              </Pressable>
              {plan.people.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: selectedMember === item.id }}
                style={styles.person} onPress={() => { setAgendaMember(item.id); setMemberId(item.id); }}>
                <FamilyAvatar person={item} progress={levelProgress(experience.get(item.id) ?? 0)}
                  active={selectedMember === item.id} />
                <Text variant="labelMedium" numberOfLines={1}>{item.name}</Text>
              </Pressable>)}
              {family ? <Pressable accessibilityRole="button" accessibilityLabel={t("Zaproś dziecko")}
                style={styles.person} onPress={() => openInvite()}>
                <View style={[styles.avatar, { backgroundColor: surfaces.surfaceStrong }]}>
                  <MaterialCommunityIcons name="plus" size={22} color={accent} />
                </View>
                <Text variant="labelMedium">{t("Dodaj")}</Text>
              </Pressable> : null}
            </ScrollView>
          </View> : null}

          <View style={card}>
            <View style={styles.sectionHeading}>
              <MaterialCommunityIcons name="format-list-checkbox" size={20} color={accent} />
              <Text accessibilityRole="header" variant="titleMedium" style={{ color: colors.text }}>{t("Plan dnia")}</Text>
            </View>
            <CountTabs value={agendaFilter} onChange={setAgendaFilter} options={[
              ["all", "Wszystkie", filterCounts.all],
              ["task", "Obowiązki", filterCounts.task],
              ["event", "Wydarzenia", filterCounts.event],
            ]} />
            {agenda.length === 0 ? <View style={styles.empty}>
              <MaterialCommunityIcons name="calendar-blank-outline" size={26} color={accent} />
              <Text style={{ color: colors.muted }}>{t("Brak wydarzeń i obowiązków w tym dniu.")}</Text>
            </View> : agenda.map(item => {
              const done = completedTasks.has(`${item.id}:${item.memberId}`);
              const external = externalById.get(item.id);
              return <View style={[styles.row, styles.item, { backgroundColor: done ? colors.positiveSurface : cardBackground, borderColor: colors.divider }]} key={item.id}>
                <View style={styles.checkboxSlot}>
                  {item.kind === "task" ? <IconButton style={styles.check} icon={done ? "checkbox-marked" : "checkbox-blank-outline"}
                    iconColor={done ? colors.positive : accent} accessibilityRole="checkbox" accessibilityState={{ checked: done }}
                    accessibilityLabel={t(done ? "Wykonano" : "Odhacz obowiązek")}
                    disabled={done || day !== currentDay || busy}
                    onPress={() => void post({ action: "complete", id: item.id, date: day, memberId: item.memberId })} /> : null}
                </View>
                <View style={[styles.itemIcon, { backgroundColor: done ? colors.positiveSurface : surfaces.surfaceStrong }]}>
                  <MaterialCommunityIcons name={item.kind === "event" ? "calendar-outline" : "clipboard-check-outline"} size={21}
                    color={done ? colors.positive : accent} />
                </View>
                <View style={styles.grow}>
                  <Text variant="titleMedium" style={done ? styles.completed : undefined}>{item.title}</Text>
                  <Text style={{ color: colors.muted }}>{[
                    item.time, plan.people.find(person => person.id === item.memberId)?.name,
                    external?.allDay ? t("Cały dzień") : null,
                    external?.calendarLabel ?? (item.kind === "event" ? t("Wydarzenie") : null),
                  ].filter(Boolean).join(" · ")}</Text>
                </View>
                {item.kind === "task" && item.xp > 0 ? <View style={[styles.xp, { backgroundColor: done ? colors.positiveSurface : surfaces.surfaceStrong }]}>
                  <MaterialCommunityIcons name="star-outline" size={15} color={done ? colors.positive : accent} />
                  <Text variant="labelMedium" style={{ color: done ? colors.positive : accent }}>+{item.xp} XP</Text>
                </View> : null}
                {plan.admin && !external ? <IconButton style={styles.arrow} icon="dots-vertical" accessibilityLabel={item.title}
                  disabled={busy} onPress={() => {
                    const editLabel = t(item.kind === "event" ? "Edytuj wydarzenie" : "Edytuj obowiązek");
                    Alert.alert(item.title, undefined, [
                      { text: t("Anuluj"), style: "cancel" },
                      { text: editLabel, onPress: () => edit(item) },
                      { text: t("Usuń"), style: "destructive", onPress: () => remove("deleteItem", item.id) },
                    ]);
                  }} /> : null}
              </View>;
            })}
          </View>

          {person ? <Pressable accessibilityRole="button" style={[...card, styles.row]} onPress={() => openTab("progress")}>
            <FamilyAvatar person={person} progress={levelProgress(xp)} active size={60} />
            <View style={styles.grow}>
              <View style={styles.row}>
                <View style={styles.grow}>
                  <Text variant="titleMedium">{person.name}</Text>
                  <Text variant="bodySmall" style={{ color: colors.muted }}>{t("Poziom")} {level}</Text>
                </View>
                <Text variant="labelMedium" style={{ color: accent }}>{xp} XP / {nextLevelXp} XP</Text>
              </View>
              <ProgressBar progress={levelProgress(xp)} color={accent} style={[styles.progress, styles.summaryProgress]} />
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color={accent} />
          </Pressable> : null}
          </> : null}

          {tab === "progress" && person ? <View style={card}>
            {plan.admin && plan.people.length > 1 ? <View style={styles.actions}>{plan.people.map(item => (
              <Button key={item.id} compact style={styles.button} mode={person.id === item.id ? "contained" : "outlined"}
                buttonColor={person.id === item.id ? accentFill : undefined} textColor={person.id === item.id ? "#fff" : accent}
                onPress={() => setMemberId(item.id)}>{item.name}</Button>
            ))}</View> : null}
            <View style={[styles.levelCard, { backgroundColor: softAccent }]}>
              <View style={styles.row}>
                <FamilyAvatar person={person} progress={levelProgress(xp)} active size={60} />
                <View style={styles.grow}>
                  <Text variant="titleMedium" style={{ color: colors.text }}>{person.name}</Text>
                  <Text variant="labelMedium" style={{ color: accent }}>{t("Poziom")} {level}</Text>
                </View>
                <Text variant="titleMedium" style={{ color: accent }}>{xp} XP</Text>
              </View>
              <ProgressBar progress={(xp % 100) / 100} color={accent} style={styles.progress} />
              <Text variant="bodySmall" style={{ color: colors.muted }}>{100 - xp % 100} XP {t("do następnego poziomu")}</Text>
            </View>
            {plan.admin && family ? <Button icon="eye-outline" style={styles.button} mode="contained" buttonColor={accentFill} textColor="#fff"
              onPress={() => setActivePreview(childPreview(plan, person))}>{t("Podgląd konta dziecka")}</Button> : null}
            {plan.admin ? <View style={styles.actions}>
              <Button icon="image-outline" style={styles.button} mode="outlined" textColor={accent}
                loading={pickingAvatar} disabled={busy || pickingAvatar} onPress={() => void pickAvatar(person.id)}>
                {t(person.avatar ? "Zmień zdjęcie" : "Ustaw zdjęcie")}
              </Button>
              {person.avatar ? <Button style={styles.button} textColor={accent} disabled={busy || pickingAvatar}
                onPress={() => void post({ action: "avatar", memberId: person.id, image: null })}>{t("Usuń zdjęcie")}</Button> : null}
            </View> : null}
            {!personal ? <>
            <View style={styles.sectionHeading}>
              <MaterialCommunityIcons name="gift-outline" size={20} color={accent} />
              <Text accessibilityRole="header" variant="titleMedium" style={{ color: colors.text }}>{t("Nagrody")}</Text>
            </View>
            {rewards.map(reward => <View style={styles.row} key={reward.id}>
              <View style={[styles.itemIcon, { backgroundColor: surfaces.surfaceStrong }]}>
                <MaterialCommunityIcons name={reward.claimed ? "check" : level >= reward.level ? "gift-outline" : "lock-outline"} size={20} color={accent} />
              </View>
              <View style={styles.grow}><Text>{reward.title}</Text><Text style={{ color: colors.muted }}>
                {reward.claimed ? t("Odebrano") : `${t("Poziom")} ${reward.level}`}
              </Text></View>
              {canClaimReward && !reward.claimed && level >= reward.level ? button("Odbierz", () => void post({ action: "claim", id: reward.id })) : null}
              {plan.admin ? <IconButton icon="trash-can-outline" accessibilityLabel={t("Usuń")} onPress={() => remove("deleteReward", reward.id)} /> : null}
            </View>)}
            {plan.admin ? <>
              <View style={styles.actions}>
                {button("Dodaj nagrodę", () => start("reward"))}
                {plan.childAccess.includes(person.id) ? button("Cofnij dostęp", () => Alert.alert(t("Cofnąć dostęp dziecka?"), undefined, [
                  { text: t("Anuluj"), style: "cancel" },
                  { text: t("Cofnij dostęp"), style: "destructive", onPress: () => void post({ action: "revoke", memberId: person.id }) },
                ])) : null}
              </View>
            </> : null}
            </> : null}
          </View> : tab === "progress" && plan.admin ? <Text>{t("Najpierw dodaj domownika w profilu.")}</Text> : null}
          {plan.admin && family && (tab === "progress" || plan.people.length === 0) ? <Button icon="account-plus-outline"
            style={styles.button} mode="outlined" textColor={accent} disabled={busy}
            onPress={() => openInvite(person?.name)}>{t("Zaproś dziecko")}</Button> : null}
          {plan.admin && family && tab === "progress" ? <Button icon="flask-outline" style={styles.button} mode="outlined"
            textColor={accent} onPress={() => {
              const demo = { id: "demo", name: t("Przykładowe dziecko") };
              setActivePreview({
                admin: false, person: demo, people: [], childAccess: [], completions: [],
                items: [{ id: "demo-task", title: t("Umyj zęby"), kind: "task", memberId: demo.id,
                  date: currentDay, time: "07:30", repeat: "daily", xp: 100 }],
                rewards: [{ id: "demo-reward", title: t("Wybór filmu"), memberId: demo.id, level: 2 }],
              });
            }}>{t("Wypróbuj na przykładzie")}</Button> : null}
        </> : null}
      </ScrollView>
        {form && plan?.admin ? <FamilyModal
          title={t(form.kind === "event" ? (form.id ? "Edytuj wydarzenie" : "Dodaj wydarzenie")
            : form.kind === "task" ? (form.id ? "Edytuj obowiązek" : "Dodaj obowiązek") : "Dodaj nagrodę")}
          subtitle={form.kind === "reward" ? undefined : parsePickedDate(form.date).toLocaleDateString(locale, {
            weekday: "long", day: "numeric", month: "long",
          })}
          icon={form.kind === "event" ? "calendar-plus" : form.kind === "task" ? "checkbox-marked-outline" : "gift-outline"}
          busy={busy} onClose={closeForm}
          actions={<>
            {button("Anuluj", closeForm)}
            {button("Zapisz", save, true, !form.title.trim() || (form.kind !== "event" && !form.memberId))}
          </>}>
          <TextInput mode="outlined" outlineStyle={styles.button} label={t("Nazwa")} value={form.title}
            maxLength={120} onChangeText={title => setForm({ ...form, title })} />
          {form.kind !== "reward" ? <>
            <Button icon="calendar-outline" style={styles.button} mode="outlined" textColor={accent}
              disabled={busy} onPress={() => setFormDateOpen(true)}>{t("Zmień datę")}</Button>
            <DateTimePickerModal isVisible={formDateOpen} mode="date" date={parsePickedDate(form.date)}
              locale={locale} themeVariant={isDark ? "dark" : "light"} confirmTextIOS={t("Wybierz")} cancelTextIOS={t("Anuluj")}
              onCancel={() => setFormDateOpen(false)} onConfirm={date => {
                setFormDateOpen(false);
                setForm(current => current ? { ...current, date: toIsoDate(date) } : undefined);
              }} />
            {form.id && plan.items.some(item => item.id === form.id && item.repeat !== "none") ? <Text style={{ color: colors.muted }}>{t("Zmiany obejmą całą serię.")}</Text> : null}
            <TextInput mode="outlined" outlineStyle={styles.button} label={t("Godzina (opcjonalnie)")} placeholder="08:00"
              value={form.time} maxLength={5} onChangeText={time => setForm({ ...form, time })} />
            <ChoicePicker<PlanItem["repeat"]> title={t("Powtarzanie")} value={form.repeat} disabled={busy}
              options={[
                { id: "none", label: t("Jednorazowo"), icon: "calendar-today" },
                { id: "daily", label: t("Codziennie"), icon: "calendar-clock-outline" },
                { id: "weekly", label: t("Co tydzień"), icon: "calendar-week" },
              ]}
              onChange={repeat => setForm({ ...form, repeat })} />
          </> : null}
          {!personal ? <ChoicePicker title={t("Dla kogo")} value={form.memberId} disabled={busy}
            emptyHint={t("Najpierw dodaj domownika w profilu.")}
            options={[
              ...(form.kind === "event" ? [{ id: "", label: t(business ? "Cały zespół" : "Cała rodzina"), hint: t("Wspólny"), icon: "home-heart" as const }] : []),
              ...plan.people.map(item => ({ id: item.id, label: item.name, hint: t(business ? "Członek zespołu" : "Członek rodziny") })),
            ]}
            onChange={memberId => setForm({ ...form, memberId })} /> : null}
          {form.kind === "task" ? <TextInput mode="outlined" outlineStyle={styles.button} keyboardType="number-pad"
            label="XP" value={form.xp} onChangeText={value => setForm({ ...form, xp: value })} /> : null}
          {form.kind === "reward" ? <TextInput mode="outlined" outlineStyle={styles.button} keyboardType="number-pad"
            label={t("Wymagany poziom")} value={form.level} onChangeText={value => setForm({ ...form, level: value })} /> : null}
        </FamilyModal> : null}
      {invite && plan?.admin ? <FamilyModal title={t("Zaproś dziecko")} icon="account-plus-outline" busy={busy} onClose={() => setInvite(undefined)}
        actions={<>
          {button(invite.code ? "Zamknij" : "Anuluj", () => setInvite(undefined))}
          {inviteMessage
            ? button("Udostępnij zaproszenie", () => void Share.share({ message: inviteMessage }).catch(() => Alert.alert(t("Nie udało się"))), true)
            : button("Utwórz zaproszenie", () => void prepareInvite(), true, invite.name.trim().length < 2)}
        </>}>
        {inviteMessage && invite.code
          ? <>
            <View style={[styles.inviteCode, { backgroundColor: surfaces.surfaceStrong }]}>
              <Text variant="labelMedium" style={{ color: accent }}>{t("Kod zaproszenia dla dziecka")}</Text>
              <Text selectable variant="titleLarge" style={[styles.codeText, { color: colors.text }]}>{invite.code}</Text>
              <Button icon={copied ? "check" : "content-copy"} style={styles.button} mode="outlined" textColor={accent}
                onPress={() => { if (invite.code) void copyInviteCode(invite.code); }}>
                {t(copied ? "Kod skopiowany" : "Kopiuj kod")}
              </Button>
            </View>
            <Text selectable variant="bodyMedium" style={{ color: colors.text }}>{inviteMessage}</Text>
          </>
          : <TextInput mode="outlined" outlineStyle={styles.button} label={t("Imię dziecka")} autoCapitalize="words"
              value={invite.name} maxLength={120} disabled={busy} onChangeText={name => setInvite({ name })} />}
      </FamilyModal> : null}
      {calendarSelection ? <FamilyModal title={t("Kalendarze telefonu")} icon="calendar-sync-outline" busy={false}
        onClose={() => setCalendarSelection(undefined)} actions={calendarSelection.denied ? <>
          {button("Zamknij", () => setCalendarSelection(undefined))}
          {button("Otwórz ustawienia", () => void Linking.openSettings().catch(() => Alert.alert(t("Nie udało się"))), true)}
        </> : <>
          {button("Anuluj", () => setCalendarSelection(undefined))}
          {button("Zapisz", () => void saveCalendars(), true)}
        </>}>
        <Text style={{ color: colors.muted }}>{t(calendarSelection.denied
          ? "Zezwól aplikacji na odczyt kalendarzy w ustawieniach telefonu."
          : "Wybierz kalendarze Google, Apple, Outlook lub inne dodane w telefonie. Wydarzenia widać tylko na tym urządzeniu.")}</Text>
        {!calendarSelection.denied && calendarSelection.calendars.length === 0
          ? <Text>{t("Brak kalendarzy. Dodaj konto w ustawieniach telefonu.")}</Text> : null}
        {calendarSelection.calendars.map(calendar => {
          const checked = calendarSelection.ids.includes(calendar.id);
          return <Pressable key={calendar.id} accessibilityRole="checkbox" accessibilityState={{ checked }}
            style={[styles.calendarChoice, { backgroundColor: checked ? softAccent : colors.panel, borderColor: checked ? accent : colors.divider }]}
            onPress={() => setCalendarSelection(current => current ? { ...current, ids: checked
              ? current.ids.filter(id => id !== calendar.id) : [...current.ids, calendar.id] } : undefined)}>
            <MaterialCommunityIcons name={checked ? "checkbox-marked" : "checkbox-blank-outline"} size={22} color={accent} />
            <View style={styles.grow}>
              <Text variant="titleSmall">{calendar.title}</Text>
              {calendar.source ? <Text variant="bodySmall" style={{ color: colors.muted }}>{calendar.source}</Text> : null}
            </View>
          </Pressable>;
        })}
      </FamilyModal> : null}
      {activePreview ? <Modal animationType="slide" onRequestClose={() => setActivePreview(undefined)}>
        <FamilyPlanScreen preview={activePreview} onExit={() => setActivePreview(undefined)} />
      </Modal> : null}
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, gap: 14 },
  card: { padding: 14, gap: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  item: { minHeight: 58, paddingVertical: 6, paddingHorizontal: 6, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  completed: { textDecorationLine: "line-through" },
  dateNavigation: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  calendarChoice: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderWidth: 1, borderRadius: 13 },
  nextEvent: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 13 },
  ring: { width: 64, height: 64, alignItems: "center", justifyContent: "center" },
  ringLabel: { position: "absolute" },
  people: { gap: 8, paddingTop: 6 },
  person: { width: 72, alignItems: "center", gap: 5 },
  avatar: { width: FAMILY_AVATAR_SIZE, height: FAMILY_AVATAR_SIZE, borderRadius: FAMILY_AVATAR_SIZE / 2, alignItems: "center", justifyContent: "center" },
  summaryProgress: { marginTop: 6 },
  itemIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  checkboxSlot: { width: 30, alignItems: "center" },
  check: { margin: 0, width: 32, height: 40 },
  summaryLine: { minHeight: 20, flexDirection: "row", alignItems: "center", gap: 5 },
  arrow: { margin: 0 },
  sectionHeading: { flexDirection: "row", alignItems: "center", gap: 8 },
  inviteCode: { padding: 14, gap: 10, borderRadius: 13, alignItems: "center" },
  codeText: { textAlign: "center", fontVariant: ["tabular-nums"], letterSpacing: 0.6 },
  dateTile: { minWidth: 52, borderRadius: 13, paddingVertical: 6, paddingHorizontal: 8, alignItems: "center" },
  empty: { alignItems: "center", paddingVertical: 16, gap: 8 },
  xp: { flexDirection: "row", alignItems: "center", gap: 3, borderRadius: 13, paddingHorizontal: 7, paddingVertical: 4, overflow: "hidden" },
  levelCard: { padding: 12, borderRadius: 13, gap: 8 },
  grow: { flex: 1 },
  actions: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  button: { borderRadius: 13 },
  addButton: { flexGrow: 1, flexBasis: 146 },
  progress: { height: 8, borderRadius: 4 },
});
