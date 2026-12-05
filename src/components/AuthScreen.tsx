import { useState } from 'react';
import { authService } from '../services/authService';
import type { UserProfile } from '../types/crm';
import { FolioLogo } from './FolioLogo';

interface AuthScreenProps {
  onAuthenticated: (profile: UserProfile) => void;
}

type AuthMode = 'signin' | 'signup';

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setNotice(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (mode === 'signup' && !fullName.trim()) {
      setError('Full name is required.');
      return;
    }
    if (!email.trim()) {
      setError('Email address is required.');
      return;
    }
    if (!password) {
      setError('Password is required.');
      return;
    }
    if (mode === 'signup' && password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const profile = await authService.signIn(email, password);
        onAuthenticated(profile);
      } else {
        const result = await authService.signUp(fullName, email, password);
        if (result.requiresEmailConfirmation || !result.profile) {
          setNotice(
            'Account created. Check your inbox to confirm your email address, then sign in.',
          );
          setMode('signin');
          setPassword('');
        } else {
          onAuthenticated(result.profile);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Authentication failed. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#FAF9F5] text-[#1F241D] lg:flex-row">
      {/* Deep Olive Editorial Left Panel */}
      <aside className="flex flex-col justify-between border-b border-[#262C20] bg-[#343C2C] px-8 py-10 text-[#FAF9F5] lg:w-[380px] lg:shrink-0 lg:border-r lg:border-b-0 lg:px-10 lg:py-12">
        <div>
          <div className="flex items-center gap-2.5">
            <FolioLogo size={32} />
            <span className="font-[var(--font-display)] text-lg font-semibold tracking-tight text-[#FAF9F5]">
              Folio
            </span>
          </div>
          <h1 className="mt-8 text-2xl font-semibold leading-snug tracking-tight text-[#FAF9F5] [text-wrap:balance]">
            Shared client directory and knowledgebase
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#C7CEBD]">
            Sign in with your team credentials to manage clients, collaborate on
            rich documents in real time, and search across every account.
          </p>
        </div>

        <div className="mt-10 border-t border-[#46503B] pt-6 text-xs leading-relaxed text-[#A9B29B]">
          All team members can create and edit clients, documents, and notes.
          Permanent client deletion is reserved for workspace admins.
        </div>
      </aside>

      {/* Clean White Auth Sheet */}
      <main className="flex flex-1 items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-md rounded-md border border-[#E2E0D6] bg-white">
          {/* Segmented Mode Switch */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 border-b border-[#E2E0D6] bg-[#FAF9F5]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => switchMode('signin')}
              className={`border-b-2 px-4 py-3 text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                mode === 'signin'
                  ? 'border-[#C65C3B] bg-white text-[#1F241D]'
                  : 'border-transparent text-[#565E50] hover:text-[#1F241D]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => switchMode('signup')}
              className={`border-b-2 px-4 py-3 text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                mode === 'signup'
                  ? 'border-[#C65C3B] bg-white text-[#1F241D]'
                  : 'border-transparent text-[#565E50] hover:text-[#1F241D]'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4 p-6 sm:p-8">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-[#1F241D]">
                {mode === 'signin'
                  ? 'Sign in to Folio'
                  : 'Create your team account'}
              </h2>
              <p className="mt-1 text-xs text-[#565E50]">
                {mode === 'signin'
                  ? 'Enter your email and password to open the workspace.'
                  : 'Your full name appears on client and document edit stamps.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded border border-[#C65C3B]/45 bg-[#F5E9D5] px-3 py-2 text-xs text-[#8E3B21]"
              >
                {error}
              </div>
            )}

            {notice && (
              <div
                role="status"
                className="rounded border border-[#5D6B42]/40 bg-[#F5E9D5] px-3 py-2 text-xs text-[#343C2C]"
              >
                {notice}
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-fullname-input"
                  className="block text-xs font-medium text-[#343C2C]"
                >
                  Full Name <span className="text-[#C65C3B]">*</span>
                </label>
                <input
                  id="auth-fullname-input"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="e.g., Elena Rostova"
                  className="mt-1.5 w-full rounded border border-[#D5D2C6] bg-white px-3 py-2 text-sm text-[#1F241D] placeholder:text-[#8E9587] focus:border-[#C65C3B] focus:outline-none focus:ring-1 focus:ring-[#C65C3B]"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email-input"
                className="block text-xs font-medium text-[#343C2C]"
              >
                Work Email <span className="text-[#C65C3B]">*</span>
              </label>
              <input
                id="auth-email-input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@company.com"
                className="mt-1.5 w-full rounded border border-[#D5D2C6] bg-white px-3 py-2 text-sm text-[#1F241D] placeholder:text-[#8E9587] focus:border-[#C65C3B] focus:outline-none focus:ring-1 focus:ring-[#C65C3B]"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password-input"
                className="block text-xs font-medium text-[#343C2C]"
              >
                Password <span className="text-[#C65C3B]">*</span>
              </label>
              <input
                id="auth-password-input"
                type="password"
                autoComplete={
                  mode === 'signin' ? 'current-password' : 'new-password'
                }
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={
                  mode === 'signup' ? 'At least 8 characters' : 'Enter password'
                }
                className="mt-1.5 w-full rounded border border-[#D5D2C6] bg-white px-3 py-2 text-sm text-[#1F241D] placeholder:text-[#8E9587] focus:border-[#C65C3B] focus:outline-none focus:ring-1 focus:ring-[#C65C3B]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full rounded bg-[#C65C3B] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#E88A5B] active:bg-[#B24F31] disabled:opacity-60 transition-colors duration-150 cursor-pointer"
            >
              {submitting
                ? mode === 'signin'
                  ? 'Signing in...'
                  : 'Creating account...'
                : mode === 'signin'
                  ? 'Sign In'
                  : 'Create Account'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
