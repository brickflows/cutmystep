import type { APIRoute } from 'astro';

/** Search engines may read every public page, not the dashboard. Points them at the sitemap once the live address is set. */
export const GET: APIRoute = ({ site }) => {
  const lines = ['User-agent: *', 'Disallow: /app', ...(site ? [`Sitemap: ${new URL('/sitemap.xml', site).href}`] : [])];
  return new Response(`${lines.join('\n')}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
