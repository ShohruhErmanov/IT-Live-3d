# Trial installation on Render (free plan)

One public address for showing the academy to others. It is **not** the production installation: Render itself advises against its
free plan for that, and the list in [PHASE_04_SECURITY_AND_PRIVACY §5](PHASE_04_SECURITY_AND_PRIVACY.md) is still open.

## 1. What runs where

| Part                     | Where                                                                                                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Website and API          | One free web service, built from [`infrastructure/render/Dockerfile`](../infrastructure/render/Dockerfile). Caddy serves the site and passes `/api` on, so there is one address |
| Database                 | Free Render Postgres 18, reachable from the service only                                                                                                                        |
| Definition of both       | [`render.yaml`](../render.yaml)                                                                                                                                                 |
| Admin app, staff API     | Not installed. `/api/v1/admin` answers 404 from the internet, because staff logins have no second factor yet                                                                    |
| Keys (voice, AI, others) | Only in the dashboard of Render, never in the repository                                                                                                                        |

## 2. First installation

1. The commit with `render.yaml` is on `master` at GitHub.
2. Open an account at [render.com](https://render.com), preferably with GitHub.
3. **New → Blueprint**, choose the repository `IT-Live-3d`. Render finds `render.yaml` and shows one web service and one
   database, both "Free". **Apply**.
4. When the service is "Live", its address (`https://….onrender.com`) is at the top of its page.
5. Voice, if wanted: service → **Environment** → add `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID`. Give the key a credit limit at
   ElevenLabs first, because every visitor uses it. Without the two the receptionist answers in writing.

Every push to `master` installs the new version, except when only documents or renders changed.

## 3. Limits of the free plan

From [Render's documentation](https://render.com/docs/free), read on 2026-12-26:

| Limit                                                   | Effect here                                                                                                               |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Sleeps after 15 minutes without visitors                | The next visitor waits about a minute                                                                                     |
| Files are lost whenever it sleeps                       | Speech made for the tour is lost and made again, i.e. paid again: about 3,400 characters for a whole tour in one language |
| The database expires 30 days after it was created       | Deleted 14 days later. Conversations and requests are gone, the building still works. For a new one see section 4         |
| No backups of the database                              | Nothing important may live only here                                                                                      |
| 5 GB of traffic a month                                 | A first visit loads about 11 MB on a computer and 6 MB on a phone, so roughly 400 to 800 first visits                     |
| 750 hours a month, 512 MB of memory, 0.1 of a processor | Enough for one service that is always on                                                                                  |

Without a payment method Render stops the free services at a limit instead of charging.

## 4. Later

- **Database expired:** delete `itla-db` in the dashboard, then Blueprint → **Manual sync**. The new one is empty; its tables are
  created at the next start.
- **Read requests of visitors:** allow your own address in the database page (**Networking**), then start the API and the admin app on
  your computer with `DATABASE_URL` set to its external address. Close the access again afterwards. More convenient: the
  Telegram message about every new request (`NOTIFY_TELEGRAM_*`).
- **Something does not work:** service → **Logs**. `No database` means that the API runs without one.

## 5. How a start works

[`start.sh`](../infrastructure/render/start.sh) starts Caddy, then [`migrate.mjs`](../infrastructure/render/migrate.mjs) compares the migrations
in the image with those in the database and calls Prisma only if one is missing, then the API starts. If Caddy or the API ends, the
container ends and Render starts it again. The visitor's address for the rate limits comes from the header `CF-Connecting-IP`,
which Cloudflare in front of Render sets.

To try the image locally:

```bash
docker build -f infrastructure/render/Dockerfile -t itla-render .
docker run --rm -p 10000:10000 --memory 512m -e RENDER_EXTERNAL_URL=http://127.0.0.1:10000 -e DATABASE_URL=… itla-render
```
