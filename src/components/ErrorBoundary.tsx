import { useTranslation } from "../i18n/messages";
import { useAccent } from "../contexts/ThemeContext";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

type Props = {
  children: React.ReactNode;
};

type State = {
  error: Error | null;
};

function ErrorScreen({ error }: { error: Error }) {
  const t = useTranslation();
  const { accent, colors } = useAccent();
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: accent }]}>{t("Aplikacja napotkała błąd")}</Text>
      <ScrollView>
        <Text style={[styles.message, { color: colors.text }]}>{error.message}</Text>
        <Text style={[styles.stack, { color: colors.muted }]}>{error.stack}</Text>
      </ScrollView>
    </View>
  );
}

export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) return <ErrorScreen error={this.state.error} />;

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    paddingTop: 64,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 12,
  },
  message: {
    fontSize: 16,
    marginBottom: 12,
  },
  stack: {
    fontSize: 12,
  },
});
