import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { isReportable } from '@/lib/error-tracking';
import { categoryKind } from '@/components/DynamicImage';

describe('robots and sitemap', () => {
  it('keeps signed-in pages and private links out of search', () => {
    const rules = robots().rules as { disallow: string[] };
    for (const path of ['/dashboard', '/trips', '/shared', '/invitations', '/settings']) {
      expect(rules.disallow).toContain(path);
    }
    expect(robots().sitemap).toMatch(/\/sitemap\.xml$/);
  });

  it('lists only public pages', () => {
    const urls = sitemap().map((entry) => new URL(entry.url).pathname);
    expect(urls).toEqual(['/', '/register', '/login', '/privacy', '/terms']);
  });
});

describe('error reporting filter', () => {
  const httpError = (status: number) => Object.assign(new Error('http'), { response: { status } });

  it('reports code errors and server errors', () => {
    expect(isReportable(new TypeError('x is undefined'))).toBe(true);
    expect(isReportable(httpError(500))).toBe(true);
  });

  it('skips expected answers, network drops and non-errors', () => {
    expect(isReportable(httpError(404))).toBe(false);
    expect(isReportable(httpError(401))).toBe(false);
    expect(isReportable(Object.assign(new Error('offline'), { code: 'ERR_NETWORK' }))).toBe(false);
    expect(isReportable({ message: 'plain object' })).toBe(false);
  });
});

describe('stop placeholder icon', () => {
  it('picks an icon from the stop category', () => {
    expect(categoryKind('Lunch at MTR')).toBe('food');
    expect(categoryKind('Hotel check-in')).toBe('stay');
    expect(categoryKind('Transfer to airport')).toBe('transport');
    expect(categoryKind('Mysore Palace')).toBe('sight');
    expect(categoryKind('Forest walk')).toBe('sight');
    expect(categoryKind('Brindavan Gardens')).toBe('nature');
  });
});
