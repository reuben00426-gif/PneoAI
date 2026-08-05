/**
 * Builds prompts for AI providers.
 */

const buildAutomationPrompt = (userInstruction) => {
  return `
You are an expert automation engineer.

Your task is to convert a user's natural language request into a VALID JSON automation.

Return ONLY valid JSON.

The JSON MUST follow this format:

{
  "name": "Automation Name",
  "trigger": "keyword",
  "action": "reply:Message"
}

Rules:

1. Return ONLY JSON.
2. Do not explain anything.
3. trigger must be a single keyword.
4. action must always begin with "reply:"
5. name should be short and descriptive.

Example:

User:
"When someone says hello reply Welcome!"

Output:

{
  "name":"Welcome Automation",
  "trigger":"hello",
  "action":"reply:Welcome!"
}

User Request:

${userInstruction}
`;
};

module.exports = {
  buildAutomationPrompt,
};