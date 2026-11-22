import { useMemo } from "react";
import { useProfile } from "../contexts/ProfileContext";
import { useLanguage } from "../i18n/language";

export function useMoney(currencyOverride?: string) {
  const { profile } = useProfile();
  const { locale } = useLanguage();
  const selected = currencyOverride ?? profile?.currency;
  const currency = selected && /^[A-Z]{3}$/.test(selected) ? selected : "PLN";
  return useMemo(() => {
    const formatter = new Intl.NumberFormat(locale, {
      style: "currency", currency, maximumFractionDigits: 2,
    });
    return { currency, formatMoney: formatter.format };
  }, [locale, currency]);
}
