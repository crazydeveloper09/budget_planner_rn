import { boundProfileId } from "../../auth/profileSession";
import { useCallback } from "react";
import { sessionSignal } from "../../api/client";
import { useAuth } from "../../contexts/AuthContext";
import { useProfile } from "../../contexts/ProfileContext";
import { useOfflinePlan } from "./useOfflinePlan";

export default function FamilyBackgroundSync() {
  const { household, user } = useAuth();
  const { profile } = useProfile();
  const ready = Boolean(profile && household && user && household.accountType === profile.accountType && boundProfileId() === profile.id);
  const request = useCallback(() => ({ signal: sessionSignal() }), []);

  useOfflinePlan({
    key: ready ? `family-plan.profile.${profile!.id}` : null,
    binding: ready ? `${household!.id}:${user!.id}` : undefined,
    initial: { admin: false, person: null, people: [], items: [], completions: [], rewards: [], childAccess: [] },
    path: "/family-plan", request, enabled: ready, pendingOnly: true,
  });
  return null;
}
