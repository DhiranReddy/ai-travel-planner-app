import type { CapacitorConfig } from '@capacitor/cli';
import { KeyboardResize } from '@capacitor/keyboard';

const hostedUrl = process.env.CAPACITOR_SERVER_URL;

const config: CapacitorConfig = {
  appId: process.env.CAPACITOR_APP_ID || 'com.wandrai.travel',
  appName: 'WandrAI',
  webDir: 'mobile',
  loggingBehavior: process.env.NODE_ENV === 'production' ? 'none' : 'debug',
  server: hostedUrl
    ? {
        // Open on Home, not the marketing page; signed-out people are sent on to sign in.
        url: new URL('/dashboard', hostedUrl).href,
        cleartext: hostedUrl.startsWith('http://'),
        errorPath: 'offline.html',
      }
    : undefined,
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#f8f8f8',
  },
  android: {
    backgroundColor: '#f8f8f8',
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      // The page hides it as soon as it has drawn (NativeAppBridge); this is only the fallback.
      launchShowDuration: 4000,
      launchFadeOutDuration: 200,
      backgroundColor: '#0b2e28',
      showSpinner: false,
    },
    StatusBar: {
      // Dark text on white, matching the app header from the first frame.
      style: 'LIGHT',
      backgroundColor: '#ffffff',
    },
    Keyboard: {
      // Shrink the whole web view, so fixed bars and focused fields stay above the keyboard.
      resize: KeyboardResize.Native,
      resizeOnFullScreen: true,
    },
  },
};

export default config;
