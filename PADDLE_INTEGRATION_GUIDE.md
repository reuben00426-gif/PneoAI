> **Superseded for the current PneoFlow release:** Paddle checkout and webhooks are disabled. Do not follow the enablement steps in this historical guide; use `PNEOFLOW_RAILWAY_NETLIFY_RELEASE.md`.

# 🔗 PADDLE PAYMENT & WEBHOOK INTEGRATION GUIDE

## 📋 Overview

This guide covers the complete Paddle payment integration with webhook automation. The system is designed so that:

- ✅ Users can start checkout from frontend
- ✅ Paddle handles payment securely
- ✅ Webhooks automatically update user subscription status
- ✅ **ZERO manual database updates needed**
- ✅ System works even if frontend is refreshed or payment is delayed
- ✅ Webhook is the **single source of truth** for subscription status

---

## 🎯 Architecture

```
┌──────────────────────────────────────────────────────────┐
│                    USER FLOW                              │
├──────────────────────────────────────────────────────────┤
│                                                            │
│  1. User clicks "Upgrade" on pricing page                 │
│     ↓                                                      │
│  2. Frontend calls POST /paddle/checkout                  │
│     (auth required - only logged-in users)                │
│     ↓                                                      │
│  3. Backend generates Paddle checkout URL                 │
│     Returns: { success: true, url: "https://..." }        │
│     ↓                                                      │
│  4. Frontend redirects: window.location.href = url        │
│     ↓                                                      │
│  5. User completes payment on Paddle (not our server!)    │
│     ↓                                                      │
│  6. Paddle sends webhook → POST /paddle/webhook           │
│     (no auth needed - Paddle calls this)                  │
│     ↓                                                      │
│  7. Backend updates user subscription in database         │
│     - plan: "pro"                                         │
│     - subscriptionStatus: "active"                        │
│     - expiresAt: next billing date                        │
│     ↓                                                      │
│  8. Frontend polls /auth/me endpoint                      │
│     Sees new plan: "pro" and displays upgrade success     │
│                                                            │
└──────────────────────────────────────────────────────────┘
```

---

## 🔧 IMPLEMENTATION DETAILS

### **1. Files Created**

#### `backend/routes/paddle.js` (Checkout Endpoint)

```javascript
POST / paddle / checkout;
```

- **Authentication**: Required (Bearer token)
- **Purpose**: Generate Paddle checkout URL
- **Request**: Empty body
- **Response**:
  ```json
  {
    "success": true,
    "url": "https://checkout.paddle.com/checkout/custom?prices=...",
    "timestamp": "2026-06-03T10:30:00.000Z"
  }
  ```
- **Validation**:
  - Checks if user is authenticated
  - Checks if user is not already on Pro plan
  - Validates `PADDLE_PRICE_ID` is configured
- **Error Handling**:
  - 401: User not authenticated
  - 400: Already on Pro plan
  - 500: PADDLE_PRICE_ID not configured or other errors

#### `backend/routes/paddle-webhook.js` (Webhook Handler)

```javascript
POST / paddle / webhook;
```

- **Authentication**: NONE (Paddle calls this)
- **Purpose**: Process Paddle subscription events
- **Webhook Events Handled**:
  1. **subscription.created** - User just subscribed
     - Sets `plan: "pro"`
     - Sets `subscriptionStatus: "active"`
     - Sets `expiresAt: next_billed_at`
     - Logs: ✅ Upgrading {email} to pro plan
  2. **subscription.updated** - Subscription modified
     - Updates `plan` and `expiresAt`
     - Used when user changes payment method, etc.
  3. **subscription.canceled** - User canceled
     - Sets `plan: "free"`
     - Sets `subscriptionStatus: "inactive"`
     - Sets `expiresAt: null`
     - Logs: ⛔ Canceling subscription
  4. **subscription.paused** - User paused subscription
     - Sets `subscriptionStatus: "paused"`
     - User can still use Pro features temporarily
     - Logs: ⏸️ Pausing subscription
  5. **subscription.resumed** - User resumed subscription
     - Sets `subscriptionStatus: "active"`
     - Logs: ▶️ Resuming subscription

- **Error Handling**:
  - Returns 200 OK even for unknown event types (Paddle doesn't retry)
  - Returns 500 on database errors (Paddle will retry)
  - Logs all errors for debugging

### **2. Files Modified**

#### `backend/.env` (Added Paddle Config)

```bash
# Paddle checkout
PADDLE_PRICE_ID=pri_01kt5apjz9xyc73rxhtc7zhcpc
PADDLE_WEBHOOK_SECRET=whsec_your_webhook_secret
```

#### `backend/server.js` (Registered Routes)

```javascript
const paddleRoutes = require("./routes/paddle");
const paddleWebhookRoutes = require("./routes/paddle-webhook");

app.use("/paddle", paddleRoutes); // Requires auth
app.use("/paddle", paddleWebhookRoutes); // No auth (Paddle external)
```

#### `frontend/pages/pricing.js` (Added Paddle Support)

- Added state: `paymentMethod` ("paystack" or "paddle")
- Added UI: Payment method selector dropdown
- Updated `startCheckout()`: Branches to Paddle or Paystack based on selection
- Paddle flow:
  ```javascript
  const response = await fetch("/paddle/checkout", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
  });
  const { url } = await response.json();
  window.location.href = url; // Redirect to Paddle
  ```

### **3. Database Schema (Existing - No Changes Needed)**

```prisma
model User {
  plan               String       @default("free")
  subscriptionStatus String       @default("inactive")
  expiresAt          DateTime?
  ...
}
```

**Fields Used:**

- `plan`: "free" | "pro" | "enterprise"
- `subscriptionStatus`: "inactive" | "active" | "paused"
- `expiresAt`: Next billing date (null for free users)

---

## 🚀 SETUP INSTRUCTIONS

### **Step 1: Get Paddle Credentials**

1. Go to [paddle.com](https://paddle.com)
2. Create account and business
3. Get your **Price ID** from Paddle Dashboard
   - Navigate: Products → Prices
   - Copy the price ID (format: `pri_...`)
4. Generate **Webhook Secret**:
   - Navigate: Developer Tools → Authentication
   - Copy webhook secret (format: `whsec_...`)

### **Step 2: Update Environment Variables**

In `backend/.env`:

```bash
PADDLE_PRICE_ID=pri_01kt5apjz9xyc73rxhtc7zhcpc
PADDLE_WEBHOOK_SECRET=whsec_your_webhook_secret
```

### **Step 3: Configure Webhook in Paddle Dashboard**

1. Go to [Paddle Dashboard](https://dashboard.paddle.com)
2. Navigate: Developer Tools → Webhooks
3. Add Webhook Endpoint:
   - **URL**: `https://your-domain.com/paddle/webhook`
   - **Events**: Select these:
     - `subscription.created`
     - `subscription.updated`
     - `subscription.canceled`
     - `subscription.paused`
     - `subscription.resumed`
4. Copy the **Webhook Secret** and add to `.env`

### **Step 4: Test Locally (Optional)**

For local testing, you need to expose your backend to the internet:

```bash
# Option A: Using ngrok
ngrok http 5000
# Copy the https URL, e.g., https://abc123.ngrok.io

# Then in Paddle Dashboard:
# Webhook URL: https://abc123.ngrok.io/paddle/webhook
```

Or use Paddle's test mode with test credentials.

### **Step 5: Restart Backend**

```bash
cd backend
npm install # if you added any new packages
npm run dev
```

---

## ✅ TESTING THE INTEGRATION

### **Test 1: Checkout URL Generation (No Payment)**

```bash
# 1. Login and get token
TOKEN=$(curl -s -X POST http://localhost:5000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"user@test.com","password":"pass"}' | jq -r '.token')

# 2. Call checkout endpoint
curl -X POST http://localhost:5000/paddle/checkout \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json"

# Expected response:
# {
#   "success": true,
#   "url": "https://checkout.paddle.com/checkout/custom?prices=pri_...",
#   "timestamp": "2026-06-03T..."
# }
```

### **Test 2: Webhook Simulation**

```bash
# Simulate Paddle webhook (subscription.created)
curl -X POST http://localhost:5000/paddle/webhook \
  -H "Content-Type: application/json" \
  -d '{
    "event_type": "subscription.created",
    "data": {
      "customer": {
        "email": "user@test.com"
      },
      "items": [
        {
          "price": {
            "id": "pri_01kt5apjz9xyc73rxhtc7zhcpc"
          }
        }
      ],
      "next_billed_at": "2026-07-03"
    }
  }'

# Expected response: "ok" (200)

# Verify database update
curl -X GET http://localhost:5000/auth/me \
  -H "Authorization: Bearer $TOKEN" | jq '.user | {plan, subscriptionStatus, expiresAt}'

# Should show: plan: "pro", subscriptionStatus: "active", expiresAt: "2026-07-03T00:00:00.000Z"
```

### **Test 3: Cancel Subscription Webhook**

```bash
curl -X POST http://localhost:5000/paddle/webhook \
  -H "Content-Type: application/json" \
  -d '{
    "event_type": "subscription.canceled",
    "data": {
      "customer": {
        "email": "user@test.com"
      }
    }
  }'

# Verify user downgraded to free
curl -X GET http://localhost:5000/auth/me \
  -H "Authorization: Bearer $TOKEN" | jq '.user | {plan, subscriptionStatus, expiresAt}'

# Should show: plan: "free", subscriptionStatus: "inactive", expiresAt: null
```

### **Test 4: Frontend Payment Method Selector**

1. Navigate to pricing page: `http://localhost:3000/pricing`
2. You should see dropdown: "Payment Method: [Paystack ▼]"
3. Click dropdown → Select "Paddle (New)"
4. Click "Upgrade" on Pro or Enterprise plan
5. Should redirect to Paddle checkout URL (test mode in Paddle dashboard)
6. Complete test payment
7. Paddle webhook fires automatically
8. Check user in database → Should be upgraded to Pro

---

## 🔐 SECURITY FEATURES

### **1. Webhook Verification (In Production)**

Current implementation trusts Paddle webhooks. For production, add signature verification:

```javascript
// Optional: Verify Paddle webhook signature
const crypto = require("crypto");

function verifyPaddleWebhook(req) {
  const signature = req.headers["paddle-signature"];
  const body = req.rawBody; // Ensure this is captured

  const hash = crypto
    .createHmac("sha256", process.env.PADDLE_WEBHOOK_SECRET)
    .update(body)
    .digest("base64");

  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(hash));
}

// Add to webhook route if production
if (!verifyPaddleWebhook(req)) {
  return res.status(401).send("Unauthorized");
}
```

### **2. Email-Based User Lookup**

Both checkout and webhook use email to find user:

- ✅ Paddle sends customer email in checkout and webhook
- ✅ Email is unique in database
- ✅ User cannot fake email (only their own account has it)

### **3. Authentication on Checkout**

- ✅ `/paddle/checkout` requires Bearer token
- ✅ Uses authenticated `req.user` from auth middleware
- ✅ Frontend must have valid JWT to call it
- ✅ Webhook has no auth (Paddle is external, calls our server)

### **4. No Direct Frontend Updates**

- ✅ Webhook is ONLY way to update subscription status
- ✅ Frontend cannot directly call database
- ✅ Frontend can only read `/auth/me` to see updated status
- ✅ Even if user refreshes page mid-payment, webhook handles it

---

## 📊 WEBHOOK LOGGING & DEBUGGING

All webhooks are logged with timestamps and status:

```javascript
console.log("🔔 PADDLE WEBHOOK EVENT:", event.event_type);
console.log("📋 Webhook data:", JSON.stringify(event, null, 2));
console.log(`✅ Upgrading ${customerEmail} to ${plan} plan`);
console.log(`✅ Database updated for ${customerEmail}:`, {...});
```

### **Monitor Webhook Events**

```bash
# Watch backend logs in real-time
tail -f backend-logs.txt | grep "PADDLE WEBHOOK"

# Or check specific user
grep "user@test.com" backend-logs.txt
```

### **Common Webhook Issues**

| Issue                | Cause                          | Solution                                    |
| -------------------- | ------------------------------ | ------------------------------------------- |
| Webhook not received | Paddle can't reach your server | Check firewall, use ngrok for local testing |
| User not updated     | Email mismatch                 | Verify Paddle has correct customer email    |
| 500 error on webhook | Database error                 | Check Prisma connection, user exists        |
| 200 OK but no update | Event type not handled         | Add handler for that event type             |

---

## 🔄 BOTH SYSTEMS COEXIST

The system now supports **BOTH** payment methods:

### **Paystack (Original)**

- Path: `/payments/initialize` → Paystack → Verify with reference
- Used when user selects "Paystack (Existing)" on pricing page
- Existing functionality unchanged

### **Paddle (New)**

- Path: `/paddle/checkout` → Paddle → Webhook verification
- Used when user selects "Paddle (New)" on pricing page
- Both can exist simultaneously

**Frontend dropdown lets user choose:**

```
Payment Method: [ Paystack ▼ ]  ← Users can select either
                [ Paddle    ]     one based on preference
```

---

## 📱 PRODUCTION DEPLOYMENT CHECKLIST

- [ ] Get real Paddle credentials (not test)
- [ ] Update PADDLE_PRICE_ID with production price ID
- [ ] Update PADDLE_WEBHOOK_SECRET with production secret
- [ ] Configure Paddle Dashboard webhook URL to your production domain
- [ ] Test full flow: Sign up → Upgrade → Payment → Webhook → Verify
- [ ] Add webhook signature verification (optional but recommended)
- [ ] Setup monitoring for webhook failures
- [ ] Enable error alerts if webhook returns 500
- [ ] Test cancellation flow
- [ ] Verify expired subscriptions are handled

---

## 🎁 BONUS: CHECKING USER SUBSCRIPTION

### **Frontend - Get Current Status**

```javascript
const response = await fetch("/auth/me", {
  headers: { Authorization: `Bearer ${token}` },
});
const { user } = await response.json();

console.log(user.plan); // "free", "pro", or "enterprise"
console.log(user.subscriptionStatus); // "inactive", "active", "paused"
console.log(user.expiresAt); // Next billing date
```

### **Backend - Check in Middleware**

```javascript
const checkProAccess = (req, res, next) => {
  if (req.user.plan !== "pro" || req.user.subscriptionStatus !== "active") {
    return res.status(403).json({ error: "Pro plan required" });
  }
  next();
};

// Use it:
app.use("/ai", checkProAccess, aiRoutes);
```

---

## 🆘 TROUBLESHOOTING

### **Issue: Webhook not updating user**

```bash
# 1. Check if webhook is being called
# Look for "🔔 PADDLE WEBHOOK EVENT" in logs

# 2. Check if email matches
curl -X GET http://localhost:5000/auth/me \
  -H "Authorization: Bearer $TOKEN" | jq '.user.email'

# 3. Verify email in Paddle webhook matches database email
# Add logging: console.log("Looking up user:", customerEmail);

# 4. Check if user exists
# curl /auth/me should return the user
```

### **Issue: 401 on /paddle/checkout**

```javascript
// Make sure you're sending Bearer token:
fetch("/paddle/checkout", {
  headers: {
    Authorization: `Bearer ${token}`, // ← This is required
  },
});
```

### **Issue: "PADDLE_PRICE_ID not configured"**

```bash
# Check .env file
grep PADDLE_PRICE_ID backend/.env

# If empty, add it:
echo 'PADDLE_PRICE_ID=pri_01kt5apjz9xyc73rxhtc7zhcpc' >> backend/.env

# Restart backend:
npm run dev
```

---

## ✨ FINAL NOTES

> **The webhook is the source of truth. Even if the frontend crashes, gets refreshed, or network hiccups occur, the webhook will still update the user's subscription. Payment is secure, automatic, and reliable.**

Key principles:

1. ✅ Frontend redirects to Paddle (no payment handling on our server)
2. ✅ Paddle processes payment securely
3. ✅ Paddle webhook is the ONLY source of subscription updates
4. ✅ Database is updated atomically when webhook fires
5. ✅ System never crashes (webhook errors are logged, Paddle retries)
6. ✅ User sees instant updates when they refresh page

**Start with Paystack, gradually migrate to Paddle, or offer both!**

---

## 📞 SUPPORT

For issues:

1. Check logs: `tail -f logs.txt | grep PADDLE`
2. Verify Webhook Secret: Paddle Dashboard → Developer Tools
3. Test webhook locally: Use the curl examples above
4. Check database: `SELECT plan, subscriptionStatus, expiresAt FROM "User" WHERE email='user@test.com'`
5. Enable debug mode: `DEBUG=* npm run dev` (shows all activity)
