import { hasTranslation, type Translator } from "../i18n/messages";
import axios from "axios";
import { getApiBaseUrl } from "./config";

export const api = axios.create({
  baseURL: getApiBaseUrl(),
  timeout: 12000,
});

let sessionController = new AbortController();

export function sessionSignal() {
  return sessionController.signal;
}

export function setAccessToken(token: string | null) {
  sessionController.abort();
  sessionController = new AbortController();
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common.Authorization;
  }
}

export function apiErrorMessage(error: unknown, fallback: string, t: Translator) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.error;
    if (typeof message === "string" && hasTranslation(message)) return t(message);
    if (!error.response) return t("Brak połączenia z serwerem.");
  }
  return fallback;
}
