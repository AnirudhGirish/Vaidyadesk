# VaidyaDesk

[![CI](https://github.com/AnirudhGirish/Vaidyadesk/actions/workflows/ci.yml/badge.svg)](https://github.com/AnirudhGirish/Vaidyadesk/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2D6A4F.svg)](LICENSE)

**Open-source clinic management software.** Patients, live queue, consultations, prescriptions,
GST billing, stock, treatment courses and reports, with an optional AI assistant. Each clinic runs
its own copy under its own name, logo and colours, with its data in its own Supabase project.

Works for **general practice**, **dental** (tooth chart) and **Ayurveda** (prakriti, vikriti,
nadi pariksha) clinics: pick one during setup and change it any time in Settings.

---

## Quick start (about 10 minutes)

You need **Node.js 20.9+** and a free **[Supabase](https://supabase.com)** account.

```bash
git clone https://github.com/AnirudhGirish/Vaidyadesk.git clinic
cd clinic
npm install
cp .env.example .env.local
```

1. **Create a Supabase project.** In *Project Settings → API*, copy the project URL, the `anon`
   key and the `service_role` key into `.env.local`.
2. **Start the app:** `npm run dev`, then open <http://localhost:3000>.
3. **Follow the setup screen.** It checks your keys, gives you one SQL script to paste into the
   Supabase SQL editor (this creates the database), then asks for the clinic details and the
   owner's email and password.

That's it: you are signed in as the owner. Add staff in **Settings → Staff Access**: give them an
email and temporary password, or let them use Google sign-in.

To put the clinic online, see **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** (Vercel, a custom
domain, Google sign-in, backups, upgrades).

---

## Features

| Area | What it does |
|---|---|
| **Patients** | Automatic patient IDs (`PT-2026-00001`), allergies, chronic conditions, history; family members can share a phone number. Dental tooth chart or Ayurvedic profile depending on practice type. |
| **Queue & appointments** | Live queue with stable token numbers for walk-ins and appointments, updated in real time on every screen. |
| **Consultations** | Clinical notes, prescriptions, diet and lifestyle advice, follow-up, printable A4 prescription with the doctor's signature. |
| **Treatments** | Multi-session courses with session tracking; completing a visit records the session. |
| **Billing** | Catalogue prices (only the doctor can override), discount before tax, CGST/SGST summary, partial payments, advances, refunds, cancellation with a reason, A4 tax invoice. |
| **Stock** | Ledger of every movement, automatic deduction on billing, low-stock alerts. |
| **Reports** | Cash collected, billed, dues by age, top services, patients and visits. |
| **Access control** | Email & password or Google sign-in, doctor and front-desk roles, owner-approved accounts, append-only audit log. |
| **Your brand** | Clinic name, tagline, logo, colours, invoice footer, ID prefixes, financial year and timezone, all in Settings. |

### AI assistant (optional)

Add a Google Gemini key (`GEMINI_API_KEY`) and switch AI on in Settings:

- **Note writing:** turns the doctor's shorthand into clean clinical notes.
- **Patient recap:** a summary of the patient's history before the consultation.
- **Prescription → bill:** matches prescribed medicines to the catalogue and works out quantities.
- **Ask your data:** plain-language questions about the clinic's numbers, answered from fixed
  report queries. The model never writes SQL and sees only totals.

Names, phone numbers, emails and patient IDs are removed before anything is sent. Every call is
rate-limited and logged as counts and timings only, never text.

---

## How it is built

- **Next.js 16** (App Router) + **React 19** + **TypeScript**, styled with **Tailwind CSS 4**.
- **Supabase**: Postgres 17, Auth (email/password and Google), Realtime and Storage.
- **One deployment per clinic.** There are no shared tables or tenant IDs, so one clinic's data
  can never leak into another's.
- **Writes go through the server.** API routes check the session and role and validate input
  with Zod. Money-moving operations (bills, payments, refunds, cancellations, stock) are single
  Postgres functions that lock rows and write the audit log, so double clicks cannot double-charge.
- **Row-level security:** approved staff can read, only doctors can read clinical records, and
  nobody writes directly from the browser.
- **Billing maths** (`lib/billing/calc.ts`) uses integer paise and is shared by the browser
  preview and the server, so the preview always equals the saved invoice.

| Path | Contents |
|---|---|
| `app/(app)/` | Signed-in screens |
| `app/setup/` | First-run setup wizard |
| `app/api/` | API routes |
| `lib/billing/` | Calculator, server-side pricing, invoice view |
| `lib/ai/` | Gemini client, redaction, rate limits, Rx matching, report queries |
| `lib/setup/` | Setup checks and migration bundling |
| `supabase/migrations/` | The database schema, as code |
| `supabase/tests/` | Database tests against a real Postgres |

---

## Development

```bash
npm run dev          # app on http://localhost:3000
npm run check        # typecheck + lint + unit tests
npm run test:db      # applies every migration to a scratch Postgres and runs supabase/tests
npm run build        # production build
```

`test:db` needs `psql` and a local Postgres 15+ (`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`).
CI runs all of these on every push and pull request.

Use a separate Supabase project for development, never a clinic's live database.
See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

---

## Security

Please report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

This software handles medical records. Whoever runs a copy is responsible for complying with
local law (for example India's DPDP Act 2023): the privacy notice and terms shipped here are
templates to adapt, not legal advice.

## Licence

[MIT](LICENSE)
