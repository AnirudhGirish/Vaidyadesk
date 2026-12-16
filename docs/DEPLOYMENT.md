# Running a clinic in production

[Getting started](GETTING-STARTED.md) gets a clinic running on your computer. This guide puts it online, turns on optional features, and covers upgrades, backups and
monitoring.

Each clinic has its **own** Supabase project and its **own** deployment. Nothing is shared between
clinics.

---

## 1. Supabase

1. Create a project at [supabase.com](https://supabase.com). Choose the region closest to the
   clinic (for India, **Mumbai**). Store the database password in a password manager.
2. Create the database. Either:
   - **Use the setup screen** (easiest): start the app and it gives you one SQL script to paste
     into *SQL Editor*; or
   - **Use the Supabase CLI:** `npx supabase link --project-ref <ref>` then `npx supabase db push`.
3. **Authentication → URL Configuration:** set *Site URL* to the clinic's address (for example
   `https://clinic.example.com`) and add `https://clinic.example.com/auth/callback` to
   *Redirect URLs*. Keep `http://localhost:3000/auth/callback` there too if you also run it locally.

### Optional: Google sign-in

Email and password sign-in works out of the box. To add **Continue with Google**:

1. In [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials),
   create an *OAuth client ID* of type *Web application*. Use the redirect URI shown on the
   Supabase Google provider page.
2. In Supabase, open **Authentication → Providers → Google**, switch it on, and paste the client
   ID and secret.

The sign-in page shows the Google button automatically once the provider is on.

### Optional: password-reset emails

The **Forgot password?** link uses Supabase's email service. The built-in sender is rate-limited
and meant for testing, so for a real clinic add your own SMTP server under
**Authentication → Emails → SMTP Settings**. Without email, the owner can always set a new
password for anyone in **Settings → Staff Access → Set password**.

## 2. Hosting (Vercel)

1. Import the repository into [Vercel](https://vercel.com/new).
2. Add the environment variables from `.env.example`:

   | Variable | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `anon` key |
   | `SUPABASE_SERVICE_ROLE_KEY` | `service_role` key (**secret**) |
   | `NEXT_PUBLIC_APP_URL` | `https://clinic.example.com` |
   | `SETUP_TOKEN` | A long random value (`openssl rand -hex 24`). Only needed if you finish setup online. |
   | `GEMINI_API_KEY` | Optional, for the AI assistant |

3. Add the clinic's domain under *Settings → Domains* and deploy.

Any host that runs Next.js 16 on Node 20+ works the same way (`npm run build && npm start`).
Every variable is explained in [Configuration](CONFIGURATION.md).

### A public demo or project website

To show the product rather than run a clinic, deploy a copy against a **separate** Supabase
project, set `NEXT_PUBLIC_MARKETING_SITE=true` so `/` shows the product page, and load the
fictional demo clinic with `npm run demo:seed -- --yes --rebrand` (see
[Getting started → demo data](GETTING-STARTED.md#try-it-with-demo-data)). Never point a demo at a
real clinic's database.

### Finishing setup on a public address

A fresh deployment shows the setup screen to whoever opens it first, so in production the setup
form asks for `SETUP_TOKEN`. Either set it in your hosting environment, or run setup on your own
computer with the same Supabase keys before going live: setup is stored in the database, so the
online copy picks it up straight away.

## 3. Before go-live checklist

- [ ] The owner can sign in and lands on the doctor dashboard
- [ ] A test front-desk account can sign in and cannot open Settings or Reports
- [ ] Test patient → queue → consultation → bill → payment → printed invoice
- [ ] The invoice shows the clinic's name, address, GSTIN and logo
- [ ] Test data removed (or use a separate project for testing)
- [ ] Uptime monitor on `/api/health` (see Operations)
- [ ] Backups confirmed (see Operations)

---

# Upgrading

1. Back up the database (below).
2. Deploy the new version of the app.
3. If the release adds database changes, every page redirects to the setup screen, which lists the
   missing updates and gives you the SQL to run, just like the first install. Or run
   `npx supabase db push`.

Updates are additive: they never remove clinic data.

### Databases created before migrations existed

A database set up by hand before `supabase/migrations` existed already matches
`20260311000000_baseline.sql`. The setup screen detects this and only offers the later updates.
With the CLI, mark the baseline as applied first:

```bash
npx supabase migration repair --status applied 20260311000000
npx supabase db push
```

---

# Operations

## Backups

- **Supabase:** paid plans keep daily backups. Turn on **Point-in-Time Recovery** for clinics that
  cannot lose a day of records.
- **Your own copy:** `scripts/backup.sh` writes a compressed `pg_dump`. Run it weekly from a
  secure machine and store the file encrypted: backups contain patient records.
- **Test a restore** into a scratch project at least once a quarter.

## Monitoring

- `GET /api/health` returns `200` when the app can reach its database and `503` otherwise. Point
  an uptime monitor at it every 5 minutes.
- Hosting logs for application errors; Supabase → *Logs* for database and auth errors.
- AI usage is recorded in `ai_usage_logs` (counts and timings only, no text).

## Security notes

- The `service_role` key bypasses row-level security. Keep it only in your hosting provider's
  encrypted environment variables: never in the browser, the repository or chat messages.
- Browsers can only **read**, through row-level security, and only as approved staff. All writes
  go through the server API, which checks roles. Anonymous visitors can read nothing.
- Only the owner email chosen during setup, and accounts the owner creates or approves, get
  access. Other Google sign-ins wait under *Waiting for approval*.
- Changes to patients, clinical records, prescriptions, bills, payments, refunds, cancellations,
  treatment sessions, stock, catalogue prices, staff access, passwords set by the owner and
  settings are written to the append-only audit log.
- Removing a staff member's access takes effect on their next request.
