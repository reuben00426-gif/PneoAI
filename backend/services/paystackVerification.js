const PAYSTACK_CURRENCY = "NGN";

const validatePaystackAmountAndCurrency = (transaction, expectedAmount) => {
  if (Number(transaction.amount) !== expectedAmount) {
    const error = new Error("Payment amount did not match the selected plan.");
    error.statusCode = 400;
    throw error;
  }

  if (transaction.currency !== PAYSTACK_CURRENCY) {
    const error = new Error("Payment currency did not match the selected plan.");
    error.statusCode = 400;
    throw error;
  }
};

module.exports = {
  PAYSTACK_CURRENCY,
  validatePaystackAmountAndCurrency,
};
