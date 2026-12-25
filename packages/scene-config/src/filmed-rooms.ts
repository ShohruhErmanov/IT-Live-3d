import type { LocalizedText, SceneId } from '@itla/shared-types';
import type { AcademyModule, SceneDefinition, WalkArea } from './schema.js';
import {
  F,
  INTERIOR_BUDGET,
  INTERIOR_CAMERA,
  INTERIOR_LIGHTING,
  at,
  floor,
  object,
  through,
  view,
} from './scene-helpers.js';

/**
 * Rooms that were filmed from inside on 25 December 2026 (docs/3D_RECONSTRUCTION). Texts say what the videos show and
 * nothing about lessons or prices.
 */
type Point = [x: number, y: number];

interface Thing {
  id: string;
  /** Middle of the object and its height above the floor. */
  middle: Point;
  height: number;
  standAt: Point;
  reachM: number;
  fovDeg: number;
  description: string;
  title: LocalizedText;
  text: LocalizedText;
}

interface FilmedRoom {
  id: Exclude<SceneId, 'academy-exterior' | 'staircase' | 'hall' | 'study-room' | 'kitchen'>;
  title: LocalizedText;
  purpose: string;
  modules: AcademyModule[];
  size: [widthM: number, depthM: number];
  door: Point;
  /** Where the visitor stands to see the room, and the point in the middle of that view. */
  viewFrom: Point;
  viewTo: Point;
  walkAreas: WalkArea[];
  things: Thing[];
}

const filmedRoom = (room: FilmedRoom): SceneDefinition => ({
  id: room.id,
  title: room.title,
  purpose: room.purpose,
  kind: 'interior',
  modules: ['hall', ...room.modules, 'exterior'],
  requiredAssets: ['character/salesperson'],
  dimensions: { widthM: room.size[0], depthM: room.size[1], heightM: 3.45, provisional: true },
  entryPoints: [view('from-hall', room.viewFrom, room.viewTo, -6)],
  exits: [{ id: 'door-hall', toScene: 'hall', toEntryPoint: `from-${room.id}` }],
  viewpoints: [{ entryPointId: 'from-hall', title: room.title, interior: 'modelled' }],
  walkAreas: room.walkAreas,
  camera: INTERIOR_CAMERA,
  lighting: INTERIOR_LIGHTING,
  interactiveObjects: [
    object('hall-door', 'door', room.door, F + 1.4, 'Glass door, from inside.', through('door-hall')),
    ...room.things.map(({ id, middle, height, standAt, reachM, fovDeg, description, title, text }) =>
      object(id, 'info-point', middle, F + height, description, {
        type: 'inspect',
        title,
        text,
        reachM,
        fovDeg,
        standAt: at(...standAt),
      }),
    ),
  ],
  loading: { strategy: 'on-enter', prefetch: ['hall'] },
  budgets: INTERIOR_BUDGET,
});

const SCREEN: LocalizedText = { uz: 'Ekran', ru: 'Экран', en: 'Screen' };
const WHITEBOARD: LocalizedText = { uz: 'Oq doska', ru: 'Маркерная доска', en: 'Whiteboard' };

export const FILMED_ROOMS: readonly SceneDefinition[] = [
  filmedRoom({
    id: 'claude-room',
    title: { uz: 'Claude xonasi', ru: 'Комната Claude', en: 'Claude room' },
    purpose: 'Room 2: two rows of tables facing a screen.',
    modules: ['rooms-south', 'rooms-north', 'back-rooms'],
    size: [4.5, 6.3],
    door: [6.93, -2.4],
    viewFrom: [5, -2.87],
    viewTo: [5.7, -5.8],
    walkAreas: [
      floor('claude-room-door', [6.72, 7.1], [-2.95, -1.7], F),
      floor('claude-room-front', [3.75, 7.15], [-3, -2.74], F),
      floor('claude-room-aisle', [6.25, 6.85], [-7.2, -2.75], F),
    ],
    things: [
      {
        id: 'screen',
        middle: [7.44, -5.85],
        height: 1.85,
        standAt: [6.35, -4.7],
        reachM: 2.6,
        fovDeg: 42,
        description: 'Television on the east wall.',
        title: SCREEN,
        text: {
          uz: "Stullar shu ekran tomonga qaratib qo'yilgan.",
          ru: 'Стулья повёрнуты к этому экрану.',
          en: 'The chairs face this screen.',
        },
      },
      {
        id: 'whiteboard',
        middle: [7.16, -4.55],
        height: 1.4,
        standAt: [6.35, -3.4],
        reachM: 2.6,
        fovDeg: 44,
        description: 'Whiteboard on wheels.',
        title: WHITEBOARD,
        text: {
          uz: "G'ildirakli doska, uni xonada kerakli joyga surish mumkin.",
          ru: 'Доска на колёсах, её можно передвинуть в нужное место.',
          en: 'A board on wheels that can be moved to where it is needed.',
        },
      },
    ],
  }),
  filmedRoom({
    id: 'apple-room',
    title: { uz: 'Apple xonasi', ru: 'Комната Apple', en: 'Apple room' },
    purpose: 'Room 3: tables in two groups, screen and whiteboard on the side wall.',
    modules: ['rooms-south', 'study-room', 'rooms-east', 'rooms-north', 'back-rooms'],
    size: [5.5, 6.3],
    door: [8.19, -2.4],
    viewFrom: [10.2, -2.92],
    viewTo: [9.2, -6.2],
    walkAreas: [
      floor('apple-room-door', [8.02, 8.42], [-2.95, -1.7], F),
      floor('apple-room-front', [7.85, 10.7], [-3, -2.74], F),
      floor('apple-room-side', [8.25, 10.7], [-4.15, -2.75], F),
      floor('apple-room-west-aisle', [8.25, 8.86], [-8.1, -2.75], F),
      floor('apple-room-middle-aisle', [8.25, 12.75], [-6.2, -5.92], F),
    ],
    things: [
      {
        id: 'screen',
        middle: [7.68, -5.45],
        height: 1.85,
        standAt: [8.8, -4.6],
        reachM: 2.6,
        fovDeg: 42,
        description: 'Television on the west wall.',
        title: SCREEN,
        text: {
          uz: "Ekran eshikdan kirganda o'ng tomondagi devorda.",
          ru: 'Экран висит на стене справа от входа.',
          en: 'The screen hangs on the wall to the right of the door.',
        },
      },
      {
        id: 'whiteboard',
        middle: [7.98, -4],
        height: 1.4,
        standAt: [9.2, -3.4],
        reachM: 2.6,
        fovDeg: 44,
        description: 'Whiteboard on wheels.',
        title: WHITEBOARD,
        text: {
          uz: "Ekran yonida g'ildirakli oq doska turibdi.",
          ru: 'Рядом с экраном стоит доска на колёсах.',
          en: 'A whiteboard on wheels stands next to the screen.',
        },
      },
    ],
  }),
  filmedRoom({
    id: 'scratch-room',
    title: { uz: 'Scratch xonasi', ru: 'Комната Scratch', en: 'Scratch room' },
    purpose: 'Room 5: one long double row of tables, robot kits.',
    modules: ['rooms-east', 'study-room', 'rooms-south', 'rooms-north', 'back-rooms'],
    size: [7.1, 3.9],
    door: [12.5, 0.78],
    viewFrom: [13.1, -0.7],
    viewTo: [17.5, -0.4],
    walkAreas: [
      floor('scratch-room-door', [11.9, 13.2], [0.52, 1.03], F),
      floor('scratch-room-aisle', [12.88, 17.85], [0.02, 1.08], F),
      floor('scratch-room-front', [12.85, 13.35], [-1.28, 0.2], F),
    ],
    things: [
      {
        id: 'robot-kits',
        middle: [17.1, -1],
        height: 0.84,
        standAt: [16.6, 0.1],
        reachM: 2.2,
        fovDeg: 40,
        description: 'Trays with building bricks and small robots on the tables.',
        title: { uz: 'Robot detallari', ru: 'Детали роботов', en: 'Robot kits' },
        text: {
          uz: "Ko'k patnislarda konstruktor detallari, yonida yig'ilgan kichik robotlar turibdi.",
          ru: 'В синих лотках лежат детали конструктора, рядом — собранные маленькие роботы.',
          en: 'Blue trays hold building bricks, next to small robots that have been put together.',
        },
      },
      {
        id: 'kit-shelf',
        middle: [12.88, -1.68],
        height: 1.3,
        standAt: [13.2, -0.7],
        reachM: 2.2,
        fovDeg: 48,
        description: 'Open shelf with robots, trays and boxes.',
        title: { uz: 'Javon', ru: 'Стеллаж', en: 'Shelf' },
        text: {
          uz: 'Ochiq javonda robotlar, patnislar va qutilar saqlanadi.',
          ru: 'На открытом стеллаже хранятся роботы, лотки и коробки.',
          en: 'Robots, trays and boxes are kept on the open shelf.',
        },
      },
    ],
  }),
  filmedRoom({
    id: 'microsoft-room',
    title: { uz: 'Microsoft xonasi', ru: 'Комната Microsoft', en: 'Microsoft room' },
    purpose: 'Room 6: a double row of tables with an aisle beside it.',
    modules: ['rooms-east', 'rooms-south', 'rooms-north', 'back-rooms'],
    size: [7.1, 3.5],
    door: [12.5, 2.04],
    viewFrom: [14.6, 1.84],
    viewTo: [16.6, 4.5],
    walkAreas: [
      floor('microsoft-room-door', [11.9, 13.2], [1.9, 2.22], F),
      floor('microsoft-room-aisle', [12.88, 19.15], [1.83, 2.4], F),
      floor('microsoft-room-end', [17.9, 19.1], [1.83, 2.95], F),
      floor('microsoft-room-window', [18.64, 19], [2.9, 3.7], F),
    ],
    things: [
      {
        id: 'laptop',
        middle: [18.05, 3.95],
        height: 0.86,
        standAt: [18.5, 2.9],
        reachM: 2,
        fovDeg: 38,
        description: 'Laptop on the table at the end of the row.',
        title: { uz: 'Ish joyi', ru: 'Рабочее место', en: 'Workplace' },
        text: {
          uz: 'Qator oxiridagi stolda noutbuk turibdi. Stollar videodagi tartibda joylashtirilgan.',
          ru: 'На столе в конце ряда стоит ноутбук. Столы расставлены так же, как на видео.',
          en: 'A laptop stands on the table at the end of the row. The tables are placed as in the video.',
        },
      },
    ],
  }),
  filmedRoom({
    id: 'google-room',
    title: { uz: 'Google xonasi', ru: 'Комната Google', en: 'Google room' },
    purpose: 'Room 10: four rows of tables facing the front wall.',
    modules: ['rooms-north', 'rooms-south', 'back-rooms'],
    size: [3.9, 5.75],
    door: [5.18, -0.6],
    viewFrom: [7.9, -0.2],
    viewTo: [6.2, 4.8],
    walkAreas: [
      floor('google-room-door', [5.02, 5.38], [-1.2, 0.05], F),
      floor('google-room-back', [4.95, 8.15], [-0.28, 0.08], F),
      floor('google-room-aisle', [6.23, 6.75], [-0.2, 4.8], F),
      floor('google-room-front', [5, 6.85], [4.58, 4.88], F),
    ],
    things: [
      {
        id: 'screen',
        middle: [5.52, 5.08],
        height: 1.85,
        standAt: [6.4, 3.4],
        reachM: 2.6,
        fovDeg: 42,
        description: 'Television on the north wall.',
        title: SCREEN,
        text: {
          uz: "To'rt qator stolning hammasi shu ekranga qaragan.",
          ru: 'Все четыре ряда столов обращены к этому экрану.',
          en: 'All four rows of tables face this screen.',
        },
      },
      {
        id: 'whiteboard',
        middle: [7.76, 4.73],
        height: 1.4,
        standAt: [6.5, 3.2],
        reachM: 2.6,
        fovDeg: 44,
        description: 'Whiteboard on wheels.',
        title: WHITEBOARD,
        text: {
          uz: "Ekranning o'ng tomonida g'ildirakli doska turibdi.",
          ru: 'Справа от экрана стоит доска на колёсах.',
          en: 'A board on wheels stands to the right of the screen.',
        },
      },
    ],
  }),
  filmedRoom({
    id: 'meta-room',
    title: { uz: 'Meta xonasi', ru: 'Комната Meta', en: 'Meta room' },
    purpose: 'Room 9: open floor, tables along the walls, field for robot football.',
    modules: ['rooms-north', 'rooms-east', 'back-rooms'],
    size: [4.1, 5.7],
    door: [11.03, 6.4],
    viewFrom: [9.7, 7],
    viewTo: [9.6, 11.4],
    walkAreas: [
      floor('meta-room-door', [10.84, 11.18], [5.6, 7.2], F),
      floor('meta-room-floor', [9.05, 11.3], [6.85, 9.25], F),
      floor('meta-room-middle', [9.1, 10.02], [9.1, 10.6], F),
    ],
    things: [
      {
        id: 'robot-field',
        middle: [7.64, 7.55],
        height: 0.6,
        standAt: [9.15, 7.7],
        reachM: 2.6,
        fovDeg: 44,
        description: 'Field for robot football leaning against the west wall.',
        title: { uz: 'Robotlar maydoni', ru: 'Поле для роботов', en: 'Robot field' },
        text: {
          uz: "Yashil maydon robotlar futboli uchun, u devorga suyab qo'yilgan.",
          ru: 'Зелёное поле для футбола роботов прислонено к стене.',
          en: 'The green field for robot football leans against the wall.',
        },
      },
      {
        id: 'laptop-shelf',
        middle: [11.08, 11.92],
        height: 1.3,
        standAt: [9.95, 10.5],
        reachM: 2.6,
        fovDeg: 40,
        description: 'Shelf with laptops behind oak doors and on the boards.',
        title: { uz: 'Noutbuklar javoni', ru: 'Стеллаж с ноутбуками', en: 'Laptop shelf' },
        text: {
          uz: "Burchakdagi javonda noutbuklar taxlab qo'yilgan.",
          ru: 'На стеллаже в углу сложены ноутбуки.',
          en: 'Laptops are stacked on the shelf in the corner.',
        },
      },
    ],
  }),
  filmedRoom({
    id: 'director-room',
    title: { uz: 'Direktor xonasi', ru: 'Кабинет директора', en: 'Director’s office' },
    purpose: 'Room 7 at the end of the narrow corridor.',
    modules: ['rooms-north', 'rooms-east', 'back-rooms'],
    size: [3.8, 5.7],
    door: [16.43, 6.4],
    viewFrom: [17.7, 6.95],
    viewTo: [17.5, 11],
    walkAreas: [
      floor('director-room-door', [16.24, 16.58], [5.6, 7.35], F),
      floor('director-room-front', [16.18, 18.35], [6.75, 7.4], F),
      floor('director-room-floor', [16.18, 19.15], [7.32, 8.72], F),
    ],
    things: [
      {
        id: 'desk',
        middle: [17.5, 10.58],
        height: 0.76,
        standAt: [18.35, 8.7],
        reachM: 2.6,
        fovDeg: 44,
        description: 'Desk in front of the window with two tables and four chairs before it.',
        title: { uz: 'Ish stoli', ru: 'Рабочий стол', en: 'Desk' },
        text: {
          uz: "Ish stoli xonaning to'rida, uning oldida to'rt stulli stol turibdi.",
          ru: 'Рабочий стол стоит в глубине кабинета, перед ним — стол с четырьмя стульями.',
          en: 'The desk stands at the far end, with a table and four chairs in front of it.',
        },
      },
    ],
  }),
];
