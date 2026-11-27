const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const requiredModels = [
  "supportArticle",
  "businessProfile",
  "knowledgeItem",
  "customer",
  "lead",
  "followUp",
  "businessOrder",
  "executionJob",
  "aiJob",
  "payment",
];
const missingModels = [];
for (const model of requiredModels) {
  console.log(`${model} model:`, typeof prisma[model]);
  if (!prisma[model]) missingModels.push(model);
}

if (missingModels.length) {
  console.error("Generated Prisma Client is missing expected models.");
  process.exitCode = 1;
}

prisma.$disconnect().catch(() => {
  process.exitCode = 1;
});
