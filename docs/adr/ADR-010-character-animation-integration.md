# ADR-010: Character animation integration

- **Status:** Accepted (2026-12-20)

## Context

The salesperson needs body animation, facial expressions and lip-sync in three.js, authored in Blender.

## Problem

Rig/face representation that reliably survives glTF export and works in three.js.

## Options considered

1. Bone-based face rig.
2. Body armature + shape keys (morph targets) for face and visemes.
3. Third-party avatar platform SDK.

## Decision

Single humanoid armature (≤ 75 deform bones, ≤ 4 influences/vertex) + shape keys: 15 visemes and an ARKit-named
expression subset (≤ 32 morph targets). Actions named `ACT_<id>` with ids from `CHARACTER_ANIMATION_IDS`. Runtime:
AnimationMixer for body, separate layers for expression, visemes, blink and look-at.

## Rationale

Morph targets are first-class in glTF and three.js; viseme names align with common TTS/lip-sync outputs. An enum of
clip ids ties AI actions to assets that actually exist.

## Trade-offs

Morph targets cost memory; facial nuance limited by blendshape count. No retargeting of arbitrary mocap without cleanup.

## Consequences

Phase 03 gate: automated three.js load test + visual checks before integration (BLENDER_CHARACTER_PIPELINE §4).
