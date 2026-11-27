const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";
const OPENAI_REQUEST_TIMEOUT_MS = 20000;

const providerError = (message, statusCode = 502, code = "openai_provider_error") => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
};

async function requestOpenAIResponse(body) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw providerError("OpenAI is not configured.", 503, "openai_not_configured");
  }

  let response;
  try {
    response = await fetch(OPENAI_RESPONSES_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(OPENAI_REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      throw providerError("OpenAI request timed out. Please try again.", 504, "openai_timeout");
    }
    throw providerError("OpenAI could not be reached. Please try again.", 502, "openai_unavailable");
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw providerError("OpenAI returned an invalid response.", 502, "openai_invalid_response");
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw providerError("OpenAI is rate limited. Please try again shortly.", 503, "openai_rate_limited");
    }
    if (response.status === 401 || response.status === 403) {
      throw providerError("OpenAI authentication is unavailable. Check the server configuration.", 503, "openai_authentication_failed");
    }
    throw providerError("OpenAI could not complete the request. Please try again.", 502, "openai_request_failed");
  }

  return data;
}

module.exports = {
  OPENAI_REQUEST_TIMEOUT_MS,
  OPENAI_RESPONSES_URL,
  requestOpenAIResponse,
};
