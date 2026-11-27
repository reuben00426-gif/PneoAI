const { generateAutomation } = require("./openaiProvider");
const { validateAutomation } = require("./automationValidator");

async function createAutomationFromPrompt(userInstruction) {
    const aiResult = await generateAutomation(userInstruction);

    return {
        automation: validateAutomation(aiResult.automation),
        mode: aiResult.mode,
    };
}

module.exports = {
    createAutomationFromPrompt,
};
