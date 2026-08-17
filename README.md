# 🩸 BloodConnect BD

A Bangla-first AI assistant that helps people in Bangladesh find the right **hospital**, connect with a **blood bank**, and understand the **next treatment step** — powered by **Google's Gemma** model, served through the **Hugging Face Inference API**.

## The problem

When someone in Bangladesh gets a serious diagnosis (blood cancer, thalassemia, surgery needing blood), families often don't know:

- Which hospital to go to, and where
- How to arrange blood or platelets in an emergency
- What happens next in treatment

Finding this out usually means phone calls, Facebook posts, and guesswork — at the worst possible moment.

## The solution

BloodConnect BD is a simple chat interface. A user types their situation in Bangla, selects their district, and the agent replies within seconds with:

1. A summary of the situation
2. Recommended hospital(s)
3. Blood bank contact (when relevant)
4. The next treatment step

The agent always asks for the district before recommending a hospital, keeps answers short and human, and falls back to honest general guidance when the knowledge base has no data.

## Stack (near-zero cost)

| Layer | Tool | Why |
|---|---|---|
| Model | `google/gemma-3-27b-it` (via HF router) | Handles Bangla well; ~$0.00002 per chat exchange |
| API access | Hugging Face token | One token for 136+ models; pay-per-token |
| Frontend | Plain HTML / CSS / JS | No build step, fast to ship |
| Backend | Node.js + Express (serverless-ready) | Keeps the token server-side |
| Data | Static JSON files | No database needed for v1 |
| Hosting | Vercel / Netlify (free tier) | Zero-cost hosting |

> **Why not Gemini?** Gemini is **not** served by the Hugging Face API (verified — the router returns `model_not_found`). Gemma is Google's open model family available there and is the closest match. The model is fully configurable via `HF_MODEL`.

## Quick start

Requires **Node.js 18+**.

1. **Get a Hugging Face token** — [huggingface.co/settings/tokens](https://huggingface.co/settings/tokens) → create a token with *Make calls to Inference Providers* permission.

2. **Install and run**

   ```bash
   npm install
   cp .env.example .env   # then put your token in .env
   npm start
   ```

3. **Open** http://localhost:3000 — pick a district, type in Bangla, chat.

## Environment variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `HF_TOKEN` | ✅ | — | Hugging Face token (Inference Providers permission) |
| `HF_MODEL` | — | `google/gemma-3-27b-it` | Any model on the HF router, e.g. `google/gemma-4-31B-it`, `Qwen/Qwen3-8B`, `deepseek-ai/DeepSeek-V4-Flash` |
| `PORT` | — | `3000` | HTTP port for the server |

## How it works

- `server.js` serves the UI and exposes `POST /api/chat`.
- Each request trims the static knowledge base to the **selected district** (plus national referral hospitals) — the full dataset is never resent to the model.
- The system prompt (in `prompts/system.txt`) defines the persona, the three core functions (**route → connect → guide**), and the response format.
- Rate limits (HTTP 429/503) are handled with **exponential backoff: 1s → 2s → 4s** on the server, so the demo never breaks mid-conversation.

## API reference

**`GET /api/health`** — liveness check. Returns `{ "ok": true }`.

**`POST /api/chat`**

```json
{
  "message": "আমার বাবার O+ রক্ত দরকার, জরুরি!",
  "district": "Rajshahi",
  "language": "bn"
}
```

- `message` *(required)* — the user's situation in free text.
- `district` *(optional)* — one of the 64 districts (from the dropdown).
- `language` *(optional)* — `"bn"` (default) or `"en"`.

Response: `{ "reply": "১. পরিস্থিতির সারসংক্ষেপ…" }`.

## Core scenarios (for your demo)

| # | Scenario | Example message |
|---|---|---|
| 1 | New diagnosis, no direction | “আমার সন্তানের রক্তক্যান্সার হয়েছে, এখন কী করব?” |
| 2 | District-specific hospital lookup | “ঢাকায় ভালো হাসপাতাল কোথায়?” |
| 3 | Urgent blood request | “আমার বাবার O+ রক্ত দরকার, জরুরি!” |
| 4 | “What happens next” | “চিকিৎসা শুরু হয়েছে, এরপর কী হবে?” |
| 5 | Student volunteer inquiry | “আমি একজন ছাত্র, স্বেচ্ছাসেবক হতে চাই” |

Run all five live against the API (needs your token in `.env`):

```bash
npm run demo
```

Run the offline tests — no token needed; stubs the API and verifies the 5 scenarios, context trimming, and backoff:

```bash
npm test
```

## Deploy to Vercel (free)

1. Push this repo to GitHub.
2. In Vercel, **Add New Project** → import the repo.
3. Add an environment variable: `HF_TOKEN` = your token.
4. Deploy — `vercel.json` is already set up for the Express server.

Netlify works too: same repo, build command `npm install`, start command `node server.js`, and set `HF_TOKEN` in the dashboard.

## Project structure

```
├── data/                  # Static knowledge base (v1 — no database)
│   ├── districts.json     # All 64 districts (EN + BN)
│   ├── hospitals.json     # name, tier, district, services
│   ├── blood_banks.json   # name, district, contact type
│   └── treatment_pipeline.json  # ordered, plain-language stages
├── prompts/system.txt     # Agent persona, rules, response format (Bangla)
├── lib/
│   ├── context.js         # Load + trim context by district, build prompt
│   └── llm.js             # Hugging Face router call with 429 exponential backoff
├── public/                # Chat UI (HTML/CSS/JS, Bangla font)
├── scripts/
│   ├── test.js            # Offline tests (stub API)
│   └── demo.js            # Live 5-scenario demo run
├── server.js              # Express: static UI + /api/chat proxy
└── vercel.json
```

## Guardrails

- **Model is configurable** — swap any router model via `HF_MODEL` without code changes.
- **Context is trimmed per request** — only district-relevant hospitals/banks go to the model.
- **Rate limits handled gracefully** — server-side exponential backoff, friendly client errors.
- **Single agent for v1** — no multi-agent orchestration; the core loop (ask → route → guide) is the whole product.

## Roadmap notes

- Replace the sample hospital/blood bank data with verified, real entries before public use.
- Add phone numbers and live availability to blood bank entries.
- Add a donation-form / volunteer registration flow.
- Add multi-turn conversation memory (the agent is currently stateless per message).
