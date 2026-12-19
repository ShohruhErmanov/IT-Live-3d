# tests/

Cross-workspace tests that do not belong to a single app or package.

| Folder (planned) | Purpose                                                                                                             | Phase   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------- | ------- |
| `e2e/`           | Playwright visitor-journey tests (landing → reception → booking) against web + api                                  | 04 / 07 |
| `assets/`        | Asset-pipeline tests: exported GLBs contain every entry point / interactive object declared in `@itla/scene-config` | 02      |
| `perf/`          | Scripted performance runs (Lighthouse, frame-time capture)                                                          | 07      |

Unit tests live next to the code they test (`*.test.ts`) and run through the root `vitest.config.ts`.
