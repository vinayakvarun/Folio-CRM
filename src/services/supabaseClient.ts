import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type SupabaseEnvReason =
  | 'ok'
  | 'missing'
  | 'placeholder'
  | 'swapped'
  | 'invalid_url';

export interface SupabaseEnvConfig {
  url: string;
  anonKey: string;
  configured: boolean;
  reason: SupabaseEnvReason;
}

const PLACEHOLDER_MARKERS = [
  'your-project-ref',
  'your-supabase',
  'my_supabase',
  'placeholder',
];

function stripSurroundingQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function parseSupabaseEnv(
  urlRaw: string | undefined,
  anonKeyRaw: string | undefined,
): SupabaseEnvConfig {
  const url = stripSurroundingQuotes(urlRaw ?? '');
  const anonKey = stripSurroundingQuotes(anonKeyRaw ?? '');

  if (!url || !anonKey) {
    return { url: '', anonKey: '', configured: false, reason: 'missing' };
  }

  const lowerUrl = url.toLowerCase();
  const lowerKey = anonKey.toLowerCase();
  if (
    PLACEHOLDER_MARKERS.some(
      (marker) => lowerUrl.includes(marker) || lowerKey.includes(marker),
    )
  ) {
    return { url: '', anonKey: '', configured: false, reason: 'placeholder' };
  }

  if (!isHttpUrl(url)) {
    const looksSwapped = isHttpUrl(anonKey);
    return {
      url: '',
      anonKey: '',
      configured: false,
      reason: looksSwapped ? 'swapped' : 'invalid_url',
    };
  }

  return { url, anonKey, configured: true, reason: 'ok' };
}

function readViteEnv(): SupabaseEnvConfig {
  // Access import.meta.env.VITE_* directly so Vite statically inlines them on production builds.
  const rawUrl =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_SUPABASE_URL as string | undefined)
      : undefined;
  const rawAnonKey =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
      : undefined;

  return parseSupabaseEnv(rawUrl, rawAnonKey);
}

const envConfig = readViteEnv();

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return envConfig.configured;
}

export function getSupabaseEnvReason(): SupabaseEnvReason {
  return envConfig.reason;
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
