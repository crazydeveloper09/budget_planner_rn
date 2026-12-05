import type { Transaction } from "../db/interfaces";
import { cartTotal, purchasedQuantity, type ShoppingList, type ShoppingSession } from "../db/shopping";
import { toShoppingMinor } from "./shoppingMoney";

export function summarizeShoppingList(
  list: ShoppingList,
  sessions: ShoppingSession[],
  ledger: ReadonlyMap<string, Transaction>,
) {
  let total = 0;
  let hasPending = false;
  const pendingQuantities = new Map<string, number>();
  for (const session of sessions) {
    if (session.status === "cancelled" || session.status === "voided") continue;
    const entry = ledger.get(session.id);
    if (entry) total += toShoppingMinor(entry.amount, list.currency);
    else if (session.status === "in_progress" && session.cart.length > 0) {
      total += cartTotal(session.cart);
      hasPending = true;
    }
    if (session.status === "in_progress") {
      for (const item of session.cart) {
        pendingQuantities.set(item.id, (pendingQuantities.get(item.id) ?? 0) + item.quantity);
      }
    }
  }
  const complete = list.items.filter(item =>
    purchasedQuantity(sessions, item.id) + (pendingQuantities.get(item.id) ?? 0) >= item.quantity).length;
  return { total, hasPending, complete, itemCount: list.items.length };
}

export type ShoppingListSummary = ReturnType<typeof summarizeShoppingList>;
