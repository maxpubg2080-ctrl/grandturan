import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

function getRecoveryCopy() {
  let lang = 'uz';
  try {
    lang = localStorage.getItem('gt_locale') || 'uz';
  } catch {
    lang = 'uz';
  }
  if (lang === 'ru') {
    return {
      title: 'Произошла ошибка загрузки',
      desc: 'Старый кэш браузера или временная ошибка помешали открыть страницу. Нажмите кнопку ниже, чтобы обновить приложение.',
      reload: 'Обновить страницу',
      clear: 'Очистить кэш и перезапустить',
    };
  }
  if (lang === 'en') {
    return {
      title: 'Something went wrong',
      desc: 'A stale browser cache or temporary error interrupted loading. Click below to reload the application.',
      reload: 'Reload page',
      clear: 'Clear cache & restart',
    };
  }
  return {
    title: 'Sahifani yuklashda xatolik yuz berdi',
    desc: 'Brauzerning eski keshi yoki vaqtinchalik xatolik tufayli oyna ochilmadi. Quyidagi tugma orqali dasturni qayta yuklang.',
    reload: 'Sahifani yangilash',
    clear: 'Keshni tozalab qayta ochish',
  };
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || '' };
  }

  componentDidCatch(error: Error) {
    console.error('[GrandTuran ErrorBoundary]', error);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleClearAndReload = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // ignore cleanup failures
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    const copy = getRecoveryCopy();
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400 text-xl font-bold">
            !
          </div>
          <h1 className="text-lg font-semibold text-white">{copy.title}</h1>
          <p className="text-sm text-slate-400 leading-relaxed">{copy.desc}</p>
          {this.state.message && (
            <p className="rounded-lg bg-slate-950/70 px-3 py-2 text-xs text-slate-400 break-words">
              {this.state.message}
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2 justify-center">
            <button
              type="button"
              onClick={this.handleReload}
              className="rounded-xl bg-blue-600 hover:bg-blue-500 px-4 py-2.5 text-sm font-medium text-white cursor-pointer transition-colors"
            >
              {copy.reload}
            </button>
            <button
              type="button"
              onClick={this.handleClearAndReload}
              className="rounded-xl border border-slate-700 hover:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 cursor-pointer transition-colors"
            >
              {copy.clear}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
