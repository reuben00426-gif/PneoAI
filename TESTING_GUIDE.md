# Testing & Examples: Queue System

## 📋 Quick Test Checklist

Use this checklist to verify the entire system is working correctly.

---

## ✅ Pre-Flight Checks

### 1. Redis is Running

```bash
redis-cli ping
# Expected output: PONG

redis-cli INFO stats
# Should show connected_clients > 0
```

### 2. Backend Dependencies Installed

```bash
cd backend
npm list bullmq ioredis express-rate-limit
# Should show all three packages
```

### 3. Prisma Schema Updated

```bash
cd backend
npx prisma db push
# Should execute migration for ExecutionJob model
```

### 4. Backend Server Started

```bash
cd backend
npm run dev
# Should see: Backend listening on http://localhost:5000
# And: ✅ Queue system ready - using BullMQ with Redis
```

### 5. Background Worker Started

```bash
cd backend
npm run worker
# Should see: ✅ Background Worker started and listening for jobs
```

---

## 🧪 Test Cases

### Test Case 1: Basic Automation Execution

**Objective**: Verify that automations are queued and executed

**Steps:**

1. Login and create an automation:

```bash
curl -X POST http://localhost:5000/automations \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Automation",
    "trigger": "test_trigger",
    "triggerType": "manual",
    "action": "log:Test execution successful"
  }'
```

2. Run the automation:

```bash
curl -X POST http://localhost:5000/automations/AUTOMATION_ID/run \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Expected Response:**

```json
HTTP/1.1 202 Accepted
{
  "success": true,
  "message": "Automation queued for execution",
  "executionJobId": "550e8400-e29b-41d4-a716-446655440000",
  "bullJobId": "550e8400-e29b-41d4-a716-446655440001",
  "status": "queued",
  "fallback": false
}
```

3. **Worker Terminal Output:**

```
🚀 Processing automation job 550e8400-e29b-41d4-a716-446655440001: { automationId: 'AUTOMATION_ID', attempt: 1 }
🔄 [AUTOMATION] Job 550e8400-e29b-41d4-a716-446655440001 is now active
✅ [AUTOMATION] Job 550e8400-e29b-41d4-a716-446655440001 completed successfully
```

4. **Check Logs:**

```bash
curl -X GET http://localhost:5000/automations/AUTOMATION_ID/logs \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Expected Response:**

```json
[
  {
    "id": "log-id",
    "automationId": "AUTOMATION_ID",
    "message": "Test execution successful",
    "status": "success",
    "jobId": "550e8400-e29b-41d4-a716-446655440000",
    "retryCount": 0,
    "executionTime": 0.234,
    "createdAt": "2024-01-01T10:00:00Z"
  }
]
```

---

### Test Case 2: Webhook Execution

**Objective**: Verify webhooks trigger automation via queue

**Setup:**

1. Get automation ID: `AUTO_ID`
2. Create webhook secret:

```bash
curl -X PATCH http://localhost:5000/automations/AUTO_ID/webhook-secret \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"webhookSecret": "test-secret-123"}'
```

**Test:**

```bash
curl -X POST http://localhost:5000/webhooks/AUTO_ID \
  -H "x-webhook-secret: test-secret-123" \
  -H "Content-Type: application/json" \
  -d '{
    "event": "user_signup",
    "userId": "user123",
    "email": "test@example.com"
  }'
```

**Expected Response:**

```json
HTTP/1.1 202 Accepted
{
  "success": true,
  "message": "Webhook automation queued for execution",
  "executionJobId": "550e8400-e29b-41d4-a716-446655440000"
}
```

---

### Test Case 3: Rate Limiting

**Objective**: Verify rate limiters protect endpoints

#### Auth Rate Limiting (5 per 15 minutes)

```bash
# Run this script
for i in {1..6}; do
  echo "Request $i:"
  curl -X POST http://localhost:5000/auth/login \
    -H "Content-Type: application/json" \
    -d '{"email": "test@test.com", "password": "wrong"}' \
    -w "\nStatus: %{http_code}\n\n"
  sleep 1
done
```

**Expected**: Requests 1-5 return 401 (wrong credentials), request 6 returns 429

#### API Rate Limiting (100 per minute)

```bash
# Quick test - run 101 requests
for i in {1..101}; do
  curl -s http://localhost:5000/health > /dev/null
  if [ $((i % 20)) -eq 0 ]; then
    echo "Completed $i requests"
  fi
done
```

**Expected**: Requests 1-100 succeed (200), request 101 gets 429

---

### Test Case 4: Execution Job Tracking

**Objective**: Verify job status tracking in database

**Steps:**

1. Run automation (from Test Case 1)

2. Query execution jobs:

```bash
curl -X GET http://localhost:5000/automations/AUTOMATION_ID/executions \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Expected Response:**

```json
[
  {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "bullJobId": "550e8400-e29b-41d4-a716-446655440001",
    "status": "completed",
    "retryCount": 0,
    "error": null,
    "source": "manual",
    "startedAt": "2024-01-01T10:00:00.100Z",
    "completedAt": "2024-01-01T10:00:00.334Z",
    "createdAt": "2024-01-01T10:00:00Z"
  }
]
```

3. Check database directly:

```sql
SELECT
  id,
  status,
  retryCount,
  error,
  JSON_EXTRACT(result, '$.message') as message,
  createdAt
FROM ExecutionJob
ORDER BY createdAt DESC
LIMIT 10;
```

---

### Test Case 5: Retry Logic

**Objective**: Verify failed jobs are retried

**Setup:**

Create an automation with a failing action (simulated):

```bash
curl -X POST http://localhost:5000/automations \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Failing Test",
    "trigger": "fail_trigger",
    "triggerType": "manual",
    "action": "invalid_action:this_will_fail"
  }'
```

**Test:**

1. Run automation
2. Watch worker logs - should see 3 retry attempts:

```
🚀 Processing automation job X: { automationId: 'Y', attempt: 1 }
❌ Automation job X failed: Invalid action type
🔄 Retrying in 2000ms...

🚀 Processing automation job X: { automationId: 'Y', attempt: 2 }
❌ Automation job X failed: Invalid action type
🔄 Retrying in 4000ms...

🚀 Processing automation job X: { automationId: 'Y', attempt: 3 }
❌ Automation job X failed: Invalid action type
❌ [AUTOMATION] Job X failed: Invalid action type
```

3. Check log records:

```sql
SELECT message, status, retryCount, createdAt
FROM Log
WHERE automationId = 'FAILING_AUTO_ID'
ORDER BY createdAt DESC;

-- Expected: 3 log records with retryCount 1, 2, 3
```

---

### Test Case 6: Graceful Degradation (Redis Failure)

**Objective**: Verify system works if Redis is unavailable

**Setup:**

1. Stop Redis:

```bash
redis-cli shutdown
```

2. Keep server and worker running

**Test:**

1. Try to run automation:

```bash
curl -X POST http://localhost:5000/automations/AUTO_ID/run \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Expected Response:**

```json
HTTP/1.1 202 Accepted
{
  "success": true,
  "message": "Automation queued for execution",
  "executionJobId": "550e8400-e29b-41d4-a716-446655440000",
  "status": "queued",
  "fallback": true  // ⚠️ Important: fallback mode
}
```

**Server Logs:**

```
⚠️  Queue system unavailable - executing synchronously
```

2. Verify log was created:

```bash
curl -X GET http://localhost:5000/automations/AUTO_ID/logs \
  -H "Authorization: Bearer YOUR_TOKEN"
```

3. Restart Redis:

```bash
redis-server
```

---

### Test Case 7: Frontend Queue Status UI

**Objective**: Verify UI shows queue status

**Steps:**

1. Open http://localhost:3000
2. Login with test account
3. Go to Automations page
4. Create test automation
5. Click "Run" button
6. Immediately click "Show Logs"

**Expected UI:**

- Status badge shows "QUEUED" (blue)
- Execution time shows once completed
- Retry count displayed if retried
- Fallback indicator shown if Redis unavailable

---

## 🔧 Manual Testing with curl

### Complete Flow Example

```bash
# 1. Register
curl -X POST http://localhost:5000/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "password123"
  }'
# Response: { "user": {...}, "token": "jwt-token" }

# 2. Save token
TOKEN="jwt-token"

# 3. Create automation
curl -X POST http://localhost:5000/automations \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Welcome Email",
    "trigger": "user_signup",
    "triggerType": "manual",
    "action": "log:Sending welcome email"
  }'
# Response: { "id": "auto-id", ... }

AUTO_ID="auto-id"

# 4. Run automation
curl -X POST http://localhost:5000/automations/$AUTO_ID/run \
  -H "Authorization: Bearer $TOKEN"
# Response: { "success": true, "status": "queued", ... }

# 5. Check logs (may need to wait 1-2 seconds for processing)
sleep 2
curl -X GET http://localhost:5000/automations/$AUTO_ID/logs \
  -H "Authorization: Bearer $TOKEN"
# Response: [{ "message": "Sending welcome email", "status": "success", ... }]

# 6. Check execution jobs
curl -X GET http://localhost:5000/automations/$AUTO_ID/executions \
  -H "Authorization: Bearer $TOKEN"
# Response: [{ "status": "completed", ... }]
```

---

## 📊 Performance Testing

### Load Testing with Artillery

Create `load-test.yml`:

```yaml
config:
  target: "http://localhost:5000"
  phases:
    - duration: 60
      arrivalRate: 10

scenarios:
  - name: "Automation Execution"
    flow:
      - post:
          url: "/automations/AUTO_ID/run"
          headers:
            Authorization: "Bearer YOUR_TOKEN"
```

Run:

```bash
npm install -g artillery
artillery run load-test.yml
```

---

## 🐛 Debugging Tips

### Enable verbose logging

In `queue/service.js` or `queue/jobs.js`:

```javascript
console.log("DEBUG:", JSON.stringify(data, null, 2));
```

### Monitor Redis in real-time

```bash
redis-cli
> MONITOR
# Shows all Redis commands

# In another terminal:
> KEYS automation:*
> ZCARD automation:execution:waiting
> ZCARD automation:execution:active
```

### Database inspection

```sql
-- Find slowest automations
SELECT
  automationId,
  AVG(executionTime) as avg_time,
  MAX(executionTime) as max_time,
  COUNT(*) as total_runs
FROM Log
GROUP BY automationId
ORDER BY avg_time DESC;

-- Find most retried
SELECT
  automationId,
  message,
  retryCount
FROM Log
WHERE retryCount > 0
ORDER BY retryCount DESC;
```

---

## ✨ Success Indicators

- ✅ Automations return 202 Accepted immediately
- ✅ Worker logs show jobs being processed
- ✅ Logs created in database after job completes
- ✅ Failed jobs retry up to 3 times
- ✅ Rate limiters return 429 when exceeded
- ✅ System works if Redis is unavailable
- ✅ Frontend shows queue status correctly
- ✅ Execution times tracked accurately

---

## 📝 Notes

- Times are in milliseconds/seconds in logs
- Execution time only recorded after job completes
- Retry count increments with each attempt
- Failed jobs stay in database for debugging (unless cleanup runs)
- Rate limits reset based on window (per minute, per 15 minutes, etc.)
