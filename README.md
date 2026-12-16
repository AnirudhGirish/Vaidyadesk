# VaidyaDesk

**White-label clinic management for Ayurvedic and integrative clinics — with an AI assistant.**

Patients, queue, consultations, prescriptions, treatment courses, GST billing, payments, stock and
reports in one system. Each clinic runs its own private installation under its own name, logo
and colours.

---

## Features

| Area | What it does |
|---|---|
| **Patients** | Registration with automatic patient IDs (`PT-2026-00001`), Ayurvedic profile (prakriti, vikriti, nadi), allergies, chronic conditions. Family members can share a phone number. |
| **Queue** | Live, real-time queue with stable token numbers; walk-ins and appointments. |
| **Consultations** | Clinical notes, prescriptions, diet & lifestyle advice, follow-up, printable prescriptions with the doctor's signature. |
| **Treatments** | Package courses with session tracking; sessions are recorded automatically when a visit is completed (if unambiguous). |
| **Billing** | Prices always from the catalogue (doctor may override), discount before GST, per-rate CGST/SGST summary, partial payments, advances, doctor-only refunds, cancellation with reason (invoices are never deleted), A4 tax invoice. |
| **Stock** | Ledger of every movement; automatic deduction on billing and return on cancellation; low-stock alerts. |
| **Reports** | Cash collected (net of refunds), billed, dues by age, top services, patients, visits. |
| **Access control** | Google sign-in; new accounts wait for doctor approval; invites; doctor and front-desk roles; append-only audit log. |
| **White-label** | Clinic name, tagline, logo, colours, invoice footer, ID prefixes, financial year, timezone — all from Settings. Product name via environment. |

### AI assistant (optional, Google Gemini)

Switched on per clinic in **Settings**. Patient names, phone numbers, emails and IDs are removed
before any text is sent.

- **Note writing** — expands the doctor's shorthand into clinical notes, advice and instructions.
- **Patient history recap** — a pre-consultation summary with alerts and points to check today.
- **Prescription → bill** — matches prescribed medicines to the catalogue and works out
  quantities from dose × frequency × duration. AI matches are flagged for confirmation.
- **Ask your data** — plain-language questions ("How much did we collect last month by mode?")
  answered from a fixed set of report queries. The model never writes SQL and sees totals only.

Every AI call is rate-limited and logged (counts and timings only, never text) in `ai_usage_logs`.

---

## Architecture

```
Browser ──► Next.js (App Router, Vercel)
              ├─ Server pages / API routes ── requireAuth() → role check → Zod validation
              │                               └─ service-role client ──► Postgres functions
              └─ Realtime (queue) ─────────── Supabase Realtime, filtered by RLS
Supabase ──► Postgres 17 · Auth (Google) · Storage (signatures)
```

- **One deployment per clinic.** No shared tables, no tenant IDs.
- **Money-moving operations are single database transactions:** `create_bill`, `record_payment`,
  `cancel_bill`, `update_bill`, `mark_treatment_session`, `stock_add`, `stock_adjust`. They lock
  rows, enforce balances and write the audit log, so concurrent clicks cannot double-charge or
  oversell.
- **Row-level security:** approved staff may read; doctors alone read clinical profiles,
  prescriptions and the audit log; nobody writes directly. All writes go through the API.
- **Billing maths** (`lib/billing/calc.ts`) works in integer paise, shared by the browser preview
  and the server, so the preview always equals the saved invoice.

| Path | Contents |
|---|---|
| `app/(app)/` | Signed-in screens |
| `app/api/` | API routes |
| `lib/billing/` | Calculator, server-side pricing, invoice view |
| `lib/ai/` | Gemini client, redaction, guard, prescription matching, report queries |
| `lib/clinic/` | Settings cache and brand theme |
| `supabase/migrations/` | The database schema, as code |
| `supabase/tests/` | Database tests (run against a real Postgres) |
| `docs/DEPLOYMENT.md` | Setting up, upgrading and operating a clinic |

---

## Development

Requirements: Node 20.9+, a Supabase project (or local Postgres for database tests).

```bash
npm install
cp .env.example .env.local     # fill in your Supabase project
npm run dev
```

Apply `supabase/migrations/*.sql` to your development project first (see `docs/DEPLOYMENT.md`).
Use a separate Supabase project for development — never a clinic's live database.

### Checks

```bash
npm run typecheck    # TypeScript
npm run lint         # ESLint
npm test             # unit tests (billing maths, dates, redaction, Rx matching, report planner)
npm run test:db      # applies all migrations to a scratch Postgres and runs supabase/tests
```

`test:db` needs `psql` and a Postgres 15+ server (`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`).
CI runs all of the above on every push and pull request.

---

## Deploying a clinic

See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** — Supabase and Vercel setup, owner account,
Google sign-in, branding, go-live checklist, upgrades, backups and monitoring.

---

## Licence

Proprietary. © SynkBuilds. All rights reserved.
