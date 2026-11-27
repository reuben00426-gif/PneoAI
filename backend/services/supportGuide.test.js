const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeContext, rankArticles, validateArticle, isSupportAdmin, hasSupportArticleModel } = require("./supportGuide");

const docs = [
  { id: "a", title: "Create automations", topic: "Automations", pageKey: "automations", explanation: "Create and run an automation", steps: "Open automations and save", published: true },
  { id: "b", title: "Business orders", topic: "Business Manager", pageKey: "business", explanation: "Manage orders and customers", steps: "Open business manager", published: true },
  { id: "draft", title: "Create automations draft", topic: "Automations", pageKey: "automations", explanation: "Create automation", steps: "Do this", published: false },
];

test("retrieval returns published help only", () => {
  const results = rankArticles(docs, "create automation", { pageKey: "automations" });
  assert.equal(results[0].article.id, "a");
  assert.equal(results.some(({ article }) => article.id === "draft"), false);
});

test("page context boosts matching help while client context is constrained", () => {
  const ranked = rankArticles(docs, "create", { pageKey: "business" });
  assert.equal(ranked[0].article.id, "b");
  assert.equal(normalizeContext({ pageKey: "../../secrets", feature: "x".repeat(100) }).pageKey, null);
  assert.equal(normalizeContext({ pageKey: "business" }).pageKey, "business");
});

test("unsupported product queries can have no lexical match", () => {
  assert.deepEqual(rankArticles(docs, "transcribe uploaded audio", {}).map(({ article }) => article.id), []);
});

test("entry input validation bounds fields and restricts routes", () => {
  const valid = validateArticle({ title: "Title", topic: "Topic", explanation: "Explain", steps: "Step", pageKey: "training", published: false });
  assert.equal(valid.data.pageKey, "training");
  assert.ok(validateArticle({ title: "Title", topic: "Topic", explanation: "Explain", steps: "Step", pageKey: "../../bad" }).errors);
  assert.ok(validateArticle({ title: "", topic: "Topic", explanation: "Explain", steps: "Step" }).errors);
});

test("support admin access uses only the server email allowlist", () => {
  const previous = process.env.PNEOFLOW_SUPPORT_ADMIN_EMAILS;
  process.env.PNEOFLOW_SUPPORT_ADMIN_EMAILS = "owner@example.test, ops@example.test";
  assert.equal(isSupportAdmin("OWNER@example.test"), true);
  assert.equal(isSupportAdmin("person@example.test"), false);
  if (previous === undefined) delete process.env.PNEOFLOW_SUPPORT_ADMIN_EMAILS;
  else process.env.PNEOFLOW_SUPPORT_ADMIN_EMAILS = previous;
});

test("support Prisma model guard detects a stale generated client", () => {
  assert.equal(hasSupportArticleModel({ supportArticle: { findMany() {}, create() {} } }), true);
  assert.equal(hasSupportArticleModel({ supportArticle: undefined }), false);
});
