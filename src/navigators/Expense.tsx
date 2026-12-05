import { useTranslation } from "../i18n/messages";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { View, StyleSheet } from "react-native";
import { useAccent } from "../contexts/ThemeContext";
import HeaderAction from "./HeaderAction";
import ShoppingScreen, { ShoppingRoute } from "../screens/Shopping/Index";
import ExpensesIndexScreen from "../screens/Expenses/Index";
import { roundedScreenLayout } from "./RoundedScreen";
import { getStackScreenOptions } from "./stackOptions";

const Stack = createNativeStackNavigator<{ "Expenses Index": undefined; "Shopping Lists": ShoppingRoute }>();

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
            headerRight: () => <HeaderAction icon="cart-outline"
              label={t("Listy zakupów")} onPress={() => navigation.navigate("Shopping Lists")} />,
          })}
        />
        <Stack.Screen name="Shopping Lists" component={ShoppingScreen}
          options={{ headerTitle: t("Listy zakupów") }} />
      </Stack.Navigator>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

export default ExpensesNavigator;
