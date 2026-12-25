# Phase 04: API

Base `/api/v1`. Schemas are in `@itla/shared-types`; the names below refer to them. Success: `{ data }`, lists also
`meta { limit, nextCursor }`. Errors: `{ error { code, message, requestId, details? } }` as in [API_CONTRACT](API_CONTRACT.md).
Browsers must send cookies (`credentials: 'include'`).

## 1. Visitors

| Method and path                                   | Body                            | Answer                                                    |
| ------------------------------------------------- | ------------------------------- | --------------------------------------------------------- |
| `GET /receptionist/config`                        |                                 | Enabled, mode, voice, languages, consent text and version |
| `GET /courses?locale=`, `GET /courses/:id`        |                                 | Published courses                                         |
| `POST /conversations`                             | `{ locale }`                    | Conversation id and greeting; sets the visitor cookie     |
| `PATCH /conversations/:id`                        | `{ locale }`                    | 204; fixes the language                                   |
| `POST /conversations/:id/messages`                | `{ text, roomId? }`             | `AssistantTurn`, or events (below)                        |
| `POST /conversations/:id/transcriptions`          | `audio/wav`, 16 kHz mono 16 bit | `{ text }`                                                |
| `POST /conversations/:id/messages/:turnId/speech` |                                 | Audio                                                     |
| `GET /tour`                                       |                                 | Phase 05: rooms, stops, texts, version, languages         |
| `GET /tour/:roomId/speech/:part?locale=`          |                                 | Phase 05: sound of one part                               |
| `GET /receptionist/notices/:id/speech?locale=`    |                                 | Phase 06: sound of one fixed notice                       |

Phase 06: the three speech addresses answer `Accept: application/json` with `{ contentType, audio, timing }`, otherwise with the sound alone.
Staff: `POST /admin/speech/renew` (OWNER, ADMIN) makes all kept speech anew.
| `POST /leads` with `Idempotency-Key: <uuid>` | `ConsultationRequestSchema` | `{ requestId, status: 'received' }` |

With `Accept: text/event-stream` a message is answered by `ConversationEvent`s:

```text
data: {"type":"status","status":"searching"}
data: {"type":"status","status":"thinking"}
data: {"type":"turn","turn":{…}}
```

or `{"type":"error","error":{…}}` as the last one.

## 2. Staff

Cookie session. Changes need an `Origin` from `API_CORS_ORIGINS`.

| Method and path                                                                                          | Permission                                 |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `POST /admin/auth/login`, `POST /admin/auth/logout`, `GET /admin/auth/me`                                |                                            |
| `GET /admin/overview`, `GET /admin/usage?days=1..90`                                                     | `viewOverview`                             |
| `GET /admin/errors`                                                                                      | `viewOverview`                             |
| `GET`, `PUT /admin/settings`                                                                             | `manageSettings`                           |
| `GET /admin/rooms` (phase 05)                                                                            | `editContent`                              |
| `PUT /admin/rooms/:id`, `PUT /admin/tour` (phase 05)                                                     | `publishContent`                           |
| `POST /admin/providers/:kind/check`, `POST /admin/notifications/test`, `POST /admin/notifications/retry` | `manageSettings`                           |
| `GET /admin/readiness`, `POST /admin/knowledge/index`                                                    | `editContent`                              |
| `GET`, `POST /admin/courses`, `PUT /admin/courses/:id`                                                   | `editContent`; published: `publishContent` |
| `PATCH /admin/courses/:id/status`                                                                        | `publishContent`                           |
| `GET`, `POST /admin/knowledge`, `PUT /admin/knowledge/:id`, `POST …/:id/index`                           | `editContent`                              |
| `POST /admin/knowledge/:id/transitions`: `submit`, `return`                                              | `editContent`                              |
| The same: `approve`, `retire`                                                                            | `publishContent`                           |
| `GET /admin/leads`, `PATCH /admin/leads/:id`                                                             | `manageLeads`                              |
| `DELETE /admin/leads/:id`                                                                                | `deleteLeads`                              |
| `GET /admin/conversations`, `GET /admin/conversations/:id/messages`                                      | `viewConversations`                        |
| `GET /admin/questions`, `PATCH /admin/questions/:id`                                                     | `editContent`                              |

| Permission          | OWNER | ADMIN | CONTENT_MANAGER | SALES_MANAGER | VIEWER |
| ------------------- | ----- | ----- | --------------- | ------------- | ------ |
| `viewOverview`      | ✔     | ✔     | ✔               | ✔             | ✔      |
| `editContent`       | ✔     | ✔     | ✔               |               |        |
| `publishContent`    | ✔     | ✔     |                 |               |        |
| `viewConversations` | ✔     | ✔     |                 | ✔             |        |
| `manageLeads`       | ✔     | ✔     |                 | ✔             |        |
| `deleteLeads`       | ✔     | ✔     |                 |               |        |
| `manageSettings`    | ✔     | ✔     |                 |               |        |

## 3. Limits

| What          | Per visitor or account | Per address      |
| ------------- | ---------------------- | ---------------- |
| Conversations | 10 an hour             | 60 an hour       |
| Messages      | 20 a minute, 200 a day | 80 a minute      |
| Audio         | 10 a minute            | 40 a minute      |
| Requests      | 5 an hour              | 20 an hour       |
| Login         | 5 in 15 minutes        | 30 in 15 minutes |

Without a database the API starts and answers `503` where it needs one. Without providers `messages` works in guided mode and the audio
routes answer `503`.
