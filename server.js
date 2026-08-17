// BloodConnect BD — free-tier agent powered by the Hugging Face Inference router.
// Serves the chat UI and proxies model calls so the token stays server-side.
require("dotenv").config();

const express = require("express");
const fs = require("fs");
const path = require("path");

const { callChat } = require("./lib/llm");
const { pickContext, buildUserMessage } = require("./lib/context");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/data", express.static(path.join(__dirname, "data")));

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
    const reply = await callChat(systemPrompt, userText, {
      token: process.env.HF_TOKEN,
      model: process.env.HF_MODEL,
    });
    res.json({ reply });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// PORT can be "0" or empty in some environments — coerce to a real number.
const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`BloodConnect BD running at http://localhost:${port}`);
});
