import { Group, Mesh, type MeshStandardMaterial, type Object3D, type Texture } from 'three';
import { applyLightmap, isBaked, prepareLightmap } from './lightmap';
import { shareTextures } from './shared-textures';

/** A door leaf that turns around its hinge; written by scripts/optimize-web-assets.mjs. */
export interface DoorLeaf {
  doorId: string;
  hinge: Group;
  /** Middle of the doorway in plan. */
  middle: readonly [x: number, z: number];
  /** Angle of the open leaf in radians; 0 is closed. */
  openAngle: number;
}

function hang(leaf: Object3D, scene: Group): DoorLeaf {
  const [x, z] = leaf.userData.itla_hinge as [number, number];
  const hinge = new Group();
  hinge.name = `${leaf.name}_Hinge`;
  hinge.position.set(x, 0, z);
  leaf.position.x -= x;
  leaf.position.z -= z;
  leaf.updateMatrix();
  scene.add(hinge.add(leaf));
  return {
    doorId: leaf.userData.itla_door as string,
    hinge,
    middle: leaf.userData.itla_middle as [number, number],
    openAngle: ((leaf.userData.itla_open_deg as number) * Math.PI) / 180,
  };
}

/** Turns a freshly loaded GLB into the module that is shown: lightmap, shared textures, doors on their hinges. */
export function prepareModule(scene: Group, lightMap: Texture): { model: Group; doors: DoorLeaf[] } {
  prepareLightmap(lightMap);
  const scale = scene.userData.itla_light_scale as number;
  const doorNodes: Object3D[] = [];
  const materials = new Set<MeshStandardMaterial>();
  scene.traverse((object) => {
    if (object.userData.itla_door) doorNodes.push(object);
    if (object instanceof Mesh) materials.add(object.material as MeshStandardMaterial);
    object.updateMatrix();
    object.matrixAutoUpdate = false;
  });
  for (const material of materials) {
    shareTextures(material);
    if (isBaked(material)) applyLightmap(material, lightMap, scale);
    // Thin panes need no separate back pass; drawing them once halves their cost.
    if (material.transparent) material.forceSinglePass = true;
  }
  const doors = doorNodes.map((node) => hang(node, scene));
  scene.updateMatrixWorld(true);
  return { model: scene, doors };
}
