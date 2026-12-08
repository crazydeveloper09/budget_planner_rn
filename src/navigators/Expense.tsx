import PaymentHeaderAction from "./PaymentHeaderAction";
import { useTranslation } from "../i18n/messages";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Platform, View, StyleSheet } from "react-native";
import { useAccent } from "../contexts/ThemeContext";
import HeaderAction from "./HeaderAction";
import ShoppingScreen, { ShoppingRoute } from "../screens/Shopping/Index";
import ExpensesIndexScreen from "../screens/Expenses/Index";
import PaymentInbox from "../screens/Expenses/PaymentInbox";
import type { PaymentDraft } from "../payments/draft";
import { roundedScreenLayout } from "./RoundedScreen";
import { getStackScreenOptions } from "./stackOptions";

export type ExpensesStackParams = {
  "Expenses Index": { paymentDraft?: PaymentDraft; paymentProfileId?: number } | undefined;
  "Shopping Lists": ShoppingRoute;
  "Payment Inbox": undefined;
};

const Stack = createNativeStackNavigator<ExpensesStackParams>();

const ExpensesNavigator = () => {
  const t = useTranslation();
  const { accentFill } = useAccent();
  return (
    <View style={styles.root}>
      <Stack.Navigator screenLayout={roundedScreenLayout} screenOptions={getStackScreenOptions(accentFill)}>
        <Stack.Screen
          name="Expenses Index"
          component={ExpensesIndexScreen}
          options={({ navigation }) => ({
            headerTitle: t("Historia wydatków"),
            headerRight: () => (
              <View style={styles.headerActions}>
                {Platform.OS !== "web" && <PaymentHeaderAction onPress={() => navigation.navigate("Payment Inbox")} />}
                <HeaderAction icon="cart-outline" label={t("Listy zakupów")} onPress={() => navigation.navigate("Shopping Lists")} />
              </View>
            ),
          })}
        />
        <Stack.Screen name="Payment Inbox" component={PaymentInbox} options={{ headerTitle: t("Import płatności") }} />
        <Stack.Screen name="Shopping Lists" component={ShoppingScreen}
          options={{ headerTitle: t("Listy zakupów") }} />
      </Stack.Navigator>
    </View>
  );
};

const styles = StyleSheet.create({
  headerActions: { flexDirection: "row", alignItems: "center", gap: 4 },
  root: {
    flex: 1,
  },
});

export default ExpensesNavigator;
