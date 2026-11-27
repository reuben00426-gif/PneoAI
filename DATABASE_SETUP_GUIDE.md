> **Superseded for the current PneoFlow release:** This historical deployment guidance may contain outdated commands, URLs or integrations. Use `PNEOFLOW_RAILWAY_NETLIFY_RELEASE.md` for current supported setup.

# Database Setup Guide for Production

## Prerequisites

- PostgreSQL 14+ or compatible managed service (Supabase, Neon, Railway)
- `psql` CLI or access via host

## Option 1: Supabase (Recommended for Startups)

### Setup

1. Go to https://supabase.com
2. Create new project
3. Wait for provisioning (5-10 minutes)
4. Go to Project Settings → Database
5. Copy connection string from "URI" section

Should look like:

```
postgresql://postgres:password@db.xxx.supabase.co:5432/postgres
```

### Update Environment

```bash
# In .env.production
DATABASE_URL="postgresql://postgres:password@db.xxx.supabase.co:5432/postgres"
```

### Apply Migrations

```bash
cd backend
NODE_ENV=production npx prisma migrate deploy --schema=prisma/schema.prisma
```

## Option 2: Neon (Fast PostgreSQL)

### Setup

1. Go to https://neon.tech
2. Create new project
3. Copy connection string from dashboard

Should look like:

```
postgresql://user:password@ep-xxx.region.neon.tech/dbname?sslmode=require
```

### Apply Migrations

```bash
cd backend
DATABASE_URL="your-neon-url" npx prisma migrate deploy --schema=prisma/schema.prisma
```

## Option 3: Railway

### Setup

1. Go to https://railway.app
2. Create PostgreSQL plugin in project
3. Get connection string from plugin details

### Apply Migrations

Same as above with Railway connection string.

## Verify Database Setup

```bash
# Test connection
psql $DATABASE_URL -c "SELECT version();"

# Check if tables exist
psql $DATABASE_URL -c "\dt"

# Should show tables like: automations, users, executionJobs, etc.
```

## Create Indexes for Performance

Prisma applies indexes automatically from schema, but verify:

```bash
# List all indexes
psql $DATABASE_URL -c "SELECT * FROM pg_indexes WHERE schemaname = 'public';"
```

Expected indexes:

- `users.email` (unique)
- `automations.userId` (for queries)
- `executionJobs.automationId` (for queries)
- `logs.automationId` (for queries)

If missing, Prisma will create them on next migration.

## Backup Strategy

### Supabase Automatic Backups

- Daily backups enabled by default
- 30-day retention
- Accessible from Project Settings → Backups

### Neon Automatic Backups

- Daily backups enabled
- Automatic retention based on tier
- Manual snapshots available

### Manual Backup (All Providers)

```bash
pg_dump $DATABASE_URL > backup_$(date +%Y%m%d_%H%M%S).sql
```

### Restore from Backup

```bash
psql $DATABASE_URL < backup_20260603_120000.sql
```

## Performance Tuning

### Enable Query Logging

```bash
# Supabase: Project Settings → Database → Logs
# Check slow queries (queries slower than 10ms)
```

### Monitor Connections

```bash
psql $DATABASE_URL -c "SELECT datname, count(*) FROM pg_stat_activity GROUP BY datname;"
```

### Scale Database

If experiencing slowness:

1. Supabase: Project Settings → Database → Change Plan
2. Neon: Console → Project Settings → Compute → Increase resources
3. Railway: Modify PostgreSQL plugin resources

## Connection Pooling

Managed PostgreSQL services handle pooling automatically.

For advanced setup (if needed):

- PgBouncer (Supabase includes)
- Connection limit: 100-500 depending on service tier

## Disaster Recovery

1. **Database Down**: Use backup restoration command above
2. **Data Corruption**: Restore from most recent backup
3. **Accidental Deletion**: Restore entire database or specific tables

Keep recent backups accessible for emergency recovery.

## Monitoring Queries

```bash
# List active connections
psql $DATABASE_URL -c "SELECT pid, usename, query FROM pg_stat_activity WHERE state='active';"

# Kill long-running query
psql $DATABASE_URL -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE query LIKE '%YOUR_QUERY%';"

# Database size
psql $DATABASE_URL -c "SELECT pg_size_pretty(pg_database_size(datname)) FROM pg_database WHERE datname = 'postgres';"
```

## SSL/TLS Connection

Most managed PostgreSQL services require SSL:

```bash
# Connection string should include: ?sslmode=require
DATABASE_URL="postgresql://user:password@host:5432/db?sslmode=require"
```

Verify in Prisma client config (`prismaClient.js`):

```javascript
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL,
    },
  },
});
```

This is already configured - no additional changes needed.
