import type { MetadataRoute } from 'next';
import { siteOrigin } from '@/lib/site-metadata';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/'] },
    ...(origin ? { sitemap: origin + '/sitemap.xml' } : {}),
  };
}
