> **Superseded for the current PneoFlow release:** This historical deployment guidance may contain outdated commands, URLs or integrations. Use `PNEOFLOW_RAILWAY_NETLIFY_RELEASE.md` for current supported setup.

# Redis Setup Guide for Production

## Requirements

- Redis 6.0+ (for ACL support) or compatible managed service
- Available 24/7 with ≥99.5% uptime SLA
- Connection pooling support
- TLS/SSL enabled

## Option 1: Upstash (Recommended)

### Setup

1. Go to https://upstash.com/console
2. Create new Redis database
3. Select region (choose closest to your backend)
4. Enable **Eviction Policy**: `allkeys-lru` (recommended)
5. Copy REST API or Redis CLI URL

### Connection String

Upstash provides two formats:

**Redis CLI URL** (recommended for BullMQ):

```
redis://default:password@host:port
redis://default:password@host:port?tls=true
```

**REST API URL**:

```
https://user:password@host/
```

### Update Environment

```bash
# In .env.production
REDIS_URL="redis://default:password@host.upstash.io:port?tls=true"
```

### Verify Connection

```bash
cd backend
NODE_ENV=production node -e "
const { redis } = require('./queue/config');
redis.connect().then(() => {
  console.log('✓ Redis connected');
  process.exit(0);
}).catch(err => {
  console.error('✗ Redis failed:', err.message);
  process.exit(1);
});
"
```

## Option 2: AWS ElastiCache

### Setup

1. Go to AWS Console → ElastiCache
2. Create new Redis cluster
3. Select node type (cache.t3.micro for small apps)
4. Enable **Encryption in transit** (TLS)
5. Enable **Automatic backup** (daily snapshots)
6. Copy endpoint (Subnets must be same as backend)

### Connection String

```
redis://user:password@endpoint.ng.0001.use1.cache.amazonaws.com:6379?tls=true
```

### Security Group

Ensure backend service has inbound access:

- Protocol: TCP
- Port: 6379
- Source: Your backend security group

## Option 3: Railway

### Setup

1. Create Redis plugin in Railway project
2. Connection string auto-provided
3. TLS enabled automatically

### Connection String

Railway provides the connection string directly in plugin UI.

## Option 4: Self-Hosted (Not Recommended for Production)

If running your own Redis:

1. Install Redis: `apt-get install redis-server` (Ubuntu)
2. Enable persistence: `appendonly yes` in redis.conf
3. Set password: `requirepass your_secure_password`
4. Enable TLS (requires redis-cli setup)
5. Use strong firewall rules
6. Monitor memory usage

Connection string:

```
redis://user:password@your-redis-host:6379?tls=true
```

## Configuration for BullMQ

`backend/queue/config.js` already handles:

- Connection retries
- Lazy connection
- Automatic reconnection
- Error handling

No additional config needed - just set `REDIS_URL`.

## Memory Management

### Eviction Policies

Set for Upstash/Redis:

- **allkeys-lru** (Recommended): Remove least recently used keys
- **volatile-lru**: Remove expired keys first, then LRU
- **noeviction**: Return error when memory full (not recommended)

### Monitor Memory

```bash
# Connect to Redis
redis-cli -u $REDIS_URL

# Check memory usage
> INFO memory

# Monitor in real-time
> MONITOR
```

### Cache Cleanup

BullMQ automatically cleans completed jobs (configurable in `queue/config.js`):

```javascript
removeOnComplete: true,  // Remove after completion
removeOnFail: false,     // Keep failed jobs for debugging
```

## Performance Tuning

### Connection Pooling

BullMQ with ioredis automatically handles:

- Connection pooling
- Keep-alive pings
- Automatic reconnect

Configured in `queue/config.js`:

```javascript
const redis = new Redis(redisUrl, {
  maxRetriesPerRequest: null, // Auto-retry
  enableReadyCheck: true, // Check ready state
  lazyConnect: true, // Connect on demand
});
```

### Key Expiration

Deduplication keys auto-expire after 24 hours:

```javascript
redis.set(key, value, "EX", 24 * 60 * 60);
```

## Backup Strategy

### Upstash Automatic Backups

- Daily snapshots enabled by default
- Point-in-time recovery available
- Accessible from console

### Manual Backup

```bash
# Snapshot current data
redis-cli -u $REDIS_URL BGSAVE

# Dump to file
redis-cli -u $REDIS_URL --rdb backup.rdb
```

### Restore

For Upstash, use console to restore snapshots.

## Monitoring

### Queue Statistics

```bash
# Monitor jobs in real-time
npm run worker:automation  # Shows active jobs in console
```

### Key Metrics

Monitor in service dashboard:

- **Commands/sec**: Should be steady, not spiking
- **Memory usage**: Should stay under limit
- **Connection count**: Should be stable
- **Evictions**: Should be 0 (indicates memory pressure)

### Alerts

Set up alerts for:

- Redis connection down
- Memory usage > 80%
- Evictions detected
- High command latency (> 100ms)

## Troubleshooting

### "Connection refused"

1. Verify Redis is running: `redis-cli -u $REDIS_URL PING`
2. Check network/firewall rules
3. Verify TLS enabled if required

### "Authentication failed"

1. Check password in connection string
2. Verify `REDIS_URL` environment variable set
3. Check for special characters (URL encode them)

### "Out of memory"

1. Check eviction policy is set
2. Monitor key count: `redis-cli -u $REDIS_URL DBSIZE`
3. Upgrade Redis tier
4. Remove old job data manually:

```bash
redis-cli -u $REDIS_URL
> KEYS "bull:*"              # List all BullMQ keys
> DEL key1 key2 key3         # Remove old jobs
```

### "High latency"

1. Check Redis memory usage (may be swapping)
2. Monitor network latency to Redis
3. Check backend/worker logs for slow queries
4. Increase Redis tier if needed

## Scaling Redis

### When to Upgrade

- Memory usage > 80% consistently
- Evictions detected
- Latency > 50ms
- Commands/sec exceeding tier limit

### Upgrade Path

For Upstash:

1. Console → Upgrade button
2. Select new tier
3. Minor downtime expected

For AWS ElastiCache:

1. Modify cluster
2. Change node type or add replicas

## Disaster Recovery

### If Redis is Down

1. Backend gracefully handles Redis unavailable
2. Queues will retry connecting (logged)
3. User API requests still work (non-queue endpoints)
4. Jobs queue locally (in database) if Redis recovers

### Full Restoration

1. Restore from backup (if available)
2. or reset Redis and re-queue failed jobs
3. Jobs marked "failed" in database will need manual retry

### Prevention

- Keep regular backups enabled
- Use multi-region redundancy (if available)
- Monitor connection health
- Set up alerts

## Production Checklist

- [ ] Connection string set in `.env.production`
- [ ] TLS enabled (URL contains `?tls=true` or similar)
- [ ] Eviction policy configured (allkeys-lru recommended)
- [ ] Automatic backups enabled
- [ ] Network/firewall rules allow backend access
- [ ] Monitoring alerts configured
- [ ] Test connection from backend before go-live
- [ ] Workers start and pick up jobs successfully
- [ ] Queue jobs complete without errors

## Commands Reference

```bash
# Test connection
redis-cli -u $REDIS_URL PING

# Check memory
redis-cli -u $REDIS_URL INFO memory

# List all keys
redis-cli -u $REDIS_URL KEYS "*"

# Check job counts
redis-cli -u $REDIS_URL KEYS "bull:automation_queue:*"
redis-cli -u $REDIS_URL KEYS "bull:whatsapp_queue:*"
redis-cli -u $REDIS_URL KEYS "bull:ai_queue:*"

# Flush all data (⚠️ USE WITH CAUTION IN PRODUCTION ⚠️)
redis-cli -u $REDIS_URL FLUSHALL
```

## Support

Contact Redis provider support if:

- Connection is unstable
- Memory limits exceeded repeatedly
- Performance degrading
- Need emergency restoration
