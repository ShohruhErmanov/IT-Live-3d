# ADR-005: GLB asset delivery

- **Status:** Accepted (2026-12-20)

## Context

Scenes must load quickly on mobile networks and fit GPU memory budgets.

## Problem

Format, compression and loading granularity for 3D assets.

## Options considered

1. One GLB for the whole academy.
2. Per-room GLBs, Draco geometry, PNG/JPEG textures.
3. Per-room GLBs, Meshopt geometry + KTX2 textures, desktop/mobile variants.

## Decision

Option 3: glTF 2.0 binary per scene (plus shared character/props), `EXT_meshopt_compression` + quantization, KTX2
(UASTC for normals/hero, ETC1S otherwise), separate desktop and mobile exports, content-hashed immutable CDN URLs,
manifest from the API.

## Rationale

Per-room loading keeps first load small. Meshopt decodes faster than Draco and also compresses animation/morph data.
KTX2 stays compressed on the GPU (large memory savings vs PNG). Hashed URLs enable year-long caching and instant
rollback via the manifest.

## Trade-offs

Two variants per asset; KTX2 encoding tooling (KTX-Software) required; room transitions have load moments (mitigated
by prefetch).

## Consequences

Runtime ships MeshoptDecoder and Basis transcoder (self-hosted). Budgets enforced in the pipeline.
