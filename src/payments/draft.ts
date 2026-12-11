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
const currencyPattern = "PLN|EUR|GBP|USD|CHF|CZK|SEK|NOK|DKK|HUF|RON|CAD|AUD|JPY|INR|€|£|zł";
const money = new RegExp(
  `(?:^|[^\\d.,−-])(?:(${currencyPattern})\\s*(${amountPattern})|(${amountPattern})\\s*(${currencyPattern}))(?![\\p{L}\\d]|[.,]\\d)`, "giu",
);
const symbols: Record<string, string> = { "ZŁ": "PLN", "€": "EUR", "£": "GBP" };

const curveReceiptLine = new RegExp(
  `^(?:${currencyPattern}\\s*${amountPattern}|${amountPattern}\\s*(?:${currencyPattern}))\\s*[-–—]\\s*(.+)$`, "iu",
);
const curveCardLine = /^💳\uFE0F?\s*(.+)$/u;

function curveReceiptDetails(body: string) {
  const lines = body.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  for (const [index, line] of lines.entries()) {
    const receipt = line.match(curveReceiptLine);
    if (!receipt) continue;
    const merchant = [receipt[1]];
    let card: string | undefined;
    for (const detail of lines.slice(index + 1)) {
      if (curveReceiptLine.test(detail)) break;
      const cardLine = detail.match(curveCardLine);
      if (cardLine) {
        card = cardLine[1].slice(0, 64);
        break;
      }
      merchant.push(detail);
    }
    return { merchant: merchant.join(" "), card };
  }
  return undefined;
}

export function parseAndroidPayment(raw: {
  id: string; source: "curve" | "google"; time: number; title: string; body: string;
}): PaymentDraft | null {
  const message = [raw.title, raw.body].filter(Boolean).join(" · ");
  if (/\b(?:declined|failed|refund(?:ed)?|pending|odrzucon[aoe]|nieudana|zwrot|oczekuje)\b/iu.test(message)) return null;
  const promotion = /^(?:(?:get|earn|odbierz|zyskaj)\b.*)?\b(?:cashback|rewards?|offers?|ofert[ay]|promocj[aei]|nagrod[ay])\b/iu;
  if (promotion.test(raw.title.trim()) || promotion.test(raw.body.trim())) return null;
  // Expanded, compact and subtitle variants can show different currencies or cashback.
  const matches = [raw.title, ...raw.body.split(/\r?\n/)]
    .map(line => [...line.matchAll(money)].filter(match => paymentAmount(match[2] ?? match[3]) !== null))
    .find(line => line.length > 0) ?? [];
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
  const curveReceipt = raw.source === "curve" ? curveReceiptDetails(raw.body) : undefined;
  const card = message.match(cardPattern)?.[1] ?? curveReceipt?.card;
  const title = raw.title.trim();
  const merchantTitle = title && !title.match(money) &&
    !/\b(?:curve|wallet|google pay|zakup|płatność|transakcja|purchase|payment|transaction)\b/iu.test(title)
    ? title : "";
  return { id: raw.id, source: raw.source, time: raw.time, ...value, merchant: (curveReceipt?.merchant || merchant || merchantTitle).slice(0, 120), card };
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
  return `${draft.demo ? "demo" : draft.source}:${draft.card?.normalize("NFC").toLowerCase().replace(/\s+/g, " ") ?? "default"}:${draft.currency}`;
}
