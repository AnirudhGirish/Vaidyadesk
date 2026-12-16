import { getClinicSettings } from "@/lib/clinic/settings";
import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/middleware/auth";
import { requireDoctor } from "@/lib/middleware/role";
import {
  successResponse,
  errorResponse,
  ErrorCodes,
} from "@/lib/utils/response";
import { z } from "zod";
import { createServiceClient } from "@/lib/supabase/server";
import { generate } from "@/lib/ai/gemini";
import { requireAI, aiErrorResponse } from "@/lib/ai/guard";
import { redact } from "@/lib/ai/privacy";

const enhanceSchema = z.object({
  text: z.string().min(1).max(2000),
  mode: z.enum([
    "chief_complaint",
    "symptoms",
    "doctor_notes",
    "prescription_instructions",
    "diet_advice",
    "lifestyle_advice",
    "treatment_plan",
  ]),
  context: z
    .object({
      patient_age: z.number().optional(),
      patient_gender: z.string().optional(),
      prakriti: z.string().max(200).optional(),
      patient_id: z.string().uuid().optional(),
    })
    .optional(),
});

/**
 * Prompts are written for general practice. Clinics in Ayurveda mode get an
 * extra line per field (AYURVEDA_NOTES) so Ayurvedic concepts are used there.
 */
const systemPrompts: Record<string, string> = {
  chief_complaint: `You are a clinical documentation assistant.
The doctor has written a brief chief complaint in shorthand or keywords.
Expand this into a clear, professional 2-3 sentence chief complaint description using standard medical terminology.
Keep it factual and concise. Do not add information not implied by the keywords.
Return only the expanded text, nothing else.`,

  symptoms: `You are a clinical documentation assistant.
The doctor has written symptom keywords or shorthand.
Expand into a structured symptom description suitable for clinical notes.
Include onset, duration, character and aggravating/relieving factors only if mentioned.
Keep it between 3-6 sentences. Return only the expanded text.`,

  doctor_notes: `You are a clinical documentation assistant.
The doctor has written quick clinical notes or assessment keywords.
Expand into professional clinical assessment notes covering clinical findings and observations, assessment, and clinical impression.
Write in professional clinical language. 4-8 sentences. Return only the expanded text.`,

  prescription_instructions: `You are a pharmacy assistant.
The doctor has written brief medicine instructions.
Expand into clear patient-facing instructions: how to take the medicine, timing (morning, evening, before/after food) and any special instructions.
Write in simple, clear language a patient can understand. Return only the instructions.`,

  diet_advice: `You are a clinical nutrition assistant.
The doctor has written brief diet advice keywords.
Expand into clear, practical dietary recommendations: what to eat, what to avoid, and meal timing if relevant.
Write in a friendly, actionable way. 4-6 sentences. Return only the advice.`,

  lifestyle_advice: `You are a clinical lifestyle assistant.
The doctor has written brief lifestyle advice keywords.
Expand into clear, practical daily routine recommendations covering sleep, exercise and stress as relevant.
Write in a motivating, practical way. 4-6 sentences. Return only the advice.`,

  treatment_plan: `You are a clinical documentation assistant.
The doctor has written brief treatment plan notes.
Expand into a clear treatment plan: procedures or therapies, duration and frequency, expected outcomes, and precautions if mentioned.
Write professionally for clinical records. 4-8 sentences. Return only the plan.`,
};

const DENTAL_NOTES: Record<string, string> = {
  chief_complaint: "This is a dental clinic: use dental terminology and FDI tooth numbers where the notes mention teeth.",
  symptoms: "This is a dental clinic: describe pain character, sensitivity (hot/cold/sweet), swelling and the teeth or quadrant involved.",
  doctor_notes: "This is a dental clinic: cover extra-oral and intra-oral findings, teeth involved (FDI numbers), periodontal status and radiographic findings if mentioned.",
  prescription_instructions: "This is a dental clinic: include post-procedure care (e.g. no hot food, rinsing) only if the notes imply it.",
  diet_advice: "This is a dental clinic: focus on diet for oral health and post-procedure eating.",
  lifestyle_advice: "This is a dental clinic: focus on oral hygiene (brushing, flossing, mouthwash) and habits such as tobacco use.",
  treatment_plan: "This is a dental clinic: list procedures per tooth (FDI numbers), sequence of appointments and follow-up.",
};

const AYURVEDA_NOTES: Record<string, string> = {
  chief_complaint: "This is an Ayurvedic clinic: use Ayurvedic terminology alongside medical terms where appropriate.",
  symptoms: "This is an Ayurvedic clinic: reference Doshas, Dhatus and Malas where relevant.",
  doctor_notes: "This is an Ayurvedic clinic: include the Ayurvedic assessment (Dosha imbalance, Samprapti) where relevant.",
  prescription_instructions: "This is an Ayurvedic clinic: anupana (with water, milk, honey, ghee) may be specified.",
  diet_advice: "This is an Ayurvedic clinic: reference Pathya/Apathya where appropriate.",
  lifestyle_advice: "This is an Ayurvedic clinic: frame it as Dinacharya and include seasonal guidance where relevant.",
  treatment_plan: "This is an Ayurvedic clinic: Panchakarma or other Ayurvedic procedures may be part of the plan.",
};

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  const roleCheck = requireDoctor(auth);
  if (roleCheck) return roleCheck;
  const blocked = await requireAI(auth);
  if (blocked) return blocked;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid JSON body", 400);
  }

  const validation = enhanceSchema.safeParse(body);
  if (!validation.success) {
    return errorResponse(ErrorCodes.VALIDATION_ERROR, "Invalid request", 422, validation.error.flatten().fieldErrors);
  }
  const { text, mode, context } = validation.data;
  const practice = (await getClinicSettings()).practice_type;
  const ayurveda = practice === "ayurveda";

  // Strip identifiers; if the patient is known, their name is replaced too.
  let names: string[] = [];
  if (context?.patient_id) {
    const { data } = await createServiceClient().from("patients").select("full_name").eq("id", context.patient_id).maybeSingle();
    if (data) names = [(data as { full_name: string }).full_name];
  }

  const parts: string[] = [];
  if (context?.patient_age) parts.push(`Patient age: ${context.patient_age}`);
  if (context?.patient_gender) parts.push(`Gender: ${context.patient_gender}`);
  if (ayurveda && context?.prakriti) parts.push(`Prakriti: ${redact(context.prakriti)}`);
  const notes = redact(text, names);
  const userPrompt = parts.length ? `[Context: ${parts.join(", ")}]\n\nDoctor's notes: ${notes}` : notes;

  try {
    const { text: enhanced } = await generate({
      feature: "enhance",
      actorId: auth.userId,
      system: `${systemPrompts[mode]}${practice === "ayurveda" ? `\n${AYURVEDA_NOTES[mode]}` : practice === "dental" ? `\n${DENTAL_NOTES[mode]}` : ""}\n\nThe notes may contain placeholders like [phone] or "the patient"; keep them as they are and never invent names, numbers or facts.`,
      prompt: userPrompt,
      maxOutputTokens: 1024,
      temperature: 0.4,
    });
    return successResponse({ enhanced, mode });
  } catch (e) {
    return aiErrorResponse(e);
  }
}
