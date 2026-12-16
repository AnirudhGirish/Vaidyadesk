# Contributing

Thanks for helping. This software runs real clinics, so changes are held to a careful standard.

## Getting started

Follow [Getting started](docs/GETTING-STARTED.md) with a **development** Supabase project (never a
clinic's live data). `npm run demo:seed -- --yes` fills it with a fictional clinic to click around
in. Read [Architecture](docs/ARCHITECTURE.md) and [Database & migrations](docs/DATABASE.md) before
larger changes. Then run the checks:

```bash
npm run check      # typecheck, lint, unit tests
npm run test:db    # migrations + database tests (needs a local Postgres)
```

## Ground rules

- **Writes go through the server.** The browser never writes to Supabase directly. Add an API route
  that calls `requireAuth()` and a role check, and validates input with Zod.
- **Money and stock changes are Postgres functions** (`create_bill`, `record_payment`, …) so they
  are atomic and audited. Do not split them into several client-side or route-level writes.
- **Billing maths stays in `lib/billing/calc.ts`,** in integer paise, with tests.
- **Database changes are new migrations** in `supabase/migrations/`, named
  `YYYYMMDDHHMMSS_description.sql`. Never edit a migration that has been released. Each new
  migration must redefine `public.schema_version()` to return its own version (the setup screen
  relies on it, and a unit test checks it). Add a test to `supabase/tests/` for new behaviour.
- **AI features** must use `lib/ai/gemini.ts`, pass through `requireAI()`, and send only redacted
  text (`lib/ai/privacy.ts`). Never send names, phone numbers or IDs, and never log prompt text.
- **Practice types:** keep general practice the default. Put Ayurveda- or dental-specific UI behind
  `useAyurveda()` / `useDental()`.
- Never commit secrets: `.env*` files (except `.env.example`), keys or database dumps.
- **Docs and screenshots:** update `docs/` when behaviour changes. Screenshots must show only the
  fictional demo data, never a real clinic or patient.

## Pull requests

Keep them focused, describe what changed and how you tested it, and make sure CI passes.
