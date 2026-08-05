const { generateAutomation } = require("./openaiProvider");
const { validateAutomation } = require("./automationValidator");

async function createAutomationFromPrompt(userInstruction) {
    const aiResult = await generateAutomation(userInstruction);

    return validateAutomation(aiResult);
}

module.exports = {
    createAutomationFromPrompt,
};