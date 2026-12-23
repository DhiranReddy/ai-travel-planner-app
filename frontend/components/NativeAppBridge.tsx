'use client';

import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { routeFromDeepLink } from '@/lib/deep-link';

export function NativeAppBridge() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    // Dark text on white, matching the app's white header (Style.Light means a light background).
    void StatusBar.setStyle({ style: Style.Light });
    if (Capacitor.getPlatform() === 'android') void StatusBar.setBackgroundColor({ color: '#ffffff' });
    void SplashScreen.hide();

    const backListener = App.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) window.history.back();
      else void App.minimizeApp();
    });

    const linkListener = App.addListener('appUrlOpen', ({ url }) => {
      const route = routeFromDeepLink(url);
      if (route) window.location.assign(route);
    });

    return () => {
      void backListener.then((listener) => listener.remove());
      void linkListener.then((listener) => listener.remove());
    };
  }, []);

  return null;
}
