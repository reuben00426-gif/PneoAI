require("../config/loadEnv");

const Redis = require("ioredis");

const redisUrl = process.env.REDIS_URL;

if (!redisUrl) {
  throw new Error("REDIS_URL is not defined. Check your .env file.");
}

// REDIS CONNECTION
const redis = new Redis(redisUrl, {
  lazyConnect: true,
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
});

let _lastRedisLogTs = 0;
const _throttleMs = 5000;

const _throttleLog = (level, ...args) => {
  const now = Date.now();
  if (now - _lastRedisLogTs > _throttleMs) {
    _lastRedisLogTs = now;
    console[level](...args);
  }
};

redis.on("connect", () => {
  _throttleLog("log", "Redis connected");
});

redis.on("ready", () => {
  console.log("Redis ready");
});

redis.on("reconnecting", (delay) => {
  _throttleLog("warn", "Redis reconnecting, delay ms:", delay);
});

redis.on("close", () => {
  _throttleLog("warn", "Redis connection closed");
});

redis.on("end", () => {
  _throttleLog("warn", "Redis connection ended");
});

redis.on("error", (err) => {
  _throttleLog("error", "Redis connection error:", err?.code || err?.name || "redis_error");
});

const waitForRedisReady = async () => {
  if (redis.status === "wait") {
    await redis.connect();
  }

  await redis.ping();
  return redis;
};

const queueConfig = {
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 2000,
    },
    removeOnComplete: true,
    removeOnFail: false,
  },
  settings: {
    maxStalledCount: 3,
    stalledInterval: 5000,
    retryProcessDelay: 5000,
  },
};

module.exports = {
  redis,
  redisUrl,
  waitForRedisReady,
  queueConfig,
  QUEUE_NAMES: {
    AUTOMATION_EXECUTION: "automation_queue",
    WHATSAPP_MESSAGE: "whatsapp_queue",
    AI_PROCESSING: "ai_queue",
  },
};
