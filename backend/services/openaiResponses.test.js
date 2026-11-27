const assert = require("node:assert/strict");
const test = require("node:test");
const { requestOpenAIResponse } = require("./openaiResponses");

const withOpenAIKey = async (callback) => {
  const previous = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "test-only-key";
  try { return await callback(); }
  finally {
    if (previous === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previous;
  }
};

test("request uses the OpenAI Responses API, configured bearer key and timeout", async (t) => {
  const originalFetch = global.fetch;
  t.after(() => { global.fetch = originalFetch; });
  await withOpenAIKey(async () => {
    let captured;
    global.fetch = async (url, options) => {
      captured = { url, options };
      return { ok: true, json: async () => ({ output_text: "ok" }) };
    };
    const result = await requestOpenAIResponse({ model: "gpt-test-model" });
    assert.equal(result.output_text, "ok");
    assert.equal(captured.url, "https://api.openai.com/v1/responses");
    assert.equal(captured.options.headers.Authorization, "Bearer test-only-key");
    assert.equal(captured.options.signal instanceof AbortSignal, true);
    assert.equal(JSON.parse(captured.options.body).model, "gpt-test-model");
  });
});

test("missing credentials fail explicitly without making a request", async () => {
  const previous = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    await assert.rejects(requestOpenAIResponse({}), {
      statusCode: 503,
      code: "openai_not_configured",
    });
  } finally {
    if (previous !== undefined) process.env.OPENAI_API_KEY = previous;
  }
});

test("invalid credentials, rate limits and server errors are sanitized", async (t) => {
  const originalFetch = global.fetch;
  t.after(() => { global.fetch = originalFetch; });
  await withOpenAIKey(async () => {
    for (const [status, expectedStatus, expectedCode] of [
      [401, 503, "openai_authentication_failed"],
      [429, 503, "openai_rate_limited"],
      [500, 502, "openai_request_failed"],
    ]) {
      global.fetch = async () => ({
        ok: false,
        status,
        json: async () => ({ error: { message: "private upstream diagnostic" } }),
      });
      await assert.rejects(requestOpenAIResponse({}), (error) => {
        assert.equal(error.statusCode, expectedStatus);
        assert.equal(error.code, expectedCode);
        assert.doesNotMatch(error.message, /private upstream diagnostic|test-only-key/);
        return true;
      });
    }
  });
});

test("timeout and network failures become safe provider errors", async (t) => {
  const originalFetch = global.fetch;
  t.after(() => { global.fetch = originalFetch; });
  await withOpenAIKey(async () => {
    global.fetch = async () => { const error = new Error("timeout details"); error.name = "TimeoutError"; throw error; };
    await assert.rejects(requestOpenAIResponse({}), { statusCode: 504, code: "openai_timeout" });
    global.fetch = async () => { throw new Error("socket and secret details"); };
    await assert.rejects(requestOpenAIResponse({}), (error) => {
      assert.equal(error.statusCode, 502);
      assert.equal(error.code, "openai_unavailable");
      assert.doesNotMatch(error.message, /socket|secret details/);
      return true;
    });
  });
});

test("invalid provider response bodies fail without exposing upstream content", async (t) => {
  const originalFetch = global.fetch;
  t.after(() => { global.fetch = originalFetch; });
  await withOpenAIKey(async () => {
    global.fetch = async () => ({ ok: true, json: async () => { throw new Error("sensitive response body"); } });
    await assert.rejects(requestOpenAIResponse({}), (error) => {
      assert.equal(error.statusCode, 502);
      assert.equal(error.code, "openai_invalid_response");
      assert.doesNotMatch(error.message, /sensitive response body/);
      return true;
    });
  });
});
