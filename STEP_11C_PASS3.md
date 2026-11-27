# PneoFlow Step 11C — Pass 3 production integration

> **Historical deployment guide:** The hosting instructions below are superseded. Use [PNEOFLOW_RAILWAY_NETLIFY_RELEASE.md](PNEOFLOW_RAILWAY_NETLIFY_RELEASE.md) for the Railway/Netlify release. Commercial references to Free/Pro/Enterprise are historical; the active catalogue is Basic/Plus, existing quotas are provisional, and checkout remains disabled by default.

## PneoFlow Support Guide (added after Pass 3)

- Added a floating support panel mounted in the authenticated app shell; session conversation survives navigation, with page-aware suggestions, mobile responsive panel, close/minimize controls and no microphone/screen collection.
- Added an authenticated documentation-first endpoint using published help entries, bounded lexical retrieval, page relevance, unknown-answer fallback and the existing per-user AI rate limiter. It makes no model calls and works without any AI API key.
- Added an administrator knowledge page, gated by server-side `PNEOFLOW_SUPPORT_ADMIN_EMAILS`. Editors can create, edit, publish/unpublish and archive articles. Users can read only published non-archived content.
- Added `SupportArticle` schema and additive migration `20261022000000_support_knowledge`, including eight published starter guides. It has not been applied. No new recurring paid service or dependency.
- Consolidated repair found the schema is current but installed Prisma Client is stale (`supportArticle` is undefined); corrected the diagnostic script and added a fail-closed route response for this state. Four active workspace Node processes currently hold the DLL, with unavailable command lines, so generation was not attempted.
- API and worker configuration now loads `backend/.env` by an explicit path from any launch directory (host environment values still take precedence). Added redacted database connection/schema error categories with no development stack traces.

## Implemented

- WhatsApp automation replies can use AI assisted answers when the business explicitly checks the setting in Training. The default is off, and the existing saved reply remains the normal response.
- Live answers require an entitled subscription, OpenAI configuration and approved knowledge owned by that business. The prompt receives only the approved facts retrieved for the incoming question. Sensitive subjects and missing supporting facts use a fixed handoff reply and create an idempotent staff follow-up task.
- Generic automation webhooks fail closed unless `x-webhook-secret` is configured and valid; optional event IDs are hashed for duplicate suppression. WhatsApp-triggered automations require an active entitled plan.
- Monthly live knowledge-test attempts are reserved in a durable ledger and capped by plan; question/prompt content is not stored. Mock, sensitive and no-evidence checks do not consume usage.
- Business status reports whether live AI is configured and makes clear that website import and transcription are unavailable. No AI token or outbound-message usage is claimed because those counters are not implemented.
- Paddle checkout and webhook endpoints return `503 PADDLE_UNAVAILABLE`; the pricing page offers only the existing Paystack flow. The prior Paddle webhook changed subscriptions from unsigned request JSON. Re-enable Paddle only after its checkout, signed webhook verification, event idempotency and catalog-to-plan mapping are implemented and reviewed.
- Added `/health/live` for process liveness and `/readyz` for database, Redis and BullMQ readiness. API shutdown closes queue connections and Prisma. Production request errors omit IP and error message details.
- Added a root Docker image for the backend and workers. `fly.toml` uses that image and probes `/readyz`. `render.yaml` no longer applies migrations during build.
- Corrected the frontend production API variable to `NEXT_PUBLIC_API_URL` and removed the client-side JWT-secret placeholder. Production CORS now uses `CORS_ORIGINS` (comma-separated) or `FRONTEND_URL`.

## Selected production shape

Use Fly.io for the Express API and the three isolated worker process groups, Vercel for the Next.js frontend, managed PostgreSQL for application data, and managed Redis for BullMQ. The repository config is a starting point only: `app` and `primary_region` in `fly.toml` must match the user's Fly organization. This pass does not create accounts, provision services, push secrets or deploy.

Fly API and worker processes use the root Dockerfile. The API listens on port 5000. Scale `web`, `worker`, `whatsapp` and `ai` as separate process groups; workers do not expose an HTTP service. Configure Vercel with the `frontend` directory as the Next.js project root and set `NEXT_PUBLIC_API_URL` to the public API origin. Set the API's `CORS_ORIGINS` to the exact Vercel/custom frontend origin(s).

## Production environment

Set secrets only in each host's secret manager. Never put real values in `.env.example`, source control, build arguments or logs.

Required for API and workers:

- `DATABASE_URL` — PostgreSQL connection string reachable by Fly machines.
- `REDIS_URL` — managed Redis connection string reachable by Fly machines.
- `JWT_SECRET` — high-entropy signing key.
- `NODE_ENV=production` and a valid `PORT` (Fly config supplies 5000).
- `CORS_ORIGINS` — exact frontend origin(s), comma-separated; no placeholder domains.
- `TRUST_PROXY=1` only when Fly is the single trusted proxy hop in front of Express.

Required for paid checkout: `PAYSTACK_SECRET_KEY`. Paystack remains the only enabled checkout provider and supports the existing Pro/Enterprise amounts and NGN currency checks. Basic/Plus checkout, USD pricing, Paddle checkout and Paddle webhooks are not enabled. Do not advertise checkout for unavailable plans.

Optional integrations:

- OpenAI: `OPENAI_API_KEY` and optionally `OPENAI_MODEL`. Without the key, assisted replies use the saved static automation reply.
- WhatsApp: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_GRAPH_API_VERSION`, and `PUBLIC_BACKEND_URL` for Meta callback setup.
- Worker tuning: `WORKER_CONCURRENCY`, `WHATSAPP_CONCURRENCY`, `AI_CONCURRENCY` (bounded by the worker implementation).
- `PRISMA_CONNECTION_LIMIT` if a database connection cap is needed.

The Vercel frontend needs only `NEXT_PUBLIC_API_URL`. Do not set a JWT signing secret in any `NEXT_PUBLIC_*` variable.

## Migration gate and release sequence

Migrations are deliberately not part of Docker build, Fly release or Render build. Backend migration order is:

1. `20260603011620_fix_execution_job`
2. `20260603023000_add_ai_jobs`
3. `20260928030100_add_payment_records`
4. `20261020000000_business_training_manager`
5. `20261021000000_execution_webhook_idempotency`
6. `20261021000001_assistant_escalation_tasks`
7. `20261021000002_ai_test_usage`
8. `20261022000000_support_knowledge`

The backend schema and migrations live under `backend/prisma/`; the root `prisma/` directory is a separate legacy tree and must not be mixed with backend commands. Static review found the support table fields/defaults/indexes align with the Prisma model; its eight seed IDs are distinct. No migration status was queried because the configured database purpose is unknown, and no migration was applied. Against a confirmed disposable database, inspect status and pending migrations before `npx prisma migrate deploy --schema=backend/prisma/schema.prisma`. Do not use `prisma migrate dev` or apply changes to production in this pass.

## Operational checks and limitations

- Configure Fly's health check against `/readyz`; `/health/live` is for liveness only. A ready response requires PostgreSQL, Redis and all BullMQ queues.
- Before accepting traffic, verify one API instance and each worker group start, logs do not contain credentials or customer message bodies, queue failures alert, and database/Redis backups and restore steps are documented.
- Verify Meta app review, customer opt-in, allowed messaging windows/templates, callback verification and signature failures before enabling WhatsApp production traffic.
- Test knowledge approval and tenant scoping, AI off/on behavior, provider-unavailable fallback, sensitive/missing-fact handoff, duplicate WhatsApp webhook delivery, Paystack amount/currency/reference verification and subscription expiry.
- Staff handoff creates an in-app follow-up record; no external staff notification channel is configured. Outbound WhatsApp delivery remains at-least-once across the provider-accepted/worker-crash boundary.
- Uploads, document parsing, website import, transcription, AI token accounting, outbound-message accounting, Basic/Plus checkout and order-to-payment revenue linking remain unavailable.
- The current browser app stores JWTs in localStorage. Treat cross-site scripting prevention and a future HttpOnly-cookie migration as production security work; this pass does not change the authentication model.

## Verification status

See [PNEOFLOW_FINAL_RELEASE_RUNBOOK.md](PNEOFLOW_FINAL_RELEASE_RUNBOOK.md) for the current release verdict, complete migration inventory, credential rotation procedure, deployment sequence and unchecked acceptance checklist.

Backend tests passed (38/38), Prisma schema validation passed, and the frontend production build passed (webpack emitted a cache snapshot warning and completed). The support addition includes retrieval, context validation, admin allowlist, auth denial, unknown-answer and no-AI-key tests. Prisma Client generation was not attempted because four active Node processes hold the Windows query engine DLL; their command lines are unavailable. Local Prisma/client versions remain pinned to 5.4.0. The generated-client diagnostic failed as expected with `supportArticle: undefined`; no database migration status was queried because the configured target purpose is unknown. No external provider, staging host, database migration, backup/restore, browser acceptance test or deployment was performed. A passing local build does not establish provider credentials, host health, database migration compatibility, WhatsApp production access, payment readiness or deploy success.
