# Frontend Architecture (`apps/web`)

## 1. Goals

- First meaningful paint fast on mobile; 3D downloads only after the visitor chooses to enter.
- 3D runtime isolated from UI: a WebGL failure must never take down chat, booking or navigation UI.
- Every 3D interaction has an accessible DOM equivalent (buttons, lists, captions).
- Academy content is data from the API; the bundle contains no courses, prices or schedules.

## 2. Application structure

```
apps/web/src/
├── main.tsx                 bootstrap: root, global CSS
├── app/                     composition: router, providers, error boundaries, layout
├── features/                vertical feature modules (own UI + hooks + API calls)
│   ├── landing/             landing page, language choice, "enter" CTA          (Phase 01 shell)
│   ├── experience/          3D canvas host, HUD, room navigation UI             (academy walk-through)
│   ├── assistant/           chat panel, voice controls, captions, action dispatcher (Phase 05)
│   ├── courses/             course cards, details, comparison                   (Phase 04)
│   ├── lessons/             lesson video player overlay                         (Phase 04)
│   ├── projects/            student project viewer                              (Phase 04)
│   └── booking/             trial-lesson form with consent                      (Phase 04/06)
├── three/                   framework-light 3D runtime (managers, navigation, loaders)
├── state/                   Zustand stores (UI-level only)
├── api/                     typed API client + TanStack Query hooks              (Phase 04)
└── i18n/                    messages and locale handling
```

Rules:

1. A feature may import from `three/`, `state/`, `api/`, `i18n/` and packages, **not from another feature**. Shared
   pieces move to `@itla/ui` or a shared folder.
2. `three/` never imports React components from `features/`. React → three is one-directional via managers/hooks.
3. Server data is accessed only through `api/` hooks (TanStack Query), never `fetch` inside components.

## 3. Bootstrap & providers

```
<StrictMode>
  <AppErrorBoundary>                 global fallback
    <QueryClientProvider>            Phase 04
      <I18nProvider locale>          Phase 04 (Phase 01: store + t())
        <RouterProvider>             data router, lazy routes
          <SceneErrorBoundary>       around <Canvas> only — falls back to 2D tour
```

## 4. Loading states

| Stage              | UI                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------ |
| App shell (no 3D)  | Landing renders immediately (no three.js in the initial bundle — verified by chunking)     |
| 3D code chunk      | `Suspense` fallback with accessible `role="status"`                                        |
| Scene assets       | Progress from `AssetManager` (bytes loaded / expected from manifest), skippable to 2D mode |
| Assistant response | Typing indicator + "thinking" animation; timeout → retry / handoff message                 |

## 5. Error boundaries

- `AppErrorBoundary` — last resort; reload message.
- `SceneErrorBoundary` (Phase 04) — catches WebGL context loss / asset failures; switches to **2D fallback mode**
  (room list with photos/videos) so the sales flow still works.
- Feature boundaries for assistant and booking so a failure in one does not hide the other.

## 6. Authentication boundaries

The visitor app has **no login**. It receives an anonymous visitor session (HttpOnly cookie set by the API). Staff
authentication exists only in `apps/admin`. No admin code or route is bundled into `apps/web`.

## 7. API clients

Phase 04 adds `api/client.ts`: a thin `fetch` wrapper that prefixes `VITE_API_BASE_URL`, sends `credentials: 'include'`,
parses the `ApiErrorResponse` envelope from `@itla/shared-types`, and validates responses with the shared zod schemas
in development builds.

## 8. Device strategy

`qualityTier` (`desktop` | `mobile`) is detected at start (pointer type, `deviceMemory`, GPU tier probe) and can be
overridden by the visitor. It selects asset variants, DPR range, shadow mode and post-processing (PERFORMANCE_STRATEGY).

## 9. Related documents

[FRONTEND_ROUTES](FRONTEND_ROUTES.md) · [FRONTEND_STATE](FRONTEND_STATE.md) · [FRONTEND_COMPONENTS](FRONTEND_COMPONENTS.md) ·
[THREE_JS_ARCHITECTURE](THREE_JS_ARCHITECTURE.md) · [SCENE_MANAGEMENT](SCENE_MANAGEMENT.md) · [DESIGN_SYSTEM](DESIGN_SYSTEM.md)
