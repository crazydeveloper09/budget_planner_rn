export type AccountType = "personal" | "business" | "family";

export type WalletAdjustment = {
  id: string;
  date: string;
  createdAt: string | null;
  before: number | null;
  after: number;
  reason?: "transaction_deleted" | "transaction_updated";
  deletedTransaction?: Pick<Transaction, "date" | "type" | "name" | "category" | "amount">;
  editedTransaction?: {
    before: Pick<Transaction, "date" | "type" | "name" | "category" | "amount" | "regular">;
    after: Pick<Transaction, "date" | "type" | "name" | "category" | "amount" | "regular">;
  };
};

export interface User {
  id: number;
  name: string;
  accountType: AccountType;
  dailySaldo: number;
  currency: string;
  walletBalance: number | null;
  walletSetOn: string | null;
  walletAfterId: number;
  walletRecurringMonth: string | null;
  walletHistory?: WalletAdjustment[];
  walletMembers?: MemberWallet[];
}

export type MemberRole = "family" | "employee";

export interface Member {
  id: number;
  userId: number;
  name: string;
  role: MemberRole;
  dailySaldo: number | null;
  salary: number | null;
  walletBalance?: number | null;
  walletAfterId?: number;
}

export type NewMember = Omit<Member, "id" | "userId">;
export type MemberWallet = Pick<Member, "id" | "role" | "walletBalance" | "walletAfterId">;

export type TransactionType = "income" | "expense";

export interface Transaction {
  id: number;
  userId: number;
  date: string;
  type: TransactionType;
  name: string;
  category: string;
  amount: number;
  regular: boolean;
  memberId: number | null;
  payerMemberId?: number | null;
  loanPaymentKey?: string;
  recurringKey?: string;
  shoppingSessionId?: string;
}

export type NewTransaction = Omit<Transaction, "id" | "userId">;

export type Receipt = {
  standalone?: boolean;
  id: string;
  userId: number;
  entryId: number | null;
  date: string;
  name: string;
  category: string;
  amount: number;
  ownerName: string | null;
  createdAt: string;
  uri: string;
  fileName: string;
};

export type NewReceipt = Omit<Receipt, "userId">;

export type Goal = {
  priority?: number;
  category?: string;
  id: string;
  userId: number;
  title: string;
  targetAmount: number;
  savedAmount: number;
  deadline: string | null;
  createdAt: string;
};

export type NewGoal = Omit<Goal, "userId">;

export type ChatPlan = {
  type: TransactionType;
  name: string;
  category: string;
  amount: number;
  date: string;
  memberId: number | null;
  ownerName?: string | null;
  payerMemberId?: number | null;
  payerIndex?: number;
  ownerIndex?: number;
};

export type ChatTopic = {
  id: string;
  userId: number;
  title: string;
  createdAt: string;
};

export type ChatMessage = {
  id: string;
  userId: number;
  topicId: string;
  authorName: string;
  body: string;
  createdAt: string;
  plan: ChatPlan | null;
};
