import { Member } from "../db/interfaces";

export const SHARED_OWNER_ID = 0;

export function ownerLabel(memberId: number | null | undefined, members: Member[], shared = "Wspólny"): string {
  if (!memberId) return shared;
  return members.find((member) => member.id === memberId)?.name ?? shared;
}
