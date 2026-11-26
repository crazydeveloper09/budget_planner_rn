import type { AppColors } from "../../helpers/colors";
import { useLanguage } from "../../i18n/language";
import { useTranslation } from "../../i18n/messages";
import { defaultChatTopics } from "../../db/chat";
import { useKeyboardVisible } from "../../helpers/useKeyboardVisible";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBudgetGuard } from "../../components/useBudgetGuard";
import { useFocusEffect } from "@react-navigation/native";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useHeaderHeight } from "@react-navigation/elements";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import DateTimePickerModal from "react-native-modal-datetime-picker";
import CategoryPicker from "../../components/CategoryPicker";
import OwnerPicker from "../../components/OwnerPicker";
import { useChat } from "../../contexts/ChatContext";
import { useFinance } from "../../contexts/FinanceContext";
import { useProfile } from "../../contexts/ProfileContext";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import { ChatPlan, TransactionType } from "../../db/interfaces";
import { parsePickedDate, toIsoDate } from "../../helpers/dates";
import { parseAmount } from "../../helpers/money";
import { useMoney } from "../../helpers/useMoney";
import { remainingAfterDay } from "../../helpers/wallet";
import { ownerLabel } from "../../helpers/owners";
import { setActiveChatTopic } from "../../notifications/chatPush";
import type { ChatStackParams } from "../../navigators/Chat";

type Props = NativeStackScreenProps<ChatStackParams, "ChatThread">;

function formatDay(iso: string, locale: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

const ThreadScreen: React.FC<Props> = ({ route, navigation }) => {
  const styles = useThemeStyles(createStyles);
  const { locale } = useLanguage();
  const t = useTranslation();
  const { formatMoney } = useMoney();
  const { topicId, title } = route.params;
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  const { accent, surfaces, colors, accentFill, isDark } = useAccent();
  const { confirmIfOverBudget, budgetGuardModal } = useBudgetGuard();
  const { members, profile } = useProfile();
  const { entries } = useFinance();
  const { messages, sendMessage, sendPlan } = useChat();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [draft, setDraft] = useState("");
  const [planType, setPlanType] = useState<TransactionType | null>(null);
  const [planName, setPlanName] = useState("");
  const [planCategory, setPlanCategory] = useState("");
  const [planAmount, setPlanAmount] = useState("");
  const [planDate, setPlanDate] = useState(toIsoDate(new Date()));
  const [planMemberId, setPlanMemberId] = useState<number | null>(null);
  const [planPayerId, setPlanPayerId] = useState<number | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const showOwner = profile?.accountType === "family" || profile?.accountType === "business";
  const thread = useMemo(
    () => messages.filter((item) => item.topicId === topicId),
    [messages, topicId]
  );

  useEffect(() => {
    const builtIn = defaultChatTopics(profile?.accountType ?? "family")
      .some(item => item.id === topicId && item.title === title);
    navigation.setOptions({ headerTitle: builtIn ? t(title) : title });
  }, [navigation, profile?.accountType, t, title, topicId]);

  useFocusEffect(React.useCallback(() => {
    setActiveChatTopic(topicId);
    return () => setActiveChatTopic(null);
  }, [topicId]));

  useEffect(() => {
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(t);
  }, [thread.length]);

  const resetPlan = () => {
    setPlanType(null);
    setPlanName("");
    setPlanCategory("");
    setPlanAmount("");
    setPlanDate(toIsoDate(new Date()));
    setPlanMemberId(null);
    setPlanPayerId(null);
    setDateOpen(false);
  };

  const onSendText = async () => {
    await sendMessage(topicId, draft);
    setDraft("");
  };

  const isFamilyPlan = profile?.accountType === "family";
  const planWalletMember = planType === "expense" ? planPayerId : planMemberId;
  const needsPlanWalletMember = isFamilyPlan && !members.some(member => member.id === planWalletMember);
  const onSendPlan = async () => {
    if (needsPlanWalletMember) return;
    const amount = parseAmount(planAmount);
    if (!planType || !planCategory || amount === null) {
      Alert.alert(t("Uzupełnij plan"), t("Kategoria i kwota są potrzebne."));
      return;
    }
    const ok = await confirmIfOverBudget({
      title: planName.trim() || t(planCategory),
      category: planCategory,
      date: planDate,
      onReschedule: setPlanDate,
      remaining: remainingAfterDay(profile, entries, planDate),
      amount,
      isExpense: planType === "expense",
    });
    if (!ok) return;
    const plan: ChatPlan = {
      type: planType,
      name: planName.trim(),
      category: planCategory,
      amount,
      date: planDate,
      memberId: planMemberId,
      payerMemberId: isFamilyPlan && planType === "expense" ? planPayerId : null,
      ownerName: showOwner ? ownerLabel(planMemberId, members) : undefined,
    };
    await sendPlan(topicId, plan);
    resetPlan();
  };

  return (
    <KeyboardAvoidingView
      style={[styles.root, { marginBottom: keyboardVisible ? 0 : Math.max(insets.bottom, 8) + 80 }]}
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.thread}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {thread.length === 0 ? (
          <Text style={styles.empty}>{t("Pusto. Napisz coś albo zaplanuj kwotę, zanim ktoś zdąży wydać.")}</Text>
        ) : (
          thread.map((item) => (
            <View key={item.id} style={[styles.bubble, { backgroundColor: surfaces.surface }]}>
              <Text style={styles.author}>{item.authorName === "Ktoś z domu" ? t("Ktoś z domu") : item.authorName}</Text>
              {item.plan ? (
                <View style={[styles.planCard, { borderColor: accent }]}>
                  <Text style={[styles.planKicker, { color: accent }]}>
                    {t(item.plan.type === "expense" ? "Zaplanowany wydatek" : "Zaplanowany wpływ")}
                  </Text>
                  <Text style={styles.planTitle}>{item.plan.name || t(item.plan.category)}</Text>
                  <Text style={styles.planMeta}>
                    {t(item.plan.category)} · {formatDay(item.plan.date, locale)} · {formatMoney(item.plan.amount)}
                  </Text>
                  {item.plan.ownerName || showOwner ? (
                    <Text style={styles.planMeta}>
                      {t("Kto: {name}", {
                        name: item.plan.ownerName === "Wspólny" || (!item.plan.ownerName && !item.plan.memberId)
                          ? t("Wspólny")
                          : item.plan.ownerName || ownerLabel(item.plan.memberId, members, t("Wspólny")),
                      })}
                    </Text>
                  ) : null}
                </View>
              ) : (
                <Text style={styles.body}>{item.body}</Text>
              )}
            </View>
          ))
        )}
      </ScrollView>

      {planType ? (
        <View style={[styles.planForm, { backgroundColor: colors.background }]}>
          <View style={styles.planHead}>
            <Text style={styles.planFormTitle}>
              {t(planType === "expense" ? "Zaplanuj wydatek" : "Zaplanuj wpływ")}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t("Zamknij")} onPress={resetPlan} hitSlop={8}>
              <MaterialCommunityIcons name="close" size={20} color={colors.muted} />
            </Pressable>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
            style={styles.planScroll}
            contentContainerStyle={styles.planScrollContent}
          >
            {showOwner ? (
              <>
                <OwnerPicker members={members} value={planMemberId} onChange={setPlanMemberId} purpose={isFamilyPlan && planType === "income" ? "income" : "owner"} />
                {isFamilyPlan && planType === "expense" ? (
                  <OwnerPicker members={members} value={planPayerId} onChange={setPlanPayerId} purpose="payer" />
                ) : null}
              </>
            ) : null}
            <Text style={styles.fieldLabel}>{t("Data")}</Text>
            <Pressable
              onPress={() => setDateOpen(true)}
              style={[styles.dateBtn, { borderColor: surfaces.border, backgroundColor: surfaces.surface }]}
            >
              <MaterialCommunityIcons name="calendar" size={18} color={accent} />
              <Text style={styles.dateBtnText}>{formatDay(planDate, locale)}</Text>
            </Pressable>
            <TextInput
              mode="outlined"
              label={t("Kwota")}
              value={planAmount}
              onChangeText={setPlanAmount}
              keyboardType="decimal-pad"
              style={styles.field}
              outlineColor={surfaces.border}
              activeOutlineColor={accent}
            />
            <TextInput
              mode="outlined"
              label={t("Nazwa (opcjonalnie)")}
              value={planName}
              onChangeText={setPlanName}
              style={styles.field}
              outlineColor={surfaces.border}
              activeOutlineColor={accent}
            />
            <CategoryPicker type={planType} value={planCategory} onChange={setPlanCategory} />
            <Pressable disabled={needsPlanWalletMember} onPress={() => void onSendPlan()} style={[styles.sendPlan, { backgroundColor: accentFill, opacity: needsPlanWalletMember ? 0.45 : 1 }]}>
              <Text style={styles.sendPlanText}>{t("Wrzuć do budżetu i na czat")}</Text>
            </Pressable>
          </ScrollView>
          <DateTimePickerModal themeVariant={isDark ? "dark" : "light"}
            isVisible={dateOpen}
            mode="date"
            date={parsePickedDate(planDate)}
            onConfirm={(picked) => {
              setPlanDate(toIsoDate(picked));
              setDateOpen(false);
            }}
            onCancel={() => setDateOpen(false)}
            locale={locale} confirmTextIOS={t("Wybierz")}
            cancelTextIOS={t("Anuluj")}
          />
        </View>
      ) : (
        <View style={styles.composer}>
          <View style={styles.planActions}>
            <Pressable onPress={() => setPlanType("expense")} style={styles.planChip}>
              <MaterialCommunityIcons name="minus-circle-outline" size={16} color={accent} />
              <Text style={[styles.planChipText, { color: accent }]}>{t("Wydatek")}</Text>
            </Pressable>
            <Pressable onPress={() => setPlanType("income")} style={styles.planChip}>
              <MaterialCommunityIcons name="plus-circle-outline" size={16} color={accent} />
              <Text style={[styles.planChipText, { color: accent }]}>{t("Wpływ")}</Text>
            </Pressable>
          </View>
          <View style={styles.row}>
            <TextInput
              mode="outlined"
              placeholder={t("Napisz do wątku…")}
              value={draft}
              onChangeText={setDraft}
              style={styles.draft}
              outlineColor={surfaces.border}
              activeOutlineColor={accent}
              dense
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("Wyślij wiadomość")}
              onPress={() => void onSendText()}
              disabled={!draft.trim()}
              style={[styles.send, { backgroundColor: accentFill, opacity: draft.trim() ? 1 : 0.5 }]}
            >
              <MaterialCommunityIcons name="send" size={18} color="#fff" />
            </Pressable>
          </View>
        </View>
      )}
    {budgetGuardModal}
    </KeyboardAvoidingView>
  );
};

const createStyles = (colors: AppColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  thread: { padding: 16, paddingBottom: 24, gap: 10, flexGrow: 1 },
  empty: {
    fontFamily: "PoppinsRegular",
    fontSize: 14,
    color: colors.muted,
    lineHeight: 20,
  },
  bubble: {
    borderRadius: 16,
    padding: 12,
  },
  author: {
    fontFamily: "MontserratSemiBold",
    fontSize: 12,
    color: colors.muted,
    marginBottom: 4,
  },
  body: {
    fontFamily: "PoppinsRegular",
    fontSize: 15,
    color: colors.text,
  },
  planCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
  },
  planKicker: {
    fontFamily: "MontserratSemiBold",
    fontSize: 11,
    letterSpacing: 0.3,
  },
  planTitle: {
    fontFamily: "MontserratSemiBold",
    fontSize: 16,
    color: colors.text,
    marginTop: 4,
  },
  planMeta: {
    fontFamily: "PoppinsRegular",
    fontSize: 13,
    color: colors.muted,
    marginTop: 2,
  },
  composer: {
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    backgroundColor: colors.background,
  },
  planActions: { flexDirection: "row", gap: 10, marginBottom: 8 },
  planChip: { flexDirection: "row", alignItems: "center", gap: 4 },
  planChipText: { fontFamily: "MontserratSemiBold", fontSize: 13 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  draft: { flex: 1, backgroundColor: colors.input },
  send: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  planForm: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    maxHeight: "58%",
  },
  planHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  planFormTitle: {
    fontFamily: "MontserratSemiBold",
    fontSize: 16,
    color: colors.text,
  },
  planScroll: { maxHeight: 420 },
  planScrollContent: { paddingHorizontal: 14, paddingBottom: 18 },
  fieldLabel: {
    fontFamily: "MontserratSemiBold",
    fontSize: 13,
    color: colors.muted,
    marginTop: 10,
    marginBottom: 6,
  },
  dateBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  dateBtnText: {
    fontFamily: "PoppinsRegular",
    fontSize: 15,
    color: colors.text,
  },
  field: { marginTop: 8, backgroundColor: colors.input },
  sendPlan: {
    marginTop: 12,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  sendPlanText: {
    fontFamily: "MontserratSemiBold",
    color: "#fff",
    fontSize: 15,
  },
});

export default ThreadScreen;
