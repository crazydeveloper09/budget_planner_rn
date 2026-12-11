const assert = require("node:assert/strict");
const { test } = require("node:test");
const { parseAndroidPayment, parseApplePayment, paymentRuleKey } = require("../src/payments/draft.ts");

const sample = { id: "notification-1", source: "curve", time: 123, title: "Payment successful" };

test("Curve separates the funding card from the Curve card", () => {
  const draft = parseAndroidPayment({ ...sample, body: "Paid 1 234,56 zł at Lidl using Curve card •1111" });
  assert.equal(draft.amount, 1234.56);
  assert.equal(draft.merchant, "Lidl");
  assert.equal(draft.currency, "PLN");
  assert.equal(paymentRuleKey(draft), "curve:default:PLN");
  const identified = parseAndroidPayment({ ...sample, body: "Paid £12.50 at Lidl using funding card •2222" });
  assert.equal(paymentRuleKey(identified), "curve:2222:GBP");
});

test("Google Wallet recognises a masked card and a currency prefix", () => {
  const draft = parseAndroidPayment({ ...sample, source: "google", body: "You spent PLN 12.50 at Lidl with Mastercard •1234" });
  assert.equal(draft.amount, 12.5);
  assert.equal(draft.merchant, "Lidl");
  assert.equal(paymentRuleKey(draft), "google:1234:PLN");
});

test("Android ignores missing, negative and ambiguous amounts", () => {
  for (const body of ["Tap to see the receipt", "Paid -12,50 zł", "Paid 12,50 zł (EUR 3.10)"]) {
    assert.equal(parseAndroidPayment({ ...sample, body }), null, body);
  }
});

test("Apple links validate amount and currency, and optional stable IDs survive a replay", () => {
  const url = "budgetplanner://payment?amount=23%2C50&currency=pln&merchant=A%26B&card=Firmowa&id=3";
  const draft = parseApplePayment(url, "budgetplanner", 123);
  assert.equal(draft.id, parseApplePayment(url, "budgetplanner", 456).id);
  assert.equal(draft.amount, 23.50);
  assert.equal(draft.merchant, "A&B");
  assert.equal(paymentRuleKey(draft), "apple:firmowa:PLN");
  assert.equal(parseApplePayment(url, "budgetplanner-dev"), null);
  assert.equal(parseApplePayment("budgetplanner://payment?amount=1e2&currency=PLN", "budgetplanner"), null);
});

test("wallet notifications can show the merchant and amount without a purchase label", () => {
  const draft = parseAndroidPayment({ ...sample, source: "google", title: "Lidl", body: "42,90 zł" });
  assert.equal(draft.amount, 42.9);
  assert.equal(draft.merchant, "Lidl");
});

test("refunds, failed payments and offers with an amount remain outside the inbox", () => {
  for (const body of ["Refunded 12 zł", "Płatność odrzucona · 12 zł", "Get 10 PLN cashback"]) {
    assert.equal(parseAndroidPayment({ ...sample, body }), null, body);
  }
});

test("Curve receipts use a dash before the merchant and a separate card label", () => {
  const draft = parseAndroidPayment({
    ...sample, title: "Curve", body: "104.37 zł - Sklep 268 Glogow\nPol\n💳 Karta domowa",
  });
  assert.equal(draft.amount, 104.37);
  assert.equal(draft.currency, "PLN");
  assert.equal(draft.merchant, "Sklep 268 Glogow Pol");
  assert.equal(draft.card, "Karta domowa");
  assert.equal(paymentRuleKey(draft), "curve:karta domowa:PLN");
});

test("uses the payment amount before secondary lines with currency conversion or rewards", () => {
  const draft = parseAndroidPayment({
    ...sample, title: "Curve", body: "72.10 zł – Sklep spożywczy\n💳 Karta domowa\n15.00 EUR",
  });
  assert.equal(draft.amount, 72.1);
  assert.equal(draft.merchant, "Sklep spożywczy");
  assert.equal(draft.currency, "PLN");
});
