/**
 * Which sign-in methods this Supabase project has switched on, so the sign-in
 * page only offers buttons that work. Read from Supabase Auth's public
 * settings endpoint and cached briefly.
 */
export interface AuthProviders {
  google: boolean;
  email: boolean;
}

let memo: { at: number; value: AuthProviders } | null = null;
const TTL_MS = 5 * 60_000;

export async function getAuthProviders(): Promise<AuthProviders> {
  if (memo && Date.now() - memo.at < TTL_MS) return memo.value;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const fallback: AuthProviders = { google: false, email: true };
  if (!url || !key) return fallback;
  try {
    const res = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return fallback;
    const s = (await res.json()) as { external?: Record<string, boolean> };
    const value = { google: !!s.external?.google, email: s.external?.email !== false };
    memo = { at: Date.now(), value };
    return value;
  } catch {
    return fallback;
  }
}
