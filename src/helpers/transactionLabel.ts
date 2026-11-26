import type { Transaction } from "../db/interfaces";
import type { Translator } from "../i18n/messages";

export function transactionLabel(entry: Pick<Transaction, "name" | "category" | "loanPaymentKey">, t: Translator): string {
  if (entry.loanPaymentKey) {
    // These suffixes are stored by the loan ledger, including for existing payments.
    return entry.name.replace(/ · (Nadpłata|Rata \d+)$/, (_, suffix: string) =>
      suffix === "Nadpłata" ? ` · ${t("Nadpłata")}` : ` · ${t("Rata")} ${suffix.slice("Rata ".length)}`
    );
  }
  return entry.name || t(entry.category);
}
