import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Loader2, Lock, ShieldAlert } from 'lucide-react';

interface AdminLoginSectionProps {
  onSignIn: (email: string, password: string) => Promise<{ ok: boolean; error: string | null }>;
  onBackToSite: () => void;
  initialError?: string | null;
}

function AdminLoginSection({ onSignIn, onBackToSite, initialError }: AdminLoginSectionProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);

  const handleSubmit = async (submitEvent: FormEvent<HTMLFormElement>) => {
    submitEvent.preventDefault();
    if (isSubmitting) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both your email and password.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const result = await onSignIn(trimmedEmail, password);
      if (!result.ok) setError(result.error ?? 'Sign-in failed. Please try again.');
    } catch {
      setError('Sign-in failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="admin-login-section" aria-labelledby="admin-login-title">
      <div className="admin-login-card">
        <span className="admin-login-crest" aria-hidden="true"><Lock size={20} strokeWidth={1.8} /></span>
        <p className="admin-login-kicker">Authorized Access Only</p>
        <h1 id="admin-login-title">USC Alpha Administration</h1>
        <p className="admin-login-subtitle">
          Sign in with your authorized administrator account to open the Private View.
        </p>

        <form onSubmit={handleSubmit} noValidate>
          <label className="admin-login-label" htmlFor="admin-login-email">Email</label>
          <input
            id="admin-login-email"
            className="admin-login-input"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(changeEvent) => setEmail(changeEvent.target.value)}
            disabled={isSubmitting}
            placeholder="name@example.com"
            aria-invalid={error !== null}
            aria-describedby={error ? 'admin-login-error' : undefined}
          />

          <label className="admin-login-label" htmlFor="admin-login-password">Password</label>
          <div className="password-input-wrapper admin-login-password-wrapper">
            <input
              id="admin-login-password"
              className="admin-login-input"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(changeEvent) => setPassword(changeEvent.target.value)}
              disabled={isSubmitting}
              placeholder="Enter your password"
              aria-invalid={error !== null}
              aria-describedby={error ? 'admin-login-error' : undefined}
            />
            <button
              type="button"
              className="password-visibility-toggle"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              aria-controls="admin-login-password"
              disabled={isSubmitting}
            >
              {showPassword ? (
                <EyeOff size={18} aria-hidden="true" />
              ) : (
                <Eye size={18} aria-hidden="true" />
              )}
            </button>
          </div>

          {error && (
            <p className="admin-login-error" id="admin-login-error" role="alert">
              <ShieldAlert size={15} strokeWidth={1.8} /> {error}
            </p>
          )}

          <button className="admin-login-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? (<><Loader2 className="admin-login-spinner" size={16} strokeWidth={2} /> Verifying&hellip;</>) : 'Sign In'}
          </button>
        </form>

        <button className="admin-login-back" type="button" onClick={onBackToSite} disabled={isSubmitting}>
          &larr; Back to public site
        </button>
      </div>
    </section>
  );
}

export default AdminLoginSection;
