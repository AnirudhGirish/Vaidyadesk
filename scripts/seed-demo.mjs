#!/usr/bin/env node
/**
 * Fills a clinic database with realistic, entirely fictional demo data so you
 * can explore every screen: patients, a live queue, 30 days of visits,
 * prescriptions, bills and payments, treatment courses, stock and reports.
 *
 *   npm run demo:seed -- --yes              # add demo data
 *   npm run demo:seed -- --yes --rebrand    # also rename the clinic to "Sunrise Family Clinic"
 *
 * Creates two demo logins (doctor and front desk) and prints their passwords.
 * Set DEMO_PASSWORD to choose the password instead.
 *
 * Use it on a development or showcase project only, never on a real clinic.
 * Reads .env.local / .env for the Supabase URL and service-role key.
 * Needs Node 22.18+ (it imports the app's TypeScript billing calculator).
 */
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import { computeBill } from "../lib/billing/calc.ts";

const args = new Set(process.argv.slice(2));
if (!args.has("--yes")) {
  console.log("This adds fictional demo patients, visits and bills to the database in your .env.local.");
  console.log("Run again with --yes to continue (add --rebrand to also rename the clinic).");
  process.exit(1);
}

for (const file of [".env.local", ".env"]) {
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

// Deterministic pseudo-random numbers so every run looks the same.
let seed = 20261216;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const between = (a, b) => a + Math.floor(rand() * (b - a + 1));

const fail = (what, error) => {
  console.error(`✗ ${what}: ${error?.message ?? error}`);
  process.exit(1);
};

// ── Clinic ─────────────────────────────────────────────────────────────────
const { data: settings, error: sErr } = await db.from("clinic_settings").select("*").limit(1).single();
if (sErr) fail("read clinic settings (is the database set up?)", sErr);
if (args.has("--rebrand")) {
  const { error } = await db.from("clinic_settings").update({
    clinic_name: "Sunrise Family Clinic",
    tagline: "Family medicine · Since 2012",
    address: "14, 2nd Cross, Indiranagar, Bengaluru 560038",
    phone: "+91 80 4000 1234",
    email: "hello@sunrise-clinic.example",
    gst_number: "29AAACS1234M1Z5",
    practice_type: "general",
    brand_primary_color: "#1A3D2B",
    brand_accent_color: "#B8922A",
    doctor_qualification: "MBBS, MD (General Medicine)",
    doctor_registration: "KMC 104582",
    invoice_footer: "Thank you for visiting. Get well soon!",
    timezone: "Asia/Kolkata",
    uhid_prefix: "PT",
    bill_prefix: "SFC",
  }).eq("id", settings.id);
  if (error) fail("rebrand clinic", error);
  console.log("✓ Clinic renamed to Sunrise Family Clinic (general practice)");
}
const tz = args.has("--rebrand") ? "Asia/Kolkata" : settings.timezone || "Asia/Kolkata";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
const dayOffset = (n) => {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// ── Guard against double seeding ───────────────────────────────────────────
const { count: existingDemo } = await db.from("patients").select("id", { count: "exact", head: true }).like("email", "%@demo-patient.example");
if (existingDemo) {
  console.log("Demo data is already present (patients with @demo-patient.example emails). Nothing to do.");
  process.exit(0);
}

// ── Demo logins ────────────────────────────────────────────────────────────
const password = process.env.DEMO_PASSWORD || `Demo-${randomBytes(4).toString("hex")}-7`;
async function demoUser(email, fullName, role) {
  await db.from("staff_invites").upsert({ email, role, accepted_at: null }, { onConflict: "email" });
  const { data: prof } = await db.from("profiles").select("id").eq("email", email).maybeSingle();
  let id = prof?.id;
  if (id) {
    const { error } = await db.auth.admin.updateUserById(id, { password, email_confirm: true });
    if (error) fail(`update ${email}`, error);
  } else {
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
    if (error) fail(`create ${email}`, error);
    id = data.user.id;
  }
  await db.from("profiles").update({ full_name: fullName, role, is_active: true, approved_at: new Date().toISOString() }).eq("id", id);
  return id;
}
const doctorId = await demoUser("demo.doctor@sunrise-clinic.example", "Dr. Meera Rao", "doctor");
await demoUser("demo.frontdesk@sunrise-clinic.example", "Kavya Nair", "frontdesk");
console.log("✓ Demo logins ready");

// ── Catalogue ──────────────────────────────────────────────────────────────
const SERVICES = [
  { name: "Consultation", category: "Consultation", base_price: 500 },
  { name: "Follow-up consultation", category: "Consultation", base_price: 300 },
  { name: "Dressing", category: "Procedure", base_price: 250 },
  { name: "Injection administration", category: "Procedure", base_price: 100 },
  { name: "ECG", category: "Diagnostics", base_price: 400 },
  { name: "Random blood sugar test", category: "Diagnostics", base_price: 150 },
  { name: "Nebulisation", category: "Procedure", base_price: 250 },
  { name: "Physiotherapy course (5 sessions)", category: "Therapy", base_price: 2500, duration_type: "package", package_days: 5 },
];
const MEDICINES = [
  { name: "Paracetamol 650 mg", form: "Tablet", unit: "strip", price_per_unit: 35, stock: 180 },
  { name: "Amoxicillin 500 mg", form: "Capsule", unit: "strip", price_per_unit: 110, stock: 90 },
  { name: "Cetirizine 10 mg", form: "Tablet", unit: "strip", price_per_unit: 25, stock: 150 },
  { name: "Pantoprazole 40 mg", form: "Tablet", unit: "strip", price_per_unit: 95, stock: 120 },
  { name: "Metformin 500 mg", form: "Tablet", unit: "strip", price_per_unit: 45, stock: 140 },
  { name: "ORS sachet", form: "Powder", unit: "sachet", price_per_unit: 22, stock: 9 },
  { name: "Vitamin D3 60K", form: "Sachet", unit: "sachet", price_per_unit: 60, stock: 70 },
  { name: "Cough syrup 100 ml", form: "Syrup", unit: "bottle", price_per_unit: 120, stock: 6 },
  { name: "Azithromycin 500 mg", form: "Tablet", unit: "strip", price_per_unit: 120, stock: 60 },
  { name: "Ibuprofen 400 mg", form: "Tablet", unit: "strip", price_per_unit: 30, stock: 130 },
];

async function upsertByName(table, rows) {
  const out = {};
  for (const row of rows) {
    const { data: found } = await db.from(table).select("*").eq("name", row.name).maybeSingle();
    if (found) { out[row.name] = found; continue; }
    const { data, error } = await db.from(table).insert(row).select().single();
    if (error) fail(`add ${row.name}`, error);
    out[row.name] = data;
  }
  return out;
}
const services = await upsertByName("catalogue_services", SERVICES.map((s) => ({
  duration_type: "single", gst_applicable: false, gst_rate: 18, ...s, created_by: doctorId,
})));
const medicines = await upsertByName("catalogue_medicines", MEDICINES.map((item) => ({
  ...Object.fromEntries(Object.entries(item).filter(([k]) => k !== "stock")), type: "general", gst_applicable: true, gst_rate: 12, track_stock: true, low_stock_threshold: 10, created_by: doctorId,
})));
for (const m of MEDICINES) {
  const med = medicines[m.name];
  const extra = m.stock + 200 - Number(med.current_stock ?? 0); // room for the bills below
  if (extra > 0) {
    const { error } = await db.rpc("stock_add", { p_item_type: "medicine", p_item_id: med.id, p_quantity: extra, p_notes: "Opening stock (demo)", p_actor: doctorId });
    if (error) fail(`stock for ${m.name}`, error);
  }
}
console.log("✓ Catalogue: 8 services, 10 medicines with stock");

// ── Patients ───────────────────────────────────────────────────────────────
const PEOPLE = [
  ["Aarav Sharma", "male"], ["Ananya Iyer", "female"], ["Rohan Mehta", "male"], ["Priya Nair", "female"],
  ["Vikram Reddy", "male"], ["Sneha Kulkarni", "female"], ["Arjun Patel", "male"], ["Divya Menon", "female"],
  ["Karthik Rao", "male"], ["Meena Joshi", "female"], ["Rahul Verma", "male"], ["Lakshmi Pillai", "female"],
  ["Siddharth Gupta", "male"], ["Neha Desai", "female"], ["Imran Khan", "male"], ["Fatima Sheikh", "female"],
  ["Suresh Babu", "male"], ["Pooja Hegde", "female"], ["Nikhil Jain", "male"], ["Kavitha Raman", "female"],
  ["Manoj Tiwari", "male"], ["Aisha Thomas", "female"], ["Gaurav Singh", "male"], ["Ritu Bansal", "female"],
  ["Harish Gowda", "male"], ["Deepa Shetty", "female"], ["Arun Krishnan", "male"], ["Sunita Das", "female"],
];
const CITIES = ["Bengaluru", "Bengaluru", "Bengaluru", "Mysuru", "Hosur"];
const BLOOD = ["O+", "B+", "A+", "AB+", "O-", "B-"];
const patientRows = PEOPLE.map(([name, gender], i) => {
  const created = dayOffset(-between(0, 75));
  return {
    full_name: name,
    gender,
    date_of_birth: `${between(1950, 2016)}-${String(between(1, 12)).padStart(2, "0")}-${String(between(1, 28)).padStart(2, "0")}`,
    phone: `9${String(between(100000000, 999999999))}`,
    email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@demo-patient.example`,
    city: pick(CITIES),
    blood_group: pick(BLOOD),
    patient_type: i % 3 === 0 ? "returning" : "new",
    created_by: doctorId,
    created_at: `${created}T0${between(3, 9)}:${String(between(10, 59))}:00Z`,
  };
});
const { data: patients, error: pErr } = await db.from("patients").insert(patientRows).select("id, full_name, created_at");
if (pErr) fail("add patients", pErr);
console.log(`✓ ${patients.length} patients`);

const CONDITIONS = [["Type 2 diabetes"], ["Hypertension"], ["Asthma"], ["Hypothyroidism"], ["Hypertension", "Type 2 diabetes"], []];
const ALLERGIES = [["Penicillin"], ["Sulfa drugs"], ["Dust"], [], [], []];
await db.from("patient_clinical_profiles").insert(patients.slice(0, 14).map((p) => ({
  patient_id: p.id,
  chronic_diseases: pick(CONDITIONS),
  known_allergies: pick(ALLERGIES),
  lifestyle_notes: pick(["Desk job, little exercise", "Walks 30 minutes daily", "Smoker, 5 a day", "Night shifts", null]),
  created_by: doctorId,
})));

// ── Visits, prescriptions, bills ───────────────────────────────────────────
const CASES = [
  { complaint: "Fever and body ache for 2 days", symptoms: "Temperature up to 101°F, generalised body ache, mild headache. No cough.", notes: "Viral fever likely. Throat mildly congested. Advised fluids and rest.", meds: [["Paracetamol 650 mg", "1 tablet", "TDS", "3 days"]], extra: [] },
  { complaint: "Dry cough and sore throat", symptoms: "Dry cough for 5 days, worse at night. Sore throat, no fever.", notes: "Pharyngitis. Chest clear on auscultation.", meds: [["Cetirizine 10 mg", "1 tablet", "OD at night", "5 days"], ["Cough syrup 100 ml", "10 ml", "TDS", "5 days"]], extra: [] },
  { complaint: "Diabetes review", symptoms: "On metformin. Occasional tiredness. No hypoglycaemic episodes.", notes: "RBS 168 mg/dL. Continue metformin, diet counselling given. HbA1c in 3 months.", meds: [["Metformin 500 mg", "1 tablet", "BD", "30 days"]], extra: ["Random blood sugar test"] },
  { complaint: "Acidity and bloating", symptoms: "Burning in upper abdomen after meals for a week. Irregular meal timings.", notes: "Gastritis. Advised small frequent meals, avoid spicy food.", meds: [["Pantoprazole 40 mg", "1 tablet", "OD before breakfast", "14 days"]], extra: [] },
  { complaint: "Loose motions since yesterday", symptoms: "6 episodes of watery stools, mild cramps. Tolerating fluids.", notes: "Acute gastroenteritis, mild dehydration. ORS and hydration advice.", meds: [["ORS sachet", "1 sachet", "after each loose stool", "2 days"]], extra: [] },
  { complaint: "Knee pain", symptoms: "Right knee pain for 3 weeks, worse on climbing stairs.", notes: "Early osteoarthritis features. Physiotherapy course advised.", meds: [["Ibuprofen 400 mg", "1 tablet", "BD after food", "5 days"]], extra: ["Physiotherapy course (5 sessions)"] },
  { complaint: "Blood pressure check", symptoms: "Known hypertensive. Mild headache occasionally.", notes: "BP 138/88. Continue current medication. Salt restriction.", meds: [], extra: ["ECG"] },
  { complaint: "Wound on forearm", symptoms: "Small cut from kitchen knife 2 days ago, some redness.", notes: "Wound cleaned and dressed. Tetanus up to date.", meds: [["Amoxicillin 500 mg", "1 capsule", "TDS", "5 days"]], extra: ["Dressing"] },
  { complaint: "Low vitamin D, tiredness", symptoms: "Fatigue, body aches. Report shows vitamin D 14 ng/mL.", notes: "Vitamin D deficiency. Weekly supplement for 8 weeks.", meds: [["Vitamin D3 60K", "1 sachet", "once a week", "8 weeks"]], extra: [] },
  { complaint: "Wheezing", symptoms: "Known asthmatic. Wheezing since last night after dust exposure.", notes: "Mild exacerbation. Nebulised in clinic, improved.", meds: [["Cetirizine 10 mg", "1 tablet", "OD", "5 days"]], extra: ["Nebulisation"] },
];
const MODES = ["upi", "upi", "upi", "cash", "cash", "card"];
const qtyFor = (name, freq, duration) => {
  const perDay = /TDS/.test(freq) ? 3 : /BD/.test(freq) ? 2 : /week/.test(freq) ? 1 / 7 : 1;
  const n = Number.parseInt(duration) || 3;
  const days = /week/.test(duration) ? n * 7 : n;
  const doses = Math.max(1, Math.round(perDay * days));
  const unit = MEDICINES.find((m) => m.name === name)?.unit;
  if (unit === "strip") return Math.max(1, Math.ceil(doses / 10));
  if (unit === "sachet") return /stool/.test(freq) ? 4 : Math.min(doses, 8);
  return 1;
};

let visitCount = 0, billCount = 0;
const treatmentBills = [];
async function addVisit(patient, date, time, status, c) {
  const { data: visit, error } = await db.from("visits").insert({
    patient_id: patient.id, visit_date: date, visit_time: time, visit_type: rand() < 0.3 ? "appointment" : "walkin",
    chief_complaint: c.complaint, current_symptoms: status === "waiting" ? null : c.symptoms,
    doctor_notes: status === "completed" ? c.notes : null, status, created_by: doctorId,
    created_at: `${date}T${time}+05:30`,
  }).select().single();
  if (error) fail("add visit", error);
  visitCount++;
  if (status !== "completed") return;

  const medsJson = c.meds.map(([name, dosage, frequency, duration]) => ({
    medicine_id: medicines[name].id, name, dosage, frequency, duration, instructions: /before/.test(frequency) ? "Before food" : "After food",
  }));
  await db.from("visit_prescriptions").insert({
    visit_id: visit.id, patient_id: patient.id, medicines: medsJson,
    diet_advice: pick(["Plenty of fluids, light home-cooked food.", "Avoid fried and spicy food.", "Reduce sugar and refined carbs.", null]),
    follow_up_notes: pick(["Review after 5 days if not better.", "Follow up in 2 weeks.", "Review in 1 month with reports.", null]),
    created_by: doctorId,
  });

  const items = [
    { item_type: "service", ...priced(services[rand() < 0.7 ? "Consultation" : "Follow-up consultation"]) },
    ...c.extra.map((n) => ({ item_type: "service", ...priced(services[n]) })),
    ...c.meds.map(([n, , f, d]) => ({ item_type: "medicine", ...priced(medicines[n]), quantity: qtyFor(n, f, d) })),
  ];
  const discountType = rand() < 0.15 ? "percentage" : "none";
  const discountValue = discountType === "percentage" ? 10 : 0;
  const bill = computeBill(items, discountType, discountValue);
  const r = rand();
  const pay = r < 0.8 ? bill.total_amount : r < 0.92 ? Math.round(bill.total_amount / 2) : 0;
  const treatments = c.extra.includes("Physiotherapy course (5 sessions)")
    ? [{ service_id: services["Physiotherapy course (5 sessions)"].id, service_name: "Physiotherapy course (5 sessions)", package_days: 5, sessions_total: 5 }]
    : [];
  const { data, error: bErr } = await db.rpc("create_bill", {
    p_bill: {
      patient_id: patient.id, visit_id: visit.id, bill_date: date,
      bill_items: bill.lines.map((l) => ({ ...l, is_package: l.name.startsWith("Physiotherapy") })),
      subtotal: bill.subtotal, discount_type: discountType, discount_value: discountValue,
      discount_amount: bill.discount_amount, gst_breakdown: bill.gst_breakdown, total_amount: bill.total_amount, notes: null,
    },
    p_payments: pay > 0 ? [{ amount: pay, payment_mode: pick(MODES) }] : [],
    p_treatments: treatments,
    p_stock: items.filter((i) => i.item_type === "medicine").map((i) => ({ item_type: "medicine", item_id: i.item_id, quantity: i.quantity })),
    p_actor: doctorId,
  });
  if (bErr) fail("create bill", bErr);
  billCount++;
  if (treatments.length) treatmentBills.push({ patient: patient.id, date });
  return data;
}
function priced(row) {
  return {
    item_id: row.id, name: row.name, quantity: 1,
    unit_price: Number(row.base_price ?? row.price_per_unit),
    gst_applicable: !!row.gst_applicable, gst_rate: Number(row.gst_rate),
  };
}

// The last 30 days: 2–6 completed visits a day, more on weekdays.
for (let d = -30; d <= -1; d++) {
  const date = dayOffset(d);
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  if (weekday === 0) continue; // closed on Sundays
  const n = between(2, weekday === 6 ? 3 : 6);
  for (let i = 0; i < n; i++) {
    const patient = patients[between(0, patients.length - 1)];
    await addVisit(patient, date, `${String(9 + i).padStart(2, "0")}:${pick(["05", "20", "35", "50"])}:00`, "completed", pick(CASES));
  }
}
// Today: a realistic live queue.
const todayPlan = [["09:10:00", "completed"], ["09:40:00", "completed"], ["10:15:00", "with_doctor"], ["10:30:00", "waiting"], ["10:45:00", "waiting"], ["11:05:00", "waiting"]];
for (const [i, [time, status]] of todayPlan.entries()) {
  await addVisit(patients[(i * 5 + 3) % patients.length], today, time, status, CASES[(i * 3) % CASES.length]);
}
console.log(`✓ ${visitCount} visits with prescriptions, ${billCount} bills`);

// Treatment courses: mark some sessions done.
const { data: courses } = await db.from("patient_treatments").select("id, start_date").eq("status", "active").gte("start_date", dayOffset(-30));
for (const c of courses ?? []) {
  const done = between(1, 3);
  for (let s = 1; s <= done; s++) {
    const date = dayOffset(Math.min(-1, Math.round((new Date(c.start_date) - new Date(today)) / 86400000) + s));
    await db.rpc("mark_treatment_session", { p_treatment_id: c.id, p_session_date: date, p_notes: "Session completed", p_actor: doctorId });
  }
}

// Upcoming appointments.
await db.from("appointments").insert([
  [0, "15:00:00"], [0, "16:30:00"], [1, "10:00:00"], [1, "11:30:00"], [2, "09:30:00"],
].map(([d, time], i) => ({
  patient_id: patients[(i * 7 + 2) % patients.length].id, appointment_date: dayOffset(d), appointment_time: time,
  status: d === 0 ? "confirmed" : "scheduled", notes: pick(["Follow-up", "Review reports", "BP check"]), created_by: doctorId,
})));
console.log("✓ Treatment sessions and upcoming appointments");

// Finish with a stock count, leaving a couple of items low so alerts show.
for (const m of MEDICINES) {
  const { error } = await db.rpc("stock_adjust", { p_item_type: "medicine", p_item_id: medicines[m.name].id, p_new_quantity: m.stock, p_notes: "Stock count (demo)", p_actor: doctorId });
  if (error) fail(`stock count for ${m.name}`, error);
}

console.log("\nDemo is ready. Sign in with:");
console.log("  Doctor     demo.doctor@sunrise-clinic.example");
console.log("  Front desk demo.frontdesk@sunrise-clinic.example");
console.log(`  Password   ${password}`);
