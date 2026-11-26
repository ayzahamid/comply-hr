# ComplyHR

ComplyHR is a multi-tenant HR and compensation management SaaS. Phase 01 contains only a production-oriented Rails and React monorepo, local infrastructure, and smoke tests; no business functionality is implemented yet.

## Stack and required software

- Ruby 3.4.1, Rails 8.0.x, Bundler 2.6+
- PostgreSQL 16 (Docker uses 16.16)
- Node.js 24.4+, npm 11.6+
- React 19, TypeScript 6, Vite 8, Material UI
- Docker 29+ with Docker Compose 5+
- Git 2.50+

Dependency lockfiles are authoritative for exact Ruby and JavaScript package versions.

## Installation

```bash
cp .env.example .env
docker compose up -d postgres mailpit

cd backend
bundle install
set -a; source ../.env; set +a
bin/rails db:prepare
RAILS_ENV=test bin/rails db:prepare

cd ../frontend
npm ci
```

Docker Compose automatically reads the root `.env`. Rails does not, so export it into the shell as shown before running Rails commands. Vite reads environment files from `frontend/`, not the repository root; to override its proxy, create `frontend/.env.local` containing `VITE_API_PROXY_TARGET=http://localhost:3000`.

## Local infrastructure

```bash
docker compose up -d postgres mailpit  # start
docker compose ps                      # inspect health
docker compose logs -f postgres mailpit
docker compose stop                    # stop without deleting data
docker compose down                    # stop and remove containers
```

PostgreSQL data persists in the `postgres_data` volume. Development uses separate primary and Solid Queue databases; tests use `comply_hr_test`. The local environment runs Solid Queue's supported async supervisor mode to avoid native PostgreSQL fork issues on macOS; production can retain the default isolated fork mode. Mailpit captures every development email locally over SMTP and never relays it. Automated tests use Action Mailer's test delivery method and Active Job's test adapter.

## Run the applications

In one terminal:

```bash
cd backend
set -a; source ../.env; set +a
bin/rails server
```

In another terminal:

```bash
cd frontend
npm run dev
```

Run Solid Queue workers when exercising asynchronous jobs:

```bash
cd backend
set -a; source ../.env; set +a
bin/jobs
```

The Vite server proxies same-origin `/api` requests to Rails. This keeps browser cookies and future Rails CSRF/session behavior same-origin without adding CORS.

## Quality checks

```bash
cd backend
bundle exec rspec
bin/rubocop

cd ../frontend
npm test
npm run lint
npm run format:check
npm run build
```

## Local URLs

- Frontend: <http://localhost:5173>
- Rails: <http://localhost:3000>
- Rails health check: <http://localhost:3000/up>
- Mailpit inbox: <http://localhost:8025>
- PostgreSQL: `localhost:55432`

Production email is prepared for Resend's SMTP service through environment variables. No production account or credential is required for local development.
