import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

export type AdminAuthStatus =
  | 'restoring-session'
  | 'signed-out'
  | 'checking-authorization'
  | 'authorized'
  | 'not-authorized'
  | 'session-error';

interface AdminAuthState {
  status: AdminAuthStatus;
  errorMessage: string | null;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error: string | null }>;
  signOut: () => Promise<void>;
  retryAuthorization: () => void;
}

const SESSION_ERROR_MESSAGE =
  'We could not verify your authorization right now. For safety, access stays locked. Please try again.';

function describeAuthError(message: string): string {
  if (/invalid login credentials/i.test(message)) {
    return 'Incorrect email or password. Please try again.';
  }
  if (/email not confirmed/i.test(message)) {
    return 'This email has not been confirmed yet. Please confirm it before signing in.';
  }
  if (/too many requests/i.test(message)) {
    return 'Too many sign-in attempts. Please wait a moment and try again.';
  }
  return 'Sign-in failed. Please try again.';
}

export function useAdminAuth(): AdminAuthState {
  const [status, setStatus] = useState<AdminAuthStatus>('restoring-session');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const verifyAuthorization = useCallback(async () => {
    setStatus('checking-authorization');
    setErrorMessage(null);
    try {
      const { data, error } = await supabase.rpc('is_current_user_admin_1');
      if (!isMountedRef.current) return;
      if (error) {
        setStatus('session-error');
        setErrorMessage(SESSION_ERROR_MESSAGE);
        return;
      }
      // Fail closed on any unexpected result shape (boolean true is the only pass).
      setStatus(data === true ? 'authorized' : 'session-error');
      if (data !== true) setErrorMessage(SESSION_ERROR_MESSAGE);
    } catch {
      if (!isMountedRef.current) return;
      setStatus('session-error');
      setErrorMessage(SESSION_ERROR_MESSAGE);
    }
  }, []);

  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        if (data.session) {
          void verifyAuthorization();
        } else {
          setStatus('signed-out');
        }
      })
      .catch(() => {
        if (!active) return;
        setStatus('session-error');
        setErrorMessage(SESSION_ERROR_MESSAGE);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT') {
        setStatus('signed-out');
        setErrorMessage(null);
        return;
      }
      if (event === 'SIGNED_IN' && session) {
        void verifyAuthorization();
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [verifyAuthorization]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { ok: false, error: describeAuthError(error.message) };
    // onAuthStateChange drives the authorization check; a direct call also
    // guards against a missed event (e.g. the listener mounted late).
    await verifyAuthorization();
    return { ok: true, error: null };
  }, [verifyAuthorization]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    if (!isMountedRef.current) return;
    setStatus('signed-out');
    setErrorMessage(null);
  }, []);

  const retryAuthorization = useCallback(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (!isMountedRef.current) return;
      if (data.session) void verifyAuthorization();
      else setStatus('signed-out');
    });
  }, [verifyAuthorization]);

  return { status, errorMessage, signIn, signOut, retryAuthorization };
}
