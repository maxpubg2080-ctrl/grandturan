import { Locale } from './i18n-core';

export interface ExtraLessonSlide {
  badge: Record<Locale, string>;
  heading: Record<Locale, string>;
  caption: Record<Locale, string>;
  bullets: Record<Locale, string[]>;
}

export interface ExtraLessonDef {
  id: number;
  day: number;
  durationSec: number;
  minutes: number;
  shortTitle: Record<Locale, string>;
  title: Record<Locale, string>;
  intro: Record<Locale, string>;
  checklist: Record<Locale, string[]>;
  slides: ExtraLessonSlide[];
}

export interface QuizQuestion {
  q: Record<Locale, string>;
  options: Record<Locale, string[]>;
  answerIndex: number;
  explain: Record<Locale, string>;
}

export const EXTRA_LESSONS: ExtraLessonDef[] = [
  {
    id: 12,
    day: 12,
    durationSec: 60,
    minutes: 3,
    shortTitle: { uz: 'GT AI & $10', ru: 'GT AI и $10', en: 'GT AI & $10' },
    title: {
      uz: 'GT AI yordamchisi va $10 oylik budjet',
      ru: 'Ассистент GT AI и бюджет $10/мес',
      en: 'GT AI Assistant & $10 Monthly Cap',
    },
    intro: {
      uz: 'GT AI sotuv xatlariga javob tavsiya qiladi, hisobot tuzadi va savdo qoidalarini tekshiradi. Tejamkor model va 14 kunlik kesh tufayli $10 limit bir oyga bemalol yetadi.',
      ru: 'GT AI помогает составлять ответы клиентам, сводки и проверять сделки. Благодаря экономичной модели и кэшу на 14 дней лимита $10 хватает на весь месяц.',
      en: 'GT AI drafts client replies, summarizes deals, and scores messages. With a cost-efficient model and 14-day caching, the $10 cap lasts the entire month.',
    },
    checklist: {
      uz: ['Sozlamalar → AI bo‘limida qoldiq budjetni ko‘ring', 'Suhbatlar ichida AI javob taklifini sinab ko‘ring', '80% ogohlantirish chegarasini esda tuting'],
      ru: ['Проверьте остаток бюджета в Настройки → AI', 'Попробуйте подсказку ответа AI в Чатах', 'Запомните порог предупреждения 80%'],
      en: ['Check remaining AI balance in Settings → AI', 'Try an AI reply suggestion inside Chats', 'Remember the 80% usage warning alert'],
    },
    slides: [
      {
        badge: { uz: '01 · GT AI IMKONIYATLARI', ru: '01 · ВОЗМОЖНОСТИ GT AI', en: '01 · GT AI FEATURES' },
        heading: {
          uz: 'Tezkor yordam va sotuv tahlili',
          ru: 'Быстрая помощь и анализ продаж',
          en: 'Instant drafts & sales analysis',
        },
        caption: {
          uz: 'Pastki o‘ngdagi GT AI tugmasi orqali savol bering, mijozga javob tayyorlang yoki xabar sifatini baholang.',
          ru: 'Нажмите GT AI справа снизу, чтобы задать вопрос, подготовить ответ клиенту или оценить переписку.',
          en: 'Click GT AI at bottom-right to ask questions, draft client replies, or score outgoing messages.',
        },
        bullets: {
          uz: ['Mijozlarga tayyor javob variantlari', 'Sotuv xabarlarini 100 ballik baholash', 'Tezkor savdo va qarz xulosasi'],
          ru: ['Готовые варианты ответов клиентам', 'Оценка сообщений по 100-балльной шкале', 'Быстрые сводки по сделкам и долгам'],
          en: ['Ready-to-send reply options', '100-point message quality scoring', 'Fast deal & debt summaries'],
        },
      },
      {
        badge: { uz: '02 · $10 HIMOYA LIMITI', ru: '02 · ЛИМИТ $10/МЕС', en: '02 · $10 BUDGET CAP' },
        heading: {
          uz: '$10 limit — 1 oyga bemalol yetadi',
          ru: 'Лимит $10 — хватает на весь месяц',
          en: 'Hard $10 cap built to last',
        },
        caption: {
          uz: 'Takroriy savollar 14 kun keshdan olinadi, standart so‘rovlar esa eng arzon Flash / Flash-Lite modeli bilan ishlaydi.',
          ru: 'Повторные запросы берутся из кэша на 14 дней, а стандартные задачи выполняет экономичная модель Flash / Flash-Lite.',
          en: 'Repeated questions hit the 14-day cache, and standard requests run on the ultra-efficient Flash / Flash-Lite model.',
        },
        bullets: {
          uz: ['14 kunlik aqlli kesh', 'Qoldiq va taxminiy so‘rovlar soni', '80% sarfda avtomatik ogohlantirish'],
          ru: ['Умный кэш на 14 дней', 'Показ остатка и числа запросов', 'Предупреждение при расходе 80%'],
          en: ['14-day smart response cache', 'Live balance & estimated requests left', 'Automatic 80% usage warning'],
        },
      },
    ],
  },
  {
    id: 13,
    day: 13,
    durationSec: 60,
    minutes: 3,
    shortTitle: { uz: 'TG 1:1 & Bot', ru: 'TG 1:1 и Бот', en: 'TG 1:1 & Bot' },
    title: {
      uz: 'Telegram 1:1 chat va Bot sinxronizatsiyasi',
      ru: 'Telegram-чат 1:1 и синхронизация бота',
      en: 'Telegram 1:1 Chat & Bot Sync',
    },
    intro: {
      uz: 'CRM dagi Telegram chat haqiqiy Telegram hisobingiz bilan birga-bir ishlaydi: stikerlar, GIF, yumaloq video, o‘qilganlik belgilari va telefoningizdan yozilgan xabarlar ham ko‘rinadi.',
      ru: 'Telegram-чат в CRM работает один-в-один с вашим аккаунтом: стикеры, GIF, видеосообщения, галочки прочтения и сообщения с телефона синхронизируются автоматически.',
      en: 'CRM Telegram mirrors your real account 1:1 — stickers, GIFs, round video notes, read ticks, and messages sent from your phone stay completely synced.',
    },
    checklist: {
      uz: ['Suhbatlar bo‘limida «Hammasi / O‘qilmagan» filtrini sinang', 'Botda /menu tugmalar menyusini ochib ko‘ring', 'Telegramda o‘qilgan chatlar CRM da ham 0 bo‘lishini tekshiring'],
      ru: ['Проверьте фильтры «Все / Непрочитанные» в Чатах', 'Откройте меню кнопок /menu в боте', 'Убедитесь, что прочитанные чаты показывают 0'],
      en: ['Try the All / Unread folder tabs in Chats', 'Open /menu quick buttons inside the bot', 'Confirm chats read in Telegram clear to 0'],
    },
    slides: [
      {
        badge: { uz: '01 · HAQIQIY MEDIA', ru: '01 · ЖИВОЕ МЕДИА', en: '01 · RICH MEDIA' },
        heading: {
          uz: 'Stiker, GIF va video xabarlar to‘liq ko‘rinadi',
          ru: 'Стикеры, GIF и кружки без коробок',
          en: 'Transparent stickers, GIFs & video notes',
        },
        caption: {
          uz: 'Stikerlar ko‘k fayl qutisiz shaffof holda chiqadi, GIF lar o‘zi aylanadi, qo‘ng‘iroqlar va ikki galochka real vaqtda yangilanadi.',
          ru: 'Стикеры отображаются без рамок файла, GIF проигрываются автоматически, звонки и двойные галочки обновляются мгновенно.',
          en: 'Stickers render transparently without download boxes, GIFs autoplay seamlessly, and read receipts update live.',
        },
        bullets: {
          uz: ['Shaffof stikerlar va jonli GIF', 'Sana ajratgichlari (Bugun / Kecha)', 'Soxta o‘qilmagan belgisi avtomatik 0'],
          ru: ['Прозрачные стикеры и живые GIF', 'Разделители дат (Сегодня / Вчера)', 'Сброс ложных непрочитанных на 0'],
          en: ['Transparent stickers & looping GIFs', 'Floating date pills (Today / Yesterday)', 'Phantom unread counts reset to 0'],
        },
      },
      {
        badge: { uz: '02 · MAXFIYLIK', ru: '02 · ПРИВАТНОСТЬ', en: '02 · PRIVACY' },
        heading: {
          uz: 'Har kim faqat o‘z Telegramini ko‘radi',
          ru: 'Каждый видит только свой Telegram',
          en: 'Strict personal chat isolation',
        },
        caption: {
          uz: 'Xodimlar ham, boshliqlar ham boshqa odamning shaxsiy Telegram yozishmalarini ko‘ra olmaydi. Bot orqali esa savdo va vazifalar tez kiritiladi.',
          ru: 'Ни сотрудники, ни руководители не видят чужие личные переписки. Через бота сделки и задачи вводятся за секунды.',
          en: 'Personal Telegram threads stay strictly private per user while the bot logs deals and tasks in seconds.',
        },
        bullets: {
          uz: ['/menu — qulay tugmalar paneli', '/qidir va /qarzlar — 1 soniyada', '/vazifa — Telegramdan eslatma'],
          ru: ['/menu — удобная панель кнопок', '/qidir и /qarzlar — за 1 секунду', '/vazifa — задача из Telegram'],
          en: ['/menu — 1-tap quick buttons', '/qidir & /qarzlar — instant lookup', '/vazifa — create tasks from Telegram'],
        },
      },
    ],
  },
  {
    id: 14,
    day: 14,
    durationSec: 60,
    minutes: 3,
    shortTitle: { uz: 'Ajratish & Diff', ru: 'Изоляция и Diff', en: 'Isolation & Diff' },
    title: {
      uz: 'Kompaniyalar ajratish va tahrir tarixi',
      ru: 'Изоляция компаний и история правок',
      en: 'Multi-Company Isolation & Edit Diffs',
    },
    intro: {
      uz: 'Har bir kompaniya to‘liq alohida ishlaydi va yangi savdo raqami har doim #1 dan boshlanadi. Xodim savdo yoki rasxodni tahrir qilsa, boshliq avvalgi va yangi qiymatni aniq ko‘radi.',
      ru: 'Каждая компания полностью изолирована, а нумерация сделок всегда начинается с #1. При правке сделки или расхода руководитель видит сравнение «было → стало».',
      en: 'Every agency is completely isolated with deal numbering starting fresh at #1. When staff edit deals or expenses, bosses see an exact Before → After diff.',
    },
    checklist: {
      uz: ['Savdolarda har bir kompaniya #1 dan boshlanishini ko‘ring', 'Tahrirlangan (N) belgisini bosib avvalgi → yangi ni oching', '«Faqat tahrirlanganlar» filtridan foydalaning'],
      ru: ['Проверьте нумерацию сделок с #1 для каждой фирмы', 'Нажмите «Изменено (N)» для сравнения было → стало', 'Используйте фильтр «Только изменённые»'],
      en: ['Verify deals start at #1 per company', 'Click Edited (N) badge to expand Before → After', 'Use the Edited Only filter chip'],
    },
    slides: [
      {
        badge: { uz: '01 · 100% AJRATISH', ru: '01 · 100% ИЗОЛЯЦИЯ', en: '01 · 100% ISOLATION' },
        heading: {
          uz: '2 ta kompaniya — 0 aralashuv',
          ru: '2 компании — 0 пересечений',
          en: 'Separate companies, zero leakage',
        },
        caption: {
          uz: '1-boshliq faqat o‘zi va o‘z xodimlarini ko‘radi. 2-boshliq va Ega ma’lumotlari unga mutlaqo ko‘rinmaydi.',
          ru: 'Руководитель 1 видит только себя и своих сотрудников. Данные второй фирмы и владельца полностью скрыты.',
          en: 'Boss 1 sees only Boss 1 and Firm 1 staff. Firm 2 and Owner personal records are completely invisible.',
        },
        bullets: {
          uz: ['Har bir firmada #1, #2, #3 raqamlash', 'Hisobotlarda firma kesimi aniq', 'Eganing O‘zimniki bo‘limi alohida'],
          ru: ['Нумерация #1, #2, #3 в каждой фирме', 'Выбор фирмы прямо в Отчётах', 'Личный раздел владельца отдельно'],
          en: ['Independent #1, #2, #3 numbering', 'Company filter directly in Reports', 'Dedicated Owner personal view'],
        },
      },
      {
        badge: { uz: '02 · AVVALGI → YANGI', ru: '02 · БЫЛО → СТАЛО', en: '02 · BEFORE → AFTER' },
        heading: {
          uz: 'Savdo va rasxod tahrirlari nazoratda',
          ru: 'Все правки сделок и расходов видны',
          en: 'Transparent deal & expense edits',
        },
        caption: {
          uz: 'Xodim summa yoki izohni o‘zgartirsa, tizim eski qiymatni avtomatik saqlab, boshliqqa sariq Tahrirlangan belgisini chiqaradi.',
          ru: 'Если сотрудник меняет сумму или комментарий, система сохраняет старое значение и показывает руководителю метку «Изменено».',
          en: 'Whenever staff change a price or note, the previous snapshot is saved and flagged with an amber Edited badge.',
        },
        bullets: {
          uz: ['Brutto va Netto farqi bir bosishda', 'Rasxodlarda ham to‘liq diff mavjud', 'Faqat tahrirlanganlar tezkor filtri'],
          ru: ['Разница Брутто и Нетто в 1 клик', 'Полный diff также и в Расходах', 'Быстрый фильтр «Только изменённые»'],
          en: ['One-click Brutto & Netto comparison', 'Full diff tracking inside Expenses too', 'Quick Edited Only filter chip'],
        },
      },
    ],
  },
  {
    id: 15,
    day: 15,
    durationSec: 58,
    minutes: 2,
    shortTitle: { uz: 'Fon & Tozalash', ru: 'Фон и Очистка', en: 'Scenes & Cleanup' },
    title: {
      uz: 'Jonli fonlar, ovozlar va xavfsiz tozalash',
      ru: 'Живые фоны, звуки и безопасная очистка',
      en: 'Live Scenes, Sound & Safe Cleanup',
    },
    intro: {
      uz: 'Ish muhitingizni didingizga moslang: suv, yulduz, fazo, chaqmoq va avia fonlari jonli qimirlaydi, har birining o‘ziga xos ovozi bor. Eski ortiqcha qoldiq yozuvlarni esa Sozlamalar → Tozalash orqali xavfsiz o‘chirasiz.',
      ru: 'Настройте рабочее пространство под себя: вода, звёзды, космос, гроза и авиа-фоны живут и движутся с уникальным звуком. Устаревшие записи очищаются в Настройки → Очистка.',
      en: 'Personalize your workspace with animated water, stars, space, storm, and aviation scenes paired with distinct ambient audio, plus safe stale-data cleanup.',
    },
    checklist: {
      uz: ['Yuqori panelda Ovozsiz / Ovozli tugmasini sinab ko‘ring', 'Sozlamalar → Dizayn da suv yoki fazo fonini tanlang', 'Sozlamalar → Tozalash dagi raqamlarni ko‘zdan kechiring'],
      ru: ['Проверьте кнопку звука в верхней панели', 'Выберите живой фон в Настройки → Дизайн', 'Откройте предпросмотр в Настройки → Очистка'],
      en: ['Try the Mute / Sound toggle in the top bar', 'Pick a live water or space scene in Design', 'Preview stale counts inside Settings → Cleanup'],
    },
    slides: [
      {
        badge: { uz: '01 · JONLI ATMOSFERA', ru: '01 · ЖИВАЯ АТМОСФЕРА', en: '01 · LIVE ATMOSPHERE' },
        heading: {
          uz: 'Har bir fonning o‘z harakati va ovozi bor',
          ru: 'У каждого фона своё движение и звук',
          en: 'Every scene moves & sounds unique',
        },
        caption: {
          uz: 'Chaqmoqda momaqaldiroq, yomg‘irda tomchi, dengizda to‘lqin, o‘rmonda qushlar, tunda chigirtka, fazoda kosmik ovoz eshitiladi.',
          ru: 'В грозе — гром, в дожде — капли, у моря — волны, в лесу — птицы, ночью — сверчки, в космосе — эмбиент.',
          en: 'Hear thunder in storms, droplets in rain, rolling surf at sea, songbirds in forests, crickets at night, and cosmic pads in space.',
        },
        bullets: {
          uz: ['Qimirlab turadigan suv va yulduzlar', 'Istalgan payt 1 bosishda ovozsiz', '45% qulay standart balandlik'],
          ru: ['Живая вода, облака и звёзды', 'Мгновенное отключение звука', 'Комфортная громкость 45% по умолчанию'],
          en: ['Animated water, clouds & stars', 'Instant 1-click mute toggle', 'Comfortable 45% default volume'],
        },
      },
      {
        badge: { uz: '02 · XAVFSIZ TOZALASH', ru: '02 · БЕЗОПАСНАЯ ОЧИСТКА', en: '02 · SAFE CLEANUP' },
        heading: {
          uz: 'Faol savdolarga umuman tegilmaydi',
          ru: 'Активные сделки не затрагиваются',
          en: 'Active deals are never touched',
        },
        caption: {
          uz: 'Tozalash bo‘limi faqat eskirgan soxta o‘qilmagan belgilar, bajarilgan eski vazifalar, yuborilgan eslatmalar va eski loglarni tozalaydi.',
          ru: 'Очистка удаляет только ложные непрочитанные, старые выполненные задачи, отправленные напоминания и архив логов.',
          en: 'Cleanup only removes phantom unread flags, old completed tasks, sent reminders, and aged audit logs.',
        },
        bullets: {
          uz: ['Oldindan nechta yozuvligi ko‘rinadi', 'Tasdiqlash oynasi bilan himoyalangan', 'Faqat Boshliq va Ega ruxsatiga ega'],
          ru: ['Предпросмотр количества записей', 'Защита окном подтверждения', 'Доступно только руководителю и владельцу'],
          en: ['Live preview count before cleanup', 'Protected by confirmation modal', 'Restricted to Boss & Owner roles'],
        },
      },
    ],
  },
];

export const LESSON_QUIZZES: Record<number, QuizQuestion[]> = {
  1: [
    {
      q: { uz: 'CRM ning asosiy vazifasi nima?', ru: 'Главная задача CRM?', en: 'What is the main purpose of a CRM?' },
      options: {
        uz: ['Faqat rasm saqlash', 'Mijozlar, bitimlar va to‘lovlarni bir joyda boshqarish', 'Telefon qo‘ng‘irog‘ini o‘chirish'],
        ru: ['Только хранение фото', 'Управление клиентами, сделками и оплатами в одном месте', 'Отключение звонков'],
        en: ['Only storing images', 'Managing clients, deals & payments in one place', 'Disabling phone calls'],
      },
      answerIndex: 1,
      explain: {
        uz: 'CRM barcha mijoz tarixi, bitim va kassani bir tizimda saqlaydi.',
        ru: 'CRM хранит всю историю клиента, сделки и кассу в одной системе.',
        en: 'A CRM unifies client history, active deals, and cash flow.',
      },
    },
    {
      q: { uz: 'Til va Kun/Tun/Fazo rejimi qayerdan almashadi?', ru: 'Где переключаются язык и тема?', en: 'Where do you switch language and theme?' },
      options: {
        uz: ['Yuqori paneldan', 'Faqat serverdan', 'Excel faylidan'],
        ru: ['В верхней панели', 'Только на сервере', 'В Excel-файле'],
        en: ['In the top toolbar', 'Only on the server', 'Inside an Excel file'],
      },
      answerIndex: 0,
      explain: {
        uz: 'Yuqori o‘ng panelda UZ/RU/EN, Kun/Tun/Fazo va ovoz tugmasi bor.',
        ru: 'Справа сверху доступны UZ/RU/EN, День/Ночь/Космос и кнопка звука.',
        en: 'UZ/RU/EN, Day/Night/Cosmos, and ambient sound sit in the top bar.',
      },
    },
  ],
  2: [
    {
      q: { uz: 'Voronka gigiyenasi nimani ko‘rsatadi?', ru: 'Что показывает гигиена воронки?', en: 'What does pipeline hygiene flag?' },
      options: {
        uz: ['Ob-havo ma’lumotini', 'Harakatsiz va keyingi qadami yo‘q bitimlarni', 'Faqat tug‘ilgan kunlarni'],
        ru: ['Прогноз погоды', 'Зависшие сделки без следующего шага', 'Только дни рождения'],
        en: ['Weather forecasts', 'Stale deals missing next steps', 'Only birthdays'],
      },
      answerIndex: 1,
      explain: {
        uz: 'Gigiyena yordamida birorta faol mijoz e’tiborsiz qolib ketmaydi.',
        ru: 'Гигиена не даёт активным сделкам потеряться.',
        en: 'Pipeline hygiene prevents active deals from stalling.',
      },
    },
  ],
  3: [
    {
      q: { uz: 'Mijoz portalida qaysi narx yashiriladi?', ru: 'Какая цена скрыта в клиентском портале?', en: 'Which price is hidden in the client portal?' },
      options: {
        uz: ['Brutto narx', 'Netto (tannarx)', 'Yo‘lovchi soni'],
        ru: ['Брутто цена', 'Нетто (себестоимость)', 'Количество туристов'],
        en: ['Brutto price', 'Netto (cost price)', 'Passenger count'],
      },
      answerIndex: 1,
      explain: {
        uz: 'Tannarx (netto) va foyda mijozga mutlaqo ko‘rsatilmaydi.',
        ru: 'Себестоимость (нетто) и прибыль клиенту никогда не видны.',
        en: 'Internal netto cost and profit margin are never shown to clients.',
      },
    },
  ],
  4: [
    {
      q: { uz: 'Telegram botda qaysi buyruq tezkor tugmalar menyusini ochadi?', ru: 'Какая команда открывает меню кнопок бота?', en: 'Which bot command opens quick buttons?' },
      options: { uz: ['/menu', '/delete', '/reset'], ru: ['/menu', '/delete', '/reset'], en: ['/menu', '/delete', '/reset'] },
      answerIndex: 0,
      explain: {
        uz: '/menu orqali /bugun, /qarzlar, /qidir va /vazifa ga 1 bosishda o‘tasiz.',
        ru: 'Через /menu доступен быстрый переход к сводке, долгам и задачам.',
        en: '/menu gives 1-tap access to summary, debts, search, and tasks.',
      },
    },
  ],
  5: [
    {
      q: { uz: 'Mijoz kartochkasida nima saqlash muhim?', ru: 'Что важно хранить в карточке клиента?', en: 'What key detail helps trigger automated greetings?' },
      options: { uz: ['Tug‘ilgan kun va hujjatlar', 'Hech narsa', 'Faqat taxallus'], ru: ['Дату рождения и документы', 'Ничего', 'Только ник'], en: ['Birthday & documents', 'Nothing', 'Only a nickname'] },
      answerIndex: 0,
      explain: {
        uz: 'Tug‘ilgan kun asosida avtomatik tabrik eslatmalari ishlaydi.',
        ru: 'По дате рождения срабатывают автоматические поздравления.',
        en: 'Birthdays power automated congratulation reminders.',
      },
    },
  ],
  6: [
    {
      q: { uz: 'PDF va OCR nima uchun qulay?', ru: 'Зачем нужен OCR для документов?', en: 'Why is OCR useful?' },
      options: { uz: ['Pasportdan ma’lumotni tez o‘qish uchun', 'Rasmni o‘chirish uchun', 'Musiqa qo‘yish uchun'], ru: ['Для быстрого чтения данных из паспорта', 'Для удаления фото', 'Для музыки'], en: ['To extract passport fields quickly', 'To delete photos', 'To play music'] },
      answerIndex: 0,
      explain: {
        uz: 'OCR qo‘lda yozish vaqtini va xatolarni kamaytiradi.',
        ru: 'OCR ускоряет ввод и снижает число ошибок.',
        en: 'OCR cuts manual typing time and reduces errors.',
      },
    },
  ],
  7: [
    {
      q: { uz: 'Suhbatlar bo‘limida qaysi chatlar ko‘rinadi?', ru: 'Какие чаты видны в разделе Чаты?', en: 'Which chats appear inside Inbox?' },
      options: { uz: ['Barcha xodimlarniki aralash', 'Faqat o‘zingizning shaxsiy hisobingizdagi chatlar', 'Faqat guruhlar'], ru: ['Все подряд вперемешку', 'Только ваши личные диалоги', 'Только группы'], en: ['Everyone mixed together', 'Strictly your own linked chats', 'Only groups'] },
      answerIndex: 1,
      explain: {
        uz: 'Maxfiylik uchun har bir foydalanuvchi faqat o‘z Telegram chatlarini ko‘radi.',
        ru: 'Для приватности каждый видит только свои переписки.',
        en: 'For privacy, every account sees only its own linked dialogs.',
      },
    },
  ],
  8: [
    {
      q: { uz: 'Kun yakunida nima tekshirilishi kerak?', ru: 'Что стоит проверить в конце дня?', en: 'What should you check at day close?' },
      options: { uz: ['Kechikkan vazifalar va qarzdorlar', 'Faqat fon rangini', 'Hech narsani'], ru: ['Просроченные задачи и долги', 'Только цвет фона', 'Ничего'], en: ['Overdue tasks & unpaid debts', 'Only background color', 'Nothing'] },
      answerIndex: 0,
      explain: {
        uz: 'Kun yakunidagi tekshiruv ertangi savdo va to‘lovlarni tartibga soladi.',
        ru: 'Вечерняя проверка держит продажи и оплаты под контролем.',
        en: 'A quick daily close keeps tomorrow’s follow-ups clean.',
      },
    },
  ],
  9: [
    {
      q: { uz: 'Kassa va Rasxod o‘rtasidagi farq nimada?', ru: 'В чём смысл учёта расходов?', en: 'Why track expenses alongside cash?' },
      options: { uz: ['Sof foydani aniq ko‘rish uchun', 'Chiroyli ko‘rinish uchun', 'Foydasiz'], ru: ['Чтобы точно знать чистую прибыль', 'Для красоты', 'Бесполезно'], en: ['To measure true net profit', 'Just decoration', 'No reason'] },
      answerIndex: 0,
      explain: {
        uz: 'Rasxodlar kiritilganda real sof foyda to‘g‘ri hisoblanadi.',
        ru: 'Учёт расходов показывает реальную чистую прибыль.',
        en: 'Tracking expenses reveals the real bottom-line profit.',
      },
    },
  ],
  10: [
    {
      q: { uz: 'Boshliq va xodim ruxsatlari qanday farqlanadi?', ru: 'Как различаются права руководителя и сотрудника?', en: 'How do boss and staff permissions differ?' },
      options: { uz: ['Farqi yo‘q', 'Xodim faqat o‘zinikini, boshliq esa o‘z firmasidagi xodimlarnikini ko‘radi', 'Hammasi hammaga ko‘rinadi'], ru: ['Нет разницы', 'Сотрудник видит только своё, руководитель — свою фирму', 'Все видят всё'], en: ['No difference', 'Staff see own records; boss sees own firm team', 'Everyone sees everything'] },
      answerIndex: 1,
      explain: {
        uz: 'Ma’lumotlar rol va firma bo‘yicha qat’iy ajratilgan.',
        ru: 'Данные строго разделены по ролям и компаниям.',
        en: 'Data access is strictly scoped by role and company.',
      },
    },
  ],
  11: [
    {
      q: { uz: 'Hisobotlarda «Barchasi» davri nimani anglatadi?', ru: 'Что означает период «Все» в отчётах?', en: 'What does the All period mean in Reports?' },
      options: { uz: ['Faqat bugungi savdolar', 'Barcha sanalardagi jamlangan savdolar', 'Faqat qarzlar'], ru: ['Только сегодня', 'Сумму сделок за все даты', 'Только долги'], en: ['Only today', 'Cumulative deals across all dates', 'Only debts'] },
      answerIndex: 1,
      explain: {
        uz: 'Shuning uchun 1 kunlik Savdolar jadvalidan ko‘ra «Barchasi» summasi kattaroq chiqadi.',
        ru: 'Поэтому сумма за «Все» может превышать один день в Сделках.',
        en: 'That is why All-time totals exceed a single-day Deals filter.',
      },
    },
  ],
  12: [
    {
      q: { uz: 'Nega $10 oylik AI budjet bir oyga yetadi?', ru: 'Почему бюджета $10 хватает на месяц?', en: 'Why does the $10 AI budget last all month?' },
      options: { uz: ['Tejamkor Flash/Flash-Lite modeli va 14 kunlik kesh tufayli', 'AI umuman ishlamagani uchun', 'Cheksiz kredit bo‘lgani uchun'], ru: ['Экономичная модель и кэш на 14 дней', 'AI выключен', 'Безлимитный кредит'], en: ['Efficient Flash/Flash-Lite + 14-day cache', 'AI is disabled', 'Unlimited free credits'] },
      answerIndex: 0,
      explain: {
        uz: 'Takroriy so‘rovlar keshdan olinadi va oylik limit qat’iy $10 da himoyalangan.',
        ru: 'Повторы кэшируются на 14 дней, а расход жёстко ограничен $10.',
        en: 'Caching avoids duplicate tokens and the $10 monthly cap protects spend.',
      },
    },
    {
      q: { uz: 'Budjet necha foizga yetganda ogohlantirish chiqadi?', ru: 'На каком проценте приходит предупреждение?', en: 'At what usage percent does a warning appear?' },
      options: { uz: ['80%', '5%', '20%'], ru: ['80%', '5%', '20%'], en: ['80%', '5%', '20%'] },
      answerIndex: 0,
      explain: {
        uz: '80% ($8.00) sarflanganda Sozlamalar → AI da ogohlantirish ko‘rsatiladi.',
        ru: 'При 80% ($8.00) в Настройки → AI появляется предупреждение.',
        en: 'At 80% ($8.00), Settings → AI displays a budget warning.',
      },
    },
  ],
  13: [
    {
      q: { uz: 'Haqiqiy Telegram’da o‘qilgan chat CRM da qanday ko‘rinadi?', ru: 'Как отображается чат, прочитанный в Telegram?', en: 'What happens when you read a chat in Telegram?' },
      options: { uz: ['21 ta o‘qilmagan qolib ketadi', 'Sinxronizatsiyada 0 ga tushadi', 'Chat o‘chib ketadi'], ru: ['Остаётся 21', 'Сбрасывается на 0 при синхронизации', 'Чат удаляется'], en: ['Stays stuck at 21', 'Resets to 0 on sync', 'Chat is deleted'] },
      answerIndex: 1,
      explain: {
        uz: 'Sinxronizatsiya Telegram bilan haqiqiy o‘qilmagan sonini tenglashtiradi.',
        ru: 'Синхронизация выравнивает счётчик с реальным Telegram.',
        en: 'Sync mirrors real Telegram unread counts directly.',
      },
    },
  ],
  14: [
    {
      q: { uz: 'Yangi kompaniya birinchi savdosini kiritganda raqami nechidan boshlanadi?', ru: 'С какого номера начинается первая сделка новой фирмы?', en: 'What number does a new firm’s first deal get?' },
      options: { uz: ['#1 dan', '#5 dan', '#19 dan'], ru: ['С #1', 'С #5', 'С #19'], en: ['Starts at #1', 'Starts at #5', 'Starts at #19'] },
      answerIndex: 0,
      explain: {
        uz: 'Har bir kompaniyaning savdo raqami mustaqil ravishda #1 dan boshlanadi.',
        ru: 'Каждая компания получает собственную нумерацию с #1.',
        en: 'Each company uses its own independent #1, #2, #3 sequence.',
      },
    },
    {
      q: { uz: 'Xodim savdo yoki rasxodni tahrir qilsa boshliq nimani ko‘radi?', ru: 'Что видит руководитель при правке сделки или расхода?', en: 'What does a boss see when staff edit a deal or expense?' },
      options: { uz: ['Hech narsani', '«Tahrirlangan» belgisi va avvalgi → yangi solishtirmasini', 'Faqat yangi sanani'], ru: ['Ничего', 'Метку «Изменено» и сравнение было → стало', 'Только дату'], en: ['Nothing', 'Edited badge & Before → After diff', 'Only the date'] },
      answerIndex: 1,
      explain: {
        uz: 'Oldingi summa va izoh avtomatik saqlanadi, shuning uchun o‘zgarishlar shaffof.',
        ru: 'Старое значение сохраняется автоматически для полного контроля.',
        en: 'Previous values are snapshotted automatically for audit clarity.',
      },
    },
  ],
  15: [
    {
      q: { uz: 'Sozlamalar → Tozalash faol savdolarni o‘chiradimi?', ru: 'Удаляет ли Очистка активные сделки?', en: 'Does Settings → Cleanup delete active deals?' },
      options: { uz: ['Ha, hammasini', 'Yo‘q, faqat eskirgan qoldiq yozuvlarni', 'Faqat mijozlarni'], ru: ['Да, все', 'Нет, только устаревшие остатки', 'Только клиентов'], en: ['Yes, everything', 'No, only stale leftover entries', 'Only clients'] },
      answerIndex: 1,
      explain: {
        uz: 'Faol savdolar, mijozlar va rasxodlarga umuman tegilmaydi.',
        ru: 'Активные сделки, клиенты и расходы полностью защищены.',
        en: 'Active deals, clients, and expenses are never modified.',
      },
    },
  ],
};
