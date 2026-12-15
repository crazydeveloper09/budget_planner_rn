import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Router, type Request, type Response, type NextFunction } from "express";
import rateLimit from "express-rate-limit";
import { Household } from "../models/Household.js";
import { User } from "../models/User.js";
import { FamilyPlan } from "../models/FamilyPlan.js";
import { requireAccess, type AuthedRequest } from "../middleware/auth.js";
import { familyLevel, occursOn, validDay, type FamilyPlanView, type Person } from "../lib/familyPlan.js";

const router = Router();
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const secret = (bytes: number) => randomBytes(bytes).toString("hex");
const clean = (value: unknown) => typeof value === "string" ? value.trim().slice(0, 120) : "";
const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => { void fn(req, res).catch(next); };
const householdFilter = (id: string) => ({ _id: id, accountType: "family" });
type Plan = InstanceType<typeof FamilyPlan>;

function peopleOf(household: InstanceType<typeof Household>): Person[] {
  return household.people.flatMap(person => person.role === "family" && person._id
    ? [{ id: String(person._id), name: person.name }] : []);
}

// A concurrent write always reloads the document before reapplying the operation.
async function updatePlan(id: string, change: (plan: Plan) => boolean) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const plan = await FamilyPlan.findById(id) ?? new FamilyPlan({ _id: id });
    if (!change(plan)) return false;
    try {
      await plan.save();
      return true;
    } catch (error) {
      const conflict = error as { name?: string; code?: number };
      if (conflict.name !== "VersionError" && conflict.code !== 11000) throw error;
    }
  }
  return false;
}

function view(plan: Plan | null, people: Person[], person: Person | null): FamilyPlanView {
  const available = new Set(people.map(item => item.id));
  const visible = (memberId: string) => person ? memberId === person.id : available.has(memberId);
  return {
    admin: !person, person, people: person ? [] : people,
    items: (plan?.items ?? []).filter(item => item.memberId === null || visible(item.memberId)),
    completions: (plan?.completions ?? []).filter(item => visible(item.memberId)),
    rewards: (plan?.rewards ?? []).filter(item => visible(item.memberId)),
    childAccess: person ? [] : (plan?.access ?? []).filter(item => item.sessionHash || item.inviteHash).map(item => item.memberId),
  };
}

router.use("/family-plan", requireAccess);
router.get("/family-plan", wrap(async (req, res) => {
  const auth = req as AuthedRequest;
  const household = auth.householdId && await Household.findOne(householdFilter(auth.householdId));
  if (!household) return res.sendStatus(403);
  const people = peopleOf(household);
  const user = auth.role !== "owner" ? await User.findById(auth.userId) : null;
  const person = people.find(item => item.name === user?.familyMemberName);
  if (auth.role === "owner" ? String(household.ownerId) !== auth.userId : !person) return res.sendStatus(403);
  return res.json(view(await FamilyPlan.findById(auth.householdId), people, person ?? null));
}));

router.post("/family-plan", wrap(async (req, res) => {
  const auth = req as AuthedRequest;
  if (!auth.householdId) return res.sendStatus(403);
  const household = await Household.findOne(householdFilter(auth.householdId));
  if (!household) return res.sendStatus(403);
  const people = peopleOf(household);
  const body = req.body ?? {};
  if (String(household.ownerId) !== auth.userId || auth.role !== "owner") {
    const user = await User.findById(auth.userId);
    const person = people.find(item => item.name === user?.familyMemberName);
    if (!person || body.action !== "complete") return res.sendStatus(403);
    const changed = await updatePlan(auth.householdId, plan => complete(plan, person.id, body.id, body.date));
    return changed ? res.json({}) : res.sendStatus(400);
  }
  const person = people.find(item => item.id === body.memberId);
  const title = clean(body.title);
  const id = randomUUID();
  if (body.action === "invite" || body.action === "revoke") {
    if (!person) return res.sendStatus(400);
    const code = secret(10);
    const changed = await updatePlan(auth.householdId, plan => {
      const existing = plan.access.find(item => item.memberId === person.id);
      plan.access = plan.access.filter(item => item.memberId !== person.id);
      if (body.action === "invite") plan.access.push({
        memberId: person.id, inviteHash: hash(code), expiresAt: Date.now() + 86400000 * 7,
        sessionHash: existing?.sessionHash,
      });
      return true;
    });
    return changed ? res.json(body.action === "invite" ? { code } : {}) : res.sendStatus(409);
  }
  const changed = await updatePlan(auth.householdId, plan => {
    switch (body.action) {
      case "item": {
        if (!title || !validDay(body.date) || !["event", "task"].includes(body.kind) ||
            !["none", "daily", "weekly"].includes(body.repeat) ||
            typeof body.time !== "string" || (body.time !== "" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.time)) ||
            ((body.kind === "task" || body.memberId != null) && !person) || plan.items.length >= 1000) return false;
        const xp = body.kind === "task" ? body.xp : 0;
        if (!Number.isInteger(xp) || xp < 0 || xp > 100) return false;
        plan.items.push({ id, title, kind: body.kind, date: body.date, time: body.time, repeat: body.repeat, memberId: person?.id ?? null, xp });
        return true;
      }
      case "reward":
        if (!person || !title || !Number.isInteger(body.level) || body.level < 1 || body.level > 1000 || plan.rewards.length >= 300) return false;
        plan.rewards.push({ id, title, memberId: person.id, level: body.level });
        return true;
      case "deleteItem":
        plan.items = plan.items.filter(item => item.id !== body.id);
        return true;
      case "deleteReward":
        plan.rewards = plan.rewards.filter(item => item.id !== body.id);
        return true;
      case "complete":
        return person ? complete(plan, person.id, body.id, body.date) : false;
      default: return false;
    }
  });
  return changed ? res.json({}) : res.sendStatus(400);
}));

function complete(plan: Plan, memberId: string, id: unknown, date: unknown) {
  const item = plan.items.find(entry => entry.id === id && entry.kind === "task" && entry.memberId === memberId);
  if (!item || !validDay(date) || !occursOn(item, date)) return false;
  // Accept the device's current calendar day across time zones, with a one-day grace period.
  const day = Date.parse(date);
  const utcDay = Date.parse(new Date().toISOString().slice(0, 10));
  if (Math.abs(day - utcDay) > 86400000) return false;
  if (!plan.completions.some(entry => entry.itemId === id && entry.memberId === memberId && entry.date === date)) {
    plan.completions.push({ itemId: item.id, memberId, date, xp: item.xp });
  }
  return true;
}

router.post("/family-child/join", rateLimit({ windowMs: 60000, limit: 20 }), wrap(async (req, res) => {
  const code = typeof req.body?.code === "string" ? req.body.code.trim().toLowerCase() : "";
  if (!/^[a-f0-9]{20}$/.test(code)) return res.sendStatus(400);
  const inviteHash = hash(code);
  const plan = await FamilyPlan.findOne({ "access.inviteHash": inviteHash });
  const household = plan && await Household.findOne(householdFilter(plan.id));
  if (!plan || !household) return res.sendStatus(401);
  const people = peopleOf(household);
  const token = secret(32);
  const changed = await updatePlan(plan.id, current => {
    const invite = current.access.find(entry => entry.inviteHash === inviteHash && (entry.expiresAt ?? 0) > Date.now());
    if (!invite || !people.some(person => person.id === invite.memberId)) return false;
    current.access = current.access.map(entry => entry.memberId === invite.memberId
      ? { memberId: invite.memberId, sessionHash: hash(token) } : entry);
    return true;
  });
  return changed ? res.json({ token }) : res.sendStatus(401);
}));

const child = wrap(async (req, res) => {
  const token = req.get("X-Family-Session") ?? "";
  if (!/^[a-f0-9]{64}$/.test(token)) return res.sendStatus(401);
  const sessionHash = hash(token);
  const plan = await FamilyPlan.findOne({ "access.sessionHash": sessionHash });
  const household = plan && await Household.findOne(householdFilter(plan.id));
  if (!plan || !household) return res.sendStatus(401);
  const people = peopleOf(household);
  const access = plan.access.find(item => item.sessionHash === sessionHash);
  const person = people.find(item => item.id === access?.memberId);
  if (!person) return res.sendStatus(401);
  if (req.method === "GET") return res.json(view(plan, people, person));

  const body = req.body ?? {};
  const changed = await updatePlan(plan.id, current => {
    if (!current.access.some(item => item.sessionHash === sessionHash && item.memberId === person.id)) return false;
    if (body.action === "complete") return complete(current, person.id, body.id, body.date);
    if (body.action !== "claim") return false;
    const reward = current.rewards.find(item => item.id === body.id && item.memberId === person.id);
    const xp = current.completions.filter(item => item.memberId === person.id).reduce((sum, item) => sum + item.xp, 0);
    if (!reward || familyLevel(xp) < reward.level) return false;
    current.rewards = current.rewards.map(item => item.id === reward.id ? { ...item, claimed: true } : item);
    return true;
  });
  return changed ? res.json({}) : res.sendStatus(400);
});
router.get("/family-child", child);
router.post("/family-child", child);
export default router;
