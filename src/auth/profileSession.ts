import * as SecureStore from "expo-secure-store";

const LEGACY_TOKEN = "bp_access_token";
const LEGACY_SESSION = "bp_session";
const LEGACY_DEK = "bp_e2e_dek";
const LEGACY_WRAP = "bp_e2e_user_wrap";

let boundId: number | null = null;

export function boundProfileId() {
  return boundId;
}

export function tokenKey(profileId = boundId) {
  return profileId == null ? LEGACY_TOKEN : `bp_access_token_p${profileId}`;
}

export function sessionKey(profileId = boundId) {
  return profileId == null ? LEGACY_SESSION : `bp_session_p${profileId}`;
}

export function dekKey(profileId = boundId) {
  return profileId == null ? LEGACY_DEK : `bp_e2e_dek_p${profileId}`;
}

export function wrapKey(profileId = boundId) {
  return profileId == null ? LEGACY_WRAP : `bp_e2e_user_wrap_p${profileId}`;
}

export async function hasStoredSession(profileId: number): Promise<boolean> {
  const token = await SecureStore.getItemAsync(tokenKey(profileId));
  return Boolean(token);
}

export async function migrateLegacySession(profileId: number) {
  const token = await SecureStore.getItemAsync(LEGACY_TOKEN);
  const session = await SecureStore.getItemAsync(LEGACY_SESSION);
  if (token && session && !(await hasStoredSession(profileId))) {
    for (const [from, to] of [[LEGACY_DEK, dekKey(profileId)], [LEGACY_WRAP, wrapKey(profileId)]]) {
      const value = await SecureStore.getItemAsync(from);
      if (value) await SecureStore.setItemAsync(to, value);
    }
    await SecureStore.setItemAsync(sessionKey(profileId), session);
    await SecureStore.setItemAsync(tokenKey(profileId), token);
  }
  await clearLegacySession();
}

export function setBoundProfileId(profileId: number | null) {
  boundId = profileId;
}

export async function clearProfileSession(profileId: number) {
  await SecureStore.deleteItemAsync(tokenKey(profileId));
  await SecureStore.deleteItemAsync(sessionKey(profileId));
  await SecureStore.deleteItemAsync(dekKey(profileId));
  await SecureStore.deleteItemAsync(wrapKey(profileId));
}

export async function clearLegacySession() {
  await Promise.all(
    [LEGACY_TOKEN, LEGACY_SESSION, LEGACY_DEK, LEGACY_WRAP].map(key => SecureStore.deleteItemAsync(key))
  );
}
