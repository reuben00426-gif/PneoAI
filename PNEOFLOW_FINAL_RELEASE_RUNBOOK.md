# PneoFlow final release runbook

> **Historical runbook:** Its host recommendations and point-in-time findings below are superseded. Use [PNEOFLOW_RAILWAY_NETLIFY_RELEASE.md](PNEOFLOW_RAILWAY_NETLIFY_RELEASE.md) for the current Railway/Netlify deployment configuration and verification status.

> Commercial catalogue note: Free/Pro/Enterprise and legacy checkout references below are historical. Basic/Plus checkout remains disabled by default. This document is not current deployment guidance; use [PNEOFLOW_RAILWAY_NETLIFY_RELEASE.md](PNEOFLOW_RAILWAY_NETLIFY_RELEASE.md).

This document contains earlier point-in-time findings; its host recommendations and test, generated-client, and migration statements are historical. Consult [PNEOFLOW_RAILWAY_NETLIFY_RELEASE.md](PNEOFLOW_RAILWAY_NETLIFY_RELEASE.md) for current repository verification and hosting configuration.

Use the current release guide linked above for deployment steps and remaining launch gates. The detailed notes below are retained as historical implementation context.

## Readiness verdict

**Not ready for staging.** Backend tests, the Next.js production build and Prisma schema validation pass locally. The generated Prisma Client is stale: it does not expose `supportArticle`, although `backend/prisma/schema.prisma` does. Four active Node processes loaded the workspace query engine, so generation is blocked pending safe manual shutdown. Database target and migration status are unknown; external credentials, hosting, callbacks and backup recovery are not verified.

### Release blockers

- **BLOCKER â€” credentials:** `backend/.env` was tracked in Git history and its database/Redis credentials were exposed in inspection output. Rotate `DATABASE_URL` and `REDIS_URL`; revoke old credentials after verifying replacement connections. Removing the current file from the Git index does not remove historical blobs.
- **BLOCKER â€” database:** no target database or disposable clone was inspected. The earliest migration creates core tables; blindly running the full migration chain against a database that already contains those tables can fail. Establish whether the target is greenfield, migrated, or needs an approved baseline before applying anything.
- **BLOCKER - generated Prisma Client:** `node backend/check-prisma-client.cjs` reports `supportArticle: undefined`; the other required business/core models are present. Four current Node processes (PIDs 20140, 21432, 24192 and 24556 at final inspection) loaded the workspace generated-client DLL. Their command lines and window titles are unavailable; do not terminate them. Stop the PneoFlow API/workers/tests through their own terminals or IDE, then run `npm.cmd --workspace backend run prisma:generate` and the diagnostic. PIDs are temporary.
- **HIGH - database schema:** earlier introspection cited in the repair brief did not show the Business Manager tables. Current target purpose and migration status were not established, so an unapplied `20261020000000_business_training_manager` migration is the strongest explanation for Training/Business `P2021` errors, but this was not independently confirmed against the current database.
- **HIGH â€” external integrations:** no Paystack sandbox transaction, Meta webhook delivery, live OpenAI response, Fly machine, Vercel project, managed Redis or staging PostgreSQL was tested.
- **MEDIUM â€” product limits:** monthly knowledge-test attempts are now counted and capped. AI token usage, WhatsApp message usage and costs for inbound assistant replies remain unavailable. Basic/Plus checkout remains disabled; USD 7/20 checkout has no configured/verified provider route.
- **MEDIUM â€” human handoff:** escalations create an in-app follow-up, but there is no external staff notification channel.
- **FUTURE â€” session security:** browser JWTs remain in `localStorage`; mitigate XSS and plan an HttpOnly-cookie migration before broad production use.

## Architecture and repository commands

- Next.js 14 frontend: `frontend/` (Node 20 image target; local verification used Node 24.21.0).
- Express API and isolated BullMQ workers: `backend/`.
- PostgreSQL is the Prisma datasource; Redis is required at process start for BullMQ.
- Fly.io hosts the API and the `worker`, `whatsapp` and `ai` process groups from the root `Dockerfile`. Vercel hosts the Next.js app as a separate project rooted at `frontend/`. These are proposed hosts, not connected accounts.
- Production API port: `5000`; readiness: `/readyz`; liveness: `/health/live`.

Local commands, from the repository root in PowerShell (generation is currently blocked by active Node processes holding the Prisma DLL):
Backend API, worker and Prisma Client code now load `backend/.env` from an explicit path regardless of launch directory; process environment values still take precedence. Restart existing processes after resolving the DLL lock so each loads the same environment.

```powershell
npm.cmd --workspace backend test
npm.cmd --workspace frontend run build
# Load DATABASE_URL from your secret manager or local secure environment without echoing it.
npx.cmd prisma validate --schema=backend/prisma/schema.prisma
npx.cmd prisma generate --schema=backend/prisma/schema.prisma
```

Do not point migration commands at production during local checks. Current Prisma CLI and client are both 5.4.0. No lint or type-check script is defined in the frontend or backend packages.

## Configuration

Set values in each host's secret/environment manager, not in committed files, Docker build arguments or `NEXT_PUBLIC_*` variables.

| Variable | Used by | Requirement |
|---|---|---|
| `DATABASE_URL` | API and all workers | PostgreSQL URL for the target environment |
| `REDIS_URL` | API and all workers | Managed Redis URL; BullMQ queues fail startup if absent/unreachable |
| `JWT_SECRET` | API | High-entropy signing secret |
| `PORT` | API | Fly internal port `5000` |
| `NODE_ENV` | API and workers | `production` on hosted machines |
| `FRONTEND_URL` | API / Paystack callback | Actual frontend origin; required for production checkout callback |
| `CORS_ORIGINS` | API | Exact browser frontend origins, comma-separated |
| `TRUST_PROXY` | API | Set `1` only for the single trusted Fly proxy hop |
| `PAYSTACK_SECRET_KEY` | API only | Enables current NGN Pro/Enterprise checkout; keep server-side |
| `OPENAI_API_KEY` | API and WhatsApp worker | Optional; enables live AI. Without it, knowledge-test returns mock status and WhatsApp retains the static reply |
| `OPENAI_MODEL` | API and worker | Optional; defaults to `gpt-4.1-mini` |
| `PNEOFLOW_SUPPORT_ADMIN_EMAILS` | API | Optional comma-separated exact email allowlist for support article administration; blank disables editing |
| `WHATSAPP_ACCESS_TOKEN` | WhatsApp worker | Optional until Meta is configured |
| `WHATSAPP_PHONE_NUMBER_ID` | API/worker | Required for Meta outbound messages |
| `WHATSAPP_VERIFY_TOKEN` | API | Meta callback verification token |
| `WHATSAPP_APP_SECRET` | API | Required to verify Meta request signatures; missing secret fails closed |
| `WHATSAPP_GRAPH_API_VERSION` | WhatsApp worker | Optional; code default is `v20.0` |
| `PUBLIC_BACKEND_URL` | Meta setup | Actual HTTPS API origin for the callback |
| `WORKER_CONCURRENCY` | automation worker | Optional; bounded 1â€“50 |
| `WHATSAPP_CONCURRENCY` | WhatsApp worker | Optional; bounded 1â€“50 |
| `AI_CONCURRENCY` | AI worker | Optional; bounded 1â€“50 |
| `PRISMA_CONNECTION_LIMIT` | Prisma | Optional connection cap |
| `NEXT_PUBLIC_API_URL` | Vercel frontend | Actual HTTPS API origin; public value, never a secret |

`PADDLE_*` is not used: Paddle checkout/webhook routes return `503 PADDLE_UNAVAILABLE`. Basic/Plus prices and entitlements exist in the server catalog, but their checkout is unavailable. Current Paystack support is NGN-only for the legacy Pro/Enterprise plans. Do not convert USD to NGN or imply that USD 7/20 checkout works. Plan prices are returned by `GET /payments/plans`; the browser cannot set the amount or currency used by checkout.

## Credential rotation and repository hygiene

1. In the database and Redis provider dashboards, create replacement credentials without revoking the old values yet.
2. Update the local ignored `backend/.env` securely, then update staging/production secret stores.
3. Restart API and all worker processes; test connectivity through `/readyz` and normal worker startup without printing environment values.
4. Revoke old credentials only after replacement connections succeed.
5. `backend/.env` is removed from the Git index in this workspace and remains on disk; `.gitignore` now ignores local environment files. Git history still contains earlier versions. After rotation, coordinate with all repository users before rewriting shared history (for example, a reviewed `git filter-repo` rewrite and coordinated force-push). That history rewrite was not run.
6. Scan any release bundle and source-control history for exposed credentials. Do not paste raw findings into logs or tickets.

## Database migrations and recovery

Prisma migration order currently present in the repository:

1. `20260603011620_fix_execution_job` â€” creates `User`, `Automation`, `Log`, `ExecutionJob` and their indexes/foreign keys. This is the initial/core schema, not additive to an arbitrary pre-existing database.
2. `20260603023000_add_ai_jobs` â€” creates `AiJob` and its user foreign key/indexes.
3. `20260928030100_add_payment_records` â€” creates `Payment`, a unique `(provider, reference)` index, user/date index and user foreign key.
4. `20261020000000_business_training_manager` â€” creates business profile, knowledge, customer, lead, follow-up and order tables with tenant foreign keys and indexes.
5. `20261021000000_execution_webhook_idempotency` â€” adds nullable `ExecutionJob.webhookEventId` and a unique `(automationId, webhookEventId)` index. Existing rows receive null; PostgreSQL permits multiple nulls in this unique index.
6. `20261021000001_assistant_escalation_tasks` â€” adds nullable `FollowUp.sourceEventId` and unique `(userId, sourceEventId)`; existing rows receive null.
7. `20261021000002_ai_test_usage` â€” creates the append-only AI usage ledger with an indexed user/kind/time key and cascading user foreign key.
8. `20261022000000_support_knowledge` - creates the support article table and indexes, then inserts eight starter articles with distinct primary-key IDs.

The backend uses `backend/prisma/schema.prisma` and `backend/prisma/migrations`; the separate root `prisma/` directory is a legacy migration tree and must not be mixed into backend operations. Static review found the support table fields, PostgreSQL types, nullability, defaults and indexes align with the model; the migration creates a new table and eight distinct primary-key seed IDs. The backend migration additions are additive; only the new support migration seeds rows and it does not modify existing customer data. New unique indexes have no existing non-null values on the newly added columns; the fresh tables have no prior rows to conflict. `CREATE INDEX` and foreign-key additions still need locks and should be run during a low-traffic window if the relevant tables are large. This is a static SQL/schema review only; no target database was inspected and no migration was run. The migration chain expects earlier steps; an existing database created by `db push` or manual SQL may need a separately reviewed Prisma baseline. Never mark migrations applied just to silence a status check.

Before staging or production:

1. Confirm the target account, host, database name and environment through the provider dashboard. Confirm `DATABASE_URL` was loaded from the intended secret store without printing it.
2. Take a provider snapshot and an encrypted logical backup. Example PowerShell after loading the correct URL securely:

   ```powershell
   $backupFile = Join-Path $env:TEMP ("pneoflow-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + ".dump")
   pg_dump --format=custom --no-owner --file=$backupFile "$env:DATABASE_URL"
   if ($LASTEXITCODE -ne 0) { throw 'pg_dump failed' }
   pg_restore --list $backupFile | Out-Null
   if ($LASTEXITCODE -ne 0) { throw 'Backup archive verification failed' }
   ```

   Store the backup in encrypted, access-controlled storage and verify a restore into a disposable database. A successful archive listing alone is not a restore test.
3. Against a disposable clone, run `npx.cmd prisma migrate status --schema=backend/prisma/schema.prisma`, inspect the pending sequence, then `npx.cmd prisma migrate deploy --schema=backend/prisma/schema.prisma`. Compare database structure and run application tests against that clone.
4. For an existing database, resolve baseline/history differences with a database operator before applying. Do not run `migrate reset`, and do not use `migrate dev` against staging or production.
5. Production migration is a separate, approved maintenance action. After backup, reviewed staging result and explicit production approval, run once from the repo root with the production secret loaded: `npx.cmd prisma migrate deploy --schema=backend/prisma/schema.prisma`.
6. Run `npx.cmd prisma migrate status --schema=backend/prisma/schema.prisma`, `/readyz`, tenant/payment/usage smoke tests and worker health checks afterward.

Prisma Migrate has no automatic down migration. For a failed/partial migration, stop the release, preserve logs and the database, inspect `_prisma_migrations` and schema state with an operator, then either apply a reviewed forward repair or restore the verified snapshot to a separate database and repoint only after validation. Do not issue ad hoc `resolve --applied` or restore over production without explicit approval. See [Prisma migrate commands](https://docs.prisma.io/docs/cli/migrate).

## Deployment sequence (manual; not run)

### 1. Prepare and validate

From the repo root, run the local commands above after the DLL lock is released. Build the API/worker image locally if Docker is available:

```powershell
docker build --tag pneo-backend:staging .
```

The image uses Node 20, installs the root workspaces, generates Prisma Client during image build and defaults to the API process. It excludes `.env` files via `.dockerignore`; no secret is a build argument. `fly.toml` names process commands separately. Confirm the Fly CLI and image build in the staging account before release.

### 2. PostgreSQL and Redis

Create staging PostgreSQL and managed Redis in their dashboards. Configure private networking/TLS as required by those providers, backups/retention and recovery owners. Set the environment variables above in Fly secrets for the API and every worker group. Do not put credentials directly into PowerShell command text or commit them.

### 3. Fly API and worker groups

`fly.toml` intentionally contains no app name or region. Select an existing Fly app explicitly:

```powershell
$env:FLY_APP_NAME = Read-Host 'Existing staging Fly app name'
flyctl status --app $env:FLY_APP_NAME
flyctl deploy --config fly.toml --app $env:FLY_APP_NAME
flyctl scale count 1 --process-group web --app $env:FLY_APP_NAME
flyctl scale count 1 --process-group worker --app $env:FLY_APP_NAME
flyctl scale count 1 --process-group whatsapp --app $env:FLY_APP_NAME
flyctl scale count 1 --process-group ai --app $env:FLY_APP_NAME
flyctl logs --app $env:FLY_APP_NAME
```

The API service is the only public Fly process and listens on `5000`; worker groups do not expose a service. Review `/readyz` and deployment logs, then inspect queue failures. Configure resource sizes and costs before scaling beyond one machine per group. No account was linked and these commands were not run.

### 4. Vercel frontend

Create/link a separate Vercel project with root directory `frontend/`; set `NEXT_PUBLIC_API_URL` to the actual staging API origin. Set `CORS_ORIGINS` (and `FRONTEND_URL`) on the API to the actual Vercel/custom frontend origin. The Vercel monorepo root-directory setup is described in [Vercel monorepo docs](https://vercel.com/docs/monorepos). After staging verification:

```powershell
vercel link --cwd frontend
vercel --cwd frontend
vercel --cwd frontend --prod
```

The last command is production deployment and is intentionally not run in this pass.

### 5. Domain, Meta and Paystack

- Configure HTTPS/custom domain at the selected host and verify the real API/frontend origins; do not copy placeholders from examples.
- Configure Meta webhook URL as the actual API host plus `/whatsapp/webhook`, callback verification token, app secret, phone number ID and access token. Complete Meta app review, opt-in, templates and customer-service window setup. Confirm signature failures return denied/retry behavior and duplicate message IDs do not create another execution.
- Paystack checkout is server-side and NGN only, currently Pro/Enterprise. `PAYSTACK_SECRET_KEY` must be present, `FRONTEND_URL` must be configured in production, and the provider sandbox must confirm initialize/verify amounts and currency. The server verifies provider status, reference, user metadata, amount and `NGN`, and the `(provider, reference)` database key prevents duplicate subscription extension. No Paystack sandbox call was performed.
- Paddle stays disabled. Basic/Plus checkout stays disabled until the provider route, supported currency, sandbox transaction and fee economics are verified. Price configuration alone is not checkout availability.

### 6. Smoke checks and rollback

With the real staging API origin entered locally (not printed):

```powershell
$apiBase = Read-Host 'Staging API origin'
Invoke-RestMethod "$apiBase/health/live"
Invoke-RestMethod "$apiBase/readyz"
```

Then run the manual acceptance checklist below. Monitor API errors, worker failures, Redis reconnects, database connections and provider callback delivery. Roll back application code to the previously recorded image/release if needed. Because migrations are additive, a code rollback can leave the additive schema in place; confirm the old app tolerates it. If data must be restored, restore the verified snapshot into a separate database, validate it, then make a separately approved connection switch. Do not reset or overwrite production.

## PneoFlow Support Guide

The authenticated app shell includes a floating support panel that stays mounted across page navigation. It uses an allowlisted set of current application routes and the current section as context; no screenshots, unrelated page content, customer records, microphone or background listening are collected. Conversation history exists in the active browser session only.

`/support/ask` requires authentication, validates question length, uses the existing user rate limiter and searches published, non-archived support entries with lightweight lexical ranking plus page/topic relevance. Direct answers are quoted from the approved entry fields, not generated; unmatched questions say so and return up to three suggestions. No customer-service or sales automation AI service is reused. No AI API key is required and the support guide makes no model calls, so it introduces no recurring provider expense. Admin editing is gated server-side by `PNEOFLOW_SUPPORT_ADMIN_EMAILS`; the client-supplied role/capabilities are discarded and recomputed from the authenticated email. Onboarding progress is not available in the existing application.

To enable editing, set the allowlist in the API environment and restart the API. The dedicated `/support/knowledge` page supports create, edit, publish/unpublish and archive. All signed-in users can read published help entries; drafts and archived entries are excluded.

## Feature behavior

- Business Training and Manager APIs are tenant-scoped to the authenticated user; expired subscriptions resolve to Free entitlements.
- Basic and Plus plan definitions, NGN/USD prices and limits are in `backend/services/subscription.js`. NGN/USD price amounts are display/catalog configuration only; checkout is unavailable for Basic/Plus.
- The monthly AI test cap counts actual live OpenAI knowledge-test attempts in a ledger, not tokens. Sensitive or unsupported questions and mock-mode responses do not call the provider and do not consume this counter. Token usage and inbound/outbound WhatsApp usage remain unavailable.
- WhatsApp AI replies are connected to the existing queue/automation worker and default off per business. They require an active entitled plan, explicit profile opt-in, a live `OPENAI_API_KEY` and relevant approved tenant knowledge. A sensitive or unsupported question creates an in-app follow-up and returns a handoff message. A missing provider preserves the saved static reply.
- Generic automation webhooks now require a configured `x-webhook-secret`; they are rate-limited. WhatsApp-triggered automations also require an active entitlement. An optional `x-webhook-id` or body `event_id`/`eventId` is hashed and used for duplicate suppression.
- Upload/document parsing, website ingestion, SSRF-safe fetching and voice transcription are unavailable. Order-to-provider-payment linking is unavailable. External staff notifications are not configured.

## Manual acceptance checklist â€” all NOT RUN

- [ ] Login/register, token expiry and authenticated account display.
- [ ] Support panel appears only after authentication; opens/closes/minimizes, retains its conversation across authenticated navigation, and preserves the current form/page. Check desktop/mobile viewport and keyboard behavior.
- [ ] Support page suggestions follow current feature; documented answer, related topics, unanswered query and error state behave correctly without `OPENAI_API_KEY`.
- [ ] Allowlisted admin can create/edit/publish/unpublish/archive support entries; a normal user is denied; draft and archived content never appears to users.
- [ ] Check support question length/rate limit, supported internal navigation links, and confirm question/conversation text is not logged.
- [ ] Free, Basic, Plus, Pro and Enterprise backend gates; expired/inactive subscription reduces to Free.
- [ ] Training profile save, explicit AI checkbox off by default and subscription denial.
- [ ] Add typed knowledge; confirm pending state; approve, reject, edit (edit returns to pending), delete.
- [ ] Live knowledge test from approved relevant facts; verify returned sources belong to the tenant.
- [ ] Pending/rejected/deleted and other-tenant knowledge never appears in retrieval.
- [ ] Cross-tenant read/update/delete and foreign customer relation are denied.
- [ ] AI test usage increments only for live provider attempts; confirm monthly cap and UTC-month reset on a disposable/staging database.
- [ ] Existing static automation can execute and saved static WhatsApp reply remains the default.
- [ ] Enable AI assisted replies for one business, send a real inbound test, and confirm answer uses only approved facts.
- [ ] Sensitive, unknown and conflicting questions create one follow-up and do not invent facts.
- [ ] Provider missing/failing uses the documented fallback; queue failure does not claim delivery.
- [ ] Duplicate WhatsApp message ID and duplicate generic webhook event ID do not enqueue/send twice.
- [ ] Generic webhook with no secret or wrong secret is denied; expired WhatsApp subscription cannot trigger.
- [ ] Customer, lead, follow-up and order lifecycle including update/delete.
- [ ] Only verified paid orders count as revenue; NGN/USD totals remain separate.
- [ ] Paystack sandbox test verifies correct reference, user, status, amount, NGN currency and idempotency.
- [ ] Pro/Enterprise expiry and database migration recovery exercise.
- [ ] API `/health/live`, `/readyz`; Redis outage/readiness and each worker startup/recovery.
- [ ] Meta callback signature, challenge, consent, template/window rules and actual delivery.
- [ ] Backup restore to a disposable database and migration recovery procedure.
- [ ] Browser/manual production test after staging is approved; production test remains NOT RUN.

## Support Guide implementation and verification

Files changed in the consolidated repair include `backend/config/loadEnv.js`, `backend/prismaClient.js`, the API/worker env loading files, `backend/check-prisma-client.cjs`, `backend/middleware/errorClassification.js` and tests, `backend/middleware/errorHandler.js`, `backend/middleware/productionLogger.js`, `backend/routes/support.js` and tests, `backend/services/supportGuide.js` and tests, `frontend/components/SupportGuide.js`, `frontend/pages/_app.js`, `frontend/pages/support/knowledge.js`, `backend/server.js`, `backend/prisma/schema.prisma`, `backend/prisma/migrations/20261022000000_support_knowledge/migration.sql`, `.env.example`, `STEP_11C_PASS3.md`, and this runbook. No new package dependency was added.

Consolidated-pass checks: backend test suite 38/38 passed; frontend production build passed (webpack emitted an EPERM cache rename warning but completed successfully); Prisma schema validation passed. Prisma Client generation was intentionally not attempted because four current Node processes hold the workspace DLL and their roles cannot be determined safely. Migration is created but not applied. A no-database client diagnostic was run and failed as expected because `supportArticle` is absent from the generated client. No manual browser acceptance test has been run.

## Credential variables requiring external setup

`DATABASE_URL` (target purpose must be confirmed), `REDIS_URL`, `JWT_SECRET`, `PAYSTACK_SECRET_KEY`, `FRONTEND_URL`, `CORS_ORIGINS`, `NEXT_PUBLIC_API_URL`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_GRAPH_API_VERSION`, `PUBLIC_BACKEND_URL` and optionally `OPENAI_API_KEY`/`OPENAI_MODEL`. No values are included in this document.
