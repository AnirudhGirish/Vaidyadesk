# Deploying a clinic

Each clinic gets its **own** Supabase project and its **own** Vercel project. Nothing is shared
between clinics, so one clinic's data can never appear in another's.

Time needed: about an hour for the first clinic, 20 minutes after that.

---

## 1. Supabase project

1. Create a project at [supabase.com](https://supabase.com). For Indian clinics choose the
   **Mumbai (ap-south-1)** region. Use a strong database password and store it in a password manager.
2. Apply the database migrations, **in filename order**, from `supabase/migrations/`:

   **With the Supabase CLI (recommended)**

   ```bash
   supabase link --project-ref <project-ref>
   supabase db push
   ```

   **Or by hand:** open *SQL Editor* and run each file in order.

3. Set the clinic owner **before anyone signs in**. This email becomes the first doctor account;
   everyone else who signs in waits for approval:

   ```sql
   update public.clinic_settings
      set owner_email = 'doctor@theirclinic.com',
          clinic_name = 'Their Clinic Name';
   ```

   > If `owner_email` is left empty, the **first person to sign in** becomes the doctor.
   > Always set it for a real clinic.

4. **Authentication → Providers → Google:** enable it with a Google OAuth client
   ([Google Cloud Console](https://console.cloud.google.com/apis/credentials) → *Create OAuth client ID* →
   *Web application*). The authorised redirect URI is shown on the Supabase Google provider page.
5. **Authentication → URL Configuration:** set *Site URL* to the clinic's address
   (e.g. `https://clinic.example.com`) and add `https://clinic.example.com/auth/callback` to
   *Redirect URLs*.

## 2. Vercel project

1. Import the repository in Vercel.
2. Add environment variables (see `.env.example`):

   | Variable | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL from Supabase → Settings → API |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `anon` public key |
   | `SUPABASE_SERVICE_ROLE_KEY` | `service_role` key (**secret**) |
   | `NEXT_PUBLIC_APP_URL` | `https://clinic.example.com` |
   | `GEMINI_API_KEY` | Optional — only if the clinic bought the AI add-on |

   Leave `NEXT_PUBLIC_MARKETING_SITE` unset for clinics.
3. Add the clinic's domain under *Settings → Domains*.
4. Deploy.

## 3. First sign-in and setup

1. The owner opens the site and signs in with Google using the `owner_email` address.
2. In **Settings**:
   - Clinic details, GSTIN, invoice footer
   - Branding: logo URL, colours, tagline
   - Bill and patient-ID prefixes, financial-year start, timezone
   - Front-desk discount limit
   - AI assistant on/off (needs `GEMINI_API_KEY`)
3. **Settings → Staff Access:** add each staff member's Google email with their role. They can sign
   in straight away. Anyone else who signs in appears under *Waiting for approval*.
4. **Catalogue:** add services (consultations, therapies, packages) and medicines with prices,
   GST rates and opening stock.

## 4. Before go-live checklist

- [ ] `owner_email` set and the owner can sign in as doctor
- [ ] A test staff sign-in lands in *Waiting for approval* until approved
- [ ] Test patient → queue → consultation → bill → payment → print invoice
- [ ] Invoice shows the clinic's name, address, GSTIN and logo
- [ ] Test data removed (or use a separate staging project for testing)
- [ ] Uptime monitor pointed at `/api/health` (see Operations)
- [ ] Backups confirmed (see Operations)

---

# Upgrading a clinic

1. Read the release notes for new migrations.
2. Back up the database (below).
3. Apply new migrations: `supabase db push` (or run only the new files in the SQL Editor, in order).
4. Deploy the new app version on Vercel.

Migrations are written to be applied **before** the app that needs them is deployed.

### Moving an older deployment onto migrations

A database set up before migrations existed already matches
`20260311000000_baseline.sql`. Mark it as applied instead of running it, then push the rest:

```bash
supabase migration repair --status applied 20260311000000
supabase db push
```

The hardening migration turns all existing staff accounts into **approved** accounts, keeps the
existing patient-ID prefix, and continues numbering from the highest existing ID.

---

# Operations

## Backups

- **Supabase:** Pro plan projects have daily backups; enable **Point-in-Time Recovery** for clinics
  that cannot lose a day of records.
- **Your own copy:** `scripts/backup.sh` writes a compressed `pg_dump`. Run it weekly from a secure
  machine and store the file encrypted. Backups contain patient records — treat them accordingly.
- **Test a restore** into a scratch project at least once per quarter.

## Monitoring

- `GET /api/health` returns `200 {"status":"ok"}` when the app can reach its database and `503`
  otherwise. Point an uptime monitor (UptimeRobot, Better Stack, etc.) at it every 5 minutes.
- Vercel → *Logs* for application errors; Supabase → *Logs* for database and auth errors.
- AI usage is recorded in `ai_usage_logs` (counts and timings only, no text) — doctors can read it.

## Security notes

- The `service_role` key bypasses row-level security. It lives only in Vercel's encrypted
  environment variables — never in the browser, the repository or chat messages.
- Browsers can **read** data only through row-level security for approved staff; all writes go
  through the server API, which checks roles. Anonymous users can read nothing.
- Changes to patients, clinical records, prescriptions, bills, payments, refunds, cancellations,
  treatment sessions, stock adjustments, catalogue prices, staff access and settings are written to
  the append-only audit log. Every stock movement is also kept in the stock ledger.
- Removing a staff member's access takes effect on their next request.
