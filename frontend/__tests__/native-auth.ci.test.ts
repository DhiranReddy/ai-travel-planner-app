const store = new Map<string, string>();
// Stands in for the Capacitor plugin proxy: any property, `then` included, is a native call, and
// `then` is not implemented. This is what broke sign-in in the Android and iOS apps.
const SecureStorage = new Proxy(
  {
    setKeyPrefix: async () => undefined,
    setDefaultKeychainAccess: async () => undefined,
    get: async (key: string) => store.get(key) ?? null,
    set: async (key: string, value: string) => void store.set(key, value),
    remove: async (key: string) => void store.delete(key),
  } as Record<string, unknown>,
  {
    get(target, prop) {
      if (prop === 'then') throw new Error('"SecureStorage.then()" is not implemented on android');
      return target[prop as string];
    },
  },
);

jest.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
jest.mock('@aparajita/capacitor-secure-storage', () => ({
  SecureStorage,
  KeychainAccess: { whenUnlockedThisDeviceOnly: 0 },
}));

import { clearNativeTokens, getNativeAccessToken, getNativeRefreshToken, storeNativeTokens } from '@/lib/native-auth';

describe('native token storage', () => {
  beforeEach(() => store.clear());

  it('reads as signed out before any sign-in', async () => {
    await expect(getNativeAccessToken()).resolves.toBeNull();
  });

  it('stores, reads and clears tokens without awaiting the plugin itself', async () => {
    await storeNativeTokens('access-1', 'refresh-1');
    await expect(getNativeAccessToken()).resolves.toBe('access-1');
    await expect(getNativeRefreshToken()).resolves.toBe('refresh-1');
    await clearNativeTokens();
    await expect(getNativeAccessToken()).resolves.toBeNull();
  });
});
