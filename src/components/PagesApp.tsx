import { createClient } from '@supabase/supabase-js';
import type { Session, User } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import type { AuthUser, signInUser, signUpUser } from '../utils/api';
import App from '../App';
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
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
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
    const { error } = await auth.signOut({ scope: 'local' });
    if (error) throw error;
  }

  if (initializing) {
    return (
      <main className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <p role="status" className="text-sm text-ink">Checking your sign-in…</p>
      </main>
    );
  }

  if (!session) {
    return <LandingPage signUp={signUp} signIn={signIn} />;
  }

  return (
    <App
      key={session.user.id}
      hostedAuth={{ token: session.access_token, user: toAuthUser(session.user), signOut }}
    />
  );
}
