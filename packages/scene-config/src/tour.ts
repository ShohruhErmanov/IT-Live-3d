import type { TourStop } from './schema.js';

/**
 * Guided tour, in walking order. Stops are rooms, so a stop can only exist where a real place exists. A cybersecurity
 * laboratory, the student projects and a parent consultation area belong here as soon as ROOM_REGISTRY has them.
 */
export const GUIDED_TOUR: readonly TourStop[] = [
  {
    id: 'entrance',
    roomId: 'entrance',
    guideAt: [-3.65, -0.5, 11.95],
    text: {
      uz: "IT LIVE akademiyasiga xush kelibsiz. Eshik iTlive belgisi ostida, akademiya esa yuqori qavatda. Keyingi bekatga zinapoya orqali ko'tarilamiz.",
      ru: 'Добро пожаловать в академию IT LIVE. Вход — под вывеской iTlive, сама академия — на верхнем этаже. К следующей остановке поднимемся по лестнице.',
      en: 'Welcome to IT LIVE academy. The entrance is below the iTlive sign, the academy itself is on the upper floor. We take the stairs to the next stop.',
    },
  },
  {
    id: 'reception',
    roomId: 'reception',
    guideAt: [0.55, 3.8, 5.4],
    text: {
      uz: 'Zinadan chiqishda birinchi eshik reception. Akademiyaga kelganda savollaringizni shu yerda berasiz.',
      ru: 'Первая дверь у лестницы — ресепшн. Когда придёте в академию, задайте свои вопросы здесь.',
      en: 'The first door at the top of the stairs is reception. This is where to ask your questions when you visit.',
    },
  },
  {
    id: 'scratch-room',
    roomId: 'scratch-room',
    guideAt: [2.25, 3.8, -2],
    text: {
      uz: 'Bu 5 raqamli Scratch xonasi. Xonalar hallga shisha devorlar bilan qaragan, nomlari eshiklarida yozilgan.',
      ru: 'Это комната 5, Scratch. Комнаты отделены от холла стеклянными стенами, названия написаны на дверях.',
      en: 'This is room 5, Scratch. Glass walls separate the rooms from the hall, and their names are on the doors.',
    },
  },
  {
    id: 'claude-room',
    roomId: 'claude-room',
    guideAt: [-1.35, 3.8, -0.48],
    text: {
      uz: 'Bu 2 raqamli Claude xonasi. Koridor oxirida oshxona joylashgan.',
      ru: 'Это комната 2, Claude. В конце коридора находится кухня.',
      en: 'This is room 2, Claude. The kitchen is at the end of the corridor.',
    },
  },
  {
    id: 'study-room',
    roomId: 'study-room',
    guideAt: [6.75, 3.8, 4.6],
    text: {
      uz: "Sayohat o'quv xonasida, koworkingda tugaydi. Uzun stollar atrofida bir necha kishi birga ishlaydi, baland oynalar ko'chaga qaraydi. Endi o'zingiz aylanib ko'ring.",
      ru: 'Экскурсия заканчивается в учебной комнате, коворкинге. За длинными столами работают вместе, высокие окна выходят на улицу. Теперь осмотритесь сами.',
      en: 'The tour ends in the study room, the co-working space. People work together at the long tables, and the tall windows face the street. Now look around on your own.',
    },
  },
];
