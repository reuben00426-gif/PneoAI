function validateAutomation(aiOutput) {
    if (!aiOutput || typeof aiOutput !== "object") {
        throw new Error("AI returned an invalid response.");
    }

    const { name, trigger, action } = aiOutput;

    if (!name || typeof name !== "string") {
        throw new Error("Automation name is missing.");
    }

    if (!trigger || typeof trigger !== "string") {
        throw new Error("Trigger is missing.");
    }

    if (!action || typeof action !== "string") {
        throw new Error("Action is missing.");
    }

    if (!action.startsWith("reply:")) {
        throw new Error("Action must start with 'reply:'.");
    }

    return {
        name: name.trim(),
        trigger: trigger.trim().toLowerCase(),
        action: action.trim(),
    };
}

module.exports = {
    validateAutomation,
};