const test=require("node:test");const assert=require("node:assert/strict");const crypto=require("node:crypto");const {verifySignature,extractIncomingMessages,sendWhatsAppMessage}=require("./whatsapp");
test("WhatsApp signature fails closed without the app secret",()=>{const old=process.env.WHATSAPP_APP_SECRET;delete process.env.WHATSAPP_APP_SECRET;assert.equal(verifySignature({headers:{},rawBody:Buffer.from("{}")}),false);if(old!==undefined)process.env.WHATSAPP_APP_SECRET=old});
test("WhatsApp signature validates the raw request body",()=>{const secret="test-only-secret";const old=process.env.WHATSAPP_APP_SECRET;process.env.WHATSAPP_APP_SECRET=secret;const rawBody=Buffer.from('{"entry":[]}');const signature=`sha256=${crypto.createHmac("sha256",secret).update(rawBody).digest("hex")}`;assert.equal(verifySignature({headers:{"x-hub-signature-256":signature},rawBody}),true);assert.equal(verifySignature({headers:{"x-hub-signature-256":signature},rawBody:Buffer.from("{}")}),false);if(old!==undefined)process.env.WHATSAPP_APP_SECRET=old;else delete process.env.WHATSAPP_APP_SECRET});
test("WhatsApp webhook extraction retains event IDs for queue idempotency",()=>{const messages=extractIncomingMessages({entry:[{changes:[{value:{metadata:{phone_number_id:"pn"},messages:[{id:"wamid-1",from:"2348012345678",type:"text",text:{body:"hello"}}]}}]}]});assert.equal(messages[0].messageId,"wamid-1");assert.equal(messages[0].text,"hello")});

test("provider success requires and returns a provider message identifier", async (t) => {
  const keys = ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  process.env.WHATSAPP_ACCESS_TOKEN = "test-only-token";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "test-only-phone";
  const originalFetch = global.fetch;
  global.fetch = async () => ({ ok: true, json: async () => ({ messages: [{ id: "wamid-test" }] }) });
  t.after(() => {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(previous)) value === undefined ? delete process.env[key] : process.env[key] = value;
  });
  const result = await sendWhatsAppMessage("test-recipient", "test message");
  assert.equal(result.data.messages[0].id, "wamid-test");
});

test("provider 4xx response is a definite non-retryable rejection", async (t) => {
  const keys = ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  process.env.WHATSAPP_ACCESS_TOKEN = "test-only-token";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "test-only-phone";
  const originalFetch = global.fetch;
  global.fetch = async () => ({ ok: false, status: 400, json: async () => ({ error: { message: "rejected" } }) });
  t.after(() => {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(previous)) value === undefined ? delete process.env[key] : process.env[key] = value;
  });
  await assert.rejects(sendWhatsAppMessage("test-recipient", "test message"), (error) => {
    assert.equal(error.deliveryOutcome, "rejected");
    assert.equal(error.retryable, false);
    assert.equal(error.statusCode, 400);
    return true;
  });
});

test("provider 5xx response is ambiguous and is not automatically retried", async (t) => {
  const keys = ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  process.env.WHATSAPP_ACCESS_TOKEN = "test-only-token";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "test-only-phone";
  const originalFetch = global.fetch;
  global.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
  t.after(() => {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(previous)) value === undefined ? delete process.env[key] : process.env[key] = value;
  });
  await assert.rejects(sendWhatsAppMessage("test-recipient", "test message"), (error) => {
    assert.equal(error.deliveryOutcome, "unknown");
    assert.equal(error.retryable, false);
    return true;
  });
});
