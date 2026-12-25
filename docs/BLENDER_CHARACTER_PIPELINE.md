# Virtual Salesperson — Character Pipeline

**State (25 December 2026): the receptionist exists, stands in the academy and walks through it.** She is a fictional woman of about 28 with black hair and
a dark blue suit. No photo of a real person was used. Sections 1 to 6 are the requirements; this part describes what was built.

| What              | Where                                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| Build script      | `blender/scripts/build_receptionist.py` (body, clothes, rig, shape keys), `receptionist_motion.py` (all movements) |
| Raw files         | `blender/exports/characters/receptionist_{desktop,mobile}.glb`                                                     |
| Files for the web | `blender/exports/web/{desktop,mobile}/receptionist.glb`, made by `scripts/optimize-character.mjs`                  |
| Contract          | `packages/scene-config/src/character.ts`                                                                           |
| Playback          | `apps/web/src/three/receptionist`, mouth shapes in `apps/web/src/features/receptionist/voice/mouth-shape.ts`       |

### Sources and licence

MakeHuman body and clothes through the Blender add-on [MPFB](https://extensions.blender.org/add-ons/mpfb/) 2.0.18 (GPL; its output is
free) and five [asset packs](https://static.makehumancommunity.org/assets/assetpacks.html) that are published under **CC0**:
`system_assets`, `suits01`, `skins01`, `faceunits01`, `visemes02`. They are not in the repository.

### Build it again

1. Install MPFB into a Blender profile of its own, so that the normal Blender settings stay untouched, and unpack every pack into
   `<assets>/<pack>/x`.
2. `BLENDER_USER_RESOURCES=<profile> blender -b --factory-startup -P blender/scripts/build_receptionist.py -- <assets> blender/exports/characters`
3. `pnpm academy:character`
4. `pnpm validate:character blender/exports/web/desktop/receptionist.glb desktop`, then the same for `mobile`.

### Result

|            | Desktop     | Mobile       | Limit           |
| ---------- | ----------- | ------------ | --------------- |
| Triangles  | 47,810      | under 20,000 | 50,000 / 20,000 |
| File       | 1,071,152 B | 716,228 B    | about 1.5 MB    |
| Shape keys | 16          | 16           | 32              |

A visitor on a slow or metered connection gets the mobile file. If the file cannot be loaded, the conversation works without a figure.

### Mouth

With ElevenLabs the times of the letters choose between all eight shapes (`voice/mouth-track.ts`). Azure sends no times for Uzbek; then the
mouth is driven by the sound itself: loudness opens it, and the balance of low, middle and high
frequencies chooses between four shapes (open, wide, round, hiss). This looks like speech but is **not** phoneme-exact lip sync.

### Known limits of the model

- Hair and clothes move with the body only; there is no cloth or hair simulation. The figure is stylised, not photorealistic.
- The step clips move on the spot; the web app moves the figure and sets them to the distance covered. The arms do not touch the handrail.
- The stairs follow the geometry of the treads. Measured joint angles of people on stairs could not be read (the papers were not freely
  accessible), so climbing and descending are **not** checked against such data, unlike walking on the level.

### Motion

Rebuilt on 25 December 2026, after a visitor's recording showed the figure trembling.

**Cause of the trembling.** Blender had exported splines (values and tangents). The Meshopt filter of the web file treats every
quaternion as a rotation and makes it one unit long, tangents too. Between two keys every bone was thrown aside, 15 times a second:
about 20 mm for the head while she stood still. The raw file was fine, and only the raw file had been tested. Now all keys are linear at
30 per second, `optimize-character.mjs` refuses splines, and `figure-motion.test.ts` measures the finished web file.

**What the walk is based on.**

| Source                                                                                                                    | Used for                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| [Moissenet et al. 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6606631), Scientific Reports                             | Angles of hip, knee and ankle over the cycle for her speed, age and build                                  |
| [Mirelman et al. 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4549059), PLoS One                                        | Swing of the arms, turn of the trunk                                                                       |
| [Walk cycle of a young woman, slow motion with grid](https://www.youtube.com/watch?v=G8Veye-N0A4), watched frame by frame | Hips rise and sink by about 4 cm, sway by 2.5 to 3 cm, still head, feet on one line, roll from heel to toe |
| [Hand gestures in public speaking](https://www.youtube.com/watch?v=4ffl4T5FYcY), watched frame by frame                   | A gesture opens in about 0.5 s, is held for about 2 s with small beats, closes in 0.5 s, then a rest       |

Two gaits come from this: `walking` (1.15 m/s, 1.08 s per cycle) and `ACT_strolling` (0.55 m/s, 1.42 s). They differ from the published
angles by 4 to 6 degrees (hip 3.9, knee 5.9, ankle 4.5 at 1.15 m/s); the authors give 2.5 to 6.3 degrees for their own model. Numbers
read from the videos are estimates from pixels.

**What the web app adds** (`three/receptionist`):

- `character-animator.ts` mixes both gaits by speed, follows the distance covered, and fades softly between gestures. She looks where she
  goes, glances back at the visitor now and then, and turns chest, neck and head together.
- `foot-planter.ts` holds a standing shoe in its place and bends the leg to reach it, in curves, at the start and at the stop. Turning on
  the spot is done with small steps. The hips lag a little behind changes of speed.
- `guide-walker.ts` sets off and stops within about two steps, slows down in sharp curves and before stairs.

**Measured** on the whole tour with the web file (`figure-motion.test.ts`, change of the way per frame at 60 frames per second): head at most
3 mm, a carrying foot slides by 0 mm per second in the median and stays below 50 in nine of ten frames.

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

| Id           | Loop | Length (target) | Notes                                                            |
| ------------ | ---- | --------------- | ---------------------------------------------------------------- |
| `idle`       | yes  | 6–10 s          | subtle breathing, weight shift; base layer                       |
| `greeting`   | no   | 2–3 s           | wave / welcoming gesture, returns to idle pose                   |
| `talking`    | yes  | 4–8 s           | upper-body gestures; face driven by visemes separately           |
| `listening`  | yes  | 4–6 s           | attentive, slight nods                                           |
| `thinking`   | yes  | 3–5 s           | used while waiting for LLM response                              |
| `walking`    | yes  | 1 cycle         | in-place (root motion stripped); `GuideWalker` moves the root    |
| `pointing`   | no   | 2 s             | points forward-right; runtime IK/aim aligns to target (Phase 04) |
| `goodbye`    | no   | 2–3 s           | farewell gesture                                                 |
| `waving`     | no   | 2 s             | wave without words                                               |
| `explaining` | yes  | 4–8 s           | open hands, calmer than `talking`                                |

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
