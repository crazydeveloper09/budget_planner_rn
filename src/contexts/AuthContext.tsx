import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import * as SecureStore from "expo-secure-store";
import { AccountType } from "../db/interfaces";
import {
  confirmTwoFactor,
  createHousehold as createHouseholdRequest,
  fetchMe,
  inviteFamilyMember as inviteFamilyMemberRequest,
  linkAdditionalBudget,
  loginAccount,
  registerAccount,
  rotateInviteCode as rotateInviteRequest,
  uploadInviteWrap,
  verifyTwoFactor,
} from "../api/auth";
import { api, apiErrorMessage, setAccessToken, sessionSignal } from "../api/client";
import { CloudFamilyPerson, CloudHousehold, CloudMember, CloudUser, SessionPayload, TotpSetup } from "../api/types";
import {
  boundProfileId,
  clearLegacySession,
  clearProfileSession,
  hasStoredSession,
  migrateLegacySession,
  sessionKey,
  setBoundProfileId,
  tokenKey,
} from "../auth/profileSession";
import { randomDek, unwrapDek, wrapDek } from "../crypto/e2e";
import { flushUserWrap, requireDek, saveDek } from "../crypto/keystore";
import { unlockE2e } from "../crypto/unlock";
import { getProfile, getProfileById, setActiveProfileId } from "../db/profile";
import { unregisterChatPushToken } from "../notifications/chatPush";
import { markBudgetPending } from "../sync/pendingBudget";
import { pushSqliteBudget } from "../sync/budget";
import { disconnectLiveSync } from "../sync/liveSocket";

export const TOKEN_KEY = "bp_access_token";

type CachedSession = {
  user: CloudUser;
  household: CloudHousehold | null;
  cloudMembers: CloudMember[];
  familyPeople: CloudFamilyPerson[];
};

type AuthContextValue = {
  isReady: boolean;
  user: CloudUser | null;
  household: CloudHousehold | null;
  cloudMembers: CloudMember[];
  familyPeople: CloudFamilyPerson[];
  register: (input: {
    username: string;
    password: string;
    passwordConfirm: string;
    email: string;
    displayName: string;
    inviteCode?: string;
  }) => Promise<{ setupToken: string; totp: TotpSetup }>;
  login: (input: { username: string; password: string }) => Promise<
    | { requiresSetup: true; setupToken: string; totp: TotpSetup }
    | { requiresSetup: false; challengeToken: string }
  >;
  confirmSetup: (input: { setupToken: string; code: string; password: string; inviteCode?: string }) => Promise<void>;
  verifyLogin: (input: { challengeToken: string; code: string; password: string }) => Promise<void>;
  createHousehold: (input: { name: string; accountType: AccountType }) => Promise<void>;
  prepareLinkedBudget: (input: { name: string; accountType: AccountType; password: string }) => Promise<(profileId: number) => Promise<void>>;
  rotateInvite: () => Promise<void>;
  pushBudget: () => Promise<void>;
  invitePerson: (name: string) => Promise<{ inviteCode: string }>;
  logout: () => Promise<void>;
  activateForProfile: (profileId: number) => Promise<CloudUser | null>;
  profileHasCloud: (profileId: number) => Promise<boolean>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const CLOUD_PROFILE_MISMATCH = "Zaloguj się z budżetu tego samego typu co konto w chmurze.";
export const CLOUD_PROFILE_ALREADY_LINKED = "Ten budżet jest już powiązany z innym kontem w chmurze.";

function linkedHouseholdKey(profileId: number) {
  return `bp_household_p${profileId}`;
}

let sessionStorage: Promise<unknown> = Promise.resolve();

function updateSessionStorage(write: () => Promise<void>) {
  const operation = sessionStorage.then(write);
  sessionStorage = operation.catch(() => undefined);
  return operation;
}

function persistSession(session: CachedSession, token: string, profileId = boundProfileId()) {
  const signal = sessionSignal();
  return updateSessionStorage(async () => {
    if (signal.aborted) return;
    if (profileId != null && session.household) {
      await SecureStore.setItemAsync(linkedHouseholdKey(profileId), session.household.id);
    }
    await SecureStore.setItemAsync(sessionKey(profileId), JSON.stringify(session));
    await SecureStore.setItemAsync(tokenKey(profileId), token);
  });
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isReady, setIsReady] = useState(false);
  const [user, setUser] = useState<CloudUser | null>(null);
  const [household, setHousehold] = useState<CloudHousehold | null>(null);
  const [cloudMembers, setCloudMembers] = useState<CloudMember[]>([]);
  const [familyPeople, setFamilyPeople] = useState<CloudFamilyPerson[]>([]);

  const applyCached = useCallback((session: CachedSession | null) => {
    setUser(session?.user ?? null);
    setHousehold(session?.household ?? null);
    setCloudMembers(session?.cloudMembers ?? []);
    setFamilyPeople(session?.familyPeople ?? []);
  }, []);

  const applySession = useCallback(async (session: SessionPayload, extras?: Partial<CachedSession>) => {
    const cached: CachedSession = {
      user: session.user,
      household: session.household,
      cloudMembers: extras?.cloudMembers ?? [],
      familyPeople: extras?.familyPeople ?? [],
    };
    const signal = sessionSignal();
    await persistSession(cached, session.accessToken);
    if (!signal.aborted) applyCached(cached);
  }, [applyCached]);

  const refreshMe = useCallback(async () => {
    const signal = sessionSignal();
    const profileId = boundProfileId();
    const me = await fetchMe();
    if (signal.aborted) return me;
    const cached: CachedSession = {
      user: me.user,
      household: me.household,
      cloudMembers: me.members,
      familyPeople: me.people ?? [],
    };
    const token = me.accessToken || (await SecureStore.getItemAsync(tokenKey(profileId)));
    if (signal.aborted) return me;
    if (token) await persistSession(cached, token, profileId);
    if (!signal.aborted) applyCached(cached);
    return me;
  }, [applyCached]);

  const logout = useCallback(async () => {
    const id = boundProfileId();
    const authorization = api.defaults.headers.common.Authorization;
    setAccessToken(null);
    disconnectLiveSync();
    applyCached(null);
    if (typeof authorization === "string") {
      void unregisterChatPushToken(authorization).catch(() => undefined);
    }
    await updateSessionStorage(async () => {
      await Promise.all([clearLegacySession(), id == null ? undefined : clearProfileSession(id)]);
    });
  }, [applyCached]);

  const activateForProfile = useCallback(async (profileId: number) => {
    const profile = await getProfileById(profileId);
    if (!profile) return null;
    if (boundProfileId() !== profileId) {
      const authorization = api.defaults.headers.common.Authorization;
      setAccessToken(null);
      disconnectLiveSync();
      applyCached(null);
      if (typeof authorization === "string") {
        void unregisterChatPushToken(authorization).catch(() => undefined);
      }
    }
    setBoundProfileId(profileId);
    const signal = sessionSignal();
    await setActiveProfileId(profileId);
    await sessionStorage;
    const token = await SecureStore.getItemAsync(tokenKey(profileId));
    const raw = await SecureStore.getItemAsync(sessionKey(profileId));
    const cached = raw ? JSON.parse(raw) as CachedSession : null;
    if (signal.aborted) return null;
    if (!token || !cached || (cached.household && cached.household.accountType !== profile.accountType)) {
      setAccessToken(null);
      applyCached(null);
      return null;
    }
    if (cached.household) {
      const key = linkedHouseholdKey(profileId);
      const linked = await SecureStore.getItemAsync(key);
      if (signal.aborted || (linked && linked !== cached.household.id)) return null;
      if (!linked) await SecureStore.setItemAsync(key, cached.household.id);
    }
    if (signal.aborted) return null;
    setAccessToken(token);
    applyCached(cached);
    return cached.user;
  }, [applyCached]);

  useEffect(() => {
    const interceptor = api.interceptors.response.use(
      (response) => response,
      async (error) => {
        const authorization = api.defaults.headers.common.Authorization;
        if (authorization && error.response?.status === 401 &&
          error.config?.url !== "/me/push-token" && !error.config?.signal?.aborted &&
          error.config?.headers?.Authorization === authorization) {
          await logout().catch(() => undefined);
        }
        return Promise.reject(error);
      }
    );

    return () => {
      api.interceptors.response.eject(interceptor);
    };
  }, [logout]);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const profile = await getProfile();
        if (profile) {
          const raw = await SecureStore.getItemAsync("bp_session");
          const legacy = raw ? JSON.parse(raw) as CachedSession : null;
          if (legacy && (!legacy.household || legacy.household.accountType === profile.accountType)) {
            await migrateLegacySession(profile.id);
          }
          await activateForProfile(profile.id);
        } else {
          const token = await SecureStore.getItemAsync(TOKEN_KEY);
          const raw = await SecureStore.getItemAsync("bp_session");
          if (token && raw) {
            setAccessToken(token);
            applyCached(JSON.parse(raw) as CachedSession);
          }
        }
      } catch {
        setAccessToken(null);
        applyCached(null);
      } finally {
        if (isMounted) setIsReady(true);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [activateForProfile, applyCached]);

  const register = useCallback(async (input: {
    username: string;
    password: string;
    passwordConfirm: string;
    email: string;
    displayName: string;
    inviteCode?: string;
  }) => {
    return registerAccount(input);
  }, []);

  const login = useCallback(async (input: { username: string; password: string }) => {
    return loginAccount(input);
  }, []);

  const prepareLogin = useCallback(async (session: SessionPayload) => {
    const active = await getProfile();
    if (active && session.household && active.accountType !== session.household.accountType) {
      throw new Error(CLOUD_PROFILE_MISMATCH);
    }
    const linked = active ? await SecureStore.getItemAsync(linkedHouseholdKey(active.id)) : null;
    if (linked && linked !== session.household?.id) throw new Error(CLOUD_PROFILE_ALREADY_LINKED);
    setAccessToken(session.accessToken);
  }, []);

  const confirmSetup = useCallback(async (input: {
    setupToken: string;
    code: string;
    password: string;
    inviteCode?: string;
  }) => {
    const session = await confirmTwoFactor({ setupToken: input.setupToken, code: input.code, accountType: (await getProfile())?.accountType });
    await prepareLogin(session);
    await unlockE2e({ password: input.password, inviteCode: input.inviteCode });
    await applySession(session);
    try {
      await refreshMe();
    } catch {
      // offline after login: local sqlite remains the source
    }
  }, [applySession, prepareLogin, refreshMe]);

  const verifyLogin = useCallback(async (input: { challengeToken: string; code: string; password: string }) => {
    const session = await verifyTwoFactor({ challengeToken: input.challengeToken, code: input.code, accountType: (await getProfile())?.accountType });
    await prepareLogin(session);
    await unlockE2e({ password: input.password });
    await applySession(session);
    try {
      await refreshMe();
    } catch {
      // offline after login: local sqlite remains the source
    }
  }, [applySession, prepareLogin, refreshMe]);

  const createHousehold = useCallback(async (input: { name: string; accountType: AccountType }) => {
    const signal = sessionSignal();
    const created = await createHouseholdRequest(input);
    if (signal.aborted) return;
    if (!created.household) return;
    const nextUser = user ? { ...user, householdId: created.household.id } : null;
    setHousehold(created.household);
    if (nextUser) setUser(nextUser);
    if (created.accessToken && nextUser) {
      setAccessToken(created.accessToken);
      await persistSession(
        {
          user: nextUser,
          household: created.household,
          cloudMembers,
          familyPeople,
        },
        created.accessToken
      );
    }
    try {
      await flushUserWrap();
    } catch {
      // klucz dojdzie przy następnym syncu
    }
  }, [cloudMembers, familyPeople, user]);

  const prepareLinkedBudget = useCallback(async (input: { name: string; accountType: AccountType; password: string }) => {
    const signal = sessionSignal();
    if (!household || user?.role !== "owner") throw new Error("Cloud owner session required");
    const newDek = randomDek();
    const { salt, wrappedDek } = await wrapDek(newDek, input.password);
    const session = await linkAdditionalBudget({ ...input, salt, wrappedDek }, signal);
    if (session.household?.accountType !== input.accountType || session.user.id !== user.id || signal.aborted) {
      throw new Error("Cloud session changed");
    }
    const wrap = session.e2e?.wraps.find(item => item.kind === "user");
    if (!wrap) throw new Error("Cloud budget encryption key unavailable");
    const dek = wrap.wrappedDek === wrappedDek ? newDek : await unwrapDek(wrap, input.password);
    const cached: CachedSession = { user: session.user, household: session.household, cloudMembers: [], familyPeople: [] };
    return async (profileId: number) => {
      const linked = await SecureStore.getItemAsync(linkedHouseholdKey(profileId));
      if (linked && linked !== cached.household?.id) throw new Error(CLOUD_PROFILE_ALREADY_LINKED);
      if (signal.aborted) throw new Error("Cloud session changed");
      await saveDek(dek, profileId);
      if (session.needsInitialSync) await markBudgetPending(profileId);
      await persistSession(cached, session.accessToken, profileId);
    };
  }, [household?.id, user?.id, user?.role]);

  const rotateInvite = useCallback(async () => {
    const updated = await rotateInviteRequest();
    setHousehold(updated);
  }, []);

  const activeSignal = sessionSignal();
  const activeProfileId = boundProfileId();
  const pushBudget = useCallback(async () => {
    if (!user || !household || activeSignal.aborted) return;
    const signal = activeSignal;
    const profileId = activeProfileId;
    const active = await getProfile();
    if (signal.aborted || !active || active.id !== profileId || active.accountType !== household.accountType) return;
    void flushUserWrap(signal).catch(() => undefined);
    const result = await pushSqliteBudget({ profileId, householdId: household.id, accountType: household.accountType, signal });
    if (!signal.aborted && result?.people) setFamilyPeople(result.people);
  }, [user?.id, household?.id, household?.accountType, activeSignal, activeProfileId]);

  const invitePerson = useCallback(async (name: string) => {
    const result = await inviteFamilyMemberRequest(name);
    setFamilyPeople(result.people);
    const dek = await requireDek();
    const wrap = await wrapDek(dek, result.inviteCode);
    await uploadInviteWrap({
      inviteCode: result.inviteCode,
      salt: wrap.salt,
      wrappedDek: wrap.wrappedDek,
    });
    return { inviteCode: result.inviteCode };
  }, []);

  const value = useMemo(
    () => ({
      isReady,
      user,
      household,
      cloudMembers,
      familyPeople,
      register,
      login,
      confirmSetup,
      verifyLogin,
      createHousehold,
      prepareLinkedBudget,
      rotateInvite,
      pushBudget,
      invitePerson,
      logout,
      activateForProfile,
      profileHasCloud: hasStoredSession,
    }),
    [
      isReady,
      user,
      household,
      cloudMembers,
      familyPeople,
      register,
      login,
      confirmSetup,
      verifyLogin,
      createHousehold,
      prepareLinkedBudget,
      rotateInvite,
      pushBudget,
      invitePerson,
      logout,
      activateForProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}

export { apiErrorMessage };
