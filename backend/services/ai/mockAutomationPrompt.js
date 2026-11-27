const TRIGGERS = [
  { phrase: "business hours", pattern: /\bbusiness\s+hours?\b/i },
  { phrase: "opening hours", pattern: /\bopening\s+hours?\b/i },
  { phrase: "price", pattern: /\b(?:price|pricing|cost)\b/i },
  { phrase: "hello", pattern: /\bhello\b|\bgreet(?:ing)?s?\b/i },
];

const findTrigger = (text) =>
  TRIGGERS.find(({ pattern }) => pattern.test(text))?.phrase || null;

const extractName = (instruction) => {
  const quoted = instruction.match(
    /\b(?:automation\s+)?(?:named|called)\s+(["'])(.*?)\1/i,
  );
  if (quoted) return quoted[2].trim();

  const unquoted = instruction.match(
    /\b(?:automation\s+)?(?:named|called)\s+(.+?)(?=\s*(?:[.!?;,]|$)|\s+(?:trigger|action)\s*:)/i,
  );
  return unquoted?.[1]?.trim() || null;
};

const extractReply = (instruction) => {
  const describedMessage = instruction.match(
    /\b(?:action\s*:\s*)?(?:reply(?:\s+with)?\s+)?(?:the\s+)?(?:exact(?:ly)?\s+)?message\s*(?:is|:|=)?\s*(["'])([\s\S]*?)\1(?=\s*(?:[.!?;,]|$|\b(?:and|then|trigger|action)\b))/i,
  );
  if (describedMessage) return describedMessage[2];

  const directReply = instruction.match(
    /\baction\s*:\s*reply\s*:\s*(["'])([\s\S]*?)\1(?=\s*(?:[.!?;,]|$|\b(?:and|then|trigger|action)\b))/i,
  );
  return directReply?.[2] ?? null;
};

const parseMockAutomationPrompt = (instruction) => {
  const explicitTrigger = instruction.match(
    /\btrigger\s*:\s*([^.!?;\n]+)/i,
  );

  return {
    name: extractName(instruction),
    trigger: explicitTrigger
      ? findTrigger(explicitTrigger[1])
      : findTrigger(instruction),
    reply: extractReply(instruction),
  };
};

const applyMockPromptDetails = (automation, instruction) => {
  const details = parseMockAutomationPrompt(instruction);
  return {
    ...automation,
    ...(details.name ? { name: details.name } : {}),
    ...(details.trigger ? { trigger: details.trigger } : {}),
    ...(details.reply !== null ? { action: `reply:${details.reply}` } : {}),
  };
};

const getMockTrigger = (instruction) =>
  parseMockAutomationPrompt(instruction).trigger;

module.exports = {
  applyMockPromptDetails,
  getMockTrigger,
};
