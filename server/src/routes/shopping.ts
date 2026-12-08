import { Router } from "express";
import { requireAccess, type AuthedRequest } from "../middleware/auth.js";
import { notifyHousehold } from "../lib/realtime.js";
import { ShoppingList } from "../models/ShoppingList.js";

const router = Router();
const selectEnvelope = "listId revision deleted nonce ciphertext -_id";

router.get("/households/:householdId/shopping", requireAccess, async (req, res, next) => {
  const { householdId } = req as AuthedRequest;
  if (!householdId || req.params.householdId !== householdId) {
    res.sendStatus(403);
    return;
  }
  try {
    const lists = await ShoppingList.find({ householdId }).select(selectEnvelope).lean();
    res.json({ lists });
  } catch (error) {
    next(error);
  }
});

router.put("/households/:householdId/shopping/:listId", requireAccess, async (req, res, next) => {
  const { householdId } = req as AuthedRequest;
  const listId = String(req.params.listId);
  if (!householdId || req.params.householdId !== householdId) {
    res.sendStatus(403);
    return;
  }
  const { revision, deleted, nonce, ciphertext } = req.body ?? {};
  if (!/^[\da-f-]{36}$/i.test(listId) || typeof revision !== "string" || !/^\d{16}[A-F0-9]{16}$/.test(revision) ||
      typeof deleted !== "boolean" || typeof nonce !== "string" || !/^[a-f\d]{24}$/i.test(nonce) ||
      typeof ciphertext !== "string" || ciphertext.length < 32 || ciphertext.length > 500000 || ciphertext.length % 2 !== 0 ||
      !/^[a-f\d]+$/i.test(ciphertext)) {
    res.sendStatus(400);
    return;
  }
  const identity = { householdId, listId };
  const filter = { ...identity, $or: [{ deleted, revision: { $lt: revision } }, ...(deleted ? [{ deleted: false }] : [])] };
  try {
    const update = { ...identity, revision, deleted, nonce, ciphertext };
    let written = false;
    try {
      const result = await ShoppingList.updateOne(filter, { $set: update }, { upsert: true });
      written = result.modifiedCount > 0 || result.upsertedCount > 0;
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      res.sendStatus(409);
      return;
    }
    if (written) notifyHousehold(householdId);
    res.sendStatus(204);
  } catch (error) {
    next(error);
  }
});

export default router;
