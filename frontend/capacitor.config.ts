import type { CapacitorConfig } from '@capacitor/cli';

const hostedUrl = process.env.CAPACITOR_SERVER_URL;

const config: CapacitorConfig = {
  appId: process.env.CAPACITOR_APP_ID || 'com.wandrai.travel',
  appName: 'WandrAI',
  webDir: 'mobile',
  loggingBehavior: process.env.NODE_ENV === 'production' ? 'none' : 'debug',
  server: hostedUrl
    ? {
        url: hostedUrl,
        cleartext: hostedUrl.startsWith('http://'),
        errorPath: 'offline.html',
      }
    : undefined,
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#FAF6EE',
  },
  android: {
    backgroundColor: '#FAF6EE',
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#2E1E12',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#2E1E12',
    },
  },
};

export default config;
