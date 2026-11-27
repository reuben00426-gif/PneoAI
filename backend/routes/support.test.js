const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const http = require("node:http");
const jwt = require("jsonwebtoken");

const articles = [{ id: "guide-1", title: "Create an automation", topic: "Automations", pageKey: "automations", explanation: "Automations connect a trigger to an action.", steps: "Open Automations and save.", examples: null, troubleshooting: null, relatedTopics: [], published: true, archivedAt: null, createdAt: new Date(), updatedAt: new Date() }];
const prismaMock = { user: { findUnique: async ({ where }) => ({ id: where.id, email: where.id, plan: "free", subscriptionStatus: "inactive", expiresAt: null, createdAt: new Date() }) }, supportArticle: {
  findMany: async ({ where } = {}) => articles.filter((article) => !where || where.archivedAt === null ? !article.archivedAt && (!where?.published || article.published) : true),
  create: async ({ data }) => { const row = { id: `guide-${articles.length + 1}`, ...data, archivedAt: null, createdAt: new Date(), updatedAt: new Date() }; articles.push(row); return row; },
  updateMany: async ({ where, data }) => { const row = articles.find((x) => x.id === where.id && (!where.archivedAt || !x.archivedAt)); if (!row) return { count: 0 }; Object.assign(row, data); return { count: 1 }; },
  findUnique: async ({ where }) => articles.find((x) => x.id === where.id),
  deleteMany: async ({ where }) => { const index = articles.findIndex((x) => x.id === where.id); if (index < 0) return { count: 0 }; articles.splice(index, 1); return { count: 1 }; },
} };
const prismaPath = require.resolve("../prismaClient");
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: prismaMock, children: [], paths: [] };
process.env.JWT_SECRET = process.env.JWT_SECRET || "support-test-secret-only";
process.env.PNEOFLOW_SUPPORT_ADMIN_EMAILS = "admin@example.test";
const app = express(); app.use(express.json()); app.use("/support", require("./support"));
const server = http.createServer(app);

test("support requires authentication and returns documented answers without an AI key", async (t) => {
  const savedOpenAIKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  t.after(() => {
    if (savedOpenAIKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = savedOpenAIKey;
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/support`;
  const anonymous = await fetch(`${base}/ask`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: "create automation" }) });
  assert.equal(anonymous.status, 401);
  const token = (email) => jwt.sign({ userId: email }, process.env.JWT_SECRET);
  const ask = async (email, question) => fetch(`${base}/ask`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token(email)}` }, body: JSON.stringify({ question, context: { pageKey: "automations", role: "support_admin", capabilities: ["support_knowledge:manage"] } }) });
  const model = prismaMock.supportArticle;
  prismaMock.supportArticle = undefined;
  const missingClientModel = await ask("user@example.test", "What is this page for?");
  assert.equal(missingClientModel.status, 503);
  assert.match((await missingClientModel.json()).error, /current Prisma client/);
  prismaMock.supportArticle = model;
  const documented = await (await ask("user@example.test", "How do I create an automation?" )).json();
  assert.equal(documented.mode, "documented");
  assert.match(documented.answer, /trigger to an action/);
  const pagePurpose = await (await ask("user@example.test", "What is this page for?" )).json();
  assert.equal(pagePurpose.mode, "documented");
  assert.equal(pagePurpose.article.pageKey, "automations");
  const unknown = await (await ask("user@example.test", "How do I transcribe uploaded audio?" )).json();
  assert.equal(unknown.mode, "unanswered");
  const invalid = await ask("user@example.test", "x".repeat(1001));
  assert.equal(invalid.status, 400);
  const forbidden = await fetch(`${base}/admin/articles`, { headers: { Authorization: `Bearer ${token("user@example.test")}` } });
  assert.equal(forbidden.status, 403);
  const allowed = await fetch(`${base}/admin/articles`, { headers: { Authorization: `Bearer ${token("admin@example.test")}` } });
  assert.equal(allowed.status, 200);
});
