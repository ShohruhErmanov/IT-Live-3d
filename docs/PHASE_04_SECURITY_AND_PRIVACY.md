# Phase 04: security and privacy

## 1. Threats and measures

| Threat                                        | Measure                                                                                                                                                      |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Provider key leaks                            | Keys only in the environment of the API. Never in the database, in answers, in logs or in `VITE_` variables. The admin app shows only "connected" or not     |
| Prompt injection by visitors                  | Visitor text and sources stand in blocks with a random tag and are declared as data. The model has no tools. Its output is a form that the server checks     |
| Prompt injection through documents            | Only approved documents are used, and only OWNER and ADMIN approve                                                                                           |
| Invented prices or promises                   | Answer check, see the [architecture](PHASE_04_AI_RECEPTIONIST_ARCHITECTURE.md) section 3                                                                     |
| AI moves or controls something forbidden      | Fixed list of actions, room ids as enum, checked twice, movement only after a click                                                                          |
| Reading other people's conversations          | Random visitor token in an HttpOnly cookie, only its hash stored; every query is limited to the owner; foreign ids answer 404                                |
| Staff account taken over                      | argon2id, 12 characters or more, 5 attempts per 15 minutes, same answer and same time for unknown accounts, session ends at once when the account is blocked |
| Forged requests from other sites              | `SameSite=Strict`, `Origin` allowlist for every change                                                                                                       |
| Too many rights                               | Every staff route names a permission; a route without one is closed                                                                                          |
| Cost attacks                                  | Limits per visitor and address, daily limit for model answers, 1,000 characters per message, 30 seconds per recording                                        |
| Requests become public through a notification | Message without personal data; channels and groups with a public name are refused before every message                                                       |
| Injection into SQL or HTML                    | Parameterised queries, React escaping, plain text answers                                                                                                    |

## 2. Personal data

| Data                 | Why                     | Kept for (default)                                 |
| -------------------- | ----------------------- | -------------------------------------------------- |
| Visitor cookie       | Continue a conversation | 90 days                                            |
| Conversation text    | Answers, improvement    | 180 days, but at most as long as the visitor       |
| Open questions       | Fill gaps               | Same as the conversation                           |
| Request with contact | Call back               | 365 days, or until staff delete it                 |
| Voice recordings     | Recognition             | Not stored                                         |
| Usage of providers   | Cost                    | 400 days, no personal data                         |
| Server errors        | Repair                  | 90 days; route and request number, no visitor text |

- Telephone numbers and e-mail addresses are removed from chat messages before storing and before sending. **Names are not
  recognised** and stay in the text if a visitor types them.
- About a child only an age range is asked, never name, school, address or date of birth.
- Expired data is deleted at the start of the API and once a day.

## 3. Consent

The form cannot be sent without a tick, which is never set in advance. The exact text, its version and the time are stored with the
request. If the text changes, an old version is refused and the visitor sees the new one.

A request is stored as a **request**. Nothing in the system can say that a lesson is booked.

## 4. Audit log

Login, changes to courses, knowledge and settings, received requests, opened lists of requests, status changes, deletions and opened
conversations. It holds ids and no contact data.

## 5. Before going live

1. Approval of the consent text, the retention periods and the transfer of texts and recordings to providers abroad by a lawyer who
   knows the law of Uzbekistan on personal data. The present texts are drafts.
2. HTTPS, one site for web, admin and API, `NODE_ENV=production`, `API_TRUST_PROXY` set to the real number of proxies.
3. A second factor for OWNER and ADMIN.
4. A test of prompt injection with the real model. So far only a simulated model was used.
5. Tested database backups.
6. Claude Opus 5.6, the default model, requires that the provider keeps requests for 30 days.
