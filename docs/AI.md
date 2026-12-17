# AI assistant

VaidyaDesk has an optional assistant powered by Google Gemini. It saves typing and gives quick
answers. It never makes clinical decisions, never changes records on its own, and is off until
the clinic turns it on.

## Turning it on

1. Get an API key from [Google AI Studio](https://aistudio.google.com). Make sure the Google
   project has billing or free-tier quota available.
2. Set `GEMINI_API_KEY` in `.env.local` or your hosting environment, and redeploy.
3. As the owner, open **Settings → AI assistant** and switch it on.

Turning it off in Settings hides every AI button straight away. Removing the key does the same.

## Features

| Feature | Where | Who | What it does |
|---|---|---|---|
| **AI Enhance** | Consultation, next to clinical notes | Doctors | Rewrites the doctor's shorthand ("c/o fever 3d, BP 140/90") as clear notes. The doctor sees the suggestion and chooses to accept, retry or discard it. |
| **Patient recap** | Patient record → *Summarise history* | Doctors | A short summary of past visits, diagnoses, medicines, allergies and, in dental or Ayurveda mode, the tooth chart or dosha assessment. |
| **Prescription → bill** | Create Bill from a visit | Everyone who bills | Matches prescribed medicines to catalogue items. Exact links and names are matched without AI; the model is asked only about names that still don't match ("Pan 40" → "Pantoprazole 40 mg"). |
| **Ask your data** | Reports → *Ask about your clinic* | Doctors | Plain-English questions about the clinic's numbers. |

### How "Ask your data" stays safe

The model never writes SQL and never sees patient rows. It only chooses one of a fixed set of
report queries and a date range:

| Query | Answers questions like |
|---|---|
| revenue | "How much did we collect last month?" |
| payment_modes | "How much came in by UPI this week?" |
| top_items | "Which services earned the most in the last 90 days?" |
| patients | "How many new patients each week since April?" |
| visits | "How many visits were cancelled this month?" |
| dues | "How much is outstanding and how old are the dues?" |
| treatments | "How many treatment courses were completed this quarter?" |
| low_stock | "What is running low?" |

The app runs the query itself and gives the model only the totals to phrase an answer. The answer
shows which query and dates were used, so staff can check it against the Reports screen.

## Privacy

- **Identifiers are removed before anything is sent.** Prompts are built without patient names,
  phone numbers, emails or patient IDs, and any free text a user typed is passed through a
  redaction filter as a second line of defence (emails, Indian mobile numbers, 12-digit ID numbers,
  patient IDs and the patient's own name).
- **No AI output is saved on its own.** A suggestion becomes part of a record only when a doctor
  accepts it and saves.
- **Usage is logged without content.** `ai_usage_logs` records the feature, who used it, character
  counts, timing and whether it worked, never the text.
- **Check your provider's terms.** On Google's paid tier, prompts are not used to train models;
  free-tier terms differ. Clinics with strict requirements should use a paid key.

## Limits and costs

| Limit | Default | Change with |
|---|---|---|
| Requests per staff member per minute | 20 | `AI_RATE_PER_MINUTE` |
| Requests per clinic per day | 1,000 | `AI_DAILY_LIMIT` |
| Time limit per request | 25 seconds | – |

The default model, `gemini-3.1-flash-lite`, is one of Google's cheapest. A busy clinic making a
few hundred AI requests a day typically spends very little; check Google's current pricing and
set a budget alert on the Google Cloud project. Choose a different model with `GEMINI_MODEL`.

## When it doesn't work

| Message | Meaning |
|---|---|
| No AI buttons at all | AI is switched off in Settings, or `GEMINI_API_KEY` is missing. Settings shows a note when no key is set. |
| "The AI service is unavailable right now" | Google rejected or failed the request. Check the key, its quota and billing in Google AI Studio. `ai_usage_logs.error_code` shows the HTTP status (for example `http_402` or `http_429`). |
| "The AI service took too long" | Google didn't answer within 25 seconds. Try again. |
| "Too many AI requests" / "daily AI limit has been reached" | A rate limit above was reached. |

Everything else in VaidyaDesk keeps working when the AI is unavailable.
