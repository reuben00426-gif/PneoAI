# PneoFlow Google OAuth setup

Google OAuth uses the existing PneoFlow JWT session. The backend stores OAuth state and a PKCE verifier in Redis for 10 minutes, validates the state once in the callback, verifies the Google userinfo email, and creates a one-use Redis session handoff code that expires after 60 seconds. The browser then stores the resulting PneoFlow JWT using the existing `localStorage` session mechanism.

Google login does not auto-link a password account based only on matching email. The account owner first signs in with the existing password, starts linking from Profile, and completes Google consent with a verified matching email. A Google identity already attached to another user is rejected.

## Environment variables

Set these on the backend service only:

- `GOOGLE_CLIENT_ID`: OAuth 2.0 Web application client ID.
- `GOOGLE_CLIENT_SECRET`: OAuth 2.0 Web application client secret. Keep it in the host secret store.
- `GOOGLE_CALLBACK_URL`: exact backend callback URL listed in Google Cloud Console.
- `FRONTEND_URL`: frontend origin, `https://pneoflow.netlify.app` in production or `http://localhost:3000` locally.
- Existing `REDIS_URL`: required for expiring, one-use OAuth state and handoff records.
- Existing `JWT_SECRET`: signs the established PneoFlow session.

The frontend does not need a Google secret or a `NEXT_PUBLIC_GOOGLE_*` variable.

## Google Cloud Console

For the current local setup, add this **Authorized JavaScript origin**:

```text
http://localhost:3000
```

For production, add:

```text
https://pneoflow.netlify.app
```

Add these **Authorized redirect URIs**:

```text
http://localhost:5000/auth/google/callback
https://pneoai-production.up.railway.app/auth/google/callback
```

The production URI uses the Railway hostname supplied as the intended API host in the project brief. Confirm it matches the active Railway service's public domain before registering it or setting `GOOGLE_CALLBACK_URL`. If Railway reports another host, use that exact HTTPS origin followed by `/auth/google/callback` instead. Local development needs the backend available at port 5000 and Redis reachable.

Use the Google OAuth consent screen in the intended publishing mode and add authorized test users while the app is in testing mode. Do not treat a successful local mocked test as a live Google sign-in verification.

## Database migration review — not applied

`backend/prisma/schema.prisma` adds nullable unique `User.googleSubject`. The migration `20261204120000_google_oauth_identity` adds that nullable text column and its unique index. Existing password accounts are unchanged; PostgreSQL allows multiple NULL values in the unique index. Rollback, if approved before any Google users are created, is:

```sql
DROP INDEX "User_googleSubject_key";
ALTER TABLE "User" DROP COLUMN "googleSubject";
```

No migration was run. Confirm the target Neon project/branch/database, inspect migration history and pending SQL, back up the database, and approve a migration/rollback plan before applying this migration. Configure the Google OAuth environment variables only after the application Prisma Client and database schema include the field.

## Verification status

Automated tests cover state storage/consumption, PKCE parameters, callback error cases, email verification, one-time handoff replay, first Google account creation, existing-email linking requirements, duplicate identity prevention, and the unchanged email/password flow. They use stubbed Google/Redis/Prisma dependencies. Real OAuth remains unverified until credentials are configured and a production or controlled staging round trip succeeds.
