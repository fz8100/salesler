import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import withPWAInit from '@ducanh2912/next-pwa';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const withPWA = withPWAInit({
  dest: 'public',
  disable: process.env.NODE_ENV === 'development',
  register: true,
  cacheOnFrontEndNav: true,
  fallbacks: {
    document: '/~offline',
  },
  extendDefaultRuntimeCaching: true,
  workboxOptions: {
    runtimeCaching: [
      {
        urlPattern: /^https:\/\/[^/]+\/auth\//,
        handler: 'NetworkOnly',
        method: 'POST',
      },
      {
        urlPattern: /^https:\/\/[^/]+\/.*$/,
        handler: 'NetworkOnly',
        method: 'POST',
      },
      {
        urlPattern: /^https:\/\/[^/]+\/.*$/,
        handler: 'NetworkOnly',
        method: 'PATCH',
      },
      {
        urlPattern: /^https:\/\/[^/]+\/.*$/,
        handler: 'NetworkOnly',
        method: 'DELETE',
      },
      {
        urlPattern: /^https:\/\/[^/]+\/.*$/,
        handler: 'StaleWhileRevalidate',
        method: 'GET',
        options: {
          cacheName: 'api-cache',
          expiration: { maxEntries: 100, maxAgeSeconds: 5 * 60 },
        },
      },
      {
        urlPattern: /\.(?:js|css|woff2|png|svg|ico|webp)$/i,
        handler: 'CacheFirst',
        options: {
          cacheName: 'static-assets',
          expiration: { maxEntries: 200, maxAgeSeconds: 30 * 24 * 3600 },
        },
      },
    ],
  },
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
};

export default withNextIntl(withPWA(nextConfig));
