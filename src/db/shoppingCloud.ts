import { withDatabaseTransaction } from "./init";
import type { ShoppingList, ShoppingSession } from "./shopping";

type StoredList = Omit<ShoppingList, "items"> & { items: string; revision: string; deleted: number };
type StoredSession = Omit<ShoppingSession, "cart"> & { cart: string };
export type ShoppingCloudList = { list: StoredList; sessions: StoredSession[] };

export function listShoppingCloud(userId: number) {
  return withDatabaseTransaction(async db => {
    const lists = await db.getAllAsync<StoredList>(
      "SELECT id, currency, name, planned_date, budget_minor, status, items, revision, deleted FROM shopping_lists WHERE user_id = ?", [userId]
    );
    const sessions = await db.getAllAsync<StoredSession>(
      "SELECT id, list_id, store, category, day, store_group, status, cart, adjustment_minor, final_minor FROM shopping_sessions WHERE user_id = ?", [userId]
    );
    return lists.map(list => ({ list, sessions: list.deleted ? [] : sessions.filter(session => session.list_id === list.id) }));
  });
}

export function importShoppingCloud(userId: number, documents: ShoppingCloudList[], signal?: AbortSignal) {
  return withDatabaseTransaction(async db => {
    for (const { list, sessions } of documents) {
      if (signal?.aborted) throw new Error("Budget session changed");
      const current = await db.getFirstAsync<Pick<StoredList, "revision" | "deleted">>(
        "SELECT revision, deleted FROM shopping_lists WHERE user_id = ? AND id = ?", [userId, list.id]
      );
      if (current && (current.deleted > list.deleted || current.deleted === list.deleted && current.revision >= list.revision)) continue;
      await db.runAsync(
        `INSERT INTO shopping_lists (user_id,id,currency,name,planned_date,budget_minor,status,items,deleted)
         VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET currency=excluded.currency,
         name=excluded.name,planned_date=excluded.planned_date,budget_minor=excluded.budget_minor,
         status=excluded.status,items=excluded.items,deleted=excluded.deleted`,
        [userId, list.id, list.currency, list.name, list.planned_date, list.budget_minor, list.status, list.items, list.deleted]
      );
      await db.runAsync("DELETE FROM shopping_sessions WHERE user_id = ? AND list_id = ?", [userId, list.id]);
      if (!list.deleted) {
        for (const session of sessions) {
          if (session.list_id !== list.id) throw new Error("Invalid shopping session scope");
          await db.runAsync(
            `INSERT INTO shopping_sessions (user_id,id,list_id,store,category,day,store_group,status,cart,adjustment_minor,final_minor)
             VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
            [userId, session.id, list.id, session.store, session.category, session.day, session.store_group, session.status,
              session.cart, session.adjustment_minor, session.final_minor]
          );
        }
      }
      await db.runAsync("UPDATE shopping_lists SET revision = ? WHERE user_id = ? AND id = ?", [list.revision, userId, list.id]);
    }
  });
}
