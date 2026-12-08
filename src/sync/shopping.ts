import { api } from "../api/client";
import { decryptJson, encryptJson } from "../crypto/e2e";
import { loadDek } from "../crypto/keystore";
import { importShoppingCloud, listShoppingCloud, type ShoppingCloudList } from "../db/shoppingCloud";
import { hasInternet } from "./connectivity";

type RemoteList = { listId: string; revision: string; deleted: boolean; nonce: string; ciphertext: string };
const running = new WeakMap<AbortSignal, Promise<void>>();

export function syncShoppingLists(profileId: number, householdId: string, signal: AbortSignal) {
  const previous = running.get(signal) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(() => exchange(profileId, householdId, signal));
  running.set(signal, next);
  return next;
}

async function exchange(profileId: number, householdId: string, signal: AbortSignal) {
  if (signal.aborted || !(await hasInternet())) return;
  const dek = await loadDek();
  if (!dek || signal.aborted) return;

  const path = `/households/${encodeURIComponent(householdId)}/shopping`;
  const receive = async () => {
    const { data } = await api.get<{ lists: RemoteList[] }>(path, { signal });
    if (signal.aborted) return [];
    const documents = data.lists.map(envelope => {
      const document = decryptJson<ShoppingCloudList>(dek, envelope);
      if (document.list.id !== envelope.listId || document.list.revision !== envelope.revision ||
          Boolean(document.list.deleted) !== envelope.deleted) throw new Error("Invalid shopping list envelope");
      return document;
    });
    if (documents.length) await importShoppingCloud(profileId, documents, signal);
    return data.lists;
  };

  const remote = new Map((await receive()).map(list => [list.listId, list]));
  if (signal.aborted) return;
  let conflict = false;
  for (const document of await listShoppingCloud(profileId)) {
    if (signal.aborted) return;
    const { id, revision, deleted } = document.list;
    const existing = remote.get(id);
    if (existing?.deleted && !deleted || existing?.revision === revision) continue;
    // A tombstone contains no list, product or cart details.
    const payload = deleted ? { list: { ...document.list, name: "", items: "[]", budget_minor: null, planned_date: null }, sessions: [] } : document;
    const result = await api.put(`${path}/${encodeURIComponent(id)}`, { revision, deleted: Boolean(deleted), ...encryptJson(dek, payload) }, {
      signal, validateStatus: status => status === 204 || status === 409,
    });
    if (result.status === 409) conflict = true;
  }
  if (conflict && !signal.aborted) await receive();
}
