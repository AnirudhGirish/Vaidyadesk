## What changed

<!-- One or two sentences. Link the issue if there is one. -->

## How it was tested

<!-- e.g. npm run check, npm run test:db, manual steps (which role, which practice type) -->

## Checklist

- [ ] `npm run check` passes
- [ ] Database changes are a **new** migration that redefines `schema_version()`, with a test in `supabase/tests/`
- [ ] Writes go through API routes with an auth + role check; money/stock changes stay in Postgres functions
- [ ] No secrets, `.env` files or patient data in the diff
