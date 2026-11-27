const tokenize = (value) => new Set(String(value || "").toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);

async function retrieveApprovedKnowledge(prisma, userId, question, limit = 8) {
  const query = String(question || "").trim();
  if (!userId || !query) return [];
  const terms = tokenize(query);
  const rows = await prisma.knowledgeItem.findMany({
    where: { userId, status: "approved" },
    select: { id: true, title: true, content: true, source: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
    take: 200,
  });
  return rows.map((item) => {
    const text = `${item.title} ${item.content}`;
    const words = tokenize(text);
    const score = [...terms].reduce((total, term) => total + (words.has(term) ? 1 : 0), 0) + (text.toLowerCase().includes(query.toLowerCase()) ? 2 : 0);
    return { ...item, score };
  }).filter((item) => item.score > 0).sort((a,b) => b.score-a.score || b.updatedAt-a.updatedAt).slice(0,Math.max(1,Math.min(limit,8))).map(({score,...item})=>item);
}

module.exports = { retrieveApprovedKnowledge };
