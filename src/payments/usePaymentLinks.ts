import { useEffect, useRef } from "react";
import Constants from "expo-constants";
import { Alert, Linking, Platform } from "react-native";
import { useTranslation } from "../i18n/messages";
import { parseApplePayment } from "./draft";
import { enqueueLocalPayment } from "./inbox";

export function usePaymentLinks(openInbox: () => void) {
  const t = useTranslation();
  const translate = useRef(t);
  translate.current = t;
  const open = useRef(openInbox);
  open.current = openInbox;
  const last = useRef<{ url: string; time: number } | undefined>(undefined);

  useEffect(() => {
    if (Platform.OS !== "ios" && Platform.OS !== "android") return;
    const scheme = Constants.expoConfig?.scheme ?? "budgetplanner";
    if (typeof scheme !== "string") return;
    const receive = (url: string) => {
      if (Platform.OS === "android") {
        if (url === `${scheme}://payment-inbox`) open.current();
        return;
      }
      const time = Date.now();
      if (!url.startsWith(`${scheme}://payment?`)) return;
      if (last.current?.url === url && time - last.current.time < 3000) return;
      const draft = parseApplePayment(url, scheme, time);
      if (!draft) {
        Alert.alert(translate.current("Link płatności ma nieprawidłową kwotę lub walutę."));
        return;
      }
      last.current = { url, time };
      void enqueueLocalPayment(draft).then(() => open.current()).catch(() => {
        last.current = undefined;
        Alert.alert(translate.current("Nie udało się zapisać"));
      });
    };
    const listener = Linking.addEventListener("url", ({ url }) => receive(url));
    void Linking.getInitialURL().then(url => {
      if (url) receive(url);
    }).catch(() => undefined);
    return () => listener.remove();
  }, []);
}
