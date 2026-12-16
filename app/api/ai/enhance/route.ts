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

const systemPrompts: Record<string, string> = {
  chief_complaint: `You are an Ayurvedic clinical documentation assistant. 
The doctor has written a brief chief complaint in shorthand or keywords. 
Expand this into a clear, professional 2-3 sentence chief complaint description.
Use proper medical and Ayurvedic terminology where appropriate.
Keep it factual and concise. Do not add information not implied by the keywords.
Return only the expanded text, nothing else.`,

  symptoms: `You are an Ayurvedic clinical documentation assistant.
The doctor has written symptom keywords or shorthand. 
Expand into a structured symptom description suitable for clinical notes.
Include: onset, duration, character, aggravating/relieving factors if mentioned.
Reference Ayurvedic concepts (Doshas, Dhatus, Malas) where relevant.
Keep it between 3-6 sentences. Return only the expanded text.`,

  doctor_notes: `You are an Ayurvedic clinical documentation assistant.
The doctor has written quick clinical notes or assessment keywords.
Expand into professional clinical assessment notes including:
- Clinical findings and observations
- Ayurvedic assessment (Dosha imbalance, Samprapti if relevant)
- Clinical impression
Write in professional clinical language. 4-8 sentences. Return only the expanded text.`,

  prescription_instructions: `You are an Ayurvedic pharmacy assistant.
The doctor has written brief medicine instructions.
Expand into clear patient-facing instructions including:
- How to take the medicine (with water, milk, honey, empty stomach, after food)
- Timing (morning, evening, before/after meals)
- Any special instructions
Write in simple, clear language a patient can understand. Return only the instructions.`,

  diet_advice: `You are an Ayurvedic nutrition consultant.
The doctor has written brief diet advice keywords.
Expand into clear, practical dietary recommendations.
Include what to eat, what to avoid, meal timing if relevant.
Reference Ayurvedic dietary principles (Pathya/Apathya) where appropriate.
Write in a friendly, actionable way. 4-6 sentences. Return only the advice.`,

  lifestyle_advice: `You are an Ayurvedic lifestyle consultant.
The doctor has written brief lifestyle advice keywords.
Expand into clear, practical daily routine recommendations (Dinacharya).
Include sleep, exercise, stress, seasonal guidance as relevant.
Write in a motivating, practical way. 4-6 sentences. Return only the advice.`,

  treatment_plan: `You are an Ayurvedic clinical documentation assistant.
The doctor has written brief treatment plan notes.
Expand into a clear treatment plan description including:
- Panchakarma or therapeutic procedures recommended
- Duration and frequency
- Expected outcomes
- Precautions if mentioned
Write professionally for clinical records. 4-8 sentences. Return only the plan.`,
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

  // Strip identifiers; if the patient is known, their name is replaced too.
  let names: string[] = [];
  if (context?.patient_id) {
    const { data } = await createServiceClient().from("patients").select("full_name").eq("id", context.patient_id).maybeSingle();
    if (data) names = [(data as { full_name: string }).full_name];
  }

  const parts: string[] = [];
  if (context?.patient_age) parts.push(`Patient age: ${context.patient_age}`);
  if (context?.patient_gender) parts.push(`Gender: ${context.patient_gender}`);
  if (context?.prakriti) parts.push(`Prakriti: ${redact(context.prakriti)}`);
  const notes = redact(text, names);
  const userPrompt = parts.length ? `[Context: ${parts.join(", ")}]\n\nDoctor's notes: ${notes}` : notes;

  try {
    const { text: enhanced } = await generate({
      feature: "enhance",
      actorId: auth.userId,
      system: `${systemPrompts[mode]}\n\nThe notes may contain placeholders like [phone] or "the patient"; keep them as they are and never invent names, numbers or facts.`,
      prompt: userPrompt,
      maxOutputTokens: 1024,
      temperature: 0.4,
    });
    return successResponse({ enhanced, mode });
  } catch (e) {
    return aiErrorResponse(e);
  }
}
