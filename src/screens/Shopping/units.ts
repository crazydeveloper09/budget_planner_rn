import type { Translator } from "../../i18n/messages";

export const defaultShoppingUnit = "szt.";

export function shoppingUnitLabel(unit: string, t: Translator) {
  return unit === defaultShoppingUnit ? t(defaultShoppingUnit) : unit;
}
