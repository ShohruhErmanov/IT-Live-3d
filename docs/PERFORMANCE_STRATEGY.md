# Performance Strategy

All targets are **provisional** until measured on reference devices in Phase 04/07. Each target has a measurement
method so it can be verified rather than assumed.

## 1. Targets

| Area                                         | Desktop target                             | Mobile target               | Measurement                                                                                                                                                  |
| -------------------------------------------- | ------------------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Landing LCP                                  | ≤ 1.5 s                                    | ≤ 2.5 s (4G, mid-range)     | Lighthouse CI + RUM (`web-vitals`)                                                                                                                           |
| Landing JS (gzip)                            | ≤ 120 KB                                   | ≤ 120 KB                    | Build output in CI; three.js must stay out of the main chunk (lazy `/experience` route). Phase 01 measured **130.1 KB** — over target, see completion report |
| INP                                          | ≤ 200 ms                                   | ≤ 200 ms                    | RUM                                                                                                                                                          |
| Enter → reception interactive                | ≤ 4 s (cable)                              | ≤ 8 s (4G)                  | Custom timing mark `scene_ready`                                                                                                                             |
| Room transition (prefetched)                 | ≤ 1 s                                      | ≤ 2 s                       | `scene_ready − exit_clicked`                                                                                                                                 |
| Scene GLB transfer                           | ≤ 25 MB                                    | ≤ 10 MB                     | Asset pipeline budget check                                                                                                                                  |
| GPU texture memory                           | ≤ 256 MB                                   | ≤ 96 MB                     | `renderer.info.memory` + KTX2 size estimate                                                                                                                  |
| Frame rate                                   | 60 fps (p95 frame ≤ 22 ms)                 | 30 fps stable (p95 ≤ 40 ms) | PerformanceManager frame sampling; scripted camera path                                                                                                      |
| Draw calls                                   | ≤ 150                                      | ≤ 60                        | `renderer.info.render.calls`                                                                                                                                 |
| JS heap (experience)                         | ≤ 400 MB                                   | ≤ 250 MB                    | Chrome performance memory, after visiting all rooms (leak check)                                                                                             |
| Assistant text turn                          | first token p50 ≤ 1 s, full turn p95 ≤ 4 s | same                        | Server timing + client marks                                                                                                                                 |
| Voice turn (speech end → assistant speaking) | p50 ≤ 2.5 s, p95 ≤ 5 s                     | same                        | Client marks                                                                                                                                                 |

Measured values: [PHASE_03_INTERACTIVE_3D_REPORT §6](PHASE_03_INTERACTIVE_3D_REPORT.md). The landing JS is now 139 KB, over the target.

## 2. Reference devices

Desktop: laptop with integrated GPU (Intel Iris Xe or Radeon 780M — the dev machine's iGPU can be forced for testing).
Mobile: one mid-range Android (~4 GB RAM, Adreno 6xx/Mali-G7x class) and iPhone 12 or newer. The RTX 4060 dev GPU is
**not** a reference device (too fast to reveal problems).

## 3. Techniques

| Layer            | Technique                                                                                                                                    |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Delivery         | Per-room GLBs, content-hashed immutable CDN URLs, Meshopt + KTX2, HTTP/2+, Brotli for JS                                                     |
| Loading          | Lazy experience chunk, preload reception, network-only prefetch of likely next rooms, `renderer.compileAsync` before reveal                  |
| Rendering        | Baked lighting, ≤ 1 realtime shadow, instancing, merged static meshes, frustum culling, limited transparency, on-demand frame loop when idle |
| Adaptive quality | DPR range per tier; PerformanceManager downgrades (DPR → shadows → post-processing → mobile assets) after 5 s below threshold                |
| Memory           | Reference-counted asset cache; dispose on leave; shared character/env cached                                                                 |
| AI latency       | Streaming responses, `thinking` animation immediately, TTS chunk streaming, TTS cache for repeated phrases (greetings)                       |

## 4. Budgets as code

Scene budgets live in `@itla/scene-config` and are validated in unit tests (mobile ≤ desktop). In Phase 02 the asset
pipeline compares measured GLB metrics (glTF-Validator `info`: triangles, draw calls, materials) against these budgets and
fails the export when exceeded.

## 5. Trade-offs

Visual fidelity is spent where visitors look (reception, salesperson face, lab screens) and saved elsewhere (exterior
detail, distant props). Baked lighting trades flexibility for quality and speed. Mobile assets are a separate export to
keep frame rate stable instead of a single compromise asset.
