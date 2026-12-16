import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/middleware/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { generate, aiConfigured } from "@/lib/ai/gemini";
import { requireAI } from "@/lib/ai/guard";
import { isPackUnit, matchByName, suggestQuantity } from "@/lib/ai/rx";
import { getClinicSettings } from "@/lib/clinic/settings";

const Body = z.object({ visit_id: z.string().uuid() });

type Med = { medicine_id?: string | null; name?: string; dosage?: string | null; frequency?: string | null; duration?: string | null };
type CatalogueMed = { id: string; name: string; price_per_unit: number; unit: string | null };

export interface RxSuggestion {
  prescribed: string;
  catalogue_id: string | null;
  catalogue_name: string | null;
  unit_price: number | null;
  suggested_quantity: number | null;
  source: "linked" | "name" | "ai" | "none";
}

/**
 * POST /api/ai/rx-match — map a visit's prescription to catalogue medicines.
 *
 * 1. Medicines picked from the catalogue when prescribing are linked directly.
 * 2. Free-text names are matched deterministically where unambiguous.
 * 3. Only the remaining names (no patient data) are sent to the AI, and only
 *    when the clinic has AI enabled. AI answers are checked against real IDs.
 * Quantities are suggested from dose × frequency × duration, never guessed.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(ErrorCodes.VALIDATION_ERROR, "visit_id is required", 422);

  const db = createServiceClient();
  const [{ data: rx }, { data: cat }] = await Promise.all([
    db.from("visit_prescriptions").select("medicines").eq("visit_id", parsed.data.visit_id).maybeSingle(),
    db.from("catalogue_medicines").select("id, name, price_per_unit, unit").eq("is_active", true).order("name").limit(1000),
  ]);
  const meds = ((rx as { medicines?: Med[] } | null)?.medicines ?? []).filter((m) => m.name || m.medicine_id);
  if (meds.length === 0) return successResponse({ suggestions: [], ai_used: false });

  const catalogue = (cat ?? []) as CatalogueMed[];
  const byId = new Map(catalogue.map((c) => [c.id, c]));

  const suggestions: RxSuggestion[] = meds.map((m) => {
    const qty = suggestQuantity(m.dosage, m.frequency, m.duration);
    const linked = m.medicine_id ? byId.get(m.medicine_id) : undefined;
    const hit = linked ?? (m.name ? matchByName(m.name, catalogue) : null);
    return {
      prescribed: m.name ?? linked?.name ?? "Unnamed",
      catalogue_id: hit?.id ?? null,
      catalogue_name: hit?.name ?? null,
      unit_price: hit ? Number(hit.price_per_unit) : null,
      // A tablet count is not a strip or bottle count: leave those for staff.
      suggested_quantity: hit && isPackUnit(hit.unit) ? null : qty,
      source: linked ? "linked" : hit ? "name" : "none",
    };
  });

  const unresolved = suggestions.filter((s) => s.source === "none");
  let aiUsed = false;
  let aiNote: string | undefined;

  const settings = await getClinicSettings();
  if (unresolved.length > 0 && catalogue.length > 0 && aiConfigured() && settings.ai_enabled) {
    const blocked = await requireAI(auth);
    if (blocked) {
      aiNote = "AI matching skipped (limit reached).";
    } else {
      // Short numeric keys keep the prompt small and make invented IDs impossible to use.
      const keyed = catalogue.slice(0, 600).map((c, i) => ({ k: String(i + 1), name: c.name }));
      const keyToCat = new Map(keyed.map((x, i) => [x.k, catalogue[i]]));
      try {
        const { json } = await generate({
          feature: "rx_match",
          actorId: auth.userId,
          system: `You match handwritten or abbreviated medicine names (allopathic, Ayurvedic or other) to a pharmacy catalogue.
Return the catalogue key only when you are confident it is the same product (spelling variants, abbreviations,
missing dosage-form words). If several could match or none do, return null. Respond with JSON only.`,
          prompt: JSON.stringify({
            catalogue: keyed,
            prescribed: unresolved.map((u, i) => ({ i, name: u.prescribed })),
          }),
          json: true,
          schema: {
            type: "OBJECT",
            properties: {
              matches: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  properties: { i: { type: "INTEGER" }, key: { type: "STRING", nullable: true } },
                  required: ["i", "key"],
                },
              },
            },
            required: ["matches"],
          },
          maxOutputTokens: 800,
          temperature: 0,
        });
        aiUsed = true;
        const matches = ((json as { matches?: Array<{ i: number; key: string | null }> })?.matches ?? []);
        for (const m of matches) {
          const target = unresolved[m.i];
          const hit = m.key ? keyToCat.get(String(m.key)) : undefined;
          if (!target || !hit) continue;
          target.catalogue_id = hit.id;
          target.catalogue_name = hit.name;
          target.unit_price = Number(hit.price_per_unit);
          if (isPackUnit(hit.unit)) target.suggested_quantity = null;
          target.source = "ai";
        }
      } catch (e) {
        if (process.env.NODE_ENV !== "production") console.warn("rx-match AI step failed:", e);
        aiNote = "AI matching was unavailable; unmatched items need to be added manually.";
      }
    }
  }

  return successResponse({ suggestions, ai_used: aiUsed, note: aiNote });
}
