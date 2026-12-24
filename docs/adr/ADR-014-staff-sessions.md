# ADR-014: Staff sessions

- **Status:** Accepted (2026-12-24). Replaces the JWT plan of SECURITY_ARCHITECTURE and API_CONTRACT.

## Context

Phase 01 planned a short-lived JWT in the browser plus a refresh cookie. The admin app needs a login from Phase 04 on, because
knowledge, prices and requests of visitors must be protected.

## Problem

How does the API recognise staff, so that an account can be blocked at once and a script on the page cannot steal the login?

## Options considered

1. JWT access token in memory plus rotating refresh cookie.
2. Random session token in an HttpOnly cookie, its hash in the database.
3. An external identity provider.

## Decision

Option 2. 256 random bits, `HttpOnly`, `SameSite=Strict`, `Secure` in production, 12 hours by default. The database holds the
SHA-256 hash only. Role and account state are read on every request. Changes need an `Origin` from the allowlist.
Passwords are hashed with argon2id, which Node has built in since 24.7.

## Rationale

One API and one database: the lookup costs a millisecond, while a JWT would need a signing secret, rotation and a block list to
reach the same result.

## Trade-offs

Every staff request reads the database. The admin app and the API must be on the same site (for example `admin.` and `api.` of
one domain), otherwise the browser does not send the cookie.

## Consequences

`engines.node` is raised to 24.7. A second factor for OWNER and ADMIN is still open and should come before production.
