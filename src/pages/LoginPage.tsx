import { useEffect, useState } from 'react';
import { Facebook, Eye, EyeOff, LoaderCircle, LogIn, Shield, KeyRound } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';

function friendlyError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) return 'Email or password is incorrect.';
  if (lower.includes('email not confirmed')) return 'Please confirm your email before signing in.';
  if (lower.includes('user already registered')) return 'An account with this email already exists. Try signing in instead.';
  if (lower.includes('password should be at least')) return 'Password must be at least 6 characters.';
  if (lower.includes('rate limit') || lower.includes('too many')) return 'Too many attempts. Please wait a moment and try again.';
  if (lower.includes('network') || lower.includes('fetch')) return 'Network error. Check your connection and try again.';
  return message;
}

export default function LoginPage() {
  const { user, profile, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [signupMode, setSignupMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const sendReset = async () => {
    setBusy(true); setError(''); setInfo('');
    if (!email.trim()) {
      setError('Enter your email address first.');
      setBusy(false);
      return;
    }
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/login`,
    });
    if (resetError) {
      setError(friendlyError(resetError.message));
    } else {
      setResetSent(true);
      setInfo(`Password reset link sent to ${email.trim()}. Check your inbox (and spam folder).`);
    }
    setBusy(false);
  };

  useEffect(() => {
    if (loading || !user) return;
    if (profile && ['admin', 'owner'].includes(profile.role) && profile.status === 'active') {
      window.location.replace('/admin');
    } else if (profile) {
      window.location.replace('/account');
    }
  }, [loading, user, profile]);

  const oauth = async (provider: 'google' | 'facebook') => {
    setBusy(true); setError(''); setInfo('');
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/login` },
    });
    if (authError) { setError(friendlyError(authError.message)); setBusy(false); }
  };

  const emailAuth = async (signup: boolean) => {
    setBusy(true); setError(''); setInfo('');
    if (signup && password !== confirmPassword) {
      setError('Passwords do not match.');
      setBusy(false);
      return;
    }
    const result = signup
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });
    if (result.error) {
      setError(friendlyError(result.error.message));
    } else if (signup) {
      if (result.data.session) {
        setInfo('Account created! Redirecting…');
      } else {
        setInfo('Account created. You can now sign in.');
        setSignupMode(false);
        setBusy(false);
      }
    }
    if (result.error) setBusy(false);
  };

  return (
    <main className="min-h-screen bg-[#fff8ed] flex items-center justify-center px-4 py-10 text-stone-900">
      <div className="w-full max-w-md">
        <a href="/hours" className="text-orange-700 font-semibold">← View temple hours</a>
        <div className="mt-5 rounded-3xl bg-white p-7 shadow-xl shadow-orange-900/10 border border-orange-100">
          <div>
            <p className="text-xs uppercase tracking-[.2em] text-orange-600">Temple management</p>
            <h1 className="text-2xl font-bold">{signupMode ? 'Create your account' : 'Welcome back'}</h1>
          </div>
          <p className="mt-5 text-sm text-stone-600">
            {signupMode
              ? 'Enter your email and choose a password to create your account.'
              : forgotMode
                ? 'Enter your email and we will send you a password reset link.'
                : 'Sign in to manage temple hours, special days, users, and staff notifications.'}
          </p>

          {forgotMode ? (
            <form onSubmit={(e) => { e.preventDefault(); void sendReset(); }} className="grid gap-3">
              <label className="text-sm font-semibold">Email
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500"
                  placeholder="you@example.com"
                />
              </label>
              {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
              {info && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{info}</p>}
              <button disabled={busy} className="h-12 rounded-xl bg-orange-600 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-60">
                {busy ? <LoaderCircle size={17} className="animate-spin" /> : <KeyRound size={17} />}
                Send reset link
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => { setForgotMode(false); setError(''); setInfo(''); setResetSent(false); }}
                className="text-sm font-semibold text-orange-700"
              >
                Back to sign in
              </button>
            </form>
          ) : (
          <>
          <div className="mt-6 grid gap-3">
            <button disabled={busy} onClick={() => void oauth('google')} className="h-12 rounded-xl bg-stone-900 text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
              <Shield size={18} /> Continue with Google
            </button>
            <button disabled={busy} onClick={() => void oauth('facebook')} className="h-12 rounded-xl bg-[#1877f2] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
              <Facebook size={18} /> Continue with Facebook
            </button>
          </div>

          <div className="my-6 flex items-center gap-3 text-xs text-stone-400">
            <span className="h-px flex-1 bg-stone-200" /> OR EMAIL <span className="h-px flex-1 bg-stone-200" />
          </div>

          <form
            onSubmit={(e) => { e.preventDefault(); void emailAuth(signupMode); }}
            className="grid gap-3"
          >
            <label className="text-sm font-semibold">Email
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500"
                placeholder="you@example.com"
              />
            </label>

            <label className="text-sm font-semibold">Password
              <div className="relative">
                <input
                  required
                  minLength={6}
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 pr-12 font-normal outline-none focus:border-orange-500"
                  placeholder="At least 6 characters"
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-3 text-stone-400">
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </label>

            {signupMode && (
              <label className="text-sm font-semibold">Confirm password
                <div className="relative">
                  <input
                    required
                    minLength={6}
                    type={showConfirm ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 pr-12 font-normal outline-none focus:border-orange-500"
                    placeholder="Re-enter your password"
                  />
                  <button type="button" onClick={() => setShowConfirm(!showConfirm)} className="absolute right-3 top-3 text-stone-400">
                    {showConfirm ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </label>
            )}

            {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            {info && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{info}</p>}

            <button disabled={busy} className="h-12 rounded-xl bg-orange-600 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-60">
              {busy
                ? <LoaderCircle size={17} className="animate-spin" />
                : <LogIn size={17} />}
              {signupMode ? 'Create account' : 'Sign in'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setSignupMode(!signupMode);
                setError('');
                setInfo('');
                setConfirmPassword('');
              }}
              className="text-sm font-semibold text-orange-700"
            >
              {signupMode ? 'Already have an account? Sign in' : 'New here? Create an account'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => { setForgotMode(true); setError(''); setInfo(''); setResetSent(false); }}
              className="text-sm font-semibold text-stone-500 underline"
            >
              Forgot password?
            </button>
          </form>
          </>
          )}

          <details className="mt-6 rounded-2xl border border-orange-100 bg-orange-50/60 p-4 text-sm">
            <summary className="cursor-pointer font-bold text-orange-800">Owner check — verify your admin access</summary>
            <ol className="mt-3 grid gap-2 text-stone-700 list-decimal list-inside">
              <li>Sign in above with <b>adhikarygamingyt@gmail.com</b>.</li>
              <li>You should be redirected to <b>/admin</b> automatically within a second or two.</li>
              <li>The dashboard header must show the badge <b>OWNER</b> next to your name.</li>
              <li>The left menu must list: Overview, Users, Admins, Content, FAQs, Social media, Settings.</li>
              <li>Open <b>Admins</b> — as owner you can create new admin accounts there.</li>
              <li>Open <b>Social media</b> — you should see the followers dashboard and the API connections section where keys are saved.</li>
              <li>To confirm anytime, visit <a className="font-bold text-orange-700 underline" href="/admin">/admin</a> directly while signed in.</li>
            </ol>
            <p className="mt-3 text-xs text-stone-500">
              If you are redirected back here or see no OWNER badge, sign out fully and sign in again — the access check refreshes on sign-in.
            </p>
          </details>
        </div>
      </div>
    </main>
  );
}
