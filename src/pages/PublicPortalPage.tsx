import React, { useEffect, useState } from 'react';
import { FileText, Phone } from 'lucide-react';
import { useApp } from '../lib/context';
import { fmtDate, fmtMoney, Locale, normalizeLocale } from '../shared/i18n-core';

interface PortalPayload {
  locale: Locale;
  firm: { name: string; phone: string; accent: string };
  deal: { id: number; docNumber: string; type: string; route: string; date: string; pax: number; total: number; paid: number; debt: number; currency: string; stage: string };
  client: { name: string; phone: string };
  manager: { name: string; phone: string };
  payments: Array<{ id: number; summa: number; sana: string; tur: string; izoh: string }>;
  checklist: Array<{ label: string; status: string; file: { id: number; nom: string; hajm: number } | null }>;
}

// Always light, clean print-friendly view (§4.3 & §14). NEVER exposes netto/cost.
export function PublicPortalPage({ token }: { token: string }) {
  const { t, setLocale } = useApp();
  const [data, setData] = useState<PortalPayload | null>(null);
  const [error, setError] = useState(false);
  const [lang, setLang] = useState<Locale>(() => {
    const qp = new URLSearchParams(window.location.search).get('til');
    return normalizeLocale(qp || 'uz');
  });

  useEffect(() => {
    fetch(`/api/portal/${encodeURIComponent(token)}?til=${lang}`)
      .then((r) => {
        if (!r.ok) throw new Error('expired');
        return r.json();
      })
      .then((payload: PortalPayload) => {
        setData(payload);
        setLocale(lang);
      })
      .catch(() => setError(true));
  }, [token, lang, setLocale]);

  if (error) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E2E8F0] rounded-xl p-8 text-center space-y-3">
          <h1 className="text-lg font-semibold">{t('portal.title')}</h1>
          <p className="text-sm text-[#64748B]">{t('portal.expired')}</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-sm text-[#64748B]">{t('app.loading')}</div>;
  }

  const accent = data.firm.accent || '#1F5EFF';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="text-white px-6 py-8" style={{ backgroundColor: accent }}>
        <div className="max-w-3xl mx-auto flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xl font-bold">{data.firm.name}</div>
            <div className="text-sm opacity-90 mt-1">{data.deal.docNumber} · {data.client.name}</div>
          </div>
          <div className="inline-flex bg-white/15 rounded-lg p-0.5">
            {(['uz', 'ru', 'en'] as Locale[]).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                className={`px-2.5 py-1 text-xs font-semibold uppercase rounded-md cursor-pointer ${lang === l ? 'bg-white text-[#0F172A]' : 'text-white'}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 -mt-5 pb-12 space-y-5">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 grid grid-cols-3 gap-4">
          <div>
            <div className="text-xs text-[#64748B]">{t('portal.total')}</div>
            <div className="font-mono-num text-xl font-bold mt-1">{fmtMoney(data.deal.total, data.deal.currency)}</div>
          </div>
          <div>
            <div className="text-xs text-[#64748B]">{t('portal.paid')}</div>
            <div className="font-mono-num text-xl font-bold text-[#15803D] mt-1">{fmtMoney(data.deal.paid, data.deal.currency)}</div>
          </div>
          <div>
            <div className="text-xs text-[#64748B]">{t('portal.debt')}</div>
            <div className={`font-mono-num text-xl font-bold mt-1 ${data.deal.debt > 0 ? 'text-[#B91C1C]' : 'text-[#0F172A]'}`}>
              {fmtMoney(data.deal.debt, data.deal.currency)}
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-3">
          <h2 className="text-sm font-semibold">{t('portal.deal_summary')}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div>
              <div className="text-xs text-[#64748B]">{t('portal.route')}</div>
              <div className="font-medium mt-0.5">{data.deal.route}</div>
            </div>
            <div>
              <div className="text-xs text-[#64748B]">{t('portal.date')}</div>
              <div className="font-mono-num font-medium mt-0.5">{fmtDate(data.deal.date)}</div>
            </div>
            <div>
              <div className="text-xs text-[#64748B]">{t('portal.pax')}</div>
              <div className="font-mono-num font-medium mt-0.5">{data.deal.pax}</div>
            </div>
            <div>
              <div className="text-xs text-[#64748B]">{t('deals.type')}</div>
              <div className="font-medium mt-0.5">{t(`deals.type.${data.deal.type}`)}</div>
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-3">
          <h2 className="text-sm font-semibold">{t('portal.payments')}</h2>
          {data.payments.length === 0 ? (
            <p className="text-xs text-[#64748B]">{t('deals.no_payments')}</p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {data.payments.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="text-[#475569]">{fmtDate(p.sana)} · {t(`deals.method.${p.tur}`)}</span>
                  <span className="font-mono-num font-semibold">{fmtMoney(p.summa, data.deal.currency)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-3">
          <h2 className="text-sm font-semibold">{t('portal.documents')}</h2>
          <div className="divide-y divide-[#E2E8F0]">
            {data.checklist.map((item) => (
              <div key={item.label} className="py-2.5 flex items-center justify-between text-sm">
                <span>{item.label}</span>
                {item.file ? (
                  <a href={`/api/portal/${encodeURIComponent(token)}/file/${item.file.id}`} className="text-xs font-medium hover:underline" style={{ color: accent }}>
                    {t('common.download')} ({item.file.nom})
                  </a>
                ) : (
                  <span className="text-xs text-[#64748B]">{t(`portal.doc_${item.status}`)}</span>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs text-[#64748B]">{t('portal.manager')}</div>
            <div className="font-semibold text-sm mt-0.5">{data.manager.name}</div>
            <div className="font-mono-num text-xs text-[#475569]">{data.manager.phone}</div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={`/api/portal/${encodeURIComponent(token)}/pdf?til=${lang}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white text-xs font-semibold"
              style={{ backgroundColor: accent }}
            >
              <FileText size={14} /> {t('portal.pdf_btn')}
            </a>
            {data.manager.phone && (
              <a href={`tel:${data.manager.phone}`} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#0F172A]">
                <Phone size={14} /> {t('portal.contact_btn')}
              </a>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export function ManualPage() {
  const { t } = useApp();
  const matrix = [
    { feature: t('nav.deals'), ega: 'All', boshliq: 'Firm', xodim: 'Own' },
    { feature: t('nav.clients'), ega: 'All', boshliq: 'Firm', xodim: 'Own' },
    { feature: t('nav.cash'), ega: '—', boshliq: 'Firm', xodim: '—' },
    { feature: t('nav.debts'), ega: '—', boshliq: 'Firm', xodim: '—' },
    { feature: t('nav.audit'), ega: 'All', boshliq: 'Firm', xodim: '—' },
    { feature: t('nav.firms'), ega: 'All', boshliq: '—', xodim: '—' },
    { feature: t('nav.tariffs'), ega: 'All', boshliq: '—', xodim: '—' },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="gt-card p-6 space-y-4">
        <h2 className="text-base font-semibold text-[var(--text)]">{t('manual.note_example_title')}</h2>
        <pre className="p-4 rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] border border-[var(--border)] text-xs font-mono-num text-[var(--text)]">
{`Yo'nalish
KK.OO
Odam soni
Netto
Brutto
@telegram / +998...`}
        </pre>
        <h3 className="text-sm font-semibold text-[var(--text)] pt-2">{t('manual.voice_example_title')}</h3>
        <p className="text-xs text-[var(--text-secondary)]">“Yo'nalish, sana, odam soni, netto, brutto, mijoz”</p>
        <h3 className="text-sm font-semibold text-[var(--text)] pt-2">{t('manual.pwa_title')}</h3>
        <p className="text-xs text-[var(--text-secondary)]">{t('manual.pwa_desc')}</p>
      </div>

      <div className="gt-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border)]">
          <h2 className="text-sm font-semibold text-[var(--text)]">{t('manual.matrix_title')}</h2>
        </div>
        <table className="w-full gt-table">
          <thead>
            <tr>
              <th>{t('common.name')}</th>
              <th>{t('role.ega')}</th>
              <th>{t('role.boshliq')}</th>
              <th>{t('role.xodim')}</th>
            </tr>
          </thead>
          <tbody>
            {matrix.map((row) => (
              <tr key={row.feature}>
                <td className="font-medium text-xs">{row.feature}</td>
                <td className="text-xs text-[var(--text-muted)]">{row.ega}</td>
                <td className="text-xs text-[var(--text-muted)]">{row.boshliq}</td>
                <td className="text-xs text-[var(--text-muted)]">{row.xodim}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
