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
  /** Outcome-specific, user-safe message; null only on full success. */
  error: string | null;
}

/**
 * Outcome of one authorization check. Denial and verification failure are
 * deliberately distinct: only RPC boolean true authorizes, boolean false is a
 * clean denial, and failures must never be presented as proof of denial.
 */
type AuthorizationVerdict =
  | 'authorized'
  | 'not-authorized'
  | 'verification-failed'
  | 'superseded';

interface InFlightCheck {
  requestId: number;
  epoch: number;
  promise: Promise<AuthorizationVerdict>;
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

const SIGNOUT_ERROR_MESSAGE =
  'We could not confirm that this browser session was signed out. Please try again.';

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
  const inFlightRef = useRef<InFlightCheck | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const runAuthorizationCheck = useCallback(
    async (requestId: number, epoch: number): Promise<AuthorizationVerdict> => {
      const isCurrentContext = (): boolean =>
        isMountedRef.current && requestId === requestIdRef.current && epoch === authEpochRef.current;

      setStatus('checking-authorization');
      setErrorMessage(null);
      try {
        const { data, error } = await supabase.rpc('is_current_user_admin_1');
        if (!isCurrentContext()) return 'superseded';
        if (error) {
          setStatus('session-error');
          setErrorMessage(SESSION_ERROR_MESSAGE);
          return 'verification-failed';
        }
        if (data === true) {
          setStatus('authorized');
          setErrorMessage(null);
          return 'authorized';
        }
        if (data === false) {
          setStatus('not-authorized');
          setErrorMessage(null);
          return 'not-authorized';
        }
        setStatus('session-error');
        setErrorMessage(SESSION_ERROR_MESSAGE);
        return 'verification-failed';
      } catch {
        if (!isCurrentContext()) return 'superseded';
        setStatus('session-error');
        setErrorMessage(SESSION_ERROR_MESSAGE);
        return 'verification-failed';
      }
    },
    [],
  );

  const verifyAuthorization = useCallback((): Promise<AuthorizationVerdict> => {
    const epoch = authEpochRef.current;
    // Reuse an in-flight check only when it belongs to the current epoch; a
    // leftover promise from an earlier sign-in or epoch is ignored.
    const existing = inFlightRef.current;
    if (existing && existing.epoch === epoch) {
      return existing.promise;
    }
    // Allocate the request ID here so the registration and the stale-result
    // checks inside the running request all refer to the same identity.
    const requestId = ++requestIdRef.current;
    const promise = runAuthorizationCheck(requestId, epoch);
    const registration: InFlightCheck = { requestId, epoch, promise };
    inFlightRef.current = registration;
    void promise.finally(() => {
      // Clear only our own registration; a newer request may have replaced it.
      if (inFlightRef.current === registration) {
        inFlightRef.current = null;
      }
    });
    return promise;
  }, [runAuthorizationCheck]);

  useEffect(() => {
    let active = true;
    const epochAtStart = authEpochRef.current;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        // A sign-out or newer authentication event supersedes this lookup.
        if (!active || authEpochRef.current !== epochAtStart) return;
        if (data.session) {
          void verifyAuthorization();
        } else {
          setStatus('signed-out');
          setErrorMessage(null);
        }
      })
      .catch(() => {
        if (!active || authEpochRef.current !== epochAtStart) return;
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
        inFlightRef.current = null;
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
      const verdict = await verifyAuthorization();
      switch (verdict) {
        case 'authorized':
          return { ok: true, authorized: true, error: null };
        case 'not-authorized':
          return { ok: false, authorized: false, error: NOT_AUTHORIZED_MESSAGE };
        case 'verification-failed':
          return { ok: false, authorized: false, error: SESSION_ERROR_MESSAGE };
        case 'superseded':
          return { ok: false, authorized: false, error: SESSION_ERROR_MESSAGE };
      }
    },
    [verifyAuthorization],
  );

  const signOut = useCallback(async (): Promise<void> => {
    // Invalidate pending authorization results up front so no in-flight
    // response can re-authorize after sign-out begins.
    authEpochRef.current += 1;
    requestIdRef.current += 1;
    inFlightRef.current = null;
    let revoked = false;
    try {
      // signOut reports failure through its result, not by throwing — inspect
      // the returned error and only claim success when there is none.
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      revoked = !error;
    } catch {
      revoked = false;
    } finally {
      // The frontend always returns to the locked state; the message states
      // explicitly when the server session was not revoked.
      if (isMountedRef.current) {
        setStatus('signed-out');
        setErrorMessage(revoked ? null : SIGNOUT_ERROR_MESSAGE);
      }
    }
  }, []);

  const retryAuthorization = useCallback((): void => {
    void (async () => {
      const epochAtStart = authEpochRef.current;
      try {
        const { data } = await supabase.auth.getSession();
        // A newer authentication event or sign-out supersedes this lookup.
        if (!isMountedRef.current || authEpochRef.current !== epochAtStart) return;
        if (data.session) {
          void verifyAuthorization();
        } else {
          setStatus('signed-out');
          setErrorMessage(null);
        }
      } catch {
        if (!isMountedRef.current || authEpochRef.current !== epochAtStart) return;
        setStatus('session-error');
        setErrorMessage(SESSION_ERROR_MESSAGE);
      }
    })();
  }, [verifyAuthorization]);

  return { status, errorMessage, signIn, signOut, retryAuthorization };
}
