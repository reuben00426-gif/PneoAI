> **Superseded for the current PneoFlow release:** This historical deployment guidance may contain outdated commands, URLs or integrations. Use `PNEOFLOW_RAILWAY_NETLIFY_RELEASE.md` for current supported setup.

# Production Deployment & Operations Guide

## 🚀 Production Checklist

### Pre-Deployment

- [ ] Redis instance provisioned (Redis Cloud, AWS ElastiCache, Azure Cache for Redis)
- [ ] Redis password configured and stored securely
- [ ] Database backups configured
- [ ] Environment variables reviewed for production
- [ ] Rate limits tuned for expected traffic
- [ ] Worker concurrency calculated based on server resources
- [ ] Monitoring and alerting setup
- [ ] Load balancing configured (if using multiple servers)
- [ ] PM2/systemd process manager setup

---

## 🔐 Environment Configuration

### Backend .env (Production)

```env
# ==================== DATABASE ====================
DATABASE_URL="postgresql://prod_user:prod_password@prod-db.example.com/automation_saas?sslmode=require"

# ==================== SERVER ====================
PORT=5000
NODE_ENV=production

# ==================== SECURITY ====================
JWT_SECRET="use-a-long-random-string-here-32-chars-minimum"

# ==================== REDIS/QUEUE ====================
REDIS_HOST=redis-prod.example.com
REDIS_PORT=6379
REDIS_PASSWORD="use-a-strong-password-here"
# Optional: Use TLS
# REDIS_TLS=true
# REDIS_CA_PATH=/path/to/ca.pem

# ==================== WORKER TUNING ====================
# Adjust based on server CPU/RAM
WORKER_CONCURRENCY=10
WHATSAPP_CONCURRENCY=5
AI_CONCURRENCY=3

# ==================== WHATSAPP ====================
WHATSAPP_ACCESS_TOKEN=your_production_token
WHATSAPP_PHONE_NUMBER_ID=your_production_phone_id
WHATSAPP_VERIFY_TOKEN=your_verify_token
WHATSAPP_GRAPH_API_VERSION=v20.0

# ==================== PAYMENTS ====================
PAYSTACK_SECRET_KEY=your_production_key
PAYSTACK_PUBLIC_KEY=your_production_key

# ==================== FRONTEND ====================
FRONTEND_URL=https://yourdomain.com
```

### Production Redis Configuration

#### Redis Cloud (Recommended for Managed Service)

1. Create Redis Cloud account
2. Create database with:
   - High availability enabled
   - Automatic backups enabled
   - TLS encryption enabled
3. Note connection details:
   - Host: `redis-xxx.c123.us-east-1-2.ec2.cloud.redislabs.com`
   - Port: `12345`
   - Password: `strong-password`

#### AWS ElastiCache

```bash
# Create ElastiCache cluster
aws elasticache create-cache-cluster \
  --cache-cluster-id automation-saas-redis \
  --cache-node-type cache.t3.medium \
  --engine redis \
  --engine-version 7.0 \
  --num-cache-nodes 1 \
  --security-group-ids sg-xxxxx \
  --multi-az \
  --automatic-failover-enabled
```

#### Azure Cache for Redis

```bash
# Create cache
az redis create \
  --resource-group myresourcegroup \
  --name automation-saas-cache \
  --sku Basic \
  --vm-size c0 \
  --enable-non-ssl-port false
```

---

## 🏗️ Deployment Architecture

### Recommended Setup

```
┌─────────────────────────────────────────────┐
│          Load Balancer (nginx/ELB)          │
└────────┬──────────────────────────┬─────────┘
         │                          │
    ┌────▼─────┐              ┌────▼─────┐
    │ Server 1  │              │ Server 2  │
    │ API:5000  │              │ API:5000  │
    │ Worker    │              │ Worker    │
    └─────┬─────┘              └────┬─────┘
          │                         │
          └────────────┬───────────┘
                       │
        ┌──────────────┴──────────────┐
        │                             │
    ┌───▼────┐                 ┌─────▼──┐
    │ Redis  │                 │PostgreSQL
    │ Cluster│                 │ Database
    └────────┘                 └──────────┘
```

### Single Server Setup (Smaller Scale)

```
┌─────────────────────────────┐
│   Server (8GB RAM, 4 CPU)   │
│                             │
│  ┌─────────┐  ┌─────────┐  │
│  │  API    │  │ Worker  │  │
│  │ Port:5000           │  │
│  └─────────┘  └─────────┘  │
└──────────────┬──────────────┘
               │
    ┌──────────┴──────────┐
    │                     │
┌───▼───┐          ┌──────▼──┐
│ Redis │          │PostgreSQL
│Local  │          │ Managed
└───────┘          └──────────┘
```

---

## 🔧 Systemd Service Setup

### API Service (`/etc/systemd/system/automation-api.service`)

```ini
[Unit]
Description=Automation SaaS API
After=network.target redis.service
Wants=redis.service

[Service]
Type=simple
User=app
WorkingDirectory=/opt/automation-saas/backend
EnvironmentFile=/opt/automation-saas/backend/.env
ExecStart=/usr/bin/node server.js
Restart=on-failure
RestartSec=5s
StandardOutput=append:/var/log/automation-saas/api.log
StandardError=append:/var/log/automation-saas/api.log
SyslogIdentifier=automation-api

[Install]
WantedBy=multi-user.target
```

### Worker Service (`/etc/systemd/system/automation-worker.service`)

```ini
[Unit]
Description=Automation SaaS Background Worker
After=network.target redis.service automation-api.service
Wants=redis.service automation-api.service

[Service]
Type=simple
User=app
WorkingDirectory=/opt/automation-saas/backend
EnvironmentFile=/opt/automation-saas/backend/.env
ExecStart=/usr/bin/node worker.js
Restart=on-failure
RestartSec=5s
StandardOutput=append:/var/log/automation-saas/worker.log
StandardError=append:/var/log/automation-saas/worker.log
SyslogIdentifier=automation-worker

[Install]
WantedBy=multi-user.target
```

### Enable and Start Services

```bash
# Create log directory
sudo mkdir -p /var/log/automation-saas
sudo chown app:app /var/log/automation-saas

# Enable services
sudo systemctl daemon-reload
sudo systemctl enable automation-api
sudo systemctl enable automation-worker

# Start services
sudo systemctl start automation-api
sudo systemctl start automation-worker

# Verify
sudo systemctl status automation-api
sudo systemctl status automation-worker

# View logs
sudo tail -f /var/log/automation-saas/api.log
sudo tail -f /var/log/automation-saas/worker.log
```

---

## 📦 PM2 Setup (Alternative to Systemd)

Create `ecosystem.config.js`:

```javascript
module.exports = {
  apps: [
    {
      name: "automation-api",
      script: "backend/server.js",
      instances: 2,
      exec_mode: "cluster",
      env: {
        NODE_ENV: "production",
      },
      error_file: "logs/api-error.log",
      out_file: "logs/api-out.log",
      merge_logs: true,
      autorestart: true,
      watch: false,
      max_memory_restart: "500M",
    },
    {
      name: "automation-worker",
      script: "backend/worker.js",
      instances: 1,
      exec_mode: "fork",
      env: {
        NODE_ENV: "production",
      },
      error_file: "logs/worker-error.log",
      out_file: "logs/worker-out.log",
      merge_logs: true,
      autorestart: true,
      watch: false,
      max_memory_restart: "1000M",
    },
  ],
};
```

Start with PM2:

```bash
npm install -g pm2
pm2 start ecosystem.config.js
pm2 save
pm2 startup
pm2 logs
```

---

## 🔍 Monitoring & Observability

### Health Check Endpoint

Add to `server.js`:

```javascript
app.get("/health/detailed", (req, res) => {
  const health = {
    status: "ok",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    queue: {
      ready: isQueueReady(),
    },
  };
  res.json(health);
});
```

### Monitoring Stack Setup

#### 1. Prometheus Metrics

Install `prom-client`:

```bash
npm install prom-client
```

Add to `server.js`:

```javascript
const client = require("prom-client");

// Register default metrics
client.collectDefaultMetrics();

// Custom metrics
const jobCounter = new client.Counter({
  name: "automation_jobs_total",
  help: "Total number of jobs processed",
  labelNames: ["status"],
});

const jobDuration = new client.Histogram({
  name: "automation_job_duration_seconds",
  help: "Job processing duration",
  buckets: [0.1, 0.5, 1, 2, 5, 10],
});

// Expose metrics
app.get("/metrics", async (req, res) => {
  res.set("Content-Type", client.register.contentType);
  res.end(await client.register.metrics());
});
```

#### 2. Docker Compose for Full Stack

Create `docker-compose.yml`:

```yaml
version: "3.8"

services:
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis-data:/data
    command: redis-server --appendonly yes

  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_USER: automation
      POSTGRES_PASSWORD: secure_password
      POSTGRES_DB: automation_saas
    ports:
      - "5432:5432"
    volumes:
      - postgres-data:/var/lib/postgresql/data

  api:
    build: ./backend
    ports:
      - "5000:5000"
    depends_on:
      - redis
      - postgres
    environment:
      NODE_ENV: production
      REDIS_HOST: redis
      DATABASE_URL: postgresql://automation:secure_password@postgres:5432/automation_saas
    volumes:
      - ./backend/.env:/app/.env

  worker:
    build: ./backend
    command: node worker.js
    depends_on:
      - redis
      - postgres
    environment:
      NODE_ENV: production
      REDIS_HOST: redis
      DATABASE_URL: postgresql://automation:secure_password@postgres:5432/automation_saas
    volumes:
      - ./backend/.env:/app/.env

  prometheus:
    image: prom/prometheus
    ports:
      - "9090:9090"
    volumes:
      - ./monitoring/prometheus.yml:/etc/prometheus/prometheus.yml

  grafana:
    image: grafana/grafana
    ports:
      - "3001:3000"
    depends_on:
      - prometheus

volumes:
  redis-data:
  postgres-data:
```

---

## 🚨 Alert Rules (Prometheus)

Create `monitoring/alert-rules.yml`:

```yaml
groups:
  - name: automation-alerts
    rules:
      - alert: RedisDown
        expr: redis_up == 0
        for: 1m
        annotations:
          summary: "Redis is down"

      - alert: HighJobFailureRate
        expr: |
          (rate(automation_jobs_total{status="failed"}[5m]) /
           rate(automation_jobs_total[5m])) > 0.1
        for: 5m
        annotations:
          summary: "High job failure rate (>10%)"

      - alert: WorkerMemoryHigh
        expr: process_resident_memory_bytes / 1024 / 1024 > 500
        for: 5m
        annotations:
          summary: "Worker memory usage > 500MB"

      - alert: QueueBacklog
        expr: automation_job_queue_size > 1000
        for: 10m
        annotations:
          summary: "Job queue backlog > 1000 jobs"
```

---

## 🔄 Scaling Strategies

### Horizontal Scaling (Multiple API Servers)

1. **Setup Load Balancer (nginx)**

```nginx
upstream automation_api {
    server api1.example.com:5000;
    server api2.example.com:5000;
    server api3.example.com:5000;
}

server {
    listen 80;
    server_name api.example.com;

    location / {
        proxy_pass http://automation_api;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

2. **Shared Redis for all API instances**
   - All APIs connect to same Redis
   - Jobs are shared and picked up by any worker

3. **Scale workers independently**
   - Add more worker servers as needed
   - Each connects to same Redis
   - Automatic load distribution

### Vertical Scaling (Single Server)

1. Increase server resources:
   - RAM: More concurrent jobs
   - CPU: More concurrency per type
   - Storage: More logs and data

2. Tune configuration:

```env
WORKER_CONCURRENCY=20        # Increase if CPU allows
WHATSAPP_CONCURRENCY=10
AI_CONCURRENCY=5
```

---

## 🧹 Maintenance Tasks

### Database Maintenance

```sql
-- Weekly: Analyze tables for query optimization
ANALYZE automation;
ANALYZE "ExecutionJob";
ANALYZE "Log";

-- Monthly: Vacuum tables
VACUUM ANALYZE;

-- Cleanup old data (keep 90 days)
DELETE FROM "ExecutionJob"
WHERE createdAt < NOW() - INTERVAL '90 days'
  AND status IN ('completed', 'failed');
```

### Redis Maintenance

```bash
# Check memory usage
redis-cli INFO memory

# Clear expired keys
redis-cli FLUSHDB

# Backup
redis-cli BGSAVE

# Monitor connections
redis-cli CLIENT LIST
```

### Log Rotation

Create `/etc/logrotate.d/automation-saas`:

```
/var/log/automation-saas/*.log {
    daily
    rotate 14
    compress
    delaycompress
    notifempty
    create 0640 app app
    sharedscripts
    postrotate
        systemctl reload automation-api automation-worker
    endscript
}
```

---

## 🔒 Security Best Practices

1. **Network Security**
   - Redis only accessible from app servers
   - Database only accessible from app servers
   - Use VPC/security groups

2. **Credential Management**
   - Use environment variables (never commit .env)
   - Rotate Redis password quarterly
   - Rotate JWT_SECRET annually

3. **Rate Limiting**
   - Adjust for expected traffic
   - Monitor for abuse patterns
   - Implement CAPTCHA for auth endpoints if needed

4. **Database Security**
   - Enable SSL connections
   - Regular backups with encryption
   - Point-in-time recovery enabled

5. **API Security**
   - Use HTTPS only
   - Implement request signing
   - Add API keys for webhook sources

---

## 📊 Performance Tuning

### Worker Configuration

Adjust based on workload:

```env
# Light: < 100 jobs/day
WORKER_CONCURRENCY=2
WHATSAPP_CONCURRENCY=1
AI_CONCURRENCY=1

# Medium: 100-1000 jobs/day
WORKER_CONCURRENCY=5
WHATSAPP_CONCURRENCY=3
AI_CONCURRENCY=2

# Heavy: > 1000 jobs/day
WORKER_CONCURRENCY=10
WHATSAPP_CONCURRENCY=5
AI_CONCURRENCY=3
```

### Redis Memory

```bash
# Optimize for memory
redis-cli CONFIG SET maxmemory 2gb
redis-cli CONFIG SET maxmemory-policy allkeys-lru
```

### Database Connection Pool

In `prismaClient.js`:

```javascript
new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL + "?connection_limit=20",
    },
  },
});
```

---

## 🧪 Production Testing

### Before Going Live

1. Load testing (5x expected peak)
2. Failover testing (Redis down, DB down)
3. Queue stress testing (10,000 jobs)
4. Rate limit testing
5. Backup/restore testing
6. Rollback procedure testing

```bash
# Load test
artillery quick --count 1000 --num 10 http://api.example.com

# Queue stress test
for i in {1..1000}; do
  curl -X POST http://api.example.com/automations/id/run &
done
wait
```

---

## 📋 Deployment Checklist

- [ ] All environment variables configured
- [ ] Redis instance up and healthy
- [ ] Database migrations run
- [ ] SSL certificates installed
- [ ] DNS updated
- [ ] Load balancer configured
- [ ] Systemd services enabled
- [ ] Monitoring setup and alerting configured
- [ ] Backup schedules configured
- [ ] Logs are being collected and rotated
- [ ] Health check endpoints accessible
- [ ] Performance benchmarks baseline recorded
- [ ] Incident response procedures documented
- [ ] Team trained on monitoring and troubleshooting

---

## 🆘 Emergency Procedures

### Redis Connection Lost

```bash
# 1. Check Redis status
redis-cli ping

# 2. If down, system falls back to direct execution
# Check logs for: "⚠️ Queue system unavailable"

# 3. Restart Redis
sudo systemctl restart redis

# 4. Verify systems reconnect
journalctl -fu automation-api
```

### Worker Not Processing

```bash
# 1. Check worker status
sudo systemctl status automation-worker

# 2. Check queue status
redis-cli ZCARD automation:execution:waiting

# 3. Restart worker
sudo systemctl restart automation-worker

# 4. Monitor logs
sudo journalctl -fu automation-worker
```

### High Memory Usage

```bash
# 1. Identify process
ps aux | grep node

# 2. Check memory profile
node --heap-prof backend/server.js

# 3. Reduce concurrency temporarily
systemctl set-environment WORKER_CONCURRENCY=2

# 4. Restart services
systemctl restart automation-api automation-worker
```

---

## 📚 References

- BullMQ Best Practices: https://docs.bullmq.io/guide/production-checklist
- Redis Production Setup: https://redis.io/topics/security
- Prisma Production Deployment: https://www.prisma.io/docs/guides/deployment/deployment-guides/deploying-to-production
