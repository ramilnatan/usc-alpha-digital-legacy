import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

export type AdminAuthStatus =
  | 'restoring-session'
  | 'signed-out'
  | 'checking-authorization'
  | 'authorized'
  | 'not-authorized'
  | 'session-error';

export type AdminRole = 'ADMIN_1' | 'ADMIN_2';

export interface AdminSignInResult {
  ok: boolean;
  authorized: boolean;
  role: AdminRole | null;
  /** Outcome-specific, user-safe message; null only on full success. */
  error: string | null;
}

/**
 * Outcome of one authorization check. Denial and verification failure are
 * deliberately distinct: only RPC boolean true authorizes, boolean false is a
 * clean denial, and failures must never be presented as proof of denial.
 */
type AuthorizationVerdict =
  | 'authorized-admin-1'
  | 'authorized-admin-2'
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
  role: AdminRole | null;
  errorMessage: string | null;
  signIn: (email: string, password: string) => Promise<AdminSignInResult>;
  signOut: () => Promise<void>;
  retryAuthorization: () => void;
}

const SESSION_ERROR_MESSAGE =
  'We could not verify your authorization right now. For safety, access stays locked. Please try again.';

const NOT_AUTHORIZED_MESSAGE =
  'This account is not an administrator account. Only authorized Admin #1 and Admin #2 accounts can access the Private View. Please sign in using an authorized administrator account.';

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
  const [role, setRole] = useState<AdminRole | null>(null);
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
        isMountedRef.current &&
        requestId === requestIdRef.current &&
        epoch === authEpochRef.current;

      setStatus('checking-authorization');
      setRole(null);
      setErrorMessage(null);

      try {
        const { data: admin1Data, error: admin1Error } =
          await supabase.rpc('is_current_user_admin_1');

        if (!isCurrentContext()) return 'superseded';

        if (admin1Error) {
          setStatus('session-error');
          setErrorMessage(SESSION_ERROR_MESSAGE);
          return 'verification-failed';
        }

        if (admin1Data === true) {
          setStatus('authorized');
          setRole('ADMIN_1');
          setErrorMessage(null);
          return 'authorized-admin-1';
        }

        if (admin1Data !== false) {
          setStatus('session-error');
          setErrorMessage(SESSION_ERROR_MESSAGE);
          return 'verification-failed';
        }

        const { data: admin2Data, error: admin2Error } =
          await supabase.rpc('is_current_user_admin_2');

        if (!isCurrentContext()) return 'superseded';

        if (admin2Error) {
          setStatus('session-error');
          setErrorMessage(SESSION_ERROR_MESSAGE);
          return 'verification-failed';
        }

        if (admin2Data === true) {
          setStatus('authorized');
          setRole('ADMIN_2');
          setErrorMessage(null);
          return 'authorized-admin-2';
        }

        if (admin2Data === false) {
          setStatus('not-authorized');
          setRole(null);
          setErrorMessage(null);
          return 'not-authorized';
        }

        setStatus('session-error');
        setErrorMessage(SESSION_ERROR_MESSAGE);
        return 'verification-failed';
      } catch {
        if (!isCurrentContext()) return 'superseded';

        setStatus('session-error');
        setRole(null);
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
        setRole(null);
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
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        return {
          ok: false,
          authorized: false,
          role: null,
          error: describeAuthError(error.message),
        };
      }

      const verdict = await verifyAuthorization();

      switch (verdict) {
        case 'authorized-admin-1':
          return {
            ok: true,
            authorized: true,
            role: 'ADMIN_1',
            error: null,
          };

        case 'authorized-admin-2':
          return {
            ok: true,
            authorized: true,
            role: 'ADMIN_2',
            error: null,
          };

        case 'not-authorized':
        case 'verification-failed': {
          authEpochRef.current += 1;
          requestIdRef.current += 1;
          inFlightRef.current = null;

          let cleanupFailed = false;

          try {
            const { error: signOutError } =
              await supabase.auth.signOut({ scope: 'local' });

            cleanupFailed = Boolean(signOutError);
          } catch {
            cleanupFailed = true;
          }

          if (isMountedRef.current) {
            setRole(null);

            if (cleanupFailed) {
              setErrorMessage(SIGNOUT_ERROR_MESSAGE);
            } else {
              setStatus('signed-out');
              setErrorMessage(null);
            }
          }

          const resultMessage =
            verdict === 'not-authorized'
              ? NOT_AUTHORIZED_MESSAGE
              : SESSION_ERROR_MESSAGE;

          return {
            ok: false,
            authorized: false,
            role: null,
            error: cleanupFailed
              ? resultMessage + ' ' + SIGNOUT_ERROR_MESSAGE
              : resultMessage,
          };
        }

        case 'superseded':
          return {
            ok: false,
            authorized: false,
            role: null,
            error: SESSION_ERROR_MESSAGE,
          };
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
        setRole(null);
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

  return { status, role, errorMessage, signIn, signOut, retryAuthorization };
}
