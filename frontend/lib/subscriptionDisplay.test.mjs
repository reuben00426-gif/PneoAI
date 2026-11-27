import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("./subscriptionDisplay.js", import.meta.url), "utf8");
const { getEffectivePlan } = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);

test("frontend recognizes active Basic and Plus subscriptions", () => {
  for (const plan of ["basic", "plus"]) {
    assert.equal(getEffectivePlan({ plan, subscriptionStatus: "active", expiresAt: new Date(Date.now() + 86400000) }), plan.toUpperCase());
  }
});

test("frontend rejects retired, expired and incomplete subscription states", () => {
  assert.equal(getEffectivePlan({ plan: "PLUS", subscriptionStatus: "active", expiresAt: new Date(Date.now() - 1000) }), null);
  assert.equal(getEffectivePlan({ plan: "plus", subscriptionStatus: "active" }), null);
  for (const plan of ["free", "pro", "enterprise", "unrecognized"]) {
    assert.equal(getEffectivePlan({ plan, subscriptionStatus: "active", expiresAt: new Date(Date.now() + 86400000) }), null);
  }
});
