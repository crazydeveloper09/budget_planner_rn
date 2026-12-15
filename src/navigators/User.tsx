import { useTranslation } from "../i18n/messages";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { View, StyleSheet } from "react-native";
import { useAccent } from "../contexts/ThemeContext";
import GoalDetailsScreen from "../screens/User/GoalDetails";
import DailyBudgetScreen from "../screens/User/DailyBudget";
import WalletHistoryScreen from "../screens/User/WalletHistory";
import RankingsScreen from "../screens/User/Rankings";
import MyShopsScreen from "../screens/User/MyShops";
import FamilyPlanScreen from "../screens/Family/Index";
import UserIndexScreen from "../screens/User/Index";
import LoansScreen, { EditLoanScreen, LoanDetailsScreen, NewLoanScreen } from "../screens/Loans/Index";
import { roundedScreenLayout } from "./RoundedScreen";
import { getStackScreenOptions } from "./stackOptions";

const Stack = createNativeStackNavigator();

const UserNavigator = () => {
  const t = useTranslation();
  const { accentFill } = useAccent();
  return (
    <View style={styles.root}>
      <Stack.Navigator screenLayout={roundedScreenLayout} screenOptions={getStackScreenOptions(accentFill)}>
        <Stack.Screen
          name="User Index"
          component={UserIndexScreen}
          options={{ headerTitle: t("Profil") }}
        />
        <Stack.Screen name="FamilyPlan" component={FamilyPlanScreen} options={{ headerTitle: t("Kalendarz i obowiązki") }} />
        <Stack.Screen name="MyShops" component={MyShopsScreen} options={{ headerTitle: t("Moje sklepy") }} />
        <Stack.Screen
          name="GoalDetails"
          component={GoalDetailsScreen}
          options={{ headerTitle: t("Plan osiągnięcia celu") }}
        />
        <Stack.Screen
          name="DailyBudget"
          component={DailyBudgetScreen}
          options={{ headerTitle: t("Cel i oszczędności") }}
        />
        <Stack.Screen
          name="WalletHistory"
          component={WalletHistoryScreen}
          options={{ headerTitle: t("Historia portfela") }}
        />
        <Stack.Screen
          name="Loans"
          component={LoansScreen}
          options={{ headerTitle: t("Kredyty i pożyczki") }}
        />
        <Stack.Screen
          name="NewLoan"
          component={NewLoanScreen}
          options={{ title: t("Nowe zobowiązanie") }}
        />
        <Stack.Screen
          name="EditLoan"
          component={EditLoanScreen}
          options={{ title: t("Edytuj zobowiązanie") }}
        />
        <Stack.Screen
          name="LoanDetails"
          component={LoanDetailsScreen}
          options={{ title: t("Harmonogram spłaty") }}
        />
        <Stack.Screen
          name="FamilyRankings"
          component={RankingsScreen}
          options={{ headerTitle: t("Ranking rodziny") }}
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

export default UserNavigator;
