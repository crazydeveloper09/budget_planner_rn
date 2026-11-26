import type { AppColors } from "../helpers/colors";
import { useLanguage } from "../i18n/language";
import { useTranslation } from "../i18n/messages";
import React from "react";
import { Image, Modal, Pressable, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Receipt } from "../db/interfaces";
import { useMoney } from "../helpers/useMoney";
import { useAccent, useThemeStyles } from "../contexts/ThemeContext";

type ReceiptPreviewModalProps = {
  receipt: Receipt | null;
  onClose: () => void;
  onDelete?: (id: string) => void;
};

function formatDay(iso: string, locale: string) {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  return new Date(year, month - 1, day).toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

const ReceiptPreviewModal: React.FC<ReceiptPreviewModalProps> = ({ receipt, onClose, onDelete }) => {
  const styles = useThemeStyles(createStyles);
  const { locale } = useLanguage();
  const t = useTranslation();
  const { formatMoney } = useMoney();
  const { accent, colors } = useAccent();
  if (!receipt) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.head}>
            <Text style={styles.title}>{receipt.name || t(receipt.category)}</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <MaterialCommunityIcons name="close" size={22} color={colors.muted} />
            </Pressable>
          </View>
          <Text style={styles.meta}>
            {t(receipt.category)} · {formatDay(receipt.date, locale)} · {formatMoney(receipt.amount)}
            {receipt.ownerName ? ` · ${receipt.ownerName}` : ""}
          </Text>
          <Image source={{ uri: receipt.uri }} style={styles.image} resizeMode="contain" />
          {onDelete ? (
            <Pressable
              onPress={() => onDelete(receipt.id)}
              style={styles.deleteBtn}
            >
              <MaterialCommunityIcons name="trash-can-outline" size={18} color={accent} />
              <Text style={[styles.deleteText, { color: accent }]}>{t("Usuń paragon")}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (colors: AppColors) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "center",
    padding: 16,
  },
  sheet: {
    backgroundColor: colors.background,
    borderRadius: 18,
    padding: 14,
    maxHeight: "92%",
  },
  head: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: {
    fontFamily: "MontserratSemiBold",
    fontSize: 18,
    color: colors.text,
    flex: 1,
    marginRight: 12,
  },
  meta: {
    fontFamily: "PoppinsRegular",
    fontSize: 13,
    color: colors.muted,
    marginTop: 4,
    marginBottom: 10,
  },
  image: {
    width: "100%",
    height: 420,
    backgroundColor: colors.text,
    borderRadius: 12,
  },
  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 12,
    paddingVertical: 10,
  },
  deleteText: {
    fontFamily: "MontserratSemiBold",
    fontSize: 15,
  },
});

export default ReceiptPreviewModal;
