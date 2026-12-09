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

    void StatusBar.setStyle({ style: Style.Dark });
    void StatusBar.setBackgroundColor({ color: '#292928' });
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
