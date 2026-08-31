# Job Hunter

A self-hosted job search and application assistant: search LinkedIn/Indeed (or describe what you want in plain English), automatically fetch full job descriptions and AI-score them against your profile, generate tailored CVs and cover letters as compiled PDFs, and track everything from first application through offer.

Built with Next.js, PostgreSQL, and your choice of AI provider (OpenRouter or a local Ollama model) — all data stays in your own database.

## Screenshots

<!--
  Placeholders — add your own screenshots to docs/screenshots/ with these
  exact filenames (or update the paths below to match whatever you use).
  Suggested shots, based on what's actually distinctive about this app:
    dashboard.png     — the main dashboard
    job-search.png     — prompt-based search with results and match scores
    cv-builder.png      — the CV builder, PDF preview + editor side by side
    profile.png          — profile completion + sync panel
-->

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/1.png" alt="Profile" /><p align="center"><sub>Profile</sub></p></td>
    <td width="50%"><img src="docs/screenshots/2.png" alt="Job search" /><p align="center"><sub>Prompt-based job search with AI match scores</sub></p></td>
  </tr>
  <tr>
  <td width="50%"><img src="docs/screenshots/3.png" alt="More job results" /><p align="center"><sub>More job results</sub></p></td>
    <td width="50%"><img src="docs/screenshots/4.png" alt="CV builder" /><p align="center"><sub>CV builder</sub></p></td>
  </tr>
</table>

## Features

### Job search & research

- **Prompt-based search** — describe the role you want in plain language ("Senior backend engineer, Python or Go, remote-friendly, fintech or healthtech") and it's parsed into structured search parameters automatically. A manual keyword/location mode is also available.
- Searches LinkedIn and Indeed; results are deduplicated across sources and re-searches.
- **Runs as a real background task**, not tied to your browser tab — closing the tab or navigating away doesn't stop it. Progress is polled and resumable from any page; a task interrupted by a server restart is detected and marked failed rather than staying stuck forever.
- Cancellable mid-run.
- **Save searches** to re-run later with one click.
- Optional automatic post-search pipeline (toggle per search): fetch the full job description (search results only ever contain a short snippet) and run AI match analysis against your profile.
- Non-English postings are automatically translated, with the original preserved and a toggle to view it.

### AI-powered analysis

- Match scoring against your profile (skills, experience, education) with a plain-language summary, skill gaps, and a recommendation tier.
- Structured extraction of salary range, seniority level, job type, and remote status from raw job postings.
- Works with **OpenRouter** (cloud, free-tier models available) or **Ollama** (fully local/private) — configurable per-deployment via environment variables, with the model list for OpenRouter fetched live so it never goes stale.

### CV & cover letter generation

- LaTeX-based generation, compiled server-side to a real PDF (not an HTML-to-PDF approximation).
- Tailored per job: the AI is given the specific posting and instructed to draw genuine, specific connections to your background rather than reformatting your profile as-is.
- **Configurable content rules** (Settings → CV & Cover Letter Rules) — e.g. "max 1 page," "at most 3 projects," "skills most relevant to the role first" — enforced as explicit instructions on every generation, editable to your preference.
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
- Company tracking, with "Add Company" available directly from a job listing (LinkedIn company-page enrichment, same honesty caveat as profile sync).

## Tech stack

- **Framework**: Next.js 16 (App Router, Turbopack)
- **Database**: PostgreSQL via Prisma
- **AI**: OpenRouter or Ollama (pluggable — see `src/lib/ai`)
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

The app will be available at **http://localhost:3000**. On first start, the database schema is applied automatically.

If you're using **Ollama** instead of OpenRouter, it runs as its own container (`ollama` service) — no separate install needed. Pull a model into it once running:

```bash
docker compose exec ollama ollama pull llama3.1
```

Then select Ollama as your provider in Settings.

### GPU acceleration for Ollama

If you have an NVIDIA GPU, uncomment the `deploy.resources` block under the `ollama` service in `docker-compose.yml`. Requires the NVIDIA Container Toolkit on Linux, or (on Windows) Docker Desktop with the WSL2 backend and an up-to-date NVIDIA driver — no extra toolkit install needed on Windows, Docker Desktop handles GPU passthrough itself. Without a GPU, Ollama still works, just on CPU.

### Mock data for testing/demos

To try the app without manually building a profile and adding jobs first, `docker-compose.mock.yml` layers a one-shot seeding service on top of the normal setup — it's additive, so your regular `docker compose up` (without this file) is unaffected and still starts from an empty database.

```bash
docker compose -f docker-compose.yml -f docker-compose.mock.yml up -d db
docker compose -f docker-compose.yml -f docker-compose.mock.yml run --rm seed
```

This creates a mock profile (skills, experience, education, projects, certifications, default settings) and a handful of mock job listings — including one already analyzed with a match score and one left unanalyzed, so both states are visible right away. It's idempotent: running the `seed` command again does nothing if the mock profile already exists, rather than creating duplicates. To reseed from scratch, delete the mock profile (search for `jamie.rivera@example.com`) and re-run it.

The seed script lives at `prisma/seed.ts` — edit it directly if you want different or additional mock data.

## Getting started (local development)

Requires Node.js 22+, PostgreSQL, and a local LaTeX distribution (`texlive` with at least `latex-base`, `latex-recommended`, `latex-extra`, and `fonts-recommended`) for CV/cover-letter PDF generation to work.

```bash
npm install
cp .env.example .env   # point DATABASE_URL at your local Postgres

npx prisma generate
npx prisma db push

npm run dev
```

For mock data outside Docker, run the same seed script directly once your database is up:

```bash
npx tsx prisma/seed.ts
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
| `GITHUB_TOKEN`                   | Personal access token — raises API rate limits and lets your username be detected automatically            | No                                                             |
| `KAGGLE_USERNAME` / `KAGGLE_KEY` | From [kaggle.com/settings](https://www.kaggle.com/settings)                                                | No, but sync falls back to unreliable page-scraping without it |

## Project structure

```
src/
  app/
    (pages)/            Job search, profile, CV/cover-letter builders, applications, pipelines, companies, settings
    api/                 All backend routes — organized by resource
  components/            UI components, organized by feature area
  lib/
    ai/                  Provider abstraction (OpenRouter/Ollama), prompts, schemas, structured-extraction logic
    services/
      job-search/         LinkedIn/Indeed scrapers
      job-enrichment.ts    Shared full-description-fetch + AI-clean logic (used by search and analyze alike)
      research-task.ts     Background task runner + staleness/orphan detection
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

