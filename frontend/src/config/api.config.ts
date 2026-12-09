/// <reference types="vite/client" />

export function normalizeApiBase(configured: string | undefined, production: boolean) {
  const base = configured?.trim().replace(/\/+$/, '');
  if (!base) return production ? '/api/v1' : 'http://localhost:4000/api/v1';
  // Legacy local .env uses the bare backend origin. Preserve custom/non-root API paths.
  if (/^https?:\/\/[^/?#]+$/i.test(base)) return `${base}/api/v1`;
  return base;
}

export const API_CONFIG = {
  baseUrl: normalizeApiBase(import.meta.env.VITE_API_BASE_URL, import.meta.env.PROD),
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || '',
  supabasePublishableKey:
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '',
};
