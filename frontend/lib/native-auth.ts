import { Capacitor } from '@capacitor/core';

const ACCESS_KEY = 'wandrai_access_token';
const REFRESH_KEY = 'wandrai_refresh_token';

export const isNativeApp = () => Capacitor.isNativePlatform();

type SecureStore = typeof import('@aparajita/capacitor-secure-storage').SecureStorage;

// The plugin is a native proxy that answers every property, `then` included, by calling into the
// native side. Resolving a promise with it directly makes JavaScript call `SecureStorage.then()`,
// which fails on Android and iOS. So it is always wrapped in a plain object before it is returned.
let ready: Promise<{ store: SecureStore }> | null = null;

async function setUp(): Promise<{ store: SecureStore }> {
  const { SecureStorage, KeychainAccess } = await import('@aparajita/capacitor-secure-storage');
  await SecureStorage.setKeyPrefix('wandrai_');
  await SecureStorage.setDefaultKeychainAccess(KeychainAccess.whenUnlockedThisDeviceOnly);
  return { store: SecureStorage };
}

function storage(): Promise<{ store: SecureStore }> {
  ready ??= setUp().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

// A token that can't be read counts as no token: the person sees the sign-in screen rather than
// every request failing.
async function readToken(key: string): Promise<string | null> {
  if (!isNativeApp()) return null;
  try {
    const { store } = await storage();
    return ((await store.get(key)) as string | null) ?? null;
  } catch {
    return null;
  }
}

export const getNativeAccessToken = () => readToken(ACCESS_KEY);
export const getNativeRefreshToken = () => readToken(REFRESH_KEY);

export async function storeNativeTokens(accessToken?: string, refreshToken?: string): Promise<void> {
  if (!isNativeApp() || !accessToken || !refreshToken) return;
  const { store: secureStorage } = await storage();
  await Promise.all([
    secureStorage.set(ACCESS_KEY, accessToken),
    secureStorage.set(REFRESH_KEY, refreshToken),
  ]);
}

export async function clearNativeTokens(): Promise<void> {
  if (!isNativeApp()) return;
  const { store: secureStorage } = await storage();
  await Promise.allSettled([
    secureStorage.remove(ACCESS_KEY),
    secureStorage.remove(REFRESH_KEY),
  ]);
}
