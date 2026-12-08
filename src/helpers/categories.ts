import { TransactionType } from "../db/interfaces";

export type CategoryOption = {
  label: string;
  icon: keyof typeof import("@expo/vector-icons/MaterialCommunityIcons").default.glyphMap;
  tint: string;
};

export const EXPENSE_CATEGORIES: CategoryOption[] = [
  { label: "Jedzenie", icon: "food", tint: "#E8A87C" },
  { label: "Transport", icon: "bus", tint: "#6C9BCF" },
  { label: "Mieszkanie", icon: "home-outline", tint: "#8E7CC3" },
  { label: "Rachunki", icon: "flash-outline", tint: "#E6B422" },
  { label: "Zdrowie", icon: "heart-pulse", tint: "#D36B6B" },
  { label: "Rozrywka", icon: "movie-open-outline", tint: "#C06C84" },
  { label: "Zakupy", icon: "shopping-outline", tint: "#7D9D7A" },
  { label: "Edukacja", icon: "school-outline", tint: "#5B8A9A" },
  { label: "Ubrania", icon: "tshirt-crew-outline", tint: "#C97BA8" },
  { label: "Kredyty i pożyczki", icon: "bank-outline", tint: "#6E75A8" },
  { label: "Inne", icon: "dots-horizontal-circle-outline", tint: "#8A7A88" },
];

export const SHOPPING_PRODUCT_CATEGORIES: CategoryOption[] = [
  { label: "Żywność", icon: "food-apple-outline", tint: "#9b507c" },
  { label: "Napoje", icon: "bottle-soda-outline", tint: "#5b8da9" },
  { label: "Chemia domowa", icon: "spray-bottle", tint: "#c89043" },
  { label: "Higiena i kosmetyki", icon: "shower", tint: "#a486c8" },
  { label: "Ubrania", icon: "tshirt-crew-outline", tint: "#bc799b" },
  { label: "Dla zwierząt", icon: "paw-outline", tint: "#829c63" },
  { label: "Inne", icon: "dots-horizontal-circle-outline", tint: "#8A7A88" },
];

export const INCOME_CATEGORIES: CategoryOption[] = [
  { label: "Wypłata", icon: "briefcase-outline", tint: "#5B8A72" },
  { label: "Premia", icon: "star-outline", tint: "#D4A017" },
  { label: "Prezent", icon: "gift-outline", tint: "#C06C84" },
  { label: "Zwrot", icon: "cash-refund", tint: "#6C9BCF" },
  { label: "Inwestycje", icon: "chart-line", tint: "#8E7CC3" },
  { label: "Inne", icon: "dots-horizontal-circle-outline", tint: "#8A7A88" },
];

export function categoriesFor(type: TransactionType): CategoryOption[] {
  return type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
}

export function getCategoryOption(label: string, type: TransactionType): CategoryOption | undefined {
  return categoriesFor(type).find((item) => item.label === label);
}
