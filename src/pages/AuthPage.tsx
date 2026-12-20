import React, { useState } from 'react';
import { ArrowRight, BookOpen, FileEdit, Lock, ShieldCheck, Sparkles, User } from 'lucide-react';
import { useApp } from '../lib/context';
import { BrandMark } from '../components/UI';
import { LanguageSwitcher, ThemeModeAndPalette } from '../components/ThemeToolbar';

const DEMO_ACCOUNTS = [
  { login: 'boshliq', pass: '123456', label: 'Grand Turan · Boshliq', phone: '+998 90 111 22 33', badge: 'GT' },
  { login: 'xodim1', pass: '123456', label: 'Shamsiddin · Xodim', phone: '+998 90 222 33 44', badge: 'SH' },
  { login: 'sheynaz_b', pass: '123456', label: 'Sheynaz · Boshliq', phone: '+998 93 444 55 66', badge: 'ST' },
  { login: 'admin', pass: 'admin123', label: 'Platform Owner (Ega)', phone: '+998 90 000 00 01', badge: 'EG' },
];

export function AuthPage({ onSuccess }: { onSuccess: () => void }) {
  const { t, hydrateAuth, authHeaders } = useApp();
  const [step, setStep] = useState<'login' | 'phone' | 'code'>('login');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [testCode, setTestCode] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!login.trim() || !password) {
      setError(t('auth.invalid_credentials'));
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ login: login.trim(), password, skip2fa: false }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(t(data.error || 'auth.invalid_credentials'));
        return;
      }
      hydrateAuth(data);
      setStep('phone');
    } catch {
      setError(t('errors.server'));
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (acc: (typeof DEMO_ACCOUNTS)[0]) => {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ login: acc.login, password: acc.pass, skip2fa: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.authenticated) {
        setError(t(data.error || 'auth.invalid_credentials'));
        return;
      }
      hydrateAuth(data);
      onSuccess();
    } catch {
      setError(t('errors.server'));
    } finally {
      setLoading(false);
    }
  };

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/2fa/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        credentials: 'include',
        body: JSON.stringify({ phone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(t(data.error || 'auth.phone_mismatch'));
        return;
      }
      setTestCode(data.testMode ? data.code : null);
      setStep('code');
    } catch {
      setError(t('errors.server'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/2fa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        credentials: 'include',
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(t(data.error || 'auth.invalid_code'));
        return;
      }
      hydrateAuth(data);
      onSuccess();
    } catch {
      setError(t('errors.server'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col relative overflow-x-hidden">
      {/* Decorative subtle aurora glow behind auth container */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-70"
        style={{
          backgroundImage:
            'radial-gradient(640px 380px at 16% 18%, var(--accent-weak), transparent 68%), radial-gradient(520px 340px at 84% 82%, rgba(251,146,60,0.14), transparent 70%)',
        }}
      />

      {/* Top strip: Real Logo + UZ|RU|EN + Kun|Tun|Fazo + Color & Background Upload */}
      <header className="relative z-20 h-16 px-4 sm:px-8 flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] gt-glass-bar">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandMark size={34} />
          <div className="min-w-0">
            <div className="font-bold text-[15px] text-[var(--text)] leading-tight truncate">{t('app.name')}</div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Travel Agency CRM</div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <LanguageSwitcher />
          <ThemeModeAndPalette compact={false} />
        </div>
      </header>

      {/* Main luxury split card */}
      <div className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-5xl grid lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Luxury Brand Showcase Card */}
          <div className="lg:col-span-6 relative overflow-hidden rounded-[var(--radius)] border border-white/15 bg-gradient-to-br from-[#003CC7] via-[#1b1a6e] to-[#2e1065] text-white p-7 sm:p-10 flex flex-col justify-between shadow-2xl min-h-[380px]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 -right-16 w-64 h-64 rounded-full opacity-40 blur-3xl"
              style={{ background: 'radial-gradient(circle, #fbbf24, transparent 70%)' }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-20 -left-12 w-72 h-72 rounded-full opacity-35 blur-3xl"
              style={{ background: 'radial-gradient(circle, #a855f7, transparent 70%)' }}
            />

            <div className="relative z-10">
              <div className="inline-flex items-center gap-3">
                <img
                  src="/assets/aistudio/photo_2026-09-22_14-10-19_aad21b01.jpg"
                  alt="Grand Turan Travel Agency"
                  className="w-20 h-20 rounded-2xl object-cover ring-2 ring-white/25 shadow-xl"
                />
                <div>
                  <div className="text-2xl font-bold tracking-tight">Grand Turan</div>
                  <div className="text-xs uppercase tracking-[0.22em] text-amber-300 font-semibold mt-0.5">
                    Travel Agency CRM
                  </div>
                </div>
              </div>

              <h2 className="mt-8 text-2xl sm:text-3xl font-bold leading-tight tracking-tight">
                {t('app.tagline')}
              </h2>

              <div className="mt-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-white/10 border border-white/15 backdrop-blur-md p-3.5">
                  <Sparkles size={16} className="text-amber-300" />
                  <div className="mt-2 text-xs font-semibold">{t('theme.fazo')}</div>
                  <div className="text-[11px] text-white/70 mt-0.5">{t('theme.light')} / {t('theme.dark')}</div>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/15 backdrop-blur-md p-3.5">
                  <FileEdit size={16} className="text-sky-300" />
                  <div className="mt-2 text-xs font-semibold">{t('nav.pdf_editor')}</div>
                  <div className="text-[11px] text-white/70 mt-0.5">Stamp · Merge · Rotate</div>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/15 backdrop-blur-md p-3.5">
                  <BookOpen size={16} className="text-emerald-300" />
                  <div className="mt-2 text-xs font-semibold">{t('nav.training')}</div>
                  <div className="text-[11px] text-white/70 mt-0.5">11 interactive lessons</div>
                </div>
              </div>
            </div>

            <div className="relative z-10 mt-8 pt-5 border-t border-white/15 flex items-center justify-between text-xs text-white/75">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={15} className="text-emerald-300" /> Multi-tenant · 2FA
              </span>
              <span className="font-mono-num">UZ · RU · EN</span>
            </div>
          </div>

          {/* Right: Glassmorphic Sign-In Form + Quick Demo Accounts */}
          <div className="lg:col-span-6 gt-card p-6 sm:p-8 flex flex-col justify-between shadow-xl">
            <div>
              <h1 className="text-xl font-bold text-[var(--text)] tracking-tight">
                {step === 'login' ? t('auth.title') : t('auth.step2_title')}
              </h1>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                {step === 'login' ? t('auth.subtitle') : t('auth.step2_subtitle')}
              </p>

              {error && (
                <div className="mt-4 px-3.5 py-2.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--danger)]/10 text-[var(--danger)] border border-[var(--danger)]/25">
                  {error}
                </div>
              )}

              {step === 'login' && (
                <form onSubmit={handleLogin} noValidate className="mt-5 space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5" htmlFor="gt-login">
                      {t('auth.login')}
                    </label>
                    <div className="relative">
                      <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        id="gt-login"
                        type="text"
                        autoComplete="username"
                        value={login}
                        onChange={(e) => setLogin(e.target.value)}
                        placeholder={t('auth.login')}
                        className="gt-input w-full pl-9 pr-3 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5" htmlFor="gt-pass">
                      {t('auth.password')}
                    </label>
                    <div className="relative">
                      <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        id="gt-pass"
                        type="password"
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••"
                        className="gt-input w-full pl-9 pr-3 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="gt-btn-primary w-full py-2.5 text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>{loading ? t('app.loading') : t('auth.sign_in')}</span>
                    {!loading && <ArrowRight size={15} />}
                  </button>
                </form>
              )}

              {step === 'phone' && (
                <form onSubmit={handleSendCode} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5" htmlFor="gt-phone">
                      {t('auth.phone_label')}
                    </label>
                    <input
                      id="gt-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={t('auth.phone_placeholder')}
                      className="gt-input w-full px-3 py-2.5 text-sm font-mono-num"
                    />
                  </div>
                  <button type="submit" disabled={loading} className="gt-btn-primary w-full py-2.5 text-sm cursor-pointer">
                    {t('auth.send_code')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('login');
                      setError('');
                    }}
                    className="gt-btn-secondary w-full py-2 text-xs cursor-pointer"
                  >
                    {t('auth.back_to_login')}
                  </button>
                </form>
              )}

              {step === 'code' && (
                <form onSubmit={handleVerify} className="mt-5 space-y-4">
                  {testCode && (
                    <div className="px-3.5 py-2.5 text-xs rounded-[var(--radius-sm)] bg-[var(--accent-weak)] border border-[var(--accent-border)] text-[var(--text)]">
                      <span>{t('auth.test_mode_code')} </span>
                      <span className="font-mono-num font-bold text-[var(--accent)]">{testCode}</span>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5" htmlFor="gt-code">
                      {t('auth.code_label')}
                    </label>
                    <input
                      id="gt-code"
                      type="text"
                      required
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="123456"
                      className="gt-input w-full px-3 py-2.5 text-sm font-mono-num tracking-widest"
                    />
                  </div>
                  <button type="submit" disabled={loading} className="gt-btn-primary w-full py-2.5 text-sm cursor-pointer">
                    {t('auth.verify_code')}
                  </button>
                </form>
              )}
            </div>

            {/* Quick demo accounts */}
            <div className="mt-6 pt-5 border-t border-[var(--border)]">
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {t('auth.quick_demo')}
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.login}
                    type="button"
                    disabled={loading}
                    onClick={() => handleDemoLogin(acc)}
                    className="group text-left px-3 py-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] border border-[var(--border)] hover:border-[var(--accent)] transition-all flex items-center gap-2.5 cursor-pointer"
                  >
                    <span className="w-8 h-8 rounded-lg bg-[var(--accent-weak)] text-[var(--accent)] text-[11px] font-bold flex items-center justify-center shrink-0">
                      {acc.badge}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[var(--text)] truncate group-hover:text-[var(--accent)]">
                        {acc.label}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] font-mono-num truncate">
                        {acc.login} / {acc.pass}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
