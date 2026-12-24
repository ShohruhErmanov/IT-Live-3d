# Virtual Salesperson — Character Pipeline

**State (24 December 2026): no character has been modelled.** The web app is ready for one: contract in
`packages/scene-config/src/character.ts`, playback in `apps/web/src/three/receptionist`.

To add a model: export `receptionist.glb` to `blender/exports/web/desktop` and `…/mobile`, run
`pnpm validate:character <file> desktop` and `… mobile`, then enter both file sizes in `RECEPTIONIST_CHARACTER.files`. The empty
`salesperson_spawn` in `build_academy.py` marks the place. It is written to the GLB with the next export; the app uses the registry.

## 1. Requirements

| Requirement | Specification                                                                                                                                  |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Body        | Full-body, realistic-stylized adult professional (avoid uncanny valley: stylization level agreed with the academy on concept art first)        |
| Identity    | **Fictional** person. Must not resemble a real staff member or public figure unless that person gives written consent and the academy approves |
| Clothing    | Professional, academy brand colours when guidelines exist; modelled as part of the mesh (no cloth sim at runtime)                              |
| Proportions | Real-world scale, ~1.65–1.80 m, consistent across all actions                                                                                  |
| Face        | Eye bones or eye blendshapes, eyelids (blink), brows, mouth with visemes                                                                       |
| Budget      | Desktop ≤ 50k triangles, mobile ≤ 20k (LOD1), ≤ 3 materials, 2K textures (1K mobile), ≤ 1.5 MB transfer target (mobile) — provisional          |

## 2. Rig

- One armature `ARM_Salesperson`, humanoid hierarchy compatible with common retargeting (Hips → Spine → Chest → Neck →
  Head; shoulders/arms/hands with fingers; legs/feet). **≤ 75 deforming bones**, max **4 bone influences per vertex**
  (three.js skinning limit; normalized weights).
- Character origin between the feet; faces Blender −Y so it faces glTF +Z after export.
- Rest pose: A-pose; scale applied; no constraints or drivers that the exporter cannot bake (bake actions before export).
- Facial: **shape keys** (exported as glTF morph targets) rather than facial bones, because morph targets are reliably
  supported by three.js. Set:
  - Visemes (lip-sync): `viseme_sil, PP, FF, TH, DD, kk, CH, SS, nn, RR, aa, E, I, O, U` (15, Oculus/OVR-style set).
  - Expressions: subset of ARKit-52 names — `eyeBlinkLeft/Right`, `browInnerUp`, `browDownLeft/Right`,
    `mouthSmileLeft/Right`, `jawOpen`, `eyeWideLeft/Right`, `mouthFrownLeft/Right`.
  - Morph target count ≤ 32 total (GPU/memory); morph normals off unless needed.

## 3. Animations

Action names: `ACT_<id>` where `<id>` ∈ `CHARACTER_ANIMATION_IDS` (`@itla/shared-types`). The AI can request only these.

| Id           | Loop | Length (target) | Notes                                                             |
| ------------ | ---- | --------------- | ----------------------------------------------------------------- |
| `idle`       | yes  | 6–10 s          | subtle breathing, weight shift; base layer                        |
| `greeting`   | no   | 2–3 s           | wave / welcoming gesture, returns to idle pose                    |
| `talking`    | yes  | 4–8 s           | upper-body gestures; face driven by visemes separately            |
| `listening`  | yes  | 4–6 s           | attentive, slight nods                                            |
| `thinking`   | yes  | 3–5 s           | used while waiting for LLM response                               |
| `walking`    | yes  | 1 cycle         | in-place (root motion stripped); NavigationManager moves the root |
| `pointing`   | no   | 2 s             | points forward-right; runtime IK/aim aligns to target (Phase 04)  |
| `goodbye`    | no   | 2–3 s           | farewell gesture                                                  |
| `waving`     | no   | 2 s             | wave without words                                                |
| `explaining` | yes  | 4–8 s           | open hands, calmer than `talking`                                 |

Only `idle` is required. A missing clip is replaced by a similar one (`CLIP_FALLBACK`).

Body animations must not key the face shape keys (face is controlled at runtime by expression + lip-sync layers).

## 4. Runtime compatibility (must be validated, not assumed)

A Blender rig does not automatically work in three.js. **Gate**: a test GLB with the rig + all actions + shape
keys must pass:

1. glTF-Validator: 0 errors.
2. three.js load test (automated, headless browser): skeleton bone count, all clips present with expected names,
   morph target dictionary contains all viseme and expression names.
3. Visual check in the web app: no skin tearing, correct facing direction, feet on floor, clip transitions (crossfade
   0.2–0.4 s) without popping.
4. Performance: character alone ≤ 2 ms GPU on mobile reference device.

Only after this gate is the character integrated into rooms.

## 5. Production steps

Concept art & approval → base mesh → retopology (quad, animation-friendly loops) → UV → texturing (PBR, 2K) → rig
→ weight paint → shape keys → animation (hand-keyed or mocap cleanup) → bake actions → validation → export
(`receptionist.glb`, desktop + mobile LOD) → runtime test.

## 6. Legal/ethical

Voice and likeness: if a real person's voice or face is used (or cloned), written consent and academy approval are
mandatory. The assistant always discloses that it is an AI assistant when asked and in the greeting.
