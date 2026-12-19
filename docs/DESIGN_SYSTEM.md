# Design System

## 1. Status

The palette in `packages/ui/src/theme.css` is **provisional**: a neutral technology look until the academy supplies its
official brand guidelines (logo, colours, typefaces). Replacing it is a token change — components reference tokens only.

## 2. Token layers

| Layer                          | Where                       | Example                                                 |
| ------------------------------ | --------------------------- | ------------------------------------------------------- |
| Primitive tokens               | `@theme` in `theme.css`     | `--color-brand-600`, `--radius-panel`                   |
| Tailwind utilities (generated) | Tailwind v4                 | `bg-brand-600`, `rounded-panel`                         |
| TS mirror (for 3D)             | `packages/ui/src/tokens.ts` | `colorTokens['brand-500']` used for highlight materials |

`tokens.test.ts` fails if the CSS and TS values drift and checks WCAG AA contrast of text/surface pairs.

## 3. Accessibility rules (WCAG 2.2 AA)

- Text contrast ≥ 4.5:1 (body) / 3:1 (large text, UI component boundaries) — tested for current tokens.
- Visible focus ring (`--color-focus-ring`, 3px) on every interactive element; never remove outlines.
- Touch targets ≥ 44×44 CSS px (`MIN_TOUCH_TARGET_PX`), spacing ≥ 8px between targets.
- `prefers-reduced-motion`: CSS transitions collapse; the 3D camera uses cuts/fades instead of fly-throughs.
- Every 3D-only affordance has a DOM equivalent (exit buttons, object list, captions for speech).
- Captions are on by default for the salesperson's speech; voice is opt-in.

## 4. Typography

`--font-sans`: Inter → Segoe UI → system. Must cover Latin (Uzbek Latin incl. `oʻ`, `gʻ`, `ʼ`) and Cyrillic (Russian,
Uzbek Cyrillic if ever needed). Self-host the font (no third-party font CDN, privacy). Font subset per locale in Phase 04.

## 5. Layout zones (experience screen)

```
┌───────────────────────────────────────────────┐
│ top-left: room title / map       top-right: language, quality, mute │
│                                               │
│                3D canvas                      │
│                                               │
│ bottom-left: navigation (joystick on mobile)  bottom-right: assistant panel │
│ bottom-center: captions                        │
└───────────────────────────────────────────────┘
```

On mobile the assistant panel becomes a bottom sheet; captions sit above it; the joystick is hidden while the sheet is open.

## 6. Components (planned, Phase 04/06)

Built on an accessible primitive library (decision in Phase 04: React Aria Components vs Radix), styled with tokens:
`Button`, `IconButton`, `Dialog`, `Sheet`, `Tabs`, `Select`, `TextField`, `Checkbox` (consent), `Toast`, `ProgressBar`,
`CourseCard`, `ChatBubble`, `Caption`. Catalogue in [FRONTEND_COMPONENTS](FRONTEND_COMPONENTS.md).

## 7. 3D visual language

- Highlight of interactive objects: emissive rim using `accent-500`, never colour-only (also cursor change + label).
- In-world screens use real lesson/project media supplied by the academy; placeholders are visibly marked as such.
