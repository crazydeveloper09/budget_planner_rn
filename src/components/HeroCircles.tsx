import { useIsFocused } from "@react-navigation/native";
import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, useWindowDimensions } from "react-native";

const pathStops = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];

export default function HeroCircles() {
  const focused = useIsFocused();
  const { width } = useWindowDimensions();
  const [reduceMotion, setReduceMotion] = useState(true);
  const drift = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let awaitingPreference = true;
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", enabled => {
      awaitingPreference = false;
      setReduceMotion(enabled);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(enabled => {
      if (awaitingPreference) setReduceMotion(enabled);
    }).catch(() => {});
    return () => {
      awaitingPreference = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!focused || reduceMotion) return;
    const timing = {
      toValue: 1,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== "web",
      isInteraction: false,
    };
    const driftLoop = Animated.loop(Animated.timing(drift, { ...timing, duration: 36000 }));
    const pulseLoop = Animated.loop(Animated.timing(pulse, { ...timing, duration: 4800 }));
    driftLoop.start();
    pulseLoop.start();
    return () => {
      driftLoop.stop();
      pulseLoop.stop();
      drift.setValue(0);
      pulse.setValue(0);
    };
  }, [drift, focused, pulse, reduceMotion]);

  return (
    <>
      <Animated.View pointerEvents="none" style={[styles.circle, styles.large, {
        transform: [
          { translateX: drift.interpolate({ inputRange: pathStops, outputRange: [0, -0.1, -0.34, -0.58, -0.68, -0.58, -0.34, -0.1, 0].map(fraction => fraction * width) }) },
          { translateY: drift.interpolate({ inputRange: pathStops, outputRange: [0, 25, 37, 27, 0, -18, -26, -18, 0] }) },
          { scale: pulse.interpolate({ inputRange: pathStops, outputRange: [1, 1.23, 1.32, 1.23, 1, 0.8, 0.72, 0.8, 1] }) },
        ],
      }]} />
      <Animated.View pointerEvents="none" style={[styles.circle, styles.small, {
        transform: [
          { translateX: drift.interpolate({ inputRange: pathStops, outputRange: [0, 0.15, 0.4, 0.65, 0.74, 0.6, 0.34, 0.1, 0].map(fraction => fraction * width) }) },
          { translateY: drift.interpolate({ inputRange: pathStops, outputRange: [0, -34, -47, -35, -12, 8, 16, 9, 0] }) },
          { scale: pulse.interpolate({ inputRange: pathStops, outputRange: [1, 0.78, 0.69, 0.78, 1, 1.27, 1.38, 1.27, 1] }) },
        ],
      }]} />
    </>
  );
}

const styles = StyleSheet.create({
  circle: {
    position: "absolute",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 999,
  },
  large: {
    width: 220,
    height: 220,
    top: -70,
    right: -80,
  },
  small: {
    width: 120,
    height: 120,
    bottom: 10,
    left: -40,
  },
});
