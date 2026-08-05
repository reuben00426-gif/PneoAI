const express = require("express");
const cors = require("cors");
const compression = require("compression");
const dotenv = require("dotenv");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const NODE_ENV = process.env.NODE_ENV || "development";
const isProduction = NODE_ENV === "production";

const {
  productionLogger,
  errorLogger,
} = require("./middleware/productionLogger");

// =========================
// QUEUE IMPORT
// =========================
const { initializeQueues, isQueueReady } = require("./queue/service");

// =========================
// TRUST PROXY
// =========================
const TRUST_PROXY_ENV = process.env.TRUST_PROXY || process.env.TRUST_PROXY_HOPS;

let TRUST_PROXY = false;

if (
  typeof TRUST_PROXY_ENV !== "undefined" &&
  TRUST_PROXY_ENV !== null &&
  TRUST_PROXY_ENV !== ""
) {
  if (String(TRUST_PROXY_ENV).toLowerCase() === "true") TRUST_PROXY = true;
  else if (String(TRUST_PROXY_ENV).toLowerCase() === "false")
    TRUST_PROXY = false;
  else if (!Number.isNaN(Number(TRUST_PROXY_ENV)))
    TRUST_PROXY = Number(TRUST_PROXY_ENV);
  else TRUST_PROXY = TRUST_PROXY_ENV;
}

if (TRUST_PROXY) {
  app.set("trust proxy", TRUST_PROXY);
  console.log("Express trust proxy set to:", TRUST_PROXY);
}

// =========================
// CORE MIDDLEWARE
// =========================
app.use(compression());

const corsOrigins = isProduction
  ? [
      process.env.FRONTEND_URL || "https://yourdomain.com",
      process.env.API_BASE_URL || "https://api.yourdomain.com",
    ].filter(Boolean)
  : [
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://localhost:3001",
      "http://127.0.0.1:3001",
    ];

app.use(
  cors({
    origin: corsOrigins,
    credentials: true,
  }),
);

app.use(
  express.json({
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: true }));

// =========================
// REQUEST LOGGER
// =========================
if (!isProduction) {
  app.use((req, res, next) => {
    console.log("GLOBAL HIT:", req.method, req.originalUrl);
    next();
  });
}

app.use(productionLogger);

// =========================
// 🚨 QUEUE SAFETY MIDDLEWARE (IMPORTANT FIX)
// =========================
app.use((req, res, next) => {
  // Block AI routes if queue is not ready
  if (req.path === "/ai/generate-automation" && !isQueueReady()) {
    return res.status(503).json({
      error: "AI system is initializing. Please retry in a few seconds.",
    });
  }

  next();
});

// =========================
// ROUTES
// =========================
const authRoutes = require("./routes/auth");
const automationRoutes = require("./routes/automations");
const aiRoutes = require("./routes/ai");
const paymentRoutes = require("./routes/payments");
const paddleRoutes = require("./routes/paddle");
const paddleWebhookRoutes = require("./routes/paddle-webhook");
const webhookRoutes = require("./routes/webhooks");
const whatsappRoutes = require("./routes/whatsapp");
const settingsRoutes = require("./routes/settings");
const errorHandler = require("./middleware/errorHandler");

app.use("/auth", authRoutes);
app.use("/automations", automationRoutes);
app.use("/ai", aiRoutes);
app.use("/payments", paymentRoutes);
app.use("/paddle", paddleRoutes);
app.use("/paddle", paddleWebhookRoutes);
app.use("/webhooks", webhookRoutes);
app.use("/whatsapp", whatsappRoutes);
app.use("/settings", settingsRoutes);

// =========================
// HEALTH CHECK
// =========================
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    queueReady: isQueueReady(),
  });
});

// =========================
// 404 HANDLER
// =========================
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// =========================
// ERROR HANDLING
// =========================
app.use(errorLogger);
app.use(errorHandler);

// =========================
// START SERVER
// =========================
const startServer = async () => {
  try {
    await initializeQueues();
    console.log("Queue system fully ready");

    const server = app.listen(PORT, () => {
      console.log(`Backend listening on port ${PORT} (${NODE_ENV} mode)`);
    });

    // Graceful shutdown
    process.on("SIGTERM", async () => {
      console.log("SIGTERM received: shutting down gracefully");

      server.close(async () => {
        try {
          const prisma = require("./prismaClient");
          await prisma.$disconnect();
        } catch (e) {}

        process.exit(0);
      });
    });
  } catch (error) {
    console.error("Fatal server error:", error);
    process.exit(1);
  }
};

startServer();
