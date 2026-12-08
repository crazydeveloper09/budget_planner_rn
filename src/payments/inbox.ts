import AsyncStorage from "@react-native-async-storage/async-storage";
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";
import { parseAndroidPayment, PaymentDraft } from "./draft";

const inboxKey = "payment-inbox.apple.v1";
const rulesKey = "payment-inbox.rules.v1";
const retention = 30 * 24 * 60 * 60 * 1000;
const listeners = new Set<() => void>();
export function onPaymentInboxChange(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

type LocalRecord = { id: string; time: number; draft?: PaymentDraft };

export const androidPayments = Platform.OS === "android" ? requireOptionalNativeModule<{
  hasAccess(): Promise<boolean>;
  openSettings(): Promise<void>;
  read(): Promise<string[]>;
  dismiss(id: string): Promise<void>;
}>("PaymentNotifications") : null;

let writes: Promise<unknown> = Promise.resolve();
async function localRecords(): Promise<LocalRecord[]> {
  const stored = await AsyncStorage.getItem(inboxKey);
  return (stored ? JSON.parse(stored) as LocalRecord[] : []).filter(record => record.time >= Date.now() - retention);
}

function editLocal(edit: (records: LocalRecord[]) => LocalRecord[]) {
  const operation = writes.then(async () => {
    const next = edit(await localRecords());
    await AsyncStorage.setItem(inboxKey, JSON.stringify(next));
    listeners.forEach(listener => listener());
  });
  writes = operation.catch(() => undefined);
  return operation;
}

export function enqueueLocalPayment(draft: PaymentDraft) {
  return editLocal(records => records.some(record => record.id === draft.id)
    ? records : [{ id: draft.id, time: draft.time, draft }, ...records]);
}

export async function listPaymentDrafts(): Promise<PaymentDraft[]> {
  await writes;
  const [records, rows] = await Promise.all([localRecords(), androidPayments?.read()]);
  const drafts = records.flatMap(record => record.draft ? [record.draft] : []);
  for (const row of rows ?? []) {
    const draft = parseAndroidPayment(JSON.parse(row));
    if (draft) drafts.push(draft);
  }
  return drafts.sort((a, b) => b.time - a.time);
}

export async function dismissPayment(draft: PaymentDraft) {
  if (draft.source === "apple" || draft.demo) {
    await editLocal(records => records.map(record => record.id === draft.id
      ? { id: record.id, time: record.time } : record));
  } else {
    await androidPayments?.dismiss(draft.id);
    listeners.forEach(listener => listener());
  }
}

export async function getPaymentRules(): Promise<Record<string, number>> {
  const stored = await AsyncStorage.getItem(rulesKey);
  return stored ? JSON.parse(stored) : {};
}

export async function setPaymentRule(key: string, profileId: number) {
  const rules = await getPaymentRules();
  await AsyncStorage.setItem(rulesKey, JSON.stringify({ ...rules, [key]: profileId }));
}
