import type { APIRoute } from 'astro';
import { INDUSTRIES } from '../data/industries';
import { SERVICES } from '../data/services';

/**
 * The pages we want found on Google, including every industry page. Links in a sitemap must be full addresses, so
 * it stays empty until the live address is set (site.url in src/config.ts). Then submit
 * https://<your domain>/sitemap.xml in Google Search Console.
 */
const PAGES = [
  '/',
  '/services', ...SERVICES.map((s) => `/services/${s.slug}`),
  '/industries', ...INDUSTRIES.map((i) => `/industries/${i.slug}`),
  '/fix', '/cad', '/production',
  '/terms', '/privacy', '/refunds',
];

export const GET: APIRoute = ({ site }) => {
  const urls = site ? PAGES.map((p) => `  <url><loc>${new URL(p, site).href}</loc></url>`).join('\n') : '';
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
