import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

// Public pages may be indexed; everything behind sign-in, and private share links, may not.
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
        '/shared',
        '/reset-password',
        '/verify-email',
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
