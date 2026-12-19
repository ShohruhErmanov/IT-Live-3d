# ADR-007: Database selection

- **Status:** Accepted (2026-12-20)

## Context

Relational data (courses, modules, leads, bookings), localized JSON content, retention jobs, possible vector search for
knowledge retrieval.

## Problem

Database and access layer.

## Options considered

1. PostgreSQL + Prisma.
2. PostgreSQL + Drizzle/Kysely.
3. MongoDB.

## Decision

PostgreSQL 18 with Prisma ORM 7 (schema in `apps/api/prisma/schema.prisma`, config in `prisma.config.ts`).

## Rationale

Strong integrity (FKs, unique constraints, CHECKs), JSONB for localized fields, full-text search and `pgvector` for
retrieval without another datastore. Prisma gives readable schema, migrations and typed queries.

## Trade-offs

Prisma can't express CHECK constraints or some indexes (raw SQL in migrations); ORM abstraction cost for complex
reporting queries (use typed raw SQL there).

## Consequences

Local container on port 5433 (host PostgreSQL occupies 5432). First migration in Phase 06 adds CHECK constraints.
