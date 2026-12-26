#!/bin/sh
# Starts the website first, then brings the database up to date and starts the API. If one of the two servers ends, the
# container ends too and Render starts it again.
set -u

# Render sets this address itself. Only pages of it may change anything.
export API_CORS_ORIGINS="${API_CORS_ORIGINS:-${RENDER_EXTERNAL_URL:?RENDER_EXTERNAL_URL is not set}}"
export API_HOST=127.0.0.1 API_PORT=4000 API_TRUST_PROXY=1

caddy run --config Caddyfile --adapter caddyfile &
site=$!
api=
trap 'kill "$site" $api 2>/dev/null; wait; exit 0' TERM INT

node migrate.mjs || { kill "$site"; exit 1; }

node --enable-source-maps dist/main.js &
api=$!

while kill -0 "$site" 2>/dev/null && kill -0 "$api" 2>/dev/null; do
  sleep 2 &
  wait $!
done
echo 'A server has ended, stopping the container' >&2
kill "$site" "$api" 2>/dev/null
exit 1
