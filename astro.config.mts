import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  site: 'https://betterallen.org',
  output: 'static',
  redirects: {
    '/government': '/government/elected-officials',
    '/about': '/about/allen',
    // T7 (#33): Filipino twins of the layout redirects above.
    '/fil/government': '/fil/government/elected-officials',
    '/fil/about': '/fil/about/allen',
  },
  integrations: [react(), sitemap()],
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'fil'],
    routing: {
      prefixDefaultLocale: false,
    },
  },
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  },
});
