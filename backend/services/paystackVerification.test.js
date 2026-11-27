const assert = require("node:assert/strict");
const test = require("node:test");
const { PAYSTACK_CURRENCY, validatePaystackAmountAndCurrency } = require("./paystackVerification");
const { PLANS, normalizePlan } = require("./subscription");

test("accepts only the selected Basic/Plus amount in NGN minor units", () => {
  for (const plan of ["BASIC", "PLUS"]) {
    const amount = PLANS[plan].prices.NGN;
    assert.doesNotThrow(() => validatePaystackAmountAndCurrency({ amount, currency: "NGN" }, amount));
  }
  assert.equal(PAYSTACK_CURRENCY, "NGN");
});

test("rejects a payment with a different currency or amount", () => {
  assert.throws(() => validatePaystackAmountAndCurrency({ amount: 700000, currency: "USD" }, PLANS.BASIC.prices.NGN), /currency did not match/);
  assert.throws(() => validatePaystackAmountAndCurrency({ amount: 700001, currency: "NGN" }, PLANS.BASIC.prices.NGN), /amount did not match/);
  assert.throws(() => validatePaystackAmountAndCurrency({ amount: 700000 }, PLANS.BASIC.prices.NGN), /currency did not match/);
});

test("payment metadata using retired plan identifiers cannot normalize to a paid plan", () => {
  for (const plan of ["FREE", "PRO", "ENTERPRISE", "unexpected"]) assert.equal(normalizePlan(plan), null);
});
