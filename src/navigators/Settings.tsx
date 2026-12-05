import { useTranslation } from "../i18n/messages";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { View, StyleSheet } from "react-native";
import { useAccent } from "../contexts/ThemeContext";
import SettingsIndexScreen from "../screens/Settings/Index";
import FeedbackScreen from "../screens/Settings/Feedback";
import PrivacyScreen from "../screens/Settings/Privacy";
import { roundedScreenLayout } from "./RoundedScreen";
import { getStackScreenOptions } from "./stackOptions";

export type SettingsStackParams = {
  "Settings Index": undefined;
  Privacy: undefined;
  "Report Issue": undefined;
  "Suggest Improvement": undefined;
};

const Stack = createNativeStackNavigator<SettingsStackParams>();

const SettingsNavigator = () => {
  const t = useTranslation();
  const { accentFill } = useAccent();
  return (
    <View style={styles.root}>
      <Stack.Navigator screenLayout={roundedScreenLayout} screenOptions={getStackScreenOptions(accentFill)}>
        <Stack.Screen
          name="Settings Index"
          component={SettingsIndexScreen}
          options={{ headerTitle: t("Ustawienia") }}
        />
        <Stack.Screen
          name="Privacy"
          component={PrivacyScreen}
          options={{ headerTitle: t("Polityka prywatności") }}
        />
        <Stack.Screen name="Report Issue" component={FeedbackScreen} options={{ headerTitle: t("Zgłoś uwagę") }} />
        <Stack.Screen name="Suggest Improvement" component={FeedbackScreen} options={{ headerTitle: t("Pomysł na ulepszenie") }} />
      </Stack.Navigator>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

export default SettingsNavigator;
