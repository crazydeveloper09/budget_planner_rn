import { useTranslation } from "../i18n/messages";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { View, StyleSheet } from "react-native";
import { useAccent } from "../contexts/ThemeContext";
import TopicsScreen from "../screens/Chat/Topics";
import ThreadScreen from "../screens/Chat/Thread";
import { roundedScreenLayout } from "./RoundedScreen";
import { getStackScreenOptions } from "./stackOptions";

export type ChatStackParams = {
  ChatTopics: undefined;
  ChatThread: { topicId: string; title: string };
};

const Stack = createNativeStackNavigator<ChatStackParams>();

const ChatNavigator = () => {
  const t = useTranslation();
  const { accentFill } = useAccent();
  return (
    <View style={styles.root}>
      <Stack.Navigator screenLayout={roundedScreenLayout} screenOptions={getStackScreenOptions(accentFill)}>
        <Stack.Screen
          name="ChatTopics"
          component={TopicsScreen}
          options={{ headerTitle: t("Czat") }}
        />
        <Stack.Screen
          name="ChatThread"
          component={ThreadScreen}
          options={{ headerTitle: t("Temat") }}
        />
      </Stack.Navigator>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
});

export default ChatNavigator;
