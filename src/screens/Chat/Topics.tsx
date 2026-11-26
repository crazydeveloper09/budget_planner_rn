import type { AppColors } from "../../helpers/colors";
import { useTranslation } from "../../i18n/messages";
import React, { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useChat } from "../../contexts/ChatContext";
import { useProfile } from "../../contexts/ProfileContext";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import { defaultChatTopics } from "../../db/chat";
import type { ChatStackParams } from "../../navigators/Chat";

const TopicsScreen: React.FC<NativeStackScreenProps<ChatStackParams, "ChatTopics">> = ({ navigation }) => {
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { accent, surfaces, accentFill } = useAccent();
  const { topics, messages, addTopic } = useChat();
  const { profile } = useProfile();
  const defaults = defaultChatTopics(profile?.accountType ?? "family");
  const [title, setTitle] = useState("");
  const [formOpen, setFormOpen] = useState(false);

  const lastPreview = (topicId: string) => {
    const last = [...messages].reverse().find((item) => item.topicId === topicId);
    if (!last) return t("Jeszcze cisza. Napisz pierwsze zdanie.");
    if (last.plan) {
      const kind = t(last.plan.type === "expense" ? "Zaplanowany wydatek" : "Zaplanowany wpływ");
      return `${kind} · ${t(last.plan.category)}`;
    }
    return last.body;
  };

  const onAdd = async () => {
    const created = await addTopic(title);
    if (!created) {
      Alert.alert(t("Nazwa tematu"), t("Podaj przynajmniej dwa znaki."));
      return;
    }
    setTitle("");
    setFormOpen(false);
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <Text style={styles.deck}>{t("Rozmowy w wątkach. Z czatu od razu wrzucisz wydatek albo wpływ do budżetu.")}</Text>
      {topics.map((topic) => (
        <Pressable
          key={topic.id}
          onPress={() =>
            navigation.navigate("ChatThread", { topicId: topic.id, title: topic.title })
          }
          style={[styles.card, { backgroundColor: surfaces.surface }]}
        >
          <View style={[styles.icon, { backgroundColor: accentFill }]}>
            <MaterialCommunityIcons name="pound" size={20} color="#fff" />
          </View>
          <View style={styles.copy}>
            <Text style={styles.title}>
              {defaults.some(item => item.id === topic.id && item.title === topic.title) ? t(topic.title) : topic.title}
            </Text>
            <Text style={styles.preview} numberOfLines={2}>
              {lastPreview(topic.id)}
            </Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={22} color={accent} />
        </Pressable>
      ))}

      {formOpen ? (
        <View style={styles.form}>
          <TextInput
            mode="outlined"
            label={t("Nowy temat")}
            value={title}
            onChangeText={setTitle}
            style={styles.input}
            outlineColor={surfaces.border}
            activeOutlineColor={accent}
          />
          <Pressable onPress={() => void onAdd()} style={[styles.addBtn, { backgroundColor: accentFill }]}>
            <Text style={styles.addBtnText}>{t("Dodaj temat")}</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable onPress={() => setFormOpen(true)} style={styles.newLink}>
          <MaterialCommunityIcons name="plus" size={18} color={accent} />
          <Text style={[styles.newLinkText, { color: accent }]}>{t("Nowy temat")}</Text>
        </Pressable>
      )}
    </ScrollView>
    </KeyboardAvoidingView>
  );
};

const createStyles = (colors: AppColors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingBottom: 120 },
  deck: {
    fontFamily: "PoppinsRegular",
    fontSize: 14,
    color: colors.muted,
    lineHeight: 20,
    marginBottom: 16,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
    gap: 12,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1 },
  title: {
    fontFamily: "MontserratSemiBold",
    fontSize: 16,
    color: colors.text,
  },
  preview: {
    fontFamily: "PoppinsRegular",
    fontSize: 13,
    color: colors.muted,
    marginTop: 2,
  },
  newLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
  },
  newLinkText: {
    fontFamily: "MontserratSemiBold",
    fontSize: 15,
  },
  form: { marginTop: 8 },
  input: { marginBottom: 10, backgroundColor: colors.input },
  addBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  addBtnText: {
    fontFamily: "MontserratSemiBold",
    color: "#fff",
    fontSize: 15,
  },
});

export default TopicsScreen;
