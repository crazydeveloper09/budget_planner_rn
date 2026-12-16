import { useCallback, useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { AppState } from "react-native";
import { api } from "../../api/client";
import { watchInternet } from "../../sync/connectivity";
import type { FamilyPlanView } from "../../../server/src/lib/familyPlan";
import { applyOperation, cloudOperation, makeOperation, observePlan, readPlan, visiblePlan, withPlan, writePlan } from "./offlinePlan";

type Options = {
  key: string | null;
  binding?: string;
  initial: FamilyPlanView;
  path: string;
  request: () => { headers?: { Authorization: null; "X-Family-Session": string }; signal?: AbortSignal };
  enabled: boolean;
  pendingOnly?: boolean;
};

const running = new Set<string>();

export function useOfflinePlan({ key, binding, initial, path, request, enabled, pendingOnly = false }: Options) {
  const [snapshot, setSnapshot] = useState<{ key: string; binding?: string; record: Awaited<ReturnType<typeof readPlan>> }>();
  const [error, setError] = useState<number | "offline" | "pending" | null>(null);
  const initialRef = useRef(initial);
  initialRef.current = initial;
  const scope = useRef({ key, binding });
  scope.current = { key, binding };

  const show = useCallback((storageKey: string, record: Awaited<ReturnType<typeof readPlan>>) => {
    if (scope.current.key !== storageKey || scope.current.binding !== binding) return;
    if (record.base.admin || record.base.person) {
      setSnapshot({ key: storageKey, binding, record });
    }
  }, [binding]);

  const sync = useCallback(async () => {
    if (!key || !binding || running.has(key)) return;
    running.add(key);
    // Capture the active session before starting any I/O.
    const options = request();
    try {
      if (pendingOnly) {
        const record = await withPlan(key, () => readPlan(key, binding, initialRef.current));
        if (!record.pending.length || options.signal?.aborted) return;
      }
      const response = await api.get<FamilyPlanView>(path, options);
      let serverPlan = response.data;
      while (!options.signal?.aborted) {
        const operation = await withPlan(key, async () => {
          const record = await readPlan(key, binding, initialRef.current);
          const fresh = { binding, base: serverPlan, pending: record.pending };
          await writePlan(key, fresh);
          show(key, fresh);
          return fresh.pending[0];
        });
        if (!operation) {
          if (scope.current.key === key && scope.current.binding === binding) setError(null);
          break;
        }
        const body = cloudOperation(operation, serverPlan);
        if (!body) {
          if (scope.current.key === key && scope.current.binding === binding) setError("pending");
          break;
        }
        await api.post(path, body, options);
        serverPlan = applyOperation(serverPlan, { ...operation, body });
        await withPlan(key, async () => {
          const record = await readPlan(key, binding, initialRef.current);
          const acknowledged = { binding, base: serverPlan, pending: record.pending.filter(item => item.key !== operation.key) };
          await writePlan(key, acknowledged);
          show(key, acknowledged);
        });
      }
    } catch (failure) {
      if (scope.current.key !== key || scope.current.binding !== binding || options.signal?.aborted) return;
      const status = isAxiosError(failure) ? failure.response?.status : undefined;
      // Child sessions must honor revocation as soon as the server can be reached.
      if ((status === 401 || status === 403) && path === "/family-child") {
        await withPlan(key, () => writePlan(key, { binding, base: initialRef.current, pending: [] }));
        setSnapshot(undefined);
      }
      setError(status ?? "offline");
    } finally {
      running.delete(key);
    }
  }, [key, binding, path, request, show, pendingOnly]);

  useEffect(() => {
    setError(null);
    if (!key) return;
    let active = true;
    void withPlan(key, () => readPlan(key, binding, initialRef.current)).then(record => {
      if (active) show(key, record);
    }).catch(() => { if (active) setError("offline"); });
    const stopObserving = observePlan(key, record => {
      if (!record.binding || !binding || binding === record.binding) show(key, record);
    });
    if (!enabled) return () => { active = false; stopObserving(); };
    const stop = watchInternet(online => { if (online) void sync(); });
    const resume = AppState.addEventListener("change", state => { if (state === "active") void sync(); });
    const timer = setInterval(() => { if (AppState.currentState === "active") void sync(); }, 12000);
    return () => { active = false; stopObserving(); stop(); resume.remove(); clearInterval(timer); };
  }, [key, binding, enabled, show, sync]);

  const enqueue = useCallback(async (body: Record<string, unknown>, plan: FamilyPlanView) => {
    if (!key) return false;
    await withPlan(key, async () => {
      const record = await readPlan(key, binding, initialRef.current);
      const updated = { ...record, pending: [...record.pending, makeOperation(body, plan)] };
      await writePlan(key, updated);
      show(key, updated);
    });
    void sync();
    return true;
  }, [key, binding, show, sync]);

  const current = snapshot?.key === key && snapshot?.binding === binding ? snapshot : undefined;
  return {
    plan: current ? visiblePlan(current.record, initial) : null,
    pending: current?.record.pending.length ?? 0, error, enqueue, sync,
  };
}
