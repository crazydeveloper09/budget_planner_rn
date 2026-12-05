export function shoppingMoneyDigits(currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

export function toShoppingMinor(amount: number, currency: string) {
  return Math.round(amount * 10 ** shoppingMoneyDigits(currency));
}
