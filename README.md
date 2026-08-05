# Automation SaaS MVP Foundation

This repository contains a minimal full-stack foundation for an AI Automation SaaS platform.

## Structure

- `frontend` – Next.js app
- `backend` – Express API server
- `prisma` – shared Prisma schema and migrations

## Run locally

1. Install dependencies from the root:

   ```bash
   cd automation-saas
   npm install
   ```

2. Start the backend:

   ```bash
   npm run dev:backend
   ```

3. Start the frontend:

   ```bash
   npm run dev:frontend
   ```

## Environment

- Backend reads `DATABASE_URL` and `PORT` from `./.env`
- Frontend calls backend health endpoint at `http://localhost:5000/health`

## Prisma

The Prisma schema is in `prisma/schema.prisma`.

To generate Prisma client from the backend package:

```bash
cd automation-saas/backend
npx prisma generate --schema=../prisma/schema.prisma
```

To create a migration once PostgreSQL is available:

```bash
cd automation-saas/backend
npx prisma migrate dev --schema=../prisma/schema.prisma --name init
```
