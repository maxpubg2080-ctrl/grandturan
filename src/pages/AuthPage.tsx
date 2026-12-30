import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, FileEdit, Lock, Phone, ShieldCheck, Sparkles, User, UserPlus } from 'lucide-react';
import { useApp } from '../lib/context';
import { BrandMark } from '../components/UI';
import { LanguageSwitcher, ThemeModeAndPalette } from '../components/ThemeToolbar';
import { FxRateBadge } from '../components/FxRateBadge';

export function AuthPage({ onSuccess }: { onSuccess: () => void }) {
  const { t, locale, hydrateAuth, authHeaders } = useApp();
  const [step, setStep] = useState<'loading' | 'setup' | 'login' | 'phone' | 'code'>('loading');
  const [name, setName] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [deliveryChannel, setDeliveryChannel] = useState<'telegram' | 'sms' | ''>('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const setupCopy =
    locale === 'ru'
      ? {
          title: 'Первоначальная настройка',
          subtitle: 'Создайте учётную запись владельца платформы для запуска системы.',
          nameLabel: 'Имя и фамилия',
          namePlaceholder: 'Введите имя',
          loginLabel: 'Логин администратора',
          phoneLabel: 'Телефон',
          passLabel: 'Пароль (минимум 8 символов)',
          submit: 'Создать аккаунт и войти',
          passShort: 'Пароль должен быть не менее 8 символов.',
          required: 'Заполните все обязательные поля.',
          exists: 'Система уже инициализирована.',
          badLogin: 'Этот логин уже занят.',
        }
      : locale === 'en'
      ? {
          title: 'Initial Setup',
          subtitle: 'Create the platform owner account to launch your CRM.',
          nameLabel: 'Full name',
          namePlaceholder: 'Enter full name',
          loginLabel: 'Owner login',
          phoneLabel: 'Phone number',
          passLabel: 'Password (min 8 characters)',
          submit: 'Create owner & enter',
          passShort: 'Password must be at least 8 characters.',
          required: 'Please fill in all required fields.',
          exists: 'System is already initialized.',
          badLogin: 'This login is already taken.',
        }
      : {
          title: 'Dastlabki sozlash',
          subtitle: 'Tizimni ishga tushirish uchun platforma egasi hisobini yarating.',
          nameLabel: 'Ism va familiya',
          namePlaceholder: 'Ismingizni kiriting',
          loginLabel: 'Ega logini',
          phoneLabel: 'Telefon raqam',
          passLabel: 'Parol (kamida 8 belgi)',
          submit: 'Hisob yaratish va kirish',
          passShort: 'Parol kamida 8 ta belgidan iborat bo‘lishi kerak.',
          required: 'Barcha majburiy maydonlarni to‘ldiring.',
          exists: 'Tizim allaqachon ishga tushirilgan.',
          badLogin: 'Bu login allaqachon band.',
        };

  useEffect(() => {
    let active = true;
    fetch('/api/auth/setup-status', { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setStep(d?.needsSetup ? 'setup' : 'login');
      })
      .catch(() => {
        if (active) setStep('login');
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !login.trim() || !password) {
      setError(setupCopy.required);
      return;
    }
    if (password.length < 8) {
      setError(setupCopy.passShort);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          ism: name.trim(),
          login: login.trim(),
          password,
          telefon: phone.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.authenticated) {
        if (data.error === 'ALREADY_INITIALIZED') {
          setError(setupCopy.exists);
          setStep('login');
        } else if (data.error === 'PASSWORD_TOO_SHORT') {
          setError(setupCopy.passShort);
        } else if (data.error === 'LOGIN_TAKEN') {
          setError(setupCopy.badLogin);
        } else {
          setError(t(data.error || 'errors.server'));
        }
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
        body: JSON.stringify({ login: login.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(t(data.error || 'auth.invalid_credentials'));
        return;
      }
      hydrateAuth(data);
      if (data.authenticated) {
        onSuccess();
        return;
      }
      setStep('phone');
    } catch {
      setError(t('errors.server'));
    } finally {
      setLoading(false);
    }
  };

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!phone.trim()) {
      setError(t('auth.phone_mismatch'));
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/2fa/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        credentials: 'include',
        body: JSON.stringify({ phone: phone.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(t(data.error || 'auth.phone_mismatch'));
        return;
      }
      setDeliveryChannel(data.channel === 'sms' ? 'sms' : 'telegram');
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
    if (!code.trim()) {
      setError(t('auth.invalid_code'));
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/2fa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        credentials: 'include',
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = await res.json().catch(() => ({}));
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
      {/* Subtle decorative glow behind auth container */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-70"
        style={{
          backgroundImage:
            'radial-gradient(640px 380px at 16% 18%, var(--accent-weak), transparent 68%), radial-gradient(520px 340px at 84% 82%, rgba(251,146,60,0.14), transparent 70%)',
        }}
      />

      {/* Top strip: Brand Logo + UZ|RU|EN + Kun|Tun|Fazo + Color & Background */}
      <header className="relative z-20 h-16 px-4 sm:px-8 flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] gt-glass-bar">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandMark size={34} />
          <div className="min-w-0">
            <div className="font-bold text-[15px] text-[var(--text)] leading-tight truncate">{t('app.name')}</div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Travel Agency CRM</div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <FxRateBadge />
          <LanguageSwitcher />
          <ThemeModeAndPalette compact={false} />
        </div>
      </header>

      {/* Main split card */}
      <div className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-5xl grid lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Brand Showcase Card */}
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
                  <div className="text-[11px] text-white/70 mt-0.5">Edit · Sign · OCR</div>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/15 backdrop-blur-md p-3.5">
                  <BookOpen size={16} className="text-emerald-300" />
                  <div className="mt-2 text-xs font-semibold">{t('nav.training')}</div>
                  <div className="text-[11px] text-white/70 mt-0.5">11 lessons</div>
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

          {/* Right: Clean Production Sign-In or First-Run Owner Setup */}
          <div className="lg:col-span-6 gt-card p-6 sm:p-9 flex flex-col justify-center shadow-xl">
            <div>
              <h1 className="text-xl font-bold text-[var(--text)] tracking-tight">
                {step === 'setup'
                  ? setupCopy.title
                  : step === 'login' || step === 'loading'
                  ? t('auth.title')
                  : t('auth.step2_title')}
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                {step === 'setup'
                  ? setupCopy.subtitle
                  : step === 'login' || step === 'loading'
                  ? t('auth.subtitle')
                  : t('auth.step2_subtitle')}
              </p>

              {error && (
                <div className="mt-4 px-3.5 py-2.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--danger)]/10 text-[var(--danger)] border border-[var(--danger)]/25">
                  {error}
                </div>
              )}

              {step === 'loading' && (
                <div className="mt-8 py-6 text-center text-xs text-[var(--text-muted)]">{t('app.loading')}</div>
              )}

              {step === 'setup' && (
                <form onSubmit={handleSetup} noValidate className="mt-6 space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5" htmlFor="gt-setup-name">
                      {setupCopy.nameLabel}
                    </label>
                    <div className="relative">
                      <UserPlus size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        id="gt-setup-name"
                        type="text"
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={setupCopy.namePlaceholder}
                        className="gt-input w-full pl-9 pr-3 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5" htmlFor="gt-setup-login">
                      {setupCopy.loginLabel}
                    </label>
                    <div className="relative">
                      <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        id="gt-setup-login"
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
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5" htmlFor="gt-setup-phone">
                      {setupCopy.phoneLabel}
                    </label>
                    <div className="relative">
                      <Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        id="gt-setup-phone"
                        type="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+998"
                        className="gt-input w-full pl-9 pr-3 py-2.5 text-sm font-mono-num"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5" htmlFor="gt-setup-pass">
                      {setupCopy.passLabel}
                    </label>
                    <div className="relative">
                      <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        id="gt-setup-pass"
                        type="password"
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="gt-input w-full pl-9 pr-3 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="gt-btn-primary w-full py-2.5 text-sm inline-flex items-center justify-center gap-2 cursor-pointer mt-2"
                  >
                    <span>{loading ? t('app.loading') : setupCopy.submit}</span>
                    {!loading && <ArrowRight size={15} />}
                  </button>
                </form>
              )}

              {step === 'login' && (
                <form onSubmit={handleLogin} noValidate className="mt-6 space-y-4">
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
                        placeholder="••••••••"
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
                <form onSubmit={handleSendCode} noValidate className="mt-6 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5" htmlFor="gt-phone">
                      {t('auth.phone_label')}
                    </label>
                    <input
                      id="gt-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+998"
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
                <form onSubmit={handleVerify} noValidate className="mt-6 space-y-4">
                  {deliveryChannel && (
                    <div className="px-3.5 py-2.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent-weak)] text-[var(--text)] border border-[var(--accent-border)]">
                      {deliveryChannel === 'sms' ? t('auth.code_sent_sms') : t('auth.code_sent_tg')}
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5" htmlFor="gt-code">
                      {t('auth.code_label')}
                    </label>
                    <input
                      id="gt-code"
                      type="text"
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="••••••"
                      className="gt-input w-full px-3 py-2.5 text-sm font-mono-num tracking-widest"
                    />
                  </div>
                  <button type="submit" disabled={loading} className="gt-btn-primary w-full py-2.5 text-sm cursor-pointer">
                    {t('auth.verify_code')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('phone');
                      setCode('');
                      setError('');
                    }}
                    className="gt-btn-secondary w-full py-2 text-xs cursor-pointer"
                  >
                    {t('auth.back_to_login')}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
