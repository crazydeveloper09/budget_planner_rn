import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { AccountType, Goal, Member, NewMember, User } from "../db/interfaces";
import { initDb, withDatabaseTransaction } from "../db/init";
import {
  addGoal as insertGoal,
  listGoals,
  removeGoal as deleteGoal,
  updateGoal as patchGoal,
} from "../db/goals";
import { updateMemberDailySaldo, addMemberWithWallet, addMembers, listMembers, setFamilyWalletBalance, removeMember as deleteMember } from "../db/members";
import {
  createProfile,
  getProfile,
  listProfiles,
  setActiveProfileId,
  setCloudProfileId,
  updateProfile,
} from "../db/profile";
import { listChatMessages, listChatTopics } from "../db/chat";
import { listReceipts } from "../db/receipts";
import { listTransactions } from "../db/transactions";
import { monthKey, toIsoDate } from "../helpers/dates";
import { applyMonthlyRecurringIfDue } from "../helpers/monthlyRecurring";
import { withTimeout } from "../helpers/withTimeout";
import { boundProfileId, migrateLegacySession, tokenKey } from "../auth/profileSession";
import * as SecureStore from "expo-secure-store";
import { syncShoppingLists } from "../sync/shopping";
import { pullCloudBudgetIntoSqlite } from "../sync/budget";
import { connectLiveSync, disconnectLiveSync } from "../sync/liveSocket";
import { useAuth } from "./AuthContext";
import { hasInternet, watchInternet } from "../sync/connectivity";
import { sessionSignal } from "../api/client";
import { hasPendingBudget } from "../sync/pendingBudget";

export type AddAccountInput = {
  name: string;
  accountType: AccountType;
  currency: string;
  walletBalance: number | null;
  members?: NewMember[];
  cloudPassword?: string;
};

type ProfileContextValue = {
  profile: User | null;
  profiles: User[];
  members: Member[];
  goals: Goal[];
  isReady: boolean;
  canAdmin: boolean;
  ledgerStamp: number;
  refreshProfile: () => Promise<User | null>;
  completeOnboarding: (input: {
    name: string;
    accountType: AccountType;
    currency: string;
    members?: NewMember[];
    walletBalance?: number | null;
  }) => Promise<void>;
  switchAccount: (id: number) => Promise<void>;
  addAccount: (input: AddAccountInput) => Promise<void>;
  setMemberDailySaldo: (id: number, amount: number) => Promise<void>;
  setMemberWalletBalance: (id: number, amount: number) => Promise<void>;
  addMember: (member: NewMember) => Promise<Member | undefined>;
  removeMember: (id: number) => Promise<void>;
  setWalletBalance: (amount: number) => Promise<void>;
  setDailySaldo: (amount: number) => Promise<void>;
  setProfileName: (name: string) => Promise<void>;
  addGoal: (input: { priority?: number; category?: string; title: string; targetAmount: number; savedAmount: number; deadline: string | null }) => Promise<void>;
  updateGoal: (
    id: string,
    input: { priority?: number; category?: string; title?: string; targetAmount?: number; savedAmount?: number; deadline?: string | null }
  ) => Promise<void>;
  removeGoal: (id: string) => Promise<void>;
};

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

export const ProfileProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isReady: authReady, user, household, createHousehold, prepareLinkedBudget, pushBudget, activateForProfile } = useAuth();
  const [profile, setProfile] = useState<User | null>(null);
  const [profiles, setProfiles] = useState<User[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [ledgerStamp, setLedgerStamp] = useState(0);
  const snapshotRef = useRef("");
  const switchingRef = useRef(false);
  const pullingRef = useRef<AbortSignal | null>(null);
  const pullAgainRef = useRef(false);
  const canAdmin = user?.role !== "member";

  const loadFromSqlite = useCallback(async () => {
    const all = await listProfiles();
    const existing = await getProfile();
    const existingMembers = existing ? await listMembers(existing.id) : [];
    const existingGoals = existing ? await listGoals(existing.id) : [];
    return { existing, existingMembers, existingGoals, all };
  }, []);

  const snapshotOf = useCallback(async (existing: User | null, existingMembers: Member[], existingGoals: Goal[]) => {
    const entries = existing ? await listTransactions(existing.id) : [];
    const topics = existing ? await listChatTopics(existing.id) : [];
    const messages = existing ? await listChatMessages(existing.id) : [];
    const receipts = existing ? await listReceipts(existing.id) : [];
    return JSON.stringify({
      profile: existing,
      members: existingMembers,
      goals: existingGoals,
      entries: entries.map((entry) => [
        entry.id,
        entry.date,
        entry.type,
        entry.name,
        entry.category,
        entry.amount,
        entry.regular,
        entry.memberId,
        entry.payerMemberId,
      ]),
      chat: { topics, messages },
      receipts: receipts.map((item) => [item.id, item.entryId, item.fileName, item.createdAt]),
    });
  }, []);

  const applySqlite = useCallback(async () => {
    const { existing, existingMembers, existingGoals, all } = await loadFromSqlite();
    const next = await snapshotOf(existing, existingMembers, existingGoals);
    if (next === snapshotRef.current) return existing;
    snapshotRef.current = next;
    setProfile(existing);
    setProfiles(all);
    setMembers(existingMembers);
    setGoals(existingGoals);
    setLedgerStamp((current) => current + 1);
    return existing;
  }, [loadFromSqlite, snapshotOf]);

  const activeSignal = sessionSignal();
  const authProfileId = boundProfileId();
  const pullLive = useCallback(async () => {
    const signal = activeSignal;
    const profileId = authProfileId;
    if (!user || !household || profileId == null || !(await hasInternet()) || signal.aborted) return;
    if (pullingRef.current === signal) {
      pullAgainRef.current = true;
      return;
    }
    pullingRef.current = signal;
    try {
      do {
        pullAgainRef.current = false;
        try {
          if (await hasPendingBudget(profileId)) await pushBudget();
          await pullCloudBudgetIntoSqlite({ profileId, householdId: household.id, accountType: household.accountType, signal }, applySqlite);
        } catch {
          // Shopping has its own replica, so a failed budget sync cannot block it.
        }
        await syncShoppingLists(profileId, household.id, signal).catch(() => undefined);
        if (!signal.aborted) await applySqlite();
      } while (pullAgainRef.current && !signal.aborted);
    } catch {
      // offline: keep local replica
    } finally {
      if (pullingRef.current === signal) pullingRef.current = null;
    }
  }, [applySqlite, user?.id, household?.id, household?.accountType, pushBudget, activeSignal, authProfileId]);

  useEffect(() => {
    if (!authReady) return;
    let isMounted = true;

    (async () => {
      try {
        await withTimeout(initDb(), 6000, "db");

        let { existing, existingMembers, existingGoals, all } = await loadFromSqlite();
        if (!existing && household && user) {
          existing = await createProfile(
            {
              name: household.name,
              accountType: household.accountType,
            },
            { linkCloud: true }
          );
          await migrateLegacySession(existing.id);
          await activateForProfile(existing.id);
          existingMembers = [];
          existingGoals = [];
          all = [existing];
        }

        if (isMounted) {
          snapshotRef.current = await snapshotOf(existing, existingMembers, existingGoals);
          setProfile(existing);
          setProfiles(all);
          setMembers(existingMembers);
          setGoals(existingGoals);
          setLedgerStamp((current) => current + 1);
        }
      } catch {
        // sqlite: pokaż to, co jest
      } finally {
        if (isMounted) setIsReady(true);
      }

      try {
        if (!isMounted) return;

        const posted = await applyMonthlyRecurringIfDue();
        if (posted && isMounted) {
          await applySqlite();
          await pushBudget();
        }
      } catch {
        // chmura po starcie
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [authReady, household?.id, user?.id, user?.role, activateForProfile, loadFromSqlite, pushBudget, snapshotOf]);

  useEffect(() => {
    if (!isReady || !user || !household?.id || profile?.id !== authProfileId || profile?.accountType !== household.accountType) return;

    let cancelled = false;
    let online = false;
    let connectionGeneration = 0;
    const connect = async () => {
      const generation = ++connectionGeneration;
      const token = await SecureStore.getItemAsync(tokenKey());
      if (cancelled || generation !== connectionGeneration || !online || AppState.currentState !== "active" || !token) return;
      // The connect event catches up once at startup and after socket reconnection.
      connectLiveSync(token, () => void pullLive());
    };
    const stopWatching = watchInternet((connected) => {
      online = connected;
      if (connected) void connect().catch(() => undefined);
      else {
        connectionGeneration++;
        disconnectLiveSync();
      }
    });
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        connectionGeneration++;
        disconnectLiveSync();
        return;
      }
      if (online) void connect().catch(() => undefined);
      void (async () => {
        const posted = await applyMonthlyRecurringIfDue();
        if (posted && !cancelled) {
          await applySqlite();
          await pushBudget();
        }
      })().catch(() => { /* Changes stay local until connectivity returns. */ });
    });
    return () => {
      cancelled = true;
      connectionGeneration++;
      stopWatching();
      disconnectLiveSync();
      sub.remove();
    };
  }, [isReady, user?.id, household?.id, household?.accountType, profile?.id, profile?.accountType, authProfileId, pullLive, pushBudget, applySqlite]);

  const completeOnboarding = useCallback(async (input: {
    name: string;
    accountType: AccountType;
    currency: string;
    members?: NewMember[];
    walletBalance?: number | null;
  }) => {
    if (user && !household) {
      await createHousehold({
        name: input.name,
        accountType: input.accountType,
      });
    }
    const existing = await getProfile();
    const entries = existing ? await listTransactions(existing.id) : [];
    const afterId = entries.reduce((max, entry) => Math.max(max, entry.id), 0);
    const walletBalance = input.accountType === "family" ? null : input.walletBalance ?? null;
    const walletInput = {
      name: input.name,
      accountType: input.accountType,
      currency: input.currency,
      walletBalance,
      walletSetOn: walletBalance == null ? null : toIsoDate(new Date()),
      walletAfterId: afterId,
      walletRecurringMonth: monthKey(),
    };
    const { created, savedMembers } = existing
      ? {
          created: (await updateProfile(existing.id, { ...walletInput, recordWalletChange: true })) ?? existing,
          savedMembers: await listMembers(existing.id),
        }
      : await withDatabaseTransaction(async database => {
          const created = await createProfile(walletInput, undefined, database);
          const savedMembers = await addMembers(created.id, input.members ?? [], database);
          return { created, savedMembers };
        });
    if (!existing) {
      await setActiveProfileId(created.id);
      await setCloudProfileId(created.id);
      if (user) await migrateLegacySession(created.id);
    }
    await activateForProfile(created.id);
    setProfile(created);
    setProfiles(await listProfiles());
    setMembers(savedMembers);
    setGoals([]);
    try {
      await pushBudget();
    } catch {
      // local profile is already saved
    }
  }, [activateForProfile, createHousehold, household, pushBudget, user]);

  const applyActive = useCallback(async () => {
    const { existing, existingMembers, existingGoals, all } = await loadFromSqlite();
    snapshotRef.current = await snapshotOf(existing, existingMembers, existingGoals);
    setProfile(existing);
    setProfiles(all);
    setMembers(existingMembers);
    setGoals(existingGoals);
    setLedgerStamp((current) => current + 1);
    const posted = await applyMonthlyRecurringIfDue();
    if (posted) {
      const again = await loadFromSqlite();
      snapshotRef.current = await snapshotOf(again.existing, again.existingMembers, again.existingGoals);
      setProfile(again.existing);
      setProfiles(again.all);
      setMembers(again.existingMembers);
      setGoals(again.existingGoals);
      setLedgerStamp((current) => current + 1);
    }
  }, [loadFromSqlite, snapshotOf]);

  const switchAccount = useCallback(
    async (id: number) => {
      if (switchingRef.current) return;
      switchingRef.current = true;
      try {
        await activateForProfile(id);
        await applyActive();
      } finally {
        switchingRef.current = false;
      }
    },
    [activateForProfile, applyActive]
  );

  const addAccount = useCallback(
    async (input: AddAccountInput) => {
      const linkBudget = input.cloudPassword
        ? await prepareLinkedBudget({ name: input.name, accountType: input.accountType, password: input.cloudPassword })
        : null;
      const id = await withDatabaseTransaction(async database => {
        const existing = (await listProfiles(database)).find(profile => profile.accountType === input.accountType);
        if (existing) return existing.id;
        const people = (input.members ?? []).filter(person =>
          input.accountType === "family" && person.role === "family" ||
          input.accountType === "business" && person.role === "employee"
        );
        const created = await createProfile({
          name: input.name,
          accountType: input.accountType,
          currency: input.currency,
          walletBalance: input.accountType === "family" ? null : input.walletBalance,
          walletSetOn: input.accountType === "family" ? null : toIsoDate(new Date()),
          walletAfterId: 0,
          walletRecurringMonth: monthKey(),
        }, undefined, database);
        await addMembers(created.id, people, database);
        return created.id;
      });
      if (linkBudget) await linkBudget(id);
      await switchAccount(id);
    },
    [prepareLinkedBudget, switchAccount]
  );

  const addMember = useCallback(async (member: NewMember) => {
    if (!profile) return;
    const created = await addMemberWithWallet(profile.id, member);
    await applySqlite();
    try {
      await pushBudget();
    } catch {
      // local member is already saved
    }
    return created;
  }, [profile, applySqlite, pushBudget]);

  const setMemberDailySaldo = useCallback(async (id: number, amount: number) => {
    if (!profile || !canAdmin || !members.some(member => member.id === id && member.role === "family")) return;
    await updateMemberDailySaldo(profile.id, id, amount);
    setMembers(await listMembers(profile.id));
    try {
      await pushBudget();
    } catch {
      // The local limit is saved and will sync later.
    }
  }, [profile, canAdmin, members, pushBudget]);

  const setMemberWalletBalance = useCallback(async (id: number, amount: number) => {
    if (!profile || profile.accountType !== "family" || !canAdmin) return;
    await setFamilyWalletBalance(profile.id, id, amount);
    await applySqlite();
    try { await pushBudget(); } catch { /* local balance is saved */ }
  }, [profile, canAdmin, applySqlite, pushBudget]);

  const setWalletBalance = useCallback(async (amount: number) => {
    if (!profile) return;
    if (profile.accountType === "family") return;
    const entries = await listTransactions(profile.id);
    const afterId = entries.reduce((max, entry) => Math.max(max, entry.id), 0);
    const updated = await updateProfile(profile.id, {
      walletBalance: amount,
      recordWalletChange: true,
      walletSetOn: toIsoDate(new Date()),
      walletAfterId: afterId,
    });
    if (updated) setProfile(updated);
    try {
      await pushBudget();
    } catch {
      // local wallet stays
    }
  }, [profile, pushBudget]);

  const setDailySaldo = useCallback(async (amount: number) => {
    if (!profile) return;
    const updated = await updateProfile(profile.id, { dailySaldo: amount });
    if (updated) setProfile(updated);
    try {
      await pushBudget();
    } catch {
      // local limit stays
    }
  }, [profile, pushBudget]);

  const setProfileName = useCallback(async (name: string) => {
    if (!profile) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    const updated = await updateProfile(profile.id, { name: trimmed });
    if (updated) {
      setProfile(updated);
      setProfiles(await listProfiles());
    }
    try {
      await pushBudget();
    } catch {
      // local name stays
    }
  }, [profile, pushBudget]);

  const addGoal = useCallback(
    async (input: { priority?: number; category?: string; title: string; targetAmount: number; savedAmount: number; deadline: string | null }) => {
      if (!profile) return;
      const created = await insertGoal(profile.id, input);
      setGoals((current) => [created, ...current]);
      try {
        await pushBudget();
      } catch {
        // local goal stays
      }
    },
    [profile, pushBudget]
  );

  const updateGoal = useCallback(
    async (
      id: string,
      input: { priority?: number; category?: string; title?: string; targetAmount?: number; savedAmount?: number; deadline?: string | null }
    ) => {
      await patchGoal(id, input);
      setGoals((current) =>
        current.map((goal) =>
          goal.id === id
            ? {
                ...goal,
                title: input.title?.trim() || goal.title,
                category: input.category ?? goal.category ?? "Inne",
                priority: input.priority ?? goal.priority ?? 2,
                targetAmount: input.targetAmount ?? goal.targetAmount,
                savedAmount: input.savedAmount ?? goal.savedAmount,
                deadline: input.deadline === undefined ? goal.deadline : input.deadline,
              }
            : goal
        )
      );
      try {
        await pushBudget();
      } catch {
        // local update stays
      }
    },
    [pushBudget]
  );

  const removeGoal = useCallback(
    async (id: string) => {
      await deleteGoal(id);
      setGoals((current) => current.filter((goal) => goal.id !== id));
      try {
        await pushBudget();
      } catch {
        // local delete stays
      }
    },
    [pushBudget]
  );

  const removeMember = useCallback(async (id: number) => {
    await deleteMember(id);
    setMembers((current) => current.filter((member) => member.id !== id));
    try {
      await pushBudget();
    } catch {
      // local delete already applied
    }
  }, [pushBudget]);

  const activeProfile = useMemo(() => profile?.accountType === "family"
    ? { ...profile, walletMembers: members.filter(member => member.userId === profile.id) }
    : profile, [profile, members]);

  const value = useMemo(
    () => ({
      profile: activeProfile,
      profiles,
      members,
      goals,
      isReady,
      canAdmin,
      ledgerStamp,
      refreshProfile: applySqlite,
      completeOnboarding,
      switchAccount,
      addAccount,
      addMember,
      setMemberDailySaldo,
      setMemberWalletBalance,
      removeMember,
      setWalletBalance,
      setDailySaldo,
      setProfileName,
      addGoal,
      updateGoal,
      removeGoal,
    }),
    [
      activeProfile,
      profiles,
      members,
      goals,
      isReady,
      canAdmin,
      ledgerStamp,
      applySqlite,
      completeOnboarding,
      switchAccount,
      addAccount,
      addMember,
      setMemberDailySaldo,
      setMemberWalletBalance,
      removeMember,
      setWalletBalance,
      setDailySaldo,
      setProfileName,
      addGoal,
      updateGoal,
      removeGoal,
    ]
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
};

export function useProfile() {
  const context = useContext(ProfileContext);
  if (!context) {
    throw new Error("useProfile must be used within ProfileProvider");
  }
  return context;
}
