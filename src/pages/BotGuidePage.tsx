import { useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  Clock,
  Copy,
  MessageCircle,
  Mic,
  Receipt,
  Send,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useApp } from '../lib/context';

interface TemplateItem {
  id: string;
  title: string;
  note: string;
  example: string;
}

export function BotGuidePage() {
  const { locale, showToast } = useApp();
  const [copiedId, setCopiedId] = useState<string>('');

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      showToast(locale === 'ru' ? 'Скопировано' : locale === 'en' ? 'Copied' : 'Nusxalandi');
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? '' : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const copyBtnLabel = locale === 'ru' ? 'Копировать' : locale === 'en' ? 'Copy' : 'Nusxa olish';
  const copiedLabel = locale === 'ru' ? 'Скопировано' : locale === 'en' ? 'Copied' : 'Nusxalandi';

  const hero =
    locale === 'ru'
      ? {
          title: 'Руководство по Telegram-боту (для владельца)',
          subtitle:
            'Все форматы ручного ввода сделок, расходов, голосовых сообщений, команд и автоматических уведомлений, работающих без входа на сайт.',
          badge: 'Только для владельца',
        }
      : locale === 'en'
      ? {
          title: 'Telegram Bot Manual (Owner Guide)',
          subtitle:
            'Every manual input format for deals, expenses, voice notes, live commands, and automated reminders without opening the website.',
          badge: 'Owner Only',
        }
      : {
          title: 'Telegram bot qo‘llanmasi (Ega uchun)',
          subtitle:
            'Veb-saytga kirmasdan Telegram botga qo‘lda yoziladigan barcha savdo formatlari, rasxodlar, ovozli xabarlar, buyruqlar va avtomatik eslatmalarning to‘liq ro‘yxati.',
          badge: 'Faqat ega uchun',
        };

  const loginFormats: TemplateItem[] = [
    {
      id: 'login-start',
      title: locale === 'ru' ? 'Первый запуск' : locale === 'en' ? 'First launch' : 'Botni ishga tushirish',
      note:
        locale === 'ru'
          ? 'Для непривязанных пользователей отправляет приветствие и кнопку подписки.'
          : locale === 'en'
          ? 'Shows the public welcome message and subscription button to unlinked users.'
          : 'Ulanmagan begona foydalanuvchiga obuna va salomlashuv xabarini chiqaradi.',
      example: '/start',
    },
    {
      id: 'login-creds',
      title: locale === 'ru' ? 'Вход по логину и паролю' : locale === 'en' ? 'Link via login & password' : 'Login va parol bilan ulash',
      note:
        locale === 'ru'
          ? 'Сотрудник или руководитель вводит свои данные CRM.'
          : locale === 'en'
          ? 'Staff or manager enters their CRM credentials.'
          : 'Xodim yoki boshliq o‘zining CRM login va parolini yozib botga ulanadi.',
      example: '/login LOGIN PAROL',
    },
    {
      id: 'login-token',
      title: locale === 'ru' ? 'Вход по личному токену' : locale === 'en' ? 'Link via personal token' : 'Shaxsiy token bilan ulash',
      note:
        locale === 'ru'
          ? 'Самый безопасный способ (токен копируется в разделе «Мой профиль»).'
          : locale === 'en'
          ? 'Safest option (copy your personal token from Profile).'
          : 'Eng xavfsiz usul (shaxsiy token «Profilim» sahifasida chiqadi).',
      example: '/login SHAXSIY_TOKEN',
    },
  ];

  const dealFormats: TemplateItem[] = [
    {
      id: 'deal-6line',
      title: locale === 'ru' ? '1. Стандартный формат (6 строк)' : locale === 'en' ? '1. Standard 6-line format' : '1. Standart 6 qatorli format',
      note:
        locale === 'ru'
          ? 'Направление · Дата · Кол-во человек · Нетто · Брутто · @username или телефон.'
          : locale === 'en'
          ? 'Route · Date · Passengers · Netto · Brutto · @username or phone.'
          : 'Yo‘nalish · Sana · Odam soni · Netto · Brutto · @username yoki telefon.',
      example: 'Tas ssh\n19.12\n9\n1800\n1890\n@user',
    },
    {
      id: 'deal-danga',
      title: locale === 'ru' ? '2. Формат «dan/ga sotildi»' : locale === 'en' ? '2. "dan/ga sotildi" format' : '2. «dan/ga sotildi» formati',
      note:
        locale === 'ru'
          ? 'Указывается цена за 1 человека и общая прибыль (foyda). Поддерживается запятая и точка.'
          : locale === 'en'
          ? 'Unit selling price and total profit (foyda). Supports comma or dot decimals.'
          : '1 kishiga sotilgan narx va jami foyda yoziladi. Vergul va nuqta ikkalasi ham ishlaydi.',
      example: '13.10\n3ta medical india visa\n100$ dan sotildi\nfoyda:38,60$\n@Shamsiddin_GrandTuran',
    },
    {
      id: 'deal-labeled',
      title: locale === 'ru' ? '3. Формат «brutto / netto» с подписями' : locale === 'en' ? '3. Labeled brutto / netto format' : '3. Yozuvli brutto / netto formati',
      note:
        locale === 'ru'
          ? 'Удобен для виз и пакетов с указанием @username и телефона.'
          : locale === 'en'
          ? 'Convenient for visas and packages with @username and phone.'
          : 'Viza va paketlar uchun qulay: netto, brutto, @username va telefon alohida yoziladi.',
      example: '1ta saudia visa\nbrutto 115$\nnetto 108$\n@Biletchi_Amaki\n+998507000500',
    },
    {
      id: 'deal-oneline',
      title: locale === 'ru' ? '4. Короткий формат (1 строка)' : locale === 'en' ? '4. Compact 1-line format' : '4. Qisqa 1 qatorli format',
      note:
        locale === 'ru'
          ? 'Быстрый ввод одной строкой: направление, дата, чел., нетто, брутто, имя, телефон.'
          : locale === 'en'
          ? 'Fast single-line input: route, date, pax, netto, brutto, name, phone.'
          : 'Tezkor kiritish: yo‘nalish, sana, odam soni, netto, brutto, ism va telefon bitta qatorda.',
      example: 'TAS-DXB 26.10 2 300 320 Ali 998901234567',
    },
  ];

  const expenseFormats: TemplateItem[] = [
    {
      id: 'exp-uzs',
      title: locale === 'ru' ? 'Расход в сумах (UZS)' : locale === 'en' ? 'Expense in UZS' : 'So‘mdagi rasxod (UZS)',
      note:
        locale === 'ru'
          ? 'Сразу сохраняется в журнал расходов сотрудника и виден руководителю.'
          : locale === 'en'
          ? 'Saved instantly to the employee expense log and visible to the manager.'
          : 'Darhol xodimning kunlik rasxodlar jurnaliga tushadi va boshliqqa ko‘rinadi.',
      example: '#rasxod 414000 ofis taksi',
    },
    {
      id: 'exp-usd',
      title: locale === 'ru' ? 'Расход в долларах (USD)' : locale === 'en' ? 'Expense in USD' : 'Dollardagi rasxod (USD)',
      note:
        locale === 'ru'
          ? 'Укажите знак $ после суммы (или перед ней) и короткую причину.'
          : locale === 'en'
          ? 'Add $ after (or before) the amount followed by a brief reason.'
          : 'Summa yoniga $ belgisini qo‘yib, sababini yozing.',
      example: '#rasxod 50$ reklama',
    },
  ];

  const liveCommands: Array<{ cmd: string; desc: string }> = [
    { cmd: '/menu', desc: locale === 'ru' ? 'Меню с быстрыми кнопками (1 нажатие)' : locale === 'en' ? 'Quick action buttons menu (1 tap)' : 'Tezkor tugmalar menyusi (1 bosishda)' },
    { cmd: '/bugun', desc: locale === 'ru' ? 'Сводка за сегодня: сделки, прибыль, долги и задачи' : locale === 'en' ? 'Today summary: deals, profit, debts & tasks' : 'Bugungi savdo, foyda, qarz va vazifalar' },
    { cmd: '/savdo', desc: locale === 'ru' ? 'Список последних 5 сделок (для владельца: /savdo all)' : locale === 'en' ? 'Last 5 deals (owner: /savdo all)' : "Oxirgi 5 ta savdo ro‘yxati (ega: /savdo all)" },
    { cmd: '/varonka', desc: locale === 'ru' ? 'Статистика этапов воронки продаж' : locale === 'en' ? 'Sales pipeline stage stats' : 'Varonka bosqichlari statistikasi' },
    { cmd: '/qarzlar', desc: locale === 'ru' ? 'Активные неоплаченные долги и сроки' : locale === 'en' ? 'Active unpaid debts & due dates' : "To‘lanmagan qarzlar va muddatlar" },
    { cmd: '/qidir Ali', desc: locale === 'ru' ? 'Поиск сделок и клиентов по имени, тел. или маршруту' : locale === 'en' ? 'Search deals & clients by name, phone, or route' : "Savdo va mijoz qidirish (ism, tel, yo‘nalish)" },
    { cmd: '/vazifa Matn', desc: locale === 'ru' ? 'Добавить личную задачу прямо из Telegram' : locale === 'en' ? 'Add a personal task directly from Telegram' : "Telegramdan yangi vazifa qo‘shish" },
    { cmd: '/vazifalar', desc: locale === 'ru' ? 'Список открытых задач' : locale === 'en' ? 'Open tasks list' : "Ochiq vazifalar ro‘yxati" },
    { cmd: '/hisobot', desc: locale === 'ru' ? 'Сводка за сегодня и воронка' : locale === 'en' ? 'Today summary & funnel' : 'Bugungi hisobot va varonka' },
    { cmd: '/tasdiq', desc: locale === 'ru' ? 'Подтверждение дневных сделок' : locale === 'en' ? 'Confirm daily deals' : 'Kunlik savdolarni tasdiqlash' },
    { cmd: '/reyting', desc: locale === 'ru' ? 'KPI и рейтинг сотрудников' : locale === 'en' ? 'KPI & staff leaderboard' : 'KPI va reyting' },
    { cmd: '/rasxod', desc: locale === 'ru' ? 'Ввод расхода (#rasxod)' : locale === 'en' ? 'Record expense (#rasxod)' : 'Rasxod kiritish (#rasxod)' },
    { cmd: '/tahlil', desc: locale === 'ru' ? 'AI-анализ только подключённой почты Gmail (Виза / Тур / Авиабилет)' : locale === 'en' ? 'AI analysis of connected Gmail only (Visa / Tour / Flights)' : 'Faqat ulangan Gmail tahlili (Viza / Tur / Aviabilet)' },
    { cmd: '/stop', desc: locale === 'ru' ? 'Остановить подписку или AI-ответы' : locale === 'en' ? 'Stop subscription or AI replies' : 'Obuna yoki AI ni to‘xtatish' },
  ];

  const scheduleRows: Array<{ time: string; title: string; detail: string }> = [
    {
      time: '09:00',
      title: locale === 'ru' ? 'Напоминание за 1 день (Виза / Тур / Авиа)' : locale === 'en' ? '1-day-before reminder (Visa / Tour / Flight)' : '1 kun oldin eslatma (Viza / Tur / Aviabilet)',
      detail:
        locale === 'ru'
          ? 'Проверяет воронку продаж и подключённую почту Gmail. Если на завтра есть виза, тур или рейс, бот спрашивает: «Отправить напоминание?» с кнопками «✅ Да» и «❌ Нет». Других рассылок нет.'
          : locale === 'en'
          ? 'Checks both sales pipeline (Varonka) and connected Gmail. For tomorrow’s visa, tour, or flight dates, the bot asks whether to send a reminder with “✅ Yes” / “❌ No”. No unsolicited broadcasts are sent.'
          : 'Varonka savdolari va ulangan Gmail ni tekshiradi. Ertaga belgilangan viza, tur paket yoki aviabilet bo‘lsa, «Shu shaxsga eslatma yuborelikmi?» deb «✅ Ha» va «❌ Yo‘q» tugmalari bilan so‘raydi. Bot o‘zidan o‘zi ortiqcha xabar yubormaydi.',
    },
  ];

  const welcomeText =
    "Assalomu alaykum! GRAND TURAN TRAVEL ga obuna bo'ldingiz ✈️\n" +
    'Aksiyalar, arzon chiptalar va yangi turlar haqida shu yerda xabar beramiz.\n\n' +
    'Savol yoki buyurtma uchun: +998 77 418 57 57 / +998 77 393 57 57, grandturanuz@gmail.com\n' +
    "Obunani to'xtatish: /stop";

  const renderCard = (item: TemplateItem) => {
    const copied = copiedId === item.id;
    return (
      <div
        key={item.id}
        className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] space-y-2.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[var(--text)]">{item.title}</div>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-relaxed">{item.note}</p>
          </div>
          <button
            type="button"
            onClick={() => copyText(item.id, item.example)}
            className="gt-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] shrink-0 cursor-pointer"
          >
            {copied ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
            <span>{copied ? copiedLabel : copyBtnLabel}</span>
          </button>
        </div>
        <pre className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] text-xs font-mono-num text-[var(--text)] whitespace-pre-wrap break-words leading-relaxed">
          {item.example}
        </pre>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="gt-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <BookOpen size={19} className="text-[var(--accent)]" />
            <h2 className="text-base font-bold text-[var(--text)]">{hero.title}</h2>
          </div>
          <p className="text-xs text-[var(--text-muted)] max-w-3xl leading-relaxed">{hero.subtitle}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-weak)] text-[var(--accent)] text-xs font-semibold shrink-0 self-start sm:self-center">
          <ShieldCheck size={14} /> {hero.badge}
        </span>
      </div>

      {/* 1. Connection */}
      <section className="gt-card p-6 space-y-4">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          <Send size={14} className="text-[var(--accent)]" />
          <span>{locale === 'ru' ? 'Подключение аккаунта к боту' : locale === 'en' ? 'Connecting an account to the bot' : 'Botga ulanish buyruqlari'}</span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">{loginFormats.map(renderCard)}</div>
      </section>

      {/* 2. Deal Entry Formats */}
      <section className="gt-card p-6 space-y-4">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          <Bot size={14} className="text-[var(--accent)]" />
          <span>
            {locale === 'ru'
              ? 'Форматы ручного ввода сделок'
              : locale === 'en'
              ? 'Manual deal entry formats'
              : 'Qo‘lda savdo yozish formatlari (4 xil)'}
          </span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">{dealFormats.map(renderCard)}</div>
        <div className="p-3.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--text-secondary)]">
          <span className="font-semibold text-[var(--text)]">
            {locale === 'ru' ? 'После сохранения бот показывает кнопки:' : locale === 'en' ? 'Inline buttons after save:' : 'Saqlangandan keyin bot chiqaradigan tugmalar:'}
          </span>
          <span className="px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] font-medium">✅ Tasdiq</span>
          <span className="px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] font-medium">🗑 O‘chirish</span>
        </div>
      </section>

      {/* 3. Expenses & Voice Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="gt-card p-6 space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            <Receipt size={14} className="text-[var(--accent)]" />
            <span>{locale === 'ru' ? 'Расходы (#rasxod)' : locale === 'en' ? 'Expenses (#rasxod)' : 'Rasxod kiritish (#rasxod)'}</span>
          </div>
          <div className="space-y-3">{expenseFormats.map(renderCard)}</div>
        </section>

        <section className="gt-card p-6 space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            <Mic size={14} className="text-[var(--accent)]" />
            <span>{locale === 'ru' ? 'Голосовые сообщения' : locale === 'en' ? 'Voice messages' : 'Ovozli xabar orqali savdo'}</span>
          </div>
          <div className="p-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] space-y-2.5 text-xs text-[var(--text-secondary)] leading-relaxed">
            <p className="font-semibold text-[var(--text)]">
              {locale === 'ru'
                ? 'Сотрудник может продиктовать сделку голосом прямо в бот.'
                : locale === 'en'
                ? 'Staff can dictate a deal by voice note directly in the bot.'
                : 'Xodim matn yozmasdan to‘g‘ridan-to‘g‘ri botga ovozli xabar (golosovoy) yuborishi mumkin.'}
            </p>
            <p>
              {locale === 'ru'
                ? 'При настроенном Gemini API ключе бот автоматически расшифровывает речь, разбирает маршрут, цену, прибыль и создаёт карточку сделки для подтверждения.'
                : locale === 'en'
                ? 'When a Gemini API key is configured on the server, the bot transcribes audio automatically, parses route/prices/profit, and returns a deal confirmation card.'
                : 'Serverda Gemini API kaliti ulangan bo‘lsa, bot ovozni matnga aylantiradi, yo‘nalish, odam soni, netto, brutto va foydani ajratib olib, tasdiqlash kartochkasini chiqaradi.'}
            </p>
            <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] font-mono-num text-[var(--text)]">
              “Toshkent Dubay 2 ta odam, 15-noyabr, netto 300 dollar, brutto 340 dollar, mijoz Ali 90 123 45 67”
            </div>
          </div>
        </section>
      </div>

      {/* 4. Live Bot Commands */}
      <section className="gt-card p-6 space-y-4">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          <Terminal size={14} className="text-[var(--accent)]" />
          <span>
            {locale === 'ru'
              ? `Активные команды бота (${liveCommands.length})`
              : locale === 'en'
              ? `Active bot commands (${liveCommands.length})`
              : `Botdagi barcha aktiv buyruqlar (${liveCommands.length} ta)`}
          </span>
        </div>
        <div className="p-3.5 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-weak)] text-xs text-[var(--text)] leading-relaxed">
          {locale === 'ru'
            ? 'Обновления: добавлены быстрое меню /menu с кнопками в 1 нажатие, сводка дня /bugun, поиск /qidir, список долгов /qarzlar и задачи /vazifa · /vazifalar. Все данные строго разделены по ролям (Владелец / Руководитель / Сотрудник). Автоматический анализ неотвеченных чатов отключён.'
            : locale === 'en'
            ? 'What’s new: added 1-tap /menu buttons, /bugun daily summary, /qidir search, /qarzlar debt tracker, and /vazifa · /vazifalar tasks. All records are strictly isolated by role (Owner / Manager / Staff). Automatic analysis of unanswered chats is intentionally disabled.'
            : 'Yangiliklar: 1 bosishda ishlaydigan /menu tugmalari, /bugun kunlik xulosa, /qidir qidiruv, /qarzlar ro‘yxati hamda /vazifa va /vazifalar qo‘shildi. Ma’lumotlar rol bo‘yicha qat’iy ajratilgan (Ega / Boshliq / Xodim). Javobsiz qolgan chatlarni avtomatik tahlil qilish o‘chirilgan — bot faqat foydali savdo va vazifa buyruqlarini bajaradi.'}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {liveCommands.map((c) => {
            const copied = copiedId === `cmd-${c.cmd}`;
            return (
              <div
                key={c.cmd}
                className="px-3.5 py-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <code className="text-xs font-bold font-mono-num text-[var(--accent)]">{c.cmd}</code>
                  <div className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">{c.desc}</div>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(`cmd-${c.cmd}`, c.cmd)}
                  className="gt-btn-secondary p-1.5 shrink-0 cursor-pointer"
                  aria-label={copyBtnLabel}
                  title={copyBtnLabel}
                >
                  {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Daily Schedule & Stranger Welcome */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 gt-card p-6 space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            <Clock size={14} className="text-[var(--accent)]" />
            <span>
              {locale === 'ru'
                ? 'Автоматическое расписание (Ташкент UTC+5)'
                : locale === 'en'
                ? 'Automated daily schedule (Tashkent UTC+5)'
                : 'Avtomatik eslatmalar jadvali (Toshkent vaqti)'}
            </span>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {scheduleRows.map((row) => (
              <div key={row.time} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                <span className="font-mono-num text-xs font-bold px-2.5 py-1 rounded-[6px] bg-[var(--accent-weak)] text-[var(--accent)] border border-[var(--accent-border)] shrink-0">
                  {row.time}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--text)]">{row.title}</div>
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-relaxed">{row.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 gt-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <MessageCircle size={14} className="text-[var(--accent)]" />
              <span>
                {locale === 'ru'
                  ? 'Приветствие для подписчиков'
                  : locale === 'en'
                  ? 'Welcome message for outsiders'
                  : 'Begonalarga ko‘rinadigan matn'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => copyText('welcome', welcomeText)}
              className="gt-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] shrink-0 cursor-pointer"
            >
              {copiedId === 'welcome' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
              <span>{copiedId === 'welcome' ? copiedLabel : copyBtnLabel}</span>
            </button>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
            {locale === 'ru'
              ? 'Этот текст автоматически отправляется всем, кто ещё не привязал аккаунт CRM через /login.'
              : locale === 'en'
              ? 'Automatically shown to anyone who has not linked a CRM account with /login.'
              : 'CRM akkauntini /login bilan ulamagan begona foydalanuvchi botga yozganda aynan shu salomlashuv chiqadi.'}
          </p>
          <pre className="p-3.5 rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] border border-[var(--border)] text-xs text-[var(--text)] whitespace-pre-wrap break-words leading-relaxed font-sans">
            {welcomeText}
          </pre>
        </section>
      </div>
    </div>
  );
}
