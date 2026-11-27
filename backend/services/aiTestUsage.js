const AI_TEST_KIND = "business_knowledge_test";
const MAX_SERIALIZATION_RETRIES = 3;

const utcMonthStart = (date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));

async function reserveAiTestAttempt(prisma, { userId, limit, now = new Date() }) {
  if (!Number.isInteger(limit) || limit < 1) {
    const error = new Error("AI test usage is not configured for this plan.");
    error.statusCode = 403;
    throw error;
  }

  const periodStart = utcMonthStart(now);
  for (let attempt = 0; attempt < MAX_SERIALIZATION_RETRIES; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const used = await tx.aiUsageEvent.count({
          where: { userId, kind: AI_TEST_KIND, createdAt: { gte: periodStart } },
        });
        if (used >= limit) {
          const error = new Error(`Monthly AI test limit reached (${limit}).`);
          error.statusCode = 429;
          throw error;
        }
        await tx.aiUsageEvent.create({
          data: { userId, kind: AI_TEST_KIND, provider: "openai" },
        });
        return { used: used + 1, limit, periodStart };
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (error.code === "P2034" && attempt < MAX_SERIALIZATION_RETRIES - 1) continue;
      throw error;
    }
  }
}

module.exports = { AI_TEST_KIND, utcMonthStart, reserveAiTestAttempt };
