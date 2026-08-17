# 🩸 BloodConnect BD

A free, Bangla-first AI assistant that helps people in Bangladesh find the right **hospital**, connect with a **blood bank**, and understand the **next treatment step** — powered by the free tier of **Gemini 2.5 Flash**.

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

It always asks for the district before recommending a hospital, keeps answers short and human, and falls back to honest general guidance when the knowledge base has no data.

## Stack (100% free)

| Layer | Tool | Why |
|---|---|---|
| Model | Gemini 2.5 Flash (free tier) | ~15 RPM, ~1,500 requests/day — no credit card |
| API access | Google AI Studio → API key | No billing, no expiration |
| Frontend | Plain HTML / CSS / JS | No build step, fast to ship |
| Backend | Node.js + Express (serverless-ready) | Keeps the API key server-side |
| Data | Static JSON files | No database needed for v1 |
| Hosting | Vercel / Netlify (free tier) | Zero-cost deployment |

## Quick start

1. **Get a free API key** — [Google AI Studio](https://aistudio.google.com/apikey) → Create API key. No billing required.

2. **Install and run**

   ```bash
   npm install
   cp .env.example .env   # then put your key in .env
   npm start
   ```

3. **Open** http://localhost:3000 — pick a district, type in Bangla, chat.

> Requires Node.js 18+.

## How it works

- `server.js` serves the UI and exposes `POST /api/chat`.
- Each request trims the static knowledge base to the **selected district** (plus national referral hospitals) — the full dataset is never resent to the model.
- The system prompt (in `prompts/system.txt`) defines the persona, the three core functions (**route → connect → guide**), and the response format.
- Rate limits (HTTP 429) are handled with **exponential backoff: 1s → 2s → 4s** on the server, so the demo never breaks mid-conversation.

## Core scenarios (for your demo)

| # | Scenario | Example message |
|---|---|---|
| 1 | New diagnosis, no direction | “আমার সন্তানের রক্তক্যান্সার হয়েছে, এখন কী করব?” |
| 2 | District-specific hospital lookup | “ঢাকায় ভালো হাসপাতাল কোথায়?” |
| 3 | Urgent blood request | “আমার বাবার O+ রক্ত দরকার, জরুরি!” |
| 4 | “What happens next” | “চিকিৎসা শুরু হয়েছে, এরপর কী হবে?” |
| 5 | Student volunteer inquiry | “আমি একজন ছাত্র, স্বেচ্ছাসেবক হতে চাই” |

Test them live against the API (needs your key):

```bash
npm run demo
```

Run the offline tests (no key needed — stubs the API and verifies the 5 scenarios, context trimming, and backoff):

```bash
npm test
```

## Deploy to Vercel (free)

1. Push this repo to GitHub.
2. In Vercel, **Add New Project** → import the repo.
3. Add an environment variable: `GEMINI_API_KEY` = your key.
4. Deploy — `vercel.json` is already set up for the Express server.

Netlify works too: use the same repo, build command `npm install`, start command `node server.js`, and set `GEMINI_API_KEY` in the dashboard.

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
│   └── gemini.js          # Gemini call with 429 exponential backoff
├── public/                # Chat UI (HTML/CSS/JS, Bangla font)
├── scripts/
│   ├── test.js            # Offline tests (stub API)
│   └── demo.js            # Live 5-scenario demo run
├── server.js              # Express: static UI + /api/chat proxy
└── vercel.json
```

## Guardrails (free tier)

- **Stays on `gemini-2.5-flash`** — the free model. Configurable via `GEMINI_MODEL`.
- **Context is trimmed per request** — only district-relevant hospitals/banks go to the model.
- **Rate limits handled gracefully** — server-side exponential backoff, friendly client errors.
- **Single agent for v1** — no multi-agent orchestration; the core loop (ask → route → guide) is the whole product.

## Roadmap notes

- Replace the sample hospital/blood bank data with verified, real entries before public use.
- Add phone numbers and live availability to blood bank entries.
- Add a donation-form / volunteer registration flow.
