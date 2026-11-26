import { useLanguage } from "../i18n/language";
import { useEffect } from "react";
import { AppState } from "react-native";
import { useAuth } from "../contexts/AuthContext";
import { sessionSignal } from "../api/client";
import { useProfile } from "../contexts/ProfileContext";
import {
  configureChatNotificationHandler,
  listenForChatNotificationResponse,
  registerChatPushToken,
} from "./chatPush";

export default function ChatPushListener() {
  const { language } = useLanguage();
  const { isReady: authReady, user, household } = useAuth();
  const { isReady } = useProfile();
  const appReady = authReady && isReady;

  useEffect(() => {
    void configureChatNotificationHandler();
  }, []);

  useEffect(() => {
    if (!appReady || !user?.id || !household?.id) return;
    const signal = sessionSignal();
    let cancelled = false;
    let registering = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const register = async () => {
      if (cancelled || registering || signal.aborted) return;
      registering = true;
      clearTimeout(retry);
      try {
        await registerChatPushToken(language, signal);
      } catch {
        if (!cancelled) retry = setTimeout(() => void register(), 30000);
      } finally {
        registering = false;
      }
    };
    void register();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void register();
    });
    return () => {
      cancelled = true;
      clearTimeout(retry);
      sub.remove();
    };
  }, [appReady, user?.id, household?.id, language]);

  useEffect(() => {
    if (!appReady) return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    void listenForChatNotificationResponse(household?.id).then((stop) => {
      if (cancelled) stop();
      else unsubscribe = stop;
    });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [appReady, household?.id]);

  return null;
}
