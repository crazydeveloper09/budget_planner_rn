import OwnerPicker from "../../components/OwnerPicker";
import { currentWallet } from "../../helpers/wallet";
import type { AppColors } from "../../helpers/colors";
import { useLanguage } from "../../i18n/language";
import { hasTranslation, useTranslation } from "../../i18n/messages";
import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Button, IconButton, ProgressBar, Text, TextInput } from "react-native-paper";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import DateTimePickerModal from "react-native-modal-datetime-picker";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFinance } from "../../contexts/FinanceContext";
import { useProfile } from "../../contexts/ProfileContext";
import { useAccent, useThemeStyles } from "../../contexts/ThemeContext";
import { newLoanId } from "../../db/loans";
import { Loan } from "../../db/loanTypes";
import { parsePickedDate, toIsoDate } from "../../helpers/dates";
import { assessLoanBudget, dueDate, estimatedApr, loanSchedule, remainingPrincipal, roundMoney, suggestInstallment } from "../../helpers/loans";
import { useMoney } from "../../helpers/useMoney";
import { CategoryTiles } from "../../components/CategoryPicker";

type LoanRoutes = { Loans: undefined; NewLoan: undefined; EditLoan: { id: string }; LoanDetails: { id: string } };
type LoanNavigation = NativeStackNavigationProp<LoanRoutes>;
type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];
const FORM_CONTROL_RADIUS = 13;

const LOAN_CATEGORIES = [
  { label: "Dom i remont", icon: "home-outline" },
  { label: "Samochód", icon: "car-outline" },
  { label: "Meble i AGD", icon: "sofa-outline" },
  { label: "Elektronika", icon: "laptop" },
  { label: "Edukacja", icon: "school-outline" },
  { label: "Inne", icon: "tag-outline" },
] as const;

function loanIconName(loan: Loan): IconName {
  return LOAN_CATEGORIES.find((option) => option.label === loan.category)?.icon ??
    (loan.kind === "credit" ? "bank-outline" : "account-group-outline");
}

function LoanIcon({ name, filled = false }: { name: IconName; filled?: boolean }) {
  const styles = useThemeStyles(createStyles);
  const { accent, surfaces, accentFill } = useAccent();
  return <View style={[styles.iconTile, { backgroundColor: filled ? accentFill : surfaces.surfaceStrong }]}>
    <MaterialCommunityIcons name={name} size={28} color={filled ? "#fff" : accent} />
  </View>;
}

function Progress({ total, remaining }: { total: number; remaining: number }) {
  const styles = useThemeStyles(createStyles);
  const { accent, surfaces } = useAccent();
  const progress = total ? Math.max(0, Math.min(1, 1 - remaining / total)) : 0;
  return <View style={styles.inline}>
    <View style={styles.grow}><ProgressBar color={accent} progress={progress} style={[styles.track, { backgroundColor: surfaces.border }]} /></View>
    <Text style={styles.cardTitle}>{Math.round(progress * 100)}%</Text>
  </View>;
}

function AmountSplit({ total, remaining }: { total: number; remaining: number }) {
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { formatMoney } = useMoney();
  return <View style={styles.split}>
    <Text style={styles.label}>{t("Spłacono:")}{" "}<Text style={styles.cardTitle}>{formatMoney(total - remaining)}</Text></Text>
    <Text style={styles.label}>{t("Pozostało:")}{" "}<Text style={styles.cardTitle}>{formatMoney(remaining)}</Text></Text>
  </View>;
}

function LoanPage({ children, tabs = false }: { children: React.ReactNode; tabs?: boolean }) {
  const styles = useThemeStyles(createStyles);
  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={80}>
    <ScrollView style={styles.sheet} contentContainerStyle={[styles.content, tabs && styles.tabContent]} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  </KeyboardAvoidingView>;
}

function numeric(value: string) {
  const clean = value.replace(/[\s\u00a0]/g, "").replace(",", ".");
  return /^\d+(\.\d{1,2})?$/.test(clean) ? Number(clean) : NaN;
}

function dayLabel(date: string, locale: string) {
  return parsePickedDate(date).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
}

function Field({ label, value, onChange, text = false }: { label: string; value: string; onChange: (value: string) => void; text?: boolean }) {
  const styles = useThemeStyles(createStyles);
  const { accent, surfaces } = useAccent();
  return <TextInput mode="outlined" label={label} value={value} onChangeText={onChange} keyboardType={text ? "default" : "decimal-pad"}
    outlineColor={surfaces.border} activeOutlineColor={accent} style={styles.field} outlineStyle={styles.fieldOutline} />;
}

function DateField({ label, date, onChange, maximumDate }: { label: string; date: string; onChange: (date: string) => void; maximumDate?: Date }) {
  const styles = useThemeStyles(createStyles);
  const { locale } = useLanguage();
  const t = useTranslation();
  const [open, setOpen] = useState(false);
  const { accent, surfaces, isDark } = useAccent();
  return (
    <>
      <Button mode="outlined" icon="calendar" textColor={accent} style={[styles.fieldOutline, { borderColor: surfaces.border }]} onPress={() => setOpen(true)}>
        {label} · {dayLabel(date, locale)}
      </Button>
      <DateTimePickerModal themeVariant={isDark ? "dark" : "light"} mode="date" isVisible={open} date={parsePickedDate(date)} maximumDate={maximumDate}
        onCancel={() => setOpen(false)} onConfirm={(picked) => { setOpen(false); onChange(toIsoDate(picked)); }}
        locale={locale} confirmTextIOS={t("Wybierz")} cancelTextIOS={t("Anuluj")} />
    </>
  );
}

function LoanChoices({ value, onValueChange, buttons }: {
  value: string; onValueChange: (value: string) => void; buttons: { value: string; label: string }[];
}) {
  const styles = useThemeStyles(createStyles);
  const { accent, surfaces, colors } = useAccent();
  return <View style={styles.choiceRow}>
    {buttons.map((button) => {
      const checked = value === button.value;
      return <Pressable key={button.value} accessibilityRole="radio" accessibilityState={{ checked }}
        onPress={() => onValueChange(button.value)}
        style={[styles.radioChoice, { borderColor: checked ? accent : surfaces.border, backgroundColor: checked ? surfaces.surface : colors.background }]}>
        <MaterialCommunityIcons name={checked ? "check-circle" : "checkbox-blank-circle-outline"} size={19} color={checked ? accent : colors.iconMuted} />
        <Text style={[styles.cardTitle, styles.grow, checked && { color: accent }]}>{button.label}</Text>
      </Pressable>;
    })}
  </View>;
}

function LoanForm({ onSave, existing }: { onSave?: (loan: Loan) => Promise<void>; existing?: Loan }) {
  const styles = useThemeStyles(createStyles);
  const { locale } = useLanguage();
  const t = useTranslation();
  const { currency, formatMoney } = useMoney();
  const nameOnly = Boolean(existing && (existing.payments.length || existing.skipped.length));
  const calculator = !onSave;
  const { accent, surfaces, accentFill } = useAccent();
  const { entries, loans } = useFinance();
  const { profile } = useProfile();
  const [kind, setKind] = useState<Loan["kind"]>(existing?.kind ?? "credit");
  const [repayment, setRepayment] = useState(existing?.kind === "private" && existing.installment === null ? "date" : "fixed");
  const [targetDate, setTargetDate] = useState(() => existing ? dueDate(existing.firstDue, existing.months - 1) : dueDate(toIsoDate(new Date()), 12));
  const [creditMode, setCreditMode] = useState(existing?.contractTotalOnly ? "contract" : "terms");
  const [name, setName] = useState(existing?.name ?? "");
  const [category, setCategory] = useState(existing?.category ?? "");
  const [principal, setPrincipal] = useState(existing?.principal?.toString() ?? "");
  const [months, setMonths] = useState(String(existing?.months ?? 60));
  const [annualRate, setAnnualRate] = useState(existing?.annualRate?.toString() ?? "");
  const [installment, setInstallment] = useState(existing?.installment?.toString() ?? "");
  const [financedFee, setFinancedFee] = useState(existing?.financedFee?.toString() ?? "");
  const [upfrontFee, setUpfrontFee] = useState(existing?.upfrontFee?.toString() ?? "");
  const [monthlyFee, setMonthlyFee] = useState(existing?.monthlyFee?.toString() ?? "");
  const [feesOpen, setFeesOpen] = useState(false);
  const [disbursedOn, setDisbursedOn] = useState(() => existing?.disbursedOn ?? toIsoDate(new Date()));
  const [firstDue, setFirstDue] = useState(() => existing?.firstDue ?? dueDate(toIsoDate(new Date()), 1));
  const [reserve, setReserve] = useState("500");
  const [targetInstallment, setTargetInstallment] = useState("");
  const [result, setResult] = useState<{ key: string; options: number[] } | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const credit = kind === "credit";
  const contractTotalOnly = credit && creditMode === "contract";
  const hasCreditTerms = credit && !contractTotalOnly;
  const byDate = !calculator && !credit && repayment === "date";
  const [firstYear, firstMonth] = firstDue.split("-").map(Number);
  const [lastYear, lastMonth] = targetDate.split("-").map(Number);
  const monthsToTarget = (lastYear - firstYear) * 12 + lastMonth - firstMonth;
  const paymentsToTarget = monthsToTarget + (dueDate(firstDue, monthsToTarget) <= targetDate ? 1 : 0);
  const period = byDate ? paymentsToTarget : numeric(months);
  const amount = numeric(principal);
  const manual = !byDate && installment.trim() ? numeric(installment) : null;
  const rate = hasCreditTerms && annualRate.trim() ? numeric(annualRate) : 0;
  const fee = hasCreditTerms && financedFee.trim() ? numeric(financedFee) : 0;
  const upfront = hasCreditTerms && upfrontFee.trim() ? numeric(upfrontFee) : 0;
  const monthly = hasCreditTerms && monthlyFee.trim() ? numeric(monthlyFee) : 0;
  const valid = Number.isFinite(amount) && amount > 0 && amount <= 1e9 && Number.isInteger(period) && period >= 1 && period <= 600 &&
    Number.isFinite(rate) && rate <= 100 && Number.isFinite(fee) && fee <= 1e9 && Number.isFinite(upfront) && upfront < amount &&
    Number.isFinite(monthly) && monthly <= 1e7 &&
    (manual === null ? !contractTotalOnly && (credit || byDate) : Number.isFinite(manual) && manual > 0 && manual <= 1e9) &&
    firstDue > disbursedOn;
  const sameTermsMode = existing?.kind === kind && Boolean(existing.contractTotalOnly) === contractTotalOnly;
  const draft: Loan | null = valid ? {
    id: "", name: name.trim(), kind, contractTotalOnly, principal: amount, disbursedOn, firstDue, months: period, annualRate: rate, installment: manual,
    financedFee: fee, upfrontFee: upfront, monthlyFee: monthly, payments: [], skipped: [],
    rateChanges: sameTermsMode ? existing.rateChanges : {},
    installmentOverrides: sameTermsMode ? existing.installmentOverrides : {},
  } : null;
  const rows = draft ? loanSchedule(draft) : [];
  const payable = Boolean(draft && rows.length && roundMoney(rows.reduce((sum, row) => sum + row.principal, 0)) >= roundMoney(amount + fee));
  const apr = draft && payable && hasCreditTerms ? estimatedApr(draft, rows) : null;
  const total = rows.reduce((sum, row) => sum + row.amount, upfront);

  const resultKey = JSON.stringify([credit ? draft : [amount, firstDue, targetInstallment], reserve]);
  const visibleResult = result?.key === resultKey ? result : null;
  const buffer = numeric(reserve);
  const target = numeric(targetInstallment);
  const privatePayments = (payment: number) => Array.from({
    length: payment > 0 ? Math.min(12, Math.ceil(roundMoney(amount) * 100 / Math.round(payment * 100))) : 0,
  }, (_, index) => ({ date: dueDate(firstDue, index), amount: roundMoney(Math.min(payment, amount - index * payment)) }));
  const optionAssessments = visibleResult && !credit
    ? visibleResult.options.map((payment) => assessLoanBudget(profile, entries, loans, privatePayments(payment), buffer))
    : [];
  const assessedPayment = target || visibleResult?.options[1] || Math.ceil(amount * 100 / 12) / 100;
  const today = toIsoDate(new Date());
  const creditPayments = upfront > 0 && disbursedOn >= today && firstDue <= dueDate(today, 12)
    ? [...rows, { date: disbursedOn, amount: upfront }]
    : rows;
  const assessment = visibleResult && Number.isFinite(buffer)
    ? assessLoanBudget(profile, entries, loans, credit ? creditPayments : privatePayments(assessedPayment), buffer)
    : null;

  const calculate = () => {
    if (credit) {
      if (draft) setResult({ key: resultKey, options: [] });
      return;
    }
    const today = toIsoDate(new Date());
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e9 || !Number.isFinite(buffer) || firstDue <= today ||
        (targetInstallment.trim() && (!Number.isFinite(target) || target <= 0))) {
      Alert.alert(t("Uzupełnij dane"), t("Podaj kwotę pożyczki, rezerwę i przyszły termin pierwszej raty."));
      return;
    }
    const maximum = suggestInstallment(profile, entries, loans, firstDue, buffer, true, today);
    if (maximum === null) {
      Alert.alert(t("Brak stanu konta"), t("Ustaw stan konta w profilu, aby obliczyć ratę."));
      return;
    }
    setResult({ key: resultKey, options: [
      Math.min(amount, Math.floor(Math.round(maximum * 100) * 3 / 5) / 100),
      Math.min(amount, maximum),
    ] });
  };

  const save = async () => {
    const value = nameOnly ? existing : payable ? draft : null;
    if (!onSave || !value || !name.trim() || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await onSave({ ...value, category: category || undefined, name: name.trim(), id: existing?.id ?? newLoanId() });
    } catch (error) {
      Alert.alert(t("Nie udało się zapisać zobowiązania"), error instanceof Error && hasTranslation(error.message) ? t(error.message) : t("Spróbuj ponownie."));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const categoryPicker = <CategoryTiles label={t("Kategoria zobowiązania")} categories={LOAN_CATEGORIES} value={category} onChange={setCategory} />;
  if (nameOnly) return <>
    <Field label={t("Nazwa zobowiązania")} value={name} onChange={setName} text />
    {categoryPicker}
    <Text style={styles.label}>{t("To zobowiązanie ma już rozliczone raty. Oprocentowanie i kwoty przyszłych rat kredytu zmienisz w harmonogramie.")}</Text>
    <Button mode="contained" buttonColor={accentFill} textColor="#fff" disabled={!name.trim() || saving} loading={saving} onPress={() => void save()}>{t("Zapisz zmiany")}</Button>
  </>;

  return (
    <>
      <View style={styles.choiceRow}>
        {([
          ["credit", "percent-outline", t("Kredyt"), t("z oprocentowaniem")],
          ["private", "account-group-outline", t("Pożyczka / rata"), t("bez oprocentowania")],
        ] as const).map(([value, icon, title, subtitle]) => {
          const active = value === kind;
          return <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: active }}
            style={[styles.kindChoice, { backgroundColor: active ? accentFill : surfaces.surface }]}
            onPress={() => { setKind(value); setInstallment(""); }}>
            <MaterialCommunityIcons name={icon} color={active ? "#fff" : accent} size={26} />
            <Text style={[styles.cardTitle, active && styles.white]}>{title}</Text>
            <Text style={[styles.label, active && styles.white]}>{subtitle}</Text>
          </Pressable>;
        })}
      </View>
      {credit ? <LoanChoices value={creditMode} onValueChange={(value) => {
        setCreditMode(value);
        setPrincipal("");
        setInstallment("");
      }} buttons={[{ value: "terms", label: t("Warunki kredytu") }, { value: "contract", label: t("Kwoty z umowy") }]} /> : null}
      {!calculator ? <>
        <Field label={t("Nazwa zobowiązania")} value={name} onChange={setName} text />
        {categoryPicker}
      </> : null}
      <Field label={contractTotalOnly ? `${t("Całkowita kwota pozostała do spłaty")} (${currency})` : `${t("Otrzymana kwota")} (${currency})`} value={principal} onChange={setPrincipal} />
      {!calculator || credit ? <DateField label={contractTotalOnly ? t("Data stanu zadłużenia") : t("Wypłata środków")} date={disbursedOn} onChange={setDisbursedOn} /> : null}
      <DateField label={t("Pierwsza rata")} date={firstDue} onChange={setFirstDue} />
      {!credit && !calculator ? <>
        <Text style={styles.cardTitle}>{t("Sposób spłaty")}</Text>
        <LoanChoices value={repayment} onValueChange={setRepayment} buttons={[
          { value: "fixed", label: t("Stała rata") }, { value: "date", label: t("Do konkretnej daty") },
        ]} />
        {byDate ? <DateField label={t("Spłata do")} date={targetDate} onChange={setTargetDate} /> : null}
      </> : null}
      {credit && !contractTotalOnly && !installment.trim() ? <Field label={t("Okres spłaty (miesiące)")} value={months} onChange={setMonths} /> : null}
      {hasCreditTerms ? <Field label={t("Oprocentowanie nominalne (%)")} value={annualRate} onChange={setAnnualRate} /> : null}
      {!byDate && (credit || !calculator) ? <Field label={!credit ? `${t("Miesięczna rata")} (${currency})` : contractTotalOnly ? `${t("Rata z umowy")} (${currency})` : t("{label} ({currency}, opcjonalnie)", { label: t("Rata z umowy"), currency })} value={installment} onChange={setInstallment} /> : null}
      {hasCreditTerms ? (
        <>
          <Button mode="text" icon={feesOpen ? "chevron-up" : "chevron-down"} textColor={accent} onPress={() => setFeesOpen(!feesOpen)}>{t("Prowizje i ubezpieczenie")}</Button>
          {feesOpen ? <>
            <Field label={`${t("Prowizja doliczona do kapitału")} (${currency})`} value={financedFee} onChange={setFinancedFee} />
            <Field label={`${t("Koszty zapłacone przy wypłacie")} (${currency})`} value={upfrontFee} onChange={setUpfrontFee} />
            <Field label={`${t("Ubezpieczenie i opłaty miesięczne")} (${currency})`} value={monthlyFee} onChange={setMonthlyFee} />
          </> : null}
        </>
      ) : null}
      {calculator ? (
        <View style={[styles.card, { backgroundColor: surfaces.surface }]}>
          <Field label={`${t("Rezerwa bezpieczeństwa")} (${currency})`} value={reserve} onChange={setReserve} />
          {!credit ? <Field label={t("Rata do sprawdzenia (opcjonalnie)")} value={targetInstallment} onChange={setTargetInstallment} /> : null}
        </View>
      ) : null}
      {calculator ? <Button mode="contained" icon="calculator" buttonColor={accentFill} textColor="#fff"
        style={styles.primaryButton} contentStyle={styles.primaryContent}
        disabled={!Number.isFinite(buffer) || (credit && !draft)} onPress={calculate}>{t("Oblicz ratę")}</Button> : null}
      {calculator && !credit && visibleResult ? (
        <View style={styles.choiceRow}>
          {visibleResult.options.map((payment, index) => {
            const duration = payment > 0 ? Math.ceil(roundMoney(amount) * 100 / Math.round(payment * 100)) : 0;
            return <View key={index} style={[styles.resultCard, { backgroundColor: index === 0 ? surfaces.surface : surfaces.surfaceStrong }]}>
              <MaterialCommunityIcons name={index === 0 ? "shield-outline" : "timer-outline"} size={23} color={accent} />
              <Text style={styles.cardTitle}>{index === 0 ? t("Większa rezerwa") : t("Szybsza spłata")}</Text>
              <Text style={[styles.cardTitle, { color: accent }]}>{formatMoney(payment)}{" "}{t("/ mies.")}</Text>
              <Text style={styles.label}>{duration > 0 ? t("{count} mies. · do {date}", { count: duration, date: dayLabel(dueDate(firstDue, duration - 1), locale) }) : t("Brak miejsca w budżecie na dodatkową ratę.")}</Text>
              {optionAssessments[index] ? <Text style={styles.label}>{optionAssessments[index]!.gap > 0
                ? t("Do rezerwy zabraknie {amount}", { amount: formatMoney(optionAssessments[index]!.gap) })
                : t("Mieści się w prognozie")}</Text> : null}
            </View>;
          })}
        </View>
      ) : null}
      {payable && (!calculator || (credit && visibleResult)) ? (
        <View style={[styles.hint, { backgroundColor: surfaces.surface }]}>
          <LoanIcon name="calendar-check-outline" />
          <View style={[styles.grow, styles.loanCopy]}>
            <Text style={[styles.cardTitle, { color: accent }]}>{credit ? t("Pierwsza rata") : t("Szacowany czas spłaty")}</Text>
            <Text style={[styles.title, { color: accent }]}>{credit ? formatMoney(rows[0].amount) : t("{count} mies.", { count: rows.length })}</Text>
            <Text style={styles.label}>{credit ? t("Łącznie {amount} · liczba rat: {count}", { amount: formatMoney(total), count: rows.length }) : `${t("Miesięczna rata")}: ${formatMoney(rows[0].amount)}`}</Text>
            <Text style={styles.label}>{t("Koniec spłaty")}{" "}{dayLabel(rows[rows.length - 1].date, locale)}</Text>
            {hasCreditTerms ? <Text style={styles.label}>{t("Szacunkowe RRSO {rate}", { rate: apr === null ? "—" : new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 }).format(apr / 100) })}</Text> : null}
          </View>
        </View>
      ) : draft && !payable && (!calculator || visibleResult) ? <Text style={styles.label}>{t("Podana rata nie spłaca zobowiązania w ciągu 600 miesięcy.")}</Text> : null}
      {visibleResult && (!credit || payable) ? (
        <View style={[styles.card, { backgroundColor: surfaces.surface }]}>
          <Text style={styles.title}>{credit ? t("Czy budżet udźwignie ratę?") : t("Ocena raty {amount}", { amount: formatMoney(assessedPayment) })}</Text>
          {!credit && !target && !visibleResult.options[1] ? <Text style={styles.label}>{t("Rata przy spłacie pożyczki w 12 miesięcy.")}</Text> : null}
          {assessment ? <>
            <Text style={styles.cardTitle}>{assessment.gap > 0 ? t("Rata przekracza możliwości budżetu w prognozie") : t("Rata mieści się w prognozie budżetu")}</Text>
            <Text style={styles.label}>{t("Najniższe saldo {amount} · rezerwa {reserve}", { amount: formatMoney(assessment.minimum), reserve: formatMoney(buffer) })}</Text>
            {assessment.firstShortfall ? <Text style={styles.label}>{t("Pierwszy spadek poniżej rezerwy: {date}. Największy niedobór: {amount}.", { date: dayLabel(assessment.firstShortfall, locale), amount: formatMoney(assessment.gap) })}</Text> : null}
            {assessment.gap > 0 && assessment.suggestions.length > 0 ? <>
              <Text style={styles.cardTitle}>{t("Gdzie sprawdzić wydatki")}</Text>
              {assessment.suggestions.map((item) => (
                <Text key={item.category} style={styles.label}>{t("{category} · średnio {amount} / mies. · 20% mniej to {reduction} / mies.", { category: t(item.category), amount: formatMoney(item.amount), reduction: formatMoney(item.reduction) })}</Text>
              ))}
              <Text style={styles.label}>{assessment.gapWithCuts > 0
                ? t("Po takiej redukcji w prognozie nadal zabraknie {amount} do rezerwy.", { amount: formatMoney(assessment.gapWithCuts) })
                : t("Przy takiej redukcji prognoza utrzymuje rezerwę.")}</Text>
            </> : assessment.gap > 0 ? <Text style={styles.label}>{t("W historii brakuje wydatków z kategorii, dla których można oszacować oszczędności.")}</Text> : null}
            <Text style={styles.label}>{t("Prognoza do {date}.", { date: dayLabel(assessment.horizon, locale) })}{" "}{assessment.trackedMonths
              ? t("Szacunek wydatków zmiennych na podstawie {count} mies. historii.", { count: assessment.trackedMonths })
              : t("Brak historii wydatków zmiennych. Ocena opiera się na zapisanym planie.")}</Text>
          </> : <Text style={styles.label}>{currentWallet(profile, entries) == null
            ? t("Ustaw stan konta w profilu, aby ocenić ratę.")
            : t("Pierwsza rata przypada poza 12-miesięczną prognozą.")}</Text>}
        </View>
      ) : null}
      {!calculator ? <Button mode="contained" buttonColor={accentFill} textColor="#fff" style={styles.primaryButton} contentStyle={styles.primaryContent}
        disabled={!payable || !name.trim() || saving} loading={saving} onPress={() => void save()}>
        {existing ? t("Zapisz zmiany") : t("Dodaj zobowiązanie")}
      </Button> : null}
    </>
  );
}

type Dialog = "overpay" | "rate" | "pay" | "override";

function LoanDetails({ loan }: { loan: Loan }) {
  const styles = useThemeStyles(createStyles);
  const { locale } = useLanguage();
  const t = useTranslation();
  const { currency, formatMoney } = useMoney();
  const navigation = useNavigation<LoanNavigation>();
  const [expanded, setExpanded] = useState<number | null>(null);
  const { accent, surfaces, colors, accentFill } = useAccent();
  const { changeLoan } = useFinance();
  const { profile, members } = useProfile();
  const isFamily = profile?.accountType === "family";
  const [payerMemberId, setPayerMemberId] = useState<number | null>(null);
  const rows = useMemo(() => loanSchedule(loan), [loan]);
  const [limit, setLimit] = useState(6);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [value, setValue] = useState("");
  const [number, setNumber] = useState("");
  const [date, setDate] = useState(() => toIsoDate(new Date()));
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const overpayKey = useRef("");
  const next = rows.find((row) => !row.payment && !row.skipped);
  const paymentRow = dialog === "pay" && next?.number === numeric(number) ? next : null;
  const remaining = remainingPrincipal(loan);
  const today = toIsoDate(new Date());
  const history = loan.payments.filter((payment) => payment.installment === null);
  const pendingRows = rows.filter((row) => !row.payment && !row.skipped);
  const projectedPrincipal = pendingRows.reduce((sum, row) => sum + row.principal, 0);
  const hasEndDate = roundMoney(projectedPrincipal) >= remaining;
  const mutate = async (action: Parameters<typeof changeLoan>[1]) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await changeLoan(loan.id, action);
      setDialog(null);
    } catch (error) {
      Alert.alert(t("Nie zapisano zmiany"), error instanceof Error && hasTranslation(error.message) ? t(error.message) : t("Spróbuj ponownie."));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const openDialog = (type: Dialog) => {
    setPayerMemberId(null);
    setValue("");
    setNumber(next ? String(next.number) : "");
    setDate(today);
    if (type === "overpay") overpayKey.current = loan.id + ":extra:" + newLoanId();
    setDialog(type);
  };

  const undo = (key: string) => Alert.alert(t("Cofnąć spłatę?"), t("Powiązany wydatek zostanie wycofany, a pozostałe zadłużenie przeliczone."), [
    { text: t("Anuluj"), style: "cancel" },
    { text: t("Cofnij spłatę"), onPress: () => void mutate({ type: "undo", key }) },
  ]);
  const dialogTitle = dialog === "pay" ? t("Zaksięguj ratę") : dialog === "overpay" ? t("Dodaj nadpłatę") : dialog === "rate" ? t("Zmień oprocentowanie") : t("Wpisz ratę z umowy");

  useLayoutEffect(() => {
    navigation.setOptions({
      title: loan.name,
      headerRight: () => <IconButton icon="pencil-outline" iconColor="#fff" accessibilityLabel={t("Edytuj zobowiązanie")}
        style={styles.headerEdit}
        disabled={busy} onPress={() => navigation.navigate("EditLoan", { id: loan.id })} />,
    });
  }, [navigation, loan.id, loan.name, busy, t]);

  const total = loan.principal + loan.financedFee;
  const endDate = pendingRows[pendingRows.length - 1]?.date;
  return (
    <>
      <View style={[styles.card, { backgroundColor: surfaces.surface }]}>
        <View style={styles.inline}>
          <LoanIcon name={loanIconName(loan)} />
          <View style={styles.grow}>
            <Text style={styles.cardTitle}>{loan.name}</Text>
            <Text style={styles.total}>{formatMoney(total)}</Text>
          </View>
          {loan.kind === "private" ? <Text style={styles.badge}>{t("0% odsetek")}</Text> : null}
        </View>
        <Progress total={total} remaining={remaining} />
        <AmountSplit total={total} remaining={remaining} />
      </View>
      <View style={[styles.stats, { borderColor: surfaces.border }]}>
        {([
          ["calendar-check-outline", t("Rata"), next ? formatMoney(next.amount) : "—"],
          ["database-outline", t("Pozostało"), String(pendingRows.length)],
          ["calendar-end-outline", t("Koniec spłaty"), endDate && hasEndDate ? parsePickedDate(endDate).toLocaleDateString(locale, { month: "short", year: "numeric" }) : "—"],
        ] as const).map(([icon, label, value]) => <View key={label} style={styles.stat}>
          <MaterialCommunityIcons name={icon} size={24} color={accent} />
          <Text style={styles.label}>{label}</Text>
          <Text style={styles.cardTitle}>{value}</Text>
        </View>)}
      </View>
      <Text style={styles.title}>{t("Harmonogram spłaty")}</Text>
      <View style={styles.schedule}>
        {rows.slice(0, limit).map((row) => {
          const active = row.number === next?.number;
          const open = expanded === row.number;
          return <View key={row.number} style={[styles.scheduleCard, {
            backgroundColor: row.payment ? colors.positiveSurface : active ? surfaces.surface : colors.background,
            borderColor: active ? accent : surfaces.surface,
          }]}>
            <View style={styles.scheduleRow}>
              {row.skipped ? <View style={styles.paymentCheck}>
                <MaterialCommunityIcons name="calendar-remove-outline" size={22} color={accent} />
              </View> : <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={row.payment ? t("Cofnij spłatę raty {number}", { number: row.number }) : t("Oznacz ratę {number} jako zapłaconą", { number: row.number })}
                accessibilityState={{ checked: Boolean(row.payment), disabled: busy || (!row.payment && !active) }}
                disabled={busy || (!row.payment && !active)}
                style={styles.paymentCheck}
                onPress={() => {
                  if (row.payment) undo(row.payment.key);
                  else if (isFamily) openDialog("pay");
                  else void mutate({ type: "pay", number: row.number, date: today });
                }}
              >
                <MaterialCommunityIcons name={row.payment ? "check-circle" : "checkbox-blank-outline"}
                  size={22} color={row.payment ? colors.positive : active ? accent : colors.iconMuted} />
              </Pressable>}
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
                onPress={() => setExpanded(open ? null : row.number)} style={styles.scheduleCopy}>
                <Text style={[styles.cardTitle, styles.grow]}>{t("Rata")}{" "}{row.number}</Text>
                <Text style={[styles.label, styles.grow]}>{dayLabel(row.date, locale)}</Text>
                <Text style={styles.cardTitle}>{formatMoney(row.amount)}</Text>
              </Pressable>
            </View>
            {open ? <View style={styles.scheduleDetails}>
              {row.payment ? <Text style={styles.label}>{t("Zapłacona")}{" "}{dayLabel(row.payment.date, locale)}</Text> : null}
              {row.skipped ? <Text style={styles.label}>{t("Pominięta")}</Text> : null}
              {loan.kind === "credit" && !loan.contractTotalOnly ? <Text style={styles.label}>{t("Kapitał {principal} · odsetki {interest} · opłaty {fees}", { principal: formatMoney(row.principal), interest: formatMoney(row.interest), fees: formatMoney(row.fees) })}</Text> : null}
              {row.payment ? <Button compact textColor={accent} disabled={busy} onPress={() => undo(row.payment!.key)}>{t("Cofnij spłatę")}</Button>
                : row.skipped ? <Button compact textColor={accent} disabled={busy} onPress={() => void mutate({ type: "unskip", number: row.number })}>{t("Cofnij pominięcie")}</Button>
                : active ? <View style={styles.inline}>
                  <Button compact textColor={accent} disabled={busy} onPress={() => openDialog("pay")}>{t("Zaksięguj ratę")}</Button>
                  {row.date <= today ? <Button compact textColor={accent} disabled={busy} onPress={() => void mutate({ type: "skip", number: row.number, date: today })}>{t("Pomiń")}</Button> : null}
                </View> : null}
            </View> : null}
          </View>;
        })}
      </View>
      {rows.length > limit ? <Button textColor={accent} onPress={() => setLimit(limit + 24)}>{t("Pokaż więcej rat ({count})", { count: rows.length - limit })}</Button> : null}
      {next ? <>
        <View style={[styles.hint, { backgroundColor: surfaces.surface }]}>
          <MaterialCommunityIcons name="sync" color={accent} size={24} />
          <Text style={[styles.label, styles.grow]}>{t("Po oznaczeniu raty jako zapłaconej wydatek automatycznie trafi do budżetu.")}</Text>
        </View>
        <View style={[styles.hint, { backgroundColor: surfaces.surface }]}>
          <MaterialCommunityIcons name="bell-outline" color={accent} size={24} />
          <Text style={[styles.label, styles.grow]}>{t("Przypomnienia o ratach: 7, 3 i 1 dzień przed terminem.")}</Text>
        </View>
      </> : null}
      {remaining > 0 ? <Button mode="outlined" icon="plus-circle-outline" textColor={accent} disabled={busy} onPress={() => openDialog("overpay")}>{t("Dodaj nadpłatę")}</Button> : null}
      {next && loan.kind === "credit" ? <View style={styles.heading}>
        {!loan.contractTotalOnly ? <Button textColor={accent} disabled={busy} onPress={() => openDialog("rate")}>{t("Zmień oprocentowanie")}</Button> : null}
        <Button textColor={accent} disabled={busy} onPress={() => openDialog("override")}>{t("Rata z umowy")}</Button>
      </View> : null}
      {history.length ? <Text style={styles.title}>{t("Nadpłaty")}</Text> : null}
      {history.map((payment) => (
        <View key={payment.key} style={[styles.card, { backgroundColor: surfaces.surface }]}>
          <Text style={styles.cardTitle}>{formatMoney(payment.amount)} · {dayLabel(payment.date, locale)}</Text>
          <Button compact textColor={accent} disabled={busy} onPress={() => undo(payment.key)}>{t("Cofnij nadpłatę")}</Button>
        </View>
      ))}
      {dialog ? <Modal visible transparent animationType="fade" onRequestClose={() => { if (!busy) setDialog(null); }}>
        <SafeAreaView style={styles.overlay}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.dialogCenter}>
            <View accessibilityViewIsModal style={styles.dialog}>
              <View style={styles.heading}>
                <Text style={[styles.title, styles.grow]}>{dialogTitle}</Text>
                <IconButton icon="close" accessibilityLabel={t("Zamknij")} disabled={busy} onPress={() => setDialog(null)} />
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" style={styles.dialogScroll} contentContainerStyle={styles.dialogFields}>
              {dialog === "pay" ? <Text style={styles.label}>{paymentRow
                ? `${t("Rata")} ${paymentRow.number} · ${formatMoney(paymentRow.amount)}`
                : t("Harmonogram się zmienił. Zamknij okno i wybierz aktualną ratę.")}</Text> : null}
              {dialog !== "pay" ? <Field label={dialog === "rate" ? t("Oprocentowanie (%)") : `${t("Kwota")} (${currency})`} value={value} onChange={setValue} /> : null}
              {dialog === "rate" || dialog === "override" ? <Field label={t("Numer raty")} value={number} onChange={setNumber} /> : (
                <DateField label={t("Data płatności")} date={date} onChange={setDate} maximumDate={parsePickedDate(today)} />
              )}
              {isFamily && (dialog === "pay" || dialog === "overpay") ? (
                <OwnerPicker members={members} value={payerMemberId} onChange={setPayerMemberId} purpose="payer" />
              ) : null}
              </ScrollView>
              <Button mode="contained" buttonColor={accentFill} textColor="#fff"
                disabled={busy || (dialog === "pay" && !paymentRow) ||
                  (isFamily && (dialog === "pay" || dialog === "overpay") && !members.some(member => member.id === payerMemberId))} loading={busy} onPress={() => {
                if (dialog === "pay" && paymentRow) void mutate({ type: "pay", number: paymentRow.number, date, payerMemberId });
                else if (dialog === "overpay") void mutate({ type: "overpay", amount: numeric(value), date, key: overpayKey.current, payerMemberId });
                else if (dialog === "rate") void mutate({ type: "rate", number: numeric(number), rate: numeric(value) });
                else if (dialog === "override") void mutate({ type: "override", number: numeric(number), amount: numeric(value) });
              }}>{t("Zapisz")}</Button>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal> : null}
    </>
  );
}

export function NewLoanScreen() {
  const navigation = useNavigation<LoanNavigation>();
  const { createLoan } = useFinance();
  return <LoanPage><LoanForm onSave={async (loan) => {
    await createLoan(loan);
    navigation.replace("LoanDetails", { id: loan.id });
  }} /></LoanPage>;
}

export function EditLoanScreen() {
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const navigation = useNavigation<LoanNavigation>();
  const { params } = useRoute<RouteProp<LoanRoutes, "EditLoan">>();
  const { loans, changeLoan } = useFinance();
  const loan = loans.find((item) => item.id === params.id);
  return <LoanPage>{loan ? <LoanForm key={loan.id} existing={loan} onSave={async (value) => {
    const { id, name, category, rateChanges, installmentOverrides, payments, skipped, ...terms } = value;
    await changeLoan(id, { type: "edit", name, category, terms: payments.length || skipped.length ? undefined : terms });
    navigation.goBack();
  }} /> : <Text style={styles.label}>{t("Zobowiązanie jest niedostępne.")}</Text>}</LoanPage>;
}

export function LoanDetailsScreen() {
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { params } = useRoute<RouteProp<LoanRoutes, "LoanDetails">>();
  const { loans } = useFinance();
  const loan = loans.find((item) => item.id === params.id);
  return <LoanPage>{loan ? <LoanDetails key={loan.id} loan={loan} /> : <Text style={styles.label}>{t("Zobowiązanie jest niedostępne.")}</Text>}</LoanPage>;
}

export default function LoansScreen() {
  const styles = useThemeStyles(createStyles);
  const t = useTranslation();
  const { formatMoney } = useMoney();
  const navigation = useNavigation<LoanNavigation>();
  const { accent, surfaces, accentFill } = useAccent();
  const { loans } = useFinance();
  const [tab, setTab] = useState("list");
  const total = loans.reduce((sum, item) => sum + item.principal + item.financedFee, 0);
  const remaining = loans.reduce((sum, item) => sum + remainingPrincipal(item), 0);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => <IconButton icon="plus" iconColor="#fff" accessibilityLabel={t("Dodaj zobowiązanie")} onPress={() => navigation.navigate("NewLoan")} />,
    });
  }, [navigation, t]);

  return <LoanPage tabs>
    <View style={[styles.tabs, { backgroundColor: surfaces.surface }]}>
      {([["list", "format-list-bulleted", t("Moje zobowiązania")], ["calculator", "calculator", t("Kalkulator")]] as const).map(([key, icon, label]) => (
        <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: tab === key }}
          onPress={() => setTab(key)} style={[styles.tab, tab === key && { backgroundColor: accentFill }]}>
          <MaterialCommunityIcons name={icon} size={20} color={tab === key ? "#fff" : accent} />
          <Text style={[styles.tabLabel, tab === key && styles.white]}>{label}</Text>
        </Pressable>
      ))}
    </View>
    {tab === "calculator" ? <LoanForm /> : <>
      <View style={[styles.card, { backgroundColor: surfaces.surface }]}>
        <View style={styles.inline}>
          <LoanIcon name="database-outline" filled />
          <View style={styles.grow}>
            <Text style={styles.cardTitle}>{t("Łączne zobowiązania")}</Text>
            <Text style={styles.total}>{formatMoney(total)}</Text>
          </View>
        </View>
        <Progress total={total} remaining={remaining} />
        <AmountSplit total={total} remaining={remaining} />
      </View>
      {loans.length ? <View style={styles.loanList}>{loans.map((loan) => {
        const balance = remainingPrincipal(loan);
        const next = loanSchedule(loan).find((row) => !row.payment && !row.skipped);
        return <Pressable key={loan.id} accessibilityRole="button" onPress={() => navigation.navigate("LoanDetails", { id: loan.id })}
          style={[styles.card, styles.inline]}>
          <LoanIcon name={loanIconName(loan)} />
          <View style={[styles.grow, styles.loanCopy]}>
            <Text style={styles.loanTitle}>{loan.name}</Text>
            <Text style={styles.label}>{next ? `Rata: ${formatMoney(next.amount)} · ` : ""}{t("Pozostało:")}{" "}{formatMoney(balance)}</Text>
            <Progress total={loan.principal + loan.financedFee} remaining={balance} />
          </View>
          <MaterialCommunityIcons name="chevron-right" size={22} color={accent} />
        </Pressable>;
      })}</View> : <Button mode="contained" buttonColor={accentFill} textColor="#fff" icon="plus" onPress={() => navigation.navigate("NewLoan")}>{t("Dodaj pierwsze zobowiązanie")}</Button>}
    </>}
  </LoanPage>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  headerEdit: { margin: 0, marginRight: -8 },
  screen: { flex: 1 },
  sheet: { flex: 1, backgroundColor: colors.panel },
  content: { paddingHorizontal: 18, paddingTop: 20, paddingBottom: 120, gap: 20 },
  tabContent: { paddingBottom: 135 },
  card: { backgroundColor: colors.background, padding: 16, borderRadius: 16, gap: 12, elevation: 2, shadowColor: "#37243d", shadowOpacity: 0.09, shadowRadius: 5, shadowOffset: { width: 0, height: 2 } },
  tabs: { flexDirection: "row", borderRadius: 13, padding: 3, gap: 3 },
  tab: { flex: 1, minHeight: 42, borderRadius: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 },
  tabLabel: { fontFamily: "MontserratSemiBold", fontSize: 11, color: colors.secondary },
  choiceRow: { flexDirection: "row", gap: 12 },
  radioChoice: { flex: 1, flexDirection: "row", alignItems: "center", minHeight: 48, gap: 7, padding: 8, borderRadius: 12, borderWidth: 1 },
  resultCard: { flex: 1, borderRadius: 14, padding: 12, gap: 6 },
  kindChoice: { flex: 1, borderRadius: 13, alignItems: "center", padding: 10, gap: 3 },
  white: { color: "#fff" },
  inline: { flexDirection: "row", alignItems: "center", gap: 8 },
  split: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 6 },
  iconTile: { width: 53, height: 53, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  track: { height: 9, borderRadius: 8 },
  loanList: { gap: 12 },
  loanCopy: { gap: 3 },
  loanTitle: { fontFamily: "MontserratSemiBold", fontSize: 15, color: colors.text },
  badge: { color: colors.positive, backgroundColor: colors.positiveSurface, borderRadius: 8, padding: 5, fontSize: 10 },
  stats: { flexDirection: "row", borderBottomWidth: 1, paddingBottom: 12 },
  stat: { flex: 1, alignItems: "center", gap: 3 },
  schedule: { gap: 8 },
  scheduleCard: { borderRadius: 11, borderWidth: 1, overflow: "hidden" },
  scheduleRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12 },
  paymentCheck: { width: 44, minHeight: 48, alignItems: "center", justifyContent: "center" },
  scheduleCopy: { flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8 },
  scheduleDetails: { paddingHorizontal: 10, paddingBottom: 6 },
  hint: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 12 },
  primaryButton: { borderRadius: FORM_CONTROL_RADIUS, marginTop: 8 },
  fieldOutline: { borderRadius: FORM_CONTROL_RADIUS },
  primaryContent: { minHeight: 48 },
  heading: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  grow: { flex: 1 },
  title: { fontFamily: "MontserratSemiBold", fontSize: 20, color: colors.text },
  total: { fontFamily: "MontserratSemiBold", fontSize: 28 },
  label: { fontFamily: "PoppinsRegular", fontSize: 13, color: colors.secondary },
  cardTitle: { fontFamily: "MontserratSemiBold", fontSize: 14, color: colors.text },
  field: { backgroundColor: colors.input },
  overlay: { flex: 1, backgroundColor: colors.overlay },
  dialogCenter: { flex: 1, justifyContent: "center", alignItems: "center", padding: 16 },
  dialogScroll: { flexGrow: 0, flexShrink: 1 },
  dialogFields: { gap: 12 },
  dialog: { width: "100%", maxWidth: 480, maxHeight: "100%", borderRadius: 26, padding: 16, gap: 12, backgroundColor: colors.panel },
});
