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
    backgroundColor: '#f8f8f8',
  },
  android: {
    backgroundColor: '#f8f8f8',
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#292928',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#292928',
    },
  },
};

export default config;
