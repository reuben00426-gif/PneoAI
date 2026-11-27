const PAGE_KEYS = new Set([
  "dashboard", "automations", "ai-automation", "training", "business",
  "logs", "settings/whatsapp", "pricing", "profile",
]);
const PAGE_TOPICS = {
  dashboard: "Getting started", automations: "Automations", "ai-automation": "AI Builder",
  training: "Training Center", business: "Business Manager", logs: "Logs",
  "settings/whatsapp": "WhatsApp", pricing: "Plans", profile: "Profile",
};
const STOP_WORDS = new Set(["about", "after", "again", "also", "and", "are", "can", "could", "does", "for", "from", "help", "how", "into", "just", "please", "should", "tell", "that", "the", "this", "what", "when", "where", "with", "would", "you", "your"]);

function normalizeContext(input = {}) {
  const pageKey = typeof input.pageKey === "string" && PAGE_KEYS.has(input.pageKey) ? input.pageKey : null;
  const feature = typeof input.feature === "string" ? input.feature.trim().slice(0, 80) : "";
  const helpTopic = typeof input.helpTopic === "string" ? input.helpTopic.trim().slice(0, 80) : "";
  return { pageKey, feature, helpTopic };
}

function tokenize(text) {
  return [...new Set(String(text || "").toLowerCase().match(/[a-z0-9]{2,}/g) || [])].filter((word) => !STOP_WORDS.has(word));
}

function scoreArticle(article, question, context) {
  const terms = tokenize(question);
  if (!terms.length) return 0;
  const fields = [article.title, article.topic, article.explanation, article.steps, article.examples, article.troubleshooting, ...(article.relatedTopics || [])].filter(Boolean);
  const corpus = tokenize(fields.join(" "));
  const hits = terms.filter((term) => corpus.includes(term)).length;
  const coverage = hits / terms.length;
  const titleTopic = tokenize(`${article.title} ${article.topic}`);
  const titleHits = terms.filter((term) => titleTopic.includes(term)).length;
  const pageBoost = context.pageKey && article.pageKey === context.pageKey ? 2 : 0;
  const topicBoost = context.helpTopic && article.topic.toLowerCase() === context.helpTopic.toLowerCase() ? 1.5 : 0;
  const featureBoost = context.feature && `${article.title} ${article.topic}`.toLowerCase().includes(context.feature.toLowerCase()) ? 1 : 0;
  return coverage + titleHits * 0.18 + pageBoost + topicBoost + featureBoost;
}

function rankArticles(articles, question, context = {}) {
  const safeContext = normalizeContext(context);
  return articles
    .filter((article) => article.published && !article.archivedAt)
    .map((article) => ({ article, score: scoreArticle(article, question, safeContext) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.article.title.localeCompare(b.article.title));
}

function answerFromArticle(article) {
  return [article.explanation, article.steps && `Steps:\n${article.steps}`, article.examples && `Example:\n${article.examples}`, article.troubleshooting && `Troubleshooting:\n${article.troubleshooting}`].filter(Boolean).join("\n\n");
}

function getSupportAdmins() {
  return new Set((process.env.PNEOFLOW_SUPPORT_ADMIN_EMAILS || "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean));
}

function isSupportAdmin(email) {
  return getSupportAdmins().has(String(email || "").trim().toLowerCase());
}

function hasSupportArticleModel(prisma) {
  return Boolean(prisma?.supportArticle &&
    typeof prisma.supportArticle.findMany === "function" &&
    typeof prisma.supportArticle.create === "function");
}

function validateArticle(input = {}) {
  const errors = [];
  const textFields = ["title", "topic", "explanation", "steps"];
  for (const field of textFields) {
    if (typeof input[field] !== "string" || !input[field].trim()) errors.push(`${field} is required`);
  }
  const limits = { title: 140, topic: 80, explanation: 5000, steps: 6000, examples: 3000, troubleshooting: 3000 };
  for (const [field, limit] of Object.entries(limits)) {
    if (input[field] != null && (typeof input[field] !== "string" || input[field].length > limit)) errors.push(`${field} must be text under ${limit} characters`);
  }
  if (input.pageKey != null && input.pageKey !== "" && (typeof input.pageKey !== "string" || !PAGE_KEYS.has(input.pageKey))) errors.push("pageKey is not an allowed application page");
  if (input.published != null && typeof input.published !== "boolean") errors.push("published must be a boolean");
  if (input.relatedTopics != null && (!Array.isArray(input.relatedTopics) || input.relatedTopics.length > 8 || input.relatedTopics.some((x) => typeof x !== "string" || x.length > 80))) errors.push("relatedTopics must contain up to 8 short text topics");
  if (errors.length) return { errors };
  return { data: {
    title: input.title.trim(), topic: input.topic.trim(), pageKey: input.pageKey || null,
    explanation: input.explanation.trim(), steps: input.steps.trim(),
    examples: input.examples?.trim() || null, troubleshooting: input.troubleshooting?.trim() || null,
    relatedTopics: input.relatedTopics || [], ...(input.published == null ? {} : { published: input.published }),
  } };
}

module.exports = { PAGE_KEYS, PAGE_TOPICS, normalizeContext, tokenize, rankArticles, answerFromArticle, isSupportAdmin, hasSupportArticleModel, validateArticle };
