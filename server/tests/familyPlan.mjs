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
  const avatar = "/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAAaADAAQAAAABAAAAAQAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgAAQABAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMAAgICAgICAwICAwUDAwMFBgUFBQUGCAYGBgYGCAoICAgICAgKCgoKCgoKCgwMDAwMDA4ODg4ODw8PDw8PDw8PD//bAEMBAgICBAQEBwQEBxALCQsQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEP/dAAQAAf/aAAwDAQACEQMRAD8A+H6KKK/WD9sP/9k=";
  const setAvatar = { action: "avatar", memberId: alice, image: avatar };
  assert.equal((await request("/family-child", childAuth, setAvatar)).status, 400);
  assert.equal((await request("/family-plan", auth, setAvatar)).status, 200);
  assert.equal((await request("/family-plan", auth, { ...setAvatar, memberId: bob })).status, 200);
  const { data: withAvatar } = await request("/family-child", childAuth);
  assert.equal(withAvatar.person.avatar, avatar);
  assert.deepEqual(withAvatar.people, []);
  assert.equal((await request("/family-plan", auth, { ...setAvatar, image: null })).status, 200);
  assert.equal((await request("/family-child", childAuth)).data.person.avatar, undefined);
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
  const taskEdit = { ...updated.items[0], action: "editItem", title: "Brush teeth at night", time: "20:00", xp: 25 };
  const eventEdit = { ...updated.items[1], action: "editItem", title: "Family breakfast" };
  assert.equal((await request("/family-child", childAuth, taskEdit)).status, 400);
  assert.equal((await request("/family-plan", auth, taskEdit)).status, 200);
  assert.equal((await request("/family-plan", auth, eventEdit)).status, 200);
  assert.equal((await request("/family-child", childAuth, complete)).status, 200);
  const { data: edited } = await request("/family-child", childAuth);
  assert.deepEqual(edited.items.map(item => item.title), ["Brush teeth at night", "Family breakfast"]);
  assert.equal(edited.items[0].id, complete.id);
  assert.equal(edited.items[0].xp, 25);
  assert.equal(edited.completions.length, 1);
  assert.equal(edited.completions[0].xp, 100);
  assert.equal((await request("/family-plan", auth, { action: "revoke", memberId: alice })).status, 200);
  assert.equal((await request("/family-child", childAuth)).status, 401);
  const personal = await Household.create({
    name: "Personal", accountType: "personal", ownerId: owner._id, inviteCode: "PERSONALPLAN",
  });
  const personalAuth = { Authorization: `Bearer ${signAccessToken(owner, String(personal._id))}` };
  const { data: personalView } = await request("/family-plan", personalAuth);
  assert.deepEqual(personalView.items, []);
  const personalId = personalView.people[0].id;
  assert.equal((await request("/family-plan", personalAuth, { action: "item", title: "Personal task", kind: "task",
    date: current, time: "", repeat: "none", memberId: personalId, xp: 10 })).status, 200);
  const offlineId = "4fe7adb2-5029-4c56-96a1-8593645ce955";
  const offlineDate = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
  const offlineItem = { action: "item", id: offlineId, title: "Offline task", kind: "task",
    date: offlineDate, time: "", repeat: "none", memberId: personalId, xp: 10 };
  assert.equal((await request("/family-plan", personalAuth, offlineItem)).status, 200);
  assert.equal((await request("/family-plan", personalAuth, offlineItem)).status, 200);
  const offlineCompletion = { action: "complete", id: offlineId, date: offlineDate, memberId: personalId };
  assert.equal((await request("/family-plan", personalAuth, offlineCompletion)).status, 200);
  assert.equal((await request("/family-plan", personalAuth, offlineCompletion)).status, 200);
  const { data: afterSync } = await request("/family-plan", personalAuth);
  assert.equal(afterSync.items.filter(item => item.id === offlineId).length, 1);
  assert.equal(afterSync.completions.filter(item => item.itemId === offlineId).length, 1);
  assert.equal((await request("/family-plan", personalAuth, { action: "reward", title: "Forbidden", memberId: personalId, level: 1 })).status, 400);

  const business = await Household.create({
    name: "Business", accountType: "business", ownerId: owner._id, inviteCode: "BUSINESSPLAN",
    people: [{ name: "Employee", role: "employee" }],
  });
  const businessAuth = { Authorization: `Bearer ${signAccessToken(owner, String(business._id))}` };
  const { data: businessView } = await request("/family-plan", businessAuth);
  const employeeId = businessView.people.find(person => person.name === "Employee").id;
  assert.equal((await request("/family-plan", businessAuth, { action: "invite", memberId: employeeId })).status, 403);
  assert.equal((await request("/family-plan", businessAuth, { action: "reward", title: "Team reward", memberId: employeeId, level: 1 })).status, 200);
  const employee = await User.create({
    username: "employee", usernameLower: "employee", displayName: "Employee", email: "employee@example.com",
    emailLower: "employee@example.com", passwordHash: "unused", role: "member", familyMemberName: "Employee",
    householdId: business._id, totpEnabled: true,
  });
  const employeeAuth = { Authorization: `Bearer ${signAccessToken(employee)}` };
  const { data: employeeView } = await request("/family-plan", employeeAuth);
  assert.equal(employeeView.person.id, employeeId);
  assert.deepEqual(employeeView.people, []);
  assert.equal((await request("/family-plan", employeeAuth, { action: "claim", id: employeeView.rewards[0].id })).status, 200);

});
