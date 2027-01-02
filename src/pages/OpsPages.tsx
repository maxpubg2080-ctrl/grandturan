import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckSquare, FileSpreadsheet, Plus, Sparkles, Square } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useApp } from '../lib/context';
import { MetricCard, Modal, SegmentedTabs } from '../components/UI';
import { ExpensesPanel } from '../components/ExpensesPanel';
import { fmtDate, fmtMoney } from '../shared/i18n-core';

// ---------------- CASH ----------------
export function CashPage() {
  const { t, apiFetch, showToast, readOnly } = useApp();
  const [data, setData] = useState<{ rows: Array<{ id: number; tur: string; summa: number; izoh: string; sana: string; kim_nom: string }>; income: number; expense: number; balance: number } | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ tur: 'chiqim', summa: '', izoh: '', sana: new Date().toISOString().slice(0, 10) });

  const load = useCallback(() => {
    apiFetch<typeof data>('/api/cash').then(setData).catch(() => undefined);
  }, [apiFetch]);

  useEffect(() => { load(); }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/cash', { method: 'POST', body: JSON.stringify({ ...form, summa: Number(form.summa) }) });
      setModalOpen(false);
      setForm({ tur: 'chiqim', summa: '', izoh: '', sana: new Date().toISOString().slice(0, 10) });
      showToast(t('common.saved'));
      load();
    } catch (err) {
      showToast(err instanceof Error ? t(err.message) : t('errors.server'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard label={t('cash.income')} value={fmtMoney(data?.income ?? 0, 'USD')} tone="success" />
        <MetricCard label={t('cash.expense')} value={fmtMoney(data?.expense ?? 0, 'USD')} tone="danger" />
        <MetricCard label={t('cash.balance')} value={fmtMoney(data?.balance ?? 0, 'USD')} tone="accent" />
      </div>
      <div className="flex justify-end">
        <button type="button" disabled={readOnly} onClick={() => setModalOpen(true)} className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer">
          <Plus size={14} /> {t('cash.new_entry')}
        </button>
      </div>
      <div className="gt-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full gt-table">
            <thead>
              <tr>
                <th>{t('common.date')}</th>
                <th>{t('cash.type')}</th>
                <th>{t('cash.category')}</th>
                <th>{t('deals.responsible')}</th>
                <th className="text-right">{t('common.amount')}</th>
              </tr>
            </thead>
            <tbody>
              {(data?.rows || []).map((r) => (
                <tr key={r.id}>
                  <td className="font-mono-num text-xs text-[var(--text-muted)]">{fmtDate(r.sana)}</td>
                  <td className={`text-xs font-semibold ${r.tur === 'kirim' ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}>
                    {r.tur === 'kirim' ? t('cash.income') : t('cash.expense')}
                  </td>
                  <td>{r.izoh || '—'}</td>
                  <td className="text-xs text-[var(--text-muted)]">{r.kim_nom || '—'}</td>
                  <td className={`text-right font-mono-num font-semibold ${r.tur === 'kirim' ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}>
                    {r.tur === 'kirim' ? '+' : '-'}{fmtMoney(r.summa, 'USD')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} title={t('cash.new_entry')} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <select className="gt-input px-3 py-2 text-sm" value={form.tur} onChange={(e) => setForm({ ...form, tur: e.target.value })}>
              <option value="kirim">{t('cash.income')}</option>
              <option value="chiqim">{t('cash.expense')}</option>
            </select>
            <input type="number" required min={1} className="gt-input px-3 py-2 text-sm font-mono-num" placeholder={t('common.amount')} value={form.summa} onChange={(e) => setForm({ ...form, summa: e.target.value })} />
          </div>
          <input type="date" className="gt-input w-full px-3 py-2 text-sm font-mono-num" value={form.sana} onChange={(e) => setForm({ ...form, sana: e.target.value })} />
          <input type="text" required className="gt-input w-full px-3 py-2 text-sm" placeholder={t('cash.category')} value={form.izoh} onChange={(e) => setForm({ ...form, izoh: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">{t('common.cancel')}</button>
            <button type="submit" className="gt-btn-primary px-4 py-2 text-xs cursor-pointer">{t('common.save')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ---------------- DEBTS ----------------
export function DebtsPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { t, apiFetch, showToast, readOnly, locale } = useApp();
  const [data, setData] = useState<{ debtors: Array<Record<string, unknown>>; totalDebt: number; count: number } | null>(null);

  const load = useCallback(() => {
    apiFetch<typeof data>('/api/debts').then(setData).catch(() => undefined);
  }, [apiFetch]);

  useEffect(() => { load(); }, [load]);

  const sendReminder = async (dealId: number) => {
    try {
      await apiFetch(`/api/debts/${dealId}/remind`, { method: 'POST' });
      showToast(t('debts.reminder_sent'));
    } catch {
      showToast(t('errors.server'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="grid grid-cols-2 gap-4">
          <MetricCard label={t('debts.total_debt')} value={fmtMoney(data?.totalDebt ?? 0, 'USD')} tone="danger" />
          <MetricCard label={t('debts.debtors_count')} value={data?.count ?? 0} />
        </div>
        <a href={`/api/export/debts.xlsx?til=${locale}`} className="gt-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs">
          <FileSpreadsheet size={14} /> Excel
        </a>
      </div>

      <div className="gt-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full gt-table">
            <thead>
              <tr>
                <th>{t('deals.client')}</th>
                <th>{t('deals.route')}</th>
                <th className="text-right">{t('common.total')}</th>
                <th className="text-right">{t('deals.paid')}</th>
                <th className="text-right">{t('deals.debt')}</th>
                <th>{t('deals.deadline')}</th>
                <th className="text-right">{t('debts.days_overdue')}</th>
                <th className="text-right">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {(data?.debtors || []).length === 0 ? (
                <tr><td colSpan={8} className="text-center py-8 text-[var(--text-muted)]">{t('debts.no_debts')}</td></tr>
              ) : (
                (data?.debtors || []).map((d) => (
                  <tr key={String(d.id)}>
                    <td>
                      <button type="button" onClick={() => onNavigate(`/savdolar/${d.id}`)} className="font-medium text-[var(--text)] hover:text-[var(--accent)] cursor-pointer">
                        {String(d.mijoz_nom || '—')}
                      </button>
                    </td>
                    <td className="text-xs text-[var(--text-secondary)]">{String(d.yonalish)}</td>
                    <td className="text-right font-mono-num">{fmtMoney(Number(d.summa), String(d.valyuta || 'USD'))}</td>
                    <td className="text-right font-mono-num text-[var(--success)]">{fmtMoney(Number(d.tolangan), String(d.valyuta || 'USD'))}</td>
                    <td className="text-right font-mono-num font-bold text-[var(--danger)]">{fmtMoney(Number(d.qarz), String(d.valyuta || 'USD'))}</td>
                    <td className="font-mono-num text-xs">{fmtDate(String(d.muddat || ''))}</td>
                    <td className={`text-right font-mono-num text-xs ${Number(d.daysOverdue) > 0 ? 'text-[var(--danger)] font-semibold' : 'text-[var(--text-muted)]'}`}>
                      {Number(d.daysOverdue) > 0 ? `${d.daysOverdue} ${t('common.days')}` : '—'}
                    </td>
                    <td className="text-right">
                      <button type="button" disabled={readOnly} onClick={() => sendReminder(Number(d.id))} className="gt-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer">
                        <Bell size={12} /> {t('debts.send_reminder')}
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

// ---------------- TASKS (+ ESLATMALAR & TEKSHIRUV TABS) ----------------
export function TasksPage({ initialTab = 'tasks' }: { initialTab?: 'tasks' | 'reminders' | 'health' }) {
  const { t, user, apiFetch, showToast, readOnly } = useApp();
  const canAssign = user?.rol === 'boshliq' || user?.rol === 'ega';
  const [subTab, setSubTab] = useState<'tasks' | 'reminders' | 'health'>(initialTab === 'reminders' && !canAssign ? 'tasks' : initialTab);
  const [tasks, setTasks] = useState<Array<{ id: number; matn: string; muddat: string; bajarildi: number; mijoz_nom: string; masul_nom: string }>>([]);
  const [employees, setEmployees] = useState<Array<{ id: number; ism: string; rol: string }>>([]);
  const [assignId, setAssignId] = useState('');
  const [matn, setMatn] = useState('');
  const [muddat, setMuddat] = useState(new Date().toISOString().slice(0, 10));
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    setSubTab(initialTab === 'reminders' && !canAssign ? 'tasks' : initialTab);
  }, [initialTab, canAssign]);

  const load = useCallback(() => {
    apiFetch<typeof tasks>('/api/tasks').then(setTasks).catch(() => undefined);
  }, [apiFetch]);

  useEffect(() => {
    load();
    if (canAssign) {
      apiFetch<Array<{ id: number; ism: string; rol: string }>>('/api/employees')
        .then((rows) => {
          if (Array.isArray(rows)) setEmployees(rows);
        })
        .catch(() => undefined);
    }
  }, [apiFetch, canAssign, load]);

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matn.trim()) return;
    try {
      await apiFetch('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({ matn, muddat, masul_id: assignId ? Number(assignId) : undefined }),
      });
      setMatn('');
      showToast(t('common.created'));
      load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const toggle = async (id: number) => {
    try {
      await apiFetch(`/api/tasks/${id}/toggle`, { method: 'PUT' });
      load();
    } catch {
      showToast(t('errors.server'));
    }
  };

  const tabOptions = [
    { value: 'tasks', label: t('nav.tasks') },
    ...(canAssign ? [{ value: 'reminders', label: t('nav.reminders') }] : []),
    { value: 'health', label: t('nav.health') },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={subTab}
          onChange={(v) => setSubTab(v as 'tasks' | 'reminders' | 'health')}
          options={tabOptions}
        />
      </div>

      {subTab === 'reminders' && canAssign ? (
        <RemindersPage />
      ) : subTab === 'health' ? (
        <HealthPage />
      ) : (
        <>
          <form onSubmit={addTask} className="gt-card p-4 flex flex-col sm:flex-row gap-2.5">
            <input type="text" required value={matn} onChange={(e) => setMatn(e.target.value)} placeholder={t('tasks.text')} className="gt-input flex-1 px-3 py-2 text-sm" />
            {canAssign && employees.length > 0 && (
              <select
                value={assignId}
                onChange={(e) => setAssignId(e.target.value)}
                aria-label="Xodimni tanlang"
                className="gt-input px-3 py-2 text-sm"
              >
                <option value="">O'zim</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={String(emp.id)}>
                    {emp.ism}
                  </option>
                ))}
              </select>
            )}
            <input type="date" value={muddat} onChange={(e) => setMuddat(e.target.value)} className="gt-input px-3 py-2 text-sm font-mono-num" />
            <button type="submit" disabled={readOnly} className="gt-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap cursor-pointer">
              <Plus size={14} /> {t('tasks.new')}
            </button>
          </form>

          <div className="gt-card divide-y divide-[var(--border)]">
            {tasks.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--text-muted)]">{t('common.empty')}</div>
            ) : (
              tasks.map((tk) => {
                const overdue = !tk.bajarildi && tk.muddat && tk.muddat < today;
                return (
                  <div key={tk.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <button type="button" onClick={() => toggle(tk.id)} className="flex items-center gap-3 text-left min-w-0 cursor-pointer">
                      {tk.bajarildi ? <CheckSquare size={18} className="text-[var(--success)] shrink-0" /> : <Square size={18} className="text-[var(--text-muted)] shrink-0" />}
                      <div className="min-w-0">
                        <div className={`text-sm truncate ${tk.bajarildi ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)] font-medium'}`}>{tk.matn}</div>
                        <div className="text-xs text-[var(--text-muted)]">{tk.mijoz_nom || '—'} · {tk.masul_nom || '—'}</div>
                      </div>
                    </button>
                    <span className={`font-mono-num text-xs whitespace-nowrap ${overdue ? 'text-[var(--danger)] font-semibold' : 'text-[var(--text-muted)]'}`}>
                      {fmtDate(tk.muddat)} {overdue ? `· ${t('tasks.overdue')}` : ''}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ---------------- REPORTS (+ QARZLAR, KASSA, RASXOD) ----------------
export function ReportsPage({ onNavigate }: { onNavigate?: (path: string) => void }) {
  const { t, user, apiFetch, locale } = useApp();
  const isStaff = user?.rol === 'xodim';
  const [subTab, setSubTab] = useState<'overview' | 'debts' | 'cash' | 'expenses'>(isStaff ? 'expenses' : 'overview');
  const [period, setPeriod] = useState('month');
  const [selectedFirmId, setSelectedFirmId] = useState<string>(user?.rol === 'ega' ? 'mine' : 'all');
  const [firms, setFirms] = useState<Array<{ id: number; nom: string }>>([]);
  const [data, setData] = useState<{
    summary: { revenue: number; cost: number; profit: number; debts: number; conversion: number; dealCount: number };
    byEmployee: Array<{ name: string; count: number; revenue: number; profit: number }>;
    byStage: Array<{ stage: string; count: number; revenue: number }>;
    byType: Array<{ type: string; count: number; revenue: number }>;
  } | null>(null);

  useEffect(() => {
    if (user?.rol !== 'ega') return;
    apiFetch<Array<{ id: number; nom: string }>>('/api/firms').then(setFirms).catch(() => undefined);
  }, [apiFetch, user?.rol]);

  useEffect(() => {
    if (isStaff || subTab !== 'overview') return;
    const qs = new URLSearchParams({ period });
    if (user?.rol === 'ega') qs.set('firma_id', selectedFirmId);
    apiFetch<typeof data>(`/api/reports?${qs.toString()}`).then(setData).catch(() => undefined);
  }, [apiFetch, isStaff, period, selectedFirmId, subTab, user?.rol]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={subTab}
          onChange={(v) => setSubTab(v as 'overview' | 'debts' | 'cash' | 'expenses')}
          options={
            isStaff
              ? [{ value: 'expenses', label: 'Rasxod' }]
              : [
                  { value: 'overview', label: t('nav.reports') },
                  { value: 'debts', label: t('nav.debts') },
                  { value: 'cash', label: t('nav.cash') },
                  { value: 'expenses', label: 'Rasxod' },
                ]
          }
        />
      </div>

      {subTab === 'debts' && !isStaff ? (
        <DebtsPage onNavigate={onNavigate || (() => undefined)} />
      ) : subTab === 'cash' && !isStaff ? (
        <CashPage />
      ) : subTab === 'expenses' ? (
        <ExpensesPanel />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedTabs
                value={period}
                onChange={setPeriod}
                options={[
                  { value: 'today', label: t('common.today') },
                  { value: 'last7', label: t('common.last7') },
                  { value: 'month', label: t('common.month') },
                  { value: 'all', label: t('common.all') },
                ]}
              />
              {user?.rol === 'ega' && (
                <select
                  value={selectedFirmId}
                  onChange={(e) => setSelectedFirmId(e.target.value)}
                  aria-label="Firma"
                  className="gt-input px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <option value="mine">O&apos;zimniki (Ega)</option>
                  {firms.map((f) => (
                    <option key={f.id} value={String(f.id)}>
                      {f.nom}
                    </option>
                  ))}
                  <option value="all">Barcha firmalar</option>
                </select>
              )}
              <span className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] text-[11px] font-mono-num text-[var(--text-secondary)]">
                {data?.summary.dealCount ?? 0} ta savdo
              </span>
            </div>
        <a href={`/api/export/deals.xlsx?til=${locale}`} className="gt-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs">
          <FileSpreadsheet size={14} /> Excel
        </a>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <MetricCard label={t('reports.revenue')} value={fmtMoney(data?.summary.revenue ?? 0, 'USD')} />
        <MetricCard label={t('reports.cost')} value={fmtMoney(data?.summary.cost ?? 0, 'USD')} />
        <MetricCard label={t('reports.profit')} value={fmtMoney(data?.summary.profit ?? 0, 'USD')} tone="success" />
        <MetricCard label={t('reports.debts')} value={fmtMoney(data?.summary.debts ?? 0, 'USD')} tone="danger" />
        <MetricCard label={t('reports.conversion')} value={`${data?.summary.conversion ?? 0}%`} tone="accent" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="gt-card p-5">
          <h3 className="text-sm font-semibold text-[var(--text)] mb-4">{t('reports.by_employee')}</h3>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.byEmployee || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={50} />
                <Tooltip contentStyle={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="profit" fill="var(--accent)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="gt-card overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border)]">
            <h3 className="text-sm font-semibold text-[var(--text)]">{t('reports.by_type')}</h3>
          </div>
          <table className="w-full gt-table">
            <thead>
              <tr>
                <th>{t('deals.type')}</th>
                <th className="text-right">{t('kpi.deals')}</th>
                <th className="text-right">{t('reports.revenue')}</th>
              </tr>
            </thead>
            <tbody>
              {(data?.byType || []).map((r) => (
                <tr key={r.type}>
                  <td className="font-medium">{t(`deals.type.${r.type}`)}</td>
                  <td className="text-right font-mono-num">{r.count}</td>
                  <td className="text-right font-mono-num">{fmtMoney(r.revenue, 'USD')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </div>
      )}
    </div>
  );
}

// ---------------- REMINDERS ----------------
export function RemindersPage() {
  const { t, apiFetch, showToast, readOnly } = useApp();
  const [enabled, setEnabled] = useState(true);
  const [rules, setRules] = useState<Record<string, string>>({
    rule_trip_3d: '1',
    rule_pay_due: '1',
    rule_pay_overdue: '1',
    rule_birthday: '1',
    rule_debt_digest: '1',
  });
  const [log, setLog] = useState<Array<{ id: number; tur: string; yuborilish: string; holat: string; matn: string; mijoz_nom: string }>>([]);

  const load = useCallback(() => {
    apiFetch<{ enabled: boolean; rules: Record<string, string>; log: typeof log }>('/api/reminders')
      .then((res) => {
        setEnabled(res.enabled);
        setRules((prev) => ({ ...prev, ...res.rules }));
        setLog(res.log);
      })
      .catch(() => undefined);
  }, [apiFetch]);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    try {
      await apiFetch('/api/reminders', { method: 'POST', body: JSON.stringify({ enabled, rules }) });
      showToast(t('common.saved'));
    } catch {
      showToast(t('errors.server'));
    }
  };

  const ruleItems = [
    { key: 'rule_trip_3d', label: t('reminders.trip_3d') },
    { key: 'rule_pay_due', label: t('reminders.pay_due') },
    { key: 'rule_pay_overdue', label: t('reminders.pay_overdue') },
    { key: 'rule_birthday', label: t('reminders.birthday') },
    { key: 'rule_debt_digest', label: t('reminders.debt_digest') },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="gt-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text)]">{t('reminders.title')}</h2>
          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            <span>{t('reminders.enabled')}</span>
          </label>
        </div>
        <div className="divide-y divide-[var(--border)]">
          {ruleItems.map((ri) => (
            <label key={ri.key} className="py-3 flex items-center justify-between text-sm cursor-pointer">
              <span>{ri.label}</span>
              <input
                type="checkbox"
                checked={rules[ri.key] !== '0'}
                onChange={(e) => setRules((prev) => ({ ...prev, [ri.key]: e.target.checked ? '1' : '0' }))}
              />
            </label>
          ))}
        </div>
        <button type="button" disabled={readOnly} onClick={save} className="gt-btn-primary px-4 py-2 text-xs cursor-pointer">
          {t('common.save')}
        </button>
      </div>

      <div className="gt-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border)]">
          <h2 className="text-sm font-semibold text-[var(--text)]">{t('reminders.log')}</h2>
        </div>
        <div className="divide-y divide-[var(--border)] max-h-[420px] overflow-y-auto">
          {log.length === 0 ? (
            <div className="p-6 text-xs text-[var(--text-muted)] text-center">{t('common.empty')}</div>
          ) : (
            log.map((l) => (
              <div key={l.id} className="px-5 py-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text)]">{l.mijoz_nom || l.tur}</span>
                  <span className="font-mono-num text-[var(--text-muted)]">{fmtDate(l.yuborilish)} · {l.holat}</span>
                </div>
                <p className="text-[var(--text-secondary)]">{l.matn}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------- HEALTH ----------------
export function HealthPage() {
  const { t, apiFetch, showToast } = useApp();
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [aiAdvice, setAiAdvice] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);

  useEffect(() => {
    apiFetch<Record<string, unknown>>('/api/health').then(setData).catch(() => undefined);
  }, [apiFetch]);

  const askAi = async () => {
    if (!data) return;
    setLoadingAi(true);
    try {
      const summary = JSON.stringify({
        stuckDeals: (data.stuckDeals as unknown[])?.length || 0,
        overdueTasks: (data.overdueTasks as unknown[])?.length || 0,
        noDeadline: (data.noDeadline as unknown[])?.length || 0,
        noPhone: (data.noPhone as unknown[])?.length || 0,
        unread24h: (data.unread24h as unknown[])?.length || 0,
        debtors30d: (data.debtors30d as unknown[])?.length || 0,
      });
      const res = await apiFetch<{ text: string }>('/api/ai/tekshir', { method: 'POST', body: JSON.stringify({ findings: summary }) });
      setAiAdvice(res.text);
    } catch {
      showToast(t('settings.ai_unavailable'));
    } finally {
      setLoadingAi(false);
    }
  };

  const sections = [
    { key: 'stuckDeals', label: t('health.stuck_deals') },
    { key: 'overdueTasks', label: t('health.overdue_tasks') },
    { key: 'noDeadline', label: t('health.no_deadline') },
    { key: 'noPhone', label: t('health.no_phone') },
    { key: 'unread24h', label: t('health.unread_24h') },
    { key: 'debtors30d', label: t('health.debtors_30d') },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--text-muted)]">{t('health.subtitle')}</p>
        <button type="button" disabled={loadingAi} onClick={askAi} className="gt-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer">
          <Sparkles size={14} /> {loadingAi ? t('app.loading') : t('health.ai_priorities')}
        </button>
      </div>

      {aiAdvice && (
        <div className="gt-card p-4 text-sm text-[var(--text)] whitespace-pre-wrap border-[var(--accent-border)] bg-[var(--accent-weak)]">
          {aiAdvice}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {sections.map((sec) => {
          const items = ((data?.[sec.key] || []) as Array<Record<string, unknown>>);
          return (
            <div key={sec.key} className="gt-card p-5 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[var(--text-secondary)]">{sec.label}</h3>
                <span className={`font-mono-num text-sm font-bold ${items.length > 0 ? 'text-[var(--danger)]' : 'text-[var(--success)]'}`}>
                  {items.length}
                </span>
              </div>
              {items.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">{t('health.all_clear')}</p>
              ) : (
                <ul className="space-y-1 text-xs text-[var(--text)]">
                  {items.slice(0, 4).map((it, idx) => (
                    <li key={idx} className="truncate">· {String(it.yonalish || it.matn || it.ism || `#${it.id}`)}</li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
