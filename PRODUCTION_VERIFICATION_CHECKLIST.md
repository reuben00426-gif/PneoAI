# Production Verification Checklist

Use this checklist after deployment to production to ensure all systems are operational.

## Pre-Deployment Verification (Staging)

- [ ] Backend builds without errors: `npm run build`
- [ ] Frontend builds without errors: `next build`
- [ ] Database migrations run successfully
- [ ] Redis connection established
- [ ] All workers start without errors
- [ ] Rate limiting works correctly
- [ ] Logs show no sensitive data

## Post-Deployment Verification

### Infrastructure

- [ ] Backend service is running and healthy
- [ ] All three workers (automation, whatsapp, ai) are running
- [ ] Database is accessible and migrations applied
- [ ] Redis is connected and accepting commands
- [ ] Frontend is deployed and accessible
- [ ] Custom domain SSL certificate is valid

### API Endpoints

- [ ] `GET /health` returns `{"status":"ok"}`
- [ ] `GET /auth/verify` responds with auth status (authenticated or not)
- [ ] Unauthenticated routes are accessible
- [ ] Authenticated routes require valid JWT

### Authentication

- [ ] User registration works
- [ ] Email verification works (if configured)
- [ ] Login generates valid JWT token
- [ ] Refresh token extends session
- [ ] Logout clears session
- [ ] Expired tokens are rejected
- [ ] Invalid signatures are rejected

### Automations

- [ ] User can create automation
- [ ] Automation appears in list
- [ ] Automation can be edited
- [ ] Automation can be deleted
- [ ] Trigger types are validated
- [ ] Action payloads are saved correctly

### Queue System

- [ ] Job queued message appears in logs
- [ ] Worker picks up job and processes it
- [ ] Job completed message appears in logs
- [ ] Failed jobs are retried (3 times max)
- [ ] Job logs are saved to database
- [ ] Duplicate events are ignored (WhatsApp)

### WhatsApp Integration

- [ ] Webhook endpoint is publicly accessible
- [ ] Webhook verification challenge works
- [ ] Incoming messages are processed
- [ ] Automated replies are sent
- [ ] No duplicate jobs from duplicate events
- [ ] WhatsApp errors are logged

### Payments (Paddle)

- [ ] Webhook endpoint is accessible
- [ ] Subscription events create/update user
- [ ] Plan limits are enforced
- [ ] Pro plan features are enabled
- [ ] Failed subscriptions are logged

### AI Features

- [ ] AI endpoint accepts prompts
- [ ] Job is queued successfully
- [ ] AI worker processes job
- [ ] Results are saved to database
- [ ] Errors are handled gracefully

### Logging & Monitoring

- [ ] Error logs appear in terminal/service logs
- [ ] No console.log() in production (use structured logging)
- [ ] Failed jobs are logged with details
- [ ] Rate limiting logs appear when limit exceeded
- [ ] Redis reconnection is logged
- [ ] No sensitive data in logs (passwords, tokens, etc.)

### Security

- [ ] HTTPS is enforced on all domains
- [ ] CORS headers are correct
- [ ] Rate limiting is active
- [ ] Webhook signatures are verified
- [ ] JWT tokens are validated
- [ ] No debug/test endpoints exposed
- [ ] Sensitive environment variables not exposed

### Performance

- [ ] API response times are < 1s (non-queue endpoints)
- [ ] Queue endpoints return quickly (async)
- [ ] Database queries are fast (indexed)
- [ ] No memory leaks visible after 1 hour
- [ ] No Redis connection drops

### Data Integrity

- [ ] User data persists after restart
- [ ] Automation data is consistent
- [ ] Queue jobs complete successfully
- [ ] Logs are saved to database
- [ ] Subscription status is up-to-date

## System Load Test (Optional)

```bash
# Test concurrent requests
ab -n 100 -c 10 https://api.yourdomain.com/health

# Verify rate limiting kicks in
for i in {1..200}; do curl https://api.yourdomain.com/health; done
```

Expected: Rate limit returns 429 after limit exceeded.

## Issue Resolution

If any check fails:

1. **Check logs**: `ssh into backend` or `check platform logs`
2. **Verify environment**: All env vars set correctly
3. **Test connectivity**: Database, Redis, external APIs
4. **Review recent changes**: What changed since last working version
5. **Rollback if needed**: Revert to last known good state

## Sign-Off

- [ ] All checks passed
- [ ] Monitoring alerts configured
- [ ] Team notified of go-live
- [ ] Documentation updated
- [ ] Backup procedures verified

**Date:** ******\_******
**Signed by:** ******\_******
