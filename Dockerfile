# syntax=docker/dockerfile:1

# ---- deps: install dependencies -------------------------------------------
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
# Retry/timeout tuning so a transient network drop mid-download doesn't
# kill the whole build — this dependency set is large enough (tesseract.js,
# pdfjs-dist, several @napi-rs/canvas platform binaries) to be more exposed
# to flaky connections than a small project would be.
RUN npm config set fetch-retries 5 \
  && npm config set fetch-retry-mintimeout 20000 \
  && npm config set fetch-retry-maxtimeout 120000
# `npm ci` installs exactly what package-lock.json pins (reproducible
# builds). The lockfile lists every platform's optional native binaries, so
# the Linux ones (e.g. @napi-rs/canvas-linux-x64-gnu) are still picked
# correctly even if the lockfile was generated on Windows.
RUN npm ci

# ---- builder: generate prisma client + build the app -----------------------
FROM node:22-bookworm-slim AS builder
WORKDIR /app
# Bookworm ships OpenSSL 3.x, and Prisma's own runtime auto-detection of the
# libssl version has repeatedly proven unreliable on slim images (this is a
# well-known Prisma/bookworm-slim interaction) — installing openssl directly
# lets Prisma detect it correctly instead of silently guessing wrong.
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Prisma's client generation only needs the schema, not a live DB connection.
RUN npx prisma generate
# A DATABASE_URL is required for `next build` to not fail if any route is
# statically analyzed at build time; the real value is injected at runtime.
ENV DATABASE_URL="postgresql://postgres:postgres@db:5432/jobfinder"
RUN npm run build

# ---- runner: minimal production image --------------------------------------
FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Same OpenSSL fix as the builder stage — the query engine also runs here at
# request time, not just during the build.
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

# pdflatex compiles the generated CV/cover-letter LaTeX into a PDF at
# request time. These package groups cover every \usepackage the built-in
# templates actually use (enumitem, fontenc, geometry, graphicx, hyperref,
# inputenc, parskip, tikz, titlesec, xcolor) without pulling in texlive-full
# (~5GB).
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends \
     texlive-latex-base \
     texlive-latex-recommended \
     texlive-latex-extra \
     texlive-fonts-recommended \
     lmodern \
     texlive-pictures \
  && rm -rf /var/lib/apt/lists/*

# Chromium for the job-source feature's last-resort headless-rendering
# fallback (puppeteer-core, used only when a page's listings genuinely
# require JavaScript to appear — ATS API detection and plain fetch are
# tried first and cover the common cases). --no-sandbox is required at
# launch time since this container runs without the kernel features
# Chromium's sandbox depends on.
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends chromium \
  && rm -rf /var/lib/apt/lists/*
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
ENV PUPPETEER_SKIP_DOWNLOAD=true

# The Prisma CLI is a devDependency and isn't in the standalone bundle, but
# we need `prisma migrate deploy` (or `db push`) available at container startup.
RUN npm install -g prisma@5.22.0

# Next.js standalone output traces JS-importable dependencies automatically,
# but doesn't copy the public/ folder or non-code assets read via plain fs
# paths at runtime — those are copied explicitly below.
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/prisma ./prisma

# Next's file-tracer builds a *minimal* node_modules by statically
# analyzing imports — but pdfjs-dist and tesseract.js both load files
# (worker scripts, font/cmap data, and in tesseract.js's case even its own
# sub-dependencies like bmp-js) dynamically at runtime rather than via
# static import, which the tracer can't see. We've now hit three separate
# missing-file failures from this. Rather than keep patching individual
# files as they surface, replace the pruned node_modules with a complete,
# real install done natively in this image.
RUN rm -rf node_modules
COPY package.json package-lock.json* ./
RUN npm config set fetch-retries 5 \
  && npm config set fetch-retry-mintimeout 20000 \
  && npm config set fetch-retry-maxtimeout 120000
RUN npm ci --omit=dev
RUN npx prisma generate

# Runtime-generated files (compiled CVs/cover letters, uploaded avatars).
# Owned by the unprivileged "node" user the app runs as (see entrypoint).
RUN mkdir -p public/pdfs public/uploads .next/cache \
  && chown -R node:node public/pdfs public/uploads .next/cache

COPY docker-entrypoint.sh ./
# Strip Windows line endings (a CRLF checkout makes the script fail with a
# confusing "not found" error), then make it executable.
RUN sed -i 's/\r$//' docker-entrypoint.sh && chmod +x docker-entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
