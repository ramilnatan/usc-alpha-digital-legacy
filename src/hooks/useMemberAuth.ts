import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

export type MemberAuthStatus =
  | 'restoring-session'
  | 'signed-out'
  | 'checking-membership'
  | 'authorized'
  | 'not-member'
  | 'session-error';

type MemberAuthVerdict =
  | 'authorized'
  | 'not-member'
  | 'verification-failed'
  | 'superseded';

interface InFlightCheck {
  epoch: number;
  promise: Promise<MemberAuthVerdict>;
}

export interface MemberAuthResult {
  ok: boolean;
  error: string | null;
}

export interface MemberRegistrationResult {
  ok: boolean;
  confirmationRequired: boolean;
  error: string | null;
}

interface MemberAuthState {
  status: MemberAuthStatus;
  errorMessage: string | null;
  signIn: (email: string, password: string) => Promise<MemberAuthResult>;
  register: (
    code: string,
    firstName: string,
    lastName: string,
    email: string,
    password: string,
  ) => Promise<MemberRegistrationResult>;
  resendSignupConfirmation: (email: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<MemberAuthResult>;
  signOut: () => Promise<boolean>;
  retryAuthorization: () => void;
}

const SESSION_ERROR_MESSAGE =
  'We could not verify your membership right now. Access remains locked. Please try again.';

const NOT_MEMBER_MESSAGE =
  'This account is not linked to an active USC Alpha membership. Please contact a chapter administrator.';

const SIGNOUT_ERROR_MESSAGE =
  'We could not confirm that this browser session was signed out. Please try again.';

function describeSignInError(message: string): string {
  if (/invalid login credentials/i.test(message)) {
    return 'Incorrect email or password. Please try again.';
  }

  if (/email not confirmed/i.test(message)) {
    return 'Your email has not been confirmed yet. Please check your inbox.';
  }

  if (/too many requests/i.test(message)) {
    return 'Too many attempts. Please wait a moment and try again.';
  }

  return 'Member sign-in failed. Please try again.';
}

export function useMemberAuth(): MemberAuthState {
  const [status, setStatus] = useState<MemberAuthStatus>('restoring-session');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const authEpochRef = useRef(0);
  const inFlightRef = useRef<InFlightCheck | null>(null);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const runMembershipCheck = useCallback(
    async (requestId: number, epoch: number): Promise<MemberAuthVerdict> => {
      const isCurrentContext = () =>
        isMountedRef.current &&
        requestId === requestIdRef.current &&
        epoch === authEpochRef.current;

      setStatus('checking-membership');
      setErrorMessage(null);

      try {
        const { data, error } = await supabase.rpc(
          'is_current_user_authenticated_member',
        );

        if (!isCurrentContext()) return 'superseded';

        if (error || typeof data !== 'boolean') {
          setStatus('session-error');
          setErrorMessage(SESSION_ERROR_MESSAGE);
          return 'verification-failed';
        }

        if (data === true) {
          setStatus('authorized');
          setErrorMessage(null);
          return 'authorized';
        }

        setStatus('not-member');
        setErrorMessage(null);
        return 'not-member';
      } catch {
        if (!isCurrentContext()) return 'superseded';

        setStatus('session-error');
        setErrorMessage(SESSION_ERROR_MESSAGE);
        return 'verification-failed';
      }
    },
    [],
  );

  const verifyMembership = useCallback((): Promise<MemberAuthVerdict> => {
    const epoch = authEpochRef.current;
    const existing = inFlightRef.current;

    if (existing && existing.epoch === epoch) {
      return existing.promise;
    }

    const requestId = ++requestIdRef.current;
    const promise = runMembershipCheck(requestId, epoch);
    const registration: InFlightCheck = { epoch, promise };

    inFlightRef.current = registration;

    void promise.finally(() => {
      if (inFlightRef.current === registration) {
        inFlightRef.current = null;
      }
    });

    return promise;
  }, [runMembershipCheck]);

  useEffect(() => {
    let active = true;
    const epochAtStart = authEpochRef.current;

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
        // Defer the RPC until the Auth event callback has returned.
        void Promise.resolve().then(() => {
          if (active) void verifyMembership();
        });
      }
    });

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active || authEpochRef.current !== epochAtStart) return;

        if (error) {
          setStatus('session-error');
          setErrorMessage(SESSION_ERROR_MESSAGE);
          return;
        }

        if (data.session) {
          void verifyMembership();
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

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [verifyMembership]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<MemberAuthResult> => {
      try {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) {
          return {
            ok: false,
            error: describeSignInError(error.message),
          };
        }

        const verdict = await verifyMembership();

        switch (verdict) {
          case 'authorized':
            return { ok: true, error: null };

          case 'not-member':
            await supabase.auth.signOut({ scope: 'local' });
            return { ok: false, error: NOT_MEMBER_MESSAGE };

          case 'verification-failed':
          case 'superseded':
            return { ok: false, error: SESSION_ERROR_MESSAGE };
        }
      } catch {
        return {
          ok: false,
          error: 'Member sign-in failed. Please try again.',
        };
      }
    },
    [verifyMembership],
  );

  const register = useCallback(
    async (
      code: string,
      firstName: string,
      lastName: string,
      email: string,
      password: string,
    ): Promise<MemberRegistrationResult> => {
      try {
        const redirectTo = new URL(
          '/auth/confirm',
          window.location.origin,
        ).toString();

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: redirectTo,
            data: {
              usc_alpha_registration_code: code.trim().toUpperCase(),
              usc_alpha_first_name: firstName.trim(),
              usc_alpha_last_name: lastName.trim(),
            },
          },
        });

        if (error) {
          return {
            ok: false,
            confirmationRequired: false,
            error: 'Unable to complete registration. Check your details or contact a chapter administrator.',
          };
        }

        // When email confirmation is enabled, Supabase normally returns
        // a user without a session. The database trigger has already
        // linked the Auth UUID and consumed the claim transactionally.
        if (!data.session) {
          return {
            ok: true,
            confirmationRequired: true,
            error: null,
          };
        }

        // Supports environments where email confirmation is disabled.
        const verdict = await verifyMembership();

        if (verdict === 'authorized') {
          return {
            ok: true,
            confirmationRequired: false,
            error: null,
          };
        }

        if (verdict === 'not-member') {
          await supabase.auth.signOut({ scope: 'local' });
        }

        return {
          ok: false,
          confirmationRequired: false,
          error: SESSION_ERROR_MESSAGE,
        };
      } catch {
        return {
          ok: false,
          confirmationRequired: false,
          error: 'Unable to complete registration. Please try again or contact a chapter administrator.',
        };
      }
    },
    [verifyMembership],
  );

  const resendSignupConfirmation = useCallback(
    async (email: string): Promise<void> => {
      const trimmedEmail = email.trim();

      if (!trimmedEmail) return;

      try {
        const redirectTo = new URL(
          '/auth/confirm',
          window.location.origin,
        ).toString();

        await supabase.auth.resend({
          type: 'signup',
          email: trimmedEmail,
          options: {
            emailRedirectTo: redirectTo,
          },
        });
      } catch {
        // Keep the public response generic to avoid revealing account state.
      }
    },
    [],
  );
  const requestPasswordReset = useCallback(
    async (email: string): Promise<MemberAuthResult> => {
      try {
        const redirectUrl = new URL('/', window.location.origin);
        redirectUrl.searchParams.set('auth', 'reset-password');

        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          { redirectTo: redirectUrl.toString() },
        );

        if (error) {
          return {
            ok: false,
            error: 'We could not process your password reset request. Please try again later.',
          };
        }

        return { ok: true, error: null };
      } catch {
        return {
          ok: false,
          error: 'We could not process your password reset request. Please try again later.',
        };
      }
    },
    [],
  );

  const signOut = useCallback(async (): Promise<boolean> => {
    authEpochRef.current += 1;
    requestIdRef.current += 1;
    inFlightRef.current = null;

    let revoked = false;

    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      revoked = !error;
    } catch {
      revoked = false;
    } finally {
      if (isMountedRef.current) {
        setStatus('signed-out');
        setErrorMessage(revoked ? null : SIGNOUT_ERROR_MESSAGE);
      }
    }
    return revoked;
  }, []);

  const retryAuthorization = useCallback((): void => {
    void (async () => {
      const epochAtStart = authEpochRef.current;

      try {
        const { data, error } = await supabase.auth.getSession();

        if (!isMountedRef.current || authEpochRef.current !== epochAtStart) {
          return;
        }

        if (error) {
          setStatus('session-error');
          setErrorMessage(SESSION_ERROR_MESSAGE);
          return;
        }

        if (data.session) {
          void verifyMembership();
        } else {
          setStatus('signed-out');
          setErrorMessage(null);
        }
      } catch {
        if (!isMountedRef.current || authEpochRef.current !== epochAtStart) {
          return;
        }

        setStatus('session-error');
        setErrorMessage(SESSION_ERROR_MESSAGE);
      }
    })();
  }, [verifyMembership]);

  return {
    status,
    errorMessage,
    signIn,
    register,
    resendSignupConfirmation,
    requestPasswordReset,
    signOut,
    retryAuthorization,
  };
}
