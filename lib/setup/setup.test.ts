import { afterEach, describe, expect, it, vi } from "vitest";
import { envCheck, envReady, checkSetupToken, setupTokenRequired } from "./status";
import { listMigrations, pendingMigrations, migrationScript } from "./migrations";
import { summariseChart } from "@/lib/clinic/dental";

afterEach(() => vi.unstubAllEnvs());

describe("envCheck", () => {
  it("rejects missing and placeholder values", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://your-project-ref.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "your-service-role-key-here-please");
    const e = envCheck();
    expect(e.supabaseUrl).toBe(false);
    expect(e.anonKey).toBe(false);
    expect(e.serviceRoleKey).toBe(false);
    expect(envReady(e)).toBe(false);
  });

  it("accepts real-looking values", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcdefghijklmnopqrst.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "eyJhbGciOiJIUzI1NiJ9.anon-key-value");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "eyJhbGciOiJIUzI1NiJ9.service-key-value");
    expect(envReady()).toBe(true);
  });
});

describe("setup token", () => {
  it("is not needed in development without SETUP_TOKEN", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SETUP_TOKEN", "");
    expect(setupTokenRequired()).toBe(false);
    expect(checkSetupToken(undefined)).toBe(true);
  });

  it("is required in production and compared exactly", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SETUP_TOKEN", "s3cret-token");
    expect(setupTokenRequired()).toBe(true);
    expect(checkSetupToken("s3cret-token")).toBe(true);
    expect(checkSetupToken("s3cret-tokeN")).toBe(false);
    expect(checkSetupToken("")).toBe(false);
  });

  it("blocks production setup when no token is configured", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SETUP_TOKEN", "");
    expect(checkSetupToken("anything")).toBe(false);
  });
});

describe("migrations", () => {
  it("lists migrations in order and finds what a database still needs", async () => {
    const all = await listMigrations();
    expect(all.length).toBeGreaterThanOrEqual(4);
    expect(all.map((m) => m.version)).toEqual([...all.map((m) => m.version)].sort());
    expect(await pendingMigrations(null)).toHaveLength(all.length);
    expect(await pendingMigrations(all[all.length - 1].version)).toHaveLength(0);
    expect((await pendingMigrations(all[1].version))[0].version).toBe(all[2].version);
  });

  it("bundles pending migrations into one transaction and records them", async () => {
    const pending = (await listMigrations()).slice(-2);
    const sql = await migrationScript(pending);
    expect(sql.indexOf("begin;")).toBeLessThan(sql.indexOf(pending[0].file));
    expect(sql.trim().split("\n").filter((l) => l === "commit;")).toHaveLength(1);
    for (const m of pending) expect(sql).toContain(`values ('${m.version}', '${m.name}')`);
  });

  it("the newest migration defines schema_version() with its own version", async () => {
    const all = await listMigrations();
    const newest = all[all.length - 1];
    const sql = await migrationScript([newest]);
    expect(sql).toContain(`select '${newest.version}'::text`);
  });
});

describe("dental chart summary", () => {
  it("lists charted teeth in FDI order with labels", () => {
    expect(summariseChart({ "36": { status: "caries", note: "deep" }, "11": { status: "crown" } }))
      .toEqual(["11: Crown", "36: Caries (deep)"]);
    expect(summariseChart(null)).toEqual([]);
  });
});
