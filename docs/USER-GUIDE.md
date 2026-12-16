# User guide

How a clinic uses VaidyaDesk day to day. There are two roles:

| | Doctor | Front desk |
|---|---|---|
| Patients: register, edit, search | ✓ | ✓ |
| Queue and appointments | ✓ | ✓ |
| Clinical profile, notes, prescriptions | ✓ | – (sees prescribed medicines when billing) |
| Create bills, take payments | ✓ | ✓ (discount up to the clinic's limit) |
| Change prices on a bill | ✓ | – |
| Cancel bills, adjust stock, edit the catalogue | ✓ | – |
| Reports, audit log, settings, staff | ✓ | – |
| AI assistant | ✓ | – (prescription matching only) |

The **owner** is the doctor whose email was entered during setup. Every doctor can open Settings;
the owner is the person responsible for staff and configuration.

---

## Front desk

<img src="images/mobile-dashboard.jpg" alt="Front desk dashboard on a phone" width="260" align="right" />

The front-desk dashboard shows today's queue, how many patients have been seen and today's
collection, with shortcuts to **Register Patient**, **Create Bill** and **Appointment**. Every
screen works on a phone or tablet.

### Registering a patient

**Patients → Register Patient.** Fill in the patient's name, phone and basic details; the rest (email, address, how they heard of
the clinic) is optional. The patient gets an ID such
as `PT-2026-00031`. If another patient already uses the phone number, you are asked whether this
is a new family member and can go ahead.

### Running the queue

**Queue → Add to queue**, pick the patient and a reason. Each patient gets a token number for the
day that never changes, even if someone ahead leaves. Statuses move from *Waiting* to *With
doctor* to *Completed* (or *Cancelled*), and every open screen updates in real time.

### Appointments

**Appointments → New Appointment** books a patient for a date and time; mark it *Confirmed* or
*Cancelled* as plans change. When the patient arrives, add them to the queue as an appointment visit.

### Billing

1. **Create Bill**, or **Bill** on a patient or visit. Starting from a visit pulls in the
   prescribed medicines at catalogue prices.
2. Add services, packages and medicines from the catalogue. Quantities are suggested when the dose
   makes it clear (for example "1 tablet, twice a day, 5 days" = 10); syrups and packs are left at
   1 for you to check.
3. Optional discount (flat or %), applied before GST.
4. **Payment:** cash, UPI, card, net banking or cheque. Take the full amount, a part of it, or
   nothing yet; the balance shows as due.
5. Print the A4 tax invoice.

Later payments are added from the bill (**Collect Payment**). Advances and refunds are recorded as
payments of that type, and every one appears in the audit log.

<img src="images/invoice.jpg" alt="Invoice" width="820" />

---

## Doctor

### Dashboard and queue

The doctor dashboard shows today's patients, the queue, collection, pending dues and low-stock
alerts. Open **Queue** and click a patient to start the consultation.

### Consultation

<img src="images/consultation.jpg" alt="Consultation screen" width="820" />

- **Clinical notes:** chief complaint, symptoms, assessment. With AI on, **AI Enhance**
  turns shorthand into tidy notes for you to review.
- **Medicines:** pick from the catalogue (linked items flow straight into the bill) or type any
  medicine. Dose, frequency, duration and instructions per line.
- **Advice and follow-up:** diet, lifestyle and when to come back.
- **Save** keeps working; **Save & Complete** closes the visit, records a treatment session if one
  is running, and frees the queue.
- **Print Rx:** A4 prescription with the clinic header and the doctor's signature.

### Patient record

<img src="images/patient-detail.jpg" alt="Patient record" width="820" />

Tabs for **Overview** (visit history with links to every visit and prescription), **Clinical**
(medical history, allergies, chronic conditions, plus the dental chart or Ayurvedic assessment),
**Billing** and **Treatments**. With AI on, **Summarise history** gives a short recap before you
see the patient.

### Treatment courses

**Treatments** holds multi-session plans (for example "Physiotherapy, 5 sessions"). Bill the
package once; each completed visit ticks off a session.

### Catalogue and stock

- **Catalogue:** services, packages and medicines with price, unit and GST rate. Only doctors
  change prices.
- **Stock:** current levels, low-stock alerts and a ledger of every movement. Billing a medicine
  deducts stock automatically; **Adjust** records purchases, returns, expiry or breakage with a
  reason.

### Reports

<img src="images/reports.jpg" alt="Reports" width="820" />

Collections, bills, new patients and average bill for the last 7 days, 30 days or this month; a
daily revenue trend; dues by age; top services; patients by type and referral; treatment
progress. With AI on, **Ask about your clinic** answers questions in plain English.

### Audit log

Every change to patients, clinical records, prescriptions, bills, payments, refunds,
cancellations, treatment sessions, stock, catalogue prices, staff and settings, with who made it,
when, and the values before and after. Filter by table, action and date. Nobody can edit it.

---

## Owner

### Staff Access

**Settings → Staff Access**:

- **Add a staff member:** name, email, role, and either a password you set (shown once to copy and
  share) or Google sign-in.
- **Set password:** give anyone a new password if they forget theirs.
- **Change role** from the drop-down, or **Remove access.** Removal takes effect on their next click.
- **Waiting for approval:** people who tried to sign in with Google but weren't invited. Approve
  them with a role, or ignore them.

### My account

Every user can change their display name and password under **My account** (click your name at
the bottom of the sidebar).

### Good habits

- Turn on backups (see [Deployment → Backups](DEPLOYMENT.md#backups)) before the first real patient.
- Keep the front-desk discount limit low and let doctors approve larger discounts.
- Look at **Reports → Dues** weekly.
- Review the audit log after any surprise.
