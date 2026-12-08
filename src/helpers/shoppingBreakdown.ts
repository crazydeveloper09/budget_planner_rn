import type { Transaction } from "../db/interfaces";
import type { ShoppingSession } from "../db/shopping";
import { toShoppingMinor } from "./shoppingMoney";

export function shoppingBreakdown(sessions: ShoppingSession[], ledger: ReadonlyMap<string, Transaction>, currency: string) {
  const stores = new Map<string, { name: string; amount: number }>();
  const categories = new Map<string, number>();
  const productCategories = new Map<string, number>();
  let total = 0;
  let latestDate: string | undefined;
  for (const session of sessions) {
    const entry = ledger.get(session.id);
    if (session.status !== "recorded" || !entry) continue;
    const amount = toShoppingMinor(entry.amount, currency);
    total += amount;
    const key = session.store.trim().toLocaleLowerCase();
    const store = stores.get(key) ?? { name: session.store, amount: 0 };
    store.amount += amount;
    stores.set(key, store);
    categories.set(entry.category, (categories.get(entry.category) ?? 0) + amount);
    for (const product of session.cart) {
      const category = product.productCategory ?? "Inne";
      productCategories.set(category, (productCategories.get(category) ?? 0) + product.total);
    }
    if (!latestDate || entry.date > latestDate) latestDate = entry.date;
  }
  return {
    total,
    latestDate,
    stores: [...stores.values()].sort((a, b) => b.amount - a.amount),
    productCategories: [...productCategories].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount),
    categories: [...categories].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount),
  };
}
