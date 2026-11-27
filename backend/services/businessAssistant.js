const { hasEntitlement } = require("./subscription");
const { retrieveApprovedKnowledge } = require("./businessKnowledge");
const { answerBusinessQuestion } = require("./aiAutomationGenerator");

const ESCALATE_REPLY = "Thanks for your message. I’ll ask a team member to review this and get back to you.";
const sensitivePattern = /\b(refund|chargeback|complaint|complain|angry|discount|paid|payment|bank|account change|lawsuit|legal|medical|emergency|dispute|fraud|wrong charge)\b/i;
const isSensitiveBusinessQuestion = (question) => sensitivePattern.test(question);

async function createBusinessReply({ prisma, userId, question, staticReply }) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { plan: true, subscriptionStatus: true, expiresAt: true, createdAt: true },
  });
  if (!user || !hasEntitlement(user, "ai_assisted_replies")) return { reply: staticReply, mode: "static" };
  const profile = await prisma.businessProfile.findUnique({ where: { userId }, select: { data: true } });
  if (profile?.data?.aiAssistedReplies !== true) return { reply: staticReply, mode: "static" };
  if (isSensitiveBusinessQuestion(question)) return { reply: ESCALATE_REPLY, mode: "escalated", escalate: true };
  const approvedKnowledge = await retrieveApprovedKnowledge(prisma, userId, question);
  if (!approvedKnowledge.length) return { reply: ESCALATE_REPLY, mode: "escalated", escalate: true };
  try {
    const result = await answerBusinessQuestion({ question, approvedKnowledge, businessProfile: profile.data });
    if (result.mode !== "live") return { reply: staticReply || ESCALATE_REPLY, mode: staticReply ? "mock_static_fallback" : "escalated", escalate: !staticReply };
    if (result.escalate) return { reply: result.answer || ESCALATE_REPLY, mode: "escalated", escalate: true };
    return { reply: result.answer, mode: "ai_assisted", sources: approvedKnowledge.map(({ id, title }) => ({ id, title })) };
  } catch (error) {
    return { reply: staticReply || ESCALATE_REPLY, mode: staticReply ? "provider_error_static_fallback" : "escalated", escalate: !staticReply, errorCode: error.statusCode || error.name || "provider_error" };
  }
}

module.exports = { createBusinessReply, ESCALATE_REPLY, isSensitiveBusinessQuestion };
