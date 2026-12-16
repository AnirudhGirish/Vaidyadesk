# Database & migrations

The whole database (tables, row-level security, functions and triggers) is defined as SQL in
`supabase/migrations/`. Nothing is created by hand in the Supabase dashboard.

## Tables

| Table | Holds |
|---|---|
| `clinic_settings` | The single settings row: name, branding, GST, prefixes, practice type, AI switch, setup state |
| `profiles` | Staff accounts (one per Supabase Auth user): name, role, active flag, signature |
| `staff_invites` | Emails the owner has let in, with their role |
| `patients` | Demographics and the patient ID (`PT-2026-00001`) |
| `patient_clinical_profiles` | Medical history, allergies, chronic conditions, Ayurvedic assessment, dental chart (doctors only) |
| `visits` | Queue entries and consultations: date, token number, status, notes |
| `visit_prescriptions` | Medicines, diet and lifestyle advice, follow-up for a visit |
| `appointments` | Future bookings |
| `catalogue_services` / `catalogue_medicines` | What the clinic sells, with prices, units, GST rates and stock levels |
| `stock_transactions` | Ledger of every stock movement |
| `patient_treatments` / `treatment_sessions` | Treatment courses and their sessions |
| `bills` / `payments` | Invoices (lines stored with the bill) and payments, advances and refunds |
| `bill_number_sequences` | Running bill numbers per financial year |
| `audit_logs` | Append-only history of changes |
| `ai_usage_logs` | AI calls: feature, user, counts and timings, never text |

Key functions: `create_bill`, `update_bill`, `cancel_bill`, `record_payment`, `stock_add`,
`stock_adjust`, `mark_treatment_session`, `generate_next_uhid`, `generate_next_bill_number`,
`clinic_today`, `is_staff`, `is_doctor`, `write_audit` and `schema_version`.
See [Architecture](ARCHITECTURE.md#keeping-money-correct) for how they keep money correct.

## Migrations

| File | Adds |
|---|---|
| `20260311000000_baseline.sql` | The original schema |
| `20261216000000_hardening.sql` | Stricter RLS, transactional money and stock functions, tamper-proof audit log, staff invites, AI switch |
| `20261217000000_ai_usage.sql` | AI usage log |
| `20261218000000_setup_and_practice.sql` | Practice types, dental chart, setup state, owner-only bootstrap, `schema_version()` |

### Applying them

- **Setup screen (easiest):** when the code is newer than the database, every page sends the
  owner to `/setup`, which shows the missing migrations as one script to paste into the Supabase
  SQL editor. The script runs in a single transaction and records each migration in
  `supabase_migrations.schema_migrations`, exactly as the CLI does, so you can switch to the CLI
  later.
- **Supabase CLI:** `npx supabase link --project-ref <ref>` then `npx supabase db push`.

Migrations only add: they never drop clinic data.

### How the app knows the database version

The newest migration defines `public.schema_version()`, which returns that migration's version.
The app compares it with the newest file in `supabase/migrations/`. Databases older than
`schema_version()` are recognised by marker columns, so old installs get exactly the updates
they are missing.

## Writing a new migration

1. Create `supabase/migrations/<YYYYMMDDHHMMSS>_<name>.sql`, with a version later than every
   existing file.
2. Make it safe to run on a live clinic: `add column if not exists`, defaults for new columns,
   no destructive changes to existing data.
3. **End it by redefining `schema_version()`** with the new version:

   ```sql
   create or replace function public.schema_version() returns text
   language sql stable set search_path = public as $$ select '20270115000000'::text $$;
   revoke all on function public.schema_version() from public;
   grant execute on function public.schema_version() to anon, authenticated, service_role;
   ```

   A unit test fails if the newest migration forgets this.
4. Keep RLS on for new tables, with read policies for staff (`is_staff()`) or doctors
   (`is_doctor()`) and no browser write policies; write through API routes or a function.
5. Add tests to `supabase/tests/` and run `npm run test:db`.
6. Update `types/database.ts` to match.

Don't do this on a clinic's live database first: use a development project.

## Database tests

```bash
PGHOST=localhost PGPORT=5432 PGUSER=postgres PGPASSWORD=... npm run test:db
```

`scripts/db-test.sh` creates a scratch database (dropped and recreated each run), loads
`supabase/tests/supabase_stub.sql` (stand-ins for Supabase's `auth` schema, storage and roles),
applies every migration in order, and runs each `supabase/tests/*.test.sql`. The tests switch
between the `anon`, `authenticated` and `service_role` roles to prove what each can and cannot
do. It needs Postgres 15 or newer; CI uses Postgres 17.

## Backups and restores

See [Deployment → Backups](DEPLOYMENT.md#backups). In short: turn on Supabase's backups (and
Point-in-Time Recovery for busy clinics), keep your own encrypted `pg_dump` with
`scripts/backup.sh`, and practise a restore into a scratch project.
