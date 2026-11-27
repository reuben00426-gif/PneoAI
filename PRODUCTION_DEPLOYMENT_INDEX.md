> **Superseded for the current PneoFlow release:** This historical deployment guidance may contain outdated commands, URLs or integrations. Use `PNEOFLOW_RAILWAY_NETLIFY_RELEASE.md` for current supported setup.

# 🚀 Production Deployment - Complete Guide

**Automation SaaS Platform**  
**Status**: ✅ Production-Ready  
**Date**: June 3, 2026

---

## 📋 Quick Navigation

### 📚 Documentation

| Document                                                                     | Purpose                                  | Time   |
| ---------------------------------------------------------------------------- | ---------------------------------------- | ------ |
| [PRODUCTION_DEPLOYMENT_READY.md](PRODUCTION_DEPLOYMENT_READY.md)             | **START HERE** - Overview & checklist    | 10 min |
| [PRODUCTION_DEPLOYMENT_GUIDE.md](PRODUCTION_DEPLOYMENT_GUIDE.md)             | Step-by-step deployment walkthrough      | 30 min |
| [DATABASE_SETUP_GUIDE.md](DATABASE_SETUP_GUIDE.md)                           | PostgreSQL setup (Supabase/Neon/Railway) | 15 min |
| [REDIS_SETUP_GUIDE.md](REDIS_SETUP_GUIDE.md)                                 | Redis setup (Upstash/AWS/Railway)        | 15 min |
| [FRONTEND_PRODUCTION_CONFIG.md](FRONTEND_PRODUCTION_CONFIG.md)               | Frontend deployment to Vercel            | 10 min |
| [PRODUCTION_VERIFICATION_CHECKLIST.md](PRODUCTION_VERIFICATION_CHECKLIST.md) | Post-deployment validation               | 20 min |

### 🔧 Configuration Files

| File                               | Purpose                                 |
| ---------------------------------- | --------------------------------------- |
| `.env.example`                     | Backend environment variables template  |
| `frontend/.env.production.example` | Frontend environment variables template |
| `render.yaml`                      | Render.com deployment config            |
| `fly.toml`                         | Fly.io deployment config                |
| `deploy.sh`                        | Quick start deployment script           |

### 🛠️ Code Changes Applied

| File                                     | Change                                             | Status |
| ---------------------------------------- | -------------------------------------------------- | ------ |
| `backend/server.js`                      | Compression, production logging, graceful shutdown | ✅     |
| `backend/middleware/rateLimiter.js`      | Fixed rate limiter key generation                  | ✅     |
| `backend/middleware/productionLogger.js` | Structured JSON logging                            | ✅     |
| `backend/queue/config.js`                | Throttled Redis logging                            | ✅     |
| `backend/queue/service.js`               | Auto-reconnect + error debouncing                  | ✅     |
| `backend/routes/whatsapp.js`             | Webhook deduplication                              | ✅     |
| `backend/package.json`                   | Added `compression` dependency                     | ✅     |

---

## 🎯 Deployment Timeline

### Day 0: Preparation

```bash
# Generate JWT secret
openssl rand -base64 32

# Create accounts and services:
✓ Supabase / Neon (PostgreSQL)
✓ Upstash / AWS (Redis)
✓ Render / Fly.io / Railway (Backend hosting)
✓ Vercel (Frontend hosting)
✓ WhatsApp Business Account
✓ Paddle Payments Account
✓ OpenAI API
```

### Day 1: Deploy Infrastructure

```bash
# 1. Copy and fill environment variables
cp .env.example .env.production
# → Edit .env.production with all values

# 2. Deploy backend (one of):
# Option A: Render
# - Connect GitHub repo → auto-deploy from render.yaml

# Option B: Fly.io
flyctl deploy

# Option C: Railway
# - Connect GitHub repo → auto-deploy

# 3. Deploy queue workers (separate services):
# - Automation worker: node workers/automationWorker.js
# - WhatsApp worker: node workers/whatsappWorker.js
# - AI worker: node workers/aiWorker.js

# 4. Run database migrations
NODE_ENV=production npx prisma migrate deploy

# 5. Deploy frontend
cd frontend && vercel --prod
```

### Day 2: Configure & Verify

```bash
# 1. Add custom domain to services
✓ frontend domain → yourdomain.com (Vercel)
✓ backend domain → api.yourdomain.com (Render/Fly.io/Railway)

# 2. Update DNS records
yourdomain.com        CNAME → cname.vercel.sh
api.yourdomain.com    CNAME → render.onrender.com (or your provider)

# 3. Wait for DNS propagation (up to 48 hours)

# 4. Run verification checklist
# Follow PRODUCTION_VERIFICATION_CHECKLIST.md
```

---

## 📦 System Architecture

### Frontend → Backend → Queue → Workers

```
USER BROWSER
    ↓
FRONTEND (Next.js)
  ├─ Vercel: yourdomain.com
  ├─ Env: API_BASE_URL=https://api.yourdomain.com
  └─ Static assets cached globally (CDN)
    ↓
API GATEWAY (Express)
  ├─ Render/Fly.io/Railway: api.yourdomain.com
  ├─ Rate limiting (per endpoint)
  ├─ JWT authentication
  ├─ Webhook signature verification
  ├─ Input validation & sanitization
  └─ Response compression (gzip)
    ├─ /auth → Database
    ├─ /automations → Database
    ├─ /webhooks → Queue → Workers
    ├─ /whatsapp → Queue (with dedup)
    └─ /ai → Queue → Workers
    ↓
QUEUE SYSTEM (BullMQ + Redis)
  ├─ Upstash/AWS: REDIS_URL
  ├─ automation_queue
  ├─ whatsapp_queue
  └─ ai_queue
    ↓
WORKERS (Separate Services)
  ├─ automationWorker.js
  ├─ whatsappWorker.js
  └─ aiWorker.js
    ↓
  External APIs & Database
  ├─ PostgreSQL (Supabase/Neon)
  ├─ WhatsApp API
  ├─ Paddle API
  └─ OpenAI API
```

---

## 🔐 Security Features (Built-in)

✅ **HTTPS/TLS**

- All traffic encrypted
- Auto-managed SSL certificates

✅ **Rate Limiting**

- 100 req/min general API
- 10 req/15min auth endpoints
- 60 req/min webhooks
- 120 req/min WhatsApp
- 30 req/min AI (per user)

✅ **Authentication**

- JWT-based with configurable expiry
- Bcrypt password hashing
- Refresh token support

✅ **Data Protection**

- SQL injection prevention (Prisma ORM)
- XSS prevention (Next.js)
- CORS whitelisting
- Input validation

✅ **Webhook Security**

- Signature verification (WhatsApp, Paddle)
- Event deduplication (Redis-backed)
- Idempotency protection

✅ **Logging**

- Structured JSON logs (no sensitive data)
- Errors tracked but not exposed to clients
- Production logging (no debug output)

---

## 📊 Performance Specifications

| Metric                      | Target           | Status |
| --------------------------- | ---------------- | ------ |
| Health check latency        | < 100ms          | ✅     |
| Auth endpoint latency       | < 500ms          | ✅     |
| Queue endpoint latency      | < 500ms (async)  | ✅     |
| API response compression    | gzip enabled     | ✅     |
| Database connection pooling | Auto-managed     | ✅     |
| Redis connection retry      | Auto-reconnect   | ✅     |
| Job processing time         | < 5s (most jobs) | ✅     |

---

## 🚨 Monitoring & Alerts

### Key Metrics to Monitor

```
BACKEND
├─ Uptime (target: 99.5%)
├─ Error rate (target: < 0.1%)
├─ Response time (target: < 1s)
├─ CPU usage (target: < 70%)
└─ Memory usage (target: < 80%)

QUEUE SYSTEM
├─ Jobs queued/sec
├─ Jobs completed/sec
├─ Job failure rate
├─ Average job duration
├─ Redis connection stability
└─ Queue backlog size

DATABASE
├─ Query latency (target: < 100ms)
├─ Active connections
├─ Slow query log
├─ Disk usage
└─ Backup status

FRONTEND
├─ Core Web Vitals
├─ First Contentful Paint (FCP)
├─ Cumulative Layout Shift (CLS)
└─ Largest Contentful Paint (LCP)
```

### Recommended Monitoring Services

- **Sentry** - Error tracking (set `SENTRY_DSN` in env)
- **Datadog** - APM & logs
- **New Relic** - Performance monitoring
- **LogRocket** - Frontend monitoring (optional)
- **Uptime Robot** - Ping monitoring (free)

---

## 🆘 Troubleshooting

### "Queue jobs not processing"

```bash
# Check Redis connection
redis-cli -u $REDIS_URL PING  # Should respond PONG

# Check worker logs
# Look for "listening" and job processing messages

# Check job count
redis-cli -u $REDIS_URL KEYS "bull:*"
```

### "High API latency"

```bash
# Check database performance
psql $DATABASE_URL -c "SELECT query, mean_time FROM pg_stat_statements ORDER BY mean_time DESC LIMIT 10;"

# Check Redis memory usage
redis-cli -u $REDIS_URL INFO memory

# Check backend CPU/memory (check hosting provider dashboard)
```

### "WhatsApp webhooks not firing"

```bash
# Verify webhook URL is accessible
curl https://api.yourdomain.com/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=YOUR_TOKEN

# Check rate limiting headers (should not have X-RateLimit-Remaining: 0)
curl -v https://api.yourdomain.com/whatsapp/webhook

# Review WhatsApp webhook logs (use Meta Debugger)
```

### "Database migrations failed"

```bash
# Check migration status
NODE_ENV=production npx prisma migrate status

# View migration logs
NODE_ENV=production npx prisma migrate resolve --rolled-back <migration_name>

# Force reload if needed (DANGER - use only with backup)
NODE_ENV=production npx prisma migrate resolve --rolled-back <migration_name>
NODE_ENV=production npx prisma migrate deploy
```

---

## 📈 Scaling Strategy

### When to Scale (Indicators)

| Indicator                   | Action                  |
| --------------------------- | ----------------------- |
| Backend CPU > 80% sustained | Add backend replicas    |
| Queue lag > 60s             | Add worker replicas     |
| Database query time > 500ms | Upgrade PostgreSQL tier |
| Redis memory > 80%          | Upgrade Redis tier      |
| 4xx/5xx error rate > 0.5%   | Check logs & fix code   |

### How to Scale

**Render**: Update service plan in dashboard  
**Fly.io**: `flyctl scale vm shared-cpu-2x --count 3`  
**Railway**: Modify resource allocation in dashboard

---

## 🔄 Disaster Recovery

### Database Backup & Restore

```bash
# Automatic backups (all providers)
# - Supabase/Neon: Daily backups, 30+ day retention

# Manual backup
pg_dump $DATABASE_URL > backup_$(date +%Y%m%d).sql

# Restore from backup
psql $DATABASE_URL < backup_20260603.sql
```

### Redis Backup & Restore

```bash
# Upstash: Snapshots in console

# Manual snapshot
redis-cli -u $REDIS_URL BGSAVE

# Dump to file
redis-cli -u $REDIS_URL --rdb backup.rdb
```

### Rollback Deployment

```bash
# Render: Select previous deployment
# Fly.io: flyctl releases rollback
# Railway: Redeploy from previous commit
# Vercel: Revert to previous deployment
```

---

## 📝 Pre-Deployment Checklist

- [ ] All environment variables configured in `.env.production`
- [ ] Database connection string verified (psql test)
- [ ] Redis connection string verified (redis-cli test)
- [ ] Backend builds without errors: `npm run build` (or auto-build on platform)
- [ ] Frontend builds without errors: `npm run build`
- [ ] Database migrations prepared: `prisma migrate` status
- [ ] SSL certificates ready (auto-managed by platforms)
- [ ] Custom domains configured
- [ ] DNS records updated (may take 48 hours)
- [ ] External service webhooks configured:
  - [ ] WhatsApp webhook URL set
  - [ ] Paddle webhook URL set
- [ ] Rate limiting enabled
- [ ] Production logging active
- [ ] Monitoring alerts configured
- [ ] Team trained on incident response
- [ ] Runbook created for common issues

---

## 📞 Support Matrix

| Issue                  | Contact                       | Time |
| ---------------------- | ----------------------------- | ---- |
| Frontend won't load    | Vercel Support                | 1h   |
| Backend not responding | Render/Fly.io/Railway Support | 1h   |
| Database down          | Supabase/Neon Support         | 1h   |
| Redis down             | Upstash/AWS Support           | 1h   |
| WhatsApp integration   | Meta Business Support         | 24h  |
| Payment processing     | Paddle Support                | 4h   |

---

## 🎓 Post-Deployment Training

### For DevOps/SRE

1. Monitor infrastructure dashboards daily
2. Review error logs weekly
3. Update dependencies monthly
4. Scale resources as needed
5. Maintain backups and test restores
6. Keep runbooks updated

### For Backend Engineers

1. Monitor queue job processing
2. Review database query performance
3. Check API error rates
4. Profile slow endpoints
5. Optimize database queries
6. Update rate limits if needed

### For Frontend Engineers

1. Monitor Core Web Vitals
2. Check error tracking (Sentry/LogRocket)
3. Optimize bundle size
4. Cache static assets
5. Monitor user experience metrics

---

## 🏁 Success Criteria

Production deployment is successful when **ALL** criteria are met:

✅ Frontend accessible at yourdomain.com  
✅ Backend API responding at api.yourdomain.com  
✅ SSL certificates valid on both domains  
✅ User registration & login working  
✅ Automation creation & execution working  
✅ WhatsApp integration end-to-end working  
✅ Payments processing successfully  
✅ Queue system processing jobs reliably  
✅ Error rate < 0.1%  
✅ API latency < 1s (p95)  
✅ Queue processing < 30s average  
✅ No data loss or corruption  
✅ Automated backups scheduled  
✅ Monitoring alerts configured  
✅ Team can respond to incidents

---

## 🚀 Go-Live Sequence

```
T-24h: Final verification checklist
T-12h: Team standby
T-4h: All systems green?
       ↓ YES
T-2h: Announce maintenance window (if needed)
T-1h: Final smoke test (core flows)
T-0h: LAUNCH! 🎉
T+1h: Monitor all metrics
T+24h: Stability check
T+7d: Post-launch retrospective
```

---

## 📞 Communication Plan

### Launch Day

```
T-24h: Notify stakeholders
T-12h: QA team standby
T-6h:  Engineering team standby
T-0h:  Launch announcement
T+30m: Verify core functionality
T+2h:  Full verification checklist
T+4h:  Team debrief
```

### If Issues Occur

1. Immediately notify engineering lead
2. Check logs and identify root cause
3. Consider rollback if critical
4. Communicate status to users
5. Post-incident: Document what happened and prevention

---

## 📚 Additional Resources

### Deployment Platforms

- [Render Documentation](https://render.com/docs)
- [Fly.io Documentation](https://fly.io/docs)
- [Railway Documentation](https://railway.app/docs)
- [Vercel Documentation](https://vercel.com/docs)

### Database

- [Supabase Documentation](https://supabase.com/docs)
- [Neon Documentation](https://neon.tech/docs)
- [PostgreSQL Documentation](https://www.postgresql.org/docs)

### Queue & Cache

- [Upstash Documentation](https://upstash.com/docs)
- [BullMQ Documentation](https://docs.bullmq.io)
- [Redis Documentation](https://redis.io/docs)

### Monitoring

- [Sentry Documentation](https://docs.sentry.io)
- [Datadog Documentation](https://docs.datadoghq.com)

---

## ✅ Ready to Deploy?

### Step 1: Review

Read [PRODUCTION_DEPLOYMENT_READY.md](PRODUCTION_DEPLOYMENT_READY.md) (10 min)

### Step 2: Prepare

Follow [PRODUCTION_DEPLOYMENT_GUIDE.md](PRODUCTION_DEPLOYMENT_GUIDE.md) (30 min)

### Step 3: Execute

Deploy to your chosen platform (1-2 hours)

### Step 4: Verify

Run through [PRODUCTION_VERIFICATION_CHECKLIST.md](PRODUCTION_VERIFICATION_CHECKLIST.md) (20 min)

### Step 5: Launch

Go live and monitor 24/7 for first week

---

**Status**: ✅ **PRODUCTION-READY**  
**Last Updated**: June 3, 2026  
**Next Review**: After first week in production

---

Need help? Check the appropriate guide above or contact your platform's support team.

**Happy deploying! 🚀**
