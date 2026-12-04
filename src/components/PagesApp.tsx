import { createClient } from '@supabase/supabase-js';
import type { User } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import type { AuthUser, signInUser, signUpUser } from '../utils/api';
import { LandingPage } from './LandingPage';

const supabase = import.meta.env.VITE_AUTH_MODE === 'supabase'
  ? createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLIC_KEY, {
      auth: {
        flowType: 'implicit',
        storage: window.sessionStorage,
        storageKey: 'amzn-copilot-preview-auth',
      },
    })
  : null;

function toAuthUser(user: User): AuthUser {
  const email = user.email ?? '';
  return {
    id: user.id,
    email,
    fullName: typeof user.user_metadata.full_name === 'string'
      ? user.user_metadata.full_name
      : email,
  };
}

export function PagesApp() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');

  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session ? toAuthUser(session.user) : null);
      setInitializing(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  if (!supabase) return null;
  const auth = supabase.auth;

  const signUp: typeof signUpUser = async ({ email, password, fullName }) => {
    const { data, error } = await auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName.trim().slice(0, 120) },
        emailRedirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href,
      },
    });
    if (error) throw error;
    if (!data.session) {
      return {
        requiresEmailConfirmation: true,
        message: 'Check your email for a confirmation link, then return here to sign in.',
      };
    }
    return { token: data.session.access_token, user: toAuthUser(data.session.user) };
  };

  const signIn: typeof signInUser = async ({ email, password }) => {
    const { data, error } = await auth.signInWithPassword({ email, password });
    if (error) throw error;
    return { token: data.session.access_token, user: toAuthUser(data.user) };
  };

  async function signOut() {
    setSigningOut(true);
    setSignOutError('');
    try {
      const { error } = await auth.signOut({ scope: 'local' });
      if (error) throw error;
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Sign-out failed. Try again.');
    } finally {
      setSigningOut(false);
    }
  }

  if (!initializing && !user) {
    return (
      <LandingPage signUp={signUp} signIn={signIn} onAuthenticated={(_token, nextUser) => setUser(nextUser)} />
    );
  }

  return (
    <main className="min-h-screen bg-canvas flex items-center justify-center p-6">
      <section className="bg-surface border border-divider rounded-lg p-6 max-w-md w-full">
        {user ? (
          <>
            <h1 className="text-xl font-semibold text-ink">Copilot preview</h1>
            <p className="mt-2 text-sm text-ink break-words">Signed in as {user.email}.</p>
            <p className="mt-4 text-sm text-ink">File uploads, opportunity analysis, and proposal generation are available in the server-backed workspace.</p>
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className="mt-5 rounded-lg border border-divider px-4 py-2 text-sm font-semibold text-ink disabled:opacity-60"
            >
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
            {signOutError && <p className="mt-2 text-sm text-on-critical" role="alert">{signOutError}</p>}
          </>
        ) : (
          <p role="status" className="text-sm text-ink">Checking your sign-in…</p>
        )}
      </section>
    </main>
  );
}
