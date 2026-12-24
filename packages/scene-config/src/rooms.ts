import type { Room } from './schema.js';

/**
 * The rooms of the academy. Names come from the signs on the doors and from the academy itself, descriptions only say
 * what the photos show. Rooms that nobody has documented (cybersecurity laboratory, project gallery, consultation room)
 * are not listed: add an entry once the academy names a real place for them.
 */
export const ROOM_REGISTRY: readonly Room[] = [
  {
    id: 'entrance',
    name: { uz: 'Kirish', ru: 'Вход', en: 'Entrance' },
    description: {
      uz: "Ko'cha tomondagi shisha eshik iTlive belgisi ostida joylashgan.",
      ru: 'Стеклянная дверь со стороны улицы, под вывеской iTlive.',
      en: 'The glass door on the street side, below the iTlive sign.',
    },
    category: 'entrance',
    sceneId: 'academy-exterior',
    interior: 'modelled',
    entryPointId: 'front-of-entrance',
    exitId: 'main-entrance',
    interactionPoints: ['main-entrance', 'academy-sign', 'opening-hours', 'street-pylon'],
  },
  {
    id: 'staircase',
    name: { uz: 'Zinapoya', ru: 'Лестница', en: 'Staircase' },
    description: {
      uz: 'Granit zinapoya kirish eshigidan akademiya qavatiga olib chiqadi.',
      ru: 'Гранитная лестница ведёт от входа на этаж академии.',
      en: 'Granite stairs lead from the entrance up to the academy floor.',
    },
    category: 'circulation',
    sceneId: 'staircase',
    interior: 'modelled',
    entryPointId: 'entrance',
    exitId: 'stairs-up',
    interactionPoints: ['street-door'],
  },
  {
    id: 'hall',
    name: { uz: 'Hall', ru: 'Холл', en: 'Hall' },
    description: {
      uz: "Akademiyaning markazi: zinadan chiqqanda o'ngda koworking, chapda oshxona.",
      ru: 'Центр академии: от лестницы направо — коворкинг, налево — кухня.',
      en: 'The centre of the academy: from the stairs, co-working is on the right and the kitchen on the left.',
    },
    category: 'circulation',
    sceneId: 'hall',
    interior: 'modelled',
    entryPointId: 'from-staircase',
    exitId: 'stairs-down',
    interactionPoints: ['study-room-door', 'kitchen-door'],
  },
  {
    id: 'reception',
    name: { uz: 'Reception (0)', ru: 'Ресепшн (0)', en: 'Reception (0)' },
    description: {
      uz: 'Reception zinadan chiqishda, 0 raqamli shisha eshik ortida.',
      ru: 'Ресепшн находится у выхода с лестницы, за стеклянной дверью с номером 0.',
      en: 'Reception is at the top of the stairs, behind the glass door with number 0.',
    },
    category: 'reception',
    sceneId: 'hall',
    interior: 'unseen',
    entryPointId: 'reception-door',
    exitId: null,
    interactionPoints: ['reception-door', 'salesperson-anchor'],
  },
  {
    id: 'hr-room',
    name: { uz: 'HR xonasi (1)', ru: 'HR-комната (1)', en: 'HR room (1)' },
    description: {
      uz: 'HR xonasi reception yonida, 1 raqamli eshik ortida.',
      ru: 'HR-комната находится рядом с ресепшн, за дверью с номером 1.',
      en: 'The HR room is next to reception, behind the door with number 1.',
    },
    category: 'administration',
    sceneId: 'hall',
    interior: 'unseen',
    entryPointId: 'hr-room-door',
    exitId: null,
    interactionPoints: ['hr-room-door'],
  },
  {
    id: 'claude-room',
    name: { uz: 'Claude xonasi (2)', ru: 'Комната Claude (2)', en: 'Claude room (2)' },
    description: {
      uz: 'Oshxona koridoridagi 2 raqamli xona. Nomi eshigidagi belgida yozilgan.',
      ru: 'Комната 2 в коридоре, ведущем к кухне. Название указано на двери.',
      en: 'Room 2 in the corridor towards the kitchen. Its name is on the door sign.',
    },
    category: 'classroom',
    sceneId: 'hall',
    interior: 'unseen',
    entryPointId: 'claude-room-door',
    exitId: null,
    interactionPoints: ['claude-room-door'],
  },
  {
    id: 'scratch-room',
    name: { uz: 'Scratch xonasi (5)', ru: 'Комната Scratch (5)', en: 'Scratch room (5)' },
    description: {
      uz: "Hallning o'ng tomonidagi 5 raqamli xona. Nomi eshigidagi belgida yozilgan.",
      ru: 'Комната 5 с правой стороны холла. Название указано на двери.',
      en: 'Room 5 on the right side of the hall. Its name is on the door sign.',
    },
    category: 'classroom',
    sceneId: 'hall',
    interior: 'unseen',
    entryPointId: 'scratch-room-door',
    exitId: null,
    interactionPoints: ['scratch-room-door'],
  },
  {
    id: 'room-7',
    name: { uz: '7-xona', ru: 'Комната 7', en: 'Room 7' },
    description: {
      uz: 'Tor koridordagi xona. Eshigida faqat raqam bor.',
      ru: 'Комната в узком коридоре. На двери указан только номер.',
      en: 'A room in the narrow corridor. Its door shows only a number.',
    },
    category: 'unspecified',
    sceneId: 'hall',
    interior: 'unseen',
    entryPointId: 'room-7-door',
    exitId: null,
    interactionPoints: ['room-7-door'],
  },
  {
    id: 'study-room',
    name: { uz: "O'quv xonasi, koworking", ru: 'Учебная комната, коворкинг', en: 'Study room, co-working' },
    description: {
      uz: "Ikki qator uzun stol va ko'chaga qaragan baland oynalar bilan yorug' xona.",
      ru: 'Светлая комната с двумя рядами длинных столов и высокими окнами на улицу.',
      en: 'A bright room with two rows of long tables and tall windows towards the street.',
    },
    category: 'coworking',
    sceneId: 'study-room',
    interior: 'modelled',
    entryPointId: 'from-hall',
    exitId: 'door-hall',
    interactionPoints: ['hall-door', 'laptop', 'bookshelf', 'street-window'],
  },
  {
    id: 'kitchen',
    name: { uz: 'Oshxona', ru: 'Кухня', en: 'Kitchen' },
    description: {
      uz: 'Koridor oxiridagi kichik oshxona: stol, stullar va lavabo.',
      ru: 'Небольшая кухня в конце коридора: стойка, стулья и мойка.',
      en: 'A small kitchen at the end of the corridor with a counter, chairs and a sink.',
    },
    category: 'service',
    sceneId: 'kitchen',
    interior: 'modelled',
    entryPointId: 'from-hall',
    exitId: 'door-hall',
    interactionPoints: ['hall-door', 'counter'],
  },
];

export function getRoom(id: string): Room {
  const room = ROOM_REGISTRY.find((candidate) => candidate.id === id);
  if (!room) throw new Error(`Room "${id}" is not registered`);
  return room;
}
