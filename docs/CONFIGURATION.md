# Configuration

VaidyaDesk is configured in two places:

- **Environment variables** (`.env.local` on your computer, or your host's settings): keys and
  server options. Changing them needs a restart or redeploy.
- **Settings** inside the app (owner only): everything about the clinic. Changes apply at once.

## Environment variables

Copy `.env.example` to `.env.local` and fill in what you need.

### Required

| Variable | Where to find it | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL | `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Same page, `anon` / publishable key | Safe in the browser: row-level security limits what it can read. |
| `SUPABASE_SERVICE_ROLE_KEY` | Same page, `service_role` / secret key | **Server only.** It bypasses row-level security. Never expose it. |

### Recommended in production

| Variable | Default | Notes |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | The clinic's public address, e.g. `https://clinic.example.com`. Used for sign-in redirects and password-reset links. On Vercel it falls back to the project's production URL. |
| `SETUP_TOKEN` | *(empty)* | A long random code (`openssl rand -hex 24`). Production builds ask for it on the setup screen so nobody else can claim a fresh deployment. Not needed with `npm run dev`. Can be removed once setup is done. |

### AI assistant (optional)

| Variable | Default | Notes |
|---|---|---|
| `GEMINI_API_KEY` | *(empty)* | Google Gemini key from [AI Studio](https://aistudio.google.com). Empty = AI off. The owner must also switch AI on in Settings. |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` | Any Gemini model that supports JSON output. |
| `AI_RATE_PER_MINUTE` | `20` | AI requests per staff member per minute. |
| `AI_DAILY_LIMIT` | `1000` | AI requests per clinic per day. |

### Product identity (optional)

| Variable | Default | Notes |
|---|---|---|
| `NEXT_PUBLIC_PRODUCT_NAME` | `VaidyaDesk` | The software's name in small print ("Powered by …") and on the marketing page. Clinic screens use the clinic's own name. |
| `NEXT_PUBLIC_MARKETING_SITE` | `false` | `true` shows the open-source marketing page at `/` (for a project or demo website). Clinics leave it unset, so `/` goes straight to sign-in. |
| `NEXT_PUBLIC_REPO_URL` | upstream repository | The "View on GitHub" link on the marketing page. Point it at your fork. |

### Scripts only

| Variable | Used by | Notes |
|---|---|---|
| `SUPABASE_DB_URL` | `scripts/backup.sh` | Postgres connection string from Supabase → Project Settings → Database. |
| `DEMO_PASSWORD` | `npm run demo:seed` | Password for the two demo logins. Random if unset. |
| `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD` | `npm run test:db` | A local Postgres 15+ for the database tests. |

## Clinic settings (in the app)

Open **Settings** as the owner (or any doctor).

### Clinic details

| Setting | Used for |
|---|---|
| Clinic name, tagline | Sign-in page, sidebar, invoices, prescriptions, browser tab |
| Address, phone, email | Invoice and prescription header |
| GSTIN | Printed on tax invoices |
| Logo URL | Sidebar, sign-in page, invoices and prescriptions. Use a square PNG or SVG hosted anywhere public (for example a public Supabase Storage bucket). |
| Brand colours | Primary and accent colours across the app and printouts |
| Invoice footer | A line at the bottom of every invoice (thank-you note, bank details, terms) |
| Timezone | What counts as "today" for the queue, dashboards and reports |

### Practice

| Setting | Effect |
|---|---|
| Type of practice | **General**, **Dental** (adds the tooth chart and dental AI notes) or **Ayurveda** (adds prakriti, vikriti and nadi pariksha). Switching never deletes data: hidden fields come back if you switch back. |
| Doctor qualification, registration no. | Printed under the doctor's name on prescriptions |
| Signature | Uploaded image printed on prescriptions |

### Billing

| Setting | Effect |
|---|---|
| Bill prefix | Bill numbers look like `SFC/26-27/0086`: prefix, financial year, running number |
| Patient-ID prefix | Patient IDs look like `PT-2026-00014` |
| Financial year start month | April for India. Bill numbers restart each financial year. |
| Default GST rate | Pre-filled when adding catalogue items |
| Max front-desk discount (%) | The largest discount front-desk staff can give. Doctors are not limited. |

### AI

| Setting | Effect |
|---|---|
| AI assistant on/off | Shows or hides every AI feature. Needs `GEMINI_API_KEY`. |

### Staff Access

Add, edit and remove staff, change roles, set passwords and approve Google sign-ins. See
[User guide → Owner](USER-GUIDE.md#owner).

## Supabase dashboard settings

A few things live in Supabase rather than in the app:

| Where | What |
|---|---|
| Authentication → URL Configuration | *Site URL* and *Redirect URLs* (`https://<your-domain>/auth/callback`) |
| Authentication → Providers → Google | Turn on Google sign-in |
| Authentication → Emails → SMTP Settings | Your own email server for password-reset emails |
| Database → Backups | Daily backups and Point-in-Time Recovery |

Details in [Deployment](DEPLOYMENT.md).
