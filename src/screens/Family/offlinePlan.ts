import AsyncStorage from "@react-native-async-storage/async-storage";
import { randomUUID } from "expo-crypto";
import { familyLevel, occursOn, type FamilyPlanView } from "../../../server/src/lib/familyPlan";

export type Operation = {
  key: string;
  body: Record<string, unknown>;
  localMemberName?: string;
};
type SavedPlan = { binding?: string; base: FamilyPlanView; pending: Operation[] };

const listeners = new Map<string, Set<(plan: SavedPlan) => void>>();
const writes = new Map<string, Promise<unknown>>();
export function withPlan<T>(key: string, operation: () => Promise<T>) {
  const next = (writes.get(key) ?? Promise.resolve()).catch(() => undefined).then(operation);
  writes.set(key, next);
  void next.finally(() => { if (writes.get(key) === next) writes.delete(key); }).catch(() => undefined);
  return next;
}

export async function readPlan(key: string, binding: string | undefined, initial: FamilyPlanView): Promise<SavedPlan> {
  const raw = await AsyncStorage.getItem(key);
  const record = raw ? JSON.parse(raw) as SavedPlan : undefined;
  if (record && (!record.binding || !binding || record.binding === binding)) return record;
  return { binding, base: initial, pending: [] };
}

export async function writePlan(key: string, value: SavedPlan) {
  await AsyncStorage.setItem(key, JSON.stringify(value));
  listeners.get(key)?.forEach(listener => listener(value));
}

export function observePlan(key: string, listener: (plan: SavedPlan) => void) {
  const subscribers = listeners.get(key) ?? new Set();
  subscribers.add(listener);
  listeners.set(key, subscribers);
  return () => {
    subscribers.delete(listener);
    if (!subscribers.size) listeners.delete(key);
  };
}

export function makeOperation(body: Record<string, unknown>, plan: FamilyPlanView): Operation {
  const id = body.action === "item" || body.action === "reward" ? randomUUID() : body.id;
  const localMemberName = typeof body.memberId === "string" && body.memberId.startsWith("local:")
    ? plan.people.find(person => person.id === body.memberId)?.name : undefined;
  return { key: randomUUID(), body: { ...body, id }, localMemberName };
}

export function cloudOperation(operation: Operation, plan: FamilyPlanView) {
  if (operation.body.memberId === "local:self") {
    return plan.admin && plan.people[0] ? { ...operation.body, memberId: plan.people[0].id } : undefined;
  }
  if (!operation.localMemberName) return operation.body;
  const person = plan.people.find(item => item.name === operation.localMemberName);
  return person ? { ...operation.body, memberId: person.id } : undefined;
}

export function applyOperation(plan: FamilyPlanView, { body }: Operation): FamilyPlanView {
  const id = body.id as string;
  switch (body.action) {
    case "item":
    case "editItem": {
      const item = {
        id, title: String(body.title).trim(), kind: body.kind, date: body.date,
        time: body.time, repeat: body.repeat, memberId: body.memberId, xp: body.kind === "task" ? body.xp : 0,
      } as FamilyPlanView["items"][number];
      return { ...plan, items: plan.items.some(entry => entry.id === id)
        ? plan.items.map(entry => entry.id === id ? item : entry) : [...plan.items, item] };
    }
    case "deleteItem":
      return { ...plan, items: plan.items.filter(item => item.id !== id) };
    case "reward":
      return plan.rewards.some(reward => reward.id === id) ? plan : {
        ...plan, rewards: [...plan.rewards, { id, title: String(body.title).trim(), memberId: body.memberId as string, level: body.level as number }],
      };
    case "deleteReward":
      return { ...plan, rewards: plan.rewards.filter(reward => reward.id !== id) };
    case "avatar": {
      const image = typeof body.image === "string" ? body.image : undefined;
      return { ...plan, people: plan.people.map(person => person.id === body.memberId ? { ...person, avatar: image } : person) };
    }
    case "complete": {
      const task = plan.items.find(item => item.id === id && item.kind === "task");
      const date = body.date;
      if (!task?.memberId || typeof date !== "string" || !occursOn(task, date) ||
          plan.completions.some(entry => entry.itemId === id && entry.memberId === task.memberId && entry.date === date)) return plan;
      return { ...plan, completions: [...plan.completions, { itemId: id, date, memberId: task.memberId, xp: task.xp }] };
    }
    case "claim": {
      const reward = plan.rewards.find(entry => entry.id === id);
      if (!reward) return plan;
      const xp = plan.completions.filter(entry => entry.memberId === reward.memberId).reduce((total, entry) => total + entry.xp, 0);
      if (familyLevel(xp) < reward.level) return plan;
      return { ...plan, rewards: plan.rewards.map(entry => entry.id === id ? { ...entry, claimed: true } : entry) };
    }
    default:
      return plan;
  }
}

export function visiblePlan(record: SavedPlan, initial: FamilyPlanView): FamilyPlanView {
  const localPeople = initial.people.filter(person => !record.base.people.some(item => item.name === person.name) &&
    !(record.binding && record.base.admin && record.base.people.length && person.id === "local:self"));
  const people = record.base.admin ? [...record.base.people, ...localPeople] : [];
  const pending = record.pending.map(operation => {
    const body = record.binding ? cloudOperation(operation, record.base) : undefined;
    return body ? { ...operation, body } : operation;
  });
  return pending.reduce(applyOperation, { ...record.base, people });
}
