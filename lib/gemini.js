// Thin wrapper around the Gemini generateContent endpoint.
// Retries with exponential backoff (1s -> 2s -> 4s) on rate limits (429).
const DEFAULT_MODEL = "gemini-2.5-flash";
const RETRY_DELAYS_MS = [1000, 2000, 4000];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function extractText(data) {
  const candidate = data && data.candidates && data.candidates[0];
  const parts = candidate && candidate.content ? candidate.content.parts || [] : [];
  return parts.map((p) => p.text || "").join("").trim();
}

async function callGemini(systemPrompt, userText, opts = {}) {
  const apiKey = opts.apiKey || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw Object.assign(new Error("Missing GEMINI_API_KEY — add it to .env or the hosting dashboard."), {
      statusCode: 500,
    });
  }

  const model = opts.model || process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const fetchImpl = opts.fetchImpl || fetch;
  const sleepFn = opts.sleep || sleep;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const body = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: "user", parts: [{ text: userText }] }],
    generationConfig: { temperature: 0.6, maxOutputTokens: 1024 },
  };

  for (let attempt = 0; ; attempt++) {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = await res.json().catch(() => ({}));
    const rateLimited =
      res.status === 429 || (data.error && data.error.status === "RESOURCE_EXHAUSTED");

    if (rateLimited && attempt < RETRY_DELAYS_MS.length) {
      await sleepFn(RETRY_DELAYS_MS[attempt]);
      continue;
    }

    if (!res.ok) {
      const message = (data.error && data.error.message) || `Gemini API error (status ${res.status})`;
      throw Object.assign(new Error(message), { statusCode: res.status });
    }

    const text = extractText(data);
    if (!text) {
      throw Object.assign(new Error("Gemini returned an empty response."), { statusCode: 502 });
    }
    return text;
  }
}

module.exports = { callGemini, extractText, RETRY_DELAYS_MS };
