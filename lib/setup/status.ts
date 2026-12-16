/**
 * First-run readiness: environment → database → clinic setup.
 *
 * The setup screen and the sign-in page use this to guide a new install
 * step by step instead of failing with raw errors.
 */
import { createClient } from "@supabase/supabase-js";
import { pendingMigrations, type Migration } from "./migrations";

export type SetupStage = "env" | "database" | "setup" | "done";

export interface EnvCheck {
  supabaseUrl: boolean;
  anonKey: boolean;
  serviceRoleKey: boolean;
  appUrl: boolean;
  gemini: boolean;
}

export interface SetupStatus {
  stage: SetupStage;
  env: EnvCheck;
  /** Supabase project ref, for links into the dashboard. */
  projectRef: string | null;
  database: {
    reachable: boolean;
    error: string | null;
    version: string | null;
    pending: Migration[];
  };
  setupCompleted: boolean;
}

const filled = (v: string | undefined, min = 20) =>
  !!v && v.trim().length >= min && !/your[-_]|placeholder|changeme|xxxx/i.test(v);

export function envCheck(): EnvCheck {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return {
    supabaseUrl: !!url && /^https?:\/\/[^\s]+$/.test(url) && !/your-project-ref/.test(url),
    anonKey: filled(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    serviceRoleKey: filled(process.env.SUPABASE_SERVICE_ROLE_KEY),
    appUrl: !!process.env.NEXT_PUBLIC_APP_URL,
    gemini: filled(process.env.GEMINI_API_KEY, 10),
  };
}

export function envReady(e: EnvCheck = envCheck()): boolean {
  return e.supabaseUrl && e.anonKey && e.serviceRoleKey;
}

function projectRef(): string | null {
  const m = /^https:\/\/([a-z0-9]{20})\.supabase\.co/.exec(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  return m ? m[1] : null;
}

type PgError = { code?: string; message?: string } | null;

const isMissing = (e: PgError) =>
  !!e && (["42P01", "42703", "42883", "PGRST202", "PGRST204", "PGRST205"].includes(e.code ?? "") ||
    /does not exist|could not find/i.test(e.message ?? ""));

/**
 * Databases created before schema_version() existed are identified by the
 * objects each early migration added.
 */
const LEGACY_MARKERS: Array<{ version: string; table: string; column: string }> = [
  { version: "20260311000000", table: "clinic_settings", column: "id" },
  { version: "20261216000000", table: "profiles", column: "is_active" },
  { version: "20261217000000", table: "ai_usage_logs", column: "id" },
];

let doneMemo = false;

export async function getSetupStatus(): Promise<SetupStatus> {
  const env = envCheck();
  const base: SetupStatus = {
    stage: "env",
    env,
    projectRef: projectRef(),
    database: { reachable: false, error: null, version: null, pending: [] },
    setupCompleted: false,
  };
  if (!envReady(env)) return base;
  if (doneMemo) return { ...base, stage: "done", database: { ...base.database, reachable: true }, setupCompleted: true };

  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(8000) }) },
  });

  // 1. Which migrations has this database seen?
  let version: string | null = null;
  try {
    const { data, error } = await db.rpc("schema_version" as never);
    if (!error) {
      version = String(data);
    } else if (isMissing(error)) {
      for (const m of LEGACY_MARKERS) {
        const r = await db.from(m.table).select(m.column).limit(1);
        if (r.error) {
          if (isMissing(r.error)) break;
          throw r.error;
        }
        version = m.version;
      }
    } else {
      throw error;
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : (e as PgError)?.message ?? String(e);
    const friendly = /Invalid API key|JWT|401/i.test(msg)
      ? "Supabase rejected the API key. Check SUPABASE_SERVICE_ROLE_KEY (use the service_role key, not the anon key)."
      : /fetch failed|ENOTFOUND|ECONNREFUSED|timeout|aborted/i.test(msg)
        ? "Could not reach Supabase. Check NEXT_PUBLIC_SUPABASE_URL and that the project is not paused."
        : msg;
    return { ...base, stage: "database", database: { ...base.database, error: friendly } };
  }

  const pending = await pendingMigrations(version);
  const database = { reachable: true, error: null, version, pending };
  if (pending.length) return { ...base, stage: "database", database };

  // 2. Has the clinic been set up?
  const { data: settings } = await db.from("clinic_settings").select("setup_completed_at").limit(1).maybeSingle();
  const setupCompleted = !!(settings as { setup_completed_at: string | null } | null)?.setup_completed_at;
  if (setupCompleted) doneMemo = true;
  return { ...base, stage: setupCompleted ? "done" : "setup", database, setupCompleted };
}

/** Fast check for pages that only need to know whether to send people to /setup. */
export async function isSetupDone(): Promise<boolean> {
  if (doneMemo) return true;
  return (await getSetupStatus()).stage === "done";
}

/**
 * In production the setup form needs SETUP_TOKEN, so that whoever opens a
 * fresh public URL first cannot claim the clinic. Local development does not.
 */
export function setupTokenRequired(): boolean {
  return process.env.NODE_ENV === "production" || !!process.env.SETUP_TOKEN;
}

export function checkSetupToken(token: string | null | undefined): boolean {
  if (!setupTokenRequired()) return true;
  const expected = process.env.SETUP_TOKEN;
  if (!expected || !token) return false;
  // Constant-time comparison.
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
