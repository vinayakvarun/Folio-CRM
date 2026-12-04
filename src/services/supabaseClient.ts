import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseEnvConfig {
  url: string;
  anonKey: string;
  configured: boolean;
}

const PLACEHOLDER_MARKERS = [
  'your-project-ref',
  'your-supabase',
  'my_supabase',
  'placeholder',
];

export function parseSupabaseEnv(
  urlRaw: string | undefined,
  anonKeyRaw: string | undefined,
): SupabaseEnvConfig {
  const url = (urlRaw ?? '').trim();
  const anonKey = (anonKeyRaw ?? '').trim();

  if (!url || !anonKey) {
    return { url: '', anonKey: '', configured: false };
  }

  const lowerUrl = url.toLowerCase();
  const lowerKey = anonKey.toLowerCase();
  if (
    PLACEHOLDER_MARKERS.some(
      (marker) => lowerUrl.includes(marker) || lowerKey.includes(marker),
    )
  ) {
    return { url: '', anonKey: '', configured: false };
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { url: '', anonKey: '', configured: false };
    }
  } catch {
    return { url: '', anonKey: '', configured: false };
  }

  return { url, anonKey, configured: true };
}

function readViteEnv(): SupabaseEnvConfig {
  const env =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env as Record<string, string | undefined>)
      : {};
  return parseSupabaseEnv(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
}

const envConfig = readViteEnv();

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return envConfig.configured;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!envConfig.configured) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(envConfig.url, envConfig.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}
