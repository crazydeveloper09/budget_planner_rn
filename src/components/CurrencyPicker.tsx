import React, { useMemo } from "react";
import { useLanguage } from "../i18n/language";
import { useTranslation } from "../i18n/messages";
import FlagPicker from "./FlagPicker";

const currencies = [
  ["PLN", "🇵🇱"],
  ["EUR", "🇪🇺"],
  ["USD", "🇺🇸"],
  ["GBP", "🇬🇧"],
  ["ALL", "🇦🇱"],
  ["CHF", "🇨🇭"],
  ["CAD", "🇨🇦"],
  ["AUD", "🇦🇺"],
  ["CZK", "🇨🇿"],
  ["DKK", "🇩🇰"],
  ["HUF", "🇭🇺"],
  ["JPY", "🇯🇵"],
  ["NOK", "🇳🇴"],
  ["RON", "🇷🇴"],
  ["SEK", "🇸🇪"],
  ["TRY", "🇹🇷"],
  ["UAH", "🇺🇦"],
] as const;

export default function CurrencyPicker({ value, onChange, disabled }: {
  value: string;
  onChange: (currency: string) => void;
  disabled?: boolean;
}) {
  const { locale } = useLanguage();
  const t = useTranslation();
  const options = useMemo(() => {
    const names = typeof Intl.DisplayNames === "function"
      ? new Intl.DisplayNames(locale, { type: "currency" })
      : null;
    return currencies.map(([code, flag]) => {
      const name = names?.of(code);
      return { value: code, label: code, flag, detail: name === code ? undefined : name };
    });
  }, [locale]);

  return (
    <FlagPicker
      title={t("Waluta")}
      icon="cash-multiple"
      value={value}
      options={options}
      onChange={onChange}
      disabled={disabled}
    />
  );
}
