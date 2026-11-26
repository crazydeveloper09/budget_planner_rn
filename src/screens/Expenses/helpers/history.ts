import type { Transaction } from "../../../db/interfaces";

export function indexHistoryDays(entries: Transaction[]) {
  const days = new Map<string, Transaction[]>();
  for (const entry of entries) {
    if (entry.regular) continue;
    const group = days.get(entry.date);
    if (group) group.push(entry);
    else days.set(entry.date, [entry]);
  }
  return days;
}

export type HistoryMonth = { key: string; days: string[] };
export type HistoryYear = { key: string; months: HistoryMonth[] };

export function groupHistoryDays(dates: Iterable<string>, today: string, year: string, month: string): HistoryYear[] {
  const sortedDates = Array.from(new Set([today, ...dates])).sort().reverse();
  const years = new Map<string, HistoryYear>();
  const months = new Map<string, HistoryMonth>();
  for (const date of sortedDates) {
    const yearKey = date.slice(0, 4);
    const monthKey = date.slice(0, 7);
    if ((year && yearKey !== year) || (month && date.slice(5, 7) !== month)) continue;
    let currentYear = years.get(yearKey);
    if (!currentYear) {
      currentYear = { key: yearKey, months: [] };
      years.set(yearKey, currentYear);
    }
    let currentMonth = months.get(monthKey);
    if (!currentMonth) {
      currentMonth = { key: monthKey, days: [] };
      months.set(monthKey, currentMonth);
      currentYear.months.push(currentMonth);
    }
    if (date === today) currentMonth.days.unshift(date);
    else currentMonth.days.push(date);
  }
  return Array.from(years.values());
}

export function formatDayHeading(date: Date, locale: string) {
  const label = date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  return label.charAt(0).toLocaleUpperCase(locale) + label.slice(1);
}
