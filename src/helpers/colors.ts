import { MD3DarkTheme, MD3LightTheme } from 'react-native-paper';
import tinycolor from 'tinycolor2';

export const DEFAULT_ACCENT = '#702963';

export const ACCENT_PALETTE = [
  { hex: '#702963', label: 'Fiolet' },
  { hex: '#AD1F64', label: 'Malina' },
  { hex: '#C44569', label: 'Róż' },
  { hex: '#E07A5F', label: 'Koral' },
  { hex: '#D4A373', label: 'Karmel' },
  { hex: '#6D4420', label: 'Cynamon' },
  { hex: '#2D6A4F', label: 'Szałwia' },
  { hex: '#225354', label: 'Mięta' },
  { hex: '#1D3557', label: 'Granat' },
  { hex: '#457B9D', label: 'Błękit' },
  { hex: '#8A2177', label: 'Śliwka' },
  { hex: '#B56576', label: 'Pudrowy' },
] as const;

export function hexToRGB(hex: string, alpha: number) {
    var r = parseInt(hex.slice(1, 3), 16),
        g = parseInt(hex.slice(3, 5), 16),
        b = parseInt(hex.slice(5, 7), 16);

    if (alpha) {
        return "rgba(" + r + ", " + g + ", " + b + ", " + alpha + ")";
    } else {
        return "rgb(" + r + ", " + g + ", " + b + ")";
    }
}

export type AppearancePreference = "system" | "light" | "dark";

const lightColors = {
  background: "#ffffff",
  panel: "#fff8fb",
  input: "#ffffff",
  text: "#1f1220",
  secondary: "#514452",
  muted: "#6b5f6a",
  iconMuted: "#78677d",
  outline: "#d7c8d3",
  divider: "#eadfe6",
  neutralSurface: "#fdf8fb",
  track: "#eee8ed",
  positive: "#247249",
  positiveSurface: "#e8f5ee",
  positiveBorder: "#bfe0cc",
  negative: "#a33343",
  negativeSurface: "#fdecea",
  negativeBorder: "#f4c7c3",
  warning: "#975130",
  warningSurface: "#f7eadd",
  overlay: "rgba(26,12,31,0.58)",
};

export type AppColors = typeof lightColors;

const darkColors: AppColors = {
  background: "#141414",
  panel: "#1b1b1b",
  input: "#242424",
  text: "#f5f5f5",
  secondary: "#dedede",
  muted: "#c5c5c5",
  iconMuted: "#aaaaaa",
  outline: "#777777",
  divider: "#444444",
  neutralSurface: "#212121",
  track: "#383838",
  positive: "#8ce2b1",
  positiveSurface: "#20352e",
  positiveBorder: "#3e6553",
  negative: "#ff9da8",
  negativeSurface: "#3b232c",
  negativeBorder: "#784653",
  warning: "#f7bf88",
  warningSurface: "#382c20",
  overlay: "rgba(0,0,0,0.72)",
};

function readableAccent(color: string, background: string, target: string) {
  for (let amount = 0; amount < 100; amount += 5) {
    const candidate = tinycolor.mix(color, target, amount).toHexString();
    if (tinycolor.isReadable(candidate, background, { level: "AA", size: "small" })) return candidate;
  }
  return target;
}

export function createAppearance(brand: string, isDark: boolean) {
  const tint = (base: string, amount: number) => tinycolor.mix(base, brand, amount).toHexString();
  const colors = isDark ? {
    ...darkColors,
    background: tint(darkColors.background, 7),
    panel: tint(darkColors.panel, 12),
    input: tint(darkColors.input, 14),
    text: tint(darkColors.text, 3),
    secondary: tint(darkColors.secondary, 5),
    muted: tint(darkColors.muted, 10),
    iconMuted: tint(darkColors.iconMuted, 12),
    outline: tint(darkColors.outline, 22),
    divider: tint(darkColors.divider, 24),
    neutralSurface: tint(darkColors.neutralSurface, 12),
    track: tint(darkColors.track, 20),
  } : lightColors;
  const surfaceStrong = isDark ? tint("#2c2c2c", 28) : tint("#ffffff", 22);
  const accent = isDark
    ? readableAccent(tint("#ffffff", 48), surfaceStrong, "#ffffff")
    : brand;
  const accentFill = readableAccent(brand, "#ffffff", "#000000");
  const surfaces = {
    selectedDay: accentFill,
    today: tinycolor(accent).setAlpha(isDark ? 0.3 : 0.22).toRgbString(),
    selectedDayText: "#ffffff",
    surface: isDark ? tint("#222222", 22) : tint("#ffffff", 10),
    surfaceStrong,
    border: isDark ? tint("#535353", 34) : tint("#ffffff", 38),
  };
  return { colors, accent, accentFill, surfaces };
}

export function buildTheme(isDark: boolean, appearance: ReturnType<typeof createAppearance>) {
  const base = isDark ? MD3DarkTheme : MD3LightTheme;
  const { colors, accent, accentFill, surfaces } = appearance;
  const primary = isDark ? accent : accentFill;
  const onAccent = isDark ? colors.background : "#ffffff";
  const inverseSurface = colors.text;
  const raisedSurface = (amount: number) => tinycolor.mix(surfaces.surfaceStrong, primary, amount).toHexString();
  return {
    ...base,
    colors: {
      ...base.colors,
      primary,
      primaryContainer: surfaces.surfaceStrong,
      onPrimary: onAccent,
      onPrimaryContainer: colors.text,
      secondary: primary,
      onSecondary: onAccent,
      secondaryContainer: surfaces.surfaceStrong,
      onSecondaryContainer: colors.text,
      tertiary: primary,
      onTertiary: onAccent,
      tertiaryContainer: surfaces.surfaceStrong,
      onTertiaryContainer: colors.text,
      onSurface: colors.text,
      onSurfaceVariant: colors.muted,
      background: colors.background,
      onBackground: colors.text,
      surface: colors.panel,
      surfaceVariant: surfaces.surface,
      surfaceDisabled: tinycolor(colors.text).setAlpha(0.12).toRgbString(),
      onSurfaceDisabled: tinycolor(colors.text).setAlpha(0.38).toRgbString(),
      outline: colors.outline,
      outlineVariant: colors.divider,
      error: colors.negative,
      errorContainer: colors.negativeSurface,
      onErrorContainer: colors.negative,
      inverseSurface,
      inverseOnSurface: colors.background,
      inversePrimary: readableAccent(isDark ? accentFill : accent, inverseSurface, isDark ? "#000000" : "#ffffff"),
      backdrop: colors.overlay,
      elevation: {
        ...base.colors.elevation,
        level1: colors.panel,
        level2: surfaces.surface,
        level3: surfaces.surfaceStrong,
        level4: raisedSurface(5),
        level5: raisedSurface(8),
      },
    },
  };
}

export const SCREEN_TOP_RADIUS = 22;
