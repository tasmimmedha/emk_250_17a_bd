// Demo runner — calls the real Gemini API for the 5 core scenarios.
// Needs GEMINI_API_KEY set (see .env.example). Run with: npm run demo
require("dotenv").config();

const fs = require("fs");
const path = require("path");

const { callGemini } = require("../lib/gemini");
const { pickContext, buildUserMessage } = require("../lib/context");

const systemPrompt = fs.readFileSync(path.join(__dirname, "..", "prompts", "system.txt"), "utf8");

const scenarios = [
  { label: "New diagnosis, no direction", message: "আমার সন্তানের রক্তক্যান্সার হয়েছে, এখন কী করব?", district: "" },
  { label: "District-specific hospital lookup", message: "ঢাকায় ভালো হাসপাতাল কোথায়?", district: "Dhaka" },
  { label: "Urgent blood request", message: "আমার বাবার O+ রক্ত দরকার, জরুরি!", district: "Rajshahi" },
  { label: "What happens next (pipeline)", message: "চিকিৎসা শুরু হয়েছে, এরপর কী হবে?", district: "Sylhet" },
  { label: "Student volunteer inquiry", message: "আমি একজন ছাত্র, স্বেচ্ছাসেবক হতে চাই", district: "" },
];

(async () => {
  if (!process.env.GEMINI_API_KEY) {
    console.log("No GEMINI_API_KEY found — set it first (copy .env.example to .env).");
    process.exit(0);
  }

  for (const s of scenarios) {
    console.log(`\n${"=".repeat(64)}`);
    console.log(`Scenario: ${s.label}`);
    console.log(`District: ${s.district || "(none)"}`);
    console.log(`${"-".repeat(64)}`);
    console.log(`User: ${s.message}`);

    const context = pickContext(s.district);
    const userText = buildUserMessage(s.message, s.district, "bn", context);
    const reply = await callGemini(systemPrompt, userText, {
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL,
    });
    console.log(`\nAgent:\n${reply}`);
  }
  console.log(`\n${"=".repeat(64)}\nDemo complete.`);
})().catch((err) => {
  console.error("Demo failed:", err.message);
  process.exit(1);
});
