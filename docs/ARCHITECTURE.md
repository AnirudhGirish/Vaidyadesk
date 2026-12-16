# Architecture

## The big picture

```mermaid
flowchart TB
  subgraph Browser
    UI["React 19 screens<br/>app/(app)/*"]
  end
  subgraph Server["Next.js 16 server (Vercel or any Node host)"]
    PX["proxy.ts<br/>session check · setup redirect · login rate limit"]
    API["API routes app/api/*<br/>requireAuth → requireRole → Zod"]
    AI["lib/ai<br/>redaction · rate limits · Gemini client"]
  end
  subgraph Supabase["Supabase (one project per clinic)"]
    AUTH["Auth<br/>email/password · Google"]
    DB[("Postgres 17<br/>RLS on every table<br/>money & stock functions<br/>append-only audit log")]
    RT["Realtime<br/>queue updates"]
    ST["Storage<br/>signatures"]
  end
  UI -->|"page requests"| PX --> API
  UI -. "realtime subscription (RLS)" .-> DB
  RT -. "live queue" .-> UI
  API -->|"service role, after checks"| DB
  API --> AI -->|"redacted prompts"| GEM["Google Gemini"]
  UI --> AUTH
```

**One clinic, one deployment, one database.** There is no multi-tenancy: no `clinic_id` columns,
no shared tables. This removes a whole class of data-leak bugs and lets each clinic own its data
outright. Running many clinics is a deployment question, not a code one
(see [White-labelling](WHITE-LABEL.md#running-copies-for-several-clinics)).

## Request flow

1. **`proxy.ts`** (Next.js 16's middleware) runs on every request. It rate-limits sign-in
   attempts, sends a fresh install to `/setup`, refreshes the Supabase session cookie and
   redirects signed-out users to `/login`.
2. **Screens** in `app/(app)/` are React client components. They read and write through the API. The
   browser's Supabase connection is used for sign-in and for the realtime queue subscription,
   which row-level security limits to approved staff.
3. **API routes** in `app/api/` follow one pattern:

   ```ts
   const auth = await requireAuth();          // verified with Supabase Auth (getUser), profile must be active
   if (auth instanceof Response) return auth;
   const forbidden = requireRole(auth, "doctor");   // where needed
   if (forbidden) return forbidden;
   const input = schema.safeParse(await request.json());   // Zod
   // ... then a single query or a Postgres function
   ```

   Responses are always `{ success, data }` or `{ success: false, error: { code, message } }`.

## Security model

| Layer | What it enforces |
|---|---|
| **Supabase Auth** | Who you are. Email/password or Google. |
| **Profiles** | Whether you are allowed in at all. Only the owner email and people the owner invites or approves are active; everyone else waits for approval. |
| **API role checks** | What you can do: doctor-only routes for clinical data, prices, cancellations, stock adjustments, reports, settings, staff and audit. |
| **Row-level security** | Defence in depth: browsers can only *read*, only as active staff, and only doctors can read clinical tables. No table accepts writes from the browser. |
| **Postgres functions** | Money and stock rules that can't be skipped by any client. |
| **Audit log** | `audit_logs` records every important change with old and new values. A trigger blocks updates and deletes on it. |
| **Headers** | `X-Frame-Options: DENY`, `nosniff`, strict referrer policy, HSTS, restrictive permissions policy. |

The `service_role` key, which bypasses RLS, exists only on the server.

## Keeping money correct

Every operation that moves money or stock is **one Postgres function**, called once from the API:

| Function | Does |
|---|---|
| `create_bill` | Numbers the bill (per financial year), stores the lines, records any payment, deducts stock, writes the audit log, all in one transaction |
| `record_payment` | Payment, advance or refund; refuses to overpay or over-refund; recomputes the bill's status |
| `update_bill` / `cancel_bill` | Edits and cancellations (cancellation needs a reason and returns stock) |
| `stock_add` / `stock_adjust` | Stock purchases and corrections through one ledger (`apply_stock_change`) |
| `mark_treatment_session` | Ticks off a session in a treatment course |

They lock the rows they touch (`SELECT … FOR UPDATE`), so two clicks or two receptionists can't
double-charge or double-deduct.

**Prices come from the server.** The browser sends catalogue IDs and quantities; `lib/billing/pricing.ts`
looks up the real prices (only doctors may override them) before calling `create_bill`.

**One calculator.** `lib/billing/calc.ts` computes discounts, GST and totals in whole paise. The
same file runs in the browser for the live preview and on the server for the saved bill, so the
preview always equals the invoice. Discount is applied before tax, and GST is split into CGST and
SGST on the invoice.

## Settings and branding

`clinic_settings` is a single row. The server reads it through `lib/clinic/settings.ts` (cached
for 30 seconds) and the client gets it through `ClinicProvider` (`components/clinic/ClinicContext.tsx`),
which exposes the practice type to every screen. Brand colours are applied as CSS variables, so
every component and printout follows the clinic's palette.

## Setup and upgrades

`lib/setup/` decides what the app should show:

- **No Supabase keys** → the setup screen lists what's missing.
- **Database behind the code** → it compares `schema_version()` with the newest file in
  `supabase/migrations/` and offers the missing migrations as one transactional script
  (`/api/setup/sql`).
- **No owner yet** → the clinic and owner form, which calls `/api/setup` (protected by `SETUP_TOKEN`
  in production).
- **Done** → normal sign-in. The result is cached, so a finished install pays nothing for this.

## Code map

| Path | Contents |
|---|---|
| `app/(app)/` | Signed-in screens: dashboards, queue, patients, visits, billing, treatments, appointments, catalogue, stock, reports, audit, settings, account |
| `app/api/` | API routes, one folder per resource |
| `app/setup/`, `app/login/`, `app/auth/` | Setup wizard, sign-in, auth callback |
| `components/` | Shared UI: layout, queue, print templates, AI widgets, clinic context, tooth chart |
| `lib/billing/` | Calculator, server-side pricing, invoice view model |
| `lib/ai/` | Gemini client, privacy filter, rate limits, Rx matching, report queries |
| `lib/auth/`, `lib/middleware/` | Accounts, providers, `requireAuth`, `requireRole` |
| `lib/clinic/` | Settings, dental helpers |
| `lib/setup/` | Setup status and migration bundling |
| `lib/validations/` | Zod schemas for every input |
| `supabase/migrations/` | Database schema as numbered SQL files |
| `supabase/tests/` | Database tests |
| `scripts/` | Backup, database tests, demo data |
| `proxy.ts` | Middleware |

## Tests

| Command | Covers |
|---|---|
| `npm test` | Billing maths, AI redaction, report-query planning, Rx matching and quantities, setup checks, migration rules |
| `npm run test:db` | Applies every migration to a scratch Postgres, then checks permissions (RLS), owner and invite rules, bill numbering, payments, refunds, cancellations, stock and the audit log |
| `npm run check` | Type check, lint and unit tests |

CI (`.github/workflows/ci.yml`) runs the type check, lint, unit tests, database tests and a
production build on every push and pull request.
