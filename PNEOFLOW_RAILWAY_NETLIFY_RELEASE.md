# PneoFlow Railway and Netlify Release Guide

This guide is the current repository-side deployment reference for Railway (API and workers), Netlify (Next.js frontend), Neon PostgreSQL, Redis, and OpenAI GPT. It supersedes older hosting instructions in this repository. Do not run migrations or enable payment checkout as part of the build.

## Railway services

Create services from the repository's `main` branch with the repository root as the build context. Railway detects the root `Dockerfile`. The image runs `npm ci` from the npm workspace lockfile and generates Prisma Client from `backend/prisma/schema.prisma`. The API image command is `node backend/server.js`.

Create three worker services from the same root Dockerfile and override their start commands:

| Service | Start command |
| --- | --- |
| Automation worker | `node backend/workers/automationWorker.js` |
| WhatsApp worker | `node backend/workers/whatsappWorker.js` |
| AI worker | `node backend/workers/aiWorker.js` |

All four processes need `DATABASE_URL`, `REDIS_URL`, and `NODE_ENV`. The API also needs `JWT_SECRET` and `CORS_ORIGINS` set to the exact Netlify origin (or the supported `FRONTEND_URL` fallback). Railway provides `PORT`. Set the API health check to `/readyz`; `/health/live` is liveness only. Do not create a frontend service on Railway.

For live GPT functionality, configure `OPENAI_API_KEY`; `OPENAI_MODEL` is optional. WhatsApp additionally requires `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, and `PUBLIC_BACKEND_URL`. Keep payment checkout disabled.

Use the Neon pooled connection for application runtime when appropriate for the Neon plan and service count. Use a direct connection for the one-off migration job. Tune `PRISMA_CONNECTION_LIMIT` if needed; its application default is 20 per process.

## Netlify frontend

Set the base directory to the repository root and the package directory to `frontend`. `netlify.toml` defines the workspace build command `npm run build --workspace frontend` and publish directory `frontend/.next`. Configure `NEXT_PUBLIC_API_URL` with the Railway API origin. `NEXT_PUBLIC_WEBHOOK_BASE_URL` is optional and is only used to display a webhook URL in the UI.

## Prisma migrations

The repository contains eight migration directories: two foundational migrations, one payment-record migration, and five later feature migrations. Which migrations are pending on the intended Neon database is unknown until a read-only status check can connect. Do not infer live status from the repository directory list.

Before applying anything, confirm the Neon project/branch/database, take an approved backup, run `npx prisma migrate status --schema=backend/prisma/schema.prisma`, and reconcile existing tables and `_prisma_migrations` history. Review the unique-key and foreign-key preconditions for the later migrations. After approval, run `npx prisma migrate deploy --schema=backend/prisma/schema.prisma` once as a separate job with the direct database connection. The API Docker build does not run migrations.

## Repository verification record

- Backend tests: 77 passed; frontend tests: 7 passed. Provider and database behavior in these suites is mocked or stubbed; they are not live integration tests.
- Prisma schema validation passed. The generated-client model check passed for all ten required models.
- The frontend production build passed and generated 15 routes using the existing local Next.js 14.2.5 install. The lockfile resolves Next.js 14.2.35, but the patched package was not installed locally and the Docker image could not be built on this workstation.
- An offline npm audit reported zero vulnerabilities. The online audit could not reach the npm advisory endpoint, so current registry advisories remain unverified.
- A read-only database inventory could not connect from this environment. No migration was run. Redis, OpenAI, WhatsApp, Railway, and Netlify live behavior remain unverified.
