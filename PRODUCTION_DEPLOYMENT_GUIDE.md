> **Superseded for the current PneoFlow release:** This historical deployment guidance may contain outdated commands, URLs or integrations. Use `PNEOFLOW_RAILWAY_NETLIFY_RELEASE.md` for current supported setup.

# Production Deployment Guide

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    PRODUCTION STACK                         │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  FRONTEND                 BACKEND                          │
│  ├─ Vercel/Netlify       ├─ Render/Fly.io/Railway        │
│  ├─ Next.js              ├─ Express.js                    │
│  └─ TypeScript           └─ Node.js                       │
│                                                             │
│  ┌──────────────────────────────────────┐                 │
│  │   External Services                  │                 │
│  ├──────────────────────────────────────┤                 │
│  │ • WhatsApp API (Meta)                │                 │
│  │ • Paddle Payments                    │                 │
│  │ • OpenAI                             │                 │
│  │ • Hosting Provider (DNS, SSL)        │                 │
│  └──────────────────────────────────────┘                 │
│                                                             │
│  ┌──────────────────────────────────────┐                 │
│  │   Data & Queue                       │                 │
│  ├──────────────────────────────────────┤                 │
│  │ • PostgreSQL (Supabase/Neon)         │                 │
│  │ • Redis (Upstash/Managed)            │                 │
│  │ • BullMQ Job Queue                   │                 │
│  └──────────────────────────────────────┘                 │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

## Step 1: Prepare Backend Deployment

### 1.1 Environment Setup

1. Copy `.env.example` to production deployment platform:

```bash
cd backend
cp .env.example .env.production
```

2. Fill in all values:
   - `DATABASE_URL`: PostgreSQL connection string
   - `REDIS_URL`: Redis connection string
   - `JWT_SECRET`: Generate with: `openssl rand -base64 32`
   - All API keys and secrets

### 1.2 Database Setup (PostgreSQL)

#### Option A: Supabase

1. Go to https://supabase.com
2. Create new project
3. Copy connection string to `DATABASE_URL`
4. Run migrations:

```bash
NODE_ENV=production npx prisma migrate deploy --schema=prisma/schema.prisma
```

#### Option B: Neon

1. Go to https://neon.tech
2. Create new database
3. Copy connection string to `DATABASE_URL`
4. Run migrations (same command above)

### 1.3 Redis Setup (Cache & Queue)

#### Option A: Upstash

1. Go to https://upstash.com
2. Create Redis database
3. Copy connection string to `REDIS_URL` (must have auth enabled)
4. Verify connection locally before deploying

#### Option B: AWS ElastiCache / managed provider

1. Set up managed Redis instance
2. Ensure it's accessible from backend deployment region
3. Set connection string in `REDIS_URL`

### 1.4 Backend Deployment (Node.js)

#### Render

1. Connect GitHub repo
2. Create Web Service from `automation-saas` directory
3. Set Environment Variables from `.env.production`
4. Set Build Command: `cd backend && npm install && npx prisma migrate deploy`
5. Set Start Command: `node backend/server.js`
6. Deploy

#### Fly.io

```bash
cd backend
flyctl launch
# Follow prompts, set env vars from .env.production
flyctl deploy
```

#### Railway

1. Connect GitHub
2. Select repo
3. Set environment from `.env.production`
4. Railway auto-detects Node.js
5. Deploy

### 1.5 Deploy Queue Workers

Workers must run separately from API server for scalability.

#### For Render/Fly.io:

Create separate background worker services:

- Automation Worker: `node workers/automationWorker.js`
- WhatsApp Worker: `node workers/whatsappWorker.js`
- AI Worker: `node workers/aiWorker.js`

Set same environment variables as main backend service.

## Step 2: Prepare Frontend Deployment

### 2.1 Environment Configuration

Create `frontend/.env.production`:

```env
NEXT_PUBLIC_API_BASE_URL=https://api.yourdomain.com
NEXT_PUBLIC_AUTH_SECRET=your-jwt-secret
```

### 2.2 Build & Deploy (Vercel)

```bash
cd frontend

# Verify build
npm run build

# Deploy to Vercel
vercel --prod
```

Or connect GitHub directly to Vercel dashboard for continuous deployment.

### 2.3 Configure Custom Domain

1. In Vercel settings, add custom domain
2. Update DNS records (provided by Vercel)
3. Wait for DNS propagation

## Step 3: Configure Custom Domain & SSL

### 3.1 Domain Setup

Your production domain: `yourdomain.com`

- Frontend: `yourdomain.com` (Vercel)
- Backend API: `api.yourdomain.com` (Render/Fly.io/Railway)

### 3.2 DNS Configuration

Update DNS provider (Cloudflare, Route53, etc.):

```
yourdomain.com          CNAME  → cname.vercel.sh
api.yourdomain.com      CNAME  → render.onrender.com (or Fly/Railway CNAME)
```

### 3.3 SSL/TLS

All platforms (Vercel, Render, Fly.io) provide free SSL certificates.

- Automatically renew before expiration
- HTTPS is enabled by default

## Step 4: Security Hardening

### 4.1 Backend Security

✅ Already configured:

- Rate limiting on all endpoints
- Webhook signature verification (WhatsApp, Paddle)
- JWT token validation
- Input validation
- SQL injection protection via Prisma

Still needed:

- [ ] Enable HTTPS enforcement (redirect HTTP → HTTPS)
- [ ] Set security headers (HSTS, X-Frame-Options, etc.)
- [ ] Rotate JWT secret periodically
- [ ] Monitor logs for failed auth attempts

### 4.2 Frontend Security

- [ ] No sensitive API keys in frontend code
- [ ] Use environment variables for API endpoint only
- [ ] Implement Content Security Policy (CSP)
- [ ] Sanitize user inputs

### 4.3 Database Security

- [ ] Set strong PostgreSQL password
- [ ] Enable SSL for database connections
- [ ] Restrict database access to backend service only
- [ ] Enable database backups (automatic on Supabase/Neon)

### 4.4 Redis Security

- [ ] Enable password/auth on Redis
- [ ] Use TLS for Redis connections
- [ ] Restrict access to backend service only

## Step 5: Configure External Services

### 5.1 WhatsApp Business Account

1. Set webhook URL: `https://api.yourdomain.com/whatsapp/webhook`
2. Verify token set in `WHATSAPP_VERIFY_TOKEN`
3. Update `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET` in production env

### 5.2 Paddle Payments

1. Set webhook URL: `https://api.yourdomain.com/paddle/webhook`
2. Update `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET` for production
3. Set `PADDLE_ENVIRONMENT=production`

### 5.3 OpenAI

1. Update `OPENAI_API_KEY` for production
2. Consider rate limiting to prevent unexpected costs

## Step 6: Logging & Monitoring

### 6.1 Application Logging

Production logs are sent to stdout:

- Backend logs: API errors, job failures, Redis issues
- Worker logs: Job execution, automation errors

### 6.2 Monitoring Services (Optional)

Consider adding:

- **Sentry** (error tracking): Set `SENTRY_DSN` in env
- **Datadog** (APM & logs)
- **New Relic** (performance monitoring)
- **LogRocket** (frontend monitoring)

### 6.3 Database Monitoring

- Supabase/Neon dashboards track query performance
- Monitor slow queries and connection limits

### 6.4 Redis Monitoring

- Upstash dashboard shows connection stats
- Monitor eviction rate if memory is limited

## Step 7: Testing Production Environment

### 7.1 API Health Check

```bash
curl https://api.yourdomain.com/health
# Response: {"status":"ok"}
```

### 7.2 Authentication Flow

1. Register new user on frontend
2. Verify email (if configured)
3. Login and check JWT token

### 7.3 Create & Run Automation

1. Create a test automation
2. Trigger execution
3. Verify logs appear in database

### 7.4 WhatsApp Integration

1. Send test message to WhatsApp number
2. Verify webhook is triggered
3. Check automation executes and response is sent

### 7.5 Payments (Paddle)

1. Trigger upgrade flow
2. Verify webhook processes subscription
3. Check database updates correctly

## Step 8: Performance Optimization

### 8.1 Database Indexes

Verify indexes are created:

```bash
# Check Prisma schema has indexes defined
grep -r "@index" prisma/schema.prisma
```

### 8.2 API Compression

✅ Already enabled: gzip compression on all responses

### 8.3 Response Time Targets

- Health check: < 100ms
- Auth endpoints: < 500ms
- Automation endpoints: < 1s
- Queue endpoints: < 500ms (async)

Monitor in production logs.

### 8.4 Database Connection Pooling

Supabase/Neon auto-configure connection pools. Verify in connection string.

## Step 9: Automated Backups & Recovery

### 9.1 Database Backups

- **Supabase/Neon**: Automatic daily backups, 30-day retention
- **Manual backup** (if needed):
  ```bash
  pg_dump $DATABASE_URL > backup.sql
  ```

### 9.2 Redis Backups

Upstash provides automatic snapshots. Configure retention period in dashboard.

### 9.3 Recovery Plan

Keep documented:

- Database backup restore command
- Redis data restore procedure
- Environment variable reset process

## Step 10: Post-Deployment Checklist

- [ ] All environment variables set correctly
- [ ] Database migrations completed successfully
- [ ] Redis connection established and tested
- [ ] Frontend accessible at yourdomain.com
- [ ] Backend accessible at api.yourdomain.com
- [ ] Health check endpoint responds
- [ ] User registration & login working
- [ ] Automation creation & execution working
- [ ] WhatsApp webhook configured and tested
- [ ] Paddle webhooks configured and tested
- [ ] Rate limiting active (check headers)
- [ ] HTTPS/SSL working on all domains
- [ ] Production logs visible (no sensitive data)
- [ ] Monitoring alerts configured (optional)
- [ ] Database backups scheduled
- [ ] Team notified of go-live

---

## Troubleshooting Common Issues

### Backend won't start

- Check `DATABASE_URL` and `REDIS_URL` are accessible
- Verify environment variables are set
- Check logs for specific errors

### Queue jobs not processing

- Verify Redis connection is stable
- Ensure workers are running
- Check queue service logs for errors

### WhatsApp webhooks not firing

- Verify webhook URL is publicly accessible
- Check signature verification token matches
- Ensure rate limiting isn't blocking webhook

### High API latency

- Check database query performance
- Verify rate limiting isn't too strict
- Monitor Redis memory usage

### Authentication failing

- Verify JWT_SECRET is set consistently
- Check token expiration in database
- Ensure CORS is configured for frontend domain

---

## Production Monitoring Commands

```bash
# Monitor backend logs
heroku logs -t  # if using Heroku

# Check database connections
psql $DATABASE_URL -c "SELECT count(*) FROM pg_stat_activity;"

# Check Redis connection
redis-cli -u $REDIS_URL PING

# Monitor queue jobs
redis-cli -u $REDIS_URL KEYS "bull:*"
```

---

## Scaling in Production

As traffic grows:

1. **Scale backend replicas**: Add more instances (Render, Fly.io, Railway auto-scale)
2. **Scale workers independently**: Add more worker instances per queue
3. **Database**: Upgrade to higher tier (Supabase/Neon)
4. **Redis**: Upgrade Redis memory/tier (Upstash)
5. **CDN**: Enable CDN for frontend assets (Vercel includes)

---

## Support & Maintenance

- Monitor error logs daily
- Review queue performance weekly
- Check payment webhook processing
- Monitor WhatsApp API status
- Update dependencies monthly
- Rotate secrets periodically
