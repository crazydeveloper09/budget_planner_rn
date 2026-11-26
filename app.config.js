const fs = require("fs");
const path = require("path");

function resolveGoogleServicesFile(isDevelopment) {
  const fromEnv = isDevelopment
    ? process.env.GOOGLE_SERVICES_JSON_DEV
    : process.env.GOOGLE_SERVICES_JSON;
  if (fromEnv) {
    if (fs.existsSync(fromEnv)) return fromEnv;
    const dest = path.join(__dirname, ".google-services.generated.json");
    const contents = fromEnv.trim().startsWith("{")
      ? fromEnv
      : Buffer.from(fromEnv, "base64").toString("utf8");
    fs.writeFileSync(dest, contents);
    return dest;
  }
  if (isDevelopment) return undefined;
  // EAS evaluates the config locally before loading build-time secrets.
  // Na builderze jest sekret GOOGLE_SERVICES_JSON (typ file).
  if (process.env.EAS_BUILD === "true") return undefined;
  const local = path.join(__dirname, "google-services.json");
  return fs.existsSync(local) ? local : undefined;
}

module.exports = ({ config }) => {
  const isDevelopment = process.env.APP_VARIANT === "development";
  const isRecovery = process.env.APP_VARIANT === "recovery";
  const googleServicesFile = resolveGoogleServicesFile(isDevelopment);
  return {
    ...config,
    extra: { ...config.extra, appVariant: isRecovery ? "recovery" : isDevelopment ? "development" : "production" },
    ...(isRecovery ? { updates: { ...config.updates, enabled: false } } : {}),
    name: isDevelopment ? "Budget Planner Dev" : config.name,
    scheme: isDevelopment ? "budgetplanner-dev" : config.scheme,
    plugins: [...(config.plugins ?? []), ["expo-dev-client", { addGeneratedScheme: false }]],
    ios: {
      ...config.ios,
      ...(isDevelopment ? { bundleIdentifier: `${config.ios.bundleIdentifier}.dev` } : {}),
    },
    android: {
      ...(config.android ?? {}),
      ...(isDevelopment ? { package: `${config.android.package}.dev` } : {}),
      ...(googleServicesFile ? { googleServicesFile } : {}),
    },
  };
};
