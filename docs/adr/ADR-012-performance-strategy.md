# ADR-012: Performance strategy

- **Status:** Accepted (2026-12-20)

## Context

Visitors use everything from desktops to mid-range phones; a sluggish 3D tour loses the sale.

## Problem

How to make performance a design constraint rather than a late fix.

## Options considered

1. Single quality level, optimize at the end.
2. Explicit desktop/mobile tiers with budgets as code, measured on reference devices, adaptive runtime downgrades.
3. Server-side rendering/streaming of 3D.

## Decision

Option 2: budgets per scene and tier in `@itla/scene-config` (validated in tests), asset pipeline budget checks,
reference devices, PerformanceManager with adaptive DPR/shadows/post-processing/asset tier, 2D fallback.

## Rationale

Budgets known from blockout prevent expensive rework; adaptive quality protects frame rate on unexpected devices;
2D fallback keeps the sales flow available everywhere.

## Trade-offs

Maintaining two asset variants; some visual compromise on mobile; measurement effort.

## Consequences

All targets are provisional until measured (PERFORMANCE_STRATEGY); exceeding a budget fails the asset export.
