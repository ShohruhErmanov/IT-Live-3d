# One image with the website and the API for a free web service of Render (docs/DEPLOYMENT_RENDER.md).
# Context: the root of the repository. The admin app is not part of it.

FROM node:26-alpine AS build
RUN npm install --global pnpm@10.34.9
WORKDIR /repo
# Manifests first: the packages are only downloaded again when one of these files changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/admin/package.json apps/admin/
COPY packages/scene-config/package.json packages/scene-config/
COPY packages/shared-config/package.json packages/shared-config/
COPY packages/shared-types/package.json packages/shared-types/
COPY packages/ui/package.json packages/ui/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @itla/api prisma:generate \
  && pnpm build:packages \
  && pnpm --filter @itla/api --filter @itla/web run build \
  && find apps/web/dist -name '*.map' -delete
# `--legacy`: the workspace packages are copied into node_modules instead of linked. Prisma itself comes along as a peer of
# its client; the link puts it where migrate.mjs and prisma.config.ts look for it.
RUN pnpm --filter @itla/api deploy --prod --legacy /api \
  && ln -s .pnpm/node_modules/prisma /api/node_modules/prisma \
  && node /api/node_modules/prisma/build/index.js --version >/dev/null

FROM caddy:2-alpine AS caddy
# A plain copy loses the right to open ports below 1024. It is not needed, and some hosts refuse to start such a file.
RUN cp /usr/bin/caddy /caddy

FROM node:26-alpine
# The migration engine of Prisma needs OpenSSL.
RUN apk add --no-cache openssl
ENV NODE_ENV=production PORT=10000 XDG_CONFIG_HOME=/tmp XDG_DATA_HOME=/tmp SPEECH_CACHE_DIR=/tmp/speech
WORKDIR /app
COPY --from=caddy /caddy /usr/local/bin/caddy
COPY --from=build /api/package.json /api/prisma.config.ts ./
COPY --from=build /api/prisma ./prisma
COPY --from=build /api/node_modules ./node_modules
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/apps/web/dist /srv/web
COPY infrastructure/render/Caddyfile infrastructure/render/start.sh infrastructure/render/migrate.mjs ./
USER node
EXPOSE 10000
CMD ["sh", "start.sh"]
