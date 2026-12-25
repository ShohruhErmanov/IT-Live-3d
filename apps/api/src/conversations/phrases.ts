import type {
  AgeBand,
  InterestTag,
  Locale,
  PublicCourse,
  ReceptionistSettings,
  VisitorNeeds,
} from '@itla/shared-types';

/**
 * Fixed sentences of the receptionist. They state nothing about the academy that is not certain: offers, prices and
 * dates only ever come from the database.
 */
export const PHRASES = {
  uz: {
    greeting:
      "Assalomu alaykum! IT LIVE Academy markaziga xush kelibsiz. Men markazimizning virtual administratoriman. Sizga kurslarimiz, dars jarayonlari va o'quv xonalarimiz haqida batafsil ma'lumot beraman. Sizni qaysi yo'nalish qiziqtiradi?",
    hello: 'Assalomu alaykum! Sizga qanday yordam bera olaman?',
    goodbye: "Tashrifingiz uchun rahmat! Savolingiz bo'lsa, istalgan vaqtda yozing.",
    identity:
      "Men odam emasman: IT LIVE akademiyasining virtual administratoriman, ya'ni kompyuter dasturiman. Tasdiqlangan ma'lumotlar asosida javob beraman, qolganida sizni haqiqiy administrator bilan bog'layman.",
    unknown:
      "Bu ma'lumotni hozir tasdiqlay olmayman. Sizga administratorimiz aniq ma'lumot berishi mumkin. So'rov qoldirsangiz, siz bilan bog'lanishadi.",
    noPromise:
      "Ishga joylashish yoki daromad haqida va'da bera olmayman. Bu borada akademiyaning rasmiy ma'lumotini administratorimiz aytadi, so'rov qoldirishingiz mumkin.",
    human: "Albatta. Ismingiz va aloqa ma'lumotingizni qoldiring, administrator siz bilan bog'lanadi.",
    tour: "Sizga akademiyani ko'rsataman: kirish, reception, xonalar va koworking. Tugmani bossangiz, birga yuramiz. Istalgan payt to'xtatishingiz mumkin.",
    endTour: "Sayohatni tugatdim. Endi o'zingiz erkin yurishingiz yoki savol berishingiz mumkin.",
    back: 'Tugmani bossangiz, reception oldiga qaytamiz.',
    room: 'Xohlasangiz, u yerga olib boraman.',
    moreAboutRoom: "Xona haqida batafsil ma'lumotni akademiya administratoridan bilib olishingiz mumkin.",
    noSuchRoom: (rooms: string) =>
      `3D akademiyada bunday nomli xona yo'q. Ko'rsata oladigan joylarim: ${rooms}. Xohlasangiz, hammasini birga aylanib chiqamiz.`,
    booking:
      "Sinov darsi uchun so'rov qoldirishingiz mumkin. Ism va telefon yoki email yetarli, farzandingizning ismi kerak emas. Bu hali band qilingan dars emas: vaqtni administrator siz bilan kelishadi.",
    noCourses:
      "Hozircha e'lon qilingan kurslar ro'yxati yo'q. Aniq ma'lumotni administrator beradi. So'rov qoldirsangiz, siz bilan bog'lanishadi.",
    courseNotFound:
      "E'lon qilingan kurslar orasida bunday yo'nalishni topmadim. Uni administrator aniqlashtirib berishi kerak.",
    courses: (titles: string) => `E'lon qilingan kurslarimiz: ${titles}. Qaysi biri haqida batafsil aytay?`,
    priceUnknown: (title: string) => `"${title}" kursining narxi e'lon qilinmagan, uni administrator aytadi.`,
    price: (title: string, price: string) => `"${title}" kursining narxi: ${price}.`,
    scheduleUnknown: (title: string) => `"${title}" kursining jadvalini administrator aniqlashtirib beradi.`,
    schedule: (title: string, schedule: string) => `"${title}" kursi jadvali: ${schedule}`,
    whichCourse: (titles: string) => `Qaysi kurs haqida so'rayapsiz? E'lon qilinganlari: ${titles}.`,
    ask: {
      visitorType:
        "Yordam berishga harakat qilaman. Kursni farzandingiz uchun izlayapsizmi yoki o'zingiz uchunmi?",
      ageBand: "O'quvchi necha yoshda?",
      interests:
        "Uni ko'proq nima qiziqtiradi: dasturlash, saytlar, o'yinlar, dizayn, xavfsizlik yoki boshqa yo'nalishmi?",
      experience: 'Bu sohada tajribasi bormi?',
      schedulePreference: 'Qaysi kunlar qulay: ish kunlarimi yoki dam olish kunlarimi?',
    },
    recommended: (list: string) =>
      `Aytganlaringizga qarab quyidagilarni ko'rib chiqishni tavsiya qilaman:\n${list}\nYakuniy tanlovda administrator yordam beradi.`,
    nothingFits:
      "E'lon qilingan kurslar orasida aytganlaringizga aniq mosini topmadim. Administrator bilan maslahatlashganingiz ma'qul, so'rov qoldirishingiz mumkin.",
    reasonAge: "yoshi to'g'ri keladi",
    reasonInterest: 'qiziqishiga mos',
    reasonOpen: 'yoshga mosligini administrator tasdiqlaydi',
    limited: "Kursning batafsil tavsifini kartada ko'rishingiz mumkin.",
  },
  ru: {
    greeting:
      'Здравствуйте! Добро пожаловать в центр IT LIVE Academy. Я виртуальный администратор нашего центра. Подробно расскажу о курсах, о том, как проходят занятия, и об учебных кабинетах. Какое направление вас интересует?',
    hello: 'Здравствуйте! Чем могу помочь?',
    goodbye: 'Спасибо за визит! Если появятся вопросы, пишите в любое время.',
    identity:
      'Я не человек, а виртуальный администратор академии IT LIVE, то есть компьютерная программа. Отвечаю по подтверждённым данным, а в остальном помогу связаться с настоящим администратором.',
    unknown:
      'Сейчас я не могу подтвердить эту информацию. Точный ответ вам даст наш администратор. Оставьте заявку, и с вами свяжутся.',
    noPromise:
      'Я не могу обещать трудоустройство или доход. Официальную информацию академии об этом даст администратор, вы можете оставить заявку.',
    human: 'Конечно. Оставьте имя и контакт, и администратор свяжется с вами.',
    tour: 'Покажу вам академию: вход, ресепшн, комнаты и коворкинг. Нажмите кнопку, и пойдём вместе. Остановиться можно в любой момент.',
    endTour: 'Экскурсия завершена. Теперь можно свободно ходить или задать вопрос.',
    back: 'Нажмите кнопку, и мы вернёмся к ресепшн.',
    room: 'Если хотите, провожу вас туда.',
    moreAboutRoom: 'Подробнее о комнате расскажет администратор академии.',
    noSuchRoom: (rooms: string) =>
      `В 3D-академии нет комнаты с таким названием. Могу показать: ${rooms}. Если хотите, пройдём по всем вместе.`,
    booking:
      'Вы можете оставить заявку на пробный урок. Достаточно имени и телефона или email, имя ребёнка не нужно. Это ещё не запись: время с вами согласует администратор.',
    noCourses:
      'Список курсов пока не опубликован. Точную информацию даст администратор. Оставьте заявку, и с вами свяжутся.',
    courseNotFound: 'Среди опубликованных курсов такого направления нет. Это должен уточнить администратор.',
    courses: (titles: string) => `Наши опубликованные курсы: ${titles}. О каком рассказать подробнее?`,
    priceUnknown: (title: string) => `Цена курса «${title}» не опубликована, её сообщит администратор.`,
    price: (title: string, price: string) => `Цена курса «${title}»: ${price}.`,
    scheduleUnknown: (title: string) => `Расписание курса «${title}» уточнит администратор.`,
    schedule: (title: string, schedule: string) => `Расписание курса «${title}»: ${schedule}`,
    whichCourse: (titles: string) => `О каком курсе вы спрашиваете? Опубликованы: ${titles}.`,
    ask: {
      visitorType: 'Постараюсь помочь. Вы подбираете курс для ребёнка или для себя?',
      ageBand: 'Сколько лет ученику?',
      interests:
        'Что ему интереснее: программирование, сайты, игры, дизайн, безопасность или другое направление?',
      experience: 'Есть ли опыт в этой области?',
      schedulePreference: 'Какие дни удобнее: будни или выходные?',
    },
    recommended: (list: string) =>
      `Исходя из ваших ответов, советую посмотреть:\n${list}\nС окончательным выбором поможет администратор.`,
    nothingFits:
      'Среди опубликованных курсов точного совпадения нет. Лучше посоветоваться с администратором, вы можете оставить заявку.',
    reasonAge: 'подходит по возрасту',
    reasonInterest: 'совпадает с интересами',
    reasonOpen: 'подходит ли по возрасту, подтвердит администратор',
    limited: 'Подробное описание курса есть в карточке.',
  },
  en: {
    greeting:
      "Hello and welcome to IT LIVE Academy! I'm the academy's virtual receptionist. I'll gladly tell you all about our courses, how lessons work and our classrooms. Which direction interests you?",
    hello: 'Hello! How can I help you?',
    goodbye: 'Thank you for visiting! Write any time if you have a question.',
    identity:
      "I'm not a person. I'm the virtual receptionist of IT LIVE academy, a computer program. I answer from confirmed information, and for everything else I can put you in touch with a real administrator.",
    unknown:
      "I can't confirm that right now. Our administrator can give you exact information. Leave a request and they will contact you.",
    noPromise:
      "I can't promise a job or an income. An administrator can tell you what the academy officially offers; you can leave a request.",
    human: 'Of course. Leave your name and a contact, and an administrator will get back to you.',
    tour: "I'll show you the academy: the entrance, reception, the rooms and the co-working space. Press the button and we'll walk together. You can stop at any time.",
    endTour: 'The tour has ended. You can now walk around freely or ask a question.',
    back: "Press the button and we'll go back to reception.",
    room: 'I can take you there if you like.',
    moreAboutRoom: 'An administrator of the academy can tell you more about the room.',
    noSuchRoom: (rooms: string) =>
      `The 3D academy has no room with that name. I can show you: ${rooms}. If you like, we can walk through all of it together.`,
    booking:
      "You can leave a request for a trial lesson. A name and a phone number or e-mail are enough; your child's name is not needed. This is not a booking yet: an administrator will agree the time with you.",
    noCourses:
      'No course list has been published yet. An administrator can give you exact information. Leave a request and they will contact you.',
    courseNotFound:
      'I found no such direction among the published courses. An administrator needs to confirm it.',
    courses: (titles: string) =>
      `Our published courses: ${titles}. Which one would you like to hear more about?`,
    priceUnknown: (title: string) =>
      `The price of "${title}" is not published; an administrator will tell you.`,
    price: (title: string, price: string) => `The price of "${title}": ${price}.`,
    scheduleUnknown: (title: string) => `An administrator will confirm the schedule of "${title}".`,
    schedule: (title: string, schedule: string) => `Schedule of "${title}": ${schedule}`,
    whichCourse: (titles: string) => `Which course do you mean? Published: ${titles}.`,
    ask: {
      visitorType: "I'll try to help. Are you looking for a course for your child or for yourself?",
      ageBand: 'How old is the student?',
      interests:
        'What interests them most: programming, websites, games, design, security or something else?',
      experience: 'Do they have any experience in this field?',
      schedulePreference: 'Which days suit better: weekdays or weekends?',
    },
    recommended: (list: string) =>
      `Based on what you told me, I suggest looking at:\n${list}\nAn administrator will help you make the final choice.`,
    nothingFits:
      'None of the published courses is a clear match. It is best to talk to an administrator; you can leave a request.',
    reasonAge: 'the age fits',
    reasonInterest: 'matches the interests',
    reasonOpen: 'an administrator will confirm whether the age fits',
    limited: 'The course card has the full description.',
  },
} as const;

export const SUGGESTIONS = {
  uz: {
    about: "Akademiya haqida ma'lumot bering.",
    child: 'Farzandim uchun qaysi kurs mos?',
    courses: 'Qanday kurslar bor?',
    trial: 'Sinov darsiga yozilmoqchiman.',
    tour: "Akademiyani virtual ko'rsating.",
    human: "Administrator bilan bog'laning.",
  },
  ru: {
    about: 'Расскажите об академии.',
    child: 'Какой курс подойдёт моему ребёнку?',
    courses: 'Какие есть курсы?',
    trial: 'Хочу записаться на пробный урок.',
    tour: 'Покажите академию виртуально.',
    human: 'Свяжите меня с администратором.',
  },
  en: {
    about: 'Tell me about the academy.',
    child: 'Which course is right for my child?',
    courses: 'What courses do you have?',
    trial: 'I want to sign up for a trial lesson.',
    tour: 'Show me the academy virtually.',
    human: 'Put me in touch with an administrator.',
  },
} as const satisfies Record<Locale, Record<string, string>>;

const AGES: Record<AgeBand, string> = {
  'under-7': '6',
  '7-9': '8',
  '10-12': '11',
  '13-15': '14',
  '16-17': '16',
  '18-plus': '18+',
};

const INTERESTS: Record<Locale, Record<InterestTag, string>> = {
  uz: {
    programming: 'Dasturlash',
    websites: 'Saytlar',
    games: "O'yinlar",
    mobile: 'Mobil ilovalar',
    design: 'Dizayn',
    security: 'Kiberxavfsizlik',
    'data-ai': "Sun'iy intellekt",
    robotics: 'Robototexnika',
  },
  ru: {
    programming: 'Программирование',
    websites: 'Сайты',
    games: 'Игры',
    mobile: 'Мобильные приложения',
    design: 'Дизайн',
    security: 'Кибербезопасность',
    'data-ai': 'Искусственный интеллект',
    robotics: 'Робототехника',
  },
  en: {
    programming: 'Programming',
    websites: 'Websites',
    games: 'Games',
    mobile: 'Mobile apps',
    design: 'Design',
    security: 'Cybersecurity',
    'data-ai': 'Artificial intelligence',
    robotics: 'Robotics',
  },
};

/** Ready answers for a question of the needs assessment. Each one is understood by `readNeeds`. */
export function answerChoices(
  asked: keyof VisitorNeeds,
  locale: Locale,
  courses: readonly PublicCourse[],
): string[] {
  const pick = (uz: string[], ru: string[], en: string[]) => ({ uz, ru, en })[locale];
  switch (asked) {
    case 'visitorType':
      return pick(
        ['Farzandim uchun', "O'zim uchun"],
        ['Для ребёнка', 'Для себя'],
        ['For my child', 'For myself'],
      );
    case 'ageBand': {
      const unit = { uz: 'yosh', ru: 'лет', en: 'years' }[locale];
      return (['7-9', '10-12', '13-15', '16-17'] as const).map((band) => `${AGES[band]} ${unit}`);
    }
    case 'interests': {
      // Only directions that some published course really has.
      const offered = (Object.keys(INTERESTS.uz) as InterestTag[]).filter((tag) =>
        courses.some((c) => c.tags.includes(tag)),
      );
      return offered.slice(0, 4).map((tag) => INTERESTS[locale][tag]);
    }
    case 'experience':
      return pick(
        ["Tajribasi yo'q", 'Ozgina bor'],
        ['Опыта нет', 'Немного есть'],
        ['No experience', 'A little'],
      );
    case 'schedulePreference':
      return pick(['Ish kunlari', 'Dam olish kunlari'], ['Будни', 'Выходные'], ['Weekdays', 'Weekends']);
  }
}

const NUMBER_LOCALE: Record<Locale, string> = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' };

export function formatPrice(price: { amountMinor: number; currency: string }, locale: Locale): string {
  return new Intl.NumberFormat(NUMBER_LOCALE[locale], {
    style: 'currency',
    currency: price.currency,
    currencyDisplay: 'code',
    minimumFractionDigits: price.amountMinor % 100 === 0 ? 0 : 2,
  })
    .format(price.amountMinor / 100)
    .replace(/[\u00a0\u202f]/g, ' ');
}

/** Published facts of a course as lines of text: for the model, for the check of its answer and for guided answers. */
export function courseFacts(course: PublicCourse, locale: Locale): string[] {
  const label = {
    uz: {
      age: 'Yosh',
      weeks: 'Davomiyligi (hafta)',
      week: 'Haftasiga darslar',
      minutes: 'Dars (daqiqa)',
      price: 'Narxi',
      schedule: 'Jadval',
      needs: 'Talablar',
      learn: "O'rganiladi",
      trial: 'Sinov darsi',
      evaluation: 'Baholash',
      certificate: 'Sertifikat',
    },
    ru: {
      age: 'Возраст',
      weeks: 'Длительность (недель)',
      week: 'Занятий в неделю',
      minutes: 'Занятие (минут)',
      price: 'Цена',
      schedule: 'Расписание',
      needs: 'Требования',
      learn: 'Чему научат',
      trial: 'Пробный урок',
      evaluation: 'Оценка',
      certificate: 'Сертификат',
    },
    en: {
      age: 'Age',
      weeks: 'Duration (weeks)',
      week: 'Lessons per week',
      minutes: 'Lesson (minutes)',
      price: 'Price',
      schedule: 'Schedule',
      needs: 'Prerequisites',
      learn: 'You will learn',
      trial: 'Trial lesson',
      evaluation: 'Evaluation',
      certificate: 'Certificate',
    },
  }[locale];
  const age =
    course.minAge !== null && course.maxAge !== null
      ? `${course.minAge}–${course.maxAge}`
      : course.minAge !== null
        ? `${course.minAge}+`
        : course.maxAge !== null
          ? `≤ ${course.maxAge}`
          : null;
  const lines: (readonly [string, string | number | null])[] = [
    [label.age, age],
    [label.weeks, course.durationWeeks],
    [label.week, course.lessonsPerWeek],
    [label.minutes, course.lessonMinutes],
    [label.learn, course.learningOutcomes.join('; ') || null],
    [label.needs, course.prerequisites],
    [label.schedule, course.schedule],
    [label.price, course.price && formatPrice(course.price, locale)],
    [label.trial, course.trialLesson],
    [label.evaluation, course.evaluation],
    [label.certificate, course.certificate],
  ];
  return lines.filter(([, value]) => value !== null).map(([name, value]) => `${name}: ${value}`);
}

/** First words of a conversation: those of the staff, otherwise the standard ones. */
export const greetingFor = (settings: ReceptionistSettings, locale: Locale): string =>
  settings.greeting?.[locale] ?? PHRASES[locale].greeting;
