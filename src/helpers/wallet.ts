import { MemberWallet, Transaction, User } from "../db/interfaces";

export function transactionWalletMember(entry: Pick<Transaction, "memberId" | "payerMemberId" | "type">) {
  return (entry.type === "expense" ? entry.payerMemberId : null) || entry.memberId || null;
}

export function walletNet(
  entries: Transaction[],
  afterId: number,
  throughDate?: string,
  memberId?: number,
) {
  return entries.reduce((sum, entry) => {
    if (entry.regular || entry.id <= afterId) return sum;
    if (throughDate && entry.date > throughDate) return sum;
    if (memberId !== undefined && transactionWalletMember(entry) !== memberId) return sum;
    if (entry.type === "income") return sum + entry.amount;
    if (entry.type === "expense") return sum - entry.amount;
    return sum;
  }, 0);
}

export function currentMemberWallet(member: MemberWallet, entries: Transaction[], throughDate?: string) {
  if (member.role !== "family") return null;
  const delta = walletNet(entries, member.walletAfterId ?? 0, throughDate, member.id);
  return Math.round(((member.walletBalance ?? 0) + delta) * 100) / 100;
}

export function familyWalletTotal(members: MemberWallet[], entries: Transaction[], throughDate?: string) {
  const total = members.reduce((sum, member) => sum + (currentMemberWallet(member, entries, throughDate) ?? 0), 0);
  return Math.round(total * 100) / 100;
}

export function currentWallet(profile: User | null, entries: Transaction[]) {
  if (profile?.accountType === "family") return familyWalletTotal(profile.walletMembers ?? [], entries);
  if (!profile || profile.walletBalance == null) return null;
  return Math.round((profile.walletBalance + walletNet(entries, profile.walletAfterId ?? 0)) * 100) / 100;
}

export function remainingAfterDay(profile: User | null, entries: Transaction[], date: string) {
  if (profile?.accountType === "family") return familyWalletTotal(profile.walletMembers ?? [], entries, date);
  if (!profile || profile.walletBalance == null) return null;
  return (
    Math.round((profile.walletBalance + walletNet(entries, profile.walletAfterId ?? 0, date)) * 100) / 100
  );
}

export function canAffordExpense(
  profile: User | null,
  entries: Transaction[],
  date: string,
  amount: number
) {
  const remaining = remainingAfterDay(profile, entries, date);
  if (remaining == null) return true;
  return amount <= remaining + 0.001;
}

