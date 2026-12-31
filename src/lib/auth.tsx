import type { Session } from '@supabase/supabase-js';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { friendlyError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

type Auth = {
  /** False when no backend is configured; the app then shows sample data. */
  enabled: boolean;
  loading: boolean;
  session: Session | null;
  signIn: (email: string, password: string) => Promise<string | null>;
  /** Resolves to an error message, or null. `needsConfirmation` is set when the user must confirm by email. */
  signUp: (name: string, email: string, password: string) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
  /** True while a password reset has verified the email code but the new password is not saved yet. */
  recovering: boolean;
  /** Emails a password reset code. Resolves to an error message, or null. */
  sendPasswordReset: (email: string) => Promise<string | null>;
  /** Checks the emailed code, then saves the new password and signs the user in. Resolves to an error message, or null. */
  resetPassword: (email: string, code: string, password: string) => Promise<string | null>;
  /** Abandons a reset that already verified the code, so the user is not left signed in without a new password. */
  cancelPasswordReset: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(supabase !== null);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const value: Auth = {
    enabled: supabase !== null,
    loading,
    session,
    signIn: async (email, password) => {
      const { error } = await supabase!.auth.signInWithPassword({ email, password });
      return error && friendlyError(error, 'We could not sign you in. Try again in a few minutes.');
    },
    signUp: async (name, email, password) => {
      const { data, error } = await supabase!.auth.signUp({ email, password, options: { data: { full_name: name } } });
      return { error: error && friendlyError(error, 'We could not create your account. Try again in a few minutes.'), needsConfirmation: !error && !data.session };
    },
    signOut: async () => {
      await supabase!.auth.signOut();
    },
    recovering,
    sendPasswordReset: async (email) => {
      const { error } = await supabase!.auth.resetPasswordForEmail(email);
      return error && friendlyError(error, 'We could not send the email. Try again in a few minutes.');
    },
    resetPassword: async (email, code, password) => {
      // Verifying the code signs the user in. Hold them on the reset screen until the new password is saved.
      setRecovering(true);
      const { data: current } = await supabase!.auth.getSession();
      if (!current.session) {
        const { error } = await supabase!.auth.verifyOtp({ email, token: code, type: 'recovery' });
        if (error) {
          setRecovering(false);
          return friendlyError(error, 'We could not check that code. Try again in a few minutes.');
        }
      }
      const { error } = await supabase!.auth.updateUser({ password });
      if (error) return friendlyError(error, 'We could not save your new password. Try again in a few minutes.');
      setRecovering(false);
      return null;
    },
    cancelPasswordReset: async () => {
      if (recovering) await supabase!.auth.signOut();
      setRecovering(false);
    },
  };

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const auth = use(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside AuthProvider');
  return auth;
}
