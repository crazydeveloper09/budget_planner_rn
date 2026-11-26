import React, { useEffect } from "react";
import { ActivityIndicator, Image, StatusBar, StyleSheet, Text, View } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { useAccent } from "../contexts/ThemeContext";

export default function LoadingScreen() {
  const { accentFill, colors, isDark } = useAccent();
  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  return (
    <View style={[styles.root, { backgroundColor: isDark ? colors.background : accentFill }]}>
      <StatusBar barStyle="light-content" />
      <Image source={require("../../assets/icon.png")} style={styles.mark} resizeMode="contain" />
      <Text style={styles.title}>Budget</Text>
      <Text style={[styles.subtitle, { color: isDark ? colors.muted : "#ffffff" }]}>Planner</Text>
      <ActivityIndicator size="large" color={isDark ? colors.muted : "#ffffff"} style={styles.spinner} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  mark: {
    width: 168,
    height: 168,
    marginBottom: 8,
  },
  title: {
    fontFamily: "MontserratSemiBold",
    fontSize: 40,
    color: "#ffffff",
    letterSpacing: 0.4,
    lineHeight: 46,
  },
  subtitle: {
    fontFamily: "PoppinsRegular",
    fontSize: 28,
    marginTop: -2,
    marginBottom: 28,
  },
  spinner: {
    marginTop: 8,
  },
});
