export function parseAmount(value: string): number | null {
  return parseMoneyAmount(value, false);
}

export function parseWalletAmount(value: string): number | null {
  return parseMoneyAmount(value, true);
}

function parseMoneyAmount(value: string, signed: boolean): number | null {
  const normalized = value.replace(/\s/g, "").replace(",", ".").trim();
  if (!normalized) return null;
  const amount = Number(normalized);
  if (!signed && amount < 0) return null;
  const cents = Math.round(amount * 100);
  return Number.isSafeInteger(cents) ? cents / 100 : null;
}

export function formatPln(amount: number): string {
  return `${amount.toLocaleString("pl-PL", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}
