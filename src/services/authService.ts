import type { User } from '@supabase/supabase-js';
import type { UserProfile } from '../types/crm';
import {
  mapProfileRow,
  type SupabaseProfileRow,
} from '../utils/supabaseMappers';
import { getSupabaseClient } from './supabaseClient';

export interface SignUpResult {
  profile: UserProfile | null;
  requiresEmailConfirmation: boolean;
}

function buildFallbackProfile(user: User): UserProfile {
  const metadataName =
    typeof user.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name.trim()
      : '';
  const email = user.email ?? '';
  const derivedName = metadataName || (email ? email.split('@')[0] : 'Team Member');

  return {
    id: user.id,
    fullName: derivedName,
    email,
    role: 'member',
  };
}

async function fetchProfileForUser(user: User): Promise<UserProfile> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return buildFallbackProfile(user);
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, role')
    .eq('id', user.id)
    .maybeSingle();

  if (error || !data) {
    return buildFallbackProfile(user);
  }

  return mapProfileRow(data as SupabaseProfileRow);
}

export const authService = {
  async getCurrentProfile(): Promise<UserProfile | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;

    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.user) {
      return null;
    }

    return fetchProfileForUser(data.session.user);
  },

  async signIn(email: string, password: string): Promise<UserProfile> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      throw new Error('Supabase is not configured.');
    }

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      throw new Error('Email and password are required.');
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error) {
      throw new Error(error.message);
    }

    if (!data.user) {
      throw new Error('Sign in did not return an active user session.');
    }

    return fetchProfileForUser(data.user);
  },

  async signUp(
    fullName: string,
    email: string,
    password: string,
  ): Promise<SignUpResult> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      throw new Error('Supabase is not configured.');
    }

    const cleanName = fullName.trim();
    const cleanEmail = email.trim();

    if (!cleanName) {
      throw new Error('Full name is required.');
    }
    if (!cleanEmail) {
      throw new Error('Email address is required.');
    }
    if (password.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          full_name: cleanName,
        },
      },
    });

    if (error) {
      throw new Error(error.message);
    }

    if (!data.session || !data.user) {
      return {
        profile: null,
        requiresEmailConfirmation: true,
      };
    }

    const profile = await fetchProfileForUser(data.user);
    return {
      profile,
      requiresEmailConfirmation: false,
    };
  },

  async signOut(): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw new Error(error.message);
    }
  },

  async listTeamProfiles(): Promise<Map<string, UserProfile>> {
    const supabase = getSupabaseClient();
    const map = new Map<string, UserProfile>();
    if (!supabase) return map;

    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, email, role');

    if (error || !data) {
      return map;
    }

    for (const row of data as SupabaseProfileRow[]) {
      const profile = mapProfileRow(row);
      map.set(profile.id, profile);
    }
    return map;
  },

  async getUserClockSpace(): Promise<unknown | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;

    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;

    const saved = data.user.user_metadata?.clock_space;
    return Array.isArray(saved) ? saved : null;
  },

  async saveUserClockSpace(clocks: unknown[]): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    await supabase.auth
      .updateUser({
        data: {
          clock_space: clocks,
        },
      })
      .catch(() => undefined);
  },

  async getUserDocumentPrefs(): Promise<unknown | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;

    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;

    const saved = data.user.user_metadata?.document_prefs;
    return saved && typeof saved === 'object' ? saved : null;
  },

  async saveUserDocumentPrefs(prefs: unknown): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    await supabase.auth
      .updateUser({
        data: {
          document_prefs: prefs,
        },
      })
      .catch(() => undefined);
  },

  onAuthStateChange(
    callback: (profile: UserProfile | null) => void,
  ): () => void {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return () => undefined;
    }

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        callback(null);
        return;
      }
      void fetchProfileForUser(session.user).then((profile) => {
        callback(profile);
      });
    });

    return () => {
      data.subscription.unsubscribe();
    };
  },
};
