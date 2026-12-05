import { getApiBaseUrl } from "../api/config";
import type { Language } from "../i18n/language";

export const BUY_ME_A_COFFEE_URL = "https://buymeacoffee.com/maciejsolutions";
export const CREATOR_NAME = "Maciej Solutions";

export function privacyPolicyUrl(language?: Language) {
  const url = `${getApiBaseUrl()}/privacy`;
  return language ? `${url}?lang=${encodeURIComponent(language)}` : url;
}
