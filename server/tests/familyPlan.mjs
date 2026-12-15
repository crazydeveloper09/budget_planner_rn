import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

process.env.JWT_SECRET = "family-plan-test-secret";
process.env.ENCRYPTION_KEY = "family-plan-test-encryption";
const { default: routes } = await import("../dist/routes/familyPlan.js");
const { Household } = await import("../dist/models/Household.js");
const { User } = await import("../dist/models/User.js");
const { signAccessToken } = await import("../dist/lib/tokens.js");

test("family planner limits child access and awards XP once per occurrence", async t => {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  const app = express();
  app.use(express.json(), routes);
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect();
    await mongo.stop();
  });
  await once(server, "listening");

  const owner = await User.create({
    username: "parent", usernameLower: "parent", displayName: "Parent",
    email: "parent@example.com", emailLower: "parent@example.com",
    passwordHash: "unused", role: "owner", totpEnabled: true,
  });
  const household = await Household.create({
    name: "Family", accountType: "family", ownerId: owner._id,
    inviteCode: "FAMILY", people: [{ name: "Alice", role: "family" }, { name: "Bob", role: "family" }],
  });
  owner.householdId = household._id;
  await owner.save();
  const auth = { Authorization: `Bearer ${signAccessToken(owner)}` };
  const request = async (path, headers, body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...headers },
      body: body && JSON.stringify(body),
    });
    return { status: response.status, data: response.headers.get("content-type")?.includes("json") ? await response.json() : null };
  };

  const current = new Date().toISOString().slice(0, 10);
  const [alice, bob] = household.people.map(person => String(person._id));
  async function addItem(title, kind, memberId) {
    return request("/family-plan", auth, { action: "item", title, kind, memberId, date: current, time: "08:00", repeat: "daily", xp: 100 });
  }
  assert.equal((await addItem("Brush teeth", "task", alice)).status, 200);
  assert.equal((await addItem("Private", "task", bob)).status, 200);
  assert.equal((await addItem("Family walk", "event", null)).status, 200);
  assert.equal((await request("/family-plan", auth, { action: "reward", title: "Movie", memberId: alice, level: 2 })).status, 200);
  const { data: { code } } = await request("/family-plan", auth, { action: "invite", memberId: alice });
  const { data: { token } } = await request("/family-child/join", {}, { code });
  assert.equal((await request("/family-child/join", {}, { code })).status, 401);
  const childAuth = { "X-Family-Session": token };
  assert.equal((await request("/family-plan", { Authorization: `Bearer ${token}` })).status, 401);
  const { data: view } = await request("/family-child", childAuth);
  assert.deepEqual(view.items.map(item => item.title), ["Brush teeth", "Family walk"]);
  assert.deepEqual(view.people, []);
  const claim = { action: "claim", id: view.rewards[0].id };
  assert.equal((await request("/family-child", childAuth, claim)).status, 400);
  const { data: ownerView } = await request("/family-plan", auth);
  assert.equal((await request("/family-child", childAuth, {
    action: "complete", id: ownerView.items.find(item => item.title === "Private").id, date: current,
  })).status, 400);
  const complete = { action: "complete", id: view.items[0].id, date: current };
  const responses = await Promise.all([request("/family-child", childAuth, complete), request("/family-child", childAuth, complete)]);
  assert.deepEqual(responses.map(response => response.status), [200, 200]);
  assert.equal((await request("/family-child", childAuth, claim)).status, 200);
  const { data: updated } = await request("/family-child", childAuth);
  assert.equal(updated.completions.length, 1);
  assert.equal(updated.completions[0].xp, 100);
  assert.equal(updated.rewards[0].claimed, true);
  assert.equal((await request("/family-plan", auth, { action: "revoke", memberId: alice })).status, 200);
  assert.equal((await request("/family-child", childAuth)).status, 401);
});
