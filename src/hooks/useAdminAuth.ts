import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

export type AdminAuthStatus =
  | 'restoring-session'
  | 'signed-out'
  | 'checking-authorization'
  | 'authorized'
  | 'not-authorized'
  | 'session-error';

export interface AdminSignInResult {
  ok: boolean;
  authorized: boolean;
  error: string | null;
}

interface AdminAuthState {
  status: AdminAuthStatus;
  errorMessage: string | null;
  signIn: (email: string, password: string) => Promise<AdminSignInResult>;
  signOut: () => Promise<void>;
  retryAuthorization: () => void;
}

const SESSION_ERROR_MESSAGE =
  'We could not verify your authorization right now. For safety, access stays locked. Please try again.';

const NOT_AUTHORIZED_MESSAGE =
  'This account is not authorized for the Private View. If you believe this is a mistake, contact the chapter administrator.';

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
  // Only the newest request may apply its result, and only while no sign-out
  // or newer check happened in the meantime — an older response can never
  // restore `authorized` after a newer sign-out.
  const requestIdRef = useRef(0);
  const authEpochRef = useRef(0);
  const inFlightRef = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const runAuthorizationCheck = useCallback(async (): Promise<boolean> => {
    const myRequestId = ++requestIdRef.current;
    const epochAtStart = authEpochRef.current;
    setStatus('checking-authorization');
    setErrorMessage(null);
    try {
      const { data, error } = await supabase.rpc('is_current_user_admin_1');
      const isStale =
        !isMountedRef.current ||
        myRequestId !== requestIdRef.current ||
        authEpochRef.current !== epochAtStart;
      if (isStale) return false;
      if (error) {
        setStatus('session-error');
        setErrorMessage(SESSION_ERROR_MESSAGE);
        return false;
      }
      if (data === true) {
        setStatus('authorized');
        setErrorMessage(null);
        return true;
      }
      if (data === false) {
        setStatus('not-authorized');
        setErrorMessage(null);
        return false;
      }
      setStatus('session-error');
      setErrorMessage(SESSION_ERROR_MESSAGE);
      return false;
    } catch {
      if (
        !isMountedRef.current ||
        myRequestId !== requestIdRef.current ||
        authEpochRef.current !== epochAtStart
      ) {
        return false;
      }
      setStatus('session-error');
      setErrorMessage(SESSION_ERROR_MESSAGE);
      return false;
    }
  }, []);

  const verifyAuthorization = useCallback((): Promise<boolean> => {
    // Reuse an in-flight check so the explicit call after sign-in and the
    // SIGNED_IN event do not issue duplicate RPCs.
    if (inFlightRef.current) return inFlightRef.current;
    const check = runAuthorizationCheck().finally(() => {
      inFlightRef.current = null;
    });
    inFlightRef.current = check;
    return check;
  }, [runAuthorizationCheck]);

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
    } = supabase.auth.onAuthStateChange((event) => {
      if (!active) return;
      if (event === 'SIGNED_OUT') {
        authEpochRef.current += 1;
        requestIdRef.current += 1;
        setStatus('signed-out');
        setErrorMessage(null);
        return;
      }
      if (event === 'SIGNED_IN') {
        void verifyAuthorization();
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [verifyAuthorization]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AdminSignInResult> => {
      // Authentication step: verifies credentials only.
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        return { ok: false, authorized: false, error: describeAuthError(error.message) };
      }
      // Authorization step: a successful password sign-in is NOT yet an
      // authorized Admin #1 login — only the RPC verdict decides.
      const authorized = await verifyAuthorization();
      if (authorized) {
        return { ok: true, authorized: true, error: null };
      }
      // The check already placed the UI in the matching locked state
      // (denied or verification-error); signIn never unlocks on its own.
      return { ok: false, authorized: false, error: NOT_AUTHORIZED_MESSAGE };
    },
    [verifyAuthorization],
  );

  const signOut = useCallback(async (): Promise<void> => {
    // Invalidate any in-flight authorization result up front, then sign out.
    authEpochRef.current += 1;
    requestIdRef.current += 1;
    try {
      await supabase.auth.signOut();
    } finally {
      // Frontend always returns to the locked state, even if the server
      // call failed — protected content must never remain rendered.
      if (isMountedRef.current) {
        setStatus('signed-out');
        setErrorMessage(null);
      }
    }
  }, []);

  const retryAuthorization = useCallback((): void => {
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!isMountedRef.current) return;
        if (data.session) {
          void verifyAuthorization();
        } else {
          setStatus('signed-out');
          setErrorMessage(null);
        }
      } catch {
        if (!isMountedRef.current) return;
        setStatus('session-error');
        setErrorMessage(SESSION_ERROR_MESSAGE);
      }
    })();
  }, [verifyAuthorization]);

  return { status, errorMessage, signIn, signOut, retryAuthorization };
}
