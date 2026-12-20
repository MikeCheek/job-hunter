# Job Hunter

A self-hosted job search and application assistant: search LinkedIn and Adzuna (or describe what you want in plain English), automatically fetch full job descriptions and AI-score them against your profile, generate tailored CVs and cover letters as compiled PDFs, and track everything from first application through offer.

Built with Next.js, PostgreSQL, and your choice of AI provider (OpenRouter, or a local model through Local AI Lab or Ollama) — all data stays in your own database.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/1.png" alt="Profile" /><p align="center"><sub>Profile</sub></p></td>
    <td width="50%"><img src="docs/screenshots/2.png" alt="Job search" /><p align="center"><sub>Describe the job, choose the places, see AI match scores</sub></p></td>
  </tr>
  <tr>
  <td width="50%"><img src="docs/screenshots/3.png" alt="Results of a search" /><p align="center"><sub>Everything a search found, across countries</sub></p></td>
    <td width="50%"><img src="docs/screenshots/4.png" alt="CV builder" /><p align="center"><sub>CV builder</sub></p></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/5.png" alt="The app on a phone" width="260" /><p align="center"><sub>Installed on a phone</sub></p></td>
  </tr>
</table>

## Features

### Job search & research

- **Prompt-based search** — describe the role you want in plain language ("Senior backend engineer, Python or Go, remote-friendly, fintech or healthtech") and it's parsed into structured search parameters automatically. A manual keyword/location mode is also available.
- Searches LinkedIn, and Adzuna with a free API key (**Settings → Integrations**); results are deduplicated across sources and re-searches. Adzuna only gives the first 500 characters of an ad, so its scores are based on those. Indeed blocks searches made by apps, so each search's results link to the same search on Indeed instead.
- **Save button** (sidebar → Save Button) — a bookmark that saves and scores the job page you have open, on almost any site, including Indeed and sites you're signed in to. It reads the page in your browser only when you press it; the app itself doesn't visit the site. If a page is read badly, select the ad's text first.
- **Search many places at once** — add cities (with their country: `Milan, Italy`), countries, or regions: `Europe`, `European Union`, `DACH`, `Nordics`, `Benelux`. Job boards answer badly to "Europe", so a region is searched country by country. `Remote` means remote jobs in the countries you chose, or in your profile's.
- **Results page** (sidebar → Searches) — everything a search found, by match and country, with a spreadsheet export. It shows only what the ads and boards say: a missing salary is "Not stated", ads read only in part are marked, and closed ads and ones that never mention your keywords are set aside. A table says which sources answered in each place, and Indeed links open the same search on each country's own site.
- **Thorough** reads more results in each place and scores every job, not only the best 8. With a local model and many countries, expect hours.
- **Runs as a real background task**, not tied to your browser tab — closing the tab or navigating away doesn't stop it. Progress is polled and resumable from any page; a task interrupted by a server restart is detected and marked failed rather than staying stuck forever.
- Cancellable mid-run.
- **Save searches** to re-run later with one click, or automatically: **Settings → Alerts & Reminders** runs them every day or week and reports the new jobs in the notifications, and by email if a mail server is set up.
- Optional automatic post-search pipeline (toggle per search): fetch the full job description (search results only ever contain a short snippet) and run AI match analysis against your profile.
- Ads in other languages are scored as they are and translated when you open them, so a search doesn't wait for translations you may never read. The original stays one click away.

### AI-powered analysis

- Match scoring against your profile (skills, experience, education) with a plain-language summary, skill gaps, and a recommendation tier.
- Structured extraction of salary range (with its currency, and whether it's per hour, day, month or year), seniority level, job type, and remote status from raw job postings.
- Works with **OpenRouter** (cloud, free-tier models available), **Local AI Lab** or **Ollama** (both fully local/private) — selectable in Settings or via environment variables, with the model list for OpenRouter fetched live so it never goes stale.

### CV & cover letter generation

- LaTeX-based generation, compiled server-side to a real PDF (not an HTML-to-PDF approximation).
- Tailored per job: the AI picks and phrases what matters for the specific posting.
- **Nothing but your profile:** contacts, links, employers, dates, education and skills are filled in from your profile by code, never written by the AI. Its sentences are checked against the profile, and any that mention a figure, a tool or work that isn't there are rewritten or left out, with a note saying so. The check can't judge every nuance, so read a document before sending it.
- If the AI can't be reached, you get a plain document with your profile's own text, a clear notice and a **Try again** button.
- **One page:** when your rules ask for it, the text is made smaller, then shortened, until the document fits.
- **Configurable content rules** (Settings → CV & Cover Letter Rules) — e.g. "max 1 page," "at most 3 projects," "skills most relevant to the role first" — the page and project limits are enforced, the others are instructions to the AI.
- Multiple templates; edit the generated LaTeX directly and re-download.
- Reachable directly from a job listing ("Build CV for this job") — takes you to the builder with that job pre-selected rather than generating blind.

### Profile & sync

- Manual profile editing, or import an existing CV (PDF, including scanned/image-based via OCR) and have it parsed automatically.
- **GitHub sync** — repos, languages (as skills), and README content (stored for the AI to draw on later), with token-based auth so your username doesn't need to be typed in.
- **Kaggle sync** — notebooks, datasets, and competitions (API-based when credentials are configured, best-effort page scraping otherwise).
- **LinkedIn** — a reliable path (import your official LinkedIn data export CSVs) and a best-effort direct-URL sync, which is honest about its real limitation: LinkedIn requires a logged-in session for full profile pages, so this frequently returns little or nothing.
- Every sync goes through a review step — nothing is saved until you pick what to import.
- **Duplicate detection**: an explicit "Check Similarities" pass across your projects/experience, plus automatic merge suggestions during import, so syncing from multiple sources doesn't create duplicate entries.
- **Project grouping** — mark several entries as parts of the same overall project.
- Profile completion percentage shown in the top bar and on the Profile page, distinguishing fields that matter for AI tailoring quality from optional ones.

### Applications, pipelines & companies

- Kanban-style application tracking through a configurable recruitment pipeline.
- **Follow-up reminders** — on an application's follow-up date, in the notifications and by email if a mail server is set up.
- Company tracking, with "Add Company" available directly from a job listing (LinkedIn company-page enrichment, same honesty caveat as profile sync).

### On any device

- Adapts to phones and tablets, and **installs like an app**. See [On your phone](#on-your-phone) to reach it from anywhere through Tailscale.
- When the computer can't be reached, the installed app says what to check.

### Backup

- **Settings → Data Management** downloads everything in one file: profile, jobs and scores, applications, pipelines, companies, CVs, cover letters, their PDFs and settings. **Restore Backup** replaces what's in the app with it, all or nothing.
- API keys and tokens are left out; the ones saved in the app you restore into are kept. The file holds your personal data in plain text, so keep it private.

## Tech stack

- **Framework**: Next.js 16 (App Router, Turbopack)
- **Database**: PostgreSQL via Prisma
- **AI**: OpenRouter, Local AI Lab or Ollama (pluggable — see `src/lib/ai`)
- **Document generation**: LaTeX (`pdflatex`) compiled server-side
- **OCR**: Tesseract.js + pdfjs-dist (for importing scanned CVs)
- **UI**: Tailwind CSS, Base UI, shadcn-style components

## Getting started (Docker — recommended)

This is the primary supported path: it bundles PostgreSQL and (optionally) Ollama alongside the app, with no manual database or LaTeX toolchain setup required.

```bash
cp .env.example .env
# edit .env — at minimum set OPENROUTER_API_KEY if you're using OpenRouter

docker compose up
```

The app will be available at **http://localhost:3000**. To use another port, set `APP_PORT` in `.env`. On first start, the database schema is applied automatically.

If you're using **Ollama** instead of OpenRouter, it runs as its own container (`ollama` service) — no separate install needed. It only starts when you ask for it; set `COMPOSE_PROFILES=ollama` in `.env` to start it every time:

```bash
docker compose --profile ollama up -d
docker compose exec ollama ollama pull llama3.1
```

Then select Ollama as your provider in Settings. Each request asks for a context that fits its text, up to `OLLAMA_MAX_CONTEXT` tokens (32768 by default); lower it if the model runs out of graphics memory.

### On your phone

The app adapts to phones and can be installed like an app. To reach it from anywhere without opening it to the internet or your home network, use [Tailscale](https://tailscale.com) (free for personal use):

1. Set `APP_PASSWORD` in `.env` and restart the app.
2. Install Tailscale on this computer and on the phone, with the same account. HTTPS certificates must be on in Tailscale's admin console (DNS page); without HTTPS, phones can't install the app.
3. On the computer, with your own `APP_PORT`:

   ```bash
   tailscale serve --bg --https=8443 http://127.0.0.1:3000
   ```

4. Open the address it prints on the phone, and choose **Install app** (Chrome) or **Share → Add to Home Screen** (iPhone).

Only devices in your Tailscale network can open it, while the computer is on. Don't use `tailscale funnel`, which makes it public. `tailscale serve status` shows what is shared; `tailscale serve --https=8443 off` stops it. The app keeps nothing on the phone except the login.

### Using Local AI Lab

Local AI Lab runs on the host and serves llama.cpp models over an OpenAI-compatible API. Select **Local AI Lab** in Settings and press **Test**; with the Lab on its usual port, both fields can stay empty.

- **From Docker**, the app reaches it at `host.docker.internal:3500`, so the Lab's `ALLOWED_HOSTS` must include `host.docker.internal`.
- **A stopped model starts by itself** on the first request (the Lab's "start on request" option), which then takes a minute or more.
- **Requests run one at a time**, because parallel ones share a single context window. Answers are sized to the window the Lab reports; 12,000 tokens or more is recommended.
- **Other servers** with the same API (llama.cpp's `llama-server`, LM Studio, vLLM) work too: set the base URL, and the model if the server holds several.

### GPU acceleration for Ollama

The `deploy.resources` GPU block under the `ollama` service in `docker-compose.yml` is enabled by default. If you don't have an NVIDIA GPU, comment it out, otherwise the `ollama` container won't start. Requires the NVIDIA Container Toolkit on Linux, or (on Windows) Docker Desktop with the WSL2 backend and an up-to-date NVIDIA driver — no extra toolkit install needed on Windows, Docker Desktop handles GPU passthrough itself. Without a GPU, Ollama still works, just on CPU.

### Mock data for testing/demos

To try the app without manually building a profile and adding jobs first, `docker-compose.mock.yml` layers a one-shot seeding service on top of the normal setup — it's additive, so your regular `docker compose up` (without this file) is unaffected and still starts from an empty database.

```bash
docker compose -f docker-compose.yml -f docker-compose.mock.yml up -d db
docker compose -f docker-compose.yml -f docker-compose.mock.yml run --rm seed
```

This creates a mock profile (skills, experience, education, projects, certifications, default settings) and a handful of mock job listings — including one already analyzed with a match score and one left unanalyzed, so both states are visible right away. It only runs on an empty database: the app is single-profile, so if any profile already exists (mock or real) the seed does nothing. To reseed from scratch, use **Settings → Clear all data** and re-run it.

The seed script lives at `prisma/seed.ts` — edit it directly if you want different or additional mock data.

## Getting started (local development)

Requires Node.js 22+, PostgreSQL, and a local LaTeX distribution (`texlive` with at least `latex-base`, `latex-recommended`, `latex-extra`, and `fonts-recommended`) for CV/cover-letter PDF generation to work.

```bash
npm install
cp .env.example .env   # point DATABASE_URL at your local Postgres

npx prisma generate
npx prisma migrate deploy   # creates/updates the schema (see "Database migrations" below)

npm run dev
```

For mock data outside Docker, run the same seed script directly once your database is up:

```bash
npm run db:seed
```

## Configuration

All AI/integration configuration can be set either as environment variables (`.env` — read once at startup, shared across the deployment) or in the Settings page (stored per-instance in the database, overrides the environment). Search preferences and content rules are Settings-only.

| Variable                         | Purpose                                                                                                    | Required                                                       |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `DATABASE_URL`                   | PostgreSQL connection string                                                                               | Yes                                                            |
| `OPENROUTER_API_KEY`             | API key from [openrouter.ai](https://openrouter.ai)                                                        | If using OpenRouter                                            |
| `OPENROUTER_MODEL`               | Model ID; the free-model list in Settings is fetched live so this doesn't need to be kept in sync manually | No                                                             |
| `OLLAMA_BASE_URL`                | Where to reach Ollama — set automatically by `docker-compose.yml` when using the bundled service           | If using Ollama                                                |
| `OLLAMA_MODEL`                   | Model name (must be pulled first)                                                                          | If using Ollama                                                |
| `OLLAMA_MAX_CONTEXT`             | Most tokens of context to ask Ollama for (default 32768)                                                   | No                                                             |
| `LOCAL_AI_BASE_URL`              | Where to reach Local AI Lab or another OpenAI-compatible server (default: port 3500 on this computer)      | No                                                             |
| `LOCAL_AI_MODEL`                 | Model name, only for servers that hold several                                                             | No                                                             |
| `LOCAL_AI_API_KEY`               | Only for servers that require a key                                                                        | No                                                             |
| `GITHUB_TOKEN`                   | Personal access token — raises API rate limits and lets your username be detected automatically            | No                                                             |
| `KAGGLE_USERNAME` / `KAGGLE_KEY` | From [kaggle.com/settings](https://www.kaggle.com/settings)                                                | No, but sync falls back to unreliable page-scraping without it |
| `ADZUNA_APP_ID` / `ADZUNA_APP_KEY` | From [developer.adzuna.com](https://developer.adzuna.com), to search Adzuna                                  | No                                                             |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Mail server for job alerts and reminders; without one they only appear in the app                                        | No                                                             |
| `ALERT_EMAIL_TO`                 | Where alerts are sent (default: the email in your profile)                                                 | No                                                             |
| `APP_PASSWORD`                   | Enables a login screen (single shared password)                                                            | Yes, if the app is reachable from anything but your machine     |
| `SECRETS_KEY`                    | Encrypts tokens saved in Settings (AES-256-GCM); keep it stable                                           | Recommended                                                    |
| `ALLOW_PRIVATE_URLS`             | `true` lets server-side fetches reach private/LAN addresses (blocked by default)                          | No                                                             |

## Security

JobFinder is a single-user app. Keep in mind:

- **Ports are bound to `127.0.0.1`** in `docker-compose.yml` (app, Postgres, Ollama), so nothing is reachable from your network by default. If you remove `127.0.0.1:` from the app's port to use it from another device, **set `APP_PASSWORD`** — without it, anyone who can reach the port can read and delete everything.
- **To reach it from your phone, use Tailscale** (see [On your phone](#on-your-phone)) instead of opening the port: the port stays local, the connection is encrypted, and only your own devices get in. Without logging in, only the login page, the app's icons and its install files can be loaded.
- **Cross-site requests are rejected**: state-changing API calls must come from the app's own origin.
- **Stored tokens are write-only**: the GitHub token and the Kaggle and Adzuna keys you save in Settings are never sent back to the browser or included in backups. Set `SECRETS_KEY` to also encrypt them in the database (existing plain-text values are encrypted automatically on the next start).
- **The Save button carries a key**, so only your own button saves without asking; if another website opens the save page, you're asked first.
- **LaTeX is compiled in a restricted mode** (no shell escape, no reading files outside the build directory) because it may contain AI output derived from scraped web pages.
- **URL fetching is limited to public addresses** (job pages, career pages, portfolios), so a crafted URL can't be used to reach the database, Ollama or other internal services.

## Database migrations

The schema is managed with versioned Prisma migrations in `prisma/migrations/`:

- `0_init` — the baseline schema (what earlier versions created with `prisma db push`)
- `20261005000000_review_fixes` — indexes and a cascade fix for pipeline steps
- `20261006000000_indeed_country` — Indeed country setting
- `20261219000000_local_ai_lab` — Local AI Lab address and model
- `20261219100000_salary_period` — what a salary is paid per; clears the wrong USD label on jobs that never mention dollars
- `20261219200000_adzuna_reminders_ad_text` — Adzuna keys, follow-up reminders, and which ads still need translating
- `20261219210000_search_targets` — where each search looked and how it went; a job's country, and whether its ad is closed

**Docker:** the container runs `prisma migrate deploy` on every start. If it finds an existing database that was created with `db push` (no migration history, Prisma error `P3005`), it brings it up to date with a non-destructive `db push` and records the migrations as applied — a one-time, automatic baseline. Nothing is ever dropped automatically.

**Local development:** `npm run db:migrate` applies pending migrations (and creates a new one after you edit `schema.prisma`). If your local database was created with `db push` before migrations existed, baseline it once:

```bash
npx prisma db push
npx prisma migrate resolve --applied 0_init
npx prisma migrate resolve --applied 20261005000000_review_fixes
npx prisma migrate resolve --applied 20261006000000_indeed_country
npx prisma migrate resolve --applied 20261219000000_local_ai_lab
npx prisma migrate resolve --applied 20261219100000_salary_period
npx prisma migrate resolve --applied 20261219200000_adzuna_reminders_ad_text
npx prisma migrate resolve --applied 20261219210000_search_targets
```

## Development checks

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm test            # Vitest unit tests (src/__tests__)
npm run test:e2e    # Browser tests (e2e/), see below
```

The browser tests open every page of a running app in Chrome and try a search in several places, the Save button and a backup. They also check that every page fits a phone and that the app can be installed. They use stand-ins for the AI and the job sites, so they need no keys. They **change and clear data**, and refuse to run on a database with anything but the mock data. Start the app on a freshly seeded database and set `APP_URL` if it isn't at `http://localhost:3000`.

The tests cover the security-sensitive pieces (URL safety checks, login tokens, secret encryption, PDF path handling, LaTeX sandboxing — skipped if `pdflatex` isn't installed) and the parsing/mapping logic (AI JSON extraction, job IDs, search filters, pipeline → status sync, prompt formatting, AI rate limiting, the Local AI Lab provider, LaTeX repair). `.github/workflows/ci.yml` runs all of the above and a production build on every push and pull request.

## Project structure

```
src/
  app/
    (pages)/            Job search, profile, CV/cover-letter builders, applications, pipelines, companies, settings
    api/                 All backend routes — organized by resource
    manifest.ts            What makes the app installable (with public/sw.js and the icons)
  components/            UI components, organized by feature area
  lib/
    ai/                  Provider abstraction (OpenRouter/Local AI Lab/Ollama), getAiService(), prompts, schemas
    net/safe-fetch.ts    SSRF-safe fetching of user-supplied URLs
    search-targets.ts     Turns places and regions into the searches to make
    auth.ts               Optional single-password login (APP_PASSWORD), enforced in src/proxy.ts
    services/
      job-search/         LinkedIn/Indeed scrapers, Adzuna API
      job-enrichment.ts    Reads an ad without AI; translates or cleans it up when it's opened
      save-page.ts         What the Save button sends
      backup.ts            Backup and restore
      document-*.ts         CV/cover-letter generation, template resolution, version saving (shared by both)
      research-task.ts     Background task runner + staleness/orphan detection
      search-results.ts    What a search found: results page and spreadsheet
      latex/                CV/cover-letter template + LaTeX generation/compilation
      profile-sync/         GitHub/Kaggle/LinkedIn/portfolio sync
      company-sync/          LinkedIn company enrichment
prisma/
  schema.prisma           Full data model
  seed.ts                  Mock data for testing/demos (see above)
docker-compose.yml         app + db + ollama services
docker-compose.mock.yml    Adds mock-data seeding on top of the above (optional, additive)
Dockerfile                  Multi-stage build, includes the LaTeX toolchain
```

## Known limitations

- **LinkedIn scraping is inherently unreliable.** LinkedIn requires a logged-in session for full profile and company pages, and blocks non-browser search requests aggressively. This isn't a bug in this app — there's no API access available for this without a LinkedIn business partnership. Where this matters, the app is upfront about it and offers a reliable alternative (LinkedIn's own official data export) where one exists.
- **Free-tier AI models rotate.** OpenRouter's free-model catalog changes over time — the Settings page fetches it live rather than hardcoding a list, but a model that worked last month may occasionally need to be re-selected.
- **CPU-only Ollama is slow.** For anything beyond small models, GPU acceleration (see above) is strongly recommended for reasonable response times.

