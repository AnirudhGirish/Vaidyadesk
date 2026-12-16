# FAQ & troubleshooting

## General

**Is it really free?**
Yes. VaidyaDesk is MIT-licensed: use it, change it, run it for your own clinic or sell it to
clinics. Your costs are hosting (Vercel's free tier is enough for many clinics), Supabase (free tier
to start; a paid plan for backups and no pausing is recommended for a real clinic) and, if you use
it, Gemini.

**Can several clinics share one installation?**
No, by design. Each clinic gets its own deployment and Supabase project, which keeps every
clinic's data completely separate. One repository can feed many deployments: see
[White-labelling](WHITE-LABEL.md#running-copies-for-several-clinics).

**Does it work outside India?**
Yes. Set the timezone, financial-year start month and GST rates to suit (items at 0% GST show
"Nil" tax on the invoice). Currency display is in rupees today.

**Can a clinic have several doctors?**
Yes. Add each one as a *Doctor* in Settings → Staff Access. Everyone shares one queue.

**Does it work offline?**
No. It needs an internet connection to reach Supabase.

**Is it compliant with medical-records law?**
The software gives you the tools: access control, audit trail, encryption in transit and at rest
(Supabase), backups. Compliance (for example India's DPDP Act 2023, consent, retention periods) is
the clinic's responsibility. The privacy notice and terms pages are templates to adapt.

## Setup

**The setup screen says a key is missing, but I set it.**
Restart `npm run dev` after editing `.env.local`. Check there are no quotes or spaces around the
value, and that you used the right key: the `anon` key for `NEXT_PUBLIC_SUPABASE_ANON_KEY` and
the `service_role` key for `SUPABASE_SERVICE_ROLE_KEY`.

**The SQL script fails in the Supabase SQL editor.**
Nothing was changed (it runs in a transaction). Read the error line:

- *"relation … already exists"*: the database already has part of the schema, perhaps from an
  earlier attempt. Use a fresh Supabase project, or apply with the CLI after
  `npx supabase migration repair` (see [Deployment](DEPLOYMENT.md#databases-created-before-migrations-existed)).
- *"duplicate key … schema_migrations"*: that migration is already applied. Click **Check again**.

**It asks for a setup code.**
You are running a production build. Enter the value of `SETUP_TOKEN` from your environment, or
run setup with `npm run dev` on your computer using the same Supabase keys.

**I finished setup but `/setup` still shows.**
Reload. If the database was just updated, the app re-checks within a few seconds.

## Signing in

**"Your account is waiting for approval."**
You signed in with Google using an email the owner hasn't added. The owner approves you in
Settings → Staff Access → Waiting for approval.

**I don't see "Continue with Google".**
Google sign-in isn't enabled in Supabase. Follow [Deployment → Google sign-in](DEPLOYMENT.md#optional-google-sign-in).
The button appears within five minutes of turning it on.

**Google sign-in sends me to localhost or the wrong site.**
In Supabase → Authentication → URL Configuration, set *Site URL* to the clinic's address and add
`https://<your-domain>/auth/callback` to *Redirect URLs*. Set `NEXT_PUBLIC_APP_URL` to the same
address.

**Forgot password emails don't arrive.**
Supabase's built-in email sender is limited to a few messages an hour and often lands in spam. Add
your own SMTP server in Supabase → Authentication → Emails. Meanwhile the owner can use
**Set password** in Staff Access.

**The owner is locked out.**
Another doctor can set a new password for them in Staff Access. If there is no other doctor, use
the Supabase dashboard: Authentication → Users → the owner → *Send password recovery*.

## Daily use

**A bill pre-filled the wrong quantity.**
Quantities are only suggested when the dose is a countable unit ("1 tablet, twice a day, 5
days"). Syrups, drops and items sold by the strip or bottle are left at 1. Always check the lines
before creating the bill.

**I made a mistake on a bill.**
A doctor can cancel it with a reason (stock is returned and it stays in the audit log) and you
create a new one. Payments are corrected with a refund.

**Stock looks wrong.**
Open **Stock** and click the history icon on the item to see every movement. Use **Adjust** with a reason to correct
it; the correction is recorded too.

**The queue on another computer didn't update.**
Realtime needs WebSockets. Check that a firewall or proxy isn't blocking `*.supabase.co`. Reloading
the page always shows the latest queue.

**AI buttons are missing or say "unavailable".**
See [AI assistant → When it doesn't work](AI.md#when-it-doesnt-work).

## Hosting and upkeep

**My Supabase project was paused.**
Free-tier projects pause after a week without use. Restore it from the Supabase dashboard, and use
a paid plan for a clinic in daily use.

**How do I upgrade to a new release?**
Back up, deploy the new code, and apply any database update the app asks for. See
[Deployment → Upgrading](DEPLOYMENT.md#upgrading).

**How do I move a clinic to a new Supabase project?**
`pg_dump` the old database (`scripts/backup.sh`), restore it into the new project, point the
environment variables at the new project and redeploy. Users keep their logins only if you also
migrate `auth.users`; `scripts/backup.sh` includes the `auth` schema, so a restore of its file
brings the logins along.

**Where do I report a bug or ask for a feature?**
[GitHub issues](https://github.com/AnirudhGirish/Vaidyadesk/issues). For security problems, follow
[SECURITY.md](../SECURITY.md) instead.
