import { at } from './scene-helpers.js';
import type { TourStop } from './schema.js';

/**
 * Guided tour through every registered room, in the order in which the building is walked. The way between two stops is
 * calculated from the walk areas (route.ts). Texts say only what the photos and videos show; rooms that nobody filmed
 * inside are explained at their door. The academy can change texts and order in the admin app.
 */
export const GUIDED_TOUR: readonly TourStop[] = [
  {
    roomId: 'entrance',
    entryPointId: 'front-of-entrance',
    guideAt: [-3.65, -0.5, 11.95],
    parts: [
      {
        text: {
          uz: 'Assalomu alaykum! IT LIVE akademiyasiga xush kelibsiz.',
          ru: 'Здравствуйте! Добро пожаловать в академию IT LIVE.',
          en: 'Hello and welcome to IT LIVE academy.',
        },
      },
      {
        text: {
          uz: 'Kirish eshigi iTlive yozuvi ostida.',
          ru: 'Вход находится прямо под вывеской iTlive.',
          en: 'The entrance is right below the iTlive sign.',
        },
        pointAt: 'academy-sign',
      },
      {
        text: {
          uz: "Akademiya yuqori qavatda joylashgan. Ortimdan yuring, zinapoyadan ko'tarilamiz.",
          ru: 'Академия расположена на верхнем этаже. Идите за мной, поднимемся по лестнице.',
          en: 'The academy is on the upper floor. Please follow me up the stairs.',
        },
        pointAt: 'main-entrance',
      },
    ],
  },
  {
    roomId: 'reception',
    entryPointId: 'reception-door',
    guideAt: at(1.2, -5.28),
    parts: [
      {
        text: {
          uz: 'Zinadan chiqqanda birinchi eshik — nol raqamli reception.',
          ru: 'Первая дверь у лестницы — ресепшн под номером ноль.',
          en: 'The first door at the top of the stairs is reception, number zero.',
        },
        pointAt: 'reception-door',
      },
      {
        text: {
          uz: 'Akademiyaga kelganda savollaringizni shu yerda berasiz.',
          ru: 'Когда придёте в академию, задайте свои вопросы здесь.',
          en: 'This is where to ask your questions when you visit the academy.',
        },
      },
    ],
  },
  {
    roomId: 'hr-room',
    entryPointId: 'hr-room-door',
    guideAt: at(1.25, -5.28),
    parts: [
      {
        text: {
          uz: 'Yonidagi bir raqamli eshik — HR xonasi.',
          ru: 'Рядом, за дверью с номером один, — HR-комната.',
          en: 'Next to it, behind door number one, is the HR room.',
        },
        pointAt: 'hr-room-door',
      },
      {
        text: {
          uz: "Uning ichi suratga olinmagan, shuning uchun modelda faqat eshigi ko'rsatilgan.",
          ru: 'Внутри она не снималась, поэтому в модели показана только дверь.',
          en: 'It has not been filmed inside, so the model shows only its door.',
        },
      },
    ],
  },
  {
    roomId: 'claude-room',
    entryPointId: 'from-hall',
    guideAt: at(6.5, -4.2),
    parts: [
      {
        text: {
          uz: 'Bu ikki raqamli Claude xonasi. Nomi eshigidagi belgida yozilgan.',
          ru: 'Это комната номер два, Claude. Название написано на двери.',
          en: 'This is room two, Claude. Its name is on the door.',
        },
      },
      {
        text: {
          uz: 'Oq stollar ikki qator turibdi, stullar esa devordagi ekranga qaragan.',
          ru: 'Белые столы стоят в два ряда, стулья повёрнуты к экрану на стене.',
          en: 'The white tables stand in two rows, and the chairs face the screen on the wall.',
        },
        pointAt: 'screen',
      },
      {
        text: {
          uz: "Ekran yonida g'ildirakli oq doska ham bor.",
          ru: 'Рядом с экраном есть и маркерная доска на колёсах.',
          en: 'There is also a whiteboard on wheels next to the screen.',
        },
        pointAt: 'whiteboard',
      },
    ],
  },
  {
    roomId: 'apple-room',
    entryPointId: 'from-hall',
    guideAt: at(8.75, -4),
    parts: [
      {
        text: {
          uz: 'Yonma-yon joylashgan uch raqamli xona — Apple xonasi.',
          ru: 'Соседняя комната под номером три — Apple.',
          en: 'The neighbouring room, number three, is the Apple room.',
        },
      },
      {
        text: {
          uz: "Stollar ikki guruh bo'lib qo'yilgan. Ekran va oq doska eshikdan o'ng tomonda.",
          ru: 'Столы стоят двумя группами. Экран и доска — справа от входа.',
          en: 'The tables stand in two groups. The screen and the whiteboard are to the right of the door.',
        },
        pointAt: 'screen',
      },
    ],
  },
  {
    roomId: 'study-room',
    entryPointId: 'from-hall',
    guideAt: at(14.75, -3.2),
    parts: [
      {
        text: {
          uz: "Shisha yo'lak bizni koworkingga olib keldi.",
          ru: 'Стеклянный проход привёл нас в коворкинг.',
          en: 'The glass passage has led us to the co-working space.',
        },
      },
      {
        text: {
          uz: 'Uzun stollar atrofida bir necha kishi yonma-yon ishlay oladi.',
          ru: 'За длинными столами могут работать рядом несколько человек.',
          en: 'Several people can work side by side at the long tables.',
        },
        pointAt: 'laptop',
      },
      {
        text: {
          uz: "Baland oynalar ko'chaga qaraydi, deraza yonida kitob javoni turibdi.",
          ru: 'Высокие окна выходят на улицу, у окна стоит книжная полка.',
          en: 'The tall windows face the street, and a bookshelf stands beside them.',
        },
        pointAt: 'street-window',
      },
    ],
  },
  {
    roomId: 'scratch-room',
    entryPointId: 'from-hall',
    guideAt: at(14.5, 0.35),
    parts: [
      {
        text: {
          uz: 'Bu besh raqamli Scratch xonasi.',
          ru: 'Это комната номер пять, Scratch.',
          en: 'This is room five, Scratch.',
        },
      },
      {
        text: {
          uz: "Stol ustidagi ko'k patnislarda robot yig'ish uchun detallar turibdi.",
          ru: 'В синих лотках на столе лежат детали для сборки роботов.',
          en: 'The blue trays on the table hold parts for building robots.',
        },
        pointAt: 'robot-kits',
      },
      {
        text: {
          uz: 'Eshik tomondagi ochiq javonda robotlar va qutilar saqlanadi.',
          ru: 'На открытом стеллаже у входа хранятся роботы и коробки.',
          en: 'Robots and boxes are kept on the open shelf near the door.',
        },
        pointAt: 'kit-shelf',
      },
    ],
  },
  {
    roomId: 'microsoft-room',
    entryPointId: 'from-hall',
    guideAt: at(16.2, 2.38),
    parts: [
      {
        text: {
          uz: 'Yonidagi olti raqamli xona — Microsoft xonasi.',
          ru: 'Соседняя комната под номером шесть — Microsoft.',
          en: 'Next door is room six, the Microsoft room.',
        },
      },
      {
        text: {
          uz: "Stollar yonma-yon ikki qator bo'lib terilgan, qator oxirida noutbukli ish joyi bor.",
          ru: 'Столы сдвинуты в двойной ряд, в конце ряда — рабочее место с ноутбуком.',
          en: 'The tables form a double row, with a laptop workplace at the end.',
        },
        pointAt: 'laptop',
      },
    ],
  },
  {
    roomId: 'room-7',
    entryPointId: 'from-hall',
    guideAt: at(18.4, 8.35),
    parts: [
      {
        text: {
          uz: 'Tor koridorning oxirida yetti raqamli direktor xonasi joylashgan.',
          ru: 'В конце узкого коридора находится кабинет директора, номер семь.',
          en: 'At the end of the narrow corridor is the director’s office, number seven.',
        },
      },
      {
        text: {
          uz: "Ish stoli xonaning to'rida, uning oldida to'rt stulli stol turibdi.",
          ru: 'Рабочий стол стоит в глубине, перед ним — стол с четырьмя стульями.',
          en: 'The desk is at the far end, with a table and four chairs in front of it.',
        },
        pointAt: 'desk',
      },
    ],
  },
  {
    roomId: 'room-8',
    entryPointId: 'room-8-door',
    guideAt: at(10.1, 5.7),
    parts: [
      {
        text: {
          uz: 'Bu sakkizinchi xona. Eshigida faqat raqam bor, ichi esa suratga olinmagan.',
          ru: 'Это комната восемь. На двери только номер, внутри она не снималась.',
          en: 'This is room eight. Its door shows only a number, and it has not been filmed inside.',
        },
        pointAt: 'room-8-door',
      },
      {
        text: {
          uz: "Bu xona haqida aniq ma'lumotni akademiya administratori beradi.",
          ru: 'Точную информацию об этой комнате даст администратор академии.',
          en: 'The administrator of the academy can tell you more about this room.',
        },
      },
    ],
  },
  {
    roomId: 'meta-room',
    entryPointId: 'from-hall',
    guideAt: at(10.6, 8.75),
    parts: [
      {
        text: {
          uz: "Hallning to'ridagi to'qqiz raqamli xona — Meta xonasi.",
          ru: 'В глубине холла, под номером девять, — комната Meta.',
          en: 'At the far end of the hall is room nine, the Meta room.',
        },
      },
      {
        text: {
          uz: "Devorga suyab qo'yilgan yashil maydon robotlar futboli uchun.",
          ru: 'Зелёное поле у стены — для футбола роботов.',
          en: 'The green field leaning against the wall is for robot football.',
        },
        pointAt: 'robot-field',
      },
      {
        text: {
          uz: 'Burchakdagi javonda noutbuklar turadi.',
          ru: 'На стеллаже в углу лежат ноутбуки.',
          en: 'Laptops are kept on the shelf in the corner.',
        },
        pointAt: 'laptop-shelf',
      },
    ],
  },
  {
    roomId: 'hall',
    entryPointId: 'values-wall',
    guideAt: at(10, 3.3),
    parts: [
      {
        text: {
          uz: 'Bu hall — akademiyaning markazi, barcha xonalar shu yerdan boshlanadi.',
          ru: 'Это холл — центр академии, отсюда расходятся все комнаты.',
          en: 'This is the hall, the centre of the academy, with all the rooms around it.',
        },
      },
      {
        text: {
          uz: "Devordagi yettita plakatda akademiya qadriyatlari yozilgan, masalan jamoaviylik, mas'uliyatlilik va yangiliklarga ochiqlik.",
          ru: 'На семи плакатах написаны ценности академии, например командность, ответственность и открытость новому.',
          en: 'Seven posters show the values of the academy, such as teamwork, responsibility and openness to new things.',
        },
        pointAt: 'academy-values',
      },
      {
        text: {
          uz: "Skameykalarda kutib o'tirish mumkin, yonida suv apparati bor.",
          ru: 'На скамьях можно подождать, рядом стоит кулер с водой.',
          en: 'You can wait on the benches, and there is a water cooler next to them.',
        },
        pointAt: 'water-cooler',
      },
    ],
  },
  {
    roomId: 'google-room',
    entryPointId: 'from-hall',
    guideAt: at(6.45, 1.1),
    parts: [
      {
        text: {
          uz: "Bu o'n raqamli Google xonasi.",
          ru: 'Это комната номер десять, Google.',
          en: 'This is room ten, the Google room.',
        },
      },
      {
        text: {
          uz: "To'rt qator stolning hammasi oldingi devordagi ekranga qaragan.",
          ru: 'Все четыре ряда столов обращены к экрану на передней стене.',
          en: 'All four rows of tables face the screen on the front wall.',
        },
        pointAt: 'screen',
      },
    ],
  },
  {
    roomId: 'openai-room',
    entryPointId: 'openai-room-door',
    guideAt: at(3.25, -1.15),
    parts: [
      {
        text: {
          uz: "Yonidagi o'n birinchi eshik — OpenAI xonasi.",
          ru: 'Рядом, за дверью одиннадцать, — комната OpenAI.',
          en: 'Next to it, behind door eleven, is the OpenAI room.',
        },
        pointAt: 'openai-room-door',
      },
      {
        text: {
          uz: 'Uning ichi hali suratga olinmagan, shuning uchun modelda faqat eshigi bor.',
          ru: 'Внутри она ещё не снималась, поэтому в модели есть только дверь.',
          en: 'It has not been filmed inside yet, so the model has only its door.',
        },
      },
    ],
  },
  {
    roomId: 'kitchen',
    entryPointId: 'from-hall',
    guideAt: at(-0.75, -1.3),
    parts: [
      {
        text: {
          uz: "Sayohatimiz o'n ikkinchi eshik ortidagi oshxonada tugaydi.",
          ru: 'Наша экскурсия заканчивается на кухне, за дверью двенадцать.',
          en: 'Our tour ends in the kitchen, behind door twelve.',
        },
      },
      {
        text: {
          uz: "Bu yerda tor stol, to'rtta stul va lavabo bor.",
          ru: 'Здесь есть узкая стойка, четыре стула и мойка.',
          en: 'It has a narrow counter, four chairs and a sink.',
        },
        pointAt: 'counter',
      },
      {
        text: {
          uz: "Savolingiz bo'lsa, bemalol so'rang. Endi o'zingiz ham aylanib ko'rishingiz mumkin.",
          ru: 'Если есть вопросы, спрашивайте. Теперь можете осмотреться сами.',
          en: 'Feel free to ask me anything. Now you can also look around on your own.',
        },
      },
    ],
  },
];

/** The whole explanation of a stop as one text. */
export const stopText = ({ parts }: Pick<TourStop, 'parts'>, locale: 'uz' | 'ru' | 'en'): string =>
  parts.map((part) => part.text[locale]).join(' ');
