// Thin wrapper around the Hugging Face Inference router (OpenAI-compatible
// chat completions). Retries with exponential backoff (1s -> 2s -> 4s) on
// rate limits (429 / 503).
const HF_ENDPOINT = "https://router.huggingface.co/v1/chat/completions";
const DEFAULT_MODEL = "google/gemma-3-27b-it";
const RETRY_DELAYS_MS = [1000, 2000, 4000];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function extractText(data) {
  const choice = data && data.choices && data.choices[0];
  const content = choice && choice.message && choice.message.content;
  return content ? content.trim() : "";
}

async function callChat(systemPrompt, userText, opts = {}) {
  const token = opts.token || process.env.HF_TOKEN;
  if (!token) {
    throw Object.assign(new Error("Missing HF_TOKEN — add it to .env or the hosting dashboard."), {
      statusCode: 500,
    });
  }

  const model = opts.model || process.env.HF_MODEL || DEFAULT_MODEL;
  const fetchImpl = opts.fetchImpl || fetch;
  const sleepFn = opts.sleep || sleep;

  const body = {
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userText },
    ],
    max_tokens: 1024,
    temperature: 0.6,
  };

  for (let attempt = 0; ; attempt++) {
    const res = await fetchImpl(HF_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    const data = await res.json().catch(() => ({}));
    const rateLimited = res.status === 429 || res.status === 503;

    if (rateLimited && attempt < RETRY_DELAYS_MS.length) {
      await sleepFn(RETRY_DELAYS_MS[attempt]);
      continue;
    }

    if (!res.ok) {
      const message =
        (data.error && data.error.message) || `Hugging Face API error (status ${res.status})`;
      throw Object.assign(new Error(message), { statusCode: res.status });
    }

    const text = extractText(data);
    if (!text) {
      throw Object.assign(new Error("Hugging Face returned an empty response."), { statusCode: 502 });
    }
    return text;
  }
}

module.exports = { callChat, extractText, RETRY_DELAYS_MS };
