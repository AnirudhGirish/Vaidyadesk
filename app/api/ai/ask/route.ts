import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/middleware/auth";
import { requireDoctor } from "@/lib/middleware/role";
import { createServiceClient } from "@/lib/supabase/server";
import { successResponse, errorResponse, ErrorCodes } from "@/lib/utils/response";
import { generate } from "@/lib/ai/gemini";
import { requireAI, aiErrorResponse } from "@/lib/ai/guard";
import { redact } from "@/lib/ai/privacy";
import { INSIGHT_TOOLS, normalizePlan, runInsight, type InsightPlan, type InsightTool } from "@/lib/ai/insights";
import { getClinicSettings } from "@/lib/clinic/settings";
import { todayInTz } from "@/lib/utils/dates";

const Body = z.object({ question: z.string().trim().min(3).max(300) });

const TOOL_NAMES = Object.keys(INSIGHT_TOOLS) as InsightTool[];

/**
 * POST /api/ai/ask — doctor only. Answers questions about the clinic's numbers.
 *
 * Step 1: the model turns the question into one of a fixed set of report
 *         queries (no SQL, no patient data in the prompt).
 * Step 2: the server runs that query and gets aggregates only.
 * Step 3: the model writes a short answer from those aggregates.
 * The data table and the query used are returned so the doctor can check it.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  const roleCheck = requireDoctor(auth);
  if (roleCheck) return roleCheck;
  const blocked = await requireAI(auth);
  if (blocked) return blocked;

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(ErrorCodes.VALIDATION_ERROR, "Ask a question of 3–300 characters", 422);
  const question = redact(parsed.data.question);

  const settings = await getClinicSettings();
  const today = todayInTz(settings.timezone);

  try {
    const { json: planJson } = await generate({
      feature: "ask",
      actorId: auth.userId,
      system: `You translate a clinic owner's question into exactly one report query.
Today is ${today}. Financial year starts in month ${settings.financial_year_start_month}. Dates are YYYY-MM-DD.
Available queries:
${TOOL_NAMES.map((t) => `- ${t}: ${INSIGHT_TOOLS[t]}`).join("\n")}
If the question cannot be answered by one of these (for example it asks about a specific patient,
clinical advice, or anything outside these reports), use tool "unsupported" and explain why in "reason".
Respond with JSON only.`,
      prompt: question,
      json: true,
      schema: {
        type: "OBJECT",
        properties: {
          tool: { type: "STRING", enum: [...TOOL_NAMES, "unsupported"] },
          from_date: { type: "STRING", nullable: true },
          to_date: { type: "STRING", nullable: true },
          group_by: { type: "STRING", enum: ["day", "week", "month", "none"], nullable: true },
          item_type: { type: "STRING", enum: ["service", "medicine", "any"], nullable: true },
          limit: { type: "INTEGER", nullable: true },
          reason: { type: "STRING", nullable: true },
        },
        required: ["tool"],
      },
      maxOutputTokens: 300,
      temperature: 0,
    });

    const plan = planJson as InsightPlan;
    if (!plan || plan.tool === "unsupported" || !TOOL_NAMES.includes(plan.tool as InsightTool)) {
      return successResponse({
        supported: false,
        answer: plan?.reason
          ? `I can't answer that from the clinic reports: ${plan.reason}`
          : "I can only answer questions about revenue, payments, top services or medicines, patients, visits, dues, treatments and stock.",
        examples: [
          "How much did we collect last month by payment mode?",
          "Which therapies were most popular this quarter?",
          "How many new patients registered each week since April?",
          "How much is outstanding and how old are the dues?",
        ],
      });
    }

    const db = createServiceClient();
    const normalized = normalizePlan(plan, today);
    const result = await runInsight(db, normalized, today, settings.timezone);

    const { text: answer } = await generate({
      feature: "ask",
      actorId: auth.userId,
      system: `You are a concise analyst for a clinic. Answer the question in 1-4 sentences using ONLY the data given.
Amounts are Indian Rupees; write them like ₹1,23,456. If the data is empty, say there is no data for that period.
Do not speculate about causes. Do not mention JSON or tools.`,
      prompt: JSON.stringify({ question, data: { ...result, rows: result.rows.slice(0, 60) } }),
      maxOutputTokens: 400,
      temperature: 0.2,
    });

    return successResponse({
      supported: true,
      answer,
      query: { tool: result.tool, period: result.period, group_by: normalized.group_by ?? "none", description: INSIGHT_TOOLS[result.tool] },
      rows: result.rows,
      totals: result.totals ?? {},
    });
  } catch (e) {
    return aiErrorResponse(e);
  }
}
