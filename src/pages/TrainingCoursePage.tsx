import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  GraduationCap,
  HelpCircle,
  Loader2,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../lib/context';
import { Locale } from '../shared/i18n-core';
import { EXTRA_LESSONS, LESSON_QUIZZES } from '../shared/academy-extra';
import { exportLessonWebmVideo } from '../lib/lessonVideoExport';
import { BrandMark } from '../components/UI';
import { BotGuidePage } from './BotGuidePage';

interface LessonSlide {
  badge: Record<Locale, string>;
  heading: Record<Locale, string>;
  caption: Record<Locale, string>;
  bullets: Record<Locale, string[]>;
}

interface LessonDef {
  id: number;
  day: number;
  durationSec: number;
  minutes: number;
  shortTitle: Record<Locale, string>;
  title: Record<Locale, string>;
  intro: Record<Locale, string>;
  checklist: Record<Locale, string[]>;
  slides: LessonSlide[];
}

const LESSONS: LessonDef[] = [
  {
    id: 1,
    day: 1,
    durationSec: 72,
    minutes: 3,
    shortTitle: { uz: 'CRM nima?', ru: 'Что такое CRM?', en: 'What is CRM?' },
    title: {
      uz: 'CRM nima va tizimga kirish',
      ru: 'Что такое CRM и вход в систему',
      en: 'What is CRM & Signing In',
    },
    intro: {
      uz: 'CRM — bu mijozlar, bitimlar, to‘lovlar va vazifalarni bir joyda boshqaradigan aqlli tizim. Excel va tarqoq yozuvlardan farqli o‘laroq, birorta mijoz yo‘qolmaydi.',
      ru: 'CRM — это единая система управления клиентами, сделками, оплатами и задачами. В отличие от разрозненных таблиц и чатов, ни один клиент не теряется.',
      en: 'A CRM (Customer Relationship Management) is one unified workspace for clients, deals, payments, and tasks so no customer inquiry ever slips through the cracks.',
    },
    checklist: {
      uz: ['CRM nima uchun kerakligini tushunib oling', 'Login va parol bilan tizimga kiring', 'UZ / RU / EN tilini va Kun / Tun / Fazo rejimini sinang'],
      ru: ['Поймите, зачем агентству нужна CRM', 'Войдите в систему с логином и паролем', 'Проверьте языки UZ / RU / EN и режимы День / Ночь / Космос'],
      en: ['Understand how a CRM saves lost leads', 'Sign in with your agency login and password', 'Try UZ / RU / EN and Day / Night / Cosmos modes'],
    },
    slides: [
      {
        badge: { uz: '01 · CRM ASOSLARI', ru: '01 · ОСНОВЫ CRM', en: '01 · CRM BASICS' },
        heading: {
          uz: 'Barcha mijozlar — bitta tizimda',
          ru: 'Все клиенты — в одной системе',
          en: 'Every customer in one system',
        },
        caption: {
          uz: 'CRM mijozning birinchi xabaridan boshlab shartnoma, to‘lov va qayta murojaatigacha bo‘lgan hamma tarixni xavfsiz saqlaydi.',
          ru: 'CRM бережно хранит всю историю клиента: от первого сообщения до договора, оплаты и повторной покупки.',
          en: 'A CRM tracks the full journey from the very first inquiry through contract, payment, and repeat bookings.',
        },
        bullets: {
          uz: ['Mijozlar bazasi yo‘qolmaydi', 'Har bir bitim nazorat ostida', 'Kassa va foyda aniq hisoblanadi'],
          ru: ['База клиентов не теряется', 'Каждая сделка под контролем', 'Касса и прибыль считаются точно'],
          en: ['Never lose a customer lead', 'Every active deal is tracked', 'Exact profit and cash visibility'],
        },
      },
      {
        badge: { uz: '02 · KIRISH VA DIZAYN', ru: '02 · ВХОД И ДИЗАЙН', en: '02 · LOGIN & THEME' },
        heading: {
          uz: 'Kun · Tun · Fazo va Yog‘du',
          ru: 'День · Ночь · Космос и Сияние',
          en: 'Day · Night · Cosmos & Aura',
        },
        caption: {
          uz: 'Yuqori panelda UZ/RU/EN yonida Kun, Tun, Fazo rejimi, yulduzli osmon, Yog‘du va Grand Turan ko‘k rangini tanlashingiz mumkin.',
          ru: 'В верхней панели рядом с UZ/RU/EN доступны режимы День, Ночь, Космос, звёзды, Сияние и фирменный синий цвет Grand Turan.',
          en: 'Beside UZ/RU/EN in the top bar you can switch Day, Night, Cosmos starfield, Aura glow, and the signature Grand Turan blue.',
        },
        bullets: {
          uz: ['Xavfsiz login va 2FA', 'UZ · RU · EN to‘liq tarjima', 'Fazo yulduzlari va Yog‘du'],
          ru: ['Безопасный вход и 2FA', 'Полный перевод UZ · RU · EN', 'Звёздный космос и Сияние'],
          en: ['Secure login & 2FA protection', 'Full UZ · RU · EN localization', 'Twinkling Cosmos & Aura glow'],
        },
      },
    ],
  },
  {
    id: 2,
    day: 2,
    durationSec: 76,
    minutes: 2,
    shortTitle: { uz: 'Ish stoli', ru: 'Рабочий стол', en: 'Dashboard' },
    title: { uz: 'Ish stoli va oylar kesimi', ru: 'Рабочий стол и выбор месяца', en: 'Dashboard & Month View' },
    intro: {
      uz: 'Har kuni ertalab Ish stolini ochib joriy yoki o‘tgan oylar foydasi, voronka gigiyenasi va kechikkan vazifalarni ko‘zdan kechiring.',
      ru: 'Каждое утро открывайте рабочий стол, чтобы видеть прибыль за текущий или прошлый месяц, гигиену воронки и просроченные задачи.',
      en: 'Start each morning on the Dashboard checking profit for the current or previous months, pipeline hygiene, and overdue tasks.',
    },
    checklist: {
      uz: ['Oy tanlagichdan o‘tgan oyni ochib solishtiring', 'Voronka gigiyenasidagi ogohlantirishlarni ko‘ring', 'Kechikkan vazifalar ro‘yxatiga o‘ting'],
      ru: ['Выберите прошлый месяц и сравните показатели', 'Проверьте счётчики гигиены воронки', 'Откройте список просроченных задач'],
      en: ['Switch the month dropdown to compare past months', 'Review pipeline hygiene counters', 'Open the overdue tasks list'],
    },
    slides: [
      {
        badge: { uz: '01 · FOYDA VA OYLAR', ru: '01 · ПРИБЫЛЬ И МЕСЯЦЫ', en: '01 · PROFIT & MONTHS' },
        heading: {
          uz: 'Joriy va oldingi oylar tahlili',
          ru: 'Аналитика за любой месяц',
          en: 'Current & historical months',
        },
        caption: {
          uz: 'CRM ning eng katta kuchi — raqamlarni solishtirish. Yuqori o‘ngdagi oy tanlagich orqali istalgan oyni yoki barcha oylarni ko‘rasiz.',
          ru: 'Главная сила CRM — сравнение цифр. Через переключатель месяца справа сверху можно открыть любой период или все месяцы.',
          en: 'The core strength of a CRM is trend visibility. Use the month selector at top-right to inspect any past month or all time.',
        },
        bullets: {
          uz: ['Aniq foyda va konversiya', '14 kunlik foyda grafigi', 'Lid manbalari diagrammasi'],
          ru: ['Точная прибыль и конверсия', 'График прибыли за 14 дней', 'Диаграмма источников лидов'],
          en: ['Exact profit & conversion rate', '14-day profit trend curve', 'Lead source breakdown chart'],
        },
      },
      {
        badge: { uz: '02 · GIGIYENA', ru: '02 · ГИГИЕНА', en: '02 · HYGIENE' },
        heading: {
          uz: 'Voronka gigiyenasi',
          ru: 'Гигиена воронки продаж',
          en: 'Pipeline hygiene alerts',
        },
        caption: {
          uz: 'Keyingi qadami yo‘q bitimlar yo‘qolmasligi uchun har biriga muddat va mas’ul xodim belgilash shart.',
          ru: 'Чтобы сделки не зависали, назначайте каждой следующий шаг, дедлайн и ответственного менеджера.',
          en: 'Assign a clear next step, deadline, and owner to every active deal so revenue never stalls.',
        },
        bullets: {
          uz: ['Keyingi qadami yo‘q bitimlar', '3 kundan beri harakatsiz', 'Mas’uli belgilanmaganlar'],
          ru: ['Без следующего шага', 'Без движения 3+ дня', 'Без ответственного'],
          en: ['Deals missing next step', 'Stale for 3+ days', 'Unassigned deals'],
        },
      },
    ],
  },
  {
    id: 3,
    day: 3,
    durationSec: 82,
    minutes: 3,
    shortTitle: { uz: 'Bitimlar', ru: 'Сделки', en: 'Deals' },
    title: { uz: 'Bitimlar va savdo voronkasi', ru: 'Сделки и воронка продаж', en: 'Deals & Sales Pipeline' },
    intro: {
      uz: 'Savdo voronkasi — mijoz qaysi bosqichda turganini ko‘rsatadigan xarita. Yangi so‘rovdan tortib to‘lov yopilgunicha hamma qadam shaffof bo‘ladi.',
      ru: 'Воронка продаж — это карта пути клиента. От нового запроса до успешного закрытия каждый шаг виден команде и руководителю.',
      en: 'A sales pipeline maps every customer stage clearly from New inquiry through Quote sent to Won and Closed.',
    },
    checklist: {
      uz: ['Yangi bitim yarating', 'Bosqichni Yangi → Jarayonda → Taklif → Yopildi ga o‘tkazing', 'Mijoz portal havolasini tekshiring'],
      ru: ['Создайте новую сделку', 'Проведите сделку по этапам до «Закрыта»', 'Проверьте ссылку клиентского портала'],
      en: ['Create a new tour deal', 'Move stages from New to Closed', 'Inspect the shareable client portal'],
    },
    slides: [
      {
        badge: { uz: '01 · VORONKA', ru: '01 · ВОРОНКА', en: '01 · PIPELINE' },
        heading: {
          uz: 'Yangi → Jarayonda → Taklif → Yopildi',
          ru: 'Новый → В работе → Предложение → Закрыта',
          en: 'New → In Progress → Quote → Closed',
        },
        caption: {
          uz: 'Har bir bitimda netto xarajat, brutto narx va sof foyda alohida ko‘rinadi. Mijoz portalida esa netto narx mutlaqo yashirinadi.',
          ru: 'В каждой сделке раздельно видны нетто, брутто и чистая прибыль. В клиентском портале цена нетто всегда скрыта.',
          en: 'Each deal tracks cost (netto), selling price (brutto), and net profit—while the client portal keeps netto strictly hidden.',
        },
        bullets: {
          uz: ['Netto / Brutto / Sof foyda', 'Mijoz uchun portal havola', 'Excel eksport va bosqich filtri'],
          ru: ['Нетто / Брутто / Прибыль', 'Портал-ссылка для клиента', 'Фильтр этапов и Excel'],
          en: ['Netto / Brutto / Profit split', 'Live client portal link', 'Stage filters & Excel export'],
        },
      },
    ],
  },
  {
    id: 4,
    day: 4,
    durationSec: 88,
    minutes: 3,
    shortTitle: { uz: 'Telegram bot', ru: 'Telegram-бот', en: 'Telegram Bot' },
    title: { uz: 'Tezkor savdo kiritish (Bot)', ru: 'Быстрый ввод через бот', en: 'Fast Entry via Telegram Bot' },
    intro: {
      uz: 'Menejer ofisdan tashqarida bo‘lganda ham 5 soniyada 6 qatorli yozuv yuborib bitim va kassa yozuvini CRM ga avtomatik kiritadi.',
      ru: 'Даже вне офиса менеджер за 5 секунд отправляет 6-строчную заметку, и сделка с записью в кассу сразу попадает в CRM.',
      en: 'Log deals and matching cash entries in 5 seconds on the go by sending a simple 6-line note or voice memo to the bot.',
    },
    checklist: {
      uz: ['/menu tugmalar menyusini oching', '6 qatorli namunani yoki /vazifa buyrug‘ini sinang', '/bugun va /qidir buyruqlarini tekshiring'],
      ru: ['Откройте меню быстрых кнопок /menu', 'Проверьте 6-строчный формат или команду /vazifa', 'Протестируйте /bugun и /qidir'],
      en: ['Open the /menu quick buttons', 'Try a 6-line deal note or /vazifa task', 'Test /bugun and /qidir commands'],
    },
    slides: [
      {
        badge: { uz: '01 · TEZKOR BOT', ru: '01 · БЫСТРЫЙ БОТ', en: '01 · FAST BOT' },
        heading: {
          uz: '/menu · /bugun · /qidir · /vazifa',
          ru: '/menu · /bugun · /qidir · /vazifa',
          en: '/menu · /bugun · /qidir · /vazifa',
        },
        caption: {
          uz: 'Deterministik parser savdoni soniyada ajratadi. Yangi /menu tugmalari, /bugun xulosasi, /qarzlar ro‘yxati, /qidir qidiruv va /vazifa buyrug‘i barcha ishlarni bir bosishda bajaradi. Ega, boshliq va xodim ma’lumotlari qat’iy ajratilgan.',
          ru: 'Парсер мгновенно разбирает сделку. Новые кнопки /menu, сводка /bugun, долги /qarzlar, поиск /qidir и задачи /vazifa работают в 1 нажатие. Данные строго разделены по ролям.',
          en: 'The built-in parser logs deals instantly. New /menu buttons, /bugun summary, /qarzlar debts, /qidir search, and /vazifa tasks work in 1 tap, strictly isolated by role.',
        },
        bullets: {
          uz: ['1 bosishda /menu tugmalari', 'Qidiruv (/qidir) va qarzlar (/qarzlar)', 'Telegramdan vazifa qo‘shish (/vazifa)'],
          ru: ['Кнопки /menu в 1 нажатие', 'Поиск (/qidir) и долги (/qarzlar)', 'Задачи из Telegram (/vazifa)'],
          en: ['1-tap /menu quick buttons', 'Search (/qidir) & debts (/qarzlar)', 'Add tasks from Telegram (/vazifa)'],
        },
      },
    ],
  },
  {
    id: 5,
    day: 5,
    durationSec: 68,
    minutes: 2,
    shortTitle: { uz: 'Mijozlar', ru: 'Клиенты', en: 'Clients' },
    title: { uz: 'Mijozlar bazasi 360°', ru: 'База клиентов 360°', en: '360° Client Database' },
    intro: {
      uz: 'Mijozlar bazasi — agentlikning eng qimmatli boyligi. Barcha telefonlar, pasportlar, vizalar va avvalgi safarlar bitta kartochkada yig‘iladi.',
      ru: 'База клиентов — главный актив агентства. Телефоны, паспорта, визы и прошлые туры собраны в одной карточке.',
      en: 'Your client database is your agency’s biggest asset—passports, visas, contacts, and past trips unified in one profile.',
    },
    checklist: {
      uz: ['Yangi mijoz profilini qo‘shing', 'Tug‘ilgan kun sanasini belgilang', 'Hujjat faylini biriktirib ko‘ring'],
      ru: ['Создайте карточку клиента', 'Укажите дату рождения', 'Прикрепите файл документа'],
      en: ['Create a new client profile', 'Add a birthday for reminders', 'Attach a passport or visa file'],
    },
    slides: [
      {
        badge: { uz: '01 · 360° PROFIL', ru: '01 · ПРОФИЛЬ 360°', en: '01 · 360° PROFILE' },
        heading: {
          uz: 'Hamma tarix — bitta oynada',
          ru: 'Вся история — в одном окне',
          en: 'Full history in one card',
        },
        caption: {
          uz: 'Qayta murojaat qilgan mijozni ism yoki telefon bilan 1 soniyada topasiz va barcha eski xaridlarini ko‘rasiz.',
          ru: 'Найдите повторного клиента по имени или телефону за секунду и сразу увидите все его прошлые заказы.',
          en: 'Find returning travelers by name or phone in one second and review every past trip, payment, and document.',
        },
        bullets: {
          uz: ['Tug‘ilgan kun eslatmalari', 'Pasport va viza fayllari', 'Excel import va eksport'],
          ru: ['Напоминания о дне рождения', 'Файлы паспортов и виз', 'Импорт и экспорт Excel'],
          en: ['Birthday reminder alerts', 'Passport & visa attachments', 'Excel import and export'],
        },
      },
    ],
  },
  {
    id: 6,
    day: 6,
    durationSec: 74,
    minutes: 3,
    shortTitle: { uz: 'PDF va OCR', ru: 'PDF и OCR', en: 'PDF & OCR' },
    title: { uz: 'PDF tahrirlash va matn tahlili', ru: 'Редактор PDF и распознавание текста', en: 'PDF Editor & Image OCR' },
    intro: {
      uz: 'Istalgan PDF fayl yoki rasmni yuklab brauzerning o‘zida tahrirlashingiz, imzo qo‘yishingiz va matn tahlili orqali undagi yozuvlarni aniq o‘qishingiz mumkin.',
      ru: 'Загружайте любой PDF или фото прямо в браузер, редактируйте, ставьте подпись и точно извлекайте текст с помощью анализа текста.',
      en: 'Upload any PDF or image directly in the browser to annotate, sign, export, and extract exact text with AI OCR analysis.',
    },
    checklist: {
      uz: ['PDF tahrirlash bo‘limidan fayl yoki rasm tanlang', 'Matn tahlili (OCR) tugmasini bosing', 'Ajratilgan matnni nusxalang yoki sahifaga qo‘ying'],
      ru: ['Выберите PDF или изображение в редакторе', 'Нажмите «Анализ текста» (OCR)', 'Скопируйте или вставьте текст на страницу'],
      en: ['Upload a PDF or photo in the editor', 'Click Text analysis (OCR)', 'Copy or place extracted text on the page'],
    },
    slides: [
      {
        badge: { uz: '01 · PDF VA MATN TAHLILI', ru: '01 · PDF И РАСПОЗНАВАНИЕ', en: '01 · PDF & OCR ANALYSIS' },
        heading: {
          uz: 'Fayl yuklash · Tahrir · OCR',
          ru: 'Загрузка · Правка · OCR',
          en: 'Upload · Edit · Text OCR',
        },
        caption: {
          uz: 'Pasport, chipta yoki skrinshot rasmini yuklang — Matn tahlili tugmasi undagi barcha ma’lumotni aniq o‘qib beradi.',
          ru: 'Загрузите фото паспорта, билета или скриншота — кнопка анализа точно прочитает и выведет весь текст.',
          en: 'Upload a passport photo, ticket, or screenshot—Text Analysis accurately reads and extracts every line of text.',
        },
        bullets: {
          uz: ['PDF, PNG, JPG, WEBP qo‘llab-quvvatlanadi', 'Aniq rasm matn tahlili (OCR)', 'Imzo, oqlash, ajratish va saqlash'],
          ru: ['Поддержка PDF, PNG, JPG, WEBP', 'Точное чтение текста с фото (OCR)', 'Подпись, ластик, маркер и экспорт'],
          en: ['Supports PDF, PNG, JPG, WEBP', 'High-accuracy OCR text reading', 'Sign, whiteout, highlight & export'],
        },
      },
    ],
  },
  {
    id: 7,
    day: 7,
    durationSec: 76,
    minutes: 2,
    shortTitle: { uz: 'Suhbatlar', ru: 'Чаты', en: 'Inbox' },
    title: { uz: 'Yagona inbox (TG · IG · WA)', ru: 'Единый инбокс (TG · IG · WA)', en: 'Unified Messaging Inbox' },
    intro: {
      uz: 'Telegram, Instagram va WhatsApp xabarlariga bitta oynadan tez javob bering — menejer ilovalarga sakrab vaqt yo‘qotmaydi.',
      ru: 'Отвечайте на сообщения из Telegram, Instagram и WhatsApp в одном окне — менеджер не тратит время на переключение приложений.',
      en: 'Reply to Telegram, Instagram, and WhatsApp leads from one unified inbox without switching apps.',
    },
    checklist: {
      uz: ['Kanal filtridan foydalanib ko‘ring', 'AI javob variantlarini sinang', 'Suhbatdan yangi mijoz yarating'],
      ru: ['Проверьте фильтр каналов', 'Посмотрите подсказки ответов', 'Создайте клиента из переписки'],
      en: ['Filter chats by channel', 'Review suggested replies', 'Convert a chat into a client'],
    },
    slides: [
      {
        badge: { uz: '01 · YAGONA INBOX', ru: '01 · ЕДИНЫЙ ИНБОКС', en: '01 · UNIFIED INBOX' },
        heading: {
          uz: 'Telegram bilan 1:1 jonli sinxron',
          ru: 'Живая синхронизация 1:1 с Telegram',
          en: '1:1 Live Telegram Sync',
        },
        caption: {
          uz: 'Telefondan yozilgan xabarlar, qo‘ng‘iroqlar (kiruvchi, chiquvchi, o‘tkazib yuborilgan), ikki tomonlama o‘qilgan belgilar (✓✓), tahrir, o‘chirish, javob (reply) va video xabarlar CRM ichida darhol yangilanadi.',
          ru: 'Сообщения с телефона, звонки, двусторонние статусы прочтения (✓✓), правки, удаления, ответы (reply) и видео синхронизируются с CRM в реальном времени.',
          en: 'Phone-sent messages, call logs, two-way read ticks (✓✓), edits, deletes, replies, and videos sync live inside the CRM inbox.',
        },
        bullets: {
          uz: ['Ikki tomonlama ✓✓ o‘qilish sinxroni', 'Qo‘ng‘iroqlar va video xabarlar', 'Javobsiz chatlar avtomatik tahlil qilinmaydi'],
          ru: ['Двусторонние галочки прочтения ✓✓', 'Звонки и видеосообщения', 'Без автоанализа неотвеченных чатов'],
          en: ['Two-way read receipts ✓✓', 'Calls & inline video playback', 'No auto-analysis of unanswered chats'],
        },
      },
    ],
  },
  {
    id: 8,
    day: 8,
    durationSec: 60,
    minutes: 2,
    shortTitle: { uz: 'Kun yakuni', ru: 'Итог дня', en: 'Day Close' },
    title: { uz: 'Kun yakuni va tekshiruv', ru: 'Итоги дня и проверка', en: 'Daily Close & Health Check' },
    intro: {
      uz: 'Ish kuni oxirida bajarilgan vazifalar, muddati o‘tgan qarzlar va kunlik savdolarni tekshirib tartibli yakunlang.',
      ru: 'В конце дня проверьте выполненные задачи, просроченные долги и дневные сделки, чтобы спокойно закрыть смену.',
      en: 'Wrap up every workday by clearing completed tasks, checking pending debts, and reviewing daily deals.',
    },
    checklist: {
      uz: ['Vazifalar ro‘yxatini yangilang', 'Qarzlar ro‘yxatini (/qarzlar) tekshiring', 'Telegram botda /bugun yoki /tasdiq yuboring'],
      ru: ['Обновите список задач', 'Проверьте долги (/qarzlar)', 'Отправьте /bugun или /tasdiq в боте'],
      en: ['Update completed tasks', 'Review pending debts (/qarzlar)', 'Run /bugun or /tasdiq in the bot'],
    },
    slides: [
      {
        badge: { uz: '01 · NAZORAT', ru: '01 · КОНТРОЛЬ', en: '01 · CONTROL' },
        heading: {
          uz: 'Har kuni tartibli yakun',
          ru: 'Порядок в конце каждого дня',
          en: 'Clean close every single day',
        },
        caption: {
          uz: 'Tekshiruv sahifasi va botdagi /bugun xulosasi harakatsiz bitimlar, muddati o‘tgan vazifalar va qarzlarni bir qarashda ko‘rsatib beradi.',
          ru: 'Раздел «Проверка» и сводка /bugun в боте мгновенно показывают зависшие сделки, просроченные задачи и долги.',
          en: 'Health Check and /bugun in the bot flag stuck deals, overdue tasks, and pending debts at a glance.',
        },
        bullets: {
          uz: ['Harakatsiz bitimlar ro‘yxati', 'Qarzlar va muddati o‘tgan vazifalar', 'Javobsiz chatlar tahlil qilinmaydi'],
          ru: ['Зависшие сделки', 'Долги и просроченные задачи', 'Без анализа чатов без ответа'],
          en: ['Stuck deal warnings', 'Debts & overdue task review', 'Unanswered chats are not analyzed'],
        },
      },
    ],
  },
  {
    id: 9,
    day: 9,
    durationSec: 80,
    minutes: 3,
    shortTitle: { uz: 'Kassa va Arxiv', ru: 'Касса и Архив', en: 'Cash & Archive' },
    title: { uz: 'Kassa, qarzlar va Arxiv baza', ru: 'Касса, долги и Архив', en: 'Cash, Debts & Archive DB' },
    intro: {
      uz: 'Har bir to‘lov kassaga yozilib qarz qoldig‘ini yangilaydi. Eski oy ma’lumotlari esa Arxiv bazada xavfsiz saqlanadi va istalgan payt tiklanadi.',
      ru: 'Каждый платёж сразу обновляет кассу и остаток долга. Данные прошлых месяцев хранятся в Архиве с возможностью восстановления.',
      en: 'Every payment updates your cash ledger and debt balance automatically. Past months remain safe and restorable in the Archive DB.',
    },
    checklist: {
      uz: ['Kassa daftaridagi kirim-chiqimlarni ko‘ring', 'Qarzlar ro‘yxatini tekshiring', 'Arxiv baza bo‘limidan eski oyni filtrlang'],
      ru: ['Проверьте приход и расход в кассе', 'Откройте список долгов', 'Отфильтруйте прошлый месяц в Архиве'],
      en: ['Check cash ledger entries', 'Inspect the Debts tracker', 'Filter past months in Archive DB'],
    },
    slides: [
      {
        badge: { uz: '01 · MOLIYA VA ARXIV', ru: '01 · ФИНАНСЫ И АРХИВ', en: '01 · FINANCE & ARCHIVE' },
        heading: {
          uz: 'Shaffof kassa va Arxiv baza',
          ru: 'Прозрачная касса и Архив',
          en: 'Clear cash flow & Archive DB',
        },
        caption: {
          uz: 'O‘tgan oylarda yopilgan bitimlar va mijozlarni oylar bo‘yicha qidirish, ko‘rish va bitta tugma bilan tiklash mumkin.',
          ru: 'Закрытые сделки и клиентов за прошлые месяцы можно искать по периодам и восстанавливать в один клик.',
          en: 'Search archived deals and clients across previous months and restore any record back to live status in one click.',
        },
        bullets: {
          uz: ['Naqd · Karta · Payme · Click', 'Bo‘lib to‘lash va qarz nazorati', 'Arxiv bazadan bir bosishda tiklash'],
          ru: ['Наличные · Карта · Payme · Click', 'Рассрочка и контроль долгов', 'Восстановление из архива в 1 клик'],
          en: ['Cash · Card · Payme · Click', 'Installments & debt balance', 'One-click restore from Archive'],
        },
      },
    ],
  },
  {
    id: 10,
    day: 10,
    durationSec: 74,
    minutes: 3,
    shortTitle: { uz: 'Xodim va Ruxsat', ru: 'Команда и права', en: 'Team & Approvals' },
    title: { uz: 'Xodimlar, ega ruxsati va KPI', ru: 'Сотрудники, одобрение и KPI', en: 'Team, Owner Approvals & KPI' },
    intro: {
      uz: 'Yangi xodim qo‘shishda tizim egasining ruxsati ishlaydi — xavfsizlik uchun so‘rovlar navbatda tasdiqlanadi. Har bir xodim adolatli KPI orqali baholanadi.',
      ru: 'Добавление новых сотрудников защищено одобрением владельца системы. Каждый менеджер оценивается по прозрачному KPI.',
      en: 'New employee additions go through an owner approval queue for security, while every agent is ranked by a transparent KPI score.',
    },
    checklist: {
      uz: ['Xodimlar bo‘limida ruxsat holatini ko‘ring', 'Ega panelida so‘rovlarni tasdiqlashni tushuning', 'KPI reyting va bonus formulasini tekshiring'],
      ru: ['Проверьте статус одобрения в разделе Сотрудники', 'Поймите очередь одобрения у владельца', 'Изучите рейтинг KPI и формулу бонуса'],
      en: ['View approval status on Employees page', 'Understand the Owner approval queue', 'Inspect KPI rankings and bonus math'],
    },
    slides: [
      {
        badge: { uz: '01 · RUXSAT VA KPI', ru: '01 · ОДОБРЕНИЕ И KPI', en: '01 · APPROVALS & KPI' },
        heading: {
          uz: 'Ega tasdig‘i + Adolatli KPI',
          ru: 'Одобрение владельца + Честный KPI',
          en: 'Owner approval + Fair KPI',
        },
        caption: {
          uz: 'Boshliq yangi xodim so‘rovi yuboradi, ega esa bir bosish bilan tasdiqlaydi yoki to‘g‘ridan-to‘g‘ri ruxsatni yoqadi.',
          ru: 'Директор отправляет заявку на сотрудника, а владелец в один клик подтверждает её или открывает прямой доступ.',
          en: 'Managers submit new hire requests and the Owner approves, rejects, or enables direct hiring per agency.',
        },
        bullets: {
          uz: ['Ega tasdig‘isiz noqonuniy akkaunt ochilmaydi', 'Qat’iy rol izolyatsiyasi', '50% reja + tezlik + konversiya KPI'],
          ru: ['Защита от лишних аккаунтов', 'Строгая изоляция ролей', 'KPI: 50% план + скорость + конверсия'],
          en: ['No unauthorized staff accounts', 'Strict role-based isolation', 'KPI: target + speed + conversion'],
        },
      },
    ],
  },
  {
    id: 11,
    day: 11,
    durationSec: 68,
    minutes: 2,
    shortTitle: { uz: 'Hisobotlar', ru: 'Отчёты', en: 'Reports' },
    title: { uz: 'Hisobotlar, eksport va audit', ru: 'Отчёты, экспорт и аудит', en: 'Reports, Exports & Audit' },
    intro: {
      uz: 'O‘n birinchi dars — hisobotlar. Biznes qarorlari taxminga emas, aniq daromad, xarajat, foyda va audit ma’lumotlariga tayanadi.',
      ru: 'Одиннадцатый урок — отчёты. Решения принимаются на основе точных цифр выручки, расходов, прибыли и журнала аудита.',
      en: 'Lesson eleven covers business reporting—make decisions from verified revenue, cost, profit, and audit log records.',
    },
    checklist: {
      uz: ['Hisobotlar sahifasini oching', 'Excel hisobotini yuklab oling', 'Audit jurnalida oxirgi o‘zgarishlarni tekshiring'],
      ru: ['Откройте раздел «Отчёты»', 'Выгрузите отчёт в Excel', 'Проверьте последние действия в журнале аудита'],
      en: ['Open the Reports view', 'Download a styled Excel export', 'Check recent actions in the Audit log'],
    },
    slides: [
      {
        badge: { uz: '01 · HISOBOT VA AUDIT', ru: '01 · ОТЧЁТЫ И АУДИТ', en: '01 · REPORTS & AUDIT' },
        heading: {
          uz: 'Har bir qaror raqamga tayanadi',
          ru: 'Каждое решение — на цифрах',
          en: 'Every decision backed by data',
        },
        caption: {
          uz: 'Barcha hisobotlarni bitta bosish bilan chiroyli Excel va PDF formatida yuklab olish hamda kim qachon nimani o‘zgartirganini ko‘rish mumkin.',
          ru: 'Выгружайте отчёты в Excel и PDF в один клик и отслеживайте, кто и когда изменил любую запись в CRM.',
          en: 'Export polished Excel and PDF reports in one click and review exactly who changed what in the full audit log.',
        },
        bullets: {
          uz: ['Daromad / Xarajat / Sof foyda', 'Xodimlar kesimida natija', 'To‘liq audit jurnali'],
          ru: ['Выручка / Расходы / Прибыль', 'Результаты по сотрудникам', 'Полный журнал аудита'],
          en: ['Revenue / Cost / Net profit', 'Breakdown by team member', 'Complete security audit trail'],
        },
      },
    ],
  },
];

const ALL_LESSONS: LessonDef[] = [...LESSONS, ...EXTRA_LESSONS];
const STORAGE_KEY = 'gt_course_done_v1';
const QUIZ_STORAGE_KEY = 'gt_course_quiz_v1';

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

const VOICE_LABELS: Record<'uz' | 'ru' | 'en', string> = {
  uz: 'UZ · Erkak ovozi',
  ru: 'RU · Мужской голос',
  en: 'EN · Male voice',
};

const AUDIO_DURATIONS: Record<number, Record<'uz' | 'ru' | 'en', number>> = {
  1: { uz: 30.7, ru: 33.1, en: 28.6 },
  2: { uz: 27.7, ru: 27.8, en: 23.7 },
  3: { uz: 21.0, ru: 20.9, en: 15.7 },
  4: { uz: 18.3, ru: 19.9, en: 16.1 },
  5: { uz: 20.3, ru: 19.5, en: 18.0 },
  6: { uz: 20.1, ru: 19.8, en: 18.6 },
  7: { uz: 17.9, ru: 18.3, en: 14.1 },
  8: { uz: 15.0, ru: 15.7, en: 13.6 },
  9: { uz: 19.3, ru: 18.9, en: 18.5 },
  10: { uz: 20.3, ru: 20.3, en: 17.7 },
  11: { uz: 20.0, ru: 20.5, en: 17.2 },
};

function courseAudioUrl(lessonId: number, lang: 'uz' | 'ru' | 'en'): string {
  return `/audio/course/lesson-${lessonId}-${lang}.mp3`;
}

export function TrainingCoursePage() {
  const { t, locale, showToast } = useApp();
  const [activeId, setActiveId] = useState(1);
  const [doneIds, setDoneIds] = useState<number[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>(() => {
    try {
      return JSON.parse(localStorage.getItem(QUIZ_STORAGE_KEY) || '{}');
    } catch {
      return {};
    }
  });
  const [exportingVideo, setExportingVideo] = useState(false);
  const [exportPct, setExportPct] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [audioDuration, setAudioDuration] = useState<number | null>(null);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const [voiceMode, setVoiceMode] = useState<'off' | 'uz' | 'ru' | 'en'>(locale);
  const playerRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestGenRef = useRef(0);

  const lesson = useMemo(() => ALL_LESSONS.find((l) => l.id === activeId) || ALL_LESSONS[0], [activeId]);
  const hasStaticAudio = Boolean(AUDIO_DURATIONS[lesson.id]);
  const captionLang: Locale = voiceMode === 'off' ? locale : voiceMode;
  const knownDuration = AUDIO_DURATIONS[lesson.id]?.[captionLang] || lesson.durationSec;
  const effectiveDuration = audioDuration && audioDuration > 1 ? audioDuration : knownDuration;
  const slideIndex = Math.min(
    lesson.slides.length - 1,
    Math.floor((elapsed / Math.max(1, effectiveDuration)) * lesson.slides.length)
  );
  const slide = lesson.slides[slideIndex];
  const quizList = LESSON_QUIZZES[lesson.id] || [];
  const quizCorrectCount = quizList.filter((q, idx) => quizAnswers[`${lesson.id}-${idx}`] === q.answerIndex).length;

  // Follow UI locale when user switches UZ/RU/EN (unless muted); swap static audio track seamlessly
  useEffect(() => {
    setVoiceMode((cur) => (cur === 'off' ? 'off' : locale));
    setAudioDuration(null);
    setElapsed(0);
    setPlaying(false);
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
  }, [locale]);

  // Stop audio when changing lesson
  useEffect(() => {
    requestGenRef.current += 1;
    setPlaying(false);
    setLoadingAudio(false);
    setElapsed(0);
    setAudioDuration(null);
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
  }, [activeId]);

  // Sync playback rate
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  // Timer when muted OR for built-in animated lessons 12-15 (prevents 404 audio requests)
  useEffect(() => {
    if (!playing || (voiceMode !== 'off' && hasStaticAudio)) return;
    const id = window.setInterval(() => {
      setElapsed((prev) => {
        const next = prev + 0.5 * speed;
        if (next >= effectiveDuration) {
          setPlaying(false);
          return effectiveDuration;
        }
        return next;
      });
    }, 500);
    return () => window.clearInterval(id);
  }, [playing, voiceMode, hasStaticAudio, speed, effectiveDuration]);

  // Play pre-recorded static studio MP3 directly (ZERO AI / ZERO API key required)
  const loadAndPlayAudio = async (lang: 'uz' | 'ru' | 'en', restartFromZero = false) => {
    if (!hasStaticAudio) {
      if (restartFromZero) setElapsed(0);
      setPlaying(true);
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(`${lesson.title[lang]}. ${lesson.intro[lang]}`);
          u.lang = lang === 'ru' ? 'ru-RU' : lang === 'en' ? 'en-US' : 'uz-UZ';
          u.rate = speed === 2 ? 1.35 : speed === 1.5 ? 1.18 : 1;
          window.speechSynthesis.speak(u);
        }
      } catch {
        // silent animated playback fallback
      }
      return;
    }
    const gen = ++requestGenRef.current;
    const audio = audioRef.current;
    if (!audio) return;

    const url = courseAudioUrl(lesson.id, lang);
    const sameSrc = audio.getAttribute('src') === url;
    if (!sameSrc) {
      setLoadingAudio(true);
      audio.setAttribute('src', url);
      audio.load();
    }
    if (restartFromZero) {
      try { audio.currentTime = 0; } catch { /* ignore before metadata */ }
      setElapsed(0);
    }
    audio.playbackRate = speed;
    try {
      await audio.play();
      if (gen === requestGenRef.current) {
        setLoadingAudio(false);
        setPlaying(true);
      }
    } catch {
      if (gen === requestGenRef.current) {
        setLoadingAudio(false);
        setVoiceMode('off');
        if (restartFromZero) setElapsed(0);
        setPlaying(true);
        showToast(t('course.tts_fallback'));
      }
    }
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (playing) {
      requestGenRef.current += 1;
      setPlaying(false);
      setLoadingAudio(false);
      if (audio) audio.pause();
      try { window.speechSynthesis?.cancel(); } catch { /* noop */ }
      return;
    }
    const atEnd = elapsed >= effectiveDuration - 0.3;
    if (voiceMode === 'off') {
      if (atEnd) setElapsed(0);
      setPlaying(true);
      return;
    }
    void loadAndPlayAudio(voiceMode, atEnd);
  };

  const handleVoiceChange = (next: 'off' | 'uz' | 'ru' | 'en') => {
    requestGenRef.current += 1;
    setVoiceMode(next);
    const audio = audioRef.current;
    if (next === 'off') {
      setLoadingAudio(false);
      setAudioDuration(null);
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
      }
      return;
    }
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setElapsed(0);
    setAudioDuration(null);
    if (playing) {
      void loadAndPlayAudio(next, true);
    }
  };

  const handleSeek = (val: number) => {
    setElapsed(val);
    if (voiceMode !== 'off' && audioRef.current && audioRef.current.src) {
      try {
        audioRef.current.currentTime = val;
      } catch {
        // ignore if metadata not loaded yet
      }
    }
  };

  const markCompleted = (id: number) => {
    setDoneIds((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    showToast(t('course.completed'));
  };

  const toggleFullscreen = () => {
    if (playerRef.current && playerRef.current.requestFullscreen) {
      playerRef.current.requestFullscreen().catch(() => undefined);
    }
  };

  const handleAnswerQuiz = (qIdx: number, optIdx: number) => {
    const key = `${lesson.id}-${qIdx}`;
    setQuizAnswers((prev) => {
      const next = { ...prev, [key]: optIdx };
      try { localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(next)); } catch { /* noop */ }
      return next;
    });
  };

  const resetLessonQuiz = () => {
    setQuizAnswers((prev) => {
      const next = { ...prev };
      for (let i = 0; i < quizList.length; i++) delete next[`${lesson.id}-${i}`];
      try { localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(next)); } catch { /* noop */ }
      return next;
    });
  };

  const handleDownloadWebm = async () => {
    if (exportingVideo) return;
    setExportingVideo(true);
    setExportPct(0);
    try {
      const blob = await exportLessonWebmVideo({
        day: lesson.day,
        title: lesson.title[captionLang],
        lang: captionLang,
        slides: lesson.slides.map((s) => ({
          badge: s.badge[captionLang],
          heading: s.heading[captionLang],
          caption: s.caption[captionLang],
          bullets: s.bullets[captionLang],
        })),
        onProgress: setExportPct,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `grandturan-lesson-${lesson.day}-${captionLang}.webm`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast(locale === 'ru' ? 'Видео сохранено (.webm)' : locale === 'en' ? 'Video saved (.webm)' : 'Video yuklandi (.webm)');
    } catch {
      showToast(t('errors.server'));
    } finally {
      setExportingVideo(false);
    }
  };

  const pct = Math.min(100, Math.round((elapsed / Math.max(1, effectiveDuration)) * 100));
  const doneCount = doneIds.length;
  const isDone = doneIds.includes(lesson.id);

  const [section, setSection] = useState<'course' | 'bot'>('course');
  const sectionLabels =
    locale === 'ru'
      ? { course: `Видеоуроки (${ALL_LESSONS.length})`, bot: 'Руководство по боту' }
      : locale === 'en'
      ? { course: `Video Lessons (${ALL_LESSONS.length})`, bot: 'Telegram Bot Guide' }
      : { course: `Video darslar (${ALL_LESSONS.length})`, bot: 'Bot qo‘llanmasi' };

  return (
    <div className="space-y-5">
      {/* Section Tabs: 11 Lessons + Telegram Bot Guide */}
      <div className="inline-flex items-center gap-1 p-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)]">
        <button
          type="button"
          onClick={() => setSection('course')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-[6px] transition cursor-pointer ${
            section === 'course'
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm'
              : 'text-[var(--text-secondary)] hover:text-[var(--text)]'
          }`}
        >
          <GraduationCap size={14} /> {sectionLabels.course}
        </button>
        <button
          type="button"
          onClick={() => {
            setPlaying(false);
            if (audioRef.current) audioRef.current.pause();
            setSection('bot');
          }}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-[6px] transition cursor-pointer ${
            section === 'bot'
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-sm'
              : 'text-[var(--text-secondary)] hover:text-[var(--text)]'
          }`}
        >
          <Bot size={14} /> {sectionLabels.bot}
        </button>
      </div>

      {section === 'bot' ? (
        <BotGuidePage />
      ) : (
        <>
      {/* Header matching image_0dc0435b.png */}
      <div className="gt-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
            <h2 className="text-sm font-bold text-[var(--text)]">{t('course.title')}</h2>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-1 text-[10px] font-bold tracking-wider rounded-[6px] border border-[var(--accent-border)] bg-[var(--accent-weak)] text-[var(--accent)]">
              {t('course.badge')}
            </span>
            <span className="font-mono-num text-xs font-bold px-2.5 py-1 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text)]">
              {doneCount}/{ALL_LESSONS.length}
            </span>
          </div>
        </div>

        {/* 15-Lesson Horizontal Stepper Strip */}
        <div className="flex items-stretch gap-2.5 overflow-x-auto pb-2 px-1 scroll-pl-1">
          {ALL_LESSONS.map((l) => {
            const active = l.id === activeId;
            const completed = doneIds.includes(l.id);
            const qList = LESSON_QUIZZES[l.id] || [];
            const qPassed = qList.length > 0 && qList.every((q, idx) => quizAnswers[`${l.id}-${idx}`] === q.answerIndex);
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => setActiveId(l.id)}
                className={`min-w-[122px] shrink-0 text-left px-3.5 py-2.5 rounded-[var(--radius-sm)] border transition-all cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-weak)] shadow-sm'
                    : completed
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    {l.day} - {t('course.day')}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    {qPassed && <span className="text-[9px] font-bold px-1 rounded bg-amber-500/20 text-amber-300">✓</span>}
                    {completed && <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />}
                  </span>
                </div>
                <div className="text-xs font-bold text-[var(--text)] mt-1 truncate">{l.shortTitle[locale]}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Lesson Meta + Title */}
      <div className="px-1">
        <div className="text-[11px] font-mono-num uppercase tracking-wider text-[var(--text-muted)]">
          {lesson.day}-{t('course.day')} · {lesson.minutes} {t('course.min')}
        </div>
        <h3 className="text-2xl sm:text-3xl font-bold text-[var(--text)] tracking-tight mt-1">
          {lesson.title[locale]}
        </h3>
      </div>

      {/* Interactive Animated Video Player Stage (16:9 rich lesson stage, never blank!) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div
            ref={playerRef}
            className="rounded-[var(--radius)] overflow-hidden border border-[var(--border-strong)] text-white shadow-2xl"
            style={{ background: 'linear-gradient(135deg, color-mix(in srgb, var(--bg) 82%, #000000), color-mix(in srgb, var(--accent) 26%, #0b0e1c))' }}
          >
            {/* Stage Viewport */}
            <div className="relative aspect-video p-5 sm:p-8 flex flex-col justify-between">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 w-56 h-56 rounded-full blur-3xl opacity-40"
                style={{ background: 'radial-gradient(circle, var(--accent), transparent 70%)' }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-14 left-10 w-60 h-60 rounded-full blur-3xl opacity-25"
                style={{ background: 'radial-gradient(circle, #f59e0b, transparent 70%)' }}
              />

              {/* Top video chrome */}
              <div className="relative z-10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-md bg-white/15 border border-white/20 text-xs font-bold font-mono-num flex items-center justify-center">
                    {lesson.day}
                  </span>
                  <span className="text-sm font-semibold">{lesson.title[captionLang]}</span>
                </div>
                <div className="flex items-center gap-2">
                  <BrandMark size={24} />
                  <span className="text-[11px] font-bold tracking-wider uppercase text-white/75 hidden sm:inline">
                    Grand Turan CRM
                  </span>
                </div>
              </div>

              {/* Simulated Interactive Screen Card */}
              <div className="relative z-10 my-auto py-3">
                <div className="max-w-md mx-auto rounded-2xl bg-white/95 text-slate-900 p-5 sm:p-6 shadow-2xl ring-1 ring-white/40 transition-all duration-500">
                  <div className="flex items-center justify-between mb-3">
                    <span
                      className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded"
                      style={{ backgroundColor: 'var(--accent-weak)', color: 'var(--accent)' }}
                    >
                      {slide.badge[captionLang]}
                    </span>
                    <span className="text-[10px] font-mono-num text-slate-400">
                      {slideIndex + 1}/{lesson.slides.length}
                    </span>
                  </div>
                  <div className="text-base sm:text-lg font-bold tracking-tight text-slate-900">{slide.heading[captionLang]}</div>
                  <div className="mt-3 space-y-2">
                    {slide.bullets[captionLang].map((b, i) => (
                      <div
                        key={b}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                          playing && i === Math.floor(elapsed) % slide.bullets[captionLang].length
                            ? 'text-white shadow-sm'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                        style={
                          playing && i === Math.floor(elapsed) % slide.bullets[captionLang].length
                            ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                            : undefined
                        }
                      >
                        <Check size={12} />
                        <span>{b}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Caption Bar */}
              <div className="relative z-10 bg-black/55 backdrop-blur-md border border-white/10 rounded-lg px-4 py-2 text-center text-xs sm:text-sm text-white/95">
                {slide.caption[captionLang]}
              </div>
            </div>

            {/* Hidden HTML5 Audio element for 100% offline static studio MP3 playback (zero AI needed) */}
            <audio
              ref={audioRef}
              src={!hasStaticAudio || voiceMode === 'off' ? undefined : courseAudioUrl(lesson.id, voiceMode)}
              preload="metadata"
              onLoadedMetadata={(e) => {
                const dur = e.currentTarget.duration;
                if (Number.isFinite(dur) && dur > 0) setAudioDuration(dur);
              }}
              onTimeUpdate={(e) => {
                if (voiceMode !== 'off') {
                  setElapsed(e.currentTarget.currentTime);
                }
              }}
              onEnded={() => {
                setPlaying(false);
                setElapsed(audioRef.current?.duration || effectiveDuration);
              }}
            />

            {/* Video Control Bar */}
            <div className="px-4 py-3 bg-[#0c071b]/95 border-t border-white/10 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={togglePlay}
                disabled={loadingAudio}
                aria-label={playing ? t('course.pause') : t('course.play')}
                className="w-8 h-8 rounded-full bg-[var(--accent)] text-white flex items-center justify-center hover:opacity-90 cursor-pointer shrink-0 disabled:opacity-70"
              >
                {loadingAudio ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : playing ? (
                  <Pause size={14} />
                ) : (
                  <Play size={14} className="ml-0.5" />
                )}
              </button>

              <span className="text-[11px] font-mono-num text-white/80 shrink-0">
                {formatTimer(elapsed)} / {formatTimer(effectiveDuration)}
              </span>

              <input
                type="range"
                min={0}
                max={effectiveDuration}
                step={0.1}
                value={Math.min(elapsed, effectiveDuration)}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="flex-1 min-w-[120px] accent-amber-400 cursor-pointer"
                aria-label="Lesson progress"
              />

              <button
                type="button"
                onClick={() => setSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))}
                className="px-2 py-1 text-[11px] font-mono-num font-semibold rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                {speed}x
              </button>

              <div className="inline-flex items-center gap-1.5">
                {voiceMode === 'off' ? <VolumeX size={14} className="text-white/60" /> : <Volume2 size={14} className="text-amber-300" />}
                <select
                  aria-label={t('course.voice_mode')}
                  value={voiceMode}
                  onChange={(e) => handleVoiceChange(e.target.value as 'off' | 'uz' | 'ru' | 'en')}
                  className="bg-white/10 text-white text-[11px] font-semibold rounded px-2 py-1 border border-white/15 outline-none cursor-pointer"
                >
                  <option value="uz" className="text-slate-900">{VOICE_LABELS.uz}</option>
                  <option value="ru" className="text-slate-900">{VOICE_LABELS.ru}</option>
                  <option value="en" className="text-slate-900">{VOICE_LABELS.en}</option>
                  <option value="off" className="text-slate-900">{t('course.voice_off')}</option>
                </select>
              </div>

              <button
                type="button"
                disabled={exportingVideo}
                onClick={handleDownloadWebm}
                title={locale === 'ru' ? 'Скачать видео (.webm)' : locale === 'en' ? 'Download video (.webm)' : 'Videoni yuklab olish (.webm)'}
                aria-label="Download lesson video"
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
              >
                {exportingVideo ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                <span className="hidden sm:inline">{exportingVideo ? `${exportPct}%` : '.webm'}</span>
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label="Fullscreen"
                className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <Maximize2 size={14} />
              </button>
            </div>
            <div className="h-0.5 bg-white/10">
              <div className="h-full bg-amber-400 transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>

          {/* Lesson Intro + Transcript */}
          <div className="gt-card p-5 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {t('course.transcript')}
            </div>
            <p className={`text-sm leading-relaxed transition-colors ${playing && elapsed < effectiveDuration * 0.48 ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text)]'}`}>
              {lesson.intro[captionLang]}
            </p>
            <p className={`text-sm leading-relaxed transition-colors ${playing && elapsed >= effectiveDuration * 0.48 ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-secondary)]'}`}>
              {slide.caption[captionLang]}
            </p>
          </div>

          {/* Interactive Mini-Quiz Card (UZ / RU / EN) */}
          {quizList.length > 0 && (
            <div className="gt-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 text-sm font-bold text-[var(--text)]">
                  <HelpCircle size={16} className="text-amber-400" />
                  <span>
                    {locale === 'ru'
                      ? 'Мини-тест для закрепления'
                      : locale === 'en'
                      ? 'Quick Knowledge Check'
                      : 'Kichik test (bilimni tekshirish)'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300">
                    {quizCorrectCount}/{quizList.length}
                  </span>
                  <button
                    type="button"
                    onClick={resetLessonQuiz}
                    className="gt-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                  >
                    <RotateCcw size={11} />
                    <span>{locale === 'ru' ? 'Сброс' : locale === 'en' ? 'Retry' : 'Qayta'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {quizList.map((qItem, qIdx) => {
                  const chosen = quizAnswers[`${lesson.id}-${qIdx}`];
                  const answered = chosen !== undefined;
                  const isRight = chosen === qItem.answerIndex;
                  return (
                    <div key={`${lesson.id}-q-${qIdx}`} className="p-3.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] space-y-2.5">
                      <div className="text-xs sm:text-sm font-semibold text-[var(--text)]">
                        {qIdx + 1}. {qItem.q[locale]}
                      </div>
                      <div className="grid grid-cols-1 gap-2">
                        {qItem.options[locale].map((opt, optIdx) => {
                          const picked = chosen === optIdx;
                          const correctOpt = optIdx === qItem.answerIndex;
                          let cls = 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]';
                          if (answered && correctOpt) {
                            cls = 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300';
                          } else if (picked && !correctOpt) {
                            cls = 'border-rose-500/60 bg-rose-500/15 text-rose-300';
                          }
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => handleAnswerQuiz(qIdx, optIdx)}
                              className={`text-left px-3 py-2 rounded-[var(--radius-sm)] border text-xs font-medium transition-colors cursor-pointer ${cls}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {answered && (
                        <div className={`text-[11px] font-medium ${isRight ? 'text-emerald-300' : 'text-amber-300'}`}>
                          {isRight
                            ? locale === 'ru' ? '✓ Верно! ' : locale === 'en' ? '✓ Correct! ' : '✓ To‘g‘ri! '
                            : locale === 'ru' ? '✗ Попробуйте запомнить: ' : locale === 'en' ? '✗ Note: ' : '✗ Eslab qoling: '}
                          {qItem.explain[locale]}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Side: Practice Checklist + Navigation */}
        <div className="lg:col-span-4 space-y-4">
          <div className="gt-card p-5 space-y-3">
            <div className="text-sm font-semibold text-[var(--text)]">{t('course.checklist')}</div>
            <div className="space-y-2">
              {lesson.checklist[locale].map((item, idx) => {
                const key = `${lesson.id}-${idx}`;
                const checked = Boolean(checkedItems[key]);
                return (
                  <label
                    key={key}
                    className="flex items-start gap-2.5 p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] border border-[var(--border)] cursor-pointer hover:border-[var(--accent)]"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setCheckedItems((p) => ({ ...p, [key]: !p[key] }))}
                      className="mt-0.5 accent-[var(--accent)]"
                    />
                    <span className={`text-xs leading-snug ${checked ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]'}`}>
                      {item}
                    </span>
                  </label>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => markCompleted(lesson.id)}
              className={`w-full py-2.5 text-xs font-semibold rounded-[var(--radius-sm)] inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                isDone
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : 'gt-btn-primary'
              }`}
            >
              <CheckCircle2 size={15} />
              {isDone ? t('course.completed') : t('course.mark_done')}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={lesson.id <= 1}
              onClick={() => setActiveId((id) => Math.max(1, id - 1))}
              className="flex-1 gt-btn-secondary inline-flex items-center justify-center gap-1 py-2 text-xs disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft size={14} /> {t('course.prev')}
            </button>
            <button
              type="button"
              disabled={lesson.id >= ALL_LESSONS.length}
              onClick={() => setActiveId((id) => Math.min(ALL_LESSONS.length, id + 1))}
              className="flex-1 gt-btn-secondary inline-flex items-center justify-center gap-1 py-2 text-xs disabled:opacity-40 cursor-pointer"
            >
              {t('course.next')} <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
