import preact from '@astrojs/preact';
import { defineConfig } from 'astro/config';
import { site } from './src/config.ts';

export default defineConfig({
  site: site.url || undefined,
  integrations: [preact()],
  vite: { worker: { format: 'es' } },
});
