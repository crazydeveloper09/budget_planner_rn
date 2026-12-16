import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import Svg, { Circle } from "react-native-svg";
import type { Person } from "../../../server/src/lib/familyPlan";
import { useAccent } from "../../contexts/ThemeContext";

export const FAMILY_AVATAR_SIZE = 54;

const circumference = 2 * Math.PI * 27;

export default function FamilyAvatar({ person, progress, active = false, size = FAMILY_AVATAR_SIZE }: {
  person: Person;
  progress: number;
  active?: boolean;
  size?: number;
}) {
  const { accent, accentFill, colors, surfaces } = useAccent();
  const diameter = size - 12;
  const initials = person.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();

  return <View style={[styles.root, { width: size, height: size }]}>
    <Svg style={StyleSheet.absoluteFill} width={size} height={size} viewBox="0 0 60 60">
      <Circle cx={30} cy={30} r={27} stroke={colors.track} strokeWidth={3} fill="none" />
      {progress > 0 ? <Circle cx={30} cy={30} r={27} stroke={accent} strokeWidth={3} fill="none"
        strokeDasharray={circumference} strokeDashoffset={circumference * (1 - progress)}
        strokeLinecap="round" rotation={-90} originX={30} originY={30} /> : null}
    </Svg>
    <View style={[styles.photo, { width: diameter, height: diameter, borderRadius: diameter / 2,
      backgroundColor: active ? accentFill : surfaces.surfaceStrong }]}>
      {person.avatar ? <Image source={{ uri: `data:image/jpeg;base64,${person.avatar}` }} style={styles.image} />
        : <Text variant="titleMedium" style={{ color: active ? "#fff" : accent }}>{initials}</Text>}
    </View>
    {active ? <View style={[styles.crown, { backgroundColor: colors.panel }]}>
      <MaterialCommunityIcons name="crown" size={17} color="#C08814" />
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  root: { alignItems: "center", justifyContent: "center" },
  photo: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  image: { width: "100%", height: "100%" },
  crown: { position: "absolute", top: -4, right: -2, borderRadius: 13, paddingHorizontal: 2 },
});
