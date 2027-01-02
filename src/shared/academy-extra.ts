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
};
