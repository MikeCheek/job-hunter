#!/bin/sh
set -e

echo "Syncing database schema..."
# The project has no prisma/migrations directory yet, so `db push` is used
# to sync the schema directly. If you add real migrations later, swap this
# for: npx prisma migrate deploy
npx prisma db push --skip-generate --accept-data-loss

echo "Starting Next.js..."
exec node server.js
