# infrastructure/

Deployment and local-environment definitions. Application code never lives here.

| Path                        | Purpose                                                                                                       | Phase |
| --------------------------- | ------------------------------------------------------------------------------------------------------------- | ----- |
| `docker/docker-compose.yml` | Local PostgreSQL 18 (host port 5433, bound to 127.0.0.1)                                                      | 01    |
| `render/`                   | Image for the trial installation on Render, defined in `/render.yaml` ([guide](../docs/DEPLOYMENT_RENDER.md)) | 06    |
| `docker/` (later)           | Production Dockerfiles for `apps/api`; static hosting config for `apps/web`, `apps/admin`                     | 08    |
| `iac/` (later)              | Infrastructure as code for the chosen cloud (database, object storage, CDN, secrets)                          | 08    |

Object storage (MinIO locally) and Redis are intentionally **not** included yet — see ADR-011.
