import { useTranslation } from "../i18n/messages";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { View, StyleSheet } from "react-native";
import { useAccent } from "../contexts/ThemeContext";
import ExpensesIndexScreen from "../screens/Expenses/Index";
import { roundedScreenLayout } from "./RoundedScreen";
import { getStackScreenOptions } from "./stackOptions";

const Stack = createNativeStackNavigator();

const ExpensesNavigator = () => {
  const t = useTranslation();
  const { accentFill } = useAccent();
  return (
    <View style={styles.root}>
      <Stack.Navigator screenLayout={roundedScreenLayout} screenOptions={getStackScreenOptions(accentFill)}>
        <Stack.Screen
          name="Expenses Index"
          component={ExpensesIndexScreen}
          options={{ headerTitle: t("Historia wydatków") }}
        />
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
