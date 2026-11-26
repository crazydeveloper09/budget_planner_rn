import { Household } from "../models/Household.js";
import type { User } from "../models/User.js";

export async function accessHouseholdId(user: InstanceType<typeof User>, selected: string | null) {
  const primary = user.householdId ? String(user.householdId) : null;
  if (selected == null || selected === primary) return primary;
  if (user.role !== "owner" || !(await Household.exists({ _id: selected, ownerId: user._id }))) {
    throw new Error("Budget access denied");
  }
  return selected;
}
