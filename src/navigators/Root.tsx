import React, { useEffect, useState } from "react";
import { Platform, StatusBar, StyleSheet, View } from "react-native";
import { SafeAreaProvider, useSafeAreaFrame, useSafeAreaInsets } from "react-native-safe-area-context";
import * as SecureStore from "expo-secure-store";
import FamilyBackgroundSync from "../screens/Family/FamilyBackgroundSync";
import FamilyPlanScreen from "../screens/Family/Index";
import ChildJoin from "../screens/Family/ChildJoin";
import { useNavigation } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import * as SplashScreen from "expo-splash-screen";
import LoadingScreen from "../components/LoadingScreen";
import { useAuth } from "../contexts/AuthContext";
import { useAccent } from "../contexts/ThemeContext";
import { useProfile } from "../contexts/ProfileContext";
import AuthScreen from "../screens/Auth/Index";
import OnboardingScreen from "../screens/Onboarding/Index";
import MainNavigator from "./Main";

const Stack = createNativeStackNavigator();

function OnboardingRoute() {
  const navigation = useNavigation();
  return <OnboardingScreen onLoginPress={() => navigation.navigate("Auth" as never)}
    onChildJoin={() => navigation.navigate("FamilyChildJoin" as never)} />;
}

const RootNavigator = () => {
  const { accentFill, colors } = useAccent();
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  const { isReady: authReady } = useAuth();
  const { isReady, profile } = useProfile();
  const [childToken, setChildToken] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    void SecureStore.getItemAsync("family-child-session").then(setChildToken).catch(() => setChildToken(null));
  }, []);
  const booting = !authReady || !isReady || childToken === undefined;

  useEffect(() => {
    if (!booting) void SplashScreen.hideAsync().catch(() => undefined);
  }, [booting]);

  if (booting) {
    return <LoadingScreen />;
  }

  const navigator = (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        statusBarStyle: "light",
        statusBarBackgroundColor: accentFill,
        animation: "slide_from_right",
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      {childToken ? (
        <Stack.Screen name="FamilyChild" key="child">
          {() => <FamilyPlanScreen token={childToken} onExit={() => {
            void SecureStore.deleteItemAsync("family-child-session").then(() => setChildToken(null)).catch(() => undefined);
          }} />}
        </Stack.Screen>
      ) : profile ? (
        <>
          <Stack.Screen name="Main" component={MainNavigator} />
          <Stack.Screen name="Auth" component={AuthScreen} />
        </>
      ) : (
        <>
          <Stack.Screen name="Onboarding" component={OnboardingRoute} />
          <Stack.Screen name="FamilyChildJoin">
            {({ navigation }) => <ChildJoin onBack={() => navigation.goBack()} onJoin={async token => {
              await SecureStore.setItemAsync("family-child-session", token);
              setChildToken(token);
            }} />}
          </Stack.Screen>
          <Stack.Screen name="Auth" component={AuthScreen} />
        </>
      )}
    </Stack.Navigator>
  );

  const content = <>{!childToken && <FamilyBackgroundSync />}{navigator}</>;
  if (Platform.OS !== "android") return content;

  return (
    <View style={[styles.root, { backgroundColor: accentFill }]}>
      <StatusBar barStyle="light-content" />
      {/* Reserve real space outside native screens instead of overlaying their surfaces. */}
      <View style={{ height: insets.top, backgroundColor: accentFill }} />
      <SafeAreaProvider
        style={styles.root}
        initialMetrics={{
          frame: { ...frame, y: frame.y + insets.top, height: Math.max(0, frame.height - insets.top) },
          insets: { ...insets, top: 0 },
        }}
      >
        {content}
      </SafeAreaProvider>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
});

export default RootNavigator;

