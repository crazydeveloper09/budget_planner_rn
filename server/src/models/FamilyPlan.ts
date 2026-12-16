import { Schema, model } from "mongoose";
import type { Completion, PlanItem, Reward } from "../lib/familyPlan.js";

export type ChildAccess = { memberId: string; inviteHash?: string; expiresAt?: number; sessionHash?: string };
type FamilyAvatar = { memberId: string; image: string };
type FamilyPlan = { _id: string; avatars: FamilyAvatar[]; items: PlanItem[]; completions: Completion[]; rewards: Reward[]; access: ChildAccess[] };

const itemSchema = new Schema<PlanItem>({
  id: String, title: String, kind: String, date: String, time: String,
  memberId: { type: String, default: null }, repeat: String, xp: Number,
}, { _id: false });
const completionSchema = new Schema<Completion>({
  itemId: String, memberId: String, date: String, xp: Number,
}, { _id: false });
const rewardSchema = new Schema<Reward>({
  id: String, title: String, memberId: String, level: Number, claimed: Boolean,
}, { _id: false });
const accessSchema = new Schema<ChildAccess>({
  memberId: String, inviteHash: String, expiresAt: Number, sessionHash: String,
}, { _id: false });

const avatarSchema = new Schema<FamilyAvatar>({ memberId: String, image: String }, { _id: false });

const schema = new Schema<FamilyPlan>({
  _id: { type: String, required: true },
  avatars: { type: [avatarSchema], default: [] },
  items: { type: [itemSchema], default: [] },
  completions: { type: [completionSchema], default: [] },
  rewards: { type: [rewardSchema], default: [] },
  access: { type: [accessSchema], default: [] },
}, { optimisticConcurrency: true });

schema.index({ "access.inviteHash": 1 });
schema.index({ "access.sessionHash": 1 });

export const FamilyPlan = model<FamilyPlan>("FamilyPlan", schema);
