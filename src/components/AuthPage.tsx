import { useState, type FormEvent } from 'react';
import { loginUser, registerUser, type AuthUser } from '../api/client';
import type { ThemeMode } from '../utils/theme';
import { JusticeScaleWatermark } from './JusticeScaleWatermark';

interface AuthPageProps {
  onAuthenticated: (user: AuthUser) => void;
  themeMode: ThemeMode;
  onToggleTheme: () => void;
}

export function AuthPage({ onAuthenticated, themeMode, onToggleTheme }: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [accountName, setAccountName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError(null);
    setUsername('');
    setAccountName('');
    setPassword('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'login') {
      if (!username.trim() || !password) {
        setError('Please enter your Username and Password.');
        return;
      }
      setSubmitting(true);
      try {
        const user = await loginUser(username.trim(), password);
        onAuthenticated(user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to log in.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!username.trim() || !accountName.trim() || !password) {
      setError('Please complete Username, Name of Account, and Password.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await registerUser(username.trim(), accountName.trim(), password);
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="relative min-h-screen bg-page text-ink flex items-center justify-center p-6 overflow-hidden">
      <div
        aria-hidden="true"
        data-testid="login-portal-background"
        className="pointer-events-none select-none fixed inset-0 z-0 overflow-hidden"
      >
        <img
          src="/assets/aistudio/watermarked_img_13069819641666970019_c1b57046.jpg"
          alt=""
          className="w-full h-full object-cover object-[42%_center] sm:object-center grayscale contrast-[1.06]"
        />
        <div
          className={`absolute inset-0 ${
            themeMode === 'night' ? 'bg-black/55' : 'bg-neutral-200/32'
          }`}
        />
      </div>
      <JusticeScaleWatermark />
      <section
        aria-labelledby="auth-heading"
        className={`relative z-10 w-full max-w-md p-8 fade-view cursor-card backdrop-blur-md transition-colors ${
          themeMode === 'night'
            ? 'border border-neutral-100/20 bg-neutral-950/70 text-neutral-100 shadow-[0_10px_30px_-8px_rgba(0,0,0,0.45)]'
            : 'border border-neutral-900/15 bg-neutral-100/72 text-neutral-950 shadow-[0_8px_28px_-8px_rgba(0,0,0,0.16)]'
        }`}
      >
        <div className="flex items-center justify-between gap-4 mb-6">
          <h1
            id="auth-heading"
            className={`text-2xl font-bold tracking-tight ${
              themeMode === 'night' ? 'text-neutral-100' : 'text-neutral-950'
            }`}
          >
            Legal Billing
          </h1>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-pressed={themeMode === 'night'}
            aria-label={themeMode === 'night' ? 'Switch to Day Mode' : 'Switch to Night Mode'}
            className={`px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
              themeMode === 'night'
                ? 'border border-neutral-100/22 bg-neutral-900/55 text-neutral-100 hover:bg-neutral-800/80'
                : 'border border-neutral-900/20 bg-white/55 text-neutral-900 hover:bg-white/85'
            }`}
          >
            {themeMode === 'night' ? 'Day Mode' : 'Night Mode'}
          </button>
        </div>

        <h2
          className={`text-base font-semibold mb-5 pb-3 border-b ${
            themeMode === 'night'
              ? 'text-neutral-200 border-neutral-100/18'
              : 'text-neutral-800 border-neutral-900/15'
          }`}
        >
          {mode === 'login' ? 'Log In' : 'Create Account'}
        </h2>

        {error && (
          <div
            role="alert"
            className={`mb-5 px-3 py-2 text-sm border ${
              themeMode === 'night'
                ? 'border-neutral-200/45 bg-neutral-900/85 text-neutral-100'
                : 'border-neutral-900/40 bg-white/85 text-neutral-950'
            }`}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="auth-username"
              className={`block text-sm font-medium mb-1 ${
                themeMode === 'night' ? 'text-neutral-200' : 'text-neutral-800'
              }`}
            >
              Username
            </label>
            <input
              id="auth-username"
              name="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className={`w-full border px-3 py-2 text-sm ${
                themeMode === 'night'
                  ? 'border-neutral-100/22 bg-neutral-900/75 text-neutral-100 focus:outline-2 focus:outline-neutral-200'
                  : 'border-neutral-900/22 bg-white/75 text-neutral-950 focus:outline-2 focus:outline-neutral-800'
              }`}
              required
            />
          </div>

          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-account-name"
                className={`block text-sm font-medium mb-1 ${
                  themeMode === 'night' ? 'text-neutral-200' : 'text-neutral-800'
                }`}
              >
                Name of Account
              </label>
              <input
                id="auth-account-name"
                name="accountName"
                type="text"
                autoComplete="name"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                className={`w-full border px-3 py-2 text-sm ${
                  themeMode === 'night'
                    ? 'border-neutral-100/22 bg-neutral-900/75 text-neutral-100 focus:outline-2 focus:outline-neutral-200'
                    : 'border-neutral-900/22 bg-white/75 text-neutral-950 focus:outline-2 focus:outline-neutral-800'
                }`}
                required
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-password"
              className={`block text-sm font-medium mb-1 ${
                themeMode === 'night' ? 'text-neutral-200' : 'text-neutral-800'
              }`}
            >
              Password
            </label>
            <input
              id="auth-password"
              name="password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`w-full border px-3 py-2 text-sm ${
                themeMode === 'night'
                  ? 'border-neutral-100/22 bg-neutral-900/75 text-neutral-100 focus:outline-2 focus:outline-neutral-200'
                  : 'border-neutral-900/22 bg-white/75 text-neutral-950 focus:outline-2 focus:outline-neutral-800'
              }`}
              required
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className={`w-full border px-4 py-2.5 text-sm font-medium cursor-pointer disabled:opacity-50 transition-colors ${
              themeMode === 'night'
                ? 'bg-neutral-100/90 text-neutral-950 border-neutral-100 hover:bg-white'
                : 'bg-neutral-900/90 text-neutral-50 border-neutral-900 hover:bg-neutral-950'
            }`}
          >
            {submitting
              ? mode === 'login'
                ? 'Logging in...'
                : 'Creating Account...'
              : mode === 'login'
                ? 'Log In'
                : 'Create Account'}
          </button>
        </form>

        <div
          className={`mt-6 pt-4 border-t flex items-center justify-between text-sm ${
            themeMode === 'night' ? 'border-neutral-100/18' : 'border-neutral-900/15'
          }`}
        >
          <span className={themeMode === 'night' ? 'text-neutral-200' : 'text-neutral-800'}>
            {mode === 'login' ? 'Need an account?' : 'Already have an account?'}
          </span>
          <button
            type="button"
            onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
            className={`px-3 py-1.5 text-sm font-medium cursor-pointer transition-colors ${
              themeMode === 'night'
                ? 'border border-neutral-100/22 bg-neutral-900/55 text-neutral-100 hover:bg-neutral-800/80'
                : 'border border-neutral-900/20 bg-white/55 text-neutral-900 hover:bg-white/85'
            }`}
          >
            {mode === 'login' ? 'Create Account' : 'Log In'}
          </button>
        </div>
      </section>
    </main>
  );
}
