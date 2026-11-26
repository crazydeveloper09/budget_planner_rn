import assert from "node:assert/strict";
import { createCipheriv, pbkdf2Sync, randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import test from "node:test";
import bcrypt from "bcrypt";
import express from "express";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { authenticator } from "otplib";

process.env.JWT_SECRET = "linked-budget-test-secret";
process.env.ENCRYPTION_KEY = "linked-budget-test-encryption-key";

const [
  { default: authRoutes }, { default: householdRoutes }, { Household }, { User }, { encrypt },
  { signAccessToken, signToken },
] = await Promise.all([
  import("../dist/routes/auth.js"), import("../dist/routes/household.js"),
  import("../dist/models/Household.js"), import("../dist/models/User.js"),
  import("../dist/lib/crypto.js"), import("../dist/lib/tokens.js"),
]);

test("a login can own isolated budgets without changing its primary budget", async t => {
  const mongo = await MongoMemoryServer.create();
  t.after(() => mongo.stop());
  await mongoose.connect(mongo.getUri());
  t.after(() => mongoose.disconnect());
  await Promise.all([User.init(), Household.init()]);
  const app = express();
  app.use(express.json());
  app.use("/auth", authRoutes);
  app.use(householdRoutes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, "listening");

  const request = async (path, { token, method = "GET", body } = {}) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  };
  const password = "test-passphrase";
  const secret = authenticator.generateSecret();
  const owner = await User.create({
    username: "owner", usernameLower: "owner", email: "owner@example.com", emailLower: "owner@example.com",
    displayName: "Owner", passwordHash: await bcrypt.hash(password, 4), role: "owner",
    totpEnabled: true, totpSecretEnc: encrypt(secret),
  });
  const oldAccessToken = signAccessToken(owner);
  const family = await Household.create({
    name: "Family", accountType: "family", inviteCode: "FAMILY", ownerId: owner._id,
  });
  owner.householdId = family._id;
  await owner.save();
  const primaryToken = signAccessToken(owner);
  const member = await User.create({
    username: "member", usernameLower: "member", email: "member@example.com", emailLower: "member@example.com",
    displayName: "Member", passwordHash: "unused", role: "member", householdId: family._id, totpEnabled: true,
  });
  const create = { name: "Personal", accountType: "personal", password, salt: "a".repeat(32), wrappedDek: "b".repeat(120) };
  const link = (token, body = create) => request("/households/linked", { token, method: "POST", body });
  assert.equal((await link(signAccessToken(member))).status, 403);
  assert.equal((await link(primaryToken, { ...create, password: "wrong-password" })).status, 400);
  const attempts = await Promise.all([link(primaryToken), link(primaryToken)]);
  assert.deepEqual(attempts.map(result => result.status).sort(), [200, 201]);
  const [{ data: linked }, { data: retry }] = attempts;
  assert.equal(linked.household.id, retry.household.id);
  assert.equal(linked.e2e.wraps[0].wrappedDek, create.wrappedDek);
  assert.equal(String((await User.findById(owner._id)).householdId), String(family._id));
  const personalToken = linked.accessToken;
  const personalId = linked.household.id;
  assert.equal((await request("/me", { token: personalToken })).data.user.householdId, personalId);
  assert.equal((await request("/me", { token: oldAccessToken })).data.user.householdId, String(family._id));
  assert.equal((await request("/me", { token: signAccessToken(member, personalId) })).status, 401);

  const save = (token, householdId, accountType) => request("/households/snapshot", {
    token, method: "PUT", body: { householdId, accountType, e2e: { nonce: "test", ciphertext: accountType } },
  });
  assert.equal((await save(primaryToken, String(family._id), "family")).status, 200);
  assert.equal((await save(personalToken, String(family._id), "family")).status, 409);
  assert.equal((await save(personalToken, personalId, "personal")).status, 200);
  assert.equal((await request("/households/snapshot", { token: primaryToken })).data.e2e.ciphertext, "family");
  assert.equal((await request("/households/snapshot", { token: personalToken })).data.e2e.ciphertext, "personal");
  assert.equal((await link(primaryToken)).data.needsInitialSync, false);

  const receipt = "/households/receipts/r-test";
  assert.equal((await request(receipt, {
    token: personalToken, method: "PUT", body: { nonce: "a".repeat(24), ciphertext: "b".repeat(64) },
  })).status, 200);
  assert.equal((await request(receipt, { token: primaryToken })).status, 404);
  assert.equal((await request(receipt, { token: personalToken })).status, 200);

  const setPushToken = (token, pushToken) => request("/me/push-token", {
    token, method: "PUT", body: { token: pushToken },
  });
  const familyPush = "ExpoPushToken[family-test]";
  const personalPush = "ExpoPushToken[personal-test]";
  assert.equal((await setPushToken(primaryToken, familyPush)).status, 200);
  assert.equal((await setPushToken(personalToken, personalPush)).status, 200);
  let savedOwner = await User.findById(owner._id);
  assert.deepEqual([...savedOwner.expoPushTokens], [familyPush]);
  assert.deepEqual([...savedOwner.linkedBudgetPushTokens.get(personalId)], [personalPush]);
  await request("/me/push-token", { token: personalToken, method: "DELETE", body: { token: personalPush } });
  savedOwner = await User.findById(owner._id);
  assert.deepEqual([...savedOwner.expoPushTokens], [familyPush]);
  assert.equal(savedOwner.linkedBudgetPushTokens.get(personalId).length, 0);

  const challengeToken = signToken({
    sub: String(owner._id), purpose: "totp_challenge", role: "owner", householdId: String(family._id),
  }, "5m");
  const login = accountType => request("/auth/2fa/verify", {
    method: "POST", body: { challengeToken, code: authenticator.generate(secret), accountType },
  });
  assert.equal((await login()).data.household.id, String(family._id));
  assert.equal((await login("personal")).data.household.id, personalId);

  const business = await Household.create({
    name: "Existing business", accountType: "business", inviteCode: "BUSINESS", ownerId: owner._id,
  });
  const audit = async (...args) => {
    const script = fileURLToPath(new URL("../dist/scripts/auditBudgets.js", import.meta.url));
    const result = await promisify(execFile)(process.execPath, [script, "owner", ...args], {
      env: { ...process.env, MONGODB_URI: mongo.getUri() },
    });
    return JSON.parse(result.stdout);
  };
  const before = await audit();
  const businessId = String(business._id);
  assert.equal(before.budgets.find(item => item.id === businessId).eligibleToLink, true);
  assert.equal(before.budgets.find(item => item.id === personalId).visibleReceipts, 1);
  assert.equal((await Household.findById(business._id)).additionalBudget, undefined);
  await assert.rejects(audit("--link-existing", String(family._id)));
  await audit("--link-existing", businessId);
  assert.equal((await login("business")).data.household.id, businessId);
  assert.equal((await login()).data.household.id, String(family._id));

  const seal = (key, nonce, data) => {
    const cipher = createCipheriv("aes-256-gcm", key, nonce);
    return Buffer.concat([cipher.update(data), cipher.final(), cipher.getAuthTag()]);
  };
  const salt = randomBytes(16);
  const wrapNonce = randomBytes(12);
  const dek = randomBytes(32);
  const kek = pbkdf2Sync(password, salt, 120_000, 32, "sha256");
  const snapshotNonce = randomBytes(12);
  const entries = [{ name: "Family groceries", type: "expense", amount: 42, date: "2026-11-24" }];
  const profile = { name: "Family", accountType: "family", currency: "PLN" };
  await Household.updateOne({ _id: family._id }, {
    e2e: {
      version: 1, nonce: snapshotNonce.toString("hex"),
      ciphertext: seal(dek, snapshotNonce, JSON.stringify({ profile, entries })).toString("hex"),
      wraps: [{
        kind: "user", userId: owner._id, salt: salt.toString("hex"),
        wrappedDek: Buffer.concat([wrapNonce, seal(kek, wrapNonce, dek)]).toString("hex"),
      }],
    },
  });
  const inspect = secret => new Promise((resolve, reject) => {
    const script = fileURLToPath(new URL("../dist/scripts/inspectBudget.js", import.meta.url));
    const child = execFile(process.execPath, [script, String(family._id), "owner"], {
      env: { ...process.env, MONGODB_URI: mongo.getUri() },
    }, (error, stdout) => error ? reject(error) : resolve(JSON.parse(stdout)));
    child.stdin.end(secret + "\n");
  });
  const inspected = await inspect(password);
  assert.deepEqual(inspected.entries, entries);
  assert.equal(inspected.snapshotProfile.accountType, "family");
  assert.match(inspected.snapshotHash, /^[a-f0-9]{64}$/);
  await assert.rejects(inspect("bad-password"), /Nie udało się otworzyć klucza/);

  const backupUri = mongo.getUri("restore_fixture");
  const backupConnection = await mongoose.createConnection(backupUri).asPromise();
  await backupConnection.collection("households").insertOne(await Household.findById(family._id).lean());
  await backupConnection.close();
  const wrongNonce = randomBytes(12);
  const wrongCiphertext = seal(dek, wrongNonce, JSON.stringify({ profile: { accountType: "personal" }, entries: [] })).toString("hex");
  await Household.updateOne({ _id: family._id }, {
    $set: { "e2e.nonce": wrongNonce.toString("hex"), "e2e.ciphertext": wrongCiphertext },
  });
  const restore = (...args) => new Promise((resolve, reject) => {
    const script = fileURLToPath(new URL("../dist/scripts/restoreFamilySnapshot.js", import.meta.url));
    const child = execFile(process.execPath, [script, String(family._id), "owner", ...args], {
      env: { ...process.env, MONGODB_URI: mongo.getUri(), BUDGET_BACKUP_MONGODB_URI: backupUri },
    }, (error, stdout) => error ? reject(error) : resolve(stdout));
    child.stdin.end(password + "\n");
  });
  const preview = JSON.parse(await restore());
  assert.equal(preview.current.type, "personal");
  assert.equal(preview.backup.hash, inspected.snapshotHash);
  assert.equal((await Household.findById(family._id)).e2e.ciphertext, wrongCiphertext);
  await assert.rejects(restore("--apply", "a".repeat(64)), /Nieaktualny hash/);
  await restore("--apply", preview.confirmationHash);
  assert.deepEqual((await inspect(password)).entries, entries);
  assert.equal((await request(receipt, { token: personalToken })).status, 200);
});
