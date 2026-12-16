export type PlanItem = {
  id: string;
  title: string;
  kind: "event" | "task";
  date: string;
  time: string;
  memberId: string | null;
  repeat: "none" | "daily" | "weekly";
  xp: number;
};
export type Completion = { itemId: string; memberId: string; date: string; xp: number };
export type Reward = { id: string; title: string; memberId: string; level: number; claimed?: boolean };
export type Person = { id: string; name: string; avatar?: string };
export type FamilyPlanView = {
  admin: boolean;
  person: Person | null;
  people: Person[];
  items: PlanItem[];
  completions: Completion[];
  rewards: Reward[];
  childAccess: string[];
};

export const validDay = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
};

export function occursOn(item: PlanItem, date: string) {
  if (!validDay(date) || date < item.date) return false;
  if (item.repeat === "none") return item.date === date;
  return item.repeat === "daily" || (Date.parse(date) - Date.parse(item.date)) % 604800000 === 0;
}

export const familyLevel = (xp: number) => 1 + Math.floor(xp / 100);
