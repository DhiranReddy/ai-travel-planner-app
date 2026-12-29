import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

// Public pages may be indexed; everything behind sign-in may not.
// /shared stays crawlable so link-preview bots can read it; its pages carry noindex instead.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/dashboard',
        '/trips',
        '/itineraries',
        '/explore',
        '/saved',
        '/passport',
        '/participants',
        '/settings',
        '/invitations',
        '/reset-password',
        '/verify-email',
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
