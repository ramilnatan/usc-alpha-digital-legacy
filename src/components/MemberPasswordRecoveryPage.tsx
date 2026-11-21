import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  ShieldAlert,
} from 'lucide-react';
import { hasPasswordRecoverySession, supabase } from '@/lib/supabase';

type RecoveryStatus =
  | 'checking'
  | 'ready'
  | 'updating'
  | 'invalid'
  | 'updated-signout-error';

function navigateToMemberLogin(): void {
  const url = new URL(window.location.href);

  url.searchParams.delete('auth');
  url.hash = '';

  window.history.replaceState(window.history.state, '', url.toString());
  window.location.hash = 'login';
}

function MemberPasswordRecoveryPage() {
  const [status, setStatus] = useState<RecoveryStatus>('checking');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isRetryingSignOut, setIsRetryingSignOut] = useState(false);

  useEffect(() => {
    let active = true;

    void hasPasswordRecoverySession()
      .then((isRecoverySession) => {
        if (!active) return;

        if (isRecoverySession) {
          setStatus('ready');
          setError(null);
        } else {
          setStatus('invalid');
        }
      })
      .catch(() => {
        if (active) setStatus('invalid');
      });

    return () => {
      active = false;
    };
  }, []);
  const handlePasswordUpdate = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (status !== 'ready') return;

    if (!password || !confirmPassword) {
      setError('Please complete both password fields.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Your passwords do not match.');
      return;
    }

    setError(null);
    setStatus('updating');

    try {
      const isRecoverySession = await hasPasswordRecoverySession();

      if (!isRecoverySession) {
        setStatus('invalid');
        return;
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });

      if (updateError) {
        setError(
          'We could not update your password. Please check the password requirements and try again.',
        );
        setStatus('ready');
        return;
      }

      setPassword('');
      setConfirmPassword('');

      const { error: signOutError } = await supabase.auth.signOut({
        scope: 'local',
      });

      if (signOutError) {
        setError(
          'Your password was updated, but we could not end this recovery session. Please try signing out again.',
        );
        setStatus('updated-signout-error');
        return;
      }

      navigateToMemberLogin();
    } catch {
      setError(
        'We could not complete the password update. Please try again.',
      );
      setStatus('ready');
    }
  };

  const handleRetrySignOut = async () => {
    if (isRetryingSignOut) return;

    setError(null);
    setIsRetryingSignOut(true);

    try {
      const { error: signOutError } = await supabase.auth.signOut({
        scope: 'local',
      });

      if (signOutError) {
        setError(
          'We could not end this recovery session. Please try again.',
        );
        return;
      }

      navigateToMemberLogin();
    } catch {
      setError(
        'We could not end this recovery session. Please try again.',
      );
    } finally {
      setIsRetryingSignOut(false);
    }
  };

  const isUpdating = status === 'updating';

  return (
    <main className="member-access-overlay">
      <section
        className="member-access-modal"
        aria-labelledby="member-recovery-title"
      >
        <div className="member-access-heading">
          <span className="member-access-crest" aria-hidden="true">
            <LockKeyhole size={22} strokeWidth={1.8} />
          </span>

          <p className="member-access-kicker">USC Alpha Brotherhood</p>

          <h2 id="member-recovery-title">Reset Your Password</h2>

          <p className="member-access-subtitle">
            Secure your connection to the USC Alpha brotherhood and its
            digital legacy.
          </p>
        </div>

        {status === 'checking' ? (
          <div className="member-access-success" role="status">
            <Loader2 className="member-access-spinner" size={32} />
            <p>Verifying your password reset session...</p>
          </div>
        ) : status === 'invalid' ? (
          <div className="member-access-success" role="alert">
            <ShieldAlert size={38} />

            <h3>Reset Link Unavailable</h3>

            <p>
              This password reset link may have expired, is invalid, or
              has already been used. Please return to Member Login and
              request a new reset link.
            </p>

            <button
              type="button"
              className="member-access-submit"
              onClick={navigateToMemberLogin}
            >
              Back to Member Login
            </button>
          </div>
        ) : status === 'updated-signout-error' ? (
          <div className="member-access-success" role="status">
            <CheckCircle2 size={38} />

            <h3>Password Updated</h3>

            <p>
              Your password has been changed successfully. We still need
              to close this recovery session before returning you to
              Member Login.
            </p>

            {error && (
              <p className="member-access-error" role="alert">
                <ShieldAlert size={15} />
                {error}
              </p>
            )}

            <button
              type="button"
              className="member-access-submit"
              onClick={() => void handleRetrySignOut()}
              disabled={isRetryingSignOut}
            >
              {isRetryingSignOut ? (
                <>
                  <Loader2 className="member-access-spinner" size={17} />
                  Signing Out...
                </>
              ) : (
                'Return to Member Login'
              )}
            </button>
          </div>
        ) : (
          <form onSubmit={handlePasswordUpdate} noValidate>
            <label
              className="member-access-label"
              htmlFor="member-new-password"
            >
              New Password
            </label>

            <div className="password-input-wrapper member-access-password-wrapper">
              <input
                id="member-new-password"
                className="member-access-input"
                type={showNewPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError(null);
                }}
                disabled={isUpdating}
                placeholder="Enter your new password"
                required
                aria-invalid={error !== null}
                aria-describedby={error ? 'member-recovery-error' : undefined}
              />
              <button
                type="button"
                className="password-visibility-toggle"
                onClick={() => setShowNewPassword((visible) => !visible)}
                aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                aria-pressed={showNewPassword}
                aria-controls="member-new-password"
                disabled={isUpdating}
              >
                {showNewPassword ? (
                  <EyeOff size={18} aria-hidden="true" />
                ) : (
                  <Eye size={18} aria-hidden="true" />
                )}
              </button>
            </div>

            <label
              className="member-access-label"
              htmlFor="member-confirm-new-password"
            >
              Confirm New Password
            </label>

            <div className="password-input-wrapper member-access-password-wrapper">
              <input
                id="member-confirm-new-password"
                className="member-access-input"
                type={showConfirmNewPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  setError(null);
                }}
                disabled={isUpdating}
                placeholder="Enter your new password again"
                required
                aria-invalid={error !== null}
                aria-describedby={error ? 'member-recovery-error' : undefined}
              />
              <button
                type="button"
                className="password-visibility-toggle"
                onClick={() => setShowConfirmNewPassword((visible) => !visible)}
                aria-label={showConfirmNewPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                aria-pressed={showConfirmNewPassword}
                aria-controls="member-confirm-new-password"
                disabled={isUpdating}
              >
                {showConfirmNewPassword ? (
                  <EyeOff size={18} aria-hidden="true" />
                ) : (
                  <Eye size={18} aria-hidden="true" />
                )}
              </button>
            </div>

            {error && (
              <p
                className="member-access-error"
                id="member-recovery-error"
                role="alert"
              >
                <ShieldAlert size={15} />
                {error}
              </p>
            )}

            <button
              className="member-access-submit"
              type="submit"
              disabled={isUpdating}
            >
              {isUpdating ? (
                <>
                  <Loader2 className="member-access-spinner" size={17} />
                  Updating Password...
                </>
              ) : (
                'Update Password'
              )}
            </button>
          </form>
        )}

        <p className="member-access-footer">
          USC Alpha - A Digital Legacy
        </p>
      </section>
    </main>
  );
}

export default MemberPasswordRecoveryPage;