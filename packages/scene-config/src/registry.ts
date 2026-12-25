import type { SceneId } from '@itla/shared-types';
import type { Interaction, InteractiveObject, QualityBudget, SceneDefinition, WalkArea } from './schema.js';

/**
 * Scene registry — single source of truth for places, walking space and budgets.
 *
 * The scenes are the places of the real academy that photos document (docs/ACADEMY_ARCHITECTURE_PLAN.md). They are parts
 * of ONE building model with a shared origin; the visitor can walk from the street to the kitchen without a cut.
 * Every size is PROVISIONAL (`provisional: true`): estimated from photos, never measured on site.
 *
 * Positions below are written in plan coordinates (x = east, y = north, as in blender/scripts/itla_lib/plan.py) so that
 * they can be compared with the Blender source; the helpers convert them to glTF space (x, height, -y).
 *
 * Coming up the stairs with the HR room behind you, the study / co-working room, the Scratch room and room 7 are on the
 * right, the kitchen and the Claude room on the left. The academy confirmed these sides on 23 December 2026.
 */

const ROUND = 1000;
const r = (v: number) => Math.round(v * ROUND) / ROUND + 0;

const RISER = 0.1652;
/** Finished floor level of the academy (upper floor). */
const F = r(RISER * 23);

function floor(
  id: string,
  [x0, x1]: [number, number],
  [y0, y1]: [number, number],
  south: number,
  north = south,
): WalkArea {
  return {
    kind: 'floor',
    id,
    minX: x0,
    maxX: x1,
    minZ: r(-y1),
    maxZ: r(-y0),
    yAtMinZ: north,
    yAtMaxZ: south,
  };
}

function entry(
  id: string,
  [x, y]: [number, number],
  height: number,
  yawDeg: number,
  pitchDeg = 0,
): SceneDefinition['entryPoints'][number] {
  return { id, position: [x, r(height), r(-y)], yawDeg, pitchDeg };
}

/** `height` is measured from the street level, like every height in the model. */
function object(
  id: string,
  kind: InteractiveObject['kind'],
  [x, y]: [number, number],
  height: number,
  description: string,
  interaction?: Interaction,
  markerOffsetM?: number,
): InteractiveObject {
  return {
    id,
    kind,
    description,
    position: [x, r(height), r(-y)],
    ...(interaction && { interaction }),
    ...(markerOffsetM !== undefined && { markerOffsetM }),
  };
}

/** Height of the name signs on the glass doors. */
const SIGN = F + 1.58;

/** Marker position that leaves the sign readable. */
const BELOW_SIGN = -0.17;

const roomFront = (roomId: string): Interaction => ({ type: 'room', roomId, reachM: 2.6, fovDeg: 32 });
const through = (exitId: string, reachM = 2.4): Interaction => ({ type: 'exit', exitId, reachM });

/** Walking line of the staircase: 23 risers, two quarter turns to the right. */
const STAIR_LINE: [x: number, y: number, risers: number][] = [
  [-2.6, -7.15, 0],
  [-3.2, -7.1, 0.5],
  [-3.6, -6.8, 1],
  [-3.6, -6.42, 1.5],
  [-3.6, -3.9, 10.5],
  [-3.5035, -3.54, 11.5],
  [-3.24, -3.2765, 12.5],
  [-2.88, -3.18, 13.5],
  [-1.2, -3.18, 19.5],
  [-0.84, -3.2765, 20.5],
  [-0.5765, -3.54, 21.5],
  [-0.48, -3.9, 22.5],
  [-0.48, -4.2, 23],
];

const INTERIOR_BUDGET: { desktop: QualityBudget; mobile: QualityBudget } = {
  desktop: { triangles: 500_000, drawCalls: 150, textureMemoryMB: 256, transferSizeMB: 25 },
  mobile: { triangles: 150_000, drawCalls: 60, textureMemoryMB: 96, transferSizeMB: 10 },
};

const INTERIOR_CAMERA: SceneDefinition['camera'] = {
  mode: 'first-person',
  fovDeg: 60,
  near: 0.05,
  far: 200,
  eyeHeightM: 1.6,
};

const INTERIOR_LIGHTING: SceneDefinition['lighting'] = {
  strategy: 'baked-lightmap',
  environmentMap: 'procedural/room',
  shadows: 'baked-only',
};

export const SCENE_REGISTRY: readonly SceneDefinition[] = [
  {
    id: 'academy-exterior',
    title: { uz: 'Akademiya binosi', ru: 'Здание академии', en: 'Academy building' },
    purpose: 'First impression: street front with the academy sign and the entrance.',
    kind: 'exterior',
    modules: ['exterior', 'stairs'],
    requiredAssets: [],
    dimensions: { widthM: 26, depthM: 20, heightM: 10, provisional: true },
    entryPoints: [
      entry('street', [-5.6, -22], -0.5, -14, 5),
      entry('front-of-entrance', [-3.3, -14.2], -0.48, -10, 1),
    ],
    exits: [{ id: 'main-entrance', toScene: 'staircase', toEntryPoint: 'entrance' }],
    viewpoints: [
      {
        entryPointId: 'street',
        title: { uz: "Ko'chadan ko'rinish", ru: 'Вид с улицы', en: 'View from the street' },
        interior: 'modelled',
      },
      {
        entryPointId: 'front-of-entrance',
        title: { uz: 'Kirish eshigi oldi', ru: 'Перед входом', en: 'In front of the entrance' },
        interior: 'modelled',
      },
    ],
    walkAreas: [
      floor('street', [-12, 8], [-28, -11.9], -0.5),
      floor('porch-steps', [-3.9, 8], [-11.9, -10.7], -0.5, 0),
      floor('porch', [-3.9, 8], [-10.7, -8.25], 0),
      floor('entrance-door', [-2.45, -1.6], [-8.4, -7.4], 0),
    ],
    camera: { mode: 'first-person', fovDeg: 60, near: 0.05, far: 300, eyeHeightM: 1.6 },
    lighting: { strategy: 'baked-lightmap', environmentMap: 'procedural/sky', shadows: 'baked-only' },
    interactiveObjects: [
      object(
        'main-entrance',
        'door',
        [-2.03, -7.87],
        1.2,
        'Glass double door to the stairs.',
        through('main-entrance', 4),
      ),
      object(
        'academy-sign',
        'info-point',
        [-2.04, -10.1],
        3.71,
        'iTlive letters on the canopy.',
        {
          type: 'inspect',
          title: { uz: 'iTlive belgisi', ru: 'Вывеска iTlive', en: 'iTlive sign' },
          text: {
            uz: 'Akademiya eshigi aynan shu yozuv ostida. Zinapoya yuqori qavatga, akademiya xonalariga olib chiqadi.',
            ru: 'Вход в академию — прямо под этой вывеской. Лестница ведёт на верхний этаж, к помещениям академии.',
            en: 'The entrance to the academy is right below these letters. The stairs lead to its rooms on the upper floor.',
          },
          reachM: 9,
          fovDeg: 26,
          standAt: [-2.6, -0.5, 15.5],
        },
        -0.4,
      ),
      object(
        'opening-hours',
        'info-point',
        [-2.45, -7.88],
        1.57,
        'Plate with the opening hours on the door.',
        {
          type: 'inspect',
          title: { uz: 'Ish vaqti lavhasi', ru: 'Табличка с часами работы', en: 'Opening hours plate' },
          text: {
            uz: "Eshikdagi lavha fotosuratdan ko'chirilgan. Kelishdan oldin ish vaqtini akademiyadan so'rab oling.",
            ru: 'Табличка на двери воспроизведена по фотографии. Перед визитом уточните часы работы в академии.',
            en: 'The plate on the door is copied from a photo. Please check the hours with the academy before you visit.',
          },
          reachM: 2.6,
          fovDeg: 18,
          standAt: [-2.45, 0, 9.7],
        },
        -0.36,
      ),
      object(
        'street-pylon',
        'info-point',
        [-5.03, -9.35],
        1.6,
        'Red iTlive pylon left of the steps.',
        {
          type: 'inspect',
          title: { uz: "Ko'chadagi ustun", ru: 'Стела у входа', en: 'Pylon by the steps' },
          text: {
            uz: "Zinapoyaning chap tomonidagi ustun akademiyani ko'chadan topishga yordam beradi.",
            ru: 'Стела слева от ступеней помогает найти академию с улицы.',
            en: 'The pylon left of the steps helps you find the academy from the street.',
          },
          reachM: 5,
          fovDeg: 26,
          standAt: [-4.6, -0.5, 12.8],
        },
        -0.55,
      ),
    ],
    loading: { strategy: 'preload', prefetch: ['staircase'] },
    budgets: {
      desktop: { triangles: 400_000, drawCalls: 120, textureMemoryMB: 192, transferSizeMB: 20 },
      mobile: { triangles: 120_000, drawCalls: 50, textureMemoryMB: 64, transferSizeMB: 8 },
    },
  },
  {
    id: 'staircase',
    title: { uz: 'Zinapoya', ru: 'Лестница', en: 'Staircase' },
    purpose: 'Way from the entrance up to the academy floor.',
    kind: 'interior',
    modules: ['exterior', 'stairs', 'hall', 'back-rooms'],
    requiredAssets: [],
    dimensions: { widthM: 4.5, depthM: 5.4, heightM: 7.2, provisional: true },
    entryPoints: [
      entry('entrance', [-3.6, -7.15], RISER * 0.8, 0, 7),
      entry('from-hall', [-0.5765, -3.54], RISER * 21.5, 80, -18),
    ],
    exits: [
      { id: 'stairs-up', toScene: 'hall', toEntryPoint: 'from-staircase' },
      { id: 'exit-street', toScene: 'academy-exterior', toEntryPoint: 'front-of-entrance' },
    ],
    viewpoints: [],
    walkAreas: [
      floor('vestibule', [-2.75, -1.65], [-7.6, -6.75], 0),
      {
        kind: 'stairs',
        id: 'flight',
        path: STAIR_LINE.map(([x, y, risers]) => [x, r(risers * RISER), r(-y)]),
        halfWidthM: 0.42,
      },
    ],
    camera: INTERIOR_CAMERA,
    lighting: INTERIOR_LIGHTING,
    interactiveObjects: [
      object(
        'street-door',
        'door',
        [-2.03, -7.87],
        1.2,
        'Glass double door, from inside.',
        through('exit-street'),
      ),
    ],
    loading: { strategy: 'on-enter', prefetch: ['hall'] },
    budgets: INTERIOR_BUDGET,
  },
  {
    id: 'hall',
    title: { uz: 'Hall va koridorlar', ru: 'Холл и коридоры', en: 'Hall and corridors' },
    purpose: 'Hub: glass fronts of every room, way to the study room and the kitchen.',
    kind: 'interior',
    modules: ['hall', 'stairs', 'back-rooms', 'study-room', 'kitchen', 'exterior'],
    requiredAssets: ['character/salesperson'],
    dimensions: { widthM: 19.7, depthM: 10.3, heightM: 3.45, provisional: true },
    entryPoints: [
      entry('from-staircase', [1.3, -4.9], F, 3),
      entry('reception-door', [0.35, -4.2], F, 170, -2),
      entry('hr-room-door', [2, -4.2], F, 178, -2),
      entry('claude-room-door', [-2.64, 1.13], F, -138, -2),
      entry('scratch-room-door', [0.96, 1.1], F, -78, -2),
      entry('room-7-door', [7.56, -2.24], F, -66, -2),
      entry('from-study-room', [5.18, -2.2], F, 77),
      entry('from-kitchen', [-6.74, 0.83], F, -90),
    ],
    exits: [
      { id: 'stairs-down', toScene: 'staircase', toEntryPoint: 'from-hall' },
      { id: 'door-study-room', toScene: 'study-room', toEntryPoint: 'from-hall' },
      { id: 'door-kitchen', toScene: 'kitchen', toEntryPoint: 'from-hall' },
    ],
    viewpoints: [
      {
        entryPointId: 'reception-door',
        title: { uz: 'Reception (0)', ru: 'Ресепшн (0)', en: 'Reception (0)' },
        interior: 'unseen',
      },
      {
        entryPointId: 'hr-room-door',
        title: { uz: 'HR xonasi (1)', ru: 'HR-комната (1)', en: 'HR room (1)' },
        interior: 'unseen',
      },
      {
        entryPointId: 'claude-room-door',
        title: { uz: 'Claude xonasi (2)', ru: 'Комната Claude (2)', en: 'Claude room (2)' },
        interior: 'unseen',
      },
      {
        entryPointId: 'scratch-room-door',
        title: { uz: 'Scratch xonasi (5)', ru: 'Комната Scratch (5)', en: 'Scratch room (5)' },
        interior: 'unseen',
      },
      {
        entryPointId: 'room-7-door',
        title: { uz: '7-xona', ru: 'Комната 7', en: 'Room 7' },
        interior: 'unseen',
      },
    ],
    walkAreas: [
      floor('landing', [-0.45, 2.5], [-5.45, -4.2], F),
      floor('hall-south', [0.65, 2.5], [-5.45, -1.8], F),
      // Narrower where the receptionist stands, so that nobody walks through her.
      floor('hall-reception', [1, 2.5], [-1.8, -0.4], F),
      floor('hall-north', [0.4, 2.5], [-0.4, 3.95], F),
      floor('kitchen-corridor', [-7.09, 2.46], [0.45, 1.2], F),
      floor('room-7-corridor', [2.06, 11.66], [-2.36, -2.04], F),
      floor('study-room-passage', [4.98, 5.36], [-4.05, -2.04], F),
    ],
    camera: INTERIOR_CAMERA,
    lighting: INTERIOR_LIGHTING,
    interactiveObjects: [
      object(
        'salesperson-anchor',
        'character-anchor',
        [0.55, -1.05],
        F + 1.5,
        'Place of the virtual receptionist: beside the way through the hall, in view of everybody who comes up the stairs. Provisional, the academy decides.',
        { type: 'receptionist', reachM: 2.6, standAt: [1.1, F, 2.75] },
      ),
      object(
        'reception-door',
        'door',
        [-0.02, -5.94],
        SIGN,
        'Door signed RECEPTION, 0.',
        roomFront('reception'),
        BELOW_SIGN,
      ),
      object(
        'hr-room-door',
        'door',
        [2.08, -5.94],
        SIGN,
        'Door signed HR, number 1.',
        roomFront('hr-room'),
        BELOW_SIGN,
      ),
      object(
        'claude-room-door',
        'door',
        [-1.69, -0.09],
        SIGN,
        'Door signed Claude, 2.',
        roomFront('claude-room'),
        BELOW_SIGN,
      ),
      object(
        'scratch-room-door',
        'door',
        [2.95, 1.53],
        SIGN,
        'Door signed Scratch, 5.',
        roomFront('scratch-room'),
        BELOW_SIGN,
      ),
      object(
        'room-7-door',
        'door',
        [8.71, -1.61],
        F + 1.88,
        'Door with number 7, no name.',
        roomFront('room-7'),
        BELOW_SIGN,
      ),
      object(
        'study-room-door',
        'door',
        [5.83, -3.32],
        F + 1.4,
        'Open glass door.',
        through('door-study-room'),
      ),
      object(
        'kitchen-door',
        'door',
        [-7.53, 0.93],
        SIGN,
        'Glass door signed Kitchen.',
        through('door-kitchen'),
        BELOW_SIGN,
      ),
    ],
    loading: { strategy: 'on-enter', prefetch: ['study-room', 'kitchen'] },
    budgets: INTERIOR_BUDGET,
  },
  {
    id: 'study-room',
    title: { uz: "O'quv xonasi", ru: 'Учебная комната', en: 'Study room' },
    purpose: 'Furnished room with two long tables, the only teaching space with interior photos.',
    kind: 'interior',
    modules: ['study-room', 'hall', 'back-rooms', 'exterior'],
    requiredAssets: ['character/salesperson'],
    dimensions: { widthM: 6.4, depthM: 6, heightM: 3.45, provisional: true },
    entryPoints: [
      entry('from-hall', [6.41, -3.3], F, -132, -8),
      entry('window-side', [6.41, -7.6], F, -48, -8),
    ],
    exits: [{ id: 'door-hall', toScene: 'hall', toEntryPoint: 'from-study-room' }],
    viewpoints: [
      {
        entryPointId: 'from-hall',
        title: { uz: 'Eshik yonidan', ru: 'От двери', en: 'From the door' },
        interior: 'modelled',
      },
      {
        entryPointId: 'window-side',
        title: { uz: 'Deraza yonidan', ru: 'От окна', en: 'From the window' },
        interior: 'modelled',
      },
    ],
    walkAreas: [
      floor('study-room-door', [4.98, 6.56], [-3.45, -3.15], F),
      floor('west-aisle', [6.21, 6.78], [-7.75, -3.1], F),
      floor('door-side', [6.21, 7.25], [-3.42, -3.15], F),
      floor('window-side', [6.36, 7.35], [-8.24, -7.62], F),
    ],
    camera: INTERIOR_CAMERA,
    lighting: INTERIOR_LIGHTING,
    interactiveObjects: [
      object(
        'hall-door',
        'door',
        [5.83, -3.32],
        F + 1.4,
        'Open glass door, from inside.',
        through('door-hall'),
      ),
      object('laptop', 'info-point', [8.11, -4.85], F + 0.86, 'Open laptop on the table by the aisle.', {
        type: 'inspect',
        title: { uz: 'Ish joyi', ru: 'Рабочее место', en: 'Workplace' },
        text: {
          uz: 'Uzun stollarda bir necha kishi yonma-yon ishlaydi. Noutbuk va stollar fotosuratdagi joyida turibdi.',
          ru: 'За длинными столами работают рядом несколько человек. Ноутбук и столы стоят так же, как на фотографии.',
          en: 'Several people work side by side at the long tables. The laptop and the tables stand where the photos show them.',
        },
        reachM: 2.4,
        fovDeg: 28,
        standAt: [6.7, F, 4.85],
      }),
      object('bookshelf', 'info-point', [6.03, -8.49], F + 1.15, 'Shelf with books and flower pots.', {
        type: 'inspect',
        title: { uz: 'Kitob javoni', ru: 'Книжная полка', en: 'Bookshelf' },
        text: {
          uz: 'Deraza yonidagi javonda kitoblar va gul tuvaklari turadi.',
          ru: 'На полке у окна стоят книги и цветы.',
          en: 'The shelf by the window holds books and flower pots.',
        },
        reachM: 2.6,
        fovDeg: 38,
        standAt: [6.78, F, 7.6],
      }),
      object(
        'street-window',
        'info-point',
        [6.45, -8.78],
        F + 1.5,
        'Full-height glazing towards the street.',
        {
          type: 'inspect',
          title: { uz: "Ko'chaga qaragan oyna", ru: 'Окно на улицу', en: 'Street window' },
          text: {
            uz: "Bu baland oynalar akademiyaga kirgan ko'changizga qaraydi.",
            ru: 'Эти высокие окна выходят на улицу, с которой вы вошли.',
            en: 'These tall windows look out on the street you came from.',
          },
          reachM: 2.6,
          fovDeg: 50,
          standAt: [6.7, F, 7.5],
        },
      ),
    ],
    loading: { strategy: 'on-enter', prefetch: ['hall'] },
    budgets: INTERIOR_BUDGET,
  },
  {
    id: 'kitchen',
    title: { uz: 'Oshxona', ru: 'Кухня', en: 'Kitchen' },
    purpose: 'Small kitchen at the end of the corridor.',
    kind: 'interior',
    modules: ['kitchen', 'hall', 'back-rooms', 'stairs'],
    requiredAssets: [],
    dimensions: { widthM: 4.7, depthM: 1.6, heightM: 3.45, provisional: true },
    entryPoints: [entry('from-hall', [-7.64, 0.95], F, 90, -9)],
    exits: [{ id: 'door-hall', toScene: 'hall', toEntryPoint: 'from-kitchen' }],
    viewpoints: [],
    walkAreas: [
      floor('kitchen-door', [-8.09, -6.94], [0.83, 1.13], F),
      floor('kitchen-aisle', [-9.74, -7.94], [0.71, 1.15], F),
    ],
    camera: INTERIOR_CAMERA,
    lighting: INTERIOR_LIGHTING,
    interactiveObjects: [
      object('hall-door', 'door', [-7.55, 0.93], F + 1.4, 'Glass door, from inside.', through('door-hall')),
      object('counter', 'info-point', [-9.4, 0.12], F + 0.85, 'Narrow counter with four chairs.', {
        type: 'inspect',
        title: { uz: 'Oshxona stoli', ru: 'Барная стойка', en: 'Kitchen counter' },
        text: {
          uz: "Tor stol yonida to'rtta stul bor, narigi tomonda lavabo va idishlar uchun shkaf turadi.",
          ru: 'У узкой стойки четыре стула, дальше — мойка и шкаф для посуды.',
          en: 'Four chairs stand at the narrow counter, with the sink and a cupboard beyond it.',
        },
        reachM: 2.4,
        fovDeg: 45,
        standAt: [-8.3, F, -0.9],
      }),
    ],
    loading: { strategy: 'on-enter', prefetch: ['hall'] },
    budgets: INTERIOR_BUDGET,
  },
];

export function getScene(id: SceneId): SceneDefinition {
  const scene = SCENE_REGISTRY.find((s) => s.id === id);
  if (!scene) throw new Error(`Scene "${id}" is not registered`);
  return scene;
}
