# ADR-003: 3D rendering technology

- **Status:** Accepted (2026-12-20)

## Context

Realistic interiors, an animated talking character, mobile support, tight integration with React UI.

## Problem

Which rendering stack and how to organize 3D logic.

## Options considered

1. three.js via React Three Fiber.
2. Babylon.js.
3. PlayCanvas / Unity WebGL / Unreal Pixel Streaming.

## Decision

three.js (~0.187) through @react-three/fiber 9, with per-frame logic in plain TypeScript managers (SceneManager,
AssetManager, CameraManager, LightingManager, NavigationManager, InteractionManager, CharacterManager,
PerformanceManager). WebGL2 baseline; WebGPU renderer evaluated in Phase 07.

## Rationale

Largest ecosystem, excellent glTF/KTX2/Meshopt support, small runtime compared to engines, natural React integration.
Unity/Unreal exports are heavy for mobile; pixel streaming costs server GPUs per visitor. Babylon is capable but would
duplicate React integration work.

## Trade-offs

three.js is a library, not an engine: navigation, collision, state machines are ours to build. Minor versions break
APIs (pinned with `~`).

## Consequences

- Managers are designed for testability without React.
- Character rigs must be validated in three.js before integration (ADR-010).
