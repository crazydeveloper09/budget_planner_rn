import { api } from "../api/client";
import { decryptReceipt, encryptReceipt, ReceiptPlaintext } from "../crypto/e2e";
import { loadDek } from "../crypto/keystore";
import { Transaction } from "../db/interfaces";
import {
  applyReceiptDetails,
  clearReceiptTombstone,
  getReceipt,
  insertReceipt,
  listReceipts,
  listReceiptTombstones,
  markReceiptSynced,
  receiptSyncVersions,
  rematchReceipts,
  removeReceipt,
} from "../db/receipts";
import { readReceiptBase64, receiptFileExists, writeReceiptBase64 } from "../helpers/receiptFiles";

type RemoteReceiptIndex = {
  id: string;
  deleted: boolean;
  updatedAt: string;
};

const RECEIPT_TIMEOUT_MS = 60_000;

async function listRemoteReceipts(signal: AbortSignal): Promise<RemoteReceiptIndex[]> {
  const { data } = await api.get<{ receipts: RemoteReceiptIndex[] }>("/households/receipts", {
    timeout: RECEIPT_TIMEOUT_MS,
    signal,
  });
  return data.receipts ?? [];
}

async function uploadReceipt(payload: ReceiptPlaintext, signal: AbortSignal) {
  const dek = await loadDek();
  if (!dek || signal.aborted) throw new Error("Receipt session unavailable");
  const envelope = encryptReceipt(dek, payload);
  const { data } = await api.put<{ updatedAt?: string }>(`/households/receipts/${payload.id}`, envelope, { timeout: RECEIPT_TIMEOUT_MS, signal });
  return data.updatedAt ?? null;
}

async function downloadReceipt(id: string, signal: AbortSignal): Promise<ReceiptPlaintext | null> {
  const dek = await loadDek();
  if (!dek || signal.aborted) throw new Error("Receipt session unavailable");
  const { data } = await api.get<{ nonce: string; ciphertext: string }>(`/households/receipts/${id}`, {
    timeout: RECEIPT_TIMEOUT_MS,
    signal,
  });
  if (!data?.nonce || !data?.ciphertext) return null;
  return decryptReceipt(dek, data);
}

export async function uploadLocalReceipts(userId: number, signal: AbortSignal) {
  const versions = await receiptSyncVersions(userId);
  const local = await listReceipts(userId);
  const remote = await listRemoteReceipts(signal);
  const remoteById = new Map(remote.map((item) => [item.id, item]));
  const tombstones = await listReceiptTombstones();

  for (const id of tombstones) {
    if (signal.aborted) return;
    if (!remoteById.has(id)) continue;
    try {
      await api.delete(`/households/receipts/${id}`, { timeout: RECEIPT_TIMEOUT_MS, signal });
      await clearReceiptTombstone(id);
    } catch {
      // retry next sync
    }
  }

  for (const receipt of local) {
    if (signal.aborted) return;
    if (tombstones.includes(receipt.id)) continue;
    const existing = remoteById.get(receipt.id);
    const version = versions.get(receipt.id) ?? null;
    if (existing?.deleted || (existing && !version?.startsWith("pending:"))) continue;
    const image = await readReceiptBase64(receipt.uri);
    if (!image) continue;
    const updatedAt = await uploadReceipt({
      id: receipt.id,
      standalone: receipt.standalone,
      date: receipt.date,
      name: receipt.name,
      category: receipt.category,
      amount: receipt.amount,
      ownerName: receipt.ownerName,
      createdAt: receipt.createdAt,
      image,
    }, signal);
    await markReceiptSynced(receipt.id, version, updatedAt);
  }
}

export async function downloadRemoteReceipts(userId: number, entries: Transaction[], signal: AbortSignal) {
  const pending = await receiptSyncVersions(userId);
  if (Array.from(pending.values()).some((version) => version?.startsWith("pending:"))) {
    try {
      await uploadLocalReceipts(userId, signal);
    } catch {
      // Preserve pending edits and still pull other receipts.
    }
  }
  const remote = await listRemoteReceipts(signal);
  const tombstones = new Set(await listReceiptTombstones());
  const versions = await receiptSyncVersions(userId);

  for (const item of remote) {
    if (signal.aborted) return;
    const local = await getReceipt(item.id);
    if (local && local.userId !== userId) continue;
    if (item.deleted) {
      if (local) await removeReceipt(item.id, { tombstone: false });
      continue;
    }
    if (tombstones.has(item.id)) continue;
    const version = versions.get(item.id) ?? null;
    try {
      const missingImage = local && !(await receiptFileExists(local.uri));
      const keepLocalDetails = version?.startsWith("pending:") || (version != null && version >= item.updatedAt);
      if (local && keepLocalDetails && !missingImage) continue;
      const payload = await downloadReceipt(item.id, signal);
      if (!payload?.image || signal.aborted) continue;
      if (payload.id !== item.id) continue;
      if (local) {
        if (missingImage) await writeReceiptBase64(item.id, payload.image);
        if (!keepLocalDetails && !signal.aborted) await applyReceiptDetails(item.id, version, item.updatedAt, payload);
        continue;
      }
      const stored = await writeReceiptBase64(payload.id, payload.image);
      await insertReceipt(userId, {
        id: payload.id,
        standalone: payload.standalone,
        entryId: null,
        date: payload.date,
        name: payload.name,
        category: payload.category,
        amount: payload.amount,
        ownerName: payload.ownerName ?? null,
        createdAt: payload.createdAt,
        uri: stored.uri,
        fileName: stored.fileName,
      });
      await markReceiptSynced(item.id, null, item.updatedAt);
    } catch {
      // missing blob is retried on next live pull
    }
  }

  if (!signal.aborted) await rematchReceipts(userId, entries);
}

export async function migrateEmbeddedReceipts(
  userId: number,
  embedded: Array<ReceiptPlaintext & { image?: string }>
) {
  for (const item of embedded) {
    if (!item.image) continue;
    const existing = await getReceipt(item.id);
    if (!existing) {
      const stored = await writeReceiptBase64(item.id, item.image);
      await insertReceipt(userId, {
        id: item.id,
        standalone: item.standalone,
        entryId: null,
        date: item.date,
        name: item.name,
        category: item.category,
        amount: item.amount,
        ownerName: item.ownerName ?? null,
        createdAt: item.createdAt,
        uri: stored.uri,
        fileName: stored.fileName,
      });
    }
  }
}
