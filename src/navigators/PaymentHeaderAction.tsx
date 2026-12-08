import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { AppState } from "react-native";
import { useTranslation } from "../i18n/messages";
import { androidPayments, listPaymentDrafts, onPaymentInboxChange } from "../payments/inbox";
import HeaderAction from "./HeaderAction";

export default function PaymentHeaderAction({ onPress }: { onPress: () => void }) {
  const t = useTranslation();
  const [count, setCount] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    const refresh = () => {
      void listPaymentDrafts().then(drafts => {
        if (active) setCount(drafts.length);
      }).catch(() => undefined);
    };
    refresh();
    const unsubscribe = onPaymentInboxChange(refresh);
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") refresh();
    });
    const timer = androidPayments ? setInterval(() => {
      if (AppState.currentState === "active") refresh();
    }, 4000) : undefined;
    return () => {
      active = false;
      unsubscribe();
      subscription.remove();
      clearInterval(timer);
    };
  }, []));

  return <HeaderAction icon="credit-card-outline" label={t("Import płatności")} count={count} onPress={onPress} />;
}
