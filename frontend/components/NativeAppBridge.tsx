'use client';

import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Keyboard } from '@capacitor/keyboard';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { routeFromDeepLink } from '@/lib/deep-link';

export function NativeAppBridge() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const root = document.documentElement;
    root.classList.add('native-app', `platform-${Capacitor.getPlatform()}`);

    // Dark text on the light grey app bar (Style.Light means a light background).
    void StatusBar.setStyle({ style: Style.Light });
    if (Capacitor.getPlatform() === 'android') void StatusBar.setBackgroundColor({ color: '#f7f5f0' });
    void SplashScreen.hide();

    const backListener = App.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) window.history.back();
      else void App.minimizeApp();
    });

    const linkListener = App.addListener('appUrlOpen', ({ url }) => {
      const route = routeFromDeepLink(url);
      if (route) window.location.assign(route);
    });

    // Older installed builds load this same page without the keyboard plugin, so check first.
    const hasKeyboard = Capacitor.isPluginAvailable('Keyboard');
    const keyboardShown = hasKeyboard ? Keyboard.addListener('keyboardWillShow', () => root.classList.add('keyboard-open')) : null;
    const keyboardHidden = hasKeyboard ? Keyboard.addListener('keyboardWillHide', () => root.classList.remove('keyboard-open')) : null;
    // A "Done" bar above the keyboard on iOS, like native forms.
    if (hasKeyboard && Capacitor.getPlatform() === 'ios') void Keyboard.setAccessoryBarVisible({ isVisible: true }).catch(() => undefined);

    // A light tap under the finger for tabs, segmented controls and the main buttons, as
    // native controls give. Builds installed before the plugin was added skip it.
    const hasHaptics = Capacitor.isPluginAvailable('Haptics');
    const onPress = (event: PointerEvent) => {
      const target = (event.target as Element | null)?.closest?.('.mobile-bottom-nav a, [role="tab"], [role="radio"], [data-haptic], button.bg-signal, a.bg-signal');
      if (target && !(target as HTMLButtonElement).disabled) void Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
    };
    if (hasHaptics) document.addEventListener('pointerdown', onPress, { passive: true });

    return () => {
      if (hasHaptics) document.removeEventListener('pointerdown', onPress);
      void keyboardShown?.then((listener) => listener.remove());
      void keyboardHidden?.then((listener) => listener.remove());
      void backListener.then((listener) => listener.remove());
      void linkListener.then((listener) => listener.remove());
    };
  }, []);

  return null;
}
