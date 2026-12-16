import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/middleware/auth";
import { requireDoctor } from "@/lib/middleware/role";
import { createServiceClient } from "@/lib/supabase/server";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { generate } from "@/lib/ai/gemini";
import { requireAI, aiErrorResponse } from "@/lib/ai/guard";
import { ageFromDob, redact } from "@/lib/ai/privacy";
import { getClinicSettings } from "@/lib/clinic/settings";
import { summariseChart } from "@/lib/clinic/dental";
import type { DentalChart } from "@/types/database";

const Body = z.object({ patient_id: z.string().uuid() });

const SYSTEM = `You are a clinical assistant preparing a doctor for a consultation.
You receive a de-identified patient history. Summarise it for the treating doctor.
Rules:
- Use only facts present in the history. Never invent diagnoses, medicines, dates or results.
- If something is unclear or missing, say so briefly rather than guessing.
- Be concise and clinical. Refer to the person as "the patient".
- "Visit N days ago" values are relative to today.
Respond with JSON only.`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING", description: "3-5 sentence overview of the history" },
    key_conditions: { type: "ARRAY", items: { type: "STRING" } },
    current_medicines: { type: "ARRAY", items: { type: "STRING" } },
    alerts: { type: "ARRAY", items: { type: "STRING" }, description: "Allergies, contraindications, red flags" },
    treatment_progress: { type: "STRING" },
    follow_up_points: { type: "ARRAY", items: { type: "STRING" }, description: "Things to check today" },
  },
  required: ["summary", "key_conditions", "current_medicines", "alerts", "treatment_progress", "follow_up_points"],
};

type Visit = {
  id: string; visit_date: string; status: string; chief_complaint: string | null;
  current_symptoms: string | null; doctor_notes: string | null;
};

/**
 * POST /api/ai/recap — doctor only.
 * Pre-consultation summary of a patient's history.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  const roleCheck = requireDoctor(auth);
  if (roleCheck) return roleCheck;
  const blocked = await requireAI(auth);
  if (blocked) return blocked;

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(ErrorCodes.VALIDATION_ERROR, "patient_id is required", 422);
  const patientId = parsed.data.patient_id;

  const db = createServiceClient();
  const [patientRes, profileRes, visitsRes, rxRes, txRes] = await Promise.all([
    db.from("patients").select("full_name, date_of_birth, gender, blood_group").eq("id", patientId).maybeSingle(),
    db.from("patient_clinical_profiles")
      .select("prakriti, vikriti, chronic_diseases, known_allergies, lifestyle_notes, diet_recommendations, nadi_pariksha, dental_chart")
      .eq("patient_id", patientId).maybeSingle(),
    db.from("visits")
      .select("id, visit_date, status, chief_complaint, current_symptoms, doctor_notes")
      .eq("patient_id", patientId).neq("status", "cancelled")
      .order("visit_date", { ascending: false }).limit(10),
    db.from("visit_prescriptions")
      .select("visit_id, medicines, treatment_notes, diet_advice, follow_up_notes")
      .eq("patient_id", patientId).order("created_at", { ascending: false }).limit(10),
    db.from("patient_treatments")
      .select("service_name, sessions_total, sessions_consumed, status, start_date")
      .eq("patient_id", patientId).order("created_at", { ascending: false }).limit(10),
  ]);

  const patient = patientRes.data as { full_name: string; date_of_birth: string; gender: string; blood_group: string | null } | null;
  if (!patient) return errorResponse(ErrorCodes.NOT_FOUND, "Patient not found", 404);

  const visits = (visitsRes.data ?? []) as Visit[];
  if (visits.length === 0 && !profileRes.data) {
    return successResponse({ empty: true, message: "No previous visits to summarise yet." });
  }

  const names = [patient.full_name];
  const r = (t: string | null | undefined) => redact(t, names);
  const today = Date.now();
  const daysAgo = (d: string) => Math.max(0, Math.round((today - new Date(d).getTime()) / 86_400_000));
  const rxByVisit = new Map(
    ((rxRes.data ?? []) as Array<{ visit_id: string; medicines: Array<Record<string, string | null>>; treatment_notes: string | null; diet_advice: string | null; follow_up_notes: string | null }>)
      .map((p) => [p.visit_id, p]),
  );
  const profile = profileRes.data as Record<string, unknown> | null;
  const list = (v: unknown) => (Array.isArray(v) && v.length ? v.map((x) => r(String(x))).join(", ") : "none recorded");

  const lines: string[] = [];
  lines.push(`Age: ${ageFromDob(patient.date_of_birth) ?? "unknown"}; Sex: ${patient.gender}${patient.blood_group ? `; Blood group: ${patient.blood_group}` : ""}`);
  const practice = (await getClinicSettings()).practice_type;
  const ayurveda = practice === "ayurveda";
  if (profile) {
    if (ayurveda) lines.push(`Prakriti: ${list(profile.prakriti)}; Vikriti: ${list(profile.vikriti)}`);
    lines.push(`Chronic conditions: ${list(profile.chronic_diseases)}`);
    lines.push(`Known allergies: ${list(profile.known_allergies)}`);
    if (practice === "dental") {
      const teeth = summariseChart(profile.dental_chart as DentalChart | null);
      lines.push(`Dental chart (FDI): ${teeth.length ? teeth.map((t) => r(t)).join("; ") : "nothing charted"}`);
    }
    if (ayurveda && profile.nadi_pariksha) lines.push(`Nadi pariksha: ${r(String(profile.nadi_pariksha))}`);
    if (profile.lifestyle_notes) lines.push(`Lifestyle notes: ${r(String(profile.lifestyle_notes))}`);
  }
  for (const [i, v] of visits.entries()) {
    lines.push(`\nVisit ${i + 1} (${daysAgo(v.visit_date)} days ago, ${v.status})`);
    if (v.chief_complaint) lines.push(`Complaint: ${r(v.chief_complaint)}`);
    if (v.current_symptoms) lines.push(`Symptoms: ${r(v.current_symptoms)}`);
    if (v.doctor_notes) lines.push(`Doctor's notes: ${r(v.doctor_notes)}`);
    const rx = rxByVisit.get(v.id);
    if (rx) {
      const meds = (rx.medicines ?? [])
        .map((m) => [m.name, m.dosage, m.frequency, m.duration].filter(Boolean).map((x) => r(String(x))).join(" "))
        .filter(Boolean);
      if (meds.length) lines.push(`Prescribed: ${meds.join("; ")}`);
      if (rx.treatment_notes) lines.push(`Treatment notes: ${r(rx.treatment_notes)}`);
      if (rx.follow_up_notes) lines.push(`Follow-up: ${r(rx.follow_up_notes)}`);
    }
  }
  const tx = (txRes.data ?? []) as Array<{ service_name: string; sessions_total: number; sessions_consumed: number; status: string }>;
  if (tx.length) {
    lines.push(`\nTreatment courses: ${tx.map((t) => `${t.service_name} ${t.sessions_consumed}/${t.sessions_total} sessions (${t.status})`).join("; ")}`);
  }

  try {
    const { json } = await generate({
      feature: "recap",
      actorId: auth.userId,
      system: SYSTEM,
      prompt: lines.join("\n").slice(0, 24_000),
      json: true,
      schema: SCHEMA,
      maxOutputTokens: 1200,
      temperature: 0.2,
    });
    return successResponse({ empty: false, recap: json, visits_considered: visits.length });
  } catch (e) {
    return aiErrorResponse(e);
  }
}
