# ADR-011: Asset storage

- **Status:** Accepted (2026-12-20)

## Context

Binary assets (GLB, KTX2, HDR, videos, images, TTS audio) and structured data have different access patterns.

## Problem

Where each kind of data lives; whether Redis is needed.

## Options considered

1. Everything in PostgreSQL (bytea) / on the API server disk.
2. S3-compatible object storage + CDN for binaries, PostgreSQL for metadata; Redis when justified.
3. Third-party media platform for everything.

## Decision

Option 2. Binaries in S3-compatible storage (MinIO locally from Phase 06, cloud bucket in production) behind a CDN with
content-hashed keys; metadata (`room_assets`, lesson/project asset keys) in PostgreSQL; signed URLs for media that may
show minors. **Redis deferred** until the API runs more than one instance (rate-limit store, queues).

## Rationale

Object storage + CDN is cheap, scalable and cache-friendly; metadata in the DB allows versioning and rollback. Redis
adds an operational component with no current need.

## Trade-offs

Two systems to keep consistent (upload → validate → activate workflow handles it). Signed URLs complicate caching for
protected media.

## Consequences

Phase 01 Docker Compose includes only PostgreSQL. Storage provider/region decided in Phase 08 (data residency).
