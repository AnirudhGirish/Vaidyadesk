<div align="center">

# VaidyaDesk

### Open-source, white-label clinic management software

Patients · live queue · consultations · prescriptions · GST billing · stock · treatment courses · reports · optional AI assistant

[![CI](https://github.com/AnirudhGirish/Vaidyadesk/actions/workflows/ci.yml/badge.svg)](https://github.com/AnirudhGirish/Vaidyadesk/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2D6A4F.svg)](LICENSE)
![Next.js 16](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%2017-3ECF8E?logo=supabase&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-B8952A.svg)](CONTRIBUTING.md)

**[Quick start](#quick-start-about-10-minutes)** ·
**[Screenshots](#a-tour-of-the-app)** ·
**[Documentation](docs/README.md)** ·
**[Self-hosting guide](docs/GETTING-STARTED.md)** ·
**[Contributing](CONTRIBUTING.md)**

<br />

<img src="docs/images/demo-tour.gif" alt="Signing in and moving through the dashboard, queue, patients, reports and billing" width="900" />

<sub>A tour of the demo clinic "Sunrise Family Clinic". Every name and number in these images is made up.</sub>

</div>

---

## What is VaidyaDesk?

VaidyaDesk runs the day-to-day work of a small or mid-sized clinic: registering patients, running
the waiting queue, writing prescriptions, billing with GST, tracking medicine stock and seeing how
the clinic is doing. It is built for clinics in India (GST, CGST/SGST, UPI, financial years from
April) and works anywhere.

It is **white-label**: each clinic runs its own copy under its own name, logo and colours, and
its data lives in its own Supabase project. The words "VaidyaDesk" never have to appear in front
of patients.

It suits three kinds of practice, chosen during setup and changeable later:

| | General practice | Dental | Ayurveda |
|---|---|---|---|
| For | GPs, family physicians, physiotherapy, most specialists | Dental clinics | Ayurvedic clinics and Panchakarma centres |
| Adds | Clinical notes, prescriptions, treatment courses | **FDI tooth chart** with per-tooth status and notes | **Prakriti, vikriti, nadi pariksha** in patient records |
| Starter services | Consultation, follow-up, dressing, injection | Consultation, scaling, filling, RCT, extraction, X-ray | Consultation, follow-up, Abhyanga, Shirodhara |

## Why it is ready to use

VaidyaDesk is not a template or a demo. It is a complete product that a clinic can use from day one,
and it was built to be safe with medical records and money.

| | |
|---|---|
| **Set up in about 10 minutes, no terminal skills needed after `npm run dev`** | A guided setup screen checks your keys, hands you the database script, creates the owner account and fills a starter catalogue for your kind of practice. |
| **Yours to brand** | Clinic name, tagline, logo, colours, invoice footer, patient-ID and bill prefixes, financial year and timezone, all in Settings. |
| **Your data stays yours** | One deployment and one database per clinic. No shared servers, no tenant IDs, no vendor lock-in, MIT licence. |
| **Money can't go wrong quietly** | Bills, payments, refunds, cancellations and stock moves are single database transactions that lock rows and write the audit log, so a double click can't double-charge. The bill preview and the saved invoice use the same calculator, in whole paise. |
| **Locked down by default** | Row-level security on every table, server-side role checks on every write, owner-approved accounts only, append-only audit log, security headers and rate limits. |
| **Tested** | Unit tests for billing maths, AI redaction and setup; database tests that apply every migration to a real Postgres and check permissions, billing and stock; CI on every push. |
| **Easy to upgrade** | Database changes ship as numbered migrations. When a new version needs one, the app tells the owner and gives them the exact SQL to run. |
| **AI where it helps, not in the way** | Optional Gemini assistant for notes, patient recaps, prescription-to-bill and plain-English questions about the clinic's numbers. Patient identifiers are removed before anything leaves the server. |

---

## A tour of the app

### Set up a clinic in three steps

The setup screen walks a first-time user through connecting Supabase, creating the database and
creating the clinic and its owner. No config files to edit beyond the three keys.

<img src="docs/images/demo-setup.gif" alt="Setup wizard: keys checked, database prepared, clinic details and owner account filled in" width="900" />

<table>
<tr>
<td width="33%"><img src="docs/images/setup-env.jpg" alt="Setup step 1: environment check" /><br /><sub><b>1. Connect Supabase.</b> Shows which keys are set and where to find the missing ones.</sub></td>
<td width="33%"><img src="docs/images/setup-database.jpg" alt="Setup step 2: database script" /><br /><sub><b>2. Prepare the database.</b> One script to copy into the Supabase SQL editor, or use the CLI.</sub></td>
<td width="33%"><img src="docs/images/setup-setup.jpg" alt="Setup step 3: clinic and owner" /><br /><sub><b>3. Clinic & owner.</b> Name, practice type, colours, then the owner's email and password.</sub></td>
</tr>
</table>

### Daily work

<table>
<tr>
<td width="50%"><img src="docs/images/doctor-dashboard.jpg" alt="Doctor dashboard" /><br /><sub><b>Doctor dashboard.</b> Today's patients, queue, collection and dues at a glance, with low-stock alerts.</sub></td>
<td width="50%"><img src="docs/images/queue.jpg" alt="Live queue" /><br /><sub><b>Live queue.</b> Stable token numbers for walk-ins and appointments, updated on every screen in real time.</sub></td>
</tr>
<tr>
<td><img src="docs/images/patient-detail.jpg" alt="Patient record" /><br /><sub><b>Patient record.</b> Visit history, clinical profile, bills and treatment courses in one place.</sub></td>
<td><img src="docs/images/consultation.jpg" alt="Consultation" /><br /><sub><b>Consultation.</b> Notes, prescription, diet and lifestyle advice, follow-up, and a printable A4 prescription.</sub></td>
</tr>
<tr>
<td><img src="docs/images/patients.jpg" alt="Patients list" /><br /><sub><b>Patients.</b> Automatic patient IDs, search by name, phone or ID; family members can share a phone.</sub></td>
<td><img src="docs/images/appointments.jpg" alt="Appointments" /><br /><sub><b>Appointments.</b> Book ahead, then check patients into the queue on the day.</sub></td>
</tr>
</table>

### Billing that adds up

A bill can start from the consultation: the prescription's medicines are matched to the catalogue
at catalogue prices, with quantities worked out where the dose makes that safe.

<img src="docs/images/demo-billing.gif" alt="Creating a bill from a prescription: patient, items, payment" width="900" />

<table>
<tr>
<td width="50%"><img src="docs/images/invoice.jpg" alt="Tax invoice" /><br /><sub><b>Tax invoice.</b> Discount before tax, CGST/SGST split, partial payments and balance due, printable on A4.</sub></td>
<td width="50%"><img src="docs/images/billing.jpg" alt="Bills list" /><br /><sub><b>Bills.</b> Filter by paid, partial and due. Refunds and cancellations keep a reason and an audit trail.</sub></td>
</tr>
</table>

### Stock, catalogue, treatments and reports

<table>
<tr>
<td width="50%"><img src="docs/images/stock.jpg" alt="Stock" /><br /><sub><b>Stock.</b> A ledger of every movement, automatic deduction on billing, low-stock alerts.</sub></td>
<td width="50%"><img src="docs/images/catalogue.jpg" alt="Catalogue" /><br /><sub><b>Catalogue.</b> Services, packages and medicines with prices and GST rates. Only doctors can change prices.</sub></td>
</tr>
<tr>
<td><img src="docs/images/treatments.jpg" alt="Treatment courses" /><br /><sub><b>Treatment courses.</b> Multi-session plans; finishing a visit records the session.</sub></td>
<td><img src="docs/images/reports.jpg" alt="Reports" /><br /><sub><b>Reports.</b> Collections, bills, new patients, revenue trend, dues by age and top services.</sub></td>
</tr>
</table>

### Dental mode

Switch the practice type to **Dental** and every patient gets an FDI tooth chart: click a tooth,
pick a status (caries, filled, root canal, crown, implant, missing, extraction needed, watch) and
add a note. The chart also feeds the AI patient recap.

<img src="docs/images/demo-dental.gif" alt="Marking teeth on the dental chart" width="900" />

### Settings, audit log and phone screens

<table>
<tr>
<td width="50%"><img src="docs/images/settings.jpg" alt="Settings" /><br /><sub><b>Settings.</b> Branding, GST, prefixes, discount limits, practice type, AI and staff accounts.</sub></td>
<td width="50%"><img src="docs/images/audit.jpg" alt="Audit log" /><br /><sub><b>Audit log.</b> Who changed what and when, with before-and-after values. Nobody can edit it.</sub></td>
</tr>
</table>

<p align="center">
<img src="docs/images/mobile-dashboard.jpg" alt="Front desk dashboard on a phone" width="240" />
&nbsp;&nbsp;
<img src="docs/images/mobile-queue.jpg" alt="Queue on a phone" width="240" />
&nbsp;&nbsp;
<img src="docs/images/mobile-patients.jpg" alt="Patients on a phone" width="240" />
<br />
<sub>The front desk works just as well from a phone or tablet.</sub>
</p>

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
   Supabase SQL editor, then asks for the clinic details and the owner's email and password.

That's it: you are signed in as the owner. Add staff in **Settings → Staff Access**, either with an
email and a password you choose or by approving their Google account.

| Next step | Guide |
|---|---|
| Step-by-step install with screenshots | [Getting started](docs/GETTING-STARTED.md) |
| Put the clinic online (Vercel, domain, Google sign-in, backups) | [Deployment](docs/DEPLOYMENT.md) |
| Try it with realistic sample data | [Demo data](docs/GETTING-STARTED.md#try-it-with-demo-data) |
| Learn the daily workflow | [User guide](docs/USER-GUIDE.md) |

---

## Features

| Area | What it does |
|---|---|
| **Patients** | Automatic patient IDs (`PT-2026-00001`), allergies, chronic conditions, visit history; family members can share a phone number. Dental tooth chart or Ayurvedic profile, depending on practice type. |
| **Queue & appointments** | Live queue with stable token numbers for walk-ins and appointments, updated in real time on every screen. |
| **Consultations** | Clinical notes, prescriptions, diet and lifestyle advice, follow-up, printable A4 prescription with the doctor's signature. |
| **Treatments** | Multi-session courses and packages with session tracking; completing a visit records the session. |
| **Billing** | Catalogue prices (only the doctor can override), discount before tax with a front-desk limit, CGST/SGST summary, partial payments, advances, refunds, cancellation with a reason, A4 tax invoice. Cash, UPI, card, net banking and cheque. |
| **Stock** | Ledger of every movement, automatic deduction on billing, manual adjustments with a reason, low-stock alerts. |
| **Reports** | Cash collected, billed, revenue trend, dues by age, top services, patients by type and referral source, treatment progress. |
| **Access control** | Email & password or Google sign-in, doctor and front-desk roles, owner-approved accounts, password resets, append-only audit log. |
| **Your brand** | Clinic name, tagline, logo, colours, invoice footer, ID prefixes, financial year and timezone. |

### AI assistant (optional)

Add a Google Gemini key (`GEMINI_API_KEY`) and switch AI on in Settings:

- **Note writing:** turns the doctor's shorthand into clean clinical notes.
- **Patient recap:** a summary of the patient's history before the consultation.
- **Prescription → bill:** matches prescribed medicines to the catalogue when names differ.
- **Ask your data:** plain-language questions about the clinic's numbers ("How much did we collect
  this month by payment mode?"), answered from fixed report queries. The model never writes SQL
  and sees only totals.

Names, phone numbers, emails and patient IDs are removed before anything is sent. Every call is
rate-limited and logged as counts and timings only, never text. See [AI assistant](docs/AI.md).

---

## How it is built

```mermaid
flowchart LR
  subgraph Clinic["Each clinic: its own copy"]
    B["Browser<br/>(doctor, front desk)"] -- "pages, API calls" --> N["Next.js 16 app<br/>App Router + API routes"]
    B -. "read-only, row-level security<br/>+ realtime queue" .-> S
    N -- "checked writes<br/>(role + Zod)" --> S[("Supabase<br/>Postgres 17 · Auth · Storage")]
    N -- "redacted text only" --> G["Gemini<br/>(optional)"]
  end
```

- **Next.js 16** (App Router) + **React 19** + **TypeScript** (strict), styled with **Tailwind CSS 4**.
- **Supabase**: Postgres 17, Auth (email/password and Google), Realtime and Storage.
- **One deployment per clinic.** There are no shared tables or tenant IDs, so one clinic's data
  can never leak into another's.
- **Writes go through the server.** API routes check the session and role and validate input
  with Zod. Money-moving operations are single Postgres functions.
- **Row-level security:** approved staff can read, only doctors can read clinical records, and
  nobody writes directly from the browser.

More in [Architecture](docs/ARCHITECTURE.md) and [Database & migrations](docs/DATABASE.md).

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
| `scripts/` | Backups, database tests, demo data |

---

## Documentation

| Guide | For |
|---|---|
| [Getting started](docs/GETTING-STARTED.md) | Installing and setting up a clinic, demo data |
| [Deployment](docs/DEPLOYMENT.md) | Going live, upgrades, backups, monitoring |
| [Configuration](docs/CONFIGURATION.md) | Every environment variable and setting |
| [White-labelling](docs/WHITE-LABEL.md) | Branding, practice types, renaming the product |
| [User guide](docs/USER-GUIDE.md) | Owner, doctor and front-desk workflows |
| [AI assistant](docs/AI.md) | What the AI does, what it sees, limits and costs |
| [Architecture](docs/ARCHITECTURE.md) | How the app, database and security fit together |
| [Database & migrations](docs/DATABASE.md) | Schema, migrations, tests, writing a new migration |
| [FAQ & troubleshooting](docs/FAQ.md) | Common questions and fixes |

---

## Development

```bash
npm run dev          # app on http://localhost:3000
npm run check        # typecheck + lint + unit tests
npm run test:db      # applies every migration to a scratch Postgres and runs supabase/tests
npm run build        # production build
npm run demo:seed -- --yes   # fill a test project with a demo clinic
```

`test:db` needs `psql` and a local Postgres 15+ (`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`).
CI runs all of these on every push and pull request.

Use a separate Supabase project for development, never a clinic's live database.
See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## Security

Please report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

This software handles medical records. Whoever runs a copy is responsible for complying with
local law (for example India's DPDP Act 2023): the privacy notice and terms shipped here are
templates to adapt, not legal advice.

## Licence

[MIT](LICENSE). Use it, change it, run it for your clinic or your clients' clinics.
