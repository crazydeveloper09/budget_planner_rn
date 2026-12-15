import bcrypt from "bcrypt";
import rateLimit from "express-rate-limit";
import { Router } from "express";
import mongoose from "mongoose";
import { randomInviteCode } from "../lib/crypto.js";
import { publicE2e, publicEntries, publicHousehold, publicPeople, publicRecurring, publicUser } from "../lib/public.js";
import { isExpoPushToken, sendExpoPush } from "../lib/push.js";
import { notifyHousehold } from "../lib/realtime.js";
import { signAccessToken } from "../lib/tokens.js";
import { requireAccess, type AuthedRequest } from "../middleware/auth.js";
import { Household } from "../models/Household.js";
import { Receipt } from "../models/Receipt.js";
import { User } from "../models/User.js";

const router = Router();
const ACCOUNT_TYPES = ["personal", "business", "family"] as const;

async function uniqueInviteCode() {
  for (let i = 0; i < 8; i += 1) {
    const inviteCode = randomInviteCode();
    const exists = await Household.findOne({
      $or: [{ inviteCode }, { "people.inviteCode": inviteCode }],
    });
    if (!exists) return inviteCode;
  }
  throw new Error("invite");
}

function snapshot(
  household: InstanceType<typeof Household>,
  includeInvite: boolean,
  user?: InstanceType<typeof User> | null
) {
  return {
    household: publicHousehold(household, { includeInvite }),
    people: publicPeople(household, { includeInvite }),
    recurring: publicRecurring(household),
    entries: publicEntries(household),
    e2e: user ? publicE2e(household, user) : null,
  };
}

function ensureE2e(household: InstanceType<typeof Household>) {
  if (!household.e2e) {
    household.e2e = { version: 0, nonce: "", ciphertext: "", wraps: [] };
  }
  if (!household.e2e.wraps) household.e2e.wraps = [];
  return household.e2e;
}

router.get("/me", requireAccess, async (req, res) => {
  const authed = req as AuthedRequest;
  const user = await User.findById(authed.userId);
  if (!user) {
    res.status(401).json({ error: "Brak sesji. Zaloguj się ponownie." });
    return;
  }
  const household = authed.householdId ? await Household.findById(authed.householdId) : null;
  const members = household
    ? await User.find({ $or: [{ householdId: household._id }, { _id: household.ownerId }], totpEnabled: true }).select(
        "username displayName role familyMemberName"
      )
    : [];
  const includeInvite = user.role === "owner";
  res.json({
    accessToken: signAccessToken(user, authed.householdId),
    user: publicUser(user, authed.householdId),
    household: household ? publicHousehold(household, { includeInvite }) : null,
    members: members.map((member) => ({
      id: String(member._id),
      username: member.username,
      displayName: member.familyMemberName || member.displayName,
      role: member.role,
    })),
    people: household ? publicPeople(household, { includeInvite }) : [],
    recurring: household ? publicRecurring(household) : [],
    entries: household ? publicEntries(household) : [],
    e2e: household ? publicE2e(household, user) : null,
  });
});

function pushTokenPath(householdId: string | null, primary: unknown) {
  return householdId && householdId !== String(primary) ? `linkedBudgetPushTokens.${householdId}` : "expoPushTokens";
}

router.put("/me/push-token", requireAccess, async (req, res) => {
  const authed = req as AuthedRequest;
  const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  if (!isExpoPushToken(token)) {
    res.status(400).json({ error: "Niepoprawny token powiadomień." });
    return;
  }
  const user = await User.findById(authed.userId);
  if (!user) {
    res.status(401).json({ error: "Brak sesji. Zaloguj się ponownie." });
    return;
  }
  const path = pushTokenPath(authed.householdId, user.householdId);
  await User.updateOne({ _id: user._id }, { $pull: { [path]: token } });
  await User.updateOne({ _id: user._id }, { $push: { [path]: { $each: [token], $slice: -5 } } });
  res.json({ ok: true });
});

router.delete("/me/push-token", requireAccess, async (req, res) => {
  const authed = req as AuthedRequest;
  const token =
    typeof req.query.token === "string"
      ? req.query.token.trim()
      : typeof req.body?.token === "string"
        ? req.body.token.trim()
        : "";
  const user = await User.findById(authed.userId);
  if (!user) {
    res.status(401).json({ error: "Brak sesji. Zaloguj się ponownie." });
    return;
  }
  const path = pushTokenPath(authed.householdId, user.householdId);
  await User.updateOne({ _id: user._id }, token ? { $pull: { [path]: token } } : { $unset: { [path]: 1 } });
  res.json({ ok: true });
});

router.post("/households/chat-notify", requireAccess, async (req, res) => {
  const authed = req as AuthedRequest;
  if (!authed.householdId) {
    res.status(403).json({ error: "Brak powiązanego budżetu w chmurze." });
    return;
  }
  const topicId = typeof req.body?.topicId === "string" ? req.body.topicId.trim().slice(0, 80) : "";
  const topicTitle =
    typeof req.body?.topicTitle === "string" && req.body.topicTitle.trim()
      ? req.body.topicTitle.trim().slice(0, 80)
      : "Czat";
  const authorName =
    typeof req.body?.authorName === "string" && req.body.authorName.trim()
      ? req.body.authorName.trim().slice(0, 40)
      : "Ktoś z domu";
  const kind = req.body?.kind === "plan" ? "plan" : "message";
  if (!topicId) {
    res.status(400).json({ error: "Brak tematu." });
    return;
  }

  const householdOid = new mongoose.Types.ObjectId(authed.householdId);
  const household = await Household.findById(householdOid).select("ownerId");
  if (!household) {
    res.status(404).json({ error: "Nie znaleziono konta w chmurze." });
    return;
  }
  const members = await User.find({
    $or: [{ householdId: householdOid }, { _id: household.ownerId }],
    totpEnabled: true,
    _id: { $ne: new mongoose.Types.ObjectId(authed.userId) },
  }).select("householdId expoPushTokens linkedBudgetPushTokens");
  const tokens = Array.from(new Set(members.flatMap(member =>
    pushTokenPath(authed.householdId, member.householdId) === "expoPushTokens"
      ? member.expoPushTokens ?? []
      : member.linkedBudgetPushTokens?.get(String(householdOid)) ?? []
  ).filter(isExpoPushToken)));
  const body =
    kind === "plan"
      ? `${authorName} zaplanował kwotę w „${topicTitle}”`
      : `${authorName} napisał w „${topicTitle}”`;
  const tickets = await sendExpoPush(
    tokens.map((to) => ({
      to,
      title: topicTitle,
      body,
      sound: "default",
      channelId: "chat",
      data: { type: "chat", topicId, title: topicTitle, householdId: String(householdOid) },
    }))
  );
  const stale = new Set<string>();
  tickets.forEach((ticket, index) => {
    if (ticket.status === "error" && ticket.details?.error === "DeviceNotRegistered") {
      const token = tokens[index];
      if (token) stale.add(token);
    }
  });
  if (stale.size > 0) {
    await Promise.all(members.map(member => User.updateOne(
      { _id: member._id },
      { $pull: { [pushTokenPath(authed.householdId, member.householdId)]: { $in: Array.from(stale) } } }
    )));
  }
  res.json({ ok: true });
});

router.get("/households/snapshot", requireAccess, async (req, res) => {
  const authed = req as AuthedRequest;
  if (!authed.householdId) {
    res.status(404).json({ error: "Brak powiązanego budżetu w chmurze." });
    return;
  }
  const household = await Household.findById(authed.householdId);
  if (!household) {
    res.status(404).json({ error: "Nie znaleziono konta w chmurze." });
    return;
  }
  const user = await User.findById(authed.userId);
  res.json(snapshot(household, authed.role === "owner", user));
});

const createLinkedBudgetLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20 });

router.post("/households/linked", requireAccess, createLinkedBudgetLimit, (req, res, next) => {
  void createLinkedBudget(req as AuthedRequest, res).catch(next);
});

async function createLinkedBudget(req: AuthedRequest, res: import("express").Response) {
  const { userId, role, householdId } = req;
  if (role !== "owner" || !householdId) {
    res.status(403).json({ error: "Tylko właściciel budżetu może dodać kolejny budżet do tego loginu." });
    return;
  }
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const accountType = ACCOUNT_TYPES.find(type => type === req.body?.accountType);
  const { password, salt, wrappedDek } = req.body ?? {};
  if (name.length < 2 || name.length > 120 || !accountType ||
    typeof password !== "string" || password.length < 8 || password.length > 72 ||
    typeof salt !== "string" || !/^[a-f0-9]{32}$/i.test(salt) ||
    typeof wrappedDek !== "string" || !/^[a-f0-9]{120}$/i.test(wrappedDek)) {
    res.status(400).json({ error: "Sprawdź nazwę budżetu i hasło do konta w chmurze." });
    return;
  }
  const user = await User.findById(userId);
  if (!user || !await bcrypt.compare(password, user.passwordHash)) {
    res.status(400).json({ error: "Nieprawidłowe hasło do konta w chmurze." });
    return;
  }
  const primary = await Household.findOne({ _id: user.householdId, ownerId: user._id, accountType });
  const findAdditional = () => Household.findOne({ ownerId: user._id, accountType, additionalBudget: true });
  let household = primary ?? await findAdditional();
  let created = false;
  if (!household) {
    try {
      household = await Household.create({
        name, accountType, ownerId: user._id, inviteCode: await uniqueInviteCode(), additionalBudget: true,
        e2e: { wraps: [{ kind: "user", userId: user._id, salt, wrappedDek }] },
      });
      created = true;
    } catch (error) {
      if (!(error instanceof mongoose.mongo.MongoServerError) || error.code !== 11000) throw error;
      household = await findAdditional();
      if (!household) throw error;
    }
  }
  const id = String(household._id);
  res.status(created ? 201 : 200).json({
    needsInitialSync: Boolean(household.additionalBudget && !household.e2e?.ciphertext),
    accessToken: signAccessToken(user, id),
    user: publicUser(user, id),
    household: publicHousehold(household, { includeInvite: true }),
    e2e: publicE2e(household, user),
  });
}

router.post("/households", requireAccess, async (req, res) => {
  const authed = req as AuthedRequest;
  const user = await User.findById(authed.userId);
  if (!user) {
    res.status(401).json({ error: "Brak sesji. Zaloguj się ponownie." });
    return;
  }
  if (user.role !== "owner") {
    res.status(403).json({ error: "Tylko konto główne może utworzyć budżet w chmurze." });
    return;
  }
  if (user.householdId) {
    const existing = await Household.findById(user.householdId);
    res.json({
      accessToken: signAccessToken(user),
      household: existing ? publicHousehold(existing, { includeInvite: true }) : null,
    });
    return;
  }

  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const accountType = ACCOUNT_TYPES.includes(req.body?.accountType) ? req.body.accountType : null;
  if (name.length < 2 || !accountType) {
    res.status(400).json({ error: "Podaj nazwę i rodzaj konta." });
    return;
  }

  const household = await Household.create({
    name,
    accountType,
    ownerId: user._id,
    inviteCode: await uniqueInviteCode(),
    dailySaldo: 100,
    people: [],
    recurring: [],
    entries: [],
  });
  user.householdId = household._id;
  await user.save();
  res.status(201).json({
    accessToken: signAccessToken(user),
    household: publicHousehold(household, { includeInvite: true }),
  });
});

router.put("/households/snapshot", requireAccess, async (req, res) => {
  const authed = req as AuthedRequest;
  if (!authed.householdId) {
    res.status(403).json({ error: "Brak powiązanego budżetu w chmurze." });
    return;
  }
  const household = await Household.findById(authed.householdId);
  if (!household) {
    res.status(404).json({ error: "Nie znaleziono konta w chmurze." });
    return;
  }

  if (req.body?.householdId !== undefined && req.body.householdId !== String(household._id)) {
    res.status(409).json({ error: "Budżet nie pasuje do konta w chmurze." });
    return;
  }

  if (req.body?.accountType !== undefined && req.body.accountType !== household.accountType) {
    res.status(409).json({ error: "Typ budżetu nie pasuje do konta w chmurze." });
    return;
  }

  const incomingPeople = Array.isArray(req.body?.people) ? req.body.people : [];
  const incomingEntries = Array.isArray(req.body?.entries) ? req.body.entries : [];
  const incomingRecurring = Array.isArray(req.body?.recurring) ? req.body.recurring : [];
  const e2eBody = req.body?.e2e;
  const hasCipher =
    e2eBody &&
    typeof e2eBody.ciphertext === "string" &&
    e2eBody.ciphertext.length > 0 &&
    typeof e2eBody.nonce === "string" &&
    e2eBody.nonce.length > 0;

  if (typeof req.body?.profile?.name === "string" && req.body.profile.name.trim().length > 1) {
    household.name = req.body.profile.name.trim();
  }
  if (typeof req.body?.profile?.dailySaldo === "number") {
    household.dailySaldo = req.body.profile.dailySaldo;
  }

  household.people = incomingPeople
    .filter((person: { name?: string }) => typeof person.name === "string" && person.name.trim().length > 1)
    .map((person: { name: string; role?: string; dailySaldo?: number | null; salary?: number | null }) => {
      const name = person.name.trim();
      const previous = household.people.find((item) => item.name === name);
      return {
        ...(previous?._id ? { _id: previous._id } : {}),
        name,
        role: person.role === "employee" ? "employee" : "family",
        dailySaldo: hasCipher ? null : typeof person.dailySaldo === "number" ? person.dailySaldo : null,
        salary: hasCipher ? null : typeof person.salary === "number" ? person.salary : null,
        inviteCode: previous?.inviteCode ?? null,
        linkedUserId: previous?.linkedUserId ?? null,
      };
    });

  if (hasCipher) {
    const e2e = ensureE2e(household);
    e2e.version = 1;
    e2e.nonce = e2eBody.nonce;
    e2e.ciphertext = e2eBody.ciphertext;
    household.entries = [];
    household.recurring = [];
    household.markModified("e2e");
  } else {
    household.entries = incomingEntries
      .filter((item: { category?: string; amount?: number; date?: string }) =>
        typeof item.category === "string" && typeof item.amount === "number" && typeof item.date === "string"
      )
      .map((item: { date: string; type?: string; name?: string; category: string; amount: number; regular?: boolean; ownerName?: string | null }) => ({
        entryDate: item.date,
        entryKind: item.type === "income" ? "income" : "expense",
        title: typeof item.name === "string" ? item.name : "",
        category: item.category,
        amount: item.amount,
        isRegular: Boolean(item.regular),
        ownerName: typeof item.ownerName === "string" && item.ownerName.trim() ? item.ownerName.trim() : null,
      }));

    household.recurring = (household.entries.length > 0
      ? household.entries.filter((item) => item.isRegular)
      : incomingRecurring
          .filter((item: { category?: string; amount?: number }) => typeof item.category === "string" && typeof item.amount === "number")
          .map((item: { type?: string; name?: string; category: string; amount: number; ownerName?: string | null }) => ({
            entryKind: item.type === "income" ? "income" : "expense",
            title: typeof item.name === "string" ? item.name : "",
            category: item.category,
            amount: item.amount,
            isRegular: true,
            ownerName: typeof item.ownerName === "string" && item.ownerName.trim() ? item.ownerName.trim() : null,
          }))
    ).map((item: { entryKind: "income" | "expense"; title: string; category: string; amount: number; ownerName: string | null }) => ({
      entryKind: item.entryKind,
      title: item.title,
      category: item.category,
      amount: item.amount,
      ownerName: item.ownerName,
    }));
  }

  const user = await User.findById(authed.userId);
  await household.save();
  notifyHousehold(authed.householdId);
  res.json(snapshot(household, true, user));
});

router.get("/households/receipts", requireAccess, async (req, res) => {
  const authed = req as AuthedRequest;
  if (!authed.householdId) {
    res.status(404).json({ error: "Brak powiązanego budżetu w chmurze." });
    return;
  }
  const items = await Receipt.find({ householdId: authed.householdId }).select(
    "receiptId deleted updatedAt"
  );
  res.json({
    receipts: items.map((item) => ({
      id: item.receiptId,
      deleted: Boolean(item.deleted),
      updatedAt: item.updatedAt,
    })),
  });
});

router.get("/households/receipts/:receiptId", requireAccess, async (req, res) => {
  const authed = req as AuthedRequest;
  if (!authed.householdId) {
    res.status(404).json({ error: "Brak powiązanego budżetu w chmurze." });
    return;
  }
  const item = await Receipt.findOne({
    householdId: authed.householdId,
    receiptId: String(req.params.receiptId),
  });
  if (!item || item.deleted || !item.ciphertext) {
    res.status(404).json({ error: "Nie znaleziono paragonu." });
    return;
  }
  res.json({
    id: item.receiptId,
    nonce: item.nonce,
    ciphertext: item.ciphertext,
  });
});

router.put("/households/receipts/:receiptId", requireAccess, async (req, res) => {
  const authed = req as AuthedRequest;
  if (!authed.householdId) {
    res.status(403).json({ error: "Brak powiązanego budżetu w chmurze." });
    return;
  }
  const nonce = typeof req.body?.nonce === "string" ? req.body.nonce : "";
  const ciphertext = typeof req.body?.ciphertext === "string" ? req.body.ciphertext : "";
  if (nonce.length < 16 || ciphertext.length < 32) {
    res.status(400).json({ error: "Niepoprawny zaszyfrowany paragon." });
    return;
  }
  const item = await Receipt.findOneAndUpdate(
    { householdId: authed.householdId, receiptId: String(req.params.receiptId) },
    {
      householdId: authed.householdId,
      receiptId: String(req.params.receiptId),
      deleted: false,
      nonce,
      ciphertext,
    },
    { upsert: true, new: true }
  );
  notifyHousehold(authed.householdId);
  res.json({ ok: true, updatedAt: item?.updatedAt });
});

router.delete("/households/receipts/:receiptId", requireAccess, async (req, res) => {
  const authed = req as AuthedRequest;
  if (!authed.householdId) {
    res.status(403).json({ error: "Brak powiązanego budżetu w chmurze." });
    return;
  }
  await Receipt.findOneAndUpdate(
    { householdId: authed.householdId, receiptId: String(req.params.receiptId) },
    {
      householdId: authed.householdId,
      receiptId: String(req.params.receiptId),
      deleted: true,
      nonce: "",
      ciphertext: "",
    },
    { upsert: true, new: true }
  );
  notifyHousehold(authed.householdId);
  res.json({ ok: true });
});

router.post("/e2e/wraps", requireAccess, async (req, res) => {
  const authed = req as AuthedRequest;
  if (!authed.householdId) {
    res.status(404).json({ error: "Brak powiązanego budżetu w chmurze." });
    return;
  }
  const salt = typeof req.body?.salt === "string" ? req.body.salt : "";
  const wrappedDek = typeof req.body?.wrappedDek === "string" ? req.body.wrappedDek : "";
  if (salt.length < 16 || wrappedDek.length < 32) {
    res.status(400).json({ error: "Niepoprawny pakiet klucza." });
    return;
  }
  const household = await Household.findById(authed.householdId);
  if (!household) {
    res.status(404).json({ error: "Nie znaleziono konta w chmurze." });
    return;
  }
  const e2e = ensureE2e(household);
  const kind = req.body?.kind === "invite" && authed.role === "owner" ? "invite" : "user";
  if (kind === "invite") {
    const inviteCode =
      typeof req.body?.inviteCode === "string" ? req.body.inviteCode.trim().toUpperCase() : "";
    if (!inviteCode) {
      res.status(400).json({ error: "Brak kodu zaproszenia." });
      return;
    }
    const wrap = { kind: "invite" as const, userId: null, inviteCode, salt, wrappedDek };
    const idx = e2e.wraps.findIndex((item) => item.kind === "invite" && item.inviteCode === inviteCode);
    if (idx >= 0) e2e.wraps[idx] = wrap;
    else e2e.wraps.push(wrap);
  } else {
    const wrap = {
      kind: "user" as const,
      userId: new mongoose.Types.ObjectId(authed.userId),
      inviteCode: null,
      salt,
      wrappedDek,
    };
    const idx = e2e.wraps.findIndex((item) => item.kind === "user" && String(item.userId) === authed.userId);
    if (idx >= 0) e2e.wraps[idx] = wrap;
    else e2e.wraps.push(wrap);
    const person = household.people.find((item) => String(item.linkedUserId) === authed.userId);
    if (person?.inviteCode) {
      e2e.wraps = e2e.wraps.filter((item) => !(item.kind === "invite" && item.inviteCode === person.inviteCode));
    }
  }
  household.markModified("e2e");
  await household.save();
  notifyHousehold(authed.householdId);
  res.json({ ok: true });
});

router.post("/households/invites", requireAccess, async (req, res) => {
  const authed = req as AuthedRequest;
  if (authed.role !== "owner" || !authed.householdId) {
    res.status(403).json({ error: "Tylko konto główne może zapraszać." });
    return;
  }
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (name.length < 2) {
    res.status(400).json({ error: "Wybierz osobę z listy." });
    return;
  }
  const household = await Household.findById(authed.householdId);
  if (!household) {
    res.status(404).json({ error: "Nie znaleziono konta w chmurze." });
    return;
  }
  const person = household.people.find((item) => item.name === name);
  if (!person) {
    res.status(404).json({ error: "Najpierw dodaj tę osobę do listy." });
    return;
  }
  if (person.linkedUserId) {
    res.status(409).json({ error: "Ta osoba ma już konto w aplikacji." });
    return;
  }
  person.inviteCode = await uniqueInviteCode();
  await household.save();
  notifyHousehold(authed.householdId);
  res.json({
    name: person.name,
    inviteCode: person.inviteCode,
    people: publicPeople(household, { includeInvite: true }),
  });
});

router.post("/households/invite/rotate", requireAccess, async (req, res) => {
  const authed = req as AuthedRequest;
  if (authed.role !== "owner" || !authed.householdId) {
    res.status(403).json({ error: "Tylko konto główne może odświeżyć kod zaproszenia." });
    return;
  }
  const household = await Household.findById(authed.householdId);
  if (!household) {
    res.status(404).json({ error: "Nie znaleziono konta w chmurze." });
    return;
  }
  household.inviteCode = await uniqueInviteCode();
  await household.save();
  res.json({ household: publicHousehold(household, { includeInvite: true }) });
});

export default router;
