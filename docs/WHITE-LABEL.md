# White-labelling

VaidyaDesk is meant to disappear behind the clinic's own brand. Patients see the clinic's name,
logo and colours on the sign-in page, invoices and prescriptions; the software's name appears only
as a small "Powered by" line, which you can rename.

## Branding a clinic

Everything is in **Settings** (no code changes, no redeploy):

| What | Where it shows |
|---|---|
| Clinic name and tagline | Sign-in page, sidebar, browser tab, invoices, prescriptions |
| Logo (URL) | Sign-in page, sidebar, invoices, prescriptions |
| Primary and accent colours | Buttons, sidebar, highlights, invoice header, printouts |
| Address, phone, email, GSTIN | Invoice and prescription headers |
| Invoice footer | Bottom of every invoice |
| Bill and patient-ID prefixes | `SFC/26-27/0086`, `PT-2026-00014` |
| Doctor's qualification, registration no. and signature | Prescriptions |

The setup screen already asks for the name, practice type and a brand colour, so a new clinic
looks like itself from the first sign-in.

<img src="images/login.jpg" alt="Sign-in page in the clinic's own branding" width="820" />

## Practice types

One codebase serves three kinds of clinic. The practice type is chosen during setup and can be
changed at any time in **Settings → Clinic Configuration → Type of practice**.

| | General | Dental | Ayurveda |
|---|---|---|---|
| Patient record | Medical history, allergies, chronic conditions | + **FDI tooth chart** (32 teeth, 8 statuses, a note per tooth) | + **prakriti, vikriti, nadi pariksha** |
| Consultation wording | Clinical | Dental | Ayurvedic (therapies, diet and lifestyle advice) |
| AI notes and recaps | General medicine | Knows dental terms and reads the tooth chart | Knows Ayurvedic terms and reads the dosha assessment |
| Starter services | Consultation, follow-up, dressing, injection | Consultation, scaling, filling, RCT, extraction, IOPA X-ray | Consultation, follow-up, Abhyanga, Shirodhara |

Switching type never deletes data. A dental chart stays in the database if you switch to General,
and comes back if you switch back.

<img src="images/dental-chart.jpg" alt="Dental tooth chart" width="820" />

## Renaming the product

If you offer VaidyaDesk to clinics under your own product name, set:

```bash
NEXT_PUBLIC_PRODUCT_NAME="CareDesk"            # "Powered by CareDesk"
NEXT_PUBLIC_REPO_URL="https://github.com/you/caredesk"
```

and keep the [MIT licence](../LICENSE) notice in your copy of the source. The licence lets you use,
change and sell the software; it asks only that the copyright and licence notice stay with it.

### A marketing site

Set `NEXT_PUBLIC_MARKETING_SITE=true` on one deployment to show a product landing page at `/`
instead of the sign-in page. Use this for your project website or a public demo, not for a
clinic's own deployment.

<img src="images/landing.jpg" alt="Marketing page" width="820" />

## Running copies for several clinics

VaidyaDesk deliberately has **one deployment and one Supabase project per clinic**: no shared
database, no tenant IDs, nothing one clinic could ever see of another. To serve several clinics:

1. Create a Supabase project per clinic (same organisation is fine; billing is per project).
2. Create a hosting project per clinic from the same repository, each with its own environment
   variables and domain (`sunrise.yourbrand.in`, `lotusdental.yourbrand.in`, …).
3. Each clinic runs the setup screen once, with its own `SETUP_TOKEN`.
4. To upgrade, merge the new release into your fork. Every clinic redeploys from it, and the
   owner of each one is shown any database update to apply (see [Upgrading](DEPLOYMENT.md#upgrading)).

On Vercel, one Git repository can feed many projects, so a single `git push` updates every clinic.

## Customising further

Colours, fonts and spacing are CSS variables in `app/globals.css`. The invoice and prescription
layouts are React components in `components/print/`. If you change code, keep your changes on a
branch and merge upstream releases into it, so you keep receiving fixes.
