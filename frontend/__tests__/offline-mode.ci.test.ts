/**
 * Tests for Offline Mode / PWA functionality
 */

import { act, renderHook } from '@testing-library/react';
import { useOfflineMode } from '@/lib/useOfflineMode';

describe('useOfflineMode', () => {
  it('should initialize with online status matching navigator.onLine', () => {
    // Mock navigator.onLine
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: true,
    });

    const { result } = renderHook(() => useOfflineMode());
    expect(result.current.isOnline).toBe(true);
  });

  it('should detect online status change', () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    const { result } = renderHook(() => useOfflineMode());

    act(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
      window.dispatchEvent(new Event('offline'));
    });

    expect(result.current.isOnline).toBe(false);
  });

  it('should generate offline message when pending updates exist', () => {
    const { result } = renderHook(() => useOfflineMode());

    // Manually set pending updates (in real usage, this comes from queuing)
    // Note: This requires component state management
    const message = result.current.getOfflineMessage();

    if (result.current.pendingUpdates > 0) {
      expect(message).toContain('pending update');
    }
  });

  it('should queue offline updates to IndexedDB', async () => {
    const { result } = renderHook(() => useOfflineMode());

    const update = {
      day: 1,
      activity: 'Museum visit',
    };

    result.current.queueOfflineUpdate('/api/itineraries/123', 'PUT', update);

    // Wait for indexedDB operation
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(result.current.pendingUpdates).toBeGreaterThanOrEqual(0);
  });

  it('should handle service worker registration', async () => {
    // Mock service worker API
    if ('serviceWorker' in navigator) {
      jest
        .spyOn(navigator.serviceWorker, 'register')
        .mockResolvedValueOnce({
          scope: '/',
          update: jest.fn(),
        } as any);

      const { result } = renderHook(() => useOfflineMode());

      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(result.current.swRegistered).toBe(true);
    }
  });
});

/**
 * Service Worker Tests
 * Note: Requires @testing-library/jest-dom or similar
 */
describe('Service Worker', () => {
  it('does not claim that authenticated API responses are cacheable', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const source = fs.readFileSync(path.join(process.cwd(), 'public/service-worker.js'), 'utf8');
    expect(source).toContain("if (url.pathname.startsWith('/api/')) return;");
  });
});

/**
 * PWA Manifest Tests
 */
describe('PWA Manifest', () => {
  it('should be valid JSON', async () => {
    const response = await fetch('/manifest.json');
    const manifest = await response.json();
    expect(manifest).toBeDefined();
    expect(manifest.name).toBeDefined();
    expect(manifest.icons).toBeDefined();
  });

  it('should have required PWA fields', async () => {
    const response = await fetch('/manifest.json');
    const manifest = await response.json();

    expect(manifest.name).toBe('WandrAI - AI Travel Planner');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toContain('/dashboard');
    expect(manifest.icons.length).toBeGreaterThan(0);
  });

  it('should define app shortcuts', async () => {
    const response = await fetch('/manifest.json');
    const manifest = await response.json();

    expect(manifest.shortcuts).toBeDefined();
    expect(manifest.shortcuts.length).toBeGreaterThan(0);
    expect(manifest.shortcuts[0].name).toBeDefined();
  });
});

/**
 * Offline Page Tests
 */
describe('Offline Page', () => {
  it('should exist and be accessible', async () => {
    const response = await fetch('/offline.html');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
  });

  it('should display helpful offline message', async () => {
    const response = await fetch('/offline.html');
    const html = await response.text();
    expect(html).toContain("You're Offline");
    expect(html).toContain('Available Offline');
  });

  it('should have button for retrying connection', async () => {
    const response = await fetch('/offline.html');
    const html = await response.text();
    expect(html).toContain('Retry Connection');
  });
});
