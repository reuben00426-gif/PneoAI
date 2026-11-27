require("./config/loadEnv");
const { PrismaClient } = require("@prisma/client");

const globalForPrisma = globalThis;

function addConnectionLimit(databaseUrl, limit) {
  if (!databaseUrl) return databaseUrl;

  try {
    const dbUrl = new URL(databaseUrl);

    if (!dbUrl.searchParams.has("connection_limit")) {
      dbUrl.searchParams.set("connection_limit", String(limit));
    }

    return dbUrl.toString();
  } catch {
    return databaseUrl;
  }
}

const connectionLimit = Number(process.env.PRISMA_CONNECTION_LIMIT) || 20;

const databaseUrl = addConnectionLimit(
  process.env.DATABASE_URL,
  connectionLimit,
);

const prisma =
  globalForPrisma.__automationSaasPrisma ||
  new PrismaClient({
    datasources: {
      db: {
        url: databaseUrl,
      },
    },
    log: process.env.NODE_ENV === "production" ? ["error"] : ["error", "warn"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__automationSaasPrisma = prisma;
}

module.exports = prisma;
