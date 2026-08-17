// Offline tests — no API key needed. Uses a stub fetch.
// Run with: npm test
const assert = require("node:assert");

const { callGemini, extractText, RETRY_DELAYS_MS } = require("../lib/gemini");
const { loadData, pickContext, buildUserMessage } = require("../lib/context");
const fs = require("fs");
const path = require("path");

const systemPrompt = fs.readFileSync(path.join(__dirname, "..", "prompts", "system.txt"), "utf8");

// A fake fetch that can be scripted per test.
function makeStub(handler) {
  return async (url, opts) => handler(url, opts);
}

const okResponse = () => ({
  status: 200,
  ok: true,
  json: async () => ({
    candidates: [{ content: { parts: [{ text: "আপনার জেলা কোনটি?" }] } }],
  }),
});

const rateLimited = () => ({
  status: 429,
  ok: false,
  json: async () => ({ error: { status: "RESOURCE_EXHAUSTED", message: "Rate limit" } }),
});

const serverError = () => ({
  status: 500,
  ok: false,
  json: async () => ({ error: { message: "Internal error" } }),
});

const instantSleep = () => Promise.resolve();

// ---------- Phase 1: knowledge base ----------
console.log("1. Knowledge base loads");
const data = loadData();
assert.ok(Array.isArray(data.districts), "districts is an array");
assert.strictEqual(data.districts.length, 64, "exactly 64 districts");
assert.ok(data.hospitals.length > 0, "hospitals present");
assert.ok(data.bloodBanks.length > 0, "blood banks present");
assert.ok(data.pipeline.stages.length >= 5, "pipeline has ordered stages");
assert.ok(data.pipeline.stages.every((s, i) => s.stage === i + 1), "stages ordered 1..n");

// ---------- Phase 2: context trimming ----------
console.log("2. Context is trimmed to the selected district");
const dhaka = pickContext("Dhaka");
assert.ok(dhaka.hospitals.length > 0, "Dhaka hospitals found");
assert.ok(dhaka.hospitals.every((h) => h.district === "Dhaka" || h.tier === "national"), "only Dhaka + national hospitals");
assert.ok(dhaka.hospitals.some((h) => h.district === "Dhaka"), "district hospitals included");

const sylhet = pickContext("sylhet");
assert.ok(sylhet.hospitals.every((h) => h.district === "Sylhet" || h.tier === "national"), "case-insensitive matching");
assert.ok(!sylhet.hospitals.some((h) => h.district === "Khulna"), "no unrelated districts");

const everything = pickContext("");
assert.strictEqual(everything.hospitals.length, data.hospitals.length, "no district -> full list");

// ---------- Prompt building ----------
console.log("3. User prompt contains message, district, context, language note");
const prompt = buildUserMessage("আমার বাবার O+ রক্ত দরকার", "Sylhet", "bn", sylhet);
assert.ok(prompt.includes("আমার বাবার O+ রক্ত দরকার"), "message included");
assert.ok(prompt.includes("Sylhet"), "district included");
assert.ok(prompt.includes("Blood banks from knowledge base"), "blood banks included");
assert.ok(prompt.includes("বাংলায় উত্তর দিন"), "Bangla language note");

const promptEn = buildUserMessage("I need a hospital", "", "en", everything);
assert.ok(promptEn.includes("respond in English"), "English language note");

// ---------- Phase 2: the 5 core scenarios ----------
console.log("4. Five core scenarios build valid prompts with trimmed context");
const scenarios = [
  { label: "New diagnosis, no direction", message: "আমার সন্তানের রক্তক্যান্সার হয়েছে, এখন কী করব?", district: "" },
  { label: "District-specific hospital lookup", message: "ঢাকায় ভালো হাসপাতাল কোথায়?", district: "Dhaka" },
  { label: "Urgent blood request", message: "আমার বাবার O+ রক্ত দরকার, জরুরি!", district: "Rajshahi" },
  { label: "What happens next (pipeline)", message: "চিকিৎসা শুরু হয়েছে, এরপর কী হবে?", district: "Sylhet" },
  { label: "Student volunteer inquiry", message: "আমি একজন ছাত্র, স্বেচ্ছাসেবক হতে চাই", district: "" },
];
for (const s of scenarios) {
  const ctx = pickContext(s.district);
  const promptText = buildUserMessage(s.message, s.district, "bn", ctx);
  assert.ok(promptText.includes(s.message), `${s.label}: message included`);
  assert.ok(promptText.includes("Treatment pipeline"), `${s.label}: pipeline included`);
  assert.ok(ctx.hospitals.length > 0, `${s.label}: has hospital context`);
  console.log(`   - ${s.label}: ok`);
}

// ---------- Gemini wrapper ----------
console.log("5. extractText parses Gemini candidates");
assert.strictEqual(
  extractText({ candidates: [{ content: { parts: [{ text: "hi" }, { text: " there" }] } }] }),
  "hi there"
);
assert.strictEqual(extractText({}), "", "empty response -> empty string");

console.log("6. callGemini returns text on success");
(async () => {
  const reply = await callGemini(systemPrompt, "test", {
    apiKey: "fake-key",
    fetchImpl: makeStub(() => okResponse()),
  });
  assert.strictEqual(reply, "আপনার জেলা কোনটি?");
  console.log("   - ok");

  console.log("7. callGemini retries with backoff on 429, then succeeds");
  let calls = 0;
  const delays = [];
  const reply2 = await callGemini(systemPrompt, "test", {
    apiKey: "fake-key",
    fetchImpl: makeStub(() => {
      calls++;
      return calls <= 2 ? rateLimited() : okResponse();
    }),
    sleep: (ms) => {
      delays.push(ms);
      return instantSleep();
    },
  });
  assert.strictEqual(calls, 3, "called 3 times (2 rate-limited + 1 success)");
  assert.deepStrictEqual(delays, RETRY_DELAYS_MS.slice(0, 2), "backoff delays 1s then 2s");
  assert.strictEqual(reply2, "আপনার জেলা কোনটি?");
  console.log("   - ok");

  console.log("8. callGemini throws after retries are exhausted");
  calls = 0;
  await assert.rejects(
    callGemini(systemPrompt, "test", {
      apiKey: "fake-key",
      fetchImpl: makeStub(() => {
        calls++;
        return rateLimited();
      }),
      sleep: instantSleep,
    }),
    /Rate limit/,
    "raises after exhausting retries"
  );
  assert.strictEqual(calls, RETRY_DELAYS_MS.length + 1, "1 initial + 3 retries");
  console.log("   - ok");

  console.log("9. callGemini surfaces non-rate-limit errors");
  await assert.rejects(
    callGemini(systemPrompt, "test", {
      apiKey: "fake-key",
      fetchImpl: makeStub(() => serverError()),
    }),
    /Internal error/
  );
  console.log("   - ok");

  console.log("10. callGemini requires an API key");
  await assert.rejects(
    callGemini(systemPrompt, "test", {
      apiKey: "",
      fetchImpl: makeStub(() => okResponse()),
    }),
    /GEMINI_API_KEY/
  );
  console.log("   - ok");

  console.log("\nAll tests passed ✅");
})().catch((err) => {
  console.error("\nTest failed:", err.message);
  process.exit(1);
});
