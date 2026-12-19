import React, { useState } from 'react';
import {
  Lock,
  Mail,
  KeyRound,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  Cloud,
  CheckCircle2,
} from 'lucide-react';
import {
  getCloudConfig,
  getSupabaseClient,
  saveCloudConfig,
  hashPassword,
  getLocalAdminAuth,
  saveLocalAdminAuth,
  setLocalSessionUnlocked,
} from '../services/dataStore.js';

export default function AuthGate({ onAuthenticated, onCloudConfigured }) {
  const client = getSupabaseClient();
  const isCloudMode = Boolean(client);
  const existingLocalAdmin = getLocalAdminAuth();

  const [mode, setMode] = useState(
    isCloudMode ? 'cloud-login' : existingLocalAdmin ? 'local-login' : 'local-setup'
  );
  const [email, setEmail] = useState(
    existingLocalAdmin?.username || (isCloudMode ? '' : 'admin')
  );
  const [companyName, setCompanyName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Optional quick Supabase setup directly from login screen
  const [showCloudForm, setShowCloudForm] = useState(false);
  const initialCfg = getCloudConfig();
  const [sbUrl, setSbUrl] = useState(initialCfg.supabaseUrl || '');
  const [sbKey, setSbKey] = useState(initialCfg.supabaseAnonKey || '');

  const handleCloudLogin = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    try {
      const { data, error: authErr } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr) throw authErr;
      onAuthenticated?.({ mode: 'cloud', user: data.user });
    } catch (err) {
      setError(err?.message || 'Invalid email or password.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const { error: authErr } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      });
      if (authErr) throw authErr;
    } catch (err) {
      setError(err?.message || 'Could not sign in with Google.');
    } finally {
      setBusy(false);
    }
  };

  const handleCloudSignup = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!companyName.trim()) {
      setError('Enter your company name.');
      return;
    }
    if (password.length < 8) {
      setError('Choose a password with at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const { data, error: authErr } = await client.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { company_name: companyName.trim() },
        },
      });
      if (authErr) throw authErr;
      if (data.session && data.user) {
        onAuthenticated?.({ mode: 'cloud', user: data.user });
      } else {
        setMode('cloud-login');
        setPassword('');
        setConfirmPassword('');
        setInfo('Account created. Confirm your email, then sign in to finish company setup.');
      }
    } catch (err) {
      setError(err?.message || 'Could not create your account.');
    } finally {
      setBusy(false);
    }
  };

  const handleLocalSetup = async (e) => {
    e.preventDefault();
    setError('');
    const user = email.trim();
    if (!user) {
      setError('Enter an admin username (e.g., admin).');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
      const hash = await hashPassword(password, salt);
      saveLocalAdminAuth({ username: user, salt, hash });
      setLocalSessionUnlocked(true);
      onAuthenticated?.({ mode: 'local', user: { email: user } });
    } finally {
      setBusy(false);
    }
  };

  const handleLocalLogin = async (e) => {
    e.preventDefault();
    setError('');
    if (!existingLocalAdmin) return;
    setBusy(true);
    try {
      const hash = await hashPassword(password, existingLocalAdmin.salt);
      const userOk =
        email.trim().toLowerCase() === existingLocalAdmin.username.toLowerCase();
      if (!userOk || hash !== existingLocalAdmin.hash) {
        setError('Incorrect username or password.');
        return;
      }
      setLocalSessionUnlocked(true);
      onAuthenticated?.({ mode: 'local', user: { email: existingLocalAdmin.username } });
    } finally {
      setBusy(false);
    }
  };

  const handleQuickCloudSave = (e) => {
    e.preventDefault();
    setError('');
    if (!sbUrl.trim() || !sbKey.trim()) {
      setError('Paste both Supabase Project URL and Anon Key.');
      return;
    }
    saveCloudConfig({
      ...getCloudConfig(),
      supabaseUrl: sbUrl.trim(),
      supabaseAnonKey: sbKey.trim(),
    });
    setShowCloudForm(false);
    setMode('cloud-login');
    setInfo('Supabase connected. Sign in or create a company account.');
    onCloudConfigured?.();
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
        {/* App Header */}
        <div className="bg-teal-800 text-white px-6 py-6 text-center space-y-2">
          <img
            src="/icon.svg"
            alt="Inventory and Billing"
            className="w-14 h-14 rounded-2xl mx-auto shadow-md"
          />
          <div>
            <h1 className="text-lg font-extrabold tracking-tight">
              Inventory &amp; Billing
            </h1>
            <p className="text-xs text-teal-100 flex items-center justify-center gap-1.5 mt-0.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              {isCloudMode
                ? 'Protected by company account'
                : 'Local account lock'}
            </p>
          </div>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{info}</span>
            </div>
          )}

          {showCloudForm ? (
            <form onSubmit={handleQuickCloudSave} className="space-y-3">
              <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Cloud className="w-4 h-4 text-sky-600" />
                Connect Supabase Project
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Supabase Project URL
                </label>
                <input
                  type="url"
                  value={sbUrl}
                  onChange={(e) => setSbUrl(e.target.value)}
                  placeholder="https://xxxxx.supabase.co"
                  className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Supabase Anon Key
                </label>
                <input
                  type="password"
                  value={sbKey}
                  onChange={(e) => setSbKey(e.target.value)}
                  placeholder="eyJhbGciOi..."
                  className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCloudForm(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
                >
                  Connect &amp; Continue
                </button>
              </div>
            </form>
          ) : mode === 'cloud-signup' ? (
            <form onSubmit={handleCloudSignup} className="space-y-3.5">
              <div>
                <h2 className="font-extrabold text-base text-slate-900">Create a company account</h2>
                <p className="text-xs text-slate-500">
                  Your company name, products, bills, and settings are private to your account.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Company Name</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Your company name"
                  autoComplete="organization"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password (at least 8 characters)
                </label>
                <input
                  type={showPwd ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm password
                </label>
                <input
                  type={showPwd ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                {busy ? 'Creating account...' : 'Create Company Account'}
              </button>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={busy}
                className="w-full py-3 rounded-xl border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-slate-800 font-bold text-sm flex items-center justify-center gap-2"
              >
                <span aria-hidden="true" className="text-lg font-extrabold text-blue-600">G</span>
                {busy ? 'Redirecting to Google...' : 'Continue with Google'}
              </button>
              <button
                type="button"
                onClick={() => setMode('cloud-login')}
                className="w-full py-2 text-sky-800 hover:bg-sky-50 font-semibold text-xs rounded-xl"
              >
                Back to sign in
              </button>
            </form>
          ) : mode === 'cloud-login' ? (
            <form onSubmit={handleCloudLogin} className="space-y-3.5">
              <div>
                <h2 className="font-extrabold text-base text-slate-900">Sign in</h2>
                <p className="text-xs text-slate-500">
                  Sign in to your company account.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPwd ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="p-1.5 text-slate-400 hover:text-slate-600 absolute right-2 top-1/2 -translate-y-1/2"
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                {busy ? 'Signing in...' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={busy}
                className="w-full py-3 rounded-xl border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-slate-800 font-bold text-sm flex items-center justify-center gap-2"
              >
                <span aria-hidden="true" className="text-lg font-extrabold text-blue-600">G</span>
                {busy ? 'Redirecting to Google...' : 'Continue with Google'}
              </button>

              <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3 leading-relaxed">
                Company accounts keep their inventory and billing records private from other accounts.
              </div>
              <button
                type="button"
                onClick={() => setMode('cloud-signup')}
                className="w-full py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 font-bold text-xs"
              >
                Create a new company account
              </button>
            </form>
          ) : mode === 'local-setup' ? (
            <form onSubmit={handleLocalSetup} className="space-y-3.5">
              <div>
                <h2 className="font-extrabold text-base text-slate-900">
                  Create Local Admin Account
                </h2>
                <p className="text-xs text-slate-500">
                  Set a username and password for this device. For separate accounts and cloud sync, connect Supabase below.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Admin Username / Email
                </label>
                <input
                  type="text"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Create Password (min 6 chars)
                </label>
                <div className="relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Choose a strong password"
                    className="w-full px-3 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="p-1.5 text-slate-400 hover:text-slate-600 absolute right-2 top-1/2 -translate-y-1/2"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm Password
                </label>
                <input
                  type={showPwd ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-extrabold text-sm flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" />
                Save Admin &amp; Open App
              </button>

              <button
                type="button"
                onClick={() => setShowCloudForm(true)}
                className="w-full py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <Cloud className="w-4 h-4" />
                Already have Supabase? Connect Cloud Auth
              </button>
            </form>
          ) : (
            <form onSubmit={handleLocalLogin} className="space-y-3.5">
              <div>
                <h2 className="font-extrabold text-base text-slate-900">Unlock Admin Panel</h2>
                <p className="text-xs text-slate-500">
                  Enter your local admin password to access bills and inventory.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Admin Username
                </label>
                <input
                  type="text"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full px-3 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="p-1.5 text-slate-400 hover:text-slate-600 absolute right-2 top-1/2 -translate-y-1/2"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-extrabold text-sm flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" />
                Unlock App
              </button>

              <button
                type="button"
                onClick={() => setShowCloudForm(true)}
                className="w-full py-2 rounded-xl text-sky-800 hover:bg-sky-50 font-semibold text-xs flex items-center justify-center gap-1.5"
              >
                <Cloud className="w-3.5 h-3.5" />
                Switch to Supabase Cloud Auth
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
