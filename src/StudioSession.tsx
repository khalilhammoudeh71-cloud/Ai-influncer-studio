import {lazy, Suspense, useState, useEffect} from 'react';
import type {User} from '@supabase/supabase-js';
import {Toaster} from 'react-hot-toast';
import {setActiveStorageUserId} from './utils/accountStorage';
import {setCreatorSession} from './utils/creatorProfile';
import {withDeadline} from './utils/requestDeadline';
import {supabase} from './lib/supabase';
import LandingView from './views/LandingView';
import PasswordRecoveryView from './views/PasswordRecoveryView';
import StudioLoadingShell from './components/StudioLoadingShell';

const Workspace = lazy(() => import('./App'));

export default function StudioSession() {
  return <>
    <SessionContent />
    <Toaster position="top-right" containerStyle={{ zIndex: 999999 }} toastOptions={{ duration: 4000, style: { background: '#1c1d22', color: '#fff', border: '1px solid rgba(255, 255, 255, 0.12)' } }} />
  </>;
}

function SessionContent() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [forceLanding, setForceLanding] = useState(localStorage.getItem('force_landing') === 'true');
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    return params.get('type') === 'recovery';
  });


  // Keep the app in sync with the real Supabase authentication session.
  useEffect(() => {
    let cancelled = false;
    let receivedAuthEvent = false;

    withDeadline(supabase.auth.getSession(), 'Session restoration timed out. Please sign in again.').then(({ data, error }) => {
      if (cancelled || receivedAuthEvent) return;
      if (error) console.error('[Auth] Could not restore session:', error.message);
      const sessionUser = data?.session?.user ?? null;
      setActiveStorageUserId(sessionUser?.id);
      setCreatorSession(sessionUser);
      setUser(sessionUser);
      setAuthLoading(false);
    }).catch((error) => {
      if (cancelled || receivedAuthEvent) return;
      console.error('[Auth] Could not restore session:', error);
      setActiveStorageUserId(null);
      setCreatorSession(null);
      setUser(null);
      setAuthLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      receivedAuthEvent = true;
      if (event === 'PASSWORD_RECOVERY') setIsPasswordRecovery(true);
      if (event === 'SIGNED_OUT') setIsPasswordRecovery(false);
      const sessionUser = session?.user ?? null;
      setActiveStorageUserId(sessionUser?.id);
      setCreatorSession(sessionUser);
      setUser(sessionUser);
      setAuthLoading(false);
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  if (authLoading) {
    return <StudioLoadingShell />;
  }

  if (isPasswordRecovery && user) {
    const clearRecoveryUrl = () => {
      const cleanUrl = new URL(window.location.href);
      ['code', 'type', 'token', 'token_hash', 'error', 'error_code', 'error_description'].forEach((key) => {
        cleanUrl.searchParams.delete(key);
      });
      cleanUrl.hash = '';
      window.history.replaceState({}, document.title, `${cleanUrl.pathname}${cleanUrl.search}`);
      setIsPasswordRecovery(false);
    };

    return (
      <PasswordRecoveryView
        onComplete={clearRecoveryUrl}
        onCancel={async () => {
          await supabase.auth.signOut();
          clearRecoveryUrl();
        }}
      />
    );
  }

  if (!user || forceLanding) {
    return <LandingView onGetStarted={() => { localStorage.removeItem('force_landing'); setForceLanding(false); }} />;
  }

  return <Suspense fallback={<StudioLoadingShell />}>
    <Workspace key={user.id} user={user} setUser={setUser} />
  </Suspense>;
}
