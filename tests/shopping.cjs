const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const { randomBytes, randomUUID } = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const ts = require("typescript");

const sqlite = new DatabaseSync(":memory:");
const connection = {
  execAsync: async (sql) => sqlite.exec(sql),
  getAllAsync: async (sql, params = []) => sqlite.prepare(sql).all(...params),
  getFirstAsync: async (sql, params = []) => sqlite.prepare(sql).get(...params),
  runAsync: async (sql, params = []) => {
    const { changes, lastInsertRowid } = sqlite.prepare(sql).run(...params);
    return { changes, lastInsertRowId: lastInsertRowid };
  },
  withTransactionAsync: async (task) => {
    sqlite.exec("BEGIN");
    try {
      await task();
      sqlite.exec("COMMIT");
    } catch (error) {
      sqlite.exec("ROLLBACK");
      throw error;
    }
  },
};
const nativeLoad = Module._load;
Module._load = function (name, ...args) {
  if (name === "expo-sqlite") return { openDatabaseAsync: async () => connection };
  if (name === "expo-crypto") return { getRandomBytes: randomBytes, randomUUID };
  if (name === "@react-native-async-storage/async-storage") return {};
  if (name === "react-native") return {};
  return nativeLoad.call(this, name, ...args);
};
require.extensions[".ts"] = (module, file) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  module._compile(outputText, file);
};

const { initDb } = require("../src/db/init");
const {
  archiveShoppingList, cancelListShopping, deleteShoppingList, cartTotal, changeShoppingItems, checkShoppingItem, finalizeShopping: finalizeShoppingBatch, parseScaled,
  purchasedQuantity, readShopping, saveShoppingList, setShoppingCartItem,
} = require("../src/db/shopping");
const finalizeShopping = async (userId, sessionId, input) =>
  (await finalizeShoppingBatch(userId, [{ sessionId, ...input }]))[0];
const { addTransaction, listTransactions, removeTransaction, replaceAllTransactions, updateTransaction } = require("../src/db/transactions");
const { summarizeShoppingList } = require("../src/helpers/shoppingSummary");
const { shoppingBreakdown } = require("../src/helpers/shoppingBreakdown");
const { listShoppingCloud, importShoppingCloud } = require("../src/db/shoppingCloud");
const { replaceMembers } = require("../src/db/members");
const { leftoverOnDay } = require("../src/helpers/dailyLeftover");

const day = "2026-12-01";
const later = "2026-12-02";
const product = (id, quantity) => ({ id, name: id, quantity, unit: "szt.", estimate: null, notes: "" });
const lidl = { name: "Lidl", category: "Zakupy" };
const otherStore = { name: "Other store", category: "Jedzenie" };
const checkout = { date: day, adjustment: -200 };

async function run() {
  sqlite.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, account_type TEXT NOT NULL,
      dailySaldo INTEGER NOT NULL, currency TEXT NOT NULL);
    INSERT INTO users VALUES (1, 'Personal', 'personal', 100, 'PLN'), (2, 'Company', 'business', 100, 'JPY'),
      (3, 'Family', 'family', 100, 'PLN');
    CREATE TABLE entries (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, entry_date TEXT NOT NULL,
      entry_kind TEXT NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL, amount REAL NOT NULL,
      is_regular INTEGER NOT NULL DEFAULT 0, member_id INTEGER NOT NULL DEFAULT 0);
    INSERT INTO entries VALUES (1, 1, '2026-11-30', 'expense', 'Existing', 'Zakupy', 4.50, 0, 0);
  `);
  await initDb();
  assert.equal((await listTransactions(1))[0].amount, 4.5, "Migration preserves the previous ledger");
  assert.equal(sqlite.prepare("PRAGMA foreign_keys").get().foreign_keys, 1);
  assert.equal(parseScaled("7,50", 2), 750);
  assert.equal(parseScaled("", 2), null);
  assert.equal(parseScaled("0", 2), 0);
  assert.equal(parseScaled("1.234", 2), null);
  assert.equal(parseScaled("24.50", 0), null);

  const listId = await saveShoppingList(1, null, { name: "Weekend", date: day, budget: 2400 });
  assert.equal((await readShopping(2, "PLN")).lists.length, 0);
  assert.equal((await readShopping(1, "JPY")).lists.length, 0);
  await assert.rejects(checkShoppingItem(2, listId, "milk", lidl, day, { quantity: 1000, total: 750 }), /niedostępna/);
  assert.throws(() => sqlite.prepare(
    "INSERT INTO shopping_sessions (id,user_id,list_id,store,category,day) VALUES (?,2,?,'Lidl','Zakupy',?)"
  ).run("foreign", listId, day), /FOREIGN KEY/);
  await changeShoppingItems(1, listId, () => [
    { ...product("milk", 3000), shop: lidl },
    { ...product("bread", 1000), shop: lidl },
    { ...product("eggs", 1000), shop: lidl, productCategory: "Żywność" },
    { ...product("tea", 1000), shop: otherStore },
    product("unassigned", 1000),
  ]);
  assert.equal((await readShopping(1, "PLN")).sessions.length, 0, "Planning items does not create a cart");
  await assert.rejects(checkShoppingItem(1, listId, "milk", lidl, day, { quantity: 1000, total: -1 }), /ilość i cenę/);
  const first = await checkShoppingItem(1, listId, "milk", lidl, day, { quantity: 1000, total: 750 });
  const second = await checkShoppingItem(1, listId, "tea", otherStore, later, { quantity: 1000, total: 0 });
  assert.notEqual(first, second, "Checking items in different stores creates separate open carts");
  assert.equal(await checkShoppingItem(1, listId, "milk", otherStore, day, { quantity: 1000, total: 100 }), first);
  assert.equal(await checkShoppingItem(1, listId, "bread", lidl, day, { quantity: 1000, total: 500 }), first);
  await assert.rejects(setShoppingCartItem(1, first, "tea", { quantity: 1000, total: 0 }), /niedostępne/);
  await checkShoppingItem(1, listId, "eggs", lidl, day, { quantity: 1000, total: 1000 });
  await setShoppingCartItem(1, first, "eggs", null);
  const firstCart = async () => (await readShopping(1, "PLN")).sessions.find(session => session.id === first);
  assert.equal(cartTotal((await firstCart()).cart), 1250);
  await checkShoppingItem(1, listId, "eggs", lidl, day, { quantity: 1000, total: 1200 });
  let snapshot;
  snapshot = await readShopping(1, "PLN");
  assert.equal(cartTotal(snapshot.sessions.find(session => session.id === first).cart), 2450, "Persisted cart includes edits and removals");
  const budgetBeforeCheckout = summarizeShoppingList(snapshot.lists[0], snapshot.sessions, new Map());
  assert.deepEqual(budgetBeforeCheckout, { total: 2450, hasPending: true, complete: 3, itemCount: 5 });
  assert.equal(snapshot.lists[0].budget_minor - budgetBeforeCheckout.total, -50, "Pending carts reduce the remaining list budget");
  const [shared] = await listShoppingCloud(1);
  await importShoppingCloud(3, [shared]);
  const replicated = await readShopping(3, "PLN");
  assert.equal(replicated.lists[0].name, "Weekend");
  assert.equal(replicated.sessions.length, 2);
  assert.equal(replicated.sessions.find(session => session.id === first).cart.find(item => item.id === "eggs").productCategory, "Żywność");
  assert.equal((await listTransactions(3)).length, 0, "Shopping replication does not duplicate ledger entries");
  assert.equal((await listTransactions(1)).length, 1, "An open cart never creates a ledger entry");
  assert.equal(leftoverOnDay([], 100) - cartTotal(snapshot.sessions.find(session => session.id === first).cart) / 100, 75.5);
  await assert.rejects(finalizeShopping(1, first, { date: "2026-02-31", adjustment: 0 }), /datę/);
  await assert.rejects(finalizeShopping(1, first, { date: day, adjustment: -2451 }), /kwotę/);
  await assert.rejects(finalizeShopping(2, first, checkout), /niedostępne/);
  sqlite.exec(`
    CREATE TRIGGER fail_shopping BEFORE UPDATE ON shopping_sessions WHEN NEW.status = 'recorded'
    BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;
  `);
  await assert.rejects(finalizeShopping(1, first, checkout), /simulated failure/);
  assert.equal((await listTransactions(1)).length, 1, "The entry is rolled back with the session");
  assert.equal((await firstCart()).status, "in_progress");
  sqlite.exec("DROP TRIGGER fail_shopping");

  await assert.rejects(finalizeShoppingBatch(1, [
    { sessionId: first, ...checkout },
    { sessionId: second, date: later, adjustment: -1 },
  ]), /kwotę/);
  assert.equal((await listTransactions(1)).length, 1, "An invalid second store rolls back the complete checkout");
  assert.equal((await firstCart()).status, "in_progress");
  const [expense, retried] = await Promise.all([
    finalizeShopping(1, first, checkout), finalizeShopping(1, first, { date: later, adjustment: 0 }),
  ]);
  assert.equal(expense.id, retried.id);
  assert.equal(expense.amount, 22.5);
  assert.equal(expense.date, day);
  assert.equal(leftoverOnDay((await listTransactions(1)).filter(entry => entry.date === day), 100), 77.5);
  snapshot = await readShopping(1, "PLN");
  assert.equal(snapshot.lists[0].status, "active");
  assert.equal(purchasedQuantity(snapshot.sessions, "milk"), 1000);
  const ledger = new Map([[first, expense]]);
  const budgetAfterCheckout = summarizeShoppingList(snapshot.lists[0], snapshot.sessions, ledger);
  assert.equal(budgetAfterCheckout.total, 2250, "Checkout replaces the cart amount with the adjusted ledger amount");
  assert.equal(snapshot.lists[0].budget_minor - budgetAfterCheckout.total, 150);
  const staleSessions = snapshot.sessions.map(session => session.id === first ? { ...session, status: "in_progress" } : session);
  assert.equal(summarizeShoppingList(snapshot.lists[0], staleSessions, ledger).total, 2250, "A pending cart is not counted twice during checkout");


  assert.equal((await readShopping(1, "PLN")).sessions.find(session => session.id === second).status, "in_progress");
  await changeShoppingItems(1, listId, items => items.filter(item => item.id !== "unassigned"));
  await assert.rejects(checkShoppingItem(1, listId, "milk", otherStore, later, { quantity: 2001, total: 1000 }), /ilość/);
  assert.equal(await checkShoppingItem(1, listId, "milk", otherStore, later, { quantity: 2000, total: 1000 }), second);
  const manual = await addTransaction(1, { name: "Receipt", type: "expense", category: "Jedzenie", date: later, amount: 10, regular: false, memberId: null });
  const [alreadyRecorded, linked] = await finalizeShoppingBatch(1, [
    { sessionId: first, ...checkout },
    { sessionId: second, date: later, adjustment: 0, existingEntryId: manual.id },
  ]);
  assert.equal(alreadyRecorded.id, expense.id, "A batch retry keeps the original expense ID");
  assert.equal(linked.id, manual.id, "Explicitly linking an existing expense does not increase spending");
  assert.equal((await listTransactions(1)).length, 3);
  assert.equal((await readShopping(1, "PLN")).lists[0].status, "completed");
  const completed = await readShopping(1, "PLN");
  const completedLedger = new Map([[first, expense], [second, linked]]);
  const breakdown = shoppingBreakdown(completed.sessions, completedLedger, "PLN");
  assert.equal(breakdown.total, 3250);
  assert.equal(breakdown.latestDate, later);
  assert.deepEqual(breakdown.stores, [
    { name: "Lidl", amount: 2250 }, { name: "Other store", amount: 1000 },
  ]);
  assert.deepEqual(breakdown.categories, [
    { name: "Zakupy", amount: 2250 }, { name: "Jedzenie", amount: 1000 },
  ]);


  assert.deepEqual(breakdown.productCategories, [
    { name: "Inne", amount: 2250 }, { name: "Żywność", amount: 1200 },
  ]);
  await updateTransaction(expense.id, { ...expense, amount: 23, date: later, category: "Jedzenie" }, 1);
  snapshot = await readShopping(1, "PLN");
  const corrected = snapshot.sessions.find(session => session.id === first);
  assert.equal(corrected.final_minor, 2300);
  assert.equal(corrected.adjustment_minor, -150);
  assert.equal(corrected.day, later);
  assert.equal(corrected.category, "Jedzenie");
  const staleSnapshot = await listTransactions(1);
  await replaceAllTransactions(1, staleSnapshot);
  const imported = (await listTransactions(1)).find(entry => entry.shoppingSessionId === first);
  assert.notEqual(imported.id, expense.id, "A cloud replacement can allocate new local row IDs");
  assert.equal((await finalizeShopping(1, first, checkout)).id, imported.id);

  await removeTransaction(imported.id, 1);
  await assert.rejects(finalizeShopping(1, first, checkout), /niedostępne/);
  const afterVoid = await listTransactions(1);
  await assert.rejects(replaceAllTransactions(1, staleSnapshot), /anulowane zakupy/);
  assert.deepEqual(await listTransactions(1), afterVoid, "A stale snapshot cannot restore a voided purchase or mutate the ledger");
  snapshot = await readShopping(1, "PLN");
  assert.equal(snapshot.lists[0].status, "active");
  assert.equal(snapshot.sessions.find(session => session.id === first).status, "voided");

  const yenList = await saveShoppingList(2, null, { name: "JPY", date: "", budget: null });
  await changeShoppingItems(2, yenList, () => [product("tea", 1500)]);
  const yenSession = await checkShoppingItem(2, yenList, "tea", undefined, day, { quantity: 1500, total: 150 });
  assert.equal((await finalizeShopping(2, yenSession, { date: later, adjustment: -3 })).amount, 147);

  const people = [{ name: "Jan", role: "family", dailySaldo: 0, salary: null }, { name: "Maria", role: "family", dailySaldo: 0, salary: null }];
  const [payer] = await replaceMembers(3, people);
  const importedMembers = await replaceMembers(3, [...people].reverse());
  assert.equal(importedMembers[1].id, payer.id, "Cloud imports preserve a selected payer");
  const paidList = await saveShoppingList(3, null, { name: "Paid", date: "", budget: null });
  await changeShoppingItems(3, paidList, () => [product("paid", 1000)]);
  const paidSession = await checkShoppingItem(3, paidList, "paid", lidl, day, { quantity: 1000, total: 250 });
  assert.equal((await finalizeShopping(3, paidSession, { date: day, adjustment: 0, payerMemberId: payer.id })).payerMemberId, payer.id);

  await deleteShoppingList(1, listId);
  const tombstone = (await listShoppingCloud(1)).find(document => document.list.id === listId);
  assert.equal(tombstone.list.deleted, 1);
  await importShoppingCloud(3, [tombstone, shared]);
  assert.ok(!(await readShopping(3, "PLN")).lists.some(list => list.id === listId), "An older replica cannot restore a deleted list");
  assert.equal((await listTransactions(1)).length, afterVoid.length, "Deleting a list preserves existing expenses");
  const familyList = await saveShoppingList(3, null, { name: "Family", date: "", budget: null });
  await changeShoppingItems(3, familyList, () => [product("sample", 1000)]);
  const familySession = await checkShoppingItem(3, familyList, "sample", undefined, day, { quantity: 1000, total: 0 });
  await assert.rejects(finalizeShopping(3, familySession, { date: day, adjustment: 0, payerMemberId: 99 }), /płaciła/);
  await changeShoppingItems(3, familyList, items => [...items, product("sample-two", 1000)]);
  await checkShoppingItem(3, familyList, "sample-two", lidl, day, { quantity: 1000, total: 0 });
  await cancelListShopping(3, familyList);
  const familyShopping = await readShopping(3, "PLN");
  assert.equal(familyShopping.lists.find(list => list.id === familyList).status, "active");
  const familyCarts = familyShopping.sessions.filter(session => session.list_id === familyList);
  assert.equal(familyCarts.length, 2);
  assert.ok(familyCarts.every(session => session.status === "cancelled"));
  await archiveShoppingList(3, familyList);
  assert.equal((await listTransactions(3)).length, 1);
  assert.equal((await readShopping(3, "PLN")).sessions.find(session => session.id === familySession).status, "cancelled");
  console.log("Shopping migration, cart, checkout, retry, corrections, currency and isolation checks passed");
}

run().catch(error => { console.error(error); process.exitCode = 1; });
