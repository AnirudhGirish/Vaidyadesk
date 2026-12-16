/**
 * Gemini client used by every AI feature.
 *
 * - The API key travels in a header, never in the URL (URLs end up in logs).
 * - Every call is logged to ai_usage_logs with counts and timings only.
 * - Calls time out, and are retried once on rate-limit / server errors.
 */
import { createServiceClient } from "@/lib/supabase/server";

export type AIFeature = "enhance" | "recap" | "rx_match" | "ask";

export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const TIMEOUT_MS = 25_000;

export class AIError extends Error {
  constructor(public code: "NOT_CONFIGURED" | "UPSTREAM" | "EMPTY" | "BAD_OUTPUT" | "TIMEOUT", message: string) {
    super(message);
  }
}

export interface GenerateOptions {
  feature: AIFeature;
  actorId: string;
  system: string;
  prompt: string;
  /** Ask for JSON output; the parsed value is returned in `json`. */
  json?: boolean;
  /** Optional OpenAPI-style response schema (Gemini structured output). */
  schema?: Record<string, unknown>;
  maxOutputTokens?: number;
  temperature?: number;
}

export interface GenerateResult {
  text: string;
  json?: unknown;
}

export function aiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

async function logUsage(row: {
  feature: AIFeature; actor: string; input_chars: number; output_chars: number;
  prompt_tokens?: number; output_tokens?: number; latency_ms: number; ok: boolean; error_code?: string;
}) {
  try {
    await createServiceClient().from("ai_usage_logs" as never).insert({ ...row, model: GEMINI_MODEL } as never);
  } catch {
    /* usage logging must never break the feature */
  }
}

async function callOnce(body: unknown, key: string): Promise<Response> {
  return fetch(`${ENDPOINT}/${encodeURIComponent(GEMINI_MODEL)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

export async function generate(opts: GenerateOptions): Promise<GenerateResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AIError("NOT_CONFIGURED", "AI is not configured on this server");

  const body = {
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
    generationConfig: {
      maxOutputTokens: opts.maxOutputTokens ?? 1024,
      temperature: opts.temperature ?? 0.3,
      ...(opts.json ? { responseMimeType: "application/json" } : {}),
      ...(opts.schema ? { responseSchema: opts.schema } : {}),
    },
  };

  const started = Date.now();
  const inputChars = opts.system.length + opts.prompt.length;
  let res: Response | null = null;
  let errorCode: string | undefined;

  try {
    res = await callOnce(body, key);
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 800));
      res = await callOnce(body, key);
    }
  } catch (e) {
    errorCode = e instanceof Error && e.name === "TimeoutError" ? "timeout" : "network";
  }

  if (!res || !res.ok) {
    errorCode ??= `http_${res?.status ?? 0}`;
    await logUsage({
      feature: opts.feature, actor: opts.actorId, input_chars: inputChars, output_chars: 0,
      latency_ms: Date.now() - started, ok: false, error_code: errorCode,
    });
    if (errorCode === "timeout") throw new AIError("TIMEOUT", "The AI service took too long. Try again.");
    throw new AIError("UPSTREAM", "The AI service is unavailable right now. Try again shortly.");
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  };
  const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();

  await logUsage({
    feature: opts.feature, actor: opts.actorId, input_chars: inputChars, output_chars: text.length,
    prompt_tokens: data.usageMetadata?.promptTokenCount, output_tokens: data.usageMetadata?.candidatesTokenCount,
    latency_ms: Date.now() - started, ok: Boolean(text), error_code: text ? undefined : "empty",
  });

  if (!text) throw new AIError("EMPTY", "The AI returned no answer. Try rephrasing.");
  if (!opts.json) return { text };

  try {
    return { text, json: JSON.parse(stripFences(text)) };
  } catch {
    throw new AIError("BAD_OUTPUT", "The AI returned an unexpected format. Try again.");
  }
}

function stripFences(s: string): string {
  return s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
}
