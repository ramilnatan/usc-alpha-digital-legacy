import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  ShieldAlert,
  UserRoundPlus,
  X,
} from 'lucide-react';
import type { AdminSignInResult } from '@/hooks/useAdminAuth';
import type {
  MemberAuthResult,
  MemberRegistrationResult,
} from '@/hooks/useMemberAuth';

interface MemberAccessModalProps {
  onClose: () => void;
  onAdminModeChange: (active: boolean) => void;
  onAdminSignIn: (email: string, password: string) => Promise<AdminSignInResult>;
  onAdminAuthenticated: () => void;
  onAuthenticated: () => void;
  onSignIn: (email: string, password: string) => Promise<MemberAuthResult>;
  onRequestPasswordReset: (email: string) => Promise<MemberAuthResult>;
  onResendSignupConfirmation: (email: string) => Promise<void>;
  onRegister: (
    code: string,
    firstName: string,
    lastName: string,
    email: string,
    password: string,
  ) => Promise<MemberRegistrationResult>;
}

type AccessMode = 'login' | 'admin-login' | 'register' | 'forgot-password';

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function MemberAccessModal({
  onClose,
  onAdminModeChange,
  onAdminSignIn,
  onAdminAuthenticated,
  onAuthenticated,
  onSignIn,
  onRequestPasswordReset,
  onResendSignupConfirmation,
  onRegister,
}: MemberAccessModalProps) {
  const [mode, setMode] = useState<AccessMode>('login');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [claimCode, setClaimCode] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registrationComplete, setRegistrationComplete] = useState(false);
  const [resetEmailSent, setResetEmailSent] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);

  const handleClose = () => {
    if (!isSubmitting) {
      onAdminModeChange(false);
      onClose();
    }
  };

  const changeMode = (nextMode: AccessMode) => {
    if (isSubmitting) return;

    setMode(nextMode);
    onAdminModeChange(nextMode === 'admin-login');
    setError(null);
    setRegistrationComplete(false);
    setResetEmailSent(false);
    setResendMessage(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleRequestPasswordReset = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (isSubmitting) return;

    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }

    if (!isValidEmail(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const result = await onRequestPasswordReset(trimmedEmail);

      if (!result.ok) {
        setError(
          result.error ??
            'We could not process your password reset request. Please try again later.',
        );
        return;
      }

      setResetEmailSent(true);
    } catch {
      setError(
        'We could not process your password reset request. Please try again later.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendSignupConfirmation = async () => {
    if (isSubmitting) return;

    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }

    if (!isValidEmail(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setError(null);
    setResendMessage(null);
    setIsSubmitting(true);
    setIsResending(true);

    try {
      await onResendSignupConfirmation(trimmedEmail);
    } catch {
      // Keep the public response generic for every account state.
    } finally {
      setResendMessage(
        'If an unconfirmed USC Alpha account is associated with this email, a confirmation email may be sent. Please check your inbox and spam folder.',
      );
      setIsResending(false);
      setIsSubmitting(false);
    }
  };

  const handleSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting) return;

    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password) {
      setError('Please enter both your email and password.');
      return;
    }

    if (!isValidEmail(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    const isAdminLogin = mode === 'admin-login';

    try {
      const result = isAdminLogin
        ? await onAdminSignIn(trimmedEmail, password)
        : await onSignIn(trimmedEmail, password);

      if (result.ok) {
        if (isAdminLogin) {
          onAdminAuthenticated();
        } else {
          onAuthenticated();
        }
      } else {
        setError(
          result.error ??
            (isAdminLogin
              ? 'Administrator sign-in failed. Please try again.'
              : 'Member sign-in failed. Please try again.'),
        );
      }
    } catch {
      setError(
        isAdminLogin
          ? 'Administrator sign-in failed. Please try again.'
          : 'Member sign-in failed. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting) return;

    const normalizedCode = claimCode.trim().toUpperCase();
    const trimmedFirstName = firstName.trim();
    const trimmedLastName = lastName.trim();
    const trimmedEmail = email.trim();

    if (
      !normalizedCode ||
      !trimmedFirstName ||
      !trimmedLastName ||
      !trimmedEmail ||
      !password ||
      !confirmPassword
    ) {
      setError('Please complete all registration fields.');
      return;
    }

    if (normalizedCode.length !== 8) {
      setError('Your registration claim code must contain 8 characters.');
      return;
    }

    if (!isValidEmail(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Your passwords do not match.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const result = await onRegister(
        normalizedCode,
        trimmedFirstName,
        trimmedLastName,
        trimmedEmail,
        password,
      );

      if (!result.ok) {
        setError(result.error ?? 'Registration failed. Please try again.');
        return;
      }

      if (result.confirmationRequired) {
        setPassword('');
        setConfirmPassword('');
        setRegistrationComplete(true);
        return;
      }

      onAuthenticated();
    } catch {
      setError('Unable to complete registration. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="member-access-overlay"
      onClick={handleClose}
    >
      <section
        className="member-access-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="member-access-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="member-access-close"
          onClick={handleClose}
          disabled={isSubmitting}
          aria-label="Close member access"
        >
          <X size={20} />
        </button>

        <div className="member-access-heading">
          <span className="member-access-crest" aria-hidden="true">
            {mode === 'login' || mode === 'admin-login' ? (
              <LockKeyhole size={22} strokeWidth={1.8} />
            ) : (
              <UserRoundPlus size={22} strokeWidth={1.8} />
            )}
          </span>

          <p className="member-access-kicker">USC Alpha Brotherhood</p>
                    <h2 id="member-access-title">
            {mode === 'admin-login' ? 'Administrator Access' : 'Member Access'}
          </h2>
                    <p className="member-access-subtitle">
            {mode === 'admin-login'
              ? 'Sign in with your existing authorized administrator account.'
              : 'Your connection to the USC Alpha brotherhood and its digital legacy.'}
          </p>
        </div>

        {(mode === 'login' || mode === 'register') && (
          <div className="member-access-tabs" role="tablist" aria-label="Member access options">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'active' : ''}
              onClick={() => changeMode('login')}
              disabled={isSubmitting}
            >
              Member Login
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={mode === 'register' ? 'active' : ''}
              onClick={() => changeMode('register')}
              disabled={isSubmitting}
            >
              Create Account
            </button>
          </div>
        )}

        {registrationComplete ? (
          <div className="member-access-success" role="status">
            <CheckCircle2 size={38} strokeWidth={1.7} />

            <h3>Registration Submitted</h3>

            <p>
              Your registration was accepted. Please check your email for
              a confirmation link. Open that link to confirm your email,
              then return here and sign in to your USC Alpha account.
            </p>

            <p>
              Your registration claim code is for one-time use and has
              already been processed.
            </p>
            <button
              type="button"
              className="member-access-submit"
              onClick={handleResendSignupConfirmation}
              disabled={isSubmitting}
            >
              {isResending ? (
                <>
                  <Loader2 className="member-access-spinner" size={17} />
                  Sending...
                </>
              ) : (
                'Resend Confirmation Email'
              )}
            </button>

            {resendMessage && <p role="status">{resendMessage}</p>}


            <button
              type="button"
              className="member-access-submit"
              onClick={() => changeMode('login')}
            >
              Back to Member Login
            </button>
          </div>
        ) : (mode === 'login' || mode === 'admin-login') ? (
          <form onSubmit={handleSignIn} noValidate>
                        <label className="member-access-label" htmlFor={mode === 'admin-login' ? 'admin-login-email' : 'member-login-email'}>
              {mode === 'admin-login' ? 'Administrator Email Address' : 'Email Address'}
            </label>

            <input
              id={mode === 'admin-login' ? 'admin-login-email' : 'member-login-email'}
              className="member-access-input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={isSubmitting}
              placeholder="name@example.com"
              required
              aria-invalid={error !== null}
              aria-describedby={error ? 'member-access-error' : undefined}
            />

                        <label className="member-access-label" htmlFor={mode === 'admin-login' ? 'admin-login-password' : 'member-login-password'}>
              {mode === 'admin-login' ? 'Administrator Password' : 'Password'}
            </label>

            <div className="password-input-wrapper member-access-password-wrapper">
              <input
                id={mode === 'admin-login' ? 'admin-login-password' : 'member-login-password'}
                className="member-access-input"
                type={showLoginPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={isSubmitting}
                placeholder="Enter your password"
                required
                aria-invalid={error !== null}
                aria-describedby={error ? 'member-access-error' : undefined}
              />
              <button
                type="button"
                className="password-visibility-toggle"
                onClick={() => setShowLoginPassword((visible) => !visible)}
                aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showLoginPassword}
                aria-controls={mode === 'admin-login' ? 'admin-login-password' : 'member-login-password'}
                disabled={isSubmitting}
              >
                {showLoginPassword ? (
                  <EyeOff size={18} aria-hidden="true" />
                ) : (
                  <Eye size={18} aria-hidden="true" />
                )}
              </button>
            </div>

            {mode === 'login' && (
              <p className="member-access-switch">
                <button
                  type="button"
                  onClick={() => changeMode('forgot-password')}
                  disabled={isSubmitting}
                >
                  Forgot Password?
                </button>
              </p>
            )}
            {mode === 'login' && (
              <>
                <p className="member-access-switch">
                  Didn't receive your confirmation email?{' '}
                  <button
                    type="button"
                    onClick={handleResendSignupConfirmation}
                    disabled={isSubmitting}
                  >
                    {isResending ? 'Sending...' : 'Resend confirmation email'}
                  </button>
                </p>

                {resendMessage && (
                  <p className="member-access-switch" role="status">
                    {resendMessage}
                  </p>
                )}
              </>
            )}


            {error && (
              <p className="member-access-error" id="member-access-error" role="alert">
                <ShieldAlert size={15} />
                {error}
              </p>
            )}

            <button
              className="member-access-submit"
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="member-access-spinner" size={17} />
                  Verifying...
                </>
              ) : (
                mode === 'admin-login' ? 'Admin Sign In' : 'Sign In'
              )}
            </button>

            {mode === 'login' && (
              <p className="member-access-switch">
                Not registered yet?{' '}
                <button type="button" onClick={() => changeMode('register')}>
                  Create your account
                </button>
              </p>
            )}
          </form>
        ) : mode === 'forgot-password' ? (
          resetEmailSent ? (
            <div className="member-access-success" role="status">
              <CheckCircle2 size={38} strokeWidth={1.7} />

              <h3>Check Your Email</h3>

              <p>
                If an account is associated with this email address, a
                password reset link has been sent. Please check your inbox
                and spam folder.
              </p>

              <button
                type="button"
                className="member-access-submit"
                onClick={() => changeMode('login')}
              >
                Back to Member Login
              </button>
            </div>
          ) : (
            <form onSubmit={handleRequestPasswordReset} noValidate>
              <p className="member-access-subtitle">
                Enter the email address associated with your USC Alpha account.
              </p>

              <label className="member-access-label" htmlFor="member-reset-email">
                Email Address
              </label>

              <input
                id="member-reset-email"
                className="member-access-input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={isSubmitting}
                placeholder="name@example.com"
                required
                aria-invalid={error !== null}
                aria-describedby={error ? 'member-access-error' : undefined}
              />

              {error && (
                <p className="member-access-error" id="member-access-error" role="alert">
                  <ShieldAlert size={15} />
                  {error}
                </p>
              )}

              <button
                className="member-access-submit"
                type="submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="member-access-spinner" size={17} />
                    Sending Reset Link...
                  </>
                ) : (
                  'Send Reset Link'
                )}
              </button>

              <p className="member-access-switch">
                Remembered your password?{' '}
                <button
                  type="button"
                  onClick={() => changeMode('login')}
                  disabled={isSubmitting}
                >
                  Back to Member Login
                </button>
              </p>
            </form>
          )
        ) : (
          <form onSubmit={handleRegister} noValidate>
            <label className="member-access-label" htmlFor="member-claim-code">
              Registration Claim Code
            </label>

            <input
              id="member-claim-code"
              className="member-access-input member-access-code"
              type="text"
              autoComplete="off"
              autoCapitalize="characters"
              maxLength={8}
              value={claimCode}
              onChange={(event) =>
                setClaimCode(event.target.value.replace(/\s/g, '').toUpperCase())
              }
              disabled={isSubmitting}
              placeholder="Enter your 8-character code"
              required
            />

            <div className="member-access-name-row">
              <div>
                <label className="member-access-label" htmlFor="member-first-name">
                  First Name
                </label>

                <input
                  id="member-first-name"
                  className="member-access-input"
                  type="text"
                  autoComplete="given-name"
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                  disabled={isSubmitting}
                  placeholder="First name"
                  required
                />
              </div>

              <div>
                <label className="member-access-label" htmlFor="member-last-name">
                  Family / Last Name
                </label>

                <input
                  id="member-last-name"
                  className="member-access-input"
                  type="text"
                  autoComplete="family-name"
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                  disabled={isSubmitting}
                  placeholder="Last name"
                  required
                />
              </div>
            </div>

            <label className="member-access-label" htmlFor="member-register-email">
              Email Address
            </label>

            <input
              id="member-register-email"
              className="member-access-input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={isSubmitting}
              placeholder="name@example.com"
              required
            />

            <label className="member-access-label" htmlFor="member-register-password">
              Create Password
            </label>

            <div className="password-input-wrapper member-access-password-wrapper">
              <input
                id="member-register-password"
                className="member-access-input"
                type={showCreatePassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={isSubmitting}
                placeholder="Create your password"
                required
              />
              <button
                type="button"
                className="password-visibility-toggle"
                onClick={() => setShowCreatePassword((visible) => !visible)}
                aria-label={showCreatePassword ? 'Hide new password' : 'Show new password'}
                aria-pressed={showCreatePassword}
                aria-controls="member-register-password"
                disabled={isSubmitting}
              >
                {showCreatePassword ? (
                  <EyeOff size={18} aria-hidden="true" />
                ) : (
                  <Eye size={18} aria-hidden="true" />
                )}
              </button>
            </div>

            <label className="member-access-label" htmlFor="member-confirm-password">
              Confirm Password
            </label>

            <div className="password-input-wrapper member-access-password-wrapper">
              <input
                id="member-confirm-password"
                className="member-access-input"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                disabled={isSubmitting}
                placeholder="Enter your password again"
                required
              />
              <button
                type="button"
                className="password-visibility-toggle"
                onClick={() => setShowConfirmPassword((visible) => !visible)}
                aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                aria-pressed={showConfirmPassword}
                aria-controls="member-confirm-password"
                disabled={isSubmitting}
              >
                {showConfirmPassword ? (
                  <EyeOff size={18} aria-hidden="true" />
                ) : (
                  <Eye size={18} aria-hidden="true" />
                )}
              </button>
            </div>

            {error && (
              <p className="member-access-error" id="member-access-error" role="alert">
                <ShieldAlert size={15} />
                {error}
              </p>
            )}

            <button
              className="member-access-submit"
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="member-access-spinner" size={17} />
                  Creating Account...
                </>
              ) : (
                'Create Account'
              )}
            </button>

            <p className="member-access-switch">
              Already registered?{' '}
              <button type="button" onClick={() => changeMode('login')}>
                Sign in
              </button>
            </p>
          </form>
        )}

        {mode === 'login' && (
          <button
            type="button"
            className="member-access-admin-link"
            onClick={() => changeMode('admin-login')}
            disabled={isSubmitting}
          >
            Admin Only
          </button>
        )}

        {mode === 'admin-login' && (
          <button
            type="button"
            className="member-access-admin-link"
            onClick={() => changeMode('login')}
            disabled={isSubmitting}
          >
            Back to Member Login
          </button>
        )}
        <p className="member-access-footer">
          USC Alpha - A Digital Legacy
        </p>
      </section>
    </div>
  );
}

export default MemberAccessModal;
