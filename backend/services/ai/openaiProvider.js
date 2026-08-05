const generateAutomation = async (userInstruction) => {
  const text = userInstruction.toLowerCase();

  let automation = {
    name: "General Automation",
    trigger: "hello",
    action: "reply:Thank you for contacting us.",
  };

  if (text.includes("price")) {
    automation = {
      name: "Price Inquiry",
      trigger: "price",
      action:
        "reply:Thank you for your interest. Here is our latest price list.",
    };
  }

  else if (text.includes("delivery")) {
    automation = {
      name: "Delivery Information",
      trigger: "delivery",
      action:
        "reply:We deliver nationwide. Please send your location.",
    };
  }

  else if (text.includes("order")) {
    automation = {
      name: "Order Status",
      trigger: "order",
      action:
        "reply:Please send your order number so we can check it.",
    };
  }

  else if (text.includes("thanks")) {
    automation = {
      name: "Thank You",
      trigger: "thanks",
      action:
        "reply:You're welcome. We appreciate your business.",
    };
  }

  return automation;
};

module.exports = {
  generateAutomation,
};