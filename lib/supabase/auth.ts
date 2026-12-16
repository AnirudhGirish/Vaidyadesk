import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";

/**
 * Auth Helper Client
 *
 * Used ONLY for session verification in API routes.
 * Uses cookies to read session - does NOT use service role key.
 */
export async function createAuthClient() {
  const cookieStore = await cookies();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error("Missing Supabase auth configuration");
  }

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        // Pass every Supabase cookie through. A session is stored either in one
        // cookie (email/password sign-ins are small) or split into numbered
        // chunks (larger Google sessions); dropping either breaks sign-in.
        return cookieStore.getAll().filter((c) => c.name.startsWith("sb-"));
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server Component context — silently ignore
        }
      },
    },
  });
}
