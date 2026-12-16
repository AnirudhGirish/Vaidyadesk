# Getting started

This guide takes you from nothing to a working clinic on your computer in about 10 minutes. When
you are ready to put it online, continue with [Deployment](DEPLOYMENT.md).

## What you need

- **Node.js 20.9 or newer.** Check with `node -v`. Get it from [nodejs.org](https://nodejs.org).
- **Git**, to download the code.
- A free **[Supabase](https://supabase.com)** account. Supabase hosts the database, sign-in and
  file storage.
- *Optional:* a **Google Gemini API key** from [Google AI Studio](https://aistudio.google.com) for
  the AI assistant.

## 1. Download and install

```bash
git clone https://github.com/AnirudhGirish/Vaidyadesk.git clinic
cd clinic
npm install
cp .env.example .env.local
```

## 2. Create a Supabase project

1. Sign in at [supabase.com](https://supabase.com) and click **New project**.
2. Pick a name, a strong database password (save it in a password manager) and the region closest
   to the clinic. For India choose **Mumbai**.
3. When the project is ready, open **Project Settings → API** and copy three values into
   `.env.local`:

   | In Supabase | In `.env.local` |
   |---|---|
   | Project URL | `NEXT_PUBLIC_SUPABASE_URL` |
   | `anon` / publishable key | `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
   | `service_role` / secret key | `SUPABASE_SERVICE_ROLE_KEY` |

> The `service_role` key can read and change everything. Keep it in `.env.local` (which git
> ignores) and in your hosting provider's settings: never paste it into the browser, a chat or
> the repository.

## 3. Start the app

```bash
npm run dev
```

Open <http://localhost:3000>. A fresh install opens the **setup screen** automatically.

## 4. Follow the setup screen

<img src="images/demo-setup.gif" alt="The setup screen" width="820" />

**Step 1: Connect Supabase.** The screen shows which keys it found. If one is missing, it tells
you where to find it. Fix `.env.local`, restart `npm run dev`, and reload.

<img src="images/setup-env.jpg" alt="Setup step 1" width="820" />

**Step 2: Prepare the database.** The screen lists the database updates to apply and gives you
one SQL script.

1. Click **Copy SQL** (or **Download**).
2. Click **Open SQL editor**. It opens your project's Supabase SQL editor.
3. Paste, click **Run**, wait for "Success", then come back and click **Check again**.

The script runs in a single transaction: if anything fails, nothing is changed and you can simply
run it again. If you prefer the command line:
`npx supabase link --project-ref <ref>` then `npx supabase db push`.

<img src="images/setup-database.jpg" alt="Setup step 2" width="820" />

**Step 3: Clinic & owner.**

- **About your clinic:** name, type of practice (General, Dental or Ayurveda), phone, address,
  timezone and brand colour. All of these can be changed later in Settings.
- **Owner account:** the owner is the first doctor and the only person who can change settings
  and add staff. Choose **Email & password** (works straight away) or **Google account** (needs
  Google sign-in turned on in Supabase: see [Deployment](DEPLOYMENT.md#optional-google-sign-in)).
- **Starter services:** leave the box ticked to add a few common services for your type of
  practice, so you can create a bill straight away.

<img src="images/setup-setup.jpg" alt="Setup step 3" width="820" />

Click **Create clinic**. You are signed in and land on the doctor dashboard.

> **Setup code.** On a production build (`npm run build && npm start`, or a hosted deployment)
> the form also asks for a setup code: the value of `SETUP_TOKEN`. This stops a stranger from
> claiming a fresh deployment before you do. `npm run dev` does not ask for it.

## 5. Make it yours

Open **Settings** and fill in:

- **Clinic details:** address, phone, email and **GSTIN** (printed on every invoice).
- **Branding:** logo, tagline, colours and invoice footer. See [White-labelling](WHITE-LABEL.md).
- **Prescriptions:** the doctor's qualification, registration number and signature.
- **Billing:** bill and patient-ID prefixes, default GST rate, the front desk's maximum discount,
  and the month your financial year starts.

Then open **Catalogue** and add your services, packages and medicines with their prices and GST
rates, and add opening stock in **Stock**.

## 6. Add your staff

**Settings → Staff Access → Add a staff member.** Choose a role:

- **Doctor:** sees everything, including clinical records, reports, settings and the audit log.
- **Front desk:** registers patients, runs the queue and appointments, takes payments and
  creates bills (within the discount limit). Cannot see clinical notes, reports or settings.

And a way to sign in:

- **Email & password:** you set a temporary password (or click *Generate*), then share the
  credentials shown once on screen. They can change their password under *My account*.
- **Google:** enter their Google email. They click *Continue with Google* on the sign-in page and
  are let in automatically.

Anyone else who tries to sign in with Google waits under *Waiting for approval* until the owner
lets them in. Forgotten passwords: the owner can set a new one with **Set password**, or staff can
use *Forgot password?* once email is configured ([Deployment](DEPLOYMENT.md#optional-password-reset-emails)).

## 7. Try a full visit

1. **Front desk:** *Register Patient*, then add them to today's queue.
2. **Doctor:** open the queue, click the patient, write notes and a prescription, *Save & Complete*.
3. **Front desk:** *Create Bill* from the visit. The prescription's medicines are already in the
   bill. Take the payment and print the invoice.

That's the whole loop. The [User guide](USER-GUIDE.md) covers every screen.

---

## Try it with demo data

Want to explore with a busy clinic instead of an empty one? The demo script fills a **test**
project with a fictional clinic: 28 patients, 30 days of visits with prescriptions and bills, a
live queue for today, treatment courses, appointments and stock.

```bash
npm run demo:seed -- --yes              # add demo data
npm run demo:seed -- --yes --rebrand    # also rename the clinic to "Sunrise Family Clinic"
```

It creates two logins and prints their password:

| Role | Email |
|---|---|
| Doctor | `demo.doctor@sunrise-clinic.example` |
| Front desk | `demo.frontdesk@sunrise-clinic.example` |

Set `DEMO_PASSWORD=...` before the command to choose the password yourself. The script refuses to
run twice on the same database. It needs Node 22.18 or newer, because it reuses the app's own
TypeScript billing calculator so every demo bill is correct to the paisa.

> **Never run the demo script on a real clinic's database.** Use a separate Supabase project for
> testing and demos. There is no "remove demo data" button: delete the test project instead.

The screenshots in this repository were taken from exactly this demo data.

---

## Next steps

- [Deployment](DEPLOYMENT.md): put the clinic online with its own domain.
- [Configuration](CONFIGURATION.md): every setting explained.
- [FAQ & troubleshooting](FAQ.md): if something didn't work.
