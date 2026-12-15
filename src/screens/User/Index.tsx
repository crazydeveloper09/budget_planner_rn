import type { AppColors } from "../../helpers/colors";
import { useLanguage } from "../../i18n/language";
import { useTranslation } from "../../i18n/messages";
import React, { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from "react-native";
import { Button, Text, TextInput } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import GoalsEditor from "../../components/GoalsEditor";
import PeopleEditor from "../../components/PeopleEditor";
import RecurringEntriesEditor from "../../components/RecurringEntriesEditor";
import { apiErrorMessage, useAuth } from "../../contexts/AuthContext";
import { useFinance } from "../../contexts/FinanceContext";
import { useProfile } from "../../contexts/ProfileContext";
import { getAccountTypeConfig } from "../../helpers/accountTypes";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import { allocateGoalSavings } from "../../helpers/goalAllocation";
import { dailyLimitAmount } from "../../helpers/dailyLeftover";
import { parseAmount } from "../../helpers/money";
import { useMoney } from "../../helpers/useMoney";
import { currentMemberWallet, currentWallet } from "../../helpers/wallet";

const UserIndexScreen: React.FC = () => {
  const styles = useThemeStyles(createStyles);
  const { locale } = useLanguage();
  const t = useTranslation();
  const { formatMoney } = useMoney();
  const navigation = useNavigation();
  const { accent, surfaces, colors, accentFill } = useAccent();
  const {
    profile,
    members,
    goals,
    addMember,
    setMemberDailySaldo,
    setMemberWalletBalance,
    removeMember,
    canAdmin,
    setWalletBalance,
    setProfileName,
    addGoal,
    updateGoal,
    removeGoal,
  } = useProfile();
  const { entries, confirmPayment, addEntry, updateEntry, removeEntry } = useFinance();
  const [walletDraft, setWalletDraft] = useState("");
  const [walletEditing, setWalletEditing] = useState(false);
  const [walletSaving, setWalletSaving] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [nameEditing, setNameEditing] = useState(false);
  const wallet = currentWallet(profile, entries);
  const { user, household, familyPeople, pushBudget, invitePerson } = useAuth();
  const account = profile ? getAccountTypeConfig(profile.accountType) : null;
  const canManagePeople = profile?.accountType === "family" || profile?.accountType === "business";
  const isFamily = profile?.accountType === "family";
  const showWalletForm = !isFamily && canAdmin && (wallet == null || walletEditing);
  const parsedWalletDraft = parseAmount(walletDraft);
  const goalAllocations = allocateGoalSavings(goals, entries, dailyLimitAmount(profile, members));
  const loggedAs =
    user?.role === "member" ? user.familyMemberName || user.displayName : null;
  const recurringExpenses = entries.filter((entry) => entry.regular && entry.type === "expense");
  const recurringIncomes = entries.filter((entry) => entry.regular && entry.type === "income");

  const invite = async (name: string) => {
    if (!household) {
      Alert.alert(
        t("Konto w chmurze"),
        isFamily
          ? t("Najpierw zaloguj konto główne w ustawieniach, potem zaproś członka rodziny.")
          : t("Najpierw zaloguj konto główne w ustawieniach, potem zaproś pracownika.")
      );
      return;
    }
    try {
      await pushBudget();
      const result = await invitePerson(name);
      const budgetName = profile?.name ?? t(isFamily ? "Konto rodzinne" : "Konto firmowe");
      const message = [
        t("Cześć {name}!", { name }),
        t("Dołącz do budżetu „{name}” w aplikacji Budget Planner.", { name: budgetName }),
        `${t("Przy rejestracji (Nowe konto) wpisz kod zaproszenia:")}\n${result.inviteCode}`,
        t("Ten kod służy też do odszyfrowania budżetu. Nie udostępniaj go publicznie."),
        t("Następnie włącz weryfikację dwustopniową."),
      ].join("\n\n");
      try {
        await Share.share({
          title: t("Zaproszenie do budżetu „{name}”", { name: budgetName }),
          message,
        });
      } catch {
        // zamknięcie arkusza udostępniania nie jest błędem zaproszenia
      }
    } catch (error) {
      Alert.alert(t("Nie udało się zaprosić"), apiErrorMessage(error, t("Spróbuj ponownie."), t));
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <View style={styles.nameRow}>
        <Text style={styles.name}>{profile?.name ?? "Profil"}</Text>
        {canAdmin ? (
          <Pressable
            onPress={() => {
              setNameEditing((open) => !open);
              setNameDraft(profile?.name ?? "");
            }}
            hitSlop={8}
          >
            <MaterialCommunityIcons
              name={nameEditing ? "close" : "pencil-outline"}
              size={22}
              color={accent}
            />
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.meta}>{account ? t(account.title) : null}</Text>
      {nameEditing && canAdmin ? (
        <View style={styles.nameForm}>
          <TextInput
            mode="outlined"
            label={t(account?.nameLabel ?? "Nazwa")}
            placeholder={account ? t(account.namePlaceholder) : undefined}
            value={nameDraft}
            onChangeText={setNameDraft}
            style={styles.walletInput}
            outlineColor={colors.outline}
            activeOutlineColor={accent}
          />
          <Button
            mode="contained"
            buttonColor={accentFill}
            textColor="#fff"
            disabled={!nameDraft.trim()}
            onPress={() => {
              void setProfileName(nameDraft).then(() => setNameEditing(false));
            }}
            style={styles.walletSave}
          >
            {t("Zapisz")}
          </Button>
        </View>
      ) : null}
      {loggedAs ? <Text style={styles.loggedAs}>{t("Zalogowany jako")}{" "}{loggedAs}</Text> : null}

      <View style={[styles.walletCard, { backgroundColor: surfaces.surface }]}>
        <View style={styles.walletHead}>
          <Text style={styles.walletLabel}>{t("Stan portfela")}</Text>
          <View style={styles.walletActions}>
          <Pressable accessibilityRole="button" accessibilityLabel={t("Historia portfela")} style={styles.walletIconButton} onPress={() => navigation.navigate("WalletHistory" as never)}><MaterialCommunityIcons name="history" size={22} color={accent} /></Pressable>
          {!isFamily && canAdmin && wallet != null ? (
            <Pressable
              onPress={() => setWalletEditing((open) => !open)}
              accessibilityRole="button"
              accessibilityLabel={walletEditing ? t("Zamknij edycję stanu konta") : t("Edytuj stan konta")}
              style={styles.walletIconButton}
            >
              <MaterialCommunityIcons
                name={walletEditing ? "close" : "pencil-outline"}
                size={20}
                color={accent}
              />
            </Pressable>
          ) : null}
          </View>
        </View>
        <Text style={[styles.walletValue, { color: accent }]}>
          {wallet == null ? t("Jeszcze nie ustawiony") : formatMoney(wallet)}
        </Text>
        {isFamily ? <Text style={styles.walletHint}>{t("Suma sald osobistych domowników.")}</Text> : null}
        {!isFamily && profile?.walletSetOn ? (
          <Text style={styles.walletHint}>
            {t("Ostatnia korekta:")}{" "}
            {(() => {
              const [year, month, day] = profile.walletSetOn.split("-").map(Number);
              return new Date(year, month - 1, day).toLocaleDateString(locale);
            })()}
          </Text>
        ) : !isFamily ? (
          <Text style={styles.walletHint}>{t("Podaj, ile masz teraz na koncie. Kolejne wydatki i wpływy same to ruszają.")}</Text>
        ) : null}
        {showWalletForm ? (
          <>
            <TextInput
              mode="outlined"
              label={t("Ustaw aktualny stan konta")}
              placeholder={t("np. 2450")}
              value={walletDraft}
              onChangeText={setWalletDraft}
              keyboardType="decimal-pad"
              style={styles.walletInput}
              outlineColor={colors.outline}
              activeOutlineColor={accent}
            />
            <Button
              mode="contained"
              buttonColor={accentFill}
              textColor="#fff"
              loading={walletSaving}
              disabled={walletSaving || parsedWalletDraft === null}
              onPress={async () => {
                const parsed = parsedWalletDraft;
                if (parsed === null || walletSaving) return;
                setWalletSaving(true);
                try {
                  await setWalletBalance(parsed);
                  setWalletDraft("");
                  setWalletEditing(false);
                } catch (error) {
                  console.error("Wallet correction failed", error);
                  Alert.alert(t("Nie zapisano salda"), t("Spróbuj ponownie."));
                } finally { setWalletSaving(false); }
              }}
              style={styles.walletSave}
            >
              {t("Zapisz stan konta")}
            </Button>
          </>
        ) : null}

      </View>

      {isFamily ? <Pressable
        onPress={() => navigation.navigate("FamilyPlan" as never)}
        style={[styles.rankCta, { backgroundColor: surfaces.surface }]}
        accessibilityRole="button"
      >
        <View style={[styles.rankIcon, { backgroundColor: accentFill }]}>
          <MaterialCommunityIcons name="calendar-check-outline" size={28} color="#fff" />
        </View>
        <View style={styles.rankCopy}>
          <Text style={styles.rankTitle}>{t("Kalendarz i obowiązki")}</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={22} color={accent} />
      </Pressable> : null}

      <Pressable
        onPress={() => navigation.navigate("MyShops" as never)}
        style={[styles.rankCta, { backgroundColor: surfaces.surface }]}
        accessibilityRole="button"
      >
        <View style={[styles.rankIcon, { backgroundColor: accentFill }]}>
          <MaterialCommunityIcons name="store-outline" size={28} color="#fff" />
        </View>
        <View style={styles.rankCopy}>
          <Text style={styles.rankTitle}>{t("Moje sklepy")}</Text>
          <Text style={styles.rankDeck}>{t("Dodaj sklepy do podpowiedzi przy wpisywaniu wydatków")}</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={22} color={accent} />
      </Pressable>

      <Pressable
        onPress={() => navigation.navigate("Loans" as never)}
        style={[styles.rankCta, { backgroundColor: surfaces.surface }]}
        accessibilityRole="button"
      >
        <View style={[styles.rankIcon, { backgroundColor: accentFill }]}>
          <MaterialCommunityIcons name="bank-outline" size={28} color="#fff" />
        </View>
        <View style={styles.rankCopy}>
          <Text style={styles.rankTitle}>{t("Kredyty i pożyczki")}</Text>
          <Text style={styles.rankDeck}>{t("Kalkulator i harmonogramy spłat")}</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={22} color={accent} />
      </Pressable>

      <Pressable
        onPress={() => navigation.navigate("DailyBudget" as never)}
        style={[styles.rankCta, { backgroundColor: surfaces.surface }]}
        accessibilityRole="button"
      >
        <View style={[styles.rankIcon, { backgroundColor: accentFill }]}>
          <MaterialCommunityIcons name="piggy-bank-outline" size={28} color="#fff" />
        </View>
        <View style={styles.rankCopy}>
          <Text style={styles.rankTitle}>{isFamily ? t("Cel i oszczędności rodziny") : t("Dzienny cel i oszczędności")}</Text>
          <Text style={styles.rankDeck}>{t("Ustaw limit i sprawdź, ile możesz odłożyć.")}</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={22} color={accent} />
      </Pressable>

      {isFamily ? (
        <Pressable
          onPress={() => navigation.navigate("FamilyRankings" as never)}
          style={[styles.rankCta, { backgroundColor: surfaces.surface }]}
        >
          <View style={[styles.rankIcon, { backgroundColor: accentFill }]}>
            <MaterialCommunityIcons name="trophy-outline" size={22} color="#fff" />
          </View>
          <View style={styles.rankCopy}>
            <Text style={styles.rankTitle}>{t("Ranking rodziny")}</Text>
            <Text style={styles.rankDeck}>{t("Medale, inflacja osobista i kto zjadł budżet.")}</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={22} color={accent} />
        </Pressable>
      ) : profile?.accountType === "personal" ? (
        <Pressable
          onPress={() => navigation.navigate("FamilyRankings" as never)}
          style={[styles.rankCta, { backgroundColor: surfaces.surface }]}
        >
          <View style={[styles.rankIcon, { backgroundColor: accentFill }]}>
            <MaterialCommunityIcons name="chart-bar" size={22} color="#fff" />
          </View>
          <View style={styles.rankCopy}>
            <Text style={styles.rankTitle}>{t("Podsumowanie miesiąca")}</Text>
            <Text style={styles.rankDeck}>{t("Na co poszło najwięcej — i krótki werdykt.")}</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={22} color={accent} />
        </Pressable>
      ) : null}

      <GoalsEditor
        items={goals}
        onOpen={(goalId) => navigation.navigate({ name: "GoalDetails", params: { goalId } } as never)}
        autoSavedFor={(goal) => goalAllocations.get(goal.id) ?? 0}
        onAdd={(input) => {
          void addGoal(input);
        }}
        onUpdate={(id, input) => {
          void updateGoal(id, input);
        }}
        onRemove={(id) => {
          void removeGoal(id);
        }}
      />

      {canManagePeople && profile ? (
        <PeopleEditor
          accountType={isFamily ? "family" : "business"}
          people={members}
          walletBalances={isFamily ? members.map(member => currentMemberWallet(member, entries)) : undefined}
          onUpdateWalletBalance={setMemberWalletBalance}
          collapseForm
          readOnly={!canAdmin}
          canInvite={canAdmin && canManagePeople}
          inviteInfo={familyPeople}
          onInvite={(name) => {
            void invite(name);
          }}
          onAdd={(person) => {
            void addMember(person);
          }}
          onUpdateDailySaldo={async (index, amount) => {
            const member = members[index];
            if (member) await setMemberDailySaldo(member.id, amount);
          }}
          onRemove={(index) => {
            const member = members[index];
            if (member) void removeMember(member.id);
          }}
        />
      ) : null}

      <RecurringEntriesEditor
        title={t("Stałe wydatki")}
        addLabel={t("Dodaj stały wydatek")}
        emptyLabel={t("Nie dodano jeszcze stałych wydatków")}
        kind="expense"
        items={recurringExpenses}
        entries={entries}
        onConfirmPayment={confirmPayment}
        members={members}
        showOwnerPicker={isFamily}
        readOnly={!canAdmin}
        onAdd={({ name, category, amount, memberId, payerMemberId, date }) => {
          void addEntry({
            date,
            type: "expense",
            name,
            category,
            amount,
            regular: true,
            memberId,
            payerMemberId,
          });
        }}
        onUpdate={(id, input) => {
          void updateEntry(id, input);
        }}
        onRemove={(id) => {
          void removeEntry(id);
        }}
      />

      <RecurringEntriesEditor
        title={t("Stałe wpływy")}
        addLabel={t("Dodaj stały wpływ")}
        emptyLabel={t("Nie dodano jeszcze stałych wpływów")}
        kind="income"
        items={recurringIncomes}
        members={members}
        showOwnerPicker={isFamily}
        readOnly={!canAdmin}
        onAdd={({ name, category, amount, memberId, date }) => {
          void addEntry({
            date,
            type: "income",
            name,
            category,
            amount,
            regular: true,
            memberId,
          });
        }}
        onUpdate={(id, input) => {
          void updateEntry(id, input);
        }}
        onRemove={(id) => {
          void removeEntry(id);
        }}
      />
    </ScrollView>
    </KeyboardAvoidingView>
  );
};

const createStyles = (colors: AppColors) => StyleSheet.create({
  walletActions: { flexDirection: "row", alignItems: "center", gap: 4 },
  walletIconButton: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  flex: { flex: 1, backgroundColor: colors.background },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 20,
    paddingBottom: 140,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  name: {
    fontFamily: "MontserratSemiBold",
    fontSize: 24,
    color: colors.text,
    flex: 1,
  },
  nameForm: {
    marginBottom: 8,
  },
  meta: {
    fontFamily: "PoppinsRegular",
    fontSize: 15,
    color: colors.muted,
    marginTop: 6,
    marginBottom: 8,
  },
  loggedAs: {
    fontFamily: "MontserratSemiBold",
    fontSize: 15,
    color: colors.text,
    marginBottom: 12,
  },
  walletCard: {
    borderRadius: 16,
    padding: 14,
    marginTop: 8,
    marginBottom: 16,
  },
  walletHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  walletLabel: {
    fontFamily: "MontserratSemiBold",
    fontSize: 13,
    color: colors.muted,
  },
  walletValue: {
    fontFamily: "MontserratSemiBold",
    fontSize: 26,
    marginTop: 4,
  },
  walletHint: {
    fontFamily: "PoppinsRegular",
    fontSize: 13,
    color: colors.muted,
    marginTop: 6,
    lineHeight: 18,
  },
  walletInput: {
    backgroundColor: colors.background,
    marginTop: 12,
  },
  walletSave: {
    borderRadius: 12,
    marginTop: 8,
  },
  rankCta: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    padding: 12,
    marginTop: 8,
    marginBottom: 20,
    gap: 12,
  },
  rankIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  rankCopy: {
    flex: 1,
  },
  rankTitle: {
    fontFamily: "MontserratSemiBold",
    fontSize: 16,
    color: colors.text,
  },
  rankDeck: {
    fontFamily: "PoppinsRegular",
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },
});

export default UserIndexScreen;
