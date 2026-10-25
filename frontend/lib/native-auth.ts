import { Capacitor } from '@capacitor/core';

const ACCESS_KEY = 'wandrai_access_token';
const REFRESH_KEY = 'wandrai_refresh_token';

export const isNativeApp = () => Capacitor.isNativePlatform();

async function storage() {
  const { SecureStorage, KeychainAccess } = await import('@aparajita/capacitor-secure-storage');
  await SecureStorage.setKeyPrefix('wandrai_');
  await SecureStorage.setDefaultKeychainAccess(KeychainAccess.whenUnlockedThisDeviceOnly);
  return SecureStorage;
}

export async function getNativeAccessToken(): Promise<string | null> {
  if (!isNativeApp()) return null;
  return (await (await storage()).get(ACCESS_KEY)) as string | null;
}

export async function getNativeRefreshToken(): Promise<string | null> {
  if (!isNativeApp()) return null;
  return (await (await storage()).get(REFRESH_KEY)) as string | null;
}

export async function storeNativeTokens(accessToken?: string, refreshToken?: string): Promise<void> {
  if (!isNativeApp() || !accessToken || !refreshToken) return;
  const secureStorage = await storage();
  await Promise.all([
    secureStorage.set(ACCESS_KEY, accessToken),
    secureStorage.set(REFRESH_KEY, refreshToken),
  ]);
}

export async function clearNativeTokens(): Promise<void> {
  if (!isNativeApp()) return;
  const secureStorage = await storage();
  await Promise.allSettled([
    secureStorage.remove(ACCESS_KEY),
    secureStorage.remove(REFRESH_KEY),
  ]);
}
