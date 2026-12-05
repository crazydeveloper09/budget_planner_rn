import { api } from "../api/client";
import { CloudEntry, CloudFamilyPerson, E2eEnvelope } from "../api/types";
import { BudgetPlaintext, decryptBudget, encryptBudget } from "../crypto/e2e";
import { loadDek } from "../crypto/keystore";
import { Member, Transaction, User, WalletAdjustment } from "../db/interfaces";
import { listChatMessages, listChatTopics, mergeChat } from "../db/chat";
import { listGoals, mergeGoals } from "../db/goals";
import { anchorImportedMemberWallets, listMembers, replaceMembers } from "../db/members";
import { getProfileById, updateProfile } from "../db/profile";
import { withDatabaseTransaction, type Database } from "../db/init";
import { listTransactions, replaceAllTransactions } from "../db/transactions";
import { readLoanLedger, replaceLoans } from "../db/loans";
import { currentMemberWallet, currentWallet } from "../helpers/wallet";
import { ownerLabel } from "../helpers/owners";
import { downloadRemoteReceipts, migrateEmbeddedReceipts, uploadLocalReceipts } from "./receipts";
import { hasInternet } from "./connectivity";
import { clearPendingBudget, hasPendingBudget, markBudgetPending } from "./pendingBudget";

type SnapshotResponse = {
  household: {
    id: string;
    name: string;
    accountType: User["accountType"];
    currency?: string;
    dailySaldo?: number;
    encrypted?: boolean;
    walletBalance?: number | null;
    walletSetOn?: string | null;
    walletAfterId?: number;
    walletBaselineCount?: number;
    walletRecurringMonth?: string | null;
    walletHistory?: WalletAdjustment[];
  };
  people: CloudFamilyPerson[];
  entries: CloudEntry[];
  e2e?: E2eEnvelope | null;
};

let lastApplied: { profileId: number; auth: unknown; snapshot: string } | null = null;

function memberIndexes(people: Member[]) {
  return new Map(people.map((person, index) => [person.id, index]));
}

function toCloudEntries(entries: Transaction[], people: Member[]): CloudEntry[] {
  const indexes = memberIndexes(people);
  return entries.map((entry) => {
    const label = ownerLabel(entry.memberId, people);
    return {
      date: entry.date,
      type: entry.type,
      name: entry.name,
      category: entry.category,
      amount: entry.amount,
      regular: entry.regular,
      loanPaymentKey: entry.loanPaymentKey,
      recurringKey: entry.recurringKey,
      shoppingSessionId: entry.shoppingSessionId,
      ownerName: label === "Wspólny" ? null : label,
      ownerIndex: indexes.get(entry.memberId ?? 0),
      payerIndex: indexes.get(entry.payerMemberId ?? 0),
    };
  });
}

export type BudgetSyncScope = { profileId: number; householdId: string; accountType: User["accountType"]; signal: AbortSignal };

export async function pushSqliteBudget({ profileId, householdId, accountType, signal }: BudgetSyncScope): Promise<SnapshotResponse | null> {
  const active = await getProfileById(profileId);
  if (!active || active.accountType !== accountType || signal.aborted) return null;
  const revision = await markBudgetPending(active.id);
  if (!(await hasInternet())) return null;
  const { profile, people, entries, loans } = active.accountType === "family"
    ? await withDatabaseTransaction(async database => ({
        profile: (await getProfileById(active.id, database)) ?? active,
        people: await listMembers(active.id, database),
        ...await readLoanLedger(active.id, database),
      }))
    : { profile: active, people: await listMembers(active.id), ...await readLoanLedger(active.id) };
  const indexes = memberIndexes(people);
  const topics = await listChatTopics(profile.id);
  const messages = await listChatMessages(profile.id);
  const goals = await listGoals(profile.id);
  if (signal.aborted) return null;
  const dek = await loadDek();
  if (!dek || signal.aborted) return null;
  const e2e = encryptBudget(dek, {
    profile: {
      name: profile.name,
      accountType: profile.accountType,
      currency: profile.currency,
      dailySaldo: profile.dailySaldo,
      walletBalance: currentWallet({ ...profile, walletMembers: people }, entries),
      walletSetOn: profile.walletSetOn,
      walletAfterId: 0,
      walletBaselineCount: entries.length,
      walletRecurringMonth: profile.walletRecurringMonth,
      walletHistory: profile.walletHistory ?? [],
    },
    people: people.map((person) => ({
      name: person.name,
      role: person.role,
      dailySaldo: person.dailySaldo,
      salary: person.salary,
      walletBalance: currentMemberWallet(person, entries),
    })),
    entries: toCloudEntries(entries, people),
    loans,
    goals: goals.map((goal) => ({
      id: goal.id,
      title: goal.title,
      category: goal.category ?? "Inne",
      priority: goal.priority ?? 2,
      targetAmount: goal.targetAmount,
      savedAmount: goal.savedAmount,
      deadline: goal.deadline,
      createdAt: goal.createdAt,
    })),
    chat: {
      topics: topics.map((topic) => ({
        id: topic.id,
        title: topic.title,
        createdAt: topic.createdAt,
      })),
      messages: messages.map((message) => ({
        id: message.id,
        topicId: message.topicId,
        authorName: message.authorName,
        body: message.body,
        createdAt: message.createdAt,
        plan: message.plan
          ? {
              ...message.plan,
              ownerName: ownerLabel(message.plan.memberId, people) === "Wspólny" ? null : ownerLabel(message.plan.memberId, people),
              ownerIndex: indexes.get(message.plan.memberId ?? 0),
              payerIndex: indexes.get(message.plan.payerMemberId ?? 0),
              memberId: null,
              payerMemberId: null,
            }
          : null,
      })),
    },
  });
  const { data } = await api.put("/households/snapshot", {
    people: people.map((person) => ({
      name: person.name,
      role: person.role,
    })),
    e2e,
    accountType,
    householdId,
  }, { signal });
  try {
    await uploadLocalReceipts(profile.id, signal);
  } catch {
    // budżet już w chmurze; zdjęcia dociągną się przy następnym syncu
  }
  await clearPendingBudget(profile.id, revision);
  return data;
}

export async function pullCloudBudgetIntoSqlite({ profileId, householdId, accountType, signal }: BudgetSyncScope, onApplied?: () => Promise<unknown>): Promise<User | null> {
  const profile = await getProfileById(profileId);
  if (!profile || profile.accountType !== accountType || signal.aborted) return null;
  if (!(await hasInternet()) || signal.aborted || await hasPendingBudget(profileId)) return profile;
  const auth = api.defaults.headers.common.Authorization;
  const { data } = await api.get<SnapshotResponse>("/households/snapshot", { signal });
  if (signal.aborted || data.household.id !== householdId || data.household.accountType !== accountType || await hasPendingBudget(profileId)) return profile;
  const signature = JSON.stringify(data);
  if (lastApplied?.profileId === profileId && lastApplied.auth === auth && lastApplied.snapshot === signature) {
    try { await downloadRemoteReceipts(profileId, await listTransactions(profileId), signal); } catch {}
    return profile;
  }
  let snapshot: {
    household: SnapshotResponse["household"];
    people: CloudFamilyPerson[];
    entries: CloudEntry[];
    chat?: BudgetPlaintext["chat"];
    receipts?: BudgetPlaintext["receipts"];
    goals?: BudgetPlaintext["goals"];
    loans?: BudgetPlaintext["loans"];
  } = {
    household: data.household,
    people: data.people ?? [],
    entries: data.entries ?? [],
  };

  if (data.e2e?.ciphertext && data.e2e.nonce) {
    const dek = await loadDek();
    if (!dek) {
      throw new Error("Brak klucza szyfrowania. Zaloguj się ponownie.");
    }
    const plain = decryptBudget(dek, data.e2e);
    if (plain.profile.accountType !== accountType || signal.aborted) return profile;
    snapshot = {
      household: {
        id: data.household.id,
        name: plain.profile.name,
        accountType: plain.profile.accountType,
        currency: plain.profile.currency,
        dailySaldo: plain.profile.dailySaldo,
        encrypted: true,
        walletBalance: plain.profile.walletBalance,
        walletSetOn: plain.profile.walletSetOn,
        walletAfterId: plain.profile.walletAfterId,
        walletBaselineCount: plain.profile.walletBaselineCount,
        walletRecurringMonth: plain.profile.walletRecurringMonth,
        walletHistory: plain.profile.walletHistory,
      },
      people: (plain.people ?? []).map((person) => {
        const cloud = (data.people ?? []).find((item) => item.name === person.name);
        return {
          name: person.name,
          role: person.role,
          dailySaldo: person.dailySaldo,
          salary: person.salary,
          walletBalance: person.walletBalance,
          inviteCode: cloud?.inviteCode ?? null,
          linked: Boolean(cloud?.linked),
        };
      }),
      entries: plain.entries ?? [],
      chat: plain.chat,
      receipts: plain.receipts,
      goals: plain.goals,
      loans: plain.loans,
    };
  }

  // Upgrade legacy snapshots using the local replica when it still contains the same ledger.
  if (profile && snapshot.household.walletBaselineCount == null) {
    const localEntries = await listTransactions(profile.id);
    const localPeople = await listMembers(profile.id);
    const canonical = (items: CloudEntry[]) => JSON.stringify(items.map(item => JSON.stringify([item.date, item.type, item.name, item.category, item.amount, Boolean(item.regular), item.ownerName ?? null, item.shoppingSessionId ?? null])).sort());
    if (localEntries.length && canonical(toCloudEntries(localEntries, localPeople)) === canonical(snapshot.entries)
      && profile.walletBalance === snapshot.household.walletBalance
      && profile.walletAfterId === snapshot.household.walletAfterId) {
      snapshot.household = { ...snapshot.household,
        walletBalance: currentWallet({ ...profile, walletMembers: localPeople }, localEntries), walletBaselineCount: snapshot.entries.length };
    }
  }
  const household = snapshot.household;
  const walletInput = {
    name: household.name,
    accountType: household.accountType,
    currency: household.currency,
    dailySaldo: household.dailySaldo,
    walletBalance: household.walletBalance,
    walletSetOn: household.walletSetOn,
    walletAfterId: household.walletAfterId,
    walletRecurringMonth: household.walletRecurringMonth,
    walletHistory: household.walletHistory,
  };
  const loans = snapshot.loans;
  const hasMemberWallets = household.accountType === "family"
    && snapshot.people.some(person => Number.isFinite(person.walletBalance));
  const replaceLedger = async (connection?: Database) => {
    if (signal.aborted) throw new Error("Budget session changed");
    const imported = (await updateProfile(profile.id, walletInput, connection)) ?? profile;
    const profileId = imported.id;
    const members = await replaceMembers(profileId, snapshot.people.map(person => ({
      name: person.name,
      role: person.role,
      dailySaldo: person.dailySaldo,
      salary: person.salary,
      walletBalance: hasMemberWallets && Number.isFinite(person.walletBalance) ? person.walletBalance : null,
    })), connection);
    const idsByName = Object.fromEntries(members.map(person => [person.name, person.id]));
    const resolveOwner = (index?: number, name?: string | null) =>
      index !== undefined && members[index] ? members[index].id : name ? idsByName[name] ?? null : null;
    const resolvePayer = (index?: number) =>
      snapshot.household.accountType === "family" && index !== undefined && members[index]?.role === "family"
        ? members[index].id : null;
    const nextEntries = snapshot.entries.map(item => ({
      date: item.date,
      type: item.type,
      name: item.name,
      category: item.category,
      amount: item.amount,
      regular: item.regular,
      loanPaymentKey: item.loanPaymentKey,
      recurringKey: item.recurringKey,
      shoppingSessionId: item.shoppingSessionId,
      memberId: resolveOwner(item.ownerIndex, item.ownerName),
      payerMemberId: resolvePayer(item.payerIndex),
    }));
    await replaceAllTransactions(profileId, nextEntries, loans
      ? db => replaceLoans(profileId, loans, db)
      : undefined, connection);
    const storedEntries = await listTransactions(profileId, connection);
    const ascending = [...storedEntries].sort((a, b) => a.id - b.id);
    if (hasMemberWallets && connection) {
      await anchorImportedMemberWallets(profileId, ascending[ascending.length - 1]?.id ?? 0, connection);
    }
    if (snapshot.household.walletBaselineCount != null) {
      const included = ascending[snapshot.household.walletBaselineCount - 1];
      await updateProfile(profileId, { walletAfterId: included?.id ?? 0 }, connection);
    }
    return { storedEntries, resolveOwner, resolvePayer };
  };
  const atomicLedger = hasMemberWallets || snapshot.entries.some(entry => entry.shoppingSessionId) ||
    household.accountType === "family" && snapshot.entries.some(entry => entry.payerIndex !== undefined);
  const { storedEntries, resolveOwner, resolvePayer } = atomicLedger
    ? await withDatabaseTransaction(replaceLedger)
    : await replaceLedger();

  if (snapshot.goals) {
    await mergeGoals(
      profileId,
      snapshot.goals.map((goal) => ({
        id: goal.id,
        title: goal.title,
        category: goal.category,
        priority: goal.priority,
        targetAmount: goal.targetAmount,
        savedAmount: goal.savedAmount,
        deadline: goal.deadline ?? null,
        createdAt: goal.createdAt,
      }))
    );
  }
  if (snapshot.chat) {
    await mergeChat(
      profileId,
      snapshot.chat.topics ?? [],
      (snapshot.chat.messages ?? []).map((message) => ({
        ...message,
        plan: message.plan
          ? {
              ...message.plan,
              memberId: resolveOwner(message.plan.ownerIndex, message.plan.ownerName),
              payerMemberId: resolvePayer(message.plan.payerIndex),
            }
          : null,
      }))
    );
  }
  // Update visible data before downloading receipt images.
  if (signal.aborted) return profile;
  await onApplied?.();
  if (snapshot.receipts?.some((item) => item.image)) {
    await migrateEmbeddedReceipts(
      profileId,
      snapshot.receipts.filter((item): item is typeof item & { image: string } => Boolean(item.image))
    );
  }
  try {
    await downloadRemoteReceipts(profileId, storedEntries, signal);
  } catch {
    // stare API albo brak sieci: zostają lokalne / zmigrowane paragony
  }
  lastApplied = { profileId, auth, snapshot: signature };
  return getProfileById(profileId);
}
