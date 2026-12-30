import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Cake,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Pencil,
  Plane,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../lib/context';
import { Locale } from '../shared/i18n-core';

interface CalEvent {
  id: string;
  date: string;
  kind: 'birthday' | 'task' | 'departure' | 'debt' | 'reminder';
  title: string;
  subtitle: string;
  done?: boolean;
  href: string;
  firma_nom?: string;
}

interface FirmOpt {
  id: number;
  nom: string;
}

const MONTH_NAMES: Record<Locale, string[]> = {
  uz: ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'],
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

const WEEKDAYS: Record<Locale, string[]> = {
  uz: ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'],
  ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
};

const LABELS: Record<
  Locale,
  {
    title: string;
    subtitle: string;
    today: string;
    allFirms: string;
    prevMonth: string;
    nextMonth: string;
    birthday: string;
    departure: string;
    debt: string;
    task: string;
    reminder: string;
    selectedDay: string;
    noEvents: string;
    open: string;
    done: string;
    totalMonth: string;
  }
> = {
  uz: {
    title: 'Kalendar',
    subtitle: "Uchish sanalari, mijozlar tug'ilgan kunlari, vazifalar va qarz to'lov muddatlari",
    today: 'Bugun',
    allFirms: 'Barcha firmalar',
    prevMonth: 'Oldingi oy',
    nextMonth: 'Keyingi oy',
    birthday: "Tug'ilgan kun",
    departure: 'Uchish',
    debt: 'Qarz muddati',
    task: 'Vazifa',
    reminder: 'Eslatma',
    selectedDay: 'Tanlangan kun',
    noEvents: "Bu kunda rejalashtirilgan hodisa yo'q",
    open: 'Ochish',
    done: 'Bajarildi',
    totalMonth: 'Shu oyda',
  },
  ru: {
    title: 'Календарь',
    subtitle: 'Даты вылетов, дни рождения клиентов, задачи и сроки оплаты долгов',
    today: 'Сегодня',
    allFirms: 'Все фирмы',
    prevMonth: 'Предыдущий месяц',
    nextMonth: 'Следующий месяц',
    birthday: 'День рождения',
    departure: 'Вылет',
    debt: 'Срок долга',
    task: 'Задача',
    reminder: 'Напоминание',
    selectedDay: 'Выбранный день',
    noEvents: 'На этот день событий нет',
    open: 'Открыть',
    done: 'Готово',
    totalMonth: 'За месяц',
  },
  en: {
    title: 'Calendar',
    subtitle: 'Flight departures, client birthdays, tasks, and debt payment deadlines',
    today: 'Today',
    allFirms: 'All firms',
    prevMonth: 'Previous month',
    nextMonth: 'Next month',
    birthday: 'Birthday',
    departure: 'Departure',
    debt: 'Debt due',
    task: 'Task',
    reminder: 'Reminder',
    selectedDay: 'Selected day',
    noEvents: 'No events scheduled for this day',
    open: 'Open',
    done: 'Done',
    totalMonth: 'This month',
  },
};

function currentMonthStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function todayStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function kindStyle(kind: CalEvent['kind'], done?: boolean) {
  if (kind === 'birthday') {
    return {
      chip: 'bg-pink-500/15 text-pink-400 border border-pink-500/30',
      dot: 'bg-pink-400',
      icon: Cake,
    };
  }
  if (kind === 'departure') {
    return {
      chip: done
        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
        : 'bg-sky-500/15 text-sky-400 border border-sky-500/30',
      dot: done ? 'bg-emerald-400' : 'bg-sky-400',
      icon: Plane,
    };
  }
  if (kind === 'debt') {
    return {
      chip: 'bg-rose-500/15 text-rose-400 border border-rose-500/30',
      dot: 'bg-rose-400',
      icon: AlertCircle,
    };
  }
  if (kind === 'task' && done) {
    return {
      chip: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30',
      dot: 'bg-emerald-400',
      icon: CheckCircle2,
    };
  }
  return {
    chip: 'bg-amber-500/15 text-amber-400 border border-amber-500/30',
    dot: 'bg-amber-400',
    icon: CheckSquare,
  };
}

export function CalendarPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, locale, apiFetch, showToast, t } = useApp();
  const isOwner = user?.rol === 'ega';
  const L = LABELS[locale] || LABELS.uz;
  const today = useMemo(() => todayStr(), []);

  const [month, setMonth] = useState<string>(() => currentMonthStr());
  const [selectedDay, setSelectedDay] = useState<string>(() => todayStr());
  const [firmId, setFirmId] = useState<string>('');
  const [firms, setFirms] = useState<FirmOpt[]>([]);
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [kindFilter, setKindFilter] = useState<'all' | CalEvent['kind']>('all');
  const [loading, setLoading] = useState(false);

  // Task create / edit modal inside calendar
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [taskText, setTaskText] = useState('');
  const [taskDate, setTaskDate] = useState('');
  const [taskDone, setTaskDone] = useState(false);
  const [savingTask, setSavingTask] = useState(false);

  const openNewTask = () => {
    setEditingTaskId(null);
    setTaskText('');
    setTaskDate(selectedDay);
    setTaskDone(false);
    setTaskModalOpen(true);
  };

  const openEditTask = (ev: CalEvent) => {
    const numId = Number(String(ev.id).replace(/^task-/, ''));
    if (!Number.isFinite(numId) || numId <= 0) return;
    setEditingTaskId(numId);
    setTaskText(ev.title);
    setTaskDate(ev.date);
    setTaskDone(Boolean(ev.done));
    setTaskModalOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskText.trim()) return;
    setSavingTask(true);
    try {
      if (editingTaskId) {
        await apiFetch(`/api/tasks/${editingTaskId}`, {
          method: 'PUT',
          body: JSON.stringify({ matn: taskText.trim(), muddat: taskDate || selectedDay, bajarildi: taskDone }),
        });
      } else {
        await apiFetch('/api/tasks', {
          method: 'POST',
          body: JSON.stringify({
            matn: taskText.trim(),
            muddat: taskDate || selectedDay,
            ...(isOwner && firmId ? { firma_id: Number(firmId) } : {}),
          }),
        });
      }
      showToast(t('common.saved'));
      setTaskModalOpen(false);
      await loadCalendar();
    } catch {
      showToast(t('errors.server'));
    } finally {
      setSavingTask(false);
    }
  };

  const handleDeleteTask = async (ev: CalEvent) => {
    const numId = Number(String(ev.id).replace(/^task-/, ''));
    if (!Number.isFinite(numId) || numId <= 0) return;
    const confirmText =
      locale === 'ru' ? 'Удалить задачу?' : locale === 'en' ? 'Delete this task?' : "Ushbu vazifa o'chirilsinmi?";
    if (!window.confirm(confirmText)) return;
    try {
      await apiFetch(`/api/tasks/${numId}`, { method: 'DELETE' });
      showToast(t('common.deleted'));
      await loadCalendar();
    } catch {
      showToast(t('errors.server'));
    }
  };

  useEffect(() => {
    if (!isOwner) return;
    apiFetch<FirmOpt[]>('/api/firms')
      .then((rows) => {
        if (Array.isArray(rows)) setFirms(rows.map((f) => ({ id: f.id, nom: f.nom })));
      })
      .catch(() => {
        // ignore optional firm dropdown failure
      });
  }, [apiFetch, isOwner]);

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ month });
      if (isOwner && firmId) qs.set('firma_id', firmId);
      const res = await apiFetch<{ month: string; events: CalEvent[] }>(`/api/calendar?${qs.toString()}`);
      setEvents(Array.isArray(res.events) ? res.events : []);
    } catch {
      showToast(t('errors.server'));
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, firmId, isOwner, month, showToast, t]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  const filteredEvents = useMemo(() => {
    if (kindFilter === 'all') return events;
    return events.filter((e) => e.kind === kindFilter);
  }, [events, kindFilter]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalEvent[]>();
    for (const ev of filteredEvents) {
      const list = map.get(ev.date) || [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [filteredEvents]);

  const counts = useMemo(() => {
    const c = { birthday: 0, departure: 0, debt: 0, task: 0 };
    for (const ev of events) {
      if (ev.kind === 'birthday') c.birthday++;
      else if (ev.kind === 'departure') c.departure++;
      else if (ev.kind === 'debt') c.debt++;
      else c.task++;
    }
    return c;
  }, [events]);

  const calendarCells = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const daysInMonth = new Date(y, m, 0).getDate();
    // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
    const startOffset = (first.getDay() + 6) % 7;
    const cells: Array<{ date: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ date: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ date: `${month}-${String(d).padStart(2, '0')}`, dayNum: d });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ date: null, dayNum: null });
    }
    return cells;
  }, [month]);

  const [yearNum, monthNum] = month.split('-').map(Number);
  const monthLabel = `${(MONTH_NAMES[locale] || MONTH_NAMES.uz)[(monthNum || 1) - 1]} ${yearNum}`;

  const selectedEvents = eventsByDay.get(selectedDay) || [];

  const handleGoToday = () => {
    setMonth(currentMonthStr());
    setSelectedDay(today);
  };

  const kindLabel = (kind: CalEvent['kind']) => {
    if (kind === 'birthday') return L.birthday;
    if (kind === 'departure') return L.departure;
    if (kind === 'debt') return L.debt;
    if (kind === 'reminder') return L.reminder;
    return L.task;
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-[var(--text)] inline-flex items-center gap-2">
            <CalendarDays size={20} className="text-[var(--accent)]" />
            {L.title}
          </h1>
          <p className="text-xs text-[var(--text-muted)]">{L.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isOwner && firms.length > 0 && (
            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <Building2 size={14} />
              <select
                value={firmId}
                onChange={(e) => setFirmId(e.target.value)}
                aria-label={L.allFirms}
                className="gt-input px-2.5 py-1.5 text-xs"
              >
                <option value="">{L.allFirms}</option>
                {firms.map((f) => (
                  <option key={f.id} value={String(f.id)}>
                    {f.nom}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-1">
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
              aria-label={L.prevMonth}
              className="p-1.5 rounded hover:bg-[var(--surface)] text-[var(--text)] cursor-pointer"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="px-3 text-xs font-bold text-[var(--text)] min-w-[130px] text-center">{monthLabel}</span>
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
              aria-label={L.nextMonth}
              className="p-1.5 rounded hover:bg-[var(--surface)] text-[var(--text)] cursor-pointer"
            >
              <ChevronRight size={15} />
            </button>
          </div>

          <button type="button" onClick={handleGoToday} className="gt-btn-secondary px-3 py-1.5 text-xs cursor-pointer">
            {L.today}
          </button>
        </div>
      </div>

      {/* Summary & Legend Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setKindFilter('all')}
          className={`px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold border cursor-pointer transition ${
            kindFilter === 'all'
              ? 'border-[var(--accent)] bg-[var(--accent-weak)] text-[var(--text)]'
              : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          {L.totalMonth}: <span className="font-mono-num">{events.length}</span>
        </button>
        <button
          type="button"
          onClick={() => setKindFilter(kindFilter === 'departure' ? 'all' : 'departure')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold border cursor-pointer transition ${
            kindFilter === 'departure'
              ? 'border-sky-400 bg-sky-500/20 text-sky-300'
              : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-sky-400" />
          {L.departure}: <span className="font-mono-num">{counts.departure}</span>
        </button>
        <button
          type="button"
          onClick={() => setKindFilter(kindFilter === 'birthday' ? 'all' : 'birthday')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold border cursor-pointer transition ${
            kindFilter === 'birthday'
              ? 'border-pink-400 bg-pink-500/20 text-pink-300'
              : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-pink-400" />
          {L.birthday}: <span className="font-mono-num">{counts.birthday}</span>
        </button>
        <button
          type="button"
          onClick={() => setKindFilter(kindFilter === 'debt' ? 'all' : 'debt')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold border cursor-pointer transition ${
            kindFilter === 'debt'
              ? 'border-rose-400 bg-rose-500/20 text-rose-300'
              : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-rose-400" />
          {L.debt}: <span className="font-mono-num">{counts.debt}</span>
        </button>
        <button
          type="button"
          onClick={() => setKindFilter(kindFilter === 'task' ? 'all' : 'task')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold border cursor-pointer transition ${
            kindFilter === 'task'
              ? 'border-amber-400 bg-amber-500/20 text-amber-300'
              : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-amber-400" />
          {L.task}: <span className="font-mono-num">{counts.task}</span>
        </button>
        {loading && <Loader2 size={14} className="animate-spin text-[var(--text-muted)] ml-1" />}
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 gt-card p-3 sm:p-4 overflow-x-auto">
          <div className="min-w-[560px]">
            <div className="grid grid-cols-7 gap-1.5 mb-1.5">
              {(WEEKDAYS[locale] || WEEKDAYS.uz).map((wd) => (
                <div key={wd} className="text-center text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] py-1">
                  {wd}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell, idx) => {
                if (!cell.date) {
                  return <div key={`empty-${idx}`} className="min-h-[82px] rounded-[var(--radius-sm)] bg-[var(--surface-subtle)]/30" />;
                }
                const dayEvents = eventsByDay.get(cell.date) || [];
                const isToday = cell.date === today;
                const isSelected = cell.date === selectedDay;
                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => setSelectedDay(cell.date!)}
                    aria-label={`${cell.date} (${dayEvents.length})`}
                    className={`min-h-[82px] p-1.5 rounded-[var(--radius-sm)] border text-left flex flex-col gap-1 transition cursor-pointer ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-weak)]'
                        : isToday
                        ? 'border-[var(--accent-border)] bg-[var(--surface-subtle)]'
                        : 'border-[var(--border)] bg-[var(--surface-subtle)]/60 hover:border-[var(--accent-border)]'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`text-xs font-mono-num font-bold leading-none px-1.5 py-0.5 rounded ${
                          isToday ? 'bg-[var(--accent)] text-white' : 'text-[var(--text)]'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {dayEvents.length > 0 && (
                        <span className="text-[10px] font-mono-num text-[var(--text-muted)]">{dayEvents.length}</span>
                      )}
                    </div>
                    <div className="flex flex-col gap-0.5 w-full overflow-hidden">
                      {dayEvents.slice(0, 3).map((ev) => {
                        const st = kindStyle(ev.kind, ev.done);
                        return (
                          <div
                            key={ev.id}
                            className={`text-[10px] px-1 py-0.5 rounded truncate leading-tight ${st.chip}`}
                            title={`${kindLabel(ev.kind)}: ${ev.title}`}
                          >
                            {ev.title}
                          </div>
                        );
                      })}
                      {dayEvents.length > 3 && (
                        <div className="text-[10px] font-mono-num text-[var(--text-muted)] pl-1">+{dayEvents.length - 3}</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Selected Day Details Panel */}
        <div className="xl:col-span-4 gt-card p-5 space-y-4 h-fit">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">{L.selectedDay}</div>
              <div className="text-base font-bold font-mono-num text-[var(--text)]">{selectedDay}</div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono-num text-[var(--text-muted)]">{selectedEvents.length}</span>
              <button
                type="button"
                onClick={openNewTask}
                className="gt-btn-primary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] cursor-pointer"
              >
                <Plus size={12} /> {L.task}
              </button>
            </div>
          </div>

          {selectedEvents.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">{L.noEvents}</div>
          ) : (
            <div className="space-y-2.5">
              {selectedEvents.map((ev) => {
                const st = kindStyle(ev.kind, ev.done);
                const Icon = st.icon;
                return (
                  <div
                    key={ev.id}
                    className="p-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${st.chip}`}>
                        <Icon size={11} />
                        {kindLabel(ev.kind)}
                      </span>
                      {ev.done && (
                        <span className="text-[10px] font-semibold text-emerald-400">{L.done}</span>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-[var(--text)] break-words">{ev.title}</div>
                    {(ev.subtitle || (isOwner && ev.firma_nom)) && (
                      <div className="text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {ev.subtitle && <span>{ev.subtitle}</span>}
                        {isOwner && ev.firma_nom && (
                          <span className="inline-flex items-center gap-1 text-[var(--accent)]">
                            <Building2 size={10} /> {ev.firma_nom}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onNavigate(ev.href)}
                        className="gt-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] cursor-pointer"
                      >
                        <ExternalLink size={11} /> {L.open}
                      </button>
                      {ev.kind === 'task' && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditTask(ev)}
                            aria-label={locale === 'ru' ? 'Редактировать' : locale === 'en' ? 'Edit' : 'Tahrirlash'}
                            className="gt-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                          >
                            <Pencil size={11} />
                            <span>{locale === 'ru' ? 'Изм.' : locale === 'en' ? 'Edit' : 'Tahrir'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTask(ev)}
                            aria-label={t('common.delete')}
                            className="gt-btn-secondary p-1 text-[var(--danger)] cursor-pointer"
                          >
                            <Trash2 size={11} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Task Modal */}
      {taskModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveTask} className="gt-popover w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text)]">
                {editingTaskId
                  ? locale === 'ru'
                    ? 'Редактировать задачу'
                    : locale === 'en'
                    ? 'Edit task'
                    : 'Vazifani tahrirlash'
                  : locale === 'ru'
                  ? 'Новая задача'
                  : locale === 'en'
                  ? 'New task'
                  : 'Yangi vazifa'}
              </h3>
              <button type="button" onClick={() => setTaskModalOpen(false)} aria-label="Close" className="p-1 text-[var(--text-muted)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>{L.task}</span>
              <input
                type="text"
                required
                value={taskText}
                onChange={(e) => setTaskText(e.target.value)}
                placeholder={locale === 'ru' ? 'Текст задачи...' : locale === 'en' ? 'Task details...' : 'Vazifa matni...'}
                className="gt-input w-full px-3 py-2 text-xs"
              />
            </label>
            <label className="block space-y-1 text-xs text-[var(--text-muted)]">
              <span>{locale === 'ru' ? 'Дата' : locale === 'en' ? 'Date' : 'Sana'}</span>
              <input
                type="date"
                required
                value={taskDate}
                onChange={(e) => setTaskDate(e.target.value)}
                className="gt-input w-full px-3 py-2 text-xs font-mono-num"
              />
            </label>
            {editingTaskId && (
              <label className="inline-flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={taskDone}
                  onChange={(e) => setTaskDone(e.target.checked)}
                />
                <span>{L.done}</span>
              </label>
            )}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button type="button" onClick={() => setTaskModalOpen(false)} className="gt-btn-secondary px-4 py-2 text-xs cursor-pointer">
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={savingTask || !taskText.trim()}
                className="gt-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-60"
              >
                {savingTask && <Loader2 size={13} className="animate-spin" />}
                <span>{t('common.save')}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
