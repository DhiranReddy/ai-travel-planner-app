import { routeFromDeepLink } from '@/lib/deep-link';

describe('native deep links', () => {
  it('maps custom scheme hosts into app routes', () => {
    expect(routeFromDeepLink('wandrai://trips/abc?new=true')).toBe('/trips/abc?new=true');
    expect(routeFromDeepLink('wandrai://invitations/token-123')).toBe('/invitations/token-123');
    expect(routeFromDeepLink('https://app.example.com/shared/tok')).toBe('/shared/tok');
  });

  it('preserves safe universal-link paths and fragments', () => {
    expect(routeFromDeepLink('https://app.example.com/reset-password?token=abc#form'))
      .toBe('/reset-password?token=abc#form');
  });

  it('rejects unsupported schemes and routes', () => {
    expect(routeFromDeepLink('javascript:alert(1)')).toBeNull();
    expect(routeFromDeepLink('wandrai://admin/users')).toBeNull();
    expect(routeFromDeepLink('not a url')).toBeNull();
  });
});

describe('isPublicPath', () => {
  const { isPublicPath } = require('@/lib/api-client');
  it('keeps signed-out visitors on public pages and sends app pages to login', () => {
    expect(['/', '/register', '/login', '/verify-email', '/shared/abc', '/invitations/t1', '/passport/share/p1'].every(isPublicPath)).toBe(true);
    expect(['/dashboard', '/trips/1', '/settings'].some(isPublicPath)).toBe(false);
  });
});
