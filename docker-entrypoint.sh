#!/bin/sh
set -e

# The container starts as root only to fix ownership of the mounted volumes
# (volumes created by older versions of this image are root-owned), then
# re-executes this script as the unprivileged "node" user. The app — and
# pdflatex/Chromium, which process untrusted input — never run as root.
if [ "$(id -u)" = "0" ]; then
  chown -R node:node public/pdfs public/uploads 2>/dev/null || true
  if command -v setpriv >/dev/null 2>&1; then
    exec setpriv --reuid=node --regid=node --init-groups "$0" "$@"
  fi
  echo "WARNING: setpriv not available — running as root" >&2
fi

echo "Syncing database schema..."
if [ -d prisma/migrations ] && [ -n "$(ls -A prisma/migrations 2>/dev/null)" ]; then
  # Versioned migrations, applied in order — never destructive unless a
  # migration you wrote says so.
  if ! output=$(npx prisma migrate deploy 2>&1); then
    echo "$output"
    if echo "$output" | grep -q "P3005"; then
      # P3005 = the database already has tables but no migration history:
      # it was created by an older version of this app with `db push`.
      # Bring it up to the current schema (still refusing anything that
      # would lose data), then record every migration as applied.
      echo "Existing database without migration history — creating a baseline..."
      npx prisma db push --skip-generate
      for dir in prisma/migrations/*/; do
        npx prisma migrate resolve --applied "$(basename "$dir")"
      done
    else
      exit 1
    fi
  else
    echo "$output"
  fi
else
  # No migrations folder — fall back to `db push`, WITHOUT
  # --accept-data-loss: a change that would drop data fails loudly instead.
  npx prisma db push --skip-generate
fi

echo "Starting Next.js..."
exec node server.js
