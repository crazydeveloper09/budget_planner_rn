export type PaymentSource = "apple" | "google" | "curve";

export type PaymentDraft = {
  id: string;
  source: PaymentSource;
  time: number;
  amount: number;
  currency: string;
  merchant: string;
  card?: string;
  demo?: boolean;
};

export const paymentLabels = { apple: "Apple Pay", google: "Google Wallet", curve: "Curve Pay" } as const;

export function paymentAmount(value: string) {
  const clean = value.trim();
  if (!/^(?:\d+|\d{1,3}(?:[., \u00a0\u202f]\d{3})+)(?:[.,]\d{1,2})?$/.test(clean)) return null;
  const decimal = clean.match(/[.,]\d{1,2}$/)?.index;
  const digits = (text: string) => text.replace(/[^\d]/g, "");
  const normalized = decimal === undefined
    ? digits(clean)
    : digits(clean.slice(0, decimal)) + "." + clean.slice(decimal + 1);
  const amount = Number(normalized);
  return amount > 0 && amount <= 1_000_000_000 ? amount : null;
}

const amountPattern = String.raw`(?:\d{1,3}(?:[., \u00a0\u202f]\d{3})+|\d+)(?:[.,]\d{1,2})?`;
const currencyPattern = "PLN|EUR|GBP|USD|CHF|CZK|€|£|zł";
const money = new RegExp(
  `(?:^|[^\\d.,−-])(?:(${currencyPattern})\\s*(${amountPattern})|(${amountPattern})\\s*(${currencyPattern}))(?![\\p{L}\\d]|[.,]\\d)`, "giu",
);
const symbols: Record<string, string> = { "ZŁ": "PLN", "€": "EUR", "£": "GBP" };

export function parseAndroidPayment(raw: {
  id: string; source: "curve" | "google"; time: number; title: string; body: string;
}): PaymentDraft | null {
  const message = [raw.title, raw.body].filter(Boolean).join(" · ");
  const matches = [...message.matchAll(money)].filter(match => paymentAmount(match[2] ?? match[3]) !== null);
  const values = matches.map(match => {
    const unit = (match[1] ?? match[4]).toUpperCase();
    return { amount: paymentAmount(match[2] ?? match[3])!, currency: symbols[unit] ?? unit };
  });
  const value = values[0];
  if (!value || values.some(item => item.amount !== value.amount || item.currency !== value.currency)) return null;
  const merchant = message.match(/(?:\bat\s+|\bu sprzedawcy\s+|\bw sklepie\s+)([^·\n]+?)(?=\s+using\b|\s+kartą\b|\s+with\b|[·\n]|$)/iu)?.[1]?.trim();
  // Curve requires an explicit funding-card marker because its own card can draw from multiple budgets.
  const cardPattern = raw.source === "google"
    ? /(?:card|kart[ąay]|visa|mastercard)\s*(?:[:*•x…\s]|ending in|kończąca się na)*(\d{4})(?!\d)/iu
    : /(?:funding card|underlying card|karta źródłowa|karty źródłowej)\s*(?:[:*•x…\s]|ending in|kończąca się na)*(\d{4})(?!\d)/iu;
  const card = message.match(cardPattern)?.[1];
  return { id: raw.id, source: raw.source, time: raw.time, ...value, merchant: merchant?.slice(0, 120) ?? "", card };
}

export function parseApplePayment(url: string, scheme: string, time = Date.now()): PaymentDraft | null {
  const prefix = `${scheme}://payment?`;
  if (!url.startsWith(prefix) || url.length > 2000) return null;
  const params = new URLSearchParams(url.slice(prefix.length));
  const amount = paymentAmount(params.get("amount") ?? "");
  const currency = params.get("currency")?.toUpperCase() ?? "";
  if (amount === null || !/^[A-Z]{3}$/.test(currency)) return null;
  const merchant = params.get("merchant")?.trim().slice(0, 120) ?? "";
  const card = params.get("card")?.trim().toLowerCase();
  const id = params.get("id")?.trim().slice(0, 120);
  return { id: id ? `apple:${id}` : `apple:${time}`, source: "apple", time, amount, currency, merchant,
    card: card && /^[a-z0-9_-]{1,32}$/.test(card) ? card : undefined };
}

export function paymentRuleKey(draft: PaymentDraft) {
  return `${draft.demo ? "demo" : draft.source}:${draft.card ?? "default"}:${draft.currency}`;
}
