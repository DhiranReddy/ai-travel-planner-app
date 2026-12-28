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
        // The start page is /dashboard, and iOS hands any full page load outside the start URL
        // to Safari (sign-in after an expired session, deep links). The whole host is the app.
        allowNavigation: [new URL(hostedUrl).hostname],
        cleartext: hostedUrl.startsWith('http://'),
        errorPath: 'offline.html',
      }
    : undefined,
  ios: {
    // The page pads itself for the notch and home bar (env(safe-area-inset-*) with viewport-fit=cover).
    // 'automatic' insets the web view as well, so every screen was taller than the phone and scrolled.
    contentInset: 'never',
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
      // Dark text on the light grey app bar from the first frame.
      style: 'LIGHT',
      backgroundColor: '#f7f5f0',
    },
    Keyboard: {
      // Shrink the whole web view, so fixed bars and focused fields stay above the keyboard.
      resize: KeyboardResize.Native,
      resizeOnFullScreen: true,
    },
  },
};

export default config;
