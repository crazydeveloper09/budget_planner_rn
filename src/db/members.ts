import { Member, MemberRole, NewMember } from "./interfaces";
import { getDb, withDatabaseTransaction, type Database } from "./init";
import { getProfileById, updateProfile } from "./profile";
import { listTransactions } from "./transactions";
import { currentMemberWallet, familyWalletTotal } from "../helpers/wallet";

type MemberRow = {
  id: number;
  user_id: number;
  name: string;
  role: MemberRole;
  daily_saldo: number | null;
  salary: number | null;
  wallet_balance?: number | null;
  wallet_after_id?: number;
};

function mapMember(row: MemberRow): Member {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    role: row.role,
    dailySaldo: row.daily_saldo,
    salary: row.salary,
    ...(row.wallet_balance != null ? { walletBalance: row.wallet_balance, walletAfterId: row.wallet_after_id ?? 0 } : {}),
  };
}

export async function listMembers(userId: number, connection?: Database): Promise<Member[]> {
  const database = connection ?? await getDb();
  const rows = await database.getAllAsync<MemberRow>(
    "SELECT * FROM members WHERE user_id = ? ORDER BY id ASC",
    [Number(userId)]
  );

  return rows.map(mapMember);
}

export async function addMember(userId: number, member: NewMember, connection?: Database): Promise<Member> {
  const database = connection ?? await getDb();
  const result = await database.runAsync(
    `INSERT INTO members (user_id, name, role, monthly_income, daily_saldo, salary)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      Number(userId),
      member.name.trim(),
      member.role,
      null,
      member.dailySaldo,
      member.salary,
    ]
  );
  const id = Number(result.lastInsertRowId);
  if (member.role === "family" && member.walletBalance != null) {
    await database.runAsync("UPDATE members SET wallet_balance = ?, wallet_after_id = ? WHERE id = ? AND user_id = ?",
      [member.walletBalance, member.walletAfterId ?? 0, id, userId]);
  }

  return {
    id,
    userId: Number(userId),
    ...member,
    name: member.name.trim(),
  };
}

export async function addMembers(userId: number, members: NewMember[], connection?: Database): Promise<Member[]> {
  const created: Member[] = [];
  for (const person of members) {
    created.push(await addMember(userId, person, connection));
  }
  return created;
}

export async function removeMember(id: number): Promise<void> {
  const database = await getDb();
  await database.runAsync("DELETE FROM members WHERE id = ?", [Number(id)]);
}

export async function replaceMembers(userId: number, people: NewMember[], connection?: Database): Promise<Member[]> {
  const database = connection ?? await getDb();
  const available = await listMembers(userId, database);
  const updated: Member[] = [];
  for (const person of people) {
    const name = person.name.trim();
    const matchingIndex = available.findIndex(member => member.name === name && member.role === person.role);
    if (matchingIndex < 0) {
      updated.push(await addMember(userId, person, database));
      continue;
    }
    const [member] = available.splice(matchingIndex, 1);
    const walletBalance = person.role === "family" ? person.walletBalance ?? null : null;
    const walletAfterId = walletBalance === null ? 0 : person.walletAfterId ?? 0;
    await database.runAsync(
      "UPDATE members SET daily_saldo = ?, salary = ?, wallet_balance = ?, wallet_after_id = ? WHERE user_id = ? AND id = ?",
      [person.dailySaldo, person.salary, walletBalance, walletAfterId, userId, member.id]
    );
    updated.push({ ...member, ...person, name, walletBalance, walletAfterId });
  }
  for (const member of available) {
    await database.runAsync("DELETE FROM members WHERE user_id = ? AND id = ?", [userId, member.id]);
  }
  return updated;
}

async function recordFamilyWalletBalance(database: Database, userId: number, memberId: number, amount: number) {
  if (!Number.isSafeInteger(Math.round(amount * 100))) throw new Error("Nieprawidłowe saldo.");
  const profile = await getProfileById(userId, database);
  if (profile?.accountType !== "family") throw new Error("Brak budżetu rodzinnego.");
  const members = await listMembers(userId, database);
  const member = members.find(person => person.id === memberId && person.role === "family");
  if (!member) throw new Error("Nie znaleziono członka rodziny.");
  const entries = await listTransactions(userId, database);
  const afterId = entries.reduce((max, entry) => Math.max(max, entry.id), 0);
  const before = familyWalletTotal(members, entries);
  const after = Math.round((before - (currentMemberWallet(member, entries) ?? 0) + amount) * 100) / 100;
  await database.runAsync(
    "UPDATE members SET wallet_balance = ?, wallet_after_id = ? WHERE id = ? AND user_id = ?",
    [amount, afterId, memberId, userId]
  );
  await updateProfile(userId, { walletChange: { before, after } }, database);
  return afterId;
}

export function setFamilyWalletBalance(userId: number, memberId: number, amount: number) {
  return withDatabaseTransaction(database => recordFamilyWalletBalance(database, userId, memberId, amount));
}

export function addMemberWithWallet(userId: number, member: NewMember): Promise<Member> {
  const balance = member.walletBalance;
  if (member.role !== "family" || balance == null) return addMember(userId, member);
  return withDatabaseTransaction(async database => {
    const created = await addMember(userId, { ...member, walletBalance: null }, database);
    const walletAfterId = await recordFamilyWalletBalance(database, userId, created.id, balance);
    return { ...created, walletBalance: balance, walletAfterId };
  });
}

export async function anchorImportedMemberWallets(userId: number, afterId: number, database: Database) {
  await database.runAsync("UPDATE members SET wallet_after_id = ? WHERE user_id = ? AND wallet_balance IS NOT NULL", [afterId, userId]);
}

export async function updateMemberDailySaldo(userId: number, id: number, amount: number): Promise<void> {
  if (!Number.isFinite(amount) || amount < 0) throw new Error("Nieprawidłowy dzienny limit");
  const database = await getDb();
  await database.runAsync("UPDATE members SET daily_saldo = ? WHERE id = ? AND user_id = ? AND role = 'family'", [Math.round(amount * 100) / 100, Number(id), Number(userId)]);
}
