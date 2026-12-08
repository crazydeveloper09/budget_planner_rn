import assert from "node:assert/strict";
import test from "node:test";

process.env.JWT_SECRET ??= "shopping-test";
process.env.ENCRYPTION_KEY ??= "shopping-test";
const { default: router } = await import("../src/routes/shopping.ts");
const { ShoppingList } = await import("../src/models/ShoppingList.ts");

const listId = "724b6fe0-2a54-4016-933c-90b09ee4e044";
const body = { revision: "0001796698784123A1234567890BCDEF", deleted: false, nonce: "a".repeat(24), ciphertext: "f".repeat(32) };

async function put({ householdId, requestedHousehold, payload = body }) {
  const handler = router.stack.find(layer => layer.route?.methods.put).route.stack.at(-1).handle;
  let status;
  await handler({ householdId, role: "member", params: { householdId: requestedHousehold, listId }, body: payload },
    { sendStatus(code) { status = code; } }, error => { throw error; });
  return status;
}

test("shopping write is household-scoped and members can send validated encrypted lists", async t => {
  const write = t.mock.method(ShoppingList, "updateOne", async () => ({ modifiedCount: 0, upsertedCount: 1 }));
  assert.equal(await put({ householdId: "owner-budget", requestedHousehold: "other-budget" }), 403);
  assert.equal(await put({ householdId: "owner-budget", requestedHousehold: "owner-budget", payload: { ...body, nonce: "invalid" } }), 400);
  assert.equal(write.mock.callCount(), 0);

  assert.equal(await put({ householdId: "owner-budget", requestedHousehold: "owner-budget" }), 204);
  const [filter, update] = write.mock.calls[0].arguments;
  assert.equal(filter.householdId, "owner-budget");
  assert.deepEqual(filter.$or, [{ deleted: false, revision: { $lt: body.revision } }]);
  assert.deepEqual(update.$set, { householdId: "owner-budget", listId, ...body });

  const conflict = Object.assign(new Error("Newer document already exists"), { code: 11000 });
  write.mock.mockImplementation(async () => { throw conflict; });
  assert.equal(await put({ householdId: "owner-budget", requestedHousehold: "owner-budget" }), 409);
});
