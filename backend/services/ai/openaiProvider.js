const { generateAutomationDraft } = require("../aiAutomationGenerator");
const { applyMockPromptDetails, getMockTrigger } = require("./mockAutomationPrompt");

const generateMockAutomation = (userInstruction) => {
  const text = userInstruction.toLowerCase();
  const promptTrigger = getMockTrigger(userInstruction);
  let automation = { name: "General Automation", trigger: "hello", action: "reply:Thank you for contacting us." };

  if (promptTrigger === "business hours") automation = { name: "Business Hours Inquiry", trigger: "business hours", action: "reply:Please contact our team for our current business hours." };
  else if (promptTrigger === "opening hours") automation = { name: "Opening Hours Inquiry", trigger: "opening hours", action: "reply:Please contact our team for our current opening hours." };
  else if (promptTrigger === "hello") automation = { name: "Greeting Automation", trigger: "hello", action: "reply:Hello! How can we help you today?" };
  else if (promptTrigger === "price" || text.includes("price")) automation = { name: "Price Inquiry", trigger: "price", action: "reply:Thank you for your interest. Here is our latest price list." };
  else if (text.includes("delivery")) automation = { name: "Delivery Information", trigger: "delivery", action: "reply:We deliver nationwide. Please send your location." };
  else if (text.includes("order")) automation = { name: "Order Status", trigger: "order", action: "reply:Please send your order number so we can check it." };
  else if (text.includes("thanks")) automation = { name: "Thank You", trigger: "thanks", action: "reply:You're welcome. We appreciate your business." };

  return applyMockPromptDetails(automation, userInstruction);
};

const generateAutomation = async (userInstruction) => {
  const result = await generateAutomationDraft(userInstruction);
  return result.mode === "live"
    ? result
    : { automation: generateMockAutomation(userInstruction), mode: "mock" };
};

module.exports = {
  generateAutomation,
};
