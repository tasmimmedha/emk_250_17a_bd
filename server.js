// BloodConnect BD — free-tier Gemini agent.
// Serves the chat UI and proxies Gemini calls so the API key stays server-side.
require("dotenv").config();

const express = require("express");
const fs = require("fs");
const path = require("path");

const { callGemini } = require("./lib/gemini");
const { pickContext, buildUserMessage } = require("./lib/context");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const systemPrompt = fs.readFileSync(path.join(__dirname, "prompts", "system.txt"), "utf8");

app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

app.post("/api/chat", async (req, res) => {
  const { message, district = "", language = "bn" } = req.body || {};

  if (!message || !message.trim()) {
    return res.status(400).json({ error: "Message is required." });
  }

  try {
    const context = pickContext(district);
    const userText = buildUserMessage(message.trim(), district, language, context);
    const reply = await callGemini(systemPrompt, userText, {
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL,
    });
    res.json({ reply });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`BloodConnect BD running at http://localhost:${port}`);
});
