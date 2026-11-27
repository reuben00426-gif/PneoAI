const express = require("express");
const authMiddleware = require("../middleware/auth");
const asyncHandler = require("../middleware/asyncHandler");
const { aiLimiter } = require("../middleware/rateLimiter");
const prisma = require("../prismaClient");
const { normalizeContext, tokenize, rankArticles, answerFromArticle, isSupportAdmin, hasSupportArticleModel, validateArticle, PAGE_TOPICS } = require("../services/supportGuide");

const router = express.Router();
router.use(authMiddleware);
const articleSelect = { id: true, title: true, topic: true, pageKey: true, explanation: true, steps: true, examples: true, troubleshooting: true, relatedTopics: true, published: true, archivedAt: true, createdAt: true, updatedAt: true };
const publicArticleWhere = { published: true, archivedAt: null };
const adminOnly = (req, res, next) => isSupportAdmin(req.user.email) ? next() : res.status(403).json({ error: "Support knowledge administration is not enabled for this account." });
const requireSupportModel = (_req, res, next) => hasSupportArticleModel(prisma)
  ? next()
  : res.status(503).json({ error: "Support knowledge is temporarily unavailable. Restart the API with the current Prisma client." });

router.get("/access", (req, res) => {
  const admin = isSupportAdmin(req.user.email);
  res.json({ admin, role: admin ? "support_admin" : "user", capabilities: admin ? ["support_knowledge:manage"] : ["support_knowledge:read_published"] });
});

router.post("/ask", aiLimiter, requireSupportModel, asyncHandler(async (req, res) => {
  const question = req.body?.question;
  if (typeof question !== "string" || !question.trim() || question.length > 1000) return res.status(400).json({ error: "Enter a question up to 1,000 characters." });
  const pageContext = normalizeContext(req.body?.context);
  const isAdmin = isSupportAdmin(req.user.email);
  const context = { ...pageContext, role: isAdmin ? "support_admin" : "user", capabilities: isAdmin ? ["support_knowledge:manage"] : ["support_knowledge:read_published"] };
  const articles = await prisma.supportArticle.findMany({ where: publicArticleWhere, select: articleSelect, take: 200 });
  const ranked = rankArticles(articles, question.trim(), context);
  const terms = tokenize(question);
  const lexical = (article) => {
    const corpus = new Set(tokenize([article.title, article.topic, article.explanation, article.steps, article.examples, article.troubleshooting, ...(article.relatedTopics || [])].filter(Boolean).join(" ")));
    const hits = terms.filter((term) => corpus.has(term)).length;
    return { hits, coverage: terms.length ? hits / terms.length : 0 };
  };
  const direct = ranked.find(({ article }) => lexical(article).hits > 0 && lexical(article).coverage >= 0.25);
  const pageIntent = /\b(what (is|does) this page|what can i do (here|on this page)|what is this for)\b/i.test(question.trim());
  const pageGuide = pageIntent && context.pageKey
    ? ranked.find(({ article }) => article.pageKey === context.pageKey)
    : null;
  const candidateList = ranked.slice(0, 3).map(({ article }) => ({ id: article.id, title: article.title, topic: article.topic, pageKey: article.pageKey }));
  const selected = direct || pageGuide;
  if (!selected) return res.json({ mode: "unanswered", answer: "I couldn't find a reliable answer in the published PneoFlow support guide. Try one of these topics or contact your PneoFlow administrator for help.", suggestions: candidateList });
  return res.json({ mode: "documented", answer: answerFromArticle(selected.article), article: { id: selected.article.id, title: selected.article.title, topic: selected.article.topic, pageKey: selected.article.pageKey }, suggestions: candidateList.filter((item) => item.id !== selected.article.id) });
}));

router.get("/topics", requireSupportModel, asyncHandler(async (req, res) => {
  const context = normalizeContext(req.query);
  const articles = await prisma.supportArticle.findMany({ where: publicArticleWhere, select: { id: true, title: true, topic: true, pageKey: true }, take: 200 });
  const ordered = articles.sort((a, b) => Number(b.pageKey === context.pageKey) - Number(a.pageKey === context.pageKey) || a.title.localeCompare(b.title));
  res.json({ topics: ordered.slice(0, 20), pageTopic: context.pageKey ? PAGE_TOPICS[context.pageKey] : null });
}));

router.get("/admin/articles", adminOnly, requireSupportModel, asyncHandler(async (_req, res) => {
  res.json(await prisma.supportArticle.findMany({ where: { archivedAt: null }, select: articleSelect, orderBy: [{ updatedAt: "desc" }], take: 200 }));
}));
router.post("/admin/articles", adminOnly, requireSupportModel, asyncHandler(async (req, res) => {
  const { data, errors } = validateArticle(req.body);
  if (errors) return res.status(400).json({ error: errors.join("; ") });
  res.status(201).json(await prisma.supportArticle.create({ data, select: articleSelect }));
}));
router.patch("/admin/articles/:id", adminOnly, requireSupportModel, asyncHandler(async (req, res) => {
  const { data, errors } = validateArticle(req.body);
  if (errors) return res.status(400).json({ error: errors.join("; ") });
  const result = await prisma.supportArticle.updateMany({ where: { id: req.params.id, archivedAt: null }, data });
  if (!result.count) return res.status(404).json({ error: "Support entry not found." });
  res.json(await prisma.supportArticle.findUnique({ where: { id: req.params.id }, select: articleSelect }));
}));
router.post("/admin/articles/:id/archive", adminOnly, requireSupportModel, asyncHandler(async (req, res) => {
  const result = await prisma.supportArticle.updateMany({ where: { id: req.params.id, archivedAt: null }, data: { archivedAt: new Date(), published: false } });
  if (!result.count) return res.status(404).json({ error: "Support entry not found." });
  res.json({ archived: true });
}));
router.delete("/admin/articles/:id", adminOnly, requireSupportModel, asyncHandler(async (req, res) => {
  const result = await prisma.supportArticle.deleteMany({ where: { id: req.params.id } });
  if (!result.count) return res.status(404).json({ error: "Support entry not found." });
  res.status(204).end();
}));

module.exports = router;
