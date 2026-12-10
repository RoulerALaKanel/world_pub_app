import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { Session, User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { supabase } from '../lib/supabase';
import { Profile } from '../lib/database.types';
import { withRetry } from '../lib/apiClient';
import { cache, CacheTTL } from '../lib/cache';
import { logger } from '../lib/logger';
import { unregisterPush } from '../lib/push';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  /** needsConfirmation: account created without a session, the email must be confirmed first */
  signUp: (email: string, password: string) => Promise<{ error: Error | null; needsConfirmation: boolean }>;
  resendConfirmation: (email: string) => Promise<{ error: Error | null }>;
  /** Exchange the code from the confirmation link (worldpub://auth/confirm?code=…) for a session */
  confirmEmail: (code: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

const profileCacheKey = (uid: string) => `profile:${uid}`;

const toError = (err: unknown) => (err instanceof Error ? err : new Error(String(err)));

/**
 * Where the confirmation email link sends the user once the address is confirmed:
 * worldpub://auth/confirm in a store build, exp://…/--/auth/confirm in Expo Go,
 * https://<site>/auth/confirm on web. Must be listed in the project's Redirect URLs
 * (Supabase > Authentication > URL Configuration), otherwise Supabase falls back to the Site URL.
 */
const confirmRedirectUrl = () => Linking.createURL('/auth/confirm');

async function fetchProfileWithRetry(userId: string): Promise<Profile | null> {
  const cacheKey = profileCacheKey(userId);
  const cached = cache.get<Profile>(cacheKey);
  if (cached) return cached;

  const data = await withRetry(async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw error;
    return data as Profile | null;
  });

  if (data) cache.set(cacheKey, data, CacheTTL.MEDIUM);
  return data;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Initialisation de la session au démarrage
    supabase.auth.getSession()
      .then(({ data: { session: initialSession } }) => {
        setSession(initialSession);
        setUser(initialSession?.user ?? null);
        if (initialSession?.user) {
          fetchProfileWithRetry(initialSession.user.id)
            .then(setProfile)
            .catch((err) => logger.captureError('auth_initial_profile_fetch', err))
            .finally(() => setLoading(false));
        } else {
          setLoading(false);
        }
      })
      .catch((err) => {
        logger.captureError('auth_get_session', err);
        setLoading(false);
      });

    // Listener sur les changements d'état d'authentification.
    // IMPORTANT : le callback doit rester synchrone. supabase-js l'appelle en tenant
    // son verrou d'auth ; un appel Supabase attendu ici (from(), getSession()…) attend
    // ce même verrou → interblocage, `loading` reste à true et l'app reste sur le spinner.
    // Le chargement du profil est donc reporté hors du callback (setTimeout).
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, newSession) => {
        setSession(newSession);
        setUser(newSession?.user ?? null);

        if (!newSession?.user) {
          setProfile(null);
          setLoading(false);
          return;
        }

        const uid = newSession.user.id;
        setTimeout(() => {
          cache.invalidate(profileCacheKey(uid));
          fetchProfileWithRetry(uid)
            .then(setProfile)
            .catch((profileErr) =>
              logger.captureError('auth_state_change_profile_fetch', profileErr, { event }))
            .finally(() => setLoading(false));
        }, 0);
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await withRetry(() =>
        supabase.auth.signInWithPassword({ email, password })
      );
      if (error) logger.warn('auth_sign_in_failed', { email });
      return { error: error ?? null };
    } catch (err) {
      logger.captureError('auth_sign_in_error', err);
      return { error: err instanceof Error ? err : new Error(String(err)) };
    }
  };

  const signUp = async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: confirmRedirectUrl() },
      });
      if (error) logger.warn('auth_sign_up_failed', { email });
      return { error: error ?? null, needsConfirmation: !error && !data.session };
    } catch (err) {
      logger.captureError('auth_sign_up_error', err);
      return { error: toError(err), needsConfirmation: false };
    }
  };

  const resendConfirmation = async (email: string) => {
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: confirmRedirectUrl() },
      });
      if (error) logger.warn('auth_resend_confirmation_failed', { status: error.status });
      return { error: error ?? null };
    } catch (err) {
      logger.captureError('auth_resend_confirmation_error', err);
      return { error: toError(err) };
    }
  };

  const confirmEmail = async (code: string) => {
    try {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) logger.warn('auth_confirm_email_failed', { status: error.status, message: error.message });
      return { error: error ?? null };
    } catch (err) {
      logger.captureError('auth_confirm_email_error', err);
      return { error: toError(err) };
    }
  };

  const signOut = async () => {
    if (user) cache.invalidate(profileCacheKey(user.id));
    // The phone must stop receiving this account's notifications (needs the session, so before signing out)
    await unregisterPush();
    try {
      await supabase.auth.signOut();
    } catch (err) {
      logger.captureError('auth_sign_out_error', err);
    }
    setProfile(null);
  };

  const refreshProfile = async () => {
    if (!user) return;
    cache.invalidate(profileCacheKey(user.id));
    try {
      setProfile(await fetchProfileWithRetry(user.id));
    } catch (err) {
      logger.captureError('auth_refresh_profile', err);
    }
  };

  return (
    <AuthContext.Provider value={{
      user, session, profile, loading, signIn, signUp, resendConfirmation, confirmEmail, signOut, refreshProfile,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
