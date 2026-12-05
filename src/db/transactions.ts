import { AccountType, MemberRole, NewTransaction, Transaction, TransactionType, WalletAdjustment } from "./interfaces";
import { Database, getDb, withDatabaseTransaction } from "./init";
import { SHARED_OWNER_ID } from "../helpers/owners";
import { getRandomBytes } from "expo-crypto";
import { bytesToHex } from "../crypto/bytes";
import { shoppingMoneyDigits, toShoppingMinor } from "../helpers/shoppingMoney";
import { toIsoDate } from "../helpers/dates";
import { familyWalletTotal, transactionWalletMember, walletNet } from "../helpers/wallet";

type EntryRow = {
  id: number;
  user_id: number;
  entry_date: string;
  entry_kind: TransactionType;
  title: string;
  category: string;
  amount: number;
  is_regular: number;
  member_id: number;
  payer_member_id?: number | null;
  shopping_session_id?: string | null;
  recurring_key?: string | null;
  loan_payment_key?: string | null;
};

function mapEntry(row: EntryRow): Transaction {
  return {
    id: row.id,
    userId: row.user_id,
    date: row.entry_date,
    type: row.entry_kind,
    name: row.title ?? "",
    category: row.category,
    amount: row.amount,
    regular: Boolean(row.is_regular),
    memberId: row.member_id ? row.member_id : null,
    ...(row.payer_member_id ? { payerMemberId: row.payer_member_id } : {}),
    ...(row.shopping_session_id ? { shoppingSessionId: row.shopping_session_id } : {}),
    ...(row.recurring_key ? { recurringKey: row.recurring_key } : {}),
    ...(row.loan_payment_key ? { loanPaymentKey: row.loan_payment_key } : {}),
  };
}

export async function listTransactions(userId: number, connection?: Database): Promise<Transaction[]> {
  const database = connection ?? await getDb();
  const rows = await database.getAllAsync<EntryRow>(
    "SELECT * FROM entries WHERE user_id = ? ORDER BY id DESC",
    [Number(userId)]
  );

  return rows.map(mapEntry);
}

async function expensePayer(database: Database, userId: number, input: NewTransaction, fallback?: number | null) {
  const id = input.payerMemberId === undefined ? fallback : input.payerMemberId;
  if (input.type !== "expense" || !id) return null;
  const member = await database.getFirstAsync<{ id: number }>(
    `SELECT members.id FROM members JOIN users ON users.id = members.user_id
     WHERE members.id = ? AND members.user_id = ? AND members.role = 'family' AND users.account_type = 'family'`,
    [id, userId]
  );
  return member?.id ?? null;
}

export async function addTransaction(userId: number, input: NewTransaction, connection?: Database): Promise<Transaction> {
  const database = connection ?? await getDb();
  const recurringKey = input.recurringKey ?? (input.regular && input.type === "expense" ? bytesToHex(getRandomBytes(16)) : undefined);
  const title = String(input.name ?? "").trim();
  const category = String(input.category ?? "").trim();
  const amount = Number(input.amount);
  const isRegular = input.regular ? 1 : 0;
  const memberId = Number(input.memberId ?? SHARED_OWNER_ID);
  const payerMemberId = await expensePayer(database, userId, input);

  const params = {
    $userId: Number(userId),
    $entryDate: String(input.date),
    $entryKind: String(input.type),
    $title: title,
    $category: category,
    $amount: amount,
    $isRegular: isRegular,
    $memberId: memberId,
  };

  let result: { lastInsertRowId: number };
  if (input.shoppingSessionId) {
    result = await database.runAsync(
      `INSERT INTO entries (user_id, entry_date, entry_kind, title, category, amount, is_regular, member_id, payer_member_id, shopping_session_id)
       VALUES (?, ?, 'expense', ?, ?, ?, 0, ?, ?, ?)`,
      [userId, input.date, title, category, amount, memberId, payerMemberId, input.shoppingSessionId]
    );
  } else if (payerMemberId) {
    result = await database.runAsync(
      `INSERT INTO entries (user_id, entry_date, entry_kind, title, category, amount, is_regular, member_id, recurring_key, payer_member_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [params.$userId, params.$entryDate, params.$entryKind, title, category, amount, isRegular, memberId, recurringKey ?? null, payerMemberId]
    );
  } else if (connection || recurringKey) {
    result = await database.runAsync(
      `INSERT INTO entries (user_id, entry_date, entry_kind, title, category, amount, is_regular, member_id, recurring_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [params.$userId, params.$entryDate, params.$entryKind, title, category, amount, isRegular, memberId, recurringKey ?? null]
    );
  } else try {
    result = await database.runAsync(
      `INSERT INTO entries (user_id, entry_date, entry_kind, title, category, amount, is_regular, member_id)
       VALUES ($userId, $entryDate, $entryKind, $title, $category, $amount, $isRegular, $memberId)`,
      params
    );
  } catch {
    const escaped = (value: string) => value.replace(/'/g, "''");
    await database.execAsync(
      `INSERT INTO entries (user_id, entry_date, entry_kind, title, category, amount, is_regular, member_id)
       VALUES (${params.$userId}, '${escaped(params.$entryDate)}', '${escaped(params.$entryKind)}', '${escaped(params.$title)}', '${escaped(params.$category)}', ${params.$amount}, ${params.$isRegular}, ${params.$memberId})`
    );
    const row = await database.getFirstAsync<{ id: number }>(
      "SELECT id FROM entries ORDER BY id DESC LIMIT 1"
    );
    result = { lastInsertRowId: row?.id ?? 0 };
  }

  return {
    id: Number(result.lastInsertRowId),
    userId: Number(userId),
    date: String(input.date),
    type: input.type,
    name: title,
    category,
    amount,
    regular: Boolean(isRegular),
    memberId: memberId || null,
    ...(input.shoppingSessionId ? { shoppingSessionId: input.shoppingSessionId } : {}),
    ...(payerMemberId ? { payerMemberId } : {}),
    ...(recurringKey ? { recurringKey } : {}),
  };
}

function walletEffect(entry: Transaction) {
  return entry.regular ? 0 : entry.type === "income" ? entry.amount : -entry.amount;
}

async function adjustMemberWallets(database: Database, userId: number, original: Transaction, updated?: Transaction) {
  const originalMember = transactionWalletMember(original);
  const updatedMember = updated ? transactionWalletMember(updated) : null;
  const changes = new Map<number, number>();
  if (originalMember) changes.set(originalMember, -walletEffect(original));
  if (updated && updatedMember) changes.set(updatedMember, (changes.get(updatedMember) ?? 0) + walletEffect(updated));
  for (const [memberId, delta] of changes) {
    if (delta === 0) continue;
    await database.runAsync(
      `UPDATE members SET wallet_balance = ROUND(wallet_balance + ?, 2)
       WHERE user_id = ? AND id = ? AND role = 'family' AND wallet_balance IS NOT NULL AND wallet_after_id >= ?`,
      [delta, userId, memberId, original.id]
    );
  }
}

async function recordLedgerChange(database: Database, userId: number, entries: Transaction[], original: Transaction, updated?: Transaction) {
  const profile = await database.getFirstAsync<{
    account_type: AccountType;
    wallet_balance: number | null;
    wallet_after_id: number;
    wallet_set_on: string | null;
    wallet_history: string;
  }>("SELECT account_type, wallet_balance, wallet_after_id, wallet_set_on, wallet_history FROM users WHERE id = ?", [userId]);
  if (!profile) return;
  const family = profile.account_type === "family";
  if (!family && profile.wallet_balance == null) return;
  const members = family ? await database.getAllAsync<{
    id: number; role: MemberRole; wallet_balance: number | null; wallet_after_id: number;
  }>("SELECT id, role, wallet_balance, wallet_after_id FROM members WHERE user_id = ? AND role = 'family'", [userId]) : [];
  const counts = (entry: Transaction) => !family || members.some(member => member.id === transactionWalletMember(entry));
  const delta = Math.round(((updated && counts(updated) ? walletEffect(updated) : 0) -
    (counts(original) ? walletEffect(original) : 0)) * 100) / 100;
  if (delta === 0) return;
  const baseline = profile.wallet_balance ?? 0;
  const before = family ? familyWalletTotal(members.map(member => ({
    id: member.id, role: member.role, walletBalance: member.wallet_balance, walletAfterId: member.wallet_after_id,
  })), entries) : Math.round((baseline + walletNet(entries, profile.wallet_after_id)) * 100) / 100;
  const now = new Date();
  const history: WalletAdjustment[] = JSON.parse(profile.wallet_history || "[]");
  const newId = () => "wa_" + bytesToHex(getRandomBytes(16));
  if (!family && !history.length) {
    history.push({ id: newId(), date: profile.wallet_set_on ?? toIsoDate(now), createdAt: null, before: null, after: baseline });
  }
  const detail = (entry: Transaction) => ({
    date: entry.date, type: entry.type, name: entry.name, category: entry.category, amount: entry.amount, regular: entry.regular,
  });
  history.push({
    id: newId(), date: toIsoDate(now), createdAt: now.toISOString(), before, after: Math.round((before + delta) * 100) / 100,
    ...(updated ? { reason: "transaction_updated", editedTransaction: { before: detail(original), after: detail(updated) } }
      : { reason: "transaction_deleted", deletedTransaction: detail(original) }),
  });
  if (family) {
    await database.runAsync("UPDATE users SET wallet_history = ? WHERE id = ?", [JSON.stringify(history), userId]);
  } else {
    const next = original.id <= profile.wallet_after_id ? Math.round((baseline + delta) * 100) / 100 : baseline;
    await database.runAsync("UPDATE users SET wallet_balance = ?, wallet_history = ? WHERE id = ?", [next, JSON.stringify(history), userId]);
  }
}

export async function updateTransaction(id: number, input: NewTransaction, userId: number): Promise<Transaction> {
  return withDatabaseTransaction(async (database) => {
    const rows = await database.getAllAsync<EntryRow>("SELECT * FROM entries WHERE user_id = ?", [Number(userId)]);
    const entries = rows.map(mapEntry);
    const original = entries.find(entry => entry.id === id);
    if (!original) throw new Error("Nie znaleziono transakcji do edycji.");
    if (original.loanPaymentKey) throw new Error("Zmień spłatę w harmonogramie zobowiązania.");
    const updated: Transaction = {
      ...original, date: String(input.date), type: input.type,
      name: String(input.name ?? "").trim(), category: String(input.category ?? "").trim(),
      amount: Number(input.amount), regular: Boolean(input.regular),
      memberId: Number(input.memberId ?? SHARED_OWNER_ID) || null,
      payerMemberId: await expensePayer(database, userId, input, original.payerMemberId),
    };
    if (original.shoppingSessionId) {
      if (updated.type !== "expense" || updated.regular || !Number.isFinite(updated.amount) || updated.amount < 0) {
        throw new Error("Zakupy muszą pozostać wydatkiem jednorazowym.");
      }
      const shopping = await database.getFirstAsync<{ currency: string; final_minor: number }>(
        `SELECT l.currency, s.final_minor FROM shopping_sessions s
         JOIN shopping_lists l ON l.user_id = s.user_id AND l.id = s.list_id
         WHERE s.user_id = ? AND s.id = ? AND s.status = 'recorded'`, [userId, original.shoppingSessionId]
      );
      if (shopping) {
        const finalMinor = toShoppingMinor(updated.amount, shopping.currency);
        const scale = 10 ** shoppingMoneyDigits(shopping.currency);
        if (!Number.isSafeInteger(finalMinor) || finalMinor / scale !== updated.amount) {
          throw new Error("Sprawdź datę i kwotę końcową.");
        }
        await database.runAsync(
          `UPDATE shopping_sessions SET day = ?, category = ?, adjustment_minor = adjustment_minor + ?, final_minor = ?
           WHERE user_id = ? AND id = ?`,
          [updated.date, updated.category, finalMinor - shopping.final_minor, finalMinor, userId, original.shoppingSessionId]
        );
      }
    }
    await recordLedgerChange(database, userId, entries, original, updated);
    await database.runAsync(
      "UPDATE entries SET entry_date = ?, entry_kind = ?, title = ?, category = ?, amount = ?, is_regular = ?, member_id = ? WHERE id = ? AND user_id = ?",
      [updated.date, updated.type, updated.name, updated.category, updated.amount, updated.regular ? 1 : 0, updated.memberId ?? SHARED_OWNER_ID, Number(id), Number(userId)]
    );
    if (original.payerMemberId || updated.payerMemberId) {
      await database.runAsync("UPDATE entries SET payer_member_id = ? WHERE id = ? AND user_id = ?", [updated.payerMemberId ?? null, id, userId]);
    }
    await adjustMemberWallets(database, userId, original, updated);
    return updated;
  });
}

export async function removeTransaction(id: number, userId: number): Promise<void> {
  await withDatabaseTransaction((database) => removeTransactionRow(database, id, userId));
}

export async function removeTransactionRow(database: Database, id: number, userId: number, fromLoan = false): Promise<void> {
    const rows = await database.getAllAsync<EntryRow>("SELECT * FROM entries WHERE user_id = ?", [Number(userId)]);
    const entries = rows.map(mapEntry);
    const entry = entries.find(item => item.id === id);
    if (!entry) return; // Repeated deletion must never refund twice.
    if (entry.loanPaymentKey && !fromLoan) throw new Error("Cofnij spłatę w harmonogramie zobowiązania.");
    if (entry.shoppingSessionId) {
      await database.runAsync(
        "INSERT INTO shopping_voids (user_id, session_id) VALUES (?, ?) ON CONFLICT DO NOTHING",
        [userId, entry.shoppingSessionId]
      );
      await database.runAsync(
        "UPDATE shopping_sessions SET status = 'voided' WHERE user_id = ? AND id = ? AND status = 'recorded'",
        [userId, entry.shoppingSessionId]
      );
      await database.runAsync(
        `UPDATE shopping_lists SET status = 'active' WHERE user_id = ? AND status = 'completed'
         AND id = (SELECT list_id FROM shopping_sessions WHERE user_id = ? AND id = ?)`,
        [userId, userId, entry.shoppingSessionId]
      );
    }
    await recordLedgerChange(database, userId, entries, entry);
    await adjustMemberWallets(database, userId, entry);
    await database.runAsync("DELETE FROM entries WHERE id = ? AND user_id = ?", [Number(id), Number(userId)]);
}

export async function replaceRegularTransactions(
  userId: number,
  items: NewTransaction[]
): Promise<void> {
  const database = await getDb();
  await database.runAsync("DELETE FROM entries WHERE user_id = ? AND is_regular = 1", [Number(userId)]);
  for (const item of items) {
    await addTransaction(userId, item);
  }
}

export async function replaceAllTransactions(userId: number, items: NewTransaction[], onReplace?: (database: Database) => Promise<void>, connection?: Database): Promise<void> {
  const replace = async (database: Database) => {
    if (items.some(item => item.shoppingSessionId)) {
      const voids = await database.getAllAsync<{ session_id: string }>(
        "SELECT session_id FROM shopping_voids WHERE user_id = ?", [userId]
      );
      const voidedIds = new Set(voids.map(row => row.session_id));
      if (items.some(item => item.shoppingSessionId && voidedIds.has(item.shoppingSessionId))) {
        // A stale snapshot includes this expense in its wallet baseline. Reject the
        // snapshot as a whole so omitting the row cannot leave the wallet out of balance.
        throw new Error("Migawka budżetu zawiera anulowane zakupy.");
      }
    }
    await database.runAsync("DELETE FROM entries WHERE user_id = ?", [Number(userId)]);
    for (const item of items) {
      if (item.loanPaymentKey) {
        await insertLoanExpense(database, userId, item, item.loanPaymentKey);
      } else {
        await addTransaction(userId, item, database);
      }
    }
    await onReplace?.(database);
  };
  if (connection) await replace(connection);
  else await withDatabaseTransaction(replace);
}

export async function insertLoanExpense(database: Database, userId: number, entry: NewTransaction, key: string) {
  const payerMemberId = await expensePayer(database, userId, entry);
  if (payerMemberId) {
    await database.runAsync(
      `INSERT INTO entries (user_id, entry_date, entry_kind, title, category, amount, is_regular, member_id, loan_payment_key, payer_member_id)
       VALUES (?, ?, 'expense', ?, ?, ?, 0, ?, ?, ?) ON CONFLICT (user_id, loan_payment_key) DO NOTHING`,
      [userId, entry.date, entry.name, entry.category, entry.amount, entry.memberId ?? SHARED_OWNER_ID, key, payerMemberId]
    );
    return;
  }
  await database.runAsync(
    `INSERT INTO entries (user_id, entry_date, entry_kind, title, category, amount, is_regular, member_id, loan_payment_key)
     VALUES (?, ?, 'expense', ?, ?, ?, 0, ?, ?) ON CONFLICT (user_id, loan_payment_key) DO NOTHING`,
    [userId, entry.date, entry.name, entry.category, entry.amount, entry.memberId ?? SHARED_OWNER_ID, key]
  );
}
