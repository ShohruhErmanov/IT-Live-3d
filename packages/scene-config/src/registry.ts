import type { SceneId } from '@itla/shared-types';
import type { QualityBudget, SceneDefinition } from './schema.js';

/**
 * Scene registry — single source of truth for scene topology and budgets.
 *
 * IMPORTANT: every dimension here is PROVISIONAL (`provisional: true`). They are planning values for blockout only and are
 * NOT measurements of the real academy. Replace them once the real floor plan is provided (Phase 02 prerequisite).
 * Budgets are provisional targets to be confirmed by measurement in Phase 04/07 (docs/PERFORMANCE_STRATEGY.md).
 *
 * Topology (hub and spoke): exterior → reception; reception ↔ every other interior scene.
 */

const INTERIOR_BUDGET: { desktop: QualityBudget; mobile: QualityBudget } = {
  desktop: { triangles: 500_000, drawCalls: 150, textureMemoryMB: 256, transferSizeMB: 25 },
  mobile: { triangles: 150_000, drawCalls: 60, textureMemoryMB: 96, transferSizeMB: 10 },
};

const INTERIOR_CAMERA: SceneDefinition['camera'] = {
  mode: 'first-person',
  fovDeg: 60,
  near: 0.1,
  far: 100,
  eyeHeightM: 1.6,
};

const INTERIOR_LIGHTING: SceneDefinition['lighting'] = {
  strategy: 'baked-lightmap',
  environmentMap: 'env/interior-neutral',
  shadows: 'baked-only',
};

function interiorRoom(args: {
  id: SceneId;
  title: SceneDefinition['title'];
  purpose: string;
  widthM: number;
  depthM: number;
  receptionEntry: string;
  interactiveObjects: SceneDefinition['interactiveObjects'];
  requiredAssets?: string[];
}): SceneDefinition {
  return {
    id: args.id,
    title: args.title,
    purpose: args.purpose,
    kind: 'interior',
    glbPath: `scenes/${args.id}/${args.id}.glb`,
    requiredAssets: ['character/salesperson', 'env/interior-neutral', ...(args.requiredAssets ?? [])],
    dimensions: { widthM: args.widthM, depthM: args.depthM, heightM: 3.2, provisional: true },
    // Entering from the reception door: 1 m inside the -Z wall, looking into the room (+Z → yaw 180).
    entryPoints: [{ id: 'from-reception', position: [0, 0, -args.depthM / 2 + 1], yawDeg: 180 }],
    // Standard door on the room's -Z wall that leads back to the reception hub.
    exits: [{ id: 'door-reception', toScene: 'reception', toEntryPoint: args.receptionEntry }],
    camera: INTERIOR_CAMERA,
    lighting: INTERIOR_LIGHTING,
    interactiveObjects: [
      { id: 'door-reception', kind: 'door', description: 'Return to the reception hall.' },
      {
        id: 'salesperson-anchor',
        kind: 'character-anchor',
        description: 'Where the guide stands when presenting.',
      },
      ...args.interactiveObjects,
    ],
    loading: { strategy: 'on-enter', prefetch: ['reception'] },
    budgets: INTERIOR_BUDGET,
  };
}

export const SCENE_REGISTRY: readonly SceneDefinition[] = [
  {
    id: 'academy-exterior',
    title: { uz: 'Akademiya binosi', ru: 'Здание академии', en: 'Academy building' },
    purpose: 'First impression and entrance; establishes the academy brand before entering.',
    kind: 'exterior',
    glbPath: 'scenes/academy-exterior/academy-exterior.glb',
    requiredAssets: ['env/exterior-sky'],
    dimensions: { widthM: 40, depthM: 40, heightM: 15, provisional: true },
    entryPoints: [{ id: 'street', position: [0, 0, 15], yawDeg: 0 }],
    exits: [{ id: 'main-entrance', toScene: 'reception', toEntryPoint: 'main-entrance' }],
    camera: { mode: 'orbit-limited', fovDeg: 50, near: 0.5, far: 500, eyeHeightM: 1.6 },
    lighting: { strategy: 'dynamic-sun', environmentMap: 'env/exterior-sky', shadows: 'realtime-key' },
    interactiveObjects: [
      { id: 'main-entrance', kind: 'door', description: 'Enter the academy (loads reception).' },
      { id: 'academy-sign', kind: 'info-point', description: 'Academy name and short introduction.' },
    ],
    loading: { strategy: 'preload', prefetch: ['reception'] },
    budgets: {
      desktop: { triangles: 400_000, drawCalls: 120, textureMemoryMB: 192, transferSizeMB: 20 },
      mobile: { triangles: 120_000, drawCalls: 50, textureMemoryMB: 64, transferSizeMB: 8 },
    },
  },
  {
    id: 'reception',
    title: { uz: 'Qabulxona', ru: 'Ресепшн', en: 'Reception' },
    purpose:
      'Hub scene: salesperson greeting, visitor type selection, needs assessment, access to every room.',
    kind: 'interior',
    glbPath: 'scenes/reception/reception.glb',
    requiredAssets: ['character/salesperson', 'env/interior-neutral'],
    dimensions: { widthM: 12, depthM: 10, heightM: 3.2, provisional: true },
    entryPoints: [
      { id: 'main-entrance', position: [0, 0, 4], yawDeg: 0 },
      { id: 'from-frontend-lab', position: [-5, 0, -2], yawDeg: 90 },
      { id: 'from-backend-lab', position: [-5, 0, 2], yawDeg: 90 },
      { id: 'from-cybersecurity-lab', position: [5, 0, -2], yawDeg: -90 },
      { id: 'from-project-gallery', position: [5, 0, 2], yawDeg: -90 },
      { id: 'from-consultation-room', position: [-2, 0, -4], yawDeg: 180 },
      { id: 'from-student-zone', position: [2, 0, -4], yawDeg: 180 },
    ],
    exits: [
      { id: 'exit-street', toScene: 'academy-exterior', toEntryPoint: 'street' },
      { id: 'door-frontend-lab', toScene: 'frontend-lab', toEntryPoint: 'from-reception' },
      { id: 'door-backend-lab', toScene: 'backend-lab', toEntryPoint: 'from-reception' },
      { id: 'door-cybersecurity-lab', toScene: 'cybersecurity-lab', toEntryPoint: 'from-reception' },
      { id: 'door-project-gallery', toScene: 'project-gallery', toEntryPoint: 'from-reception' },
      { id: 'door-consultation-room', toScene: 'consultation-room', toEntryPoint: 'from-reception' },
      { id: 'door-student-zone', toScene: 'student-zone', toEntryPoint: 'from-reception' },
    ],
    camera: INTERIOR_CAMERA,
    lighting: { ...INTERIOR_LIGHTING, strategy: 'baked-lightmap+dynamic-key', shadows: 'contact' },
    interactiveObjects: [
      {
        id: 'salesperson-anchor',
        kind: 'character-anchor',
        description: 'Greeting position of the salesperson.',
      },
      { id: 'reception-desk', kind: 'booking-desk', description: 'Opens trial-lesson booking.' },
      { id: 'course-wall', kind: 'course-display', description: 'Overview of published courses.' },
      { id: 'room-directory', kind: 'info-point', description: 'Map / directory for free exploration.' },
    ],
    loading: { strategy: 'preload', prefetch: ['frontend-lab', 'consultation-room'] },
    budgets: INTERIOR_BUDGET,
  },
  interiorRoom({
    id: 'frontend-lab',
    title: { uz: 'Frontend laboratoriyasi', ru: 'Лаборатория фронтенда', en: 'Frontend lab' },
    purpose: 'Shows how frontend lessons are conducted: workstations, lesson video screen, project examples.',
    widthM: 9,
    depthM: 8,
    receptionEntry: 'from-frontend-lab',
    interactiveObjects: [
      { id: 'lesson-screen', kind: 'video-screen', description: 'Plays approved frontend lesson videos.' },
      {
        id: 'student-workstation',
        kind: 'project-display',
        description: 'Example student work on a monitor.',
      },
    ],
  }),
  interiorRoom({
    id: 'backend-lab',
    title: { uz: 'Backend laboratoriyasi', ru: 'Лаборатория бэкенда', en: 'Backend lab' },
    purpose: 'Shows backend lessons: server/API concepts, lesson video screen, project examples.',
    widthM: 9,
    depthM: 8,
    receptionEntry: 'from-backend-lab',
    interactiveObjects: [
      { id: 'lesson-screen', kind: 'video-screen', description: 'Plays approved backend lesson videos.' },
      {
        id: 'student-workstation',
        kind: 'project-display',
        description: 'Example student work on a monitor.',
      },
    ],
  }),
  interiorRoom({
    id: 'cybersecurity-lab',
    title: {
      uz: 'Kiberxavfsizlik laboratoriyasi',
      ru: 'Лаборатория кибербезопасности',
      en: 'Cybersecurity lab',
    },
    purpose:
      'Shows cybersecurity lessons in a safe, educational framing: lab setup, lesson video, exercises.',
    widthM: 9,
    depthM: 8,
    receptionEntry: 'from-cybersecurity-lab',
    interactiveObjects: [
      {
        id: 'lesson-screen',
        kind: 'video-screen',
        description: 'Plays approved cybersecurity lesson videos.',
      },
      {
        id: 'lab-wall',
        kind: 'info-point',
        description: 'Explains what students practise and how (ethics first).',
      },
    ],
  }),
  interiorRoom({
    id: 'project-gallery',
    title: {
      uz: 'Talabalar loyihalari galereyasi',
      ru: 'Галерея студенческих проектов',
      en: 'Student project gallery',
    },
    purpose: 'Displays approved student projects with consent-cleared names and media.',
    widthM: 12,
    depthM: 8,
    receptionEntry: 'from-project-gallery',
    interactiveObjects: [
      {
        id: 'project-wall-a',
        kind: 'project-display',
        description: 'Project display slots, filled from the CMS.',
      },
      {
        id: 'project-wall-b',
        kind: 'project-display',
        description: 'Project display slots, filled from the CMS.',
      },
    ],
  }),
  interiorRoom({
    id: 'consultation-room',
    title: {
      uz: 'Ota-onalar bilan maslahat xonasi',
      ru: 'Комната консультаций',
      en: 'Parent consultation room',
    },
    purpose:
      'Quiet room for detailed course explanation to parents: curriculum, evaluation, schedule, price, trial.',
    widthM: 5,
    depthM: 4,
    receptionEntry: 'from-consultation-room',
    interactiveObjects: [
      {
        id: 'presentation-screen',
        kind: 'course-display',
        description: 'Course detail / comparison screen.',
      },
      { id: 'booking-table', kind: 'booking-desk', description: 'Opens the trial-lesson request form.' },
    ],
  }),
  interiorRoom({
    id: 'student-zone',
    title: { uz: 'Talabalar zonasi', ru: 'Студенческая зона', en: 'Student zone' },
    purpose: 'Informal area showing student life and community (content supplied by the academy).',
    widthM: 10,
    depthM: 8,
    receptionEntry: 'from-student-zone',
    interactiveObjects: [
      {
        id: 'community-board',
        kind: 'info-point',
        description: 'Approved photos / events from the academy.',
      },
    ],
  }),
];

export function getScene(id: SceneId): SceneDefinition {
  const scene = SCENE_REGISTRY.find((s) => s.id === id);
  if (!scene) throw new Error(`Scene "${id}" is not registered`);
  return scene;
}
