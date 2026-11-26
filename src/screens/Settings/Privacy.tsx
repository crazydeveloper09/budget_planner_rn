import type { AppColors } from "../../helpers/colors";
import { useLanguage } from "../../i18n/language";
import React from "react";
import { Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import { getPrivacyPolicy } from "../../helpers/privacyPolicy";
import { privacyPolicyUrl } from "../../helpers/support";

const PrivacyScreen: React.FC = () => {
  const styles = useThemeStyles(createStyles);
  const { language } = useLanguage();
  const policy = getPrivacyPolicy(language);
  const { accent } = useAccent();

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{policy.title}</Text>
      <Text style={styles.updated}>{policy.updatedLabel}: {policy.updatedAt}</Text>
      <Text style={styles.body}>{policy.intro}</Text>
      {policy.sections.map((section) => (
        <View key={section.title} style={styles.block}>
          <Text style={styles.heading}>{section.title}</Text>
          {section.paragraphs.map((paragraph) => (
            <Text key={paragraph} style={styles.body}>
              {paragraph}
            </Text>
          ))}
        </View>
      ))}
      <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(privacyPolicyUrl(language))}>
        <Text style={[styles.link, { color: accent }]}>{policy.webLabel}</Text>
      </Pressable>
    </ScrollView>
  );
};

const createStyles = (colors: AppColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 20,
    paddingBottom: 48,
  },
  title: {
    fontFamily: "MontserratSemiBold",
    fontSize: 24,
    color: colors.text,
  },
  updated: {
    fontFamily: "PoppinsRegular",
    fontSize: 13,
    color: colors.muted,
    marginTop: 8,
    marginBottom: 16,
  },
  block: {
    marginBottom: 18,
  },
  heading: {
    fontFamily: "MontserratSemiBold",
    fontSize: 16,
    color: colors.text,
    marginBottom: 8,
  },
  body: {
    fontFamily: "PoppinsRegular",
    fontSize: 14,
    color: colors.secondary,
    lineHeight: 22,
    marginBottom: 8,
  },
  link: {
    fontFamily: "MontserratSemiBold",
    fontSize: 15,
    marginTop: 8,
  },
});

export default PrivacyScreen;
