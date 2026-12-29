import { PropsWithChildren, createContext, useContext, useEffect, useState } from 'react';
import { Session } from '@supabase/supabase-js';
import supabase from './superbase';

type AuthData = {
  session: Session | null;
  loading: boolean;
  onboarded: boolean;
  setOnboarded: (v: boolean) => void;
};

const AuthContext = createContext<AuthData>({
  session: null,
  loading: true,
  onboarded: false,
  setOnboarded: () => {},
});

export default function AuthProvider2({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [onboarded, setOnboarded] = useState(false);

  async function ensureUserRow(userId: string) {
    const { error } = await supabase.from('users').upsert(
      {
        id: userId,
        first_name: 'Unknown',
        last_name: 'Unknown',
      },
      { onConflict: 'id', ignoreDuplicates: true }
    );

    if (error) {
      console.error('Error creating user profile:', error);
    }
  }

  async function loadOnboardingStatus(userId: string, isMounted: () => boolean) {
    await ensureUserRow(userId);
    const { data: profile, error } = await supabase
      .from('users')
      .select('has_onboarded')
      .eq('id', userId)
      .maybeSingle();

    if (!isMounted()) return;
    if (!error && profile) {
      setOnboarded(Boolean(profile.has_onboarded));
    } else {
      setOnboarded(false);
    }
  }

  useEffect(() => {
    let mounted = true;
    const isMounted = () => mounted;

    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;

        setSession(data.session);
        if (data.session?.user) {
          await loadOnboardingStatus(data.session.user.id, isMounted);
        } else {
          setOnboarded(false);
        }
      } catch (e) {
        console.error('Initial session load error:', e);
        if (mounted) setOnboarded(false);
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      (async () => {
        try {
          if (!mounted) return;
          setSession(newSession);

          if (newSession?.user) {
            await loadOnboardingStatus(newSession.user.id, isMounted);
          } else {
            setOnboarded(false);
          }
        } catch (e) {
          console.error('Auth state change error:', e);
          if (mounted) setOnboarded(false);
        }
      })();
    });

    return () => {
      mounted = false;
      sub.subscription?.unsubscribe?.();
    };
  }, []);

  return (
    <AuthContext.Provider value={{ session, loading, onboarded, setOnboarded }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
