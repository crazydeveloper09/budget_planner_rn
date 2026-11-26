import { Platform } from "react-native";
import Constants from "expo-constants";

export function getApiBaseUrl() {
  const isDevelopment = Constants.expoConfig?.extra?.appVariant === "development";
  const url = isDevelopment ? process.env.EXPO_PUBLIC_DEV_API_URL : process.env.EXPO_PUBLIC_API_URL;
  const env = url?.replace(/\/$/, "");
  if (env) return env;

  const extra = (Constants.expoConfig?.extra?.apiUrl as string | undefined)?.replace(/\/$/, "");
  if (extra && !isDevelopment) return extra;

  const hostUri = Constants.expoConfig?.hostUri ?? "";
  const host = hostUri.split(":")[0];
  if (host && host !== "localhost" && host !== "127.0.0.1") {
    return `http://${host}:4000`;
  }

  if (Platform.OS === "android") {
    return "http://10.0.2.2:4000";
  }

  return "http://127.0.0.1:4000";
}
