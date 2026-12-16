import { createServiceClient } from "@/lib/supabase/server";

type Db = ReturnType<typeof createServiceClient>;

/**
 * Calls a Postgres function with the service-role client.
 * The hand-written Database type has no `Functions` section, so this is the
 * one place where the RPC call is untyped; callers declare the result type.
 */
export async function callRpc<T>(
  db: Db,
  fn: string,
  args: Record<string, unknown>,
): Promise<{ data: T | null; error: { message: string; code?: string } | null }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (db as any).rpc(fn, args);
  return { data: (data as T) ?? null, error };
}
