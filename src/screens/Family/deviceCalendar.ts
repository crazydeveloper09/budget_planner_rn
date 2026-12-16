import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, PermissionsAndroid, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import type { ExpoCalendarEvent } from "expo-calendar";
import { parsePickedDate, toIsoDate } from "../../helpers/dates";

export type DeviceCalendar = { id: string; title: string; source?: string };
export type DeviceEvent = {
  id: string;
  title: string;
  calendarId: string;
  start: Date;
  end: Date;
  allDay: boolean;
};

const nextDate = (date: Date, count: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);
const hasNativeCalendar = Platform.OS !== "web" && Boolean(requireOptionalNativeModule("CalendarNext"));
const loadCalendar = () => import("expo-calendar");

function eventDate(date: Date | string, allDay: boolean) {
  const value = new Date(date);
  // Android stores all-day events as UTC date boundaries.
  return allDay && Platform.OS === "android" && Number.isFinite(value.getTime())
    ? parsePickedDate(value.toISOString().slice(0, 10)) : value;
}

function readEvent(event: ExpoCalendarEvent): DeviceEvent | undefined {
  if (event.status === "canceled") return;
  const start = eventDate(event.startDate, event.allDay);
  const end = eventDate(event.endDate, event.allDay);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return;
  return { id: `${event.calendarId}:${event.id}:${start.getTime()}`, title: event.title,
    calendarId: event.calendarId, start, end, allDay: event.allDay };
}

export function isEventOn(event: DeviceEvent, day: Date) {
  return event.start < nextDate(day, 1) && (event.end > day || event.start >= day);
}

export function deviceEventTime(event: DeviceEvent, day: Date) {
  if (event.allDay || event.start < day) return "";
  return `${String(event.start.getHours()).padStart(2, "0")}:${String(event.start.getMinutes()).padStart(2, "0")}`;
}

export function useDeviceCalendar(profileId: number | undefined, day: string, focused: boolean) {
  const key = profileId === undefined || !hasNativeCalendar ? undefined : `device-calendars.profile.${profileId}`;
  const currentKey = useRef(key);
  currentKey.current = key;
  const [preferences, setPreferences] = useState<{ key: string; ids: string[] }>();
  const [result, setResult] = useState<{ key: string; day: string; calendars: DeviceCalendar[]; events: DeviceEvent[] }>();
  const [refresh, setRefresh] = useState(0);
  const ids = preferences?.key === key ? preferences?.ids : undefined;

  useEffect(() => {
    if (!key) return;
    let active = true;
    void AsyncStorage.getItem(key).then(stored => {
      if (active) setPreferences({ key, ids: stored ? JSON.parse(stored) as string[] : [] });
    }).catch(() => { if (active) setPreferences({ key, ids: [] }); });
    return () => { active = false; };
  }, [key]);

  useEffect(() => {
    if (!key || !focused) return;
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") setRefresh(value => value + 1);
    });
    const timer = setInterval(() => {
      if (AppState.currentState === "active") setRefresh(value => value + 1);
    }, 60_000);
    return () => { subscription.remove(); clearInterval(timer); };
  }, [key, focused]);

  const open = useCallback(async () => {
    const calendar = await loadCalendar();
    const granted = Platform.OS === "android"
      ? await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_CALENDAR) === PermissionsAndroid.RESULTS.GRANTED
      : (await calendar.requestCalendarPermissions()).granted;
    if (!granted) return null;
    const calendars = await calendar.getCalendars(calendar.EntityTypes.EVENT);
    return calendars.map(item => ({ id: item.id, title: item.title, source: item.source?.name }));
  }, []);

  useEffect(() => {
    if (!key || !focused || !ids?.length) return;
    let active = true;
    const load = async () => {
      const calendar = await loadCalendar();
      const granted = Platform.OS === "android"
        ? await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_CALENDAR)
        : (await calendar.getCalendarPermissions()).granted;
      if (!granted) {
        if (active) setResult(undefined);
        return;
      }
      const calendars = (await calendar.getCalendars(calendar.EntityTypes.EVENT))
        .filter(item => ids.includes(item.id));
      const today = parsePickedDate(toIsoDate(new Date()));
      const until = nextDate(today, 60);
      const selected = parsePickedDate(day);
      const calendarIds = calendars.map(item => item.id);
      if (!calendarIds.length) {
        if (active) setResult(undefined);
        return;
      }
      const dates = selected >= today && selected < until
        ? [[today, until]] : [[today, until], [selected, nextDate(selected, 1)]];
      const events = (await Promise.all(dates.map(([from, to]) => calendar.listEvents(calendarIds, from, to)))).flat();
      const unique = new Map<string, DeviceEvent>();
      events.forEach(event => {
        const value = readEvent(event);
        if (value) unique.set(value.id, value);
      });
      if (active) setResult({ key, day, calendars: calendars.map(item => ({ id: item.id, title: item.title, source: item.source?.name })),
        events: [...unique.values()] });
    };
    void load().catch(() => { if (active) setResult(undefined); });
    return () => { active = false; };
  }, [key, ids, focused, day, refresh]);

  const save = async (selection: string[]) => {
    if (!key) return;
    await AsyncStorage.setItem(key, JSON.stringify(selection));
    if (currentKey.current === key) setPreferences({ key, ids: selection });
  };
  const events = result?.key === key && result?.day === day
    ? result.events.filter(event => ids?.includes(event.calendarId)) : [];
  return { available: Boolean(key), ids: ids ?? [], events, calendars: result?.key === key ? result?.calendars ?? [] : [], open, save };
}
