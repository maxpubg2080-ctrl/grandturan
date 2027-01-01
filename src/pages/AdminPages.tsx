import React, { useCallback, useEffect, useState } from 'react';
import { Check, Clock, Copy, FileSpreadsheet, Plus, RefreshCw, ShieldCheck, Trash2, Upload, Users, X } from 'lucide-react';
import { useApp } from '../lib/context';
import { Modal } from '../components/UI';
import { fmtDate, fmtDateTime, fmtMoney } from '../shared/i18n-core';

// ---------------- EMPLOYEES (BOSS) ----------------
export function EmployeesPage() {
  const { t, apiFetch, showToast, readOnly } = useApp();
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [requests, setRequests] = useState<Array<Record<string, unknown>>>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ ism: '', login: '', parol: '', telefon: '', rol: 'xodim', oylik_maqsad: '1500', bonus_foiz: '10' });

  const load = useCallback(() => {
    apiFetch<Array<Record<string, unknown>>>('/api/employees').then(setRows).catch(() => undefined);
    apiFetch<Array<Record<string, unknown>>>('/api/employee-requests').then(setRequests).catch(() => undefined);
  }, [apiFetch]);
  useEffect(() => { load(); }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ pending?: boolean }>('/api/employees', {
        method: 'POST',
        body: JSON.stringify({ ...form, oylik_maqsad: Number(form.oylik_maqsad), bonus_foiz: Number(form.bonus_foiz) }),
      });
      setModalOpen(false);
      setForm({ ism: '', login: '', parol: '', telefon: '', rol: 'xodim', oylik_maqsad: '1500', bonus_foiz: '10' });
      showToast(res?.pending ? t('employees.request_sent') : t('common.created'));
      load();
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    }
  };

  const pendingReqs = requests.filter((r) => r.holat === 'kutilmoqda');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <ShieldCheck size={14} className="text-[var(--accent)]" />
          <span>{t('employees.needs_approval')}</span>
        </div>
        <button type="button" disabled={readOnly} onClick={() => setModalOpen(true)} className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer">
          <Plus size={14} /> {t('employees.new')}
        </button>
      </div>

      {pendingReqs.length > 0 && (
        <div className="gt-card p-4 border-[var(--accent-border)] space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--accent)] uppercase tracking-wider">
            <Clock size={14} /> {t('employees.pending_title')} ({pendingReqs.length})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {pendingReqs.map((rq) => (
              <div key={String(rq.id)} className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] border border-[var(--border)] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--text)] truncate">{String(rq.ism)}</div>
                  <div className="text-[11px] font-mono-num text-[var(--text-muted)] truncate">@{String(rq.login)} · {t(`role.${String(rq.rol)}`)}</div>
                </div>
                <span className="text-[10px] font-bold uppercase text-amber-400 shrink-0">{String(rq.holat)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="gt-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full gt-table">
            <thead>
              <tr>
                <th>{t('employees.name')}</th>
                <th>{t('employees.login')}</th>
                <th>{t('employees.role')}</th>
                <th>{t('employees.phone')}</th>
                <th className="text-right">{t('employees.target')}</th>
                <th>{t('employees.token')}</th>
                <th>{t('common.status')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={String(u.id)}>
                  <td className="font-medium text-[var(--text)]">{String(u.ism)}</td>
                  <td className="font-mono-num text-xs">{String(u.login)}</td>
                  <td className="text-xs">{t(`role.${String(u.rol)}`)}</td>
                  <td className="font-mono-num text-xs text-[var(--text-muted)]">{String(u.telefon || '—')}</td>
                  <td className="text-right font-mono-num">{fmtMoney(Number(u.oylik_maqsad || 0), 'USD')}</td>
                  <td>
                    <span className="inline-flex items-center gap-1.5 font-mono-num text-xs text-[var(--text-muted)]">
                      {String(u.token || '').slice(0, 8)}
                      <button type="button" onClick={() => { navigator.clipboard.writeText(String(u.token || '')); showToast(t('common.copied')); }} aria-label={t('common.copy')} className="cursor-pointer hover:text-[var(--text)]">
                        <Copy size={12} />
                      </button>
                      <button type="button" onClick={async () => { await apiFetch(`/api/employees/${u.id}/regen-token`, { method: 'POST' }); load(); }} aria-label={t('employees.regenerate_token')} className="cursor-pointer hover:text-[var(--text)]">
                        <RefreshCw size={12} />
                      </button>
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={async () => { await apiFetch(`/api/employees/${u.id}/toggle`, { method: 'PUT' }); load(); }}
                      className={`text-xs font-semibold cursor-pointer ${u.faol ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}
                    >
                      {u.faol ? t('common.active') : t('common.inactive')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <Modal open={modalOpen} title={t('employees.new')} onClose={() => setModalOpen(false)}>
        <form onSubmit={create} className="space-y-3">
          <input required className="gt-input w-full px-3 py-2 text-sm" placeholder={t('employees.name')} value={form.ism} onChange={(e) => setForm({ ...form, ism: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <input required className="gt-input px-3 py-2 text-sm" placeholder={t('employees.login')} value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} />
            <input required type="password" className="gt-input px-3 py-2 text-sm" placeholder={t('employees.password')} value={form.parol} onChange={(e) => setForm({ ...form, parol: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input className="gt-input px-3 py-2 text-sm font-mono-num" placeholder={t('employees.phone')} value={form.telefon} onChange={(e) => setForm({ ...form, telefon: e.target.value })} />
            <select className="gt-input px-3 py-2 text-sm" value={form.rol} onChange={(e) => setForm({ ...form, rol: e.target.value })}>
              <option value="xodim">{t('role.xodim')}</option>
              <option value="boshliq">{t('role.boshliq')}</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input type="number" className="gt-input px-3 py-2 text-sm font-mono-num" placeholder={t('employees.target')} value={form.oylik_maqsad} onChange={(e) => setForm({ ...form, oylik_maqsad: e.target.value })} />
            <input type="number" className="gt-input px-3 py-2 text-sm font-mono-num" placeholder={t('employees.bonus_pct')} value={form.bonus_foiz} onChange={(e) => setForm({ ...form, bonus_foiz: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">{t('common.cancel')}</button>
            <button type="submit" className="gt-btn-primary px-4 py-2 text-xs cursor-pointer">{t('common.create')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ---------------- FIRMS (EGA) ----------------
export function FirmsPage() {
  const { t, apiFetch, showToast } = useApp();
  const [firms, setFirms] = useState<Array<Record<string, unknown>>>([]);
  const [requests, setRequests] = useState<Array<Record<string, unknown>>>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ nom: '', telefon: '', boss_name: '', boss_login: '', boss_password: '', tarif_id: '1' });
  const [deleteFirm, setDeleteFirm] = useState<Record<string, unknown> | null>(null);
  const [deletingFirm, setDeletingFirm] = useState(false);
  const [empModalFirm, setEmpModalFirm] = useState<Record<string, unknown> | null>(null);
  const [firmUsers, setFirmUsers] = useState<Array<Record<string, unknown>>>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [confirmDelUser, setConfirmDelUser] = useState<Record<string, unknown> | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);

  const load = useCallback(() => {
    apiFetch<Array<Record<string, unknown>>>('/api/firms').then(setFirms).catch(() => undefined);
    apiFetch<Array<Record<string, unknown>>>('/api/employee-requests').then(setRequests).catch(() => undefined);
  }, [apiFetch]);
  useEffect(() => { load(); }, [load]);

  const openFirmEmployees = async (firm: Record<string, unknown>) => {
    setEmpModalFirm(firm);
    setConfirmDelUser(null);
    setLoadingUsers(true);
    try {
      const res = await apiFetch<{ firm: Record<string, unknown>; users: Array<Record<string, unknown>> }>(`/api/firms/${firm.id}/users`);
      setFirmUsers(res.users || []);
    } catch {
      setFirmUsers([]);
      showToast(t('errors.server'));
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleDeleteEmployee = async (targetUser: Record<string, unknown>) => {
    if (!empModalFirm) return;
    setDeletingUser(true);
    try {
      await apiFetch(`/api/firms/${empModalFirm.id}/users/${targetUser.id}`, { method: 'DELETE' });
      setFirmUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
      setConfirmDelUser(null);
      showToast(t('firms.employee_deleted'));
      load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setDeletingUser(false);
    }
  };

  const handleDeleteCompany = async () => {
    if (!deleteFirm) return;
    setDeletingFirm(true);
    try {
      await apiFetch(`/api/firms/${deleteFirm.id}`, { method: 'DELETE' });
      setDeleteFirm(null);
      showToast(t('firms.company_deleted'));
      load();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setDeletingFirm(false);
    }
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/firms', { method: 'POST', body: JSON.stringify({ ...form, tarif_id: Number(form.tarif_id) }) });
      setModalOpen(false);
      showToast(t('common.created'));
      load();
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    }
  };

  const handleApprove = async (id: number) => {
    try {
      await apiFetch(`/api/employee-requests/${id}/approve`, { method: 'POST' });
      showToast(t('common.saved'));
      load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const handleReject = async (id: number) => {
    try {
      await apiFetch(`/api/employee-requests/${id}/reject`, { method: 'POST' });
      showToast(t('common.updated'));
      load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const handleTogglePerm = async (firmId: number) => {
    try {
      await apiFetch(`/api/firms/${firmId}/toggle-emp-perm`, { method: 'POST' });
      showToast(t('common.updated'));
      load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const pendingReqs = requests.filter((r) => r.holat === 'kutilmoqda');

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button type="button" onClick={() => setModalOpen(true)} className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer">
          <Plus size={14} /> {t('firms.new')}
        </button>
      </div>

      {/* Pending Employee Approval Requests Queue */}
      {requests.length > 0 && (
        <div className="gt-card p-5 space-y-3 border-[var(--accent-border)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--text)]">
              <ShieldCheck size={16} className="text-[var(--accent)]" />
              <span>{t('employees.pending_title')}</span>
              {pendingReqs.length > 0 && (
                <span className="px-2 py-0.5 text-[11px] font-mono-num rounded bg-[var(--accent-weak)] text-[var(--accent)]">
                  {pendingReqs.length}
                </span>
              )}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full gt-table">
              <thead>
                <tr>
                  <th>{t('employees.name')}</th>
                  <th>{t('firms.name')}</th>
                  <th>{t('employees.login')}</th>
                  <th>{t('employees.role')}</th>
                  <th>{t('common.status')}</th>
                  <th className="text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((rq) => (
                  <tr key={String(rq.id)}>
                    <td className="font-semibold text-[var(--text)] text-xs">
                      {String(rq.ism)}
                      {rq.telefon ? <div className="font-mono-num text-[11px] text-[var(--text-muted)] font-normal">{String(rq.telefon)}</div> : null}
                    </td>
                    <td className="text-xs text-[var(--text-secondary)]">{String(rq.firma_nom || '—')}</td>
                    <td className="font-mono-num text-xs">{String(rq.login)}</td>
                    <td className="text-xs">{t(`role.${String(rq.rol)}`)}</td>
                    <td className={`text-xs font-semibold ${rq.holat === 'kutilmoqda' ? 'text-amber-400' : rq.holat === 'tasdiqlangan' ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}>
                      {String(rq.holat)}
                    </td>
                    <td className="text-right whitespace-nowrap">
                      {rq.holat === 'kutilmoqda' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleApprove(Number(rq.id))}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-[var(--radius-sm)] bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                          >
                            <Check size={12} /> {t('firms.approve')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReject(Number(rq.id))}
                            className="gt-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold hover:text-[var(--danger)] hover:border-[var(--danger)] cursor-pointer"
                          >
                            <X size={12} /> {t('firms.reject')}
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[var(--text-muted)] font-mono-num">{fmtDateTime(String(rq.javob_vaqt || rq.yaratilgan || ''))}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="gt-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full gt-table">
            <thead>
              <tr>
                <th>{t('firms.name')}</th>
                <th>{t('firms.tariff')}</th>
                <th>{t('firms.sub_status')}</th>
                <th>{t('firms.sub_expiry')}</th>
                <th className="text-right">{t('firms.users_count')}</th>
                <th className="text-right">{t('firms.deals_count')}</th>
                <th>{t('firms.allow_add_emp')}</th>
                <th className="text-right">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {firms.map((f) => {
                const allowed = Boolean(f.xodim_qoshish_ruxsat);
                return (
                  <tr key={String(f.id)}>
                    <td>
                      <div className="font-medium text-[var(--text)]">{String(f.nom)}</div>
                      <div className="font-mono-num text-[11px] text-[var(--text-muted)]">{String(f.taklif_kod || '')}</div>
                    </td>
                    <td className="text-xs">{String(f.tarif_nom || 'Start')}</td>
                    <td className={`text-xs font-semibold ${f.obuna_holati === 'faol' ? 'text-[var(--success)]' : 'text-[var(--warning)]'}`}>
                      {String(f.obuna_holati)}
                    </td>
                    <td className="font-mono-num text-xs">{fmtDate(String(f.obuna_tugashi || ''))}</td>
                    <td className="text-right font-mono-num">{String(f.users_count || 0)}</td>
                    <td className="text-right font-mono-num">{String(f.deals_count || 0)}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() => handleTogglePerm(Number(f.id))}
                        className={`px-2.5 py-1 rounded-[var(--radius-sm)] text-[11px] font-semibold border cursor-pointer transition-colors ${
                          allowed
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                            : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                        }`}
                      >
                        {allowed ? t('employees.direct_allowed') : t('employees.needs_approval')}
                      </button>
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={async () => { await apiFetch(`/api/firms/${f.id}/extend`, { method: 'POST' }); showToast(t('common.updated')); load(); }}
                          className="gt-btn-secondary px-2.5 py-1 text-xs cursor-pointer"
                        >
                          {t('firms.extend_30')}
                        </button>
                        <button
                          type="button"
                          onClick={() => openFirmEmployees(f)}
                          title={t('firms.manage_employees')}
                          className="gt-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer hover:border-[var(--accent)] hover:text-[var(--accent)]"
                        >
                          <Users size={13} />
                          <span>{t('firms.employees_btn')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteFirm(f)}
                          title={t('firms.delete_company')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-[var(--radius-sm)] border border-red-500/35 bg-red-500/10 text-red-400 hover:bg-red-600 hover:text-white hover:border-red-600 transition-colors cursor-pointer"
                        >
                          <Trash2 size={13} />
                          <span>{t('firms.delete_company_short')}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Firm Modal */}
      <Modal open={modalOpen} title={t('firms.new')} onClose={() => setModalOpen(false)}>
        <form onSubmit={create} className="space-y-3">
          <input required className="gt-input w-full px-3 py-2 text-sm" placeholder={t('firms.name')} value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} />
          <input className="gt-input w-full px-3 py-2 text-sm font-mono-num" placeholder={t('firms.phone')} value={form.telefon} onChange={(e) => setForm({ ...form, telefon: e.target.value })} />
          <input required className="gt-input w-full px-3 py-2 text-sm" placeholder={t('firms.boss_name')} value={form.boss_name} onChange={(e) => setForm({ ...form, boss_name: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <input required className="gt-input px-3 py-2 text-sm" placeholder={t('firms.boss_login')} value={form.boss_login} onChange={(e) => setForm({ ...form, boss_login: e.target.value })} />
            <input required type="password" className="gt-input px-3 py-2 text-sm" placeholder={t('firms.boss_password')} value={form.boss_password} onChange={(e) => setForm({ ...form, boss_password: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">{t('common.cancel')}</button>
            <button type="submit" className="gt-btn-primary px-4 py-2 text-xs cursor-pointer">{t('common.create')}</button>
          </div>
        </form>
      </Modal>

      {/* Separate Manage & Delete Employees Modal (Owner-only) */}
      <Modal
        open={Boolean(empModalFirm)}
        title={empModalFirm ? `${t('firms.manage_employees')} — ${String(empModalFirm.nom)}` : t('firms.manage_employees')}
        onClose={() => { setEmpModalFirm(null); setConfirmDelUser(null); }}
      >
        {loadingUsers ? (
          <div className="py-8 text-center text-xs text-[var(--text-muted)]">{t('common.loading')}</div>
        ) : firmUsers.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--text-muted)]">{t('firms.no_employees')}</div>
        ) : (
          <div className="space-y-2.5">
            {firmUsers.map((u) => {
              const isConfirming = confirmDelUser?.id === u.id;
              return (
                <div
                  key={String(u.id)}
                  className="p-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] space-y-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text)] truncate">
                        {String(u.ism)}
                        <span className="ml-2 px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-[var(--accent-weak)] text-[var(--accent)]">
                          {t(`role.${String(u.rol)}`)}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono-num text-[var(--text-muted)] truncate">
                        {String(u.login)}{u.telefon ? ` · ${String(u.telefon)}` : ''}
                      </div>
                    </div>
                    {!isConfirming && (
                      <button
                        type="button"
                        onClick={() => setConfirmDelUser(u)}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-[var(--radius-sm)] border border-red-500/35 bg-red-500/10 text-red-400 hover:bg-red-600 hover:text-white hover:border-red-600 transition-colors cursor-pointer"
                      >
                        <Trash2 size={12} />
                        <span>{t('firms.delete_employee')}</span>
                      </button>
                    )}
                  </div>
                  {isConfirming && (
                    <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-red-300">
                        {t('firms.delete_employee_confirm')
                          .replace('{name}', String(u.ism))
                          .replace('{login}', String(u.login))}
                      </span>
                      <div className="inline-flex items-center gap-1.5 ml-auto">
                        <button
                          type="button"
                          onClick={() => setConfirmDelUser(null)}
                          disabled={deletingUser}
                          className="gt-btn-secondary px-2.5 py-1 text-[11px] cursor-pointer"
                        >
                          {t('common.cancel')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEmployee(u)}
                          disabled={deletingUser}
                          className="px-2.5 py-1 text-[11px] font-semibold rounded-[var(--radius-sm)] bg-red-600 hover:bg-red-500 text-white cursor-pointer disabled:opacity-60"
                        >
                          {t('firms.delete_company_short')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      {/* Separate Delete Company Confirmation Modal (Owner-only) */}
      <Modal
        open={Boolean(deleteFirm)}
        title={t('firms.delete_company')}
        onClose={() => { if (!deletingFirm) setDeleteFirm(null); }}
      >
        {deleteFirm && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              {t('firms.delete_company_confirm')
                .replace('{name}', String(deleteFirm.nom))
                .replace('{count}', String(deleteFirm.users_count || 0))}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteFirm(null)}
                disabled={deletingFirm}
                className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={handleDeleteCompany}
                disabled={deletingFirm}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-red-600 hover:bg-red-500 text-white cursor-pointer disabled:opacity-60"
              >
                <Trash2 size={13} />
                <span>{t('firms.delete_company')}</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ---------------- TARIFFS (EGA) ----------------
export function TariffsPage() {
  const { t, apiFetch } = useApp();
  const [data, setData] = useState<{ tariffs: Array<Record<string, unknown>>; transactions: Array<Record<string, unknown>> }>({ tariffs: [], transactions: [] });
  useEffect(() => {
    apiFetch<typeof data>('/api/tariffs').then(setData).catch(() => undefined);
  }, [apiFetch]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data.tariffs.map((tr) => (
          <div key={String(tr.id)} className="gt-card p-6 space-y-2">
            <div className="flex items-baseline justify-between">
              <h3 className="text-lg font-semibold text-[var(--text)]">{String(tr.nom)}</h3>
              <span className="font-mono-num text-xl font-bold text-[var(--accent)]">{fmtMoney(Number(tr.narx_oy), 'USD')}/mo</span>
            </div>
            <div className="text-xs text-[var(--text-muted)]">{t('tariffs.employee_limit')}: {String(tr.xodim_limiti)}</div>
            <p className="text-sm text-[var(--text-secondary)] pt-2">{String(tr.xususiyatlar)}</p>
          </div>
        ))}
      </div>
      <div className="gt-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border)]">
          <h3 className="text-sm font-semibold text-[var(--text)]">{t('tariffs.transactions')}</h3>
        </div>
        <table className="w-full gt-table">
          <thead>
            <tr>
              <th>{t('audit.time')}</th>
              <th>{t('firms.name')}</th>
              <th>{t('tariffs.provider')}</th>
              <th className="text-right">{t('common.amount')}</th>
              <th>{t('common.status')}</th>
            </tr>
          </thead>
          <tbody>
            {data.transactions.length === 0 ? (
              <tr><td colSpan={5} className="text-center py-6 text-[var(--text-muted)]">{t('common.empty')}</td></tr>
            ) : (
              data.transactions.map((tx) => (
                <tr key={String(tx.id)}>
                  <td className="font-mono-num text-xs">{fmtDateTime(String(tx.vaqt))}</td>
                  <td>{String(tx.firma_nom || '—')}</td>
                  <td className="uppercase text-xs font-semibold">{String(tx.provayder)}</td>
                  <td className="text-right font-mono-num">{fmtMoney(Number(tx.summa), 'UZS')}</td>
                  <td className="text-xs">{String(tx.holat)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------- AUDIT LOG ----------------
export function AuditPage() {
  const { t, locale, apiFetch, showToast } = useApp();
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const load = useCallback(() => {
    apiFetch<Array<Record<string, unknown>>>('/api/audit').then(setRows).catch(() => undefined);
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  const deleteRow = async (id: number) => {
    try {
      await apiFetch(`/api/audit/${id}`, { method: 'DELETE' });
      setRows((prev) => prev.filter((r) => Number(r.id) !== id));
      showToast(locale === 'ru' ? 'Запись удалена' : locale === 'en' ? 'Entry deleted' : 'Yozuv o‘chirildi');
    } catch {
      showToast(t('errors.server'));
    }
  };

  const clearAll = async () => {
    setClearing(true);
    try {
      await apiFetch('/api/audit', { method: 'DELETE' });
      setRows([]);
      setConfirmClear(false);
      showToast(locale === 'ru' ? 'Журнал очищен' : locale === 'en' ? 'Audit log cleared' : 'Audit jurnali tozalandi');
    } catch {
      showToast(t('errors.server'));
    } finally {
      setClearing(false);
    }
  };

  const clearLabel = locale === 'ru' ? 'Очистить всё' : locale === 'en' ? 'Clear all' : 'Hammasini tozalash';
  const confirmLabel = locale === 'ru' ? 'Подтвердить удаление' : locale === 'en' ? 'Confirm clear' : 'Tasdiqlash';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-[var(--text-muted)] font-mono-num">
          {rows.length} {locale === 'ru' ? 'записей' : locale === 'en' ? 'entries' : 'ta yozuv'}
        </div>
        <div className="flex items-center gap-2">
          {rows.length > 0 &&
            (confirmClear ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={clearing}
                  onClick={clearAll}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--danger)] text-white cursor-pointer disabled:opacity-50"
                >
                  <Trash2 size={14} /> {confirmLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="gt-btn-secondary p-2 cursor-pointer"
                  aria-label={t('common.cancel')}
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="gt-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs text-[var(--danger)] cursor-pointer"
              >
                <Trash2 size={14} /> {clearLabel}
              </button>
            ))}
          <a href={`/api/export/audit.xlsx?til=${locale}`} className="gt-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs">
            <FileSpreadsheet size={14} /> Excel
          </a>
        </div>
      </div>
      <div className="gt-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full gt-table">
            <thead>
              <tr>
                <th>{t('audit.time')}</th>
                <th>{t('audit.user')}</th>
                <th>{t('audit.action')}</th>
                <th>{t('audit.table')}</th>
                <th>{t('audit.record_id')}</th>
                <th>{t('audit.after')}</th>
                <th className="w-10 text-right"></th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center text-xs text-[var(--text-muted)] py-8">
                    {t('common.empty')}
                  </td>
                </tr>
              ) : (
                rows.map((a) => (
                  <tr key={String(a.id)}>
                    <td className="font-mono-num text-xs text-[var(--text-muted)] whitespace-nowrap">{fmtDateTime(String(a.vaqt))}</td>
                    <td className="font-medium text-xs">{String(a.kim_nom || 'System')}</td>
                    <td className="font-mono-num text-xs font-semibold">{String(a.amal)}</td>
                    <td className="font-mono-num text-xs text-[var(--text-muted)]">{String(a.jadval)}</td>
                    <td className="font-mono-num text-xs">#{String(a.jadval_id || '—')}</td>
                    <td className="font-mono-num text-[11px] text-[var(--text-secondary)] max-w-[300px] truncate">{String(a.yangi || a.eski || '—')}</td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => deleteRow(Number(a.id))}
                        title={t('common.delete')}
                        aria-label={t('common.delete')}
                        className="p-1.5 rounded hover:bg-[var(--danger)]/10 text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ---------------- IMPORT WIZARD ----------------
export function ImportPage() {
  const { t, locale, apiFetch, showToast } = useApp();
  const [parsed, setParsed] = useState<{ headers: string[]; preview: Array<Record<string, string>>; allRows: Array<Record<string, string>> } | null>(null);
  const [mapping, setMapping] = useState({ name: '', phone: '', amount: '', date: '', stage: '', route: '' });
  const [resultText, setResultText] = useState('');

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await apiFetch<typeof parsed>('/api/import/parse', { method: 'POST', body: fd });
      setParsed(res);
      if (res?.headers) {
        const pick = (re: RegExp) => res.headers.find((h) => re.test(h.toLowerCase())) || res.headers[0] || '';
        setMapping({
          name: pick(/ism|name|имя/),
          phone: pick(/tel|phone|тел/),
          amount: pick(/sum|amount|narx|сумм/),
          date: pick(/sana|date|дат/),
          stage: pick(/bosqich|stage|этап/),
          route: pick(/yonalish|route|направ/),
        });
      }
    } catch {
      showToast(t('errors.server'));
    }
  };

  const commit = async () => {
    if (!parsed) return;
    try {
      const res = await apiFetch<{ clients: number; deals: number; payments: number; skipped: number }>('/api/import/commit', {
        method: 'POST',
        body: JSON.stringify({ rows: parsed.allRows, mapping }),
      });
      setResultText(t('import.result', res));
      showToast(t('common.saved'));
    } catch {
      showToast(t('errors.server'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="gt-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--text)]">{t('import.title')}</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">{t('import.subtitle')}</p>
          </div>
          <a href={`/api/import/sample.xlsx?til=${locale}`} className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs">
            <FileSpreadsheet size={14} /> {t('import.download_sample')}
          </a>
        </div>
        <label className="gt-btn-primary inline-flex items-center gap-2 px-4 py-2.5 text-xs cursor-pointer">
          <Upload size={14} /> {t('import.upload_file')}
          <input type="file" accept=".xlsx,.csv" className="hidden" onChange={handleFile} />
        </label>
        {resultText && (
          <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--success)]/10 text-[var(--success)] text-xs font-medium">
            {resultText}
          </div>
        )}
      </div>

      {parsed && (
        <div className="gt-card p-6 space-y-4">
          <h3 className="text-sm font-semibold text-[var(--text)]">{t('import.map_columns')}</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {(['name', 'phone', 'route', 'amount', 'date', 'stage'] as const).map((field) => (
              <div key={field}>
                <label className="block text-xs text-[var(--text-muted)] mb-1">{t(`import.col_${field}`)}</label>
                <select className="gt-input w-full px-3 py-2 text-xs" value={mapping[field]} onChange={(e) => setMapping({ ...mapping, [field]: e.target.value })}>
                  <option value="">—</option>
                  {parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </div>
            ))}
          </div>
          <h3 className="text-sm font-semibold text-[var(--text)] pt-2">{t('import.preview')}</h3>
          <div className="overflow-x-auto">
            <table className="w-full gt-table">
              <thead>
                <tr>{parsed.headers.map((h) => <th key={h}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {parsed.preview.map((row, idx) => (
                  <tr key={idx}>{parsed.headers.map((h) => <td key={h} className="text-xs">{row[h]}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" onClick={commit} className="gt-btn-primary px-5 py-2 text-xs cursor-pointer">
            {t('import.run')} ({parsed.allRows.length})
          </button>
        </div>
      )}
    </div>
  );
}
