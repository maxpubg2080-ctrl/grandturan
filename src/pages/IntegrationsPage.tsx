import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Instagram, Mail, Megaphone, MessageCircle, Plus, Send, Trash2 } from 'lucide-react';
import { useApp } from '../lib/context';

interface Dept {
  id: number;
  nom: string;
  telegram_holat: string;
  instagram_holat: string;
}

export function IntegrationsPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { t, user, apiFetch, showToast, refreshAuth } = useApp();
  const [data, setData] = useState<{
    telegramConnected: boolean;
    telegramId: string;
    myTelegramPhone: string;
    myTelegramLinked: boolean;
    myLogin: string;
    instagramConnected: boolean;
    instagramAccount: string;
    whatsappConnected: boolean;
    whatsappNumber: string;
    emailConnected: boolean;
    emailAddress: string;
    departments: Dept[];
  }>({
    telegramConnected: false,
    telegramId: '',
    myTelegramPhone: '',
    myTelegramLinked: false,
    myLogin: '',
    instagramConnected: false,
    instagramAccount: '',
    whatsappConnected: false,
    whatsappNumber: '',
    emailConnected: false,
    emailAddress: '',
    departments: [],
  });
  const [phoneInput, setPhoneInput] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);
  const [newDept, setNewDept] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<typeof data>('/api/integrations');
      setData(res);
      setPhoneInput(res.myTelegramPhone || '');
    } catch {
      // ignore
    }
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  const saveMyTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneInput.trim()) return;
    setSavingPhone(true);
    try {
      const res = await apiFetch<{ ok: boolean; myTelegramPhone: string }>('/api/integrations/my-telegram', {
        method: 'POST',
        body: JSON.stringify({ phone: phoneInput.trim() }),
      });
      setData((prev) => ({
        ...prev,
        myTelegramPhone: res.myTelegramPhone,
        myTelegramLinked: true,
        telegramConnected: true,
      }));
      await refreshAuth();
      showToast(t('inbox.phone_linked_ok'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'errors.server';
      showToast(t(msg));
    } finally {
      setSavingPhone(false);
    }
  };

  const unlinkMyTelegram = async () => {
    setSavingPhone(true);
    try {
      await apiFetch('/api/integrations/my-telegram', { method: 'DELETE' });
      setPhoneInput('');
      setData((prev) => ({
        ...prev,
        myTelegramPhone: '',
        myTelegramLinked: false,
        telegramConnected: Boolean(prev.telegramId),
      }));
      await refreshAuth();
      showToast(t('inbox.phone_unlinked_ok'));
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSavingPhone(false);
    }
  };

  const addDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDept.trim()) return;
    try {
      await apiFetch('/api/integrations/department', { method: 'POST', body: JSON.stringify({ nom: newDept }) });
      setNewDept('');
      showToast(t('common.saved'));
      load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const deleteDept = async (id: number) => {
    try {
      await apiFetch(`/api/integrations/department/${id}`, { method: 'DELETE' });
      load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const Badge = ({ ok }: { ok: boolean }) => (
    <span className={`text-[10px] font-bold uppercase tracking-wider ${ok ? 'text-emerald-400' : 'text-rose-400'}`}>
      {ok ? t('integ.connected') : t('integ.not_connected')}
    </span>
  );

  return (
    <div className="space-y-5">
      {/* Top Row: strictly personal Telegram phone binding */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 gt-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <Send size={13} /> {t('integ.tg_acc')}
            </div>
            <Badge ok={data.myTelegramLinked || Boolean(data.telegramId)} />
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            {t('integ.my_phone_hint', { login: data.myLogin || user?.login || '' })}
          </p>
          <form onSubmit={saveMyTelegram} className="space-y-2.5">
            <label htmlFor="my-tg-phone" className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              {t('integ.my_phone_label')}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="my-tg-phone"
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder={t('inbox.link_phone_placeholder')}
                className="gt-input flex-1 min-w-[200px] px-3 py-2 text-sm font-mono-num"
              />
              <button type="submit" disabled={savingPhone || !phoneInput.trim()} className="gt-btn-primary px-4 py-2 text-xs cursor-pointer">
                {t('integ.save_phone')}
              </button>
              {data.myTelegramLinked && (
                <button
                  type="button"
                  disabled={savingPhone}
                  onClick={unlinkMyTelegram}
                  className="gt-btn-secondary px-3 py-2 text-xs text-rose-400 hover:border-rose-400 cursor-pointer"
                >
                  {t('integ.disconnect_phone')}
                </button>
              )}
            </div>
          </form>
          <div className="text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-3">
            <span>{t('integ.my_account_only')}</span>
            {data.myTelegramPhone && <span className="font-mono-num text-[var(--text-secondary)]">{data.myTelegramPhone}</span>}
            {data.telegramId && <span className="font-mono-num">TG ID: {data.telegramId}</span>}
          </div>
        </div>

        <div className="lg:col-span-5 gt-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <Megaphone size={13} /> {t('integ.tg_channel')}
            </div>
            <Badge ok={false} />
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{t('integ.tg_channel_desc')}</p>
          <button
            type="button"
            onClick={() => onNavigate('/bot')}
            className="gt-btn-primary w-full py-2.5 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Send size={13} /> {t('integ.make_admin')}
          </button>
        </div>
      </div>

      {/* Other Connections */}
      <div className="gt-card p-6 space-y-4">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">{t('integ.other')}</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--text)]">
              <Instagram size={16} className="text-pink-400" /> Instagram
            </div>
            <Badge ok={data.instagramConnected} />
          </div>
          <div className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--text)]">
              <MessageCircle size={16} className="text-emerald-400" /> WhatsApp
            </div>
            <Badge ok={data.whatsappConnected} />
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/pochta')}
            className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] flex items-center justify-between gap-2 cursor-pointer"
          >
            <div className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--text)]">
              <Mail size={16} className="text-sky-400" /> Pochta
            </div>
            <Badge ok={data.emailConnected} />
          </button>
        </div>
      </div>

      {/* Departments grid matching image_cb2abbcc.png */}
      <div className="gt-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">{t('integ.departments')}</div>
          <form onSubmit={addDept} className="flex items-center gap-2">
            <input
              type="text"
              value={newDept}
              onChange={(e) => setNewDept(e.target.value)}
              placeholder={t('integ.dept_placeholder')}
              className="gt-input px-3 py-1.5 text-xs w-56"
            />
            <button type="submit" className="gt-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs cursor-pointer">
              <Plus size={13} /> {t('integ.add_dept')}
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {data.departments.map((d) => (
            <div key={d.id} className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] space-y-3">
              <div className="flex items-center justify-between">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text)]">
                  <Building2 size={14} className="text-[var(--accent)]" /> {d.nom}
                </div>
                <button type="button" onClick={() => deleteDept(d.id)} className="text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer">
                  <Trash2 size={13} />
                </button>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">Telegram</span>
                  <Badge ok={d.telegram_holat === 'ulangan'} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">Instagram</span>
                  <Badge ok={d.instagram_holat === 'ulangan'} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
