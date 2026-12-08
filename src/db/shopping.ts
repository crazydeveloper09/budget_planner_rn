import type { Shop } from "../helpers/shops";
import { randomUUID } from "expo-crypto";
import { shoppingMoneyDigits, toShoppingMinor } from "../helpers/shoppingMoney";
import { EXPENSE_CATEGORIES, SHOPPING_PRODUCT_CATEGORIES } from "../helpers/categories";
import { parsePickedDate, toIsoDate } from "../helpers/dates";
import { Database, getDb, withDatabaseTransaction } from "./init";
import { addTransaction, listTransactions } from "./transactions";

export const quantityScale = 1000;

export type ShoppingItem = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  estimate: number | null;
  notes: string;
  shop?: Shop;
  productCategory?: string;
};
export type CartItem = Pick<ShoppingItem, "id" | "name" | "quantity" | "unit" | "productCategory"> & { total: number };
type ListRow = {
  id: string; currency: string; name: string; planned_date: string | null;
  budget_minor: number | null; status: "active" | "completed" | "archived"; items: string;
};
type SessionRow = {
  id: string; list_id: string; store: string; category: string; day: string; store_group: string | null;
  status: "in_progress" | "recorded" | "cancelled" | "voided"; cart: string;
  adjustment_minor: number; final_minor: number | null;
};
export type ShoppingList = Omit<ListRow, "items"> & { items: ShoppingItem[] };
export type ShoppingSession = Omit<SessionRow, "cart"> & { cart: CartItem[] };

export function parseScaled(value: string, digits: number): number | null {
  const match = /^(-?)(\d+)(?:[,.](\d+))?$/.exec(value.trim());
  if (!match || (match[3]?.length ?? 0) > digits) return null;
  const amount = Number(match[2] + (match[3] ?? "").padEnd(digits, "0"));
  return Number.isSafeInteger(amount) ? (match[1] ? -amount : amount) : null;
}

export const cartTotal = (cart: CartItem[]) => cart.reduce((total, item) => total + item.total, 0);
export const validShoppingDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && toIsoDate(parsePickedDate(date)) === date;

const mapList = (row: ListRow): ShoppingList => ({ ...row, items: JSON.parse(row.items) });
const mapSession = (row: SessionRow): ShoppingSession => ({ ...row, cart: JSON.parse(row.cart) });

export async function readShopping(userId: number, currency: string) {
  return withDatabaseTransaction(async db => {
    const lists = await db.getAllAsync<ListRow>(
      "SELECT * FROM shopping_lists WHERE user_id = ? AND currency = ? AND deleted = 0 ORDER BY rowid DESC", [userId, currency]
    );
    const sessions = await db.getAllAsync<SessionRow>(
      `SELECT s.* FROM shopping_sessions s JOIN shopping_lists l ON l.user_id = s.user_id AND l.id = s.list_id
       WHERE s.user_id = ? AND l.currency = ? AND l.deleted = 0 ORDER BY s.rowid DESC`, [userId, currency]
    );
    return { lists: lists.map(mapList), sessions: sessions.map(mapSession) };
  });
}

async function activeList(db: Database, userId: number, id: string): Promise<ShoppingList> {
  const row = await db.getFirstAsync<ListRow>(
    `SELECT l.* FROM shopping_lists l JOIN users u ON u.id = l.user_id AND u.currency = l.currency
     WHERE l.user_id = ? AND l.id = ? AND l.status = 'active' AND l.deleted = 0`, [userId, id]
  );
  if (!row) throw new Error("Lista jest niedostępna.");
  return mapList(row);
}

export async function saveShoppingList(userId: number, id: string | null, input: { name: string; date: string; budget: number | null }) {
  const { date, budget } = input;
  const name = input.name.trim();
  if (!name || (date && !validShoppingDate(date)) || (budget !== null && (!Number.isSafeInteger(budget) || budget < 0))) {
    throw new Error("Sprawdź nazwę, datę i budżet.");
  }
  return withDatabaseTransaction(async db => {
    if (id) {
      await activeList(db, userId, id);
      await db.runAsync("UPDATE shopping_lists SET name = ?, planned_date = ?, budget_minor = ? WHERE user_id = ? AND id = ?",
        [name, date || null, budget, userId, id]);
      return id;
    }
    const next = randomUUID();
    await db.runAsync(
      "INSERT INTO shopping_lists (id, user_id, currency, name, planned_date, budget_minor) SELECT ?, id, currency, ?, ?, ? FROM users WHERE id = ?",
      [next, name, date || null, budget, userId]
    );
    return next;
  });
}

async function listSessions(db: Database, userId: number, listId: string) {
  const rows = await db.getAllAsync<SessionRow>("SELECT * FROM shopping_sessions WHERE user_id = ? AND list_id = ?", [userId, listId]);
  return rows.map(mapSession);
}

export function purchasedQuantity(sessions: ShoppingSession[], itemId: string) {
  return sessions.reduce((sum, session) => session.status === "recorded"
    ? sum + (session.cart.find(item => item.id === itemId)?.quantity ?? 0) : sum, 0);
}

const unassignedShoppingStore: Shop = { name: "Inny sklep", category: "Zakupy" };

function shoppingStoreKey(shop?: Shop) {
  return shop ? JSON.stringify([shop.name.trim().toLocaleLowerCase("pl"), shop.category]) : "";
}

export async function changeShoppingItems(userId: number, listId: string, change: (items: ShoppingItem[]) => ShoppingItem[]) {
  await withDatabaseTransaction(async db => {
    const list = await activeList(db, userId, listId);
    const sessions = await listSessions(db, userId, listId);
    const items = change(list.items);
    const pendingIds = new Set(sessions.filter(session => session.status === "in_progress")
      .flatMap(session => session.cart.map(item => item.id)));
    if (list.items.some(item => pendingIds.has(item.id) && !items.includes(item))) {
      throw new Error("Najpierw usuń produkt z koszyka.");
    }
    for (const item of items) {
      if (!item.name.trim() || !item.unit.trim() || !Number.isSafeInteger(item.quantity) || item.quantity <= 0 ||
          item.quantity < purchasedQuantity(sessions, item.id) ||
          (item.productCategory && !SHOPPING_PRODUCT_CATEGORIES.some(category => category.label === item.productCategory)) ||
          (item.shop && (!item.shop.name.trim() || !EXPENSE_CATEGORIES.some(category => category.label === item.shop?.category))) ||
          (item.estimate !== null && (!Number.isSafeInteger(item.estimate) || item.estimate < 0))) {
        throw new Error("Sprawdź nazwę, ilość i cenę.");
      }
    }
    await db.runAsync("UPDATE shopping_lists SET items = ? WHERE user_id = ? AND id = ?", [JSON.stringify(items), userId, listId]);
  });
}

export async function archiveShoppingList(userId: number, listId: string) {
  await withDatabaseTransaction(async db => {
    await activeList(db, userId, listId);
    await db.runAsync("UPDATE shopping_sessions SET status = 'cancelled' WHERE user_id = ? AND list_id = ? AND status = 'in_progress'", [userId, listId]);
    await db.runAsync("UPDATE shopping_lists SET status = 'archived' WHERE user_id = ? AND id = ?", [userId, listId]);
  });
}

export async function deleteShoppingList(userId: number, listId: string) {
  await withDatabaseTransaction(async db => {
    await activeList(db, userId, listId);
    await db.runAsync("UPDATE shopping_sessions SET status = 'cancelled' WHERE user_id = ? AND list_id = ? AND status = 'in_progress'", [userId, listId]);
    await db.runAsync("UPDATE shopping_lists SET deleted = 1 WHERE user_id = ? AND id = ?", [userId, listId]);
  });
}

async function findSession(db: Database, userId: number, id: string) {
  const row = await db.getFirstAsync<SessionRow>("SELECT * FROM shopping_sessions WHERE user_id = ? AND id = ?", [userId, id]);
  if (!row) throw new Error("Zakupy są niedostępne.");
  return mapSession(row);
}

export async function cancelListShopping(userId: number, listId: string) {
  const db = await getDb();
  await db.runAsync("UPDATE shopping_sessions SET status = 'cancelled' WHERE user_id = ? AND list_id = ? AND status = 'in_progress'", [userId, listId]);
}

type CartInput = Pick<CartItem, "quantity" | "total">;

async function writeCart(db: Database, userId: number, sessionId: string, cart: CartItem[]) {
  if (!Number.isSafeInteger(cartTotal(cart))) throw new Error("Sprawdź ilość i cenę.");
  await db.runAsync("UPDATE shopping_sessions SET cart = ? WHERE user_id = ? AND id = ?", [JSON.stringify(cart), userId, sessionId]);
}

function pricedItem(list: ShoppingList, sessions: ShoppingSession[], itemId: string, input: CartInput): CartItem {
  const item = list.items.find(item => item.id === itemId);
  if (!item || !Number.isSafeInteger(input.quantity) || input.quantity <= 0 ||
      input.quantity > item.quantity - purchasedQuantity(sessions, itemId) ||
      !Number.isSafeInteger(input.total) || input.total < 0) throw new Error("Sprawdź ilość i cenę.");
  return { id: itemId, name: item.name, unit: item.unit, productCategory: item.productCategory, ...input };
}

export async function checkShoppingItem(userId: number, listId: string, itemId: string, shop: Shop | undefined, day: string, input: CartInput) {
  const { name: store, category } = shop ?? unassignedShoppingStore;
  if (!store.trim() || !EXPENSE_CATEGORIES.some(item => item.label === category) || !validShoppingDate(day)) {
    throw new Error("Podaj nazwę i kategorię sklepu.");
  }
  return withDatabaseTransaction(async db => {
    const list = await activeList(db, userId, listId);
    const sessions = await listSessions(db, userId, listId);
    const item = pricedItem(list, sessions, itemId, input);
    const group = shoppingStoreKey(shop);
    const pending = sessions.filter(session => session.status === "in_progress");
    const alreadyChecked = pending.find(session => session.cart.some(line => line.id === itemId));
    if (alreadyChecked) return alreadyChecked.id;

    const existing = pending.find(session => session.store_group === group ||
      (session.store_group === null && shoppingStoreKey({ name: session.store, category: session.category }) === shoppingStoreKey({ name: store, category })));
    if (existing) {
      await writeCart(db, userId, existing.id, [...existing.cart, item]);
      return existing.id;
    }
    const sessionId = randomUUID();
    await db.runAsync(
      "INSERT INTO shopping_sessions (id, user_id, list_id, store, category, day, store_group, cart) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [sessionId, userId, listId, store.trim(), category, day, group, JSON.stringify([item])]
    );
    return sessionId;
  });
}

export async function setShoppingCartItem(userId: number, sessionId: string, itemId: string, input: CartInput | null) {
  await withDatabaseTransaction(async db => {
    const session = await findSession(db, userId, sessionId);
    if (session.status !== "in_progress") throw new Error("Zakupy są niedostępne.");
    const list = await activeList(db, userId, session.list_id);
    if (!session.cart.some(item => item.id === itemId)) throw new Error("Zakupy są niedostępne.");
    const cart = session.cart.filter(item => item.id !== itemId);
    if (input) cart.push(pricedItem(list, await listSessions(db, userId, list.id), itemId, input));
    await writeCart(db, userId, sessionId, cart);
  });
}

export type ShoppingCheckout = {
  date: string; adjustment: number; payerMemberId?: number | null; memberId?: number | null; existingEntryId?: number;
};

export type ShoppingCheckoutItem = ShoppingCheckout & { sessionId: string };

export async function finalizeShopping(userId: number, items: ShoppingCheckoutItem[]) {
  return withDatabaseTransaction(async db => {
    const entries = [];
    for (const item of items) {
      entries.push(await finalizeShoppingSession(db, userId, item.sessionId, item));
    }
    return entries;
  });
}

async function finalizeShoppingSession(db: Database, userId: number, sessionId: string, input: ShoppingCheckout) {
  const session = await findSession(db, userId, sessionId);
  if (session.status === "recorded") {
    const existing = (await listTransactions(userId, db)).find(entry => entry.shoppingSessionId === sessionId);
    if (existing) return existing;
  }
  if (session.status !== "in_progress") throw new Error("Zakupy są niedostępne.");
  const list = await activeList(db, userId, session.list_id);
  const total = cartTotal(session.cart) + input.adjustment;
  if (!session.cart.length || !validShoppingDate(input.date) || !Number.isSafeInteger(input.adjustment) ||
      !Number.isSafeInteger(total) || total < 0) throw new Error("Sprawdź datę i kwotę końcową.");
  const scale = 10 ** shoppingMoneyDigits(list.currency);
  if (toShoppingMinor(total / scale, list.currency) !== total) throw new Error("Sprawdź datę i kwotę końcową.");
  const existing = input.existingEntryId === undefined ? undefined
    : (await listTransactions(userId, db)).find(item => item.id === input.existingEntryId);
  if (input.existingEntryId !== undefined && (!existing || existing.type !== "expense" || existing.regular ||
      existing.shoppingSessionId || existing.loanPaymentKey || existing.recurringKey || existing.date !== input.date ||
      existing.category !== session.category || existing.amount !== total / scale)) {
    throw new Error("Wybrany wydatek nie pasuje do zakupów.");
  }
  if (!existing) {
    const account = await db.getFirstAsync<{ account_type: string }>("SELECT account_type FROM users WHERE id = ?", [userId]);
    if (account?.account_type === "family") {
      const payer = await db.getFirstAsync<{ id: number }>(
        "SELECT id FROM members WHERE user_id = ? AND id = ? AND role = 'family'", [userId, input.payerMemberId ?? null]
      );
      if (!payer) throw new Error("Wybierz osobę, która płaciła.");
    }
  }
  const entry = existing ? { ...existing, shoppingSessionId: sessionId } : await addTransaction(userId, {
    type: "expense", name: session.store, date: input.date, category: session.category,
    amount: total / scale, regular: false, memberId: input.memberId ?? null,
    payerMemberId: input.payerMemberId, shoppingSessionId: sessionId,
  }, db);
  if (existing) {
    await db.runAsync("UPDATE entries SET shopping_session_id = ? WHERE user_id = ? AND id = ?", [sessionId, userId, existing.id]);
  }
  await db.runAsync(
    "UPDATE shopping_sessions SET status = 'recorded', day = ?, adjustment_minor = ?, final_minor = ? WHERE user_id = ? AND id = ?",
    [input.date, input.adjustment, total, userId, sessionId]
  );
  const sessions = await listSessions(db, userId, list.id);
  if (list.items.every(item => purchasedQuantity(sessions, item.id) >= item.quantity)) {
    await db.runAsync("UPDATE shopping_lists SET status = 'completed' WHERE user_id = ? AND id = ?", [userId, list.id]);
  }
  return entry;
}
